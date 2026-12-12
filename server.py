import csv
import io
import json
import os
import secrets
import socket
import sqlite3
import time
import webbrowser
from contextlib import closing
from decimal import InvalidOperation
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Timer
from urllib.parse import urlsplit, parse_qs
import meet
import records
import reports

ROOT=Path(__file__).resolve().parent
DB=Path(os.environ.get("EJTL_DB",ROOT/"voistlus.sqlite"))
PORT=int(os.environ.get("EJTL_PORT","8765"))
LOCAL=f"127.0.0.1:{PORT}"
PIN=secrets.token_hex(3).upper()
ROUTES={"/","/kohtunik","/platvorm","/soojendus","/sportlane","/tuled","/laadijad","/eeter","/uks","/kaalumine","/print"}
FILES={"/updates18.js":("updates18.js","text/javascript"),"/assets/eleiko-reference.webp":("assets/eleiko-reference.webp","image/webp"),"/assets/opensans.ttf":("assets/opensans.ttf","font/ttf"),"/assets/jspdf.js":("assets/jspdf.js","text/javascript"),"/assets/autotable.js":("assets/autotable.js","text/javascript"),"/records-ui.js":("records-ui.js","text/javascript"),"/print.js":("print.js","text/javascript"),"/screens.js":("screens.js","text/javascript"),"/assets/qrcode.js":("assets/qrcode.js","text/javascript"),"/app.js":("app.js","text/javascript"),"/style.css":("style.css","text/css"),"/assets/logo.png":("assets/logo.png","image/png"),"/assets/barlow.ttf":("assets/barlow.ttf","font/ttf")}


def backup_bytes(state):
    # Export meet data only: never cloud passwords, viewer tokens or referee tokens.
    state = dict(state, slots={})
    with sqlite3.connect(':memory:') as db:
        db.execute('CREATE TABLE meet(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)')
        db.execute('INSERT INTO meet VALUES(1,?)', (json.dumps(state, ensure_ascii=False),))
        db.commit()
        return db.serialize()


def setup_archive(db):
    db.execute("""CREATE TABLE IF NOT EXISTS finished_meets(
        id INTEGER PRIMARY KEY, title TEXT NOT NULL, ended REAL NOT NULL, backup BLOB NOT NULL)""")


def can_finish(s):
    return any(s.get(k) for k in ('configured', 'people', 'sessions', 'records', 'phase', 'active', 'pause', 'slots', 'place'))


def finish_meet(db, s, payload, desk):
    # The caller saves the new meet in this same transaction. Either both writes commit or neither does.
    meet.need(desk, 'Võistluse saab lõpetada ainult sekretär.')
    meet.need(payload.get('confirm') is True, 'Kinnita võistluse lõpetamine.')
    meet.need(payload.get('rev') == s['rev'], 'Võistluse seis muutus. Kontrolli seisu ja kinnita uuesti.')
    meet.need(can_finish(s), 'Lõpetatavat võistlust ei ole.')
    db.execute('INSERT INTO finished_meets(title,ended,backup) VALUES(?,?,?)',
               (s['title'], time.time(), backup_bytes(s)))
    fresh = meet.fresh()
    fresh.update(rev=s['rev'] + 1, generation=s['generation'] + 1)
    return fresh


def archive_info(db, s):
    rows = db.execute('SELECT id,title,ended FROM finished_meets ORDER BY id DESC')
    return dict(can_finish=can_finish(s), finished_meets=[
        dict(id=i, title=title, ended=ended) for i, title, ended in rows])


def archived_backup(db, archive_id):
    row = db.execute('SELECT backup FROM finished_meets WHERE id=?', (archive_id,)).fetchone()
    return row[0] if row else None


def setup():
    with closing(sqlite3.connect(DB)) as db:
        db.execute("CREATE TABLE IF NOT EXISTS meet(id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)")
        setup_archive(db)
        if not db.execute("SELECT id FROM meet").fetchone():
            from demo import create
            seed=create() if os.environ.get("EJTL_DEMO") else meet.fresh()
            db.execute("INSERT INTO meet VALUES(1,?)",(json.dumps(seed),))
        db.commit()


