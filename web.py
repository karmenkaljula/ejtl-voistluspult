"""Internet entry point. The local server and the meet rule engine stay independent.

Run with one Gunicorn worker / several threads on a persistent Render disk.
All changes (including deduplication) commit in the same SQLite transaction.
"""
import copy
import hashlib
import hmac
import io
import json
import math
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from datetime import timedelta
from decimal import InvalidOperation
from pathlib import Path
from urllib.parse import urlsplit

from flask import Flask, Response, jsonify, redirect, render_template_string, request, session
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash, generate_password_hash
import meet
import records
import reports
from server import (FILES, ROUTES, ROOT, archive_info, archived_backup, backup_bytes,
                    finish_meet, setup_archive)

LOGIN = '''<!doctype html><html lang="et"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>EJTL · Sisselogimine</title><link rel="stylesheet" href="/style.css"><main class="cloudLogin panel">
<img src="/assets/logo.png" alt="EJTL" width="150"><h1>Sekretäri töökoht</h1>
<p>Interneti kaudu töötav võistluspult</p><form method="post"><input type="hidden" name="csrf" value="{{ csrf }}">
<label>Sekretäri parool<input type="password" name="password" required autocomplete="current-password" autofocus maxlength="256"></label>
<p role="alert">{{ error }}</p><button class="main">Logi sisse</button></form>
<p>Kohtunikule: <a href="/kohtunik">ava kohtunikupult</a>.</p></main></html>'''


def import_state(raw):
    if not raw.startswith(b'SQLite format 3\x00'):
        raise ValueError('Vali programmist alla laaditud voistlus.sqlite varukoopia.')
    with sqlite3.connect(':memory:') as db:
        db.deserialize(raw)
        db.execute('PRAGMA trusted_schema=OFF')
        db.execute('PRAGMA query_only=ON')
        deadline = time.monotonic() + 2
        db.set_progress_handler(lambda: int(time.monotonic() > deadline), 1000)
        row = db.execute("SELECT type FROM sqlite_master WHERE name='meet'").fetchone()
        if row != ('table',):
            raise ValueError('Fail ei ole võistluspuldi varukoopia.')
        row = db.execute('SELECT data FROM meet WHERE id=1').fetchone()
        if not row:
            raise ValueError('Varukoopias puudub võistlus.')
        s = json.loads(row[0])
    base = meet.fresh()
    if not isinstance(s, dict) or not all(k in s for k in base):
        raise ValueError('Varukoopia struktuur ei vasta praegusele programmile.')
    for k in ('people', 'sessions', 'ages', 'absolute', 'audit'):
        if not isinstance(s[k], list):
            raise ValueError('Varukoopia struktuur on vigane.')
    if len(s['people']) > 2000 or not isinstance(s['phase'], dict):
        raise ValueError('Varukoopia andmemaht või struktuur on vigane.')
    ids = set()
    for p in s['people']:
        if type(p['id']) is not int or p['id'] in ids:
            raise ValueError('Varukoopia sportlaste tunnused on vigased.')
        ids.add(p['id'])
        if p['lot'] is not None and type(p['lot']) is not int:
            raise ValueError('Varukoopia LOT-number on vigane.')
        if len(p['tries']) != 3 or any(len(row) != 3 for row in p['tries']):
            raise ValueError('Varukoopia katsed on vigased.')
        for row in p['tries']:
            for a in row:
                if a['status'] not in ('wait', 'called', 'done', 'skip') or len(a['votes']) != 3:
                    raise ValueError('Varukoopia katse olek on vigane.')
                if any(c not in (None, 'white', 'red', 'blue', 'yellow') for c in a['votes']):
                    raise ValueError('Varukoopia kohtunike otsused on vigased.')
                for k in ('w', 'due', 'order'):
                    v = a.get(k)
                    if v is not None and (type(v) not in (int, float) or not math.isfinite(v) or v < 0):
                        raise ValueError('Varukoopia katse arvandmed on vigased.')
    s['slots'] = {}
    # Exercise derived views before replacing any existing data.
    meet.loading(s)
    records.overview(s)
    return s