def ips():
    try:
        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as sock:
            sock.connect(("192.0.2.1",80));ip=sock.getsockname()[0]
    except OSError:ip=None
    try:values=socket.gethostbyname_ex(socket.gethostname())[2]
    except OSError:values=[]
    return list(dict.fromkeys(v for v in [ip,*values] if v and not v.startswith("127.")))


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def answer(self,status,data,mime="application/json"):
        if not isinstance(data,bytes):data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status);self.send_header("Content-Type",mime)
        self.send_header("Content-Length",str(len(data)));self.send_header("Cache-Control","no-store")
        self.end_headers();self.wfile.write(data)

    def desk(self):
        return self.client_address[0]=="127.0.0.1" and self.headers.get("Host")==LOCAL

    def transact(self,payload=None):
        with closing(sqlite3.connect(DB,timeout=5)) as db,db:
            db.execute("BEGIN IMMEDIATE")
            s=json.loads(db.execute("SELECT data FROM meet WHERE id=1").fetchone()[0])
            orig=s["rev"];now=time.time();meet.update_due(s,now)
            slots=s["slots"];token=self.headers.get("X-Ref","")
            role=next((k for k,v in slots.items() if secrets.compare_digest(v,token)),None) if token else None
            result=None
            if payload is not None:
                op=payload["op"]
                if op=="claim":
                    meet.need(secrets.compare_digest(str(payload["pin"]).upper(),PIN),"Vale kohtuniku kood.")
                    seat=str(payload["seat"]);meet.need(seat in ("0","1","2") and seat not in slots,"Koht on hõivatud.")
                    new=secrets.token_urlsafe(24);slots[seat]=new;s["rev"]+=1;result={"token":new,"seat":seat}
                else:
                    desk=self.desk() and not token
                    meet.need(desk or role is not None,"Töökoht ei ole ühendatud.")
                    if desk and op not in ("vote","clock","view"):
                        meet.need(payload.get("rev")==orig,"Protokoll muutus. Vaata värsket seisu ja korda toimingut.")
                    if op=="finish_meet":
                        s=finish_meet(db,s,payload,desk and self.headers.get("X-Desk")=="1")
                        slots=s["slots"]
                    elif op=="import":
                        meet.need(desk and not s["locked"],"Registreerimine on lukus.")
                        for i,row in enumerate(payload["rows"],1):
                            try:meet.apply(s,dict(row,op="person"))
                            except (ValueError,KeyError) as error:raise ValueError(f"Rida {i}: {error}") from error
                    elif op=="weighbulk":
                        meet.need(desk,"Puudub õigus.")
                        for row in payload["rows"]:meet.apply(s,dict(row,op="weigh"))
                    else:meet.apply(s,payload,"desk" if desk else role)
            if orig!=s["rev"]:db.execute("UPDATE meet SET data=? WHERE id=1",(json.dumps(s,ensure_ascii=False),))
            if result:return result
            s["slots"]=list(slots)
            s["now"]=now;s["role"]=role
            s["next_attempt"]=meet.next_attempt(s)
            s["loading"]=meet.loading(s)
            s["record_view"]=records.overview(s)
            s["counted_weights"]=records.replay(s)[2]
            private=self.desk() and not token and self.headers.get("X-Desk")=="1"
            if private:
                s.update(pin=PIN,urls=LAN,**archive_info(db,s))
            else:
                s.pop("audit",None)
                for p in s["people"]:
                    for row in p["tries"]:
                        for a in row:
                            if not all(a["votes"]):
                                a["votes"]=[v if str(i)==role else None for i,v in enumerate(a["votes"])]
                            a.pop("by",None)
            return s

    def do_GET(self):
        path=urlsplit(self.path).path
        try:
            if path in ('/full-report','/full-report.xlsx','/record-template'):
                if not self.desk():return self.answer(403,'Ava sekretäri töökoht serveriarvutis.')
                if path=='/record-template':return self.answer(200,reports.template(),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
                s=self.transact()
                sex=parse_qs(urlsplit(self.path).query).get('sex',[''])[0]
                if path.endswith('.xlsx'):return self.answer(200,reports.workbook(reports.export_sheets(s,sex)[1]),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
                return self.answer(200,reports.publication(s,sex) if sex in ('N','M') else reports.html_report(s),'text/html; charset=utf-8')
            if path=="/state":return self.answer(200,self.transact())
            if path=="/backup" and self.desk():
                with closing(sqlite3.connect(DB)) as db:
                    state=json.loads(db.execute("SELECT data FROM meet WHERE id=1").fetchone()[0])
                    return self.answer(200,backup_bytes(state),"application/octet-stream")
            if path.startswith("/finished/") and self.desk() and not self.headers.get("X-Ref"):
                archive_id=path.removeprefix("/finished/")
                if not (archive_id.isdecimal() and len(archive_id)<=18):return self.answer(404,"Varukoopiat ei leitud.")
                with closing(sqlite3.connect(DB)) as db:
                    data=archived_backup(db,int(archive_id))
                if data is None:return self.answer(404,"Varukoopiat ei leitud.")
                return self.answer(200,data,"application/octet-stream")
            if path=="/export" and self.desk():
                s=self.transact()
                buff=io.StringIO();w=csv.writer(buff,delimiter=";")
                w.writerow(["LOT","Eesnimi","Perekonnanimi","Klubi","Sugu","Arvestus","Kaaluklass","Kehakaal","Kategooria koht","GL","Staatus"]+[l+" "+str(r) for l in meet.LIFTS for r in (1,2,3)]+["Parim kükk","Parim surumine","Parim tõmme","Kogusumma"])
                def fmt(n):return f"{n:g}".replace(".",",") if isinstance(n,(float,int)) else ""
                def safe(t):return "'"+t if t.startswith(("=","+","-","@","\t","\r")) else t
                for p in s["people"]:
                    for age in p["ages"]:
                        scores,total,_=meet.rankdata(p,s,age)
                        rank=meet.ranked(s,age,p["sex"],p["cat"])
                        place=next((i+1 for i,x in enumerate(rank) if x["id"]==p["id"]),None)
                        w.writerow([p["lot"],safe(p["first"]),safe(p["last"]),safe(p["club"]),p["sex"],safe(age),p["cat"],fmt(p["bw"]),place,fmt(round(meet.gl(s,p,age),4)) if total else "", "Võistlusväline" if p["gst"] else p["out"]]+[(("" if meet.passed(a) else "−")+fmt(records.counted_weight(s,p,l,i,age))) if a["status"]=="done" else "–" for l,row in enumerate(p["tries"]) for i,a in enumerate(row)]+[fmt(x) if x else "" for x in [*scores,total]])
                return self.answer(200,buff.getvalue().encode("utf-8-sig"),"text/csv; charset=utf-8")
            if path in ROUTES:
                if path in ("/","/uks","/kaalumine","/print") and not self.desk():return self.answer(403,"Ava sekretäri töökoht serveriarvutis.")
                return self.answer(200,(ROOT/"index.html").read_bytes(),"text/html; charset=utf-8")
            if path in FILES:
                name,mime=FILES[path];return self.answer(200,(ROOT/name).read_bytes(),mime)
            return self.answer(404,"Lehte ei leitud.")
        except (OSError,sqlite3.Error) as e:self.answer(503,str(e))

    def do_POST(self):
        try:
            origin=self.headers.get("Origin")
            meet.need(self.path=="/action" and self.headers.get("Content-Type")=="application/json" and
                      (origin is None or origin=="http://"+self.headers.get("Host","")),"Vigane päring.")
            n=int(self.headers.get("Content-Length",0));meet.need(0<n<=300000,"Vigane sisend.")
            self.answer(200,self.transact(json.loads(self.rfile.read(n))))
        except (ValueError,KeyError,IndexError,TypeError,InvalidOperation,StopIteration) as e:self.answer(400,str(e) or "Kontrolli valikut.")
        except sqlite3.Error:self.answer(503,"Andmete salvestamine ebaõnnestus.")


if __name__=="__main__":
    setup();LAN=[f"http://{ip}:{PORT}" for ip in ips()]
    server=ThreadingHTTPServer(("",PORT),Handler)
    print("Sekretär: http://"+LOCAL,flush=True)
    for url in LAN:print("Kohtunikud:",url+"/kohtunik","Kood:",PIN,flush=True)
    if not os.environ.get("EJTL_NO_BROWSER"):Timer(.5,lambda:webbrowser.open("http://"+LOCAL)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