def create_app(config=None):
    app = Flask(__name__, static_folder=None)
    app.config.update(
        SECRET_KEY=os.environ.get('SECRET_KEY', ''),
        ADMIN_PASSWORD=os.environ.get('EJTL_ADMIN_PASSWORD', ''),
        DB_PATH=os.environ.get('EJTL_DB', '/var/data/voistlus.sqlite'),
        PUBLIC_URL=os.environ.get('EJTL_PUBLIC_URL') or os.environ.get('RENDER_EXTERNAL_URL', ''),
        SESSION_COOKIE_NAME='ejtl_desk', SESSION_COOKIE_SECURE=True,
        SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Lax',
        PERMANENT_SESSION_LIFETIME=timedelta(hours=16), SESSION_REFRESH_EACH_REQUEST=False,
        MAX_CONTENT_LENGTH=8 * 1024 * 1024, MAX_FORM_PARTS=10, MAX_FORM_MEMORY_SIZE=16000,
    )
    if config:
        app.config.update(config)
    if len(app.config['SECRET_KEY']) < 32 or len(app.config['ADMIN_PASSWORD']) < 12:
        raise RuntimeError('Määra SECRET_KEY (vähemalt 32 märki) ja EJTL_ADMIN_PASSWORD (vähemalt 12 märki).')
    origin = app.config['PUBLIC_URL'].rstrip('/')
    if not origin.startswith('https://') and not app.testing:
        raise RuntimeError('Määra Renderi HTTPS-aadress EJTL_PUBLIC_URL või RENDER_EXTERNAL_URL kaudu.')
    app.config['TRUSTED_HOSTS'] = [urlsplit(origin).hostname]
    password_hash = generate_password_hash(app.config['ADMIN_PASSWORD'])
    password_version = hmac.new(app.config['SECRET_KEY'].encode(), app.config['ADMIN_PASSWORD'].encode(), hashlib.sha256).hexdigest()
    path = Path(app.config['DB_PATH'])
    path.parent.mkdir(parents=True, exist_ok=True)
    backups = path.parent / 'backups'
    backups.mkdir(exist_ok=True)

    @contextmanager
    def database():
        db = sqlite3.connect(path, timeout=10)
        try:
            with db:
                yield db
        finally:
            db.close()

    with database() as db:
        db.execute('PRAGMA journal_mode=WAL')
        db.execute('CREATE TABLE IF NOT EXISTS meet(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS cloud_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL)')
        db.execute('CREATE TABLE IF NOT EXISTS requests(actor TEXT, rid TEXT, digest TEXT, result TEXT, created REAL, PRIMARY KEY(actor,rid))')
        db.execute('CREATE TABLE IF NOT EXISTS limits(key TEXT PRIMARY KEY, count INTEGER, until REAL)')
        setup_archive(db)
        if not db.execute('SELECT id FROM meet').fetchone():
            db.execute('INSERT INTO meet VALUES(1,?)', (json.dumps(meet.fresh()),))
        for k, v in [('pin', secrets.token_hex(4).upper()), ('view', secrets.token_urlsafe(32))]:
            db.execute('INSERT OR IGNORE INTO cloud_meta VALUES(?,?)', (k, v))

    def meta(db, key):
        return db.execute('SELECT value FROM cloud_meta WHERE key=?', (key,)).fetchone()[0]

    def admin():
        return secrets.compare_digest(session.get('desk', ''), password_version)

    def csrf():
        if 'csrf' not in session:
            session['csrf'] = secrets.token_urlsafe(32)
        return session['csrf']

    def require_admin():
        if not admin():
            from werkzeug.exceptions import Unauthorized
            raise Unauthorized('Logi sekretäri töökohale sisse.')

    def limited(kind, limit=12):
        # Render edge's connecting IP is the last forwarded address, never the first user-supplied one.
        ip = (request.headers.get('X-Forwarded-For', '').split(',')[-1].strip()
              if not app.testing else request.remote_addr) or request.remote_addr or 'unknown'
        key = kind + ':' + hashlib.sha256(ip.encode()).hexdigest()
        with database() as db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT count,until FROM limits WHERE key=?', (key,)).fetchone()
            n, until = row if row and row[1] > time.time() else (0, time.time() + 300)
            db.execute('INSERT OR REPLACE INTO limits VALUES(?,?,?)', (key, n + 1, until))
            db.execute('DELETE FROM limits WHERE until<?', (time.time(),))
        if n >= limit:
            from werkzeug.exceptions import TooManyRequests
            raise TooManyRequests('Liiga palju katseid. Proovi viie minuti pärast uuesti.')

    @app.before_request
    def protect():
        if request.method == 'POST':
            if request.headers.get('Origin') != origin:
                return jsonify('Võõralt lehelt saadetud toiming ei ole lubatud.'), 403
            token = request.form.get('csrf', '') if request.path == '/login' else request.headers.get('X-CSRF', '')
            if not token or not secrets.compare_digest(token, session.get('csrf', '')):
                return jsonify('Lehe ühendus aegus. Värskenda lehte ja proovi uuesti.'), 403

    @app.after_request
    def headers(resp):
        resp.headers['Cache-Control'] = 'no-store'
        resp.headers['X-Content-Type-Options'] = 'nosniff'
        resp.headers['Referrer-Policy'] = 'same-origin'
        resp.headers['X-Frame-Options'] = 'DENY'
        resp.headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
        if not app.testing:
            resp.headers['Strict-Transport-Security'] = 'max-age=31536000'
        return resp

    @app.errorhandler(Exception)
    def error(e):
        if isinstance(e, HTTPException):
            return jsonify(e.description), e.code
        if isinstance(e, (ValueError, KeyError, TypeError, IndexError, StopIteration, InvalidOperation)):
            return jsonify(str(e) or 'Kontrolli sisestatud andmeid.'), 400
        app.logger.error('Request failed: %s', type(e).__name__)
        return jsonify('Server ei saanud andmeid salvestada. Kontrolli ühendust ja värsket seisu.'), 503

    @app.route('/login', methods=['GET', 'POST'])
    def login():
        error = ''
        if request.method == 'POST':
            limited('login')
            supplied = request.form.get('password', '')
            if len(supplied) <= 256 and check_password_hash(password_hash, supplied):
                session.clear()
                session.permanent = True
                session['desk'] = password_version
                csrf()
                return redirect('/')
            error = 'Vale parool.'
        elif admin():
            return redirect('/')
        return render_template_string(LOGIN, csrf=csrf(), error=error), 401 if error else 200

    @app.post('/logout')
    def logout():
        session.clear()
        return jsonify(True)

    def snapshot(db, s, force=False):
        row = db.execute("SELECT value FROM cloud_meta WHERE key='last_backup'").fetchone()
        if not force and row and time.time() - float(row[0]) < 60:
            return
        name = f'{time.time_ns()}-r{s["rev"]}.sqlite'
        temp = backups / (name + '.tmp')
        temp.write_bytes(backup_bytes(s))
        temp.replace(backups / name)
        for old in sorted(backups.glob('*.sqlite'))[:-120]:
            old.unlink()
        db.execute("INSERT OR REPLACE INTO cloud_meta VALUES('last_backup',?)", (str(time.time()),))

    def read_state(db):
        return json.loads(db.execute('SELECT data FROM meet WHERE id=1').fetchone()[0])

    def identity(db, s):
        token = request.headers.get('X-Ref', '')
        role = next((k for k, v in s['slots'].items() if secrets.compare_digest(v, token)), None) if token else None
        if token and role is None:
            from werkzeug.exceptions import Unauthorized
            raise Unauthorized('Kohtuniku koht vabastati. Liitu uuesti.')
        desk = admin() and not token
        view = request.headers.get('X-View', '')
        viewer = bool(view) and secrets.compare_digest(view, meta(db, 'view'))
        return desk, role, viewer

    def present(db, s, desk=False, role=None):
        s = copy.deepcopy(s)
        s.update(slots=list(s['slots']), now=time.time(), role=role,
                 next_attempt=meet.next_attempt(s), loading=meet.loading(s),
                 record_view=records.overview(s), counted_weights=records.replay(s)[2])
        if desk:
            s.update(pin=meta(db, 'pin'), urls=[origin], cloud={'view_token':meta(db, 'view')},
                     **archive_info(db, s))
        else:
            s.pop('audit', None)
            s.pop('record_settings', None)
            s.pop('records', None)
            for p in s['people']:
                p.pop('year', None)
                for row in p['tries']:
                    for a in row:
                        if not all(a['votes']):
                            a['votes'] = [v if str(i) == role else None for i, v in enumerate(a['votes'])]
                        for k in ('by', 'history'):
                            a.pop(k, None)
        return s

    def transact(payload=None):
        with database() as db:
            db.execute('BEGIN IMMEDIATE')
            s = read_state(db)
            orig = s['rev']
            desk, role, viewer = identity(db, s)
            claim = payload is not None and payload.get('op') == 'claim'
            if not (desk or role is not None or viewer or claim):
                if payload is None and request.headers.get('X-Client') == 'referee':
                    blank = meet.fresh()
                    blank.update(now=time.time(), role=None, slots=list(s['slots']))
                    return blank
                from werkzeug.exceptions import Unauthorized
                raise Unauthorized('Ava sekretärilt saadud täielik ekraanilink või logi sisse.')
            meet.update_due(s, time.time())
            result = None
            if payload is not None:
                op = payload.get('op')
                rid = request.headers.get('X-Request-ID', '')
                if not re.fullmatch(r'[A-Za-z0-9_-]{20,80}', rid):
                    raise ValueError('Toimingu tunnus puudub. Värskenda lehte.')
                actor = 'desk' if desk else 'ref:' + hashlib.sha256(request.headers.get('X-Ref', '').encode()).hexdigest() if role is not None else 'claim:' + session['csrf']
                digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
                old = db.execute('SELECT digest,result FROM requests WHERE actor=? AND rid=?', (actor, rid)).fetchone()
                if old:
                    if old[0] != digest:
                        raise ValueError('Sama toimingu tunnusega saadeti erinevad andmed.')
                    if s['rev'] != orig:
                        db.execute('UPDATE meet SET data=? WHERE id=1', (json.dumps(s),))
                    return json.loads(old[1]) if old[1] else present(db, s, desk, role)
                if claim:
                    if not secrets.compare_digest(str(payload.get('pin', '')).upper(), meta(db, 'pin')):
                        raise ValueError('Vale kohtuniku kood.')
                    seat = str(payload.get('seat'))
                    meet.need(seat in ('0', '1', '2') and seat not in s['slots'], 'Koht on hõivatud.')
                    token = secrets.token_urlsafe(32)
                    s['slots'][seat] = token
                    s['rev'] += 1
                    result = {'token':token, 'seat':seat}
                else:
                    meet.need(desk or role is not None, 'Vaatamislink ei anna muutmisõigust.')
                    if desk and op not in ('vote', 'clock', 'view'):
                        meet.need(payload.get('rev') == orig, 'Protokoll muutus. Vaata värsket seisu ja korda toimingut.')
                    if op == 'finish_meet':
                        s = finish_meet(db, s, payload, desk and request.headers.get('X-Desk') == '1')
                    elif op == 'import':
                        meet.need(desk and not s['locked'], 'Registreerimine on lukus.')
                        for i, row in enumerate(payload['rows'], 1):
                            try:
                                meet.apply(s, dict(row, op='person'))
                            except (ValueError, KeyError) as e:
                                raise ValueError(f'Rida {i}: {e}') from e
                    elif op == 'weighbulk':
                        meet.need(desk, 'Puudub õigus.')
                        for row in payload['rows']:
                            meet.apply(s, dict(row, op='weigh'))
                    else:
                        meet.apply(s, payload, 'desk' if desk else role)
                db.execute('INSERT INTO requests VALUES(?,?,?,?,?)', (actor, rid, digest, json.dumps(result) if result else None, time.time()))
                db.execute('DELETE FROM requests WHERE created<?', (time.time() - 86400,))
            if orig != s['rev']:
                db.execute('UPDATE meet SET data=? WHERE id=1', (json.dumps(s, ensure_ascii=False),))
                snapshot(db, s)
            if payload is None and request.headers.get('X-Known-Rev') == str(s['rev']):
                # Polling carries only a clock sync while the meet is unchanged.
                return {'unchanged':True, 'rev':s['rev'], 'now':time.time()}
            return result or present(db, s, desk and request.headers.get('X-Desk') == '1', role)

    @app.get('/state')
    def state():
        return jsonify(transact())

    @app.post('/action')
    def action():
        if not request.is_json or request.content_length > 300000:
            raise ValueError('Vigane või liiga suur päring.')
        payload = request.get_json()
        if not isinstance(payload, dict):
            raise ValueError('Vigane päring.')
        if payload.get('op') == 'claim':
            limited('claim', 30)
        return jsonify(transact(payload))

    @app.get('/healthz')
    def health():
        with database() as db:
            db.execute('SELECT id FROM meet WHERE id=1').fetchone()
        return jsonify(ok=True)

    @app.get('/backup')
    def backup():
        require_admin()
        with database() as db:
            data = backup_bytes(read_state(db))
        return Response(data, mimetype='application/octet-stream', headers={'Content-Disposition':'attachment; filename="voistlus.sqlite"'})

    @app.get('/finished/<int:archive_id>')
    def finished_backup(archive_id):
        require_admin()
        if request.headers.get('X-Ref') or archive_id >= 10**18:
            return jsonify('Varukoopiat ei leitud.'), 404
        with database() as db:
            data = archived_backup(db, archive_id)
        if data is None:
            return jsonify('Varukoopiat ei leitud.'), 404
        return Response(data, mimetype='application/octet-stream', headers={
            'Content-Disposition':f'attachment; filename="voistlus-{archive_id}.sqlite"'})

    @app.get('/cloud/backups')
    def backup_list():
        require_admin()
        return jsonify([{'name':p.name, 'at':p.stat().st_mtime} for p in sorted(backups.glob('*.sqlite'), reverse=True)])

    @app.get('/cloud/backups/<name>')
    def backup_file(name):
        require_admin()
        if not re.fullmatch(r'\d+-r\d+\.sqlite', name):
            return jsonify('Faili ei leitud.'), 404
        return Response((backups/name).read_bytes(), mimetype='application/octet-stream', headers={'Content-Disposition':'attachment; filename="voistlus.sqlite"'})

    @app.post('/cloud/import')
    def restore():
        require_admin()
        file = request.files.get('file')
        if not file:
            raise ValueError('Vali varukoopia.')
        raw = file.read()
        incoming = import_state(raw)
        digest = hashlib.sha256(raw).hexdigest()
        with database() as db:
            db.execute('BEGIN IMMEDIATE')
            current = read_state(db)
            if request.form.get('commit') == '1':
                preview = session.get('import', {})
                meet.need(preview.get('digest') == digest and preview.get('rev') == current['rev'] and time.time() - preview.get('at', 0) < 600,
                          'Võistlus või fail muutus. Vaata import uuesti üle.')
                snapshot(db, current, True)
                incoming.update(rev=current['rev'] + 1, generation=max(current['generation'], incoming['generation']) + 1, slots={})
                db.execute('UPDATE meet SET data=? WHERE id=1', (json.dumps(incoming, ensure_ascii=False),))
                # Imported attempts are a new command generation; previous phones must rejoin.
                db.execute('DELETE FROM requests')
                session.pop('import', None)
                return jsonify(ok=True)
            session['import'] = {'digest':digest, 'rev':current['rev'], 'at':time.time()}
            return jsonify(title=incoming['title'], date=incoming['date'], people=len(incoming['people']),
                           sessions=len(incoming['sessions']), current_title=current['title'], current_people=len(current['people']))

    @app.get('/full-report')
    @app.get('/full-report.xlsx')
    @app.get('/record-template')
    @app.get('/export')
    def report():
        require_admin()
        if request.path == '/record-template':
            return Response(reports.template(), mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        with database() as db:
            s = read_state(db)
        sex = request.args.get('sex', '')
        if request.path.endswith('.xlsx'):
            return Response(reports.workbook(reports.export_sheets(s, sex)[1]), mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        if request.path == '/export':
            # Reuse the same CSV exporter and escaping as the local server.
            from server import Handler
            class Export:
                path = '/export'
                def desk(self): return True
                def transact(self): return s
                def answer(self, status, data, mime): return Response(data, status=status, content_type=mime)
            return Handler.do_GET(Export())
        return Response(reports.publication(s, sex) if sex in ('N', 'M') else reports.html_report(s), content_type='text/html; charset=utf-8')

    @app.get('/')
    @app.get('/<path:route>')
    def page(route=''):
        url = '/' + route
        if url in ROUTES:
            if url in ('/', '/uks', '/kaalumine', '/print') and not admin():
                return redirect('/login')
            boot = json.dumps({'csrf':csrf()}, ensure_ascii=True)
            html = (ROOT/'index.html').read_text()
            html = html.replace('<script src="/app.js">', '<script>window.EJTL_CLOUD=' + boot + ';</script><script src="/cloud-client.js"></script><script src="/app.js">')
            return Response(html, content_type='text/html; charset=utf-8')
        files = {**FILES, '/cloud-client.js':('cloud-client.js', 'text/javascript')}
        if url in files:
            file, mime = files[url]
            return Response((ROOT/file).read_bytes(), content_type=mime)
        return jsonify('Lehte ei leitud.'), 404

    return app
