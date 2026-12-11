"""Võistlusloogika. Iga toiming rakendub ühes serveri andmebaasitehingus."""
import math
import records
import secrets
import time
from decimal import Decimal

LIFTS = ["Kükk", "Lamades surumine", "Jõutõmme"]
AGES = ["Sub-Junior", "Junior", "Open", "M1", "M2", "M3", "M4"]
CLASSES = {"N": [43,47,52,57,63,69,76,84], "M": [53,59,66,74,83,93,105,120]}
CARDS = ["white","red","blue","yellow"]


def need(condition, message):
    if not condition:
        raise ValueError(message)


def number(value, high=1500):
    n = Decimal(str(value).replace(",", "."))
    need(n.is_finite() and 0 < n <= high and n == n.quantize(Decimal(".01")), "Kontrolli arvulist väärtust.")
    return float(n)


def clean(value, limit=80):
    value = str(value).strip()
    need(0 < len(value) <= limit, "Kontrolli tekstivälju.")
    return value


def fresh():
    return dict(title="Jõutõstevõistlus", date="", weigh="", mode="Classic", ages=["Open"], absolute=["Open"],
                multi=True, ipf=True, classes=CLASSES.copy(), locked=False, people=[], sessions=[],
                active="", generation=0, seq=0, clock=None, pause=None, phase={}, slots={}, audit=[],
                screen={"mode":"live"}, draws=False, rev=0)


def athlete(s, pid):
    p = next((p for p in s["people"] if p["id"] == int(pid)), None)
    need(p, "Sportlast ei leitud.")
    return p


def key(p,l,r):
    return f"{p['id']}.{l}.{r}"


def locate(s,k):
    pid,l,r = map(int,k.split("."))
    need(l in range(3) and r in (1,2,3), "Vigane katse.")
    p = athlete(s,pid)
    return p,l,r,p["tries"][l][r-1]


def attempt():
    return dict(w=None, votes=[None]*3, by=[None]*3, status="wait", changes=0, order=0, due=0, received=0)


def passed(a):
    return a["status"] == "done" and a["votes"].count("white") >= 2


def settled(a):
    return a["status"] in ("done","skip")


def group_members(s,sid,g):
    return [p for p in s["people"] if p["session"]==sid and p["group"]==g and p["bw"] and not p["out"]]


def queue(s,sid,g,l,r):
    return sorted([p for p in group_members(s,sid,g) if not settled(p["tries"][l][r-1])],
                  key=lambda p:((-1 if p["tries"][l][r-1].get("retry_immediate") else int(bool(p["tries"][l][r-1].get("retry")))),p["tries"][l][r-1].get("retry_seq",0),p["tries"][l][r-1]["w"] or 9999,p["lot"]))


def phase_index(session,g,l,r):
    return (l*len(session["groups"])+session["groups"].index(g))*3+r-1


def participating_groups(s,sid):
    session=next(x for x in s["sessions"] if x["name"]==sid)
    # A withdrawal does not retroactively change the published session order.
    assigned={p["group"] for p in s["people"] if p["session"]==sid and p["bw"]}
    return [g for g in session["groups"] if g in assigned]


def scheduled(s,p):
    return bool(p["session"] and p["group"] and p["bw"] and not p["out"])


def next_phase(s, session, start):
    groups = session["groups"]
    for i in range(start, len(groups)*9):
        lift, rem = divmod(i, len(groups)*3)
        gi, r = divmod(rem, 3)
        if queue(s, session["name"], groups[gi], lift, r+1):
            return dict(index=i, g=groups[gi], l=lift, r=r+1)


def advance_rounds(s, now):
    changed = False
    for session in s["sessions"]:
        sid = session["name"]
        ph = s["phase"].get(sid)
        if not ph or ph.get("finished") or queue(s,sid,ph["g"],ph["l"],ph["r"]):
            continue
        nxt = next_phase(s, session, ph["index"]+1)
        if nxt:
            s["phase"][sid] = nxt
        else:
            ph["finished"] = True
        changed = True
    return changed


def update_due(s, now):
    changed=False
    if s.get('records'):
        for p in s['people']:
            for l,row in enumerate(p['tries']):
                for i,a in enumerate(row):
                    if not a['w'] or a['order'] or a['status']!='wait' or Decimal(str(a['w']))%Decimal('2.5')==0:continue
                    prior=row[i-1] if i else None
                    try:records.validate(s,p,l,a['w'],prior)
                    except ValueError:
                        # Re-check posted exceptional weights after another athlete improves a record.
                        same_round=any(other['id']!=p['id'] and passed(other['tries'][l][i]) and other['tries'][l][i]['w']==a['w'] for other in s['people'])
                        bump=a['w']+.5
                        target=bump if same_round and any(m['permitted'] for m in records.matches(s,p,l,bump)) else math.floor(a['w']/2.5)*2.5
                        if prior and prior['w'] and target!=bump:target=max(target,math.ceil((prior['w']+(2.5 if passed(prior) else 0))/2.5)*2.5)
                        log(s,f"{p['id']}.{l}.{i+1}",'Rekordierandi muutus',a['w'],target,'Kehtiv rekord või rekordierandi õigus on muutunud.')
                        a['record_adjustment']=f"Rekordierand muutus: {a['w']:g} → {target:g}"
                        a['w']=target;changed=True
    for p in s["people"]:
        for row in p["tries"]:
            for i,a in enumerate(row[:2]):
                if a["due"] and a["due"] <= now:
                    nxt=row[i+1]
                    if nxt["w"] is None and not p["out"] and nxt["status"]!="skip":
                        nxt["w"]=math.ceil((a["w"]+2.5)/2.5)*2.5 if passed(a) else a["w"]
                        nxt["auto"]=True
                    a["due"]=0
                    changed=True
    if advance_rounds(s, now) or changed:s["rev"]+=1


def rankdata(p,s=None,age=None):
    counted=records.replay(s)[2] if s is not None and age else {}
    scores=[]
    achieving=[]
    for l,row in enumerate(p["tries"]):
        valid=[dict(a,w=records.counted_weight(s,p,l,i,age,counted)) if s is not None and age else a for i,a in enumerate(row) if passed(a)]
        best=max((a["w"] for a in valid),default=0)
        scores.append(best)
        achieving.append(min((a["order"] for a in valid if a["w"]==best),default=0))
    return scores,sum(scores) if all(scores) else 0,max(achieving)


def class_bounds(s,p):
    caps=list(s['classes'][p['sex']])
    if s['ipf'] and not {records.AGES.get(a,a) for a in p['ages']} & {'Sub-Junior','Junior'}:caps=caps[1:]
    cat=p['cat'].replace('-','−');upper=float(cat.replace('−','').replace('+',''))
    if cat.endswith('+'):return upper,None
    if upper not in caps:return None,None
    i=caps.index(upper)
    return caps[i-1] if i else 0,upper

def inclass(s,p,bw):
    lower,upper=class_bounds(s,p)
    return lower is not None and bw>lower and (upper is None or bw<=upper)

def class_error(s,p,bw):
    lower,upper=class_bounds(s,p)
    permitted=(f"üle {lower:g} kg" if upper is None else f"{lower+.01:.2f}–{upper:.2f} kg" if lower else f"kuni {upper:.2f} kg") if lower is not None else 'seadistuses määratud vahemik'
    return f"Sisestatud kehakaal {bw:g} kg ei vasta {p['cat']} kategooriale. Lubatud kehakaal: {permitted}. Vajadusel märgi võistlusväliseks."


def log(s,k,what,old,new,reason):
    s["audit"].append(dict(at=time.time(),key=k,what=what,old=old,new=new,reason=reason))


def minimum_next_weight(s,p,l,r):
    """Lower bound for an unsubmitted card, without prematurely storing it."""
    if r==1:return 0
    prior=p['tries'][l][r-2]
    if not settled(prior) or not prior.get('w'):return 0
    if not passed(prior):return prior['w']
    ordinary=math.ceil((prior['w']+2.5)/2.5)*2.5
    w=prior['w']+.5
    while w<ordinary:
        try:records.validate(s,p,l,w,prior);return w
        except ValueError:pass
        w+=.5
    return ordinary

def ready_next(s,sid,g,l,r):
    pending=queue(s,sid,g,l,r)
    known=[p for p in pending if p['tries'][l][r-1]['w']]
    if not known:return None
    candidate=known[0];a=candidate['tries'][l][r-1]
    for p in pending:
        if p['tries'][l][r-1]['w']:continue
        if (minimum_next_weight(s,p,l,r),p['lot'])<(a['w'],candidate['lot']):return None
    return candidate

def next_attempt(s):
    for session in s['sessions']:
        ph=s['phase'].get(session['name'])
        if not ph or ph.get('finished') or s['pause'] and s['pause']>time.time():continue
        p=ready_next(s,session['name'],ph['g'],ph['l'],ph['r'])
        if p:return key(p,ph['l'],ph['r'])
    return None

def call_attempt(s,key,now):
    p,l,r,a=locate(s,key);ph=s['phase'].get(p['session'])
    need(not s['pause'] or s['pause']<=now,'Paus ei ole lõppenud.')
    need(ph and (ph['g'],ph['l'],ph['r'])==(p['group'],l,r),'Vale grupp või voor.')
    need(not s['active'] or settled(locate(s,s['active'])[3]),'Sisesta eelmise katse kolm häält.')
    q=queue(s,p['session'],p['group'],l,r)
    need(ready_next(s,p['session'],p['group'],l,r)==p and a['w'],'Kontrolli raskusi ja LOT-järjekorda. Puuduva kaardi väikseim lubatud raskus võib eelneda sellele katsele.')
    prior=p['tries'][l][r-2] if r>1 else None
    try:records.validate(s,p,l,a['w'],prior)
    except ValueError:
        # Rekord võib olla vahepeal ületatud; kohanda allapoole, kuid mitte alla lubatud järgmise raskuse.
        import math
        w=math.floor(a['w']/2.5)*2.5
        if prior:w=max(w,math.ceil((prior['w']+(2.5 if passed(prior) else 0))/2.5)*2.5)
        records.validate(s,p,l,w,prior)
        log(s,key,'Rekordierandi muutus',a['w'],w,'Kehtiv rekord on muutunud; tavaraskuse korrigeerimine.')
        a['w']=w
        need(q[0]==queue(s,p['session'],p['group'],l,r)[0],'Rekordi muutus korrigeeris järjekorda. Värskenda ja käivita järgmine katse uuesti.')
    s['seq']+=1;s['generation']+=1;a['order']=s['seq']
    s.update(active=key,clock=None,pause=None,screen={'mode':'live'})
    a["called_at"]=now

def optional_bests(values):
    need(isinstance(values,list) and len(values)==3,'Varasemaid tulemusi peab olema kolm.')
    return [None if v is None or str(v).strip()=='' else number(v) for v in values]


def apply(s,d,role="desk"):
    op=d["op"]; now=time.time()
    if role!="desk":need(op in ("vote","clock"), "Puudub õigus.")
    if op=='records_import':
        need(not s['phase'],'Rekorditabelid impordi enne võistluse algust.')
        rows=records.parse_rows(d['rows'])
        if d.get('replace'):s['records']=rows
        else:
            current={tuple(records.key(r)):r for r in s.get('records',[])}
            current.update({tuple(records.key(r)):r for r in rows});s['records']=list(current.values())
    elif op=='records_edit':
        index=int(d['index']);need(0<=index<len(s.get('records',[])),'Rekordit ei leitud.')
        row=records.parse_rows([d['row']])[0]
        need(not any(i!=index and records.key(r)==records.key(row) for i,r in enumerate(s['records'])),'Selline rekord on juba tabelis.')
        old=s['records'][index];s['records'][index]=row
        s['audit'].append(dict(at=now,key='Rekord',what='Rekordi lähteandmete parandus',old=str(old),new=str(row),reason='Sekretäri parandus'))
    elif op=='records_settings':
        valid={records.permission(r) for r in s.get('records',[])}
        need(set(d['allowed'])<=valid,'Rekordierandi valik ei vasta tabelile.')
        s['record_allowed']=list(dict.fromkeys(d['allowed']));s['record_disabled']=d.get('disabled',[])
    elif op=="setup":
        need(not s["locked"] and not s["people"],"Arvestused seadista enne nimekirja lisamist.")
        ages=list(dict.fromkeys(clean(v) for v in d["ages"]))
        need(ages,"Vali vähemalt üks arvestus.")
        mode=d["mode"];need(mode in ("Classic","Equipped"),"Vali võistlusviis.")
        caps=CLASSES if d["ipf"] else {sex:sorted(set(number(v,400) for v in d["classes"][sex])) for sex in ("M","N")}
        need(all(caps.values()),"Sisesta mõlema soo kaalupiirid.")
        s.update(configured=True,title=clean(d["title"]),date=d["date"][:10],weigh=d["weigh"][:60],mode=mode,
                 ages=ages,absolute=[a for a in ages if a in d["absolute"]],multi=bool(d["multi"]),ipf=bool(d["ipf"]),classes=caps)
    elif op in ("person","late","edit_person"):
        late=op=="late"
        need(op=="edit_person" or not s["phase"] or late,"Võistlus on alanud; uus osaleja saab liituda võistlusväliselt.")
        sex=d["sex"]; aa=list(dict.fromkeys(d["ages"]))
        need(sex in ("N","M") and aa and set(aa)<=set(s["ages"]),"Vali sugu ja arvestus.")
        need(s["multi"] or len(aa)==1,"Vali üks arvestus.")
        caps=s["classes"][sex]
        allowed=[f"−{v:g}" for v in caps]+[f"{caps[-1]:g}+"]
        if s["ipf"] and not set(aa)&{"Sub-Junior","Junior"}:allowed=allowed[1:]
        need(d["cat"] in allowed,"Vigane kaaluklass.")
        pid=max((p["id"] for p in s["people"]),default=0)+1
        p=dict(id=pid,first=clean(d["first"]),last=clean(d["last"]),club=str(d["club"]).strip()[:80],
               sex=sex,ages=aa,cat=d["cat"],year=str(d.get("year",""))[:4],bw=None,gst=late,
               late=late,lot=max((p["lot"] for p in s["people"]),default=0)+1 if s["draws"] else 0,
               pb=optional_bests(d.get("pb",[None,None,None])),blocks=d.get("blocks",False),liftoff=d.get("liftoff",True),session="",group="",rack=["","",""],out="",tries=[[attempt() for _ in range(3)] for _ in range(3)])
        need(all(p[f] in (True,False,None) for f in ("blocks","liftoff")),"Vali jah, ei või määramata.")
        if op=="edit_person":
            old=athlete(s,d["id"])
            if s["phase"]:
                need(all(old[name]==p[name] for name in ("sex","ages","cat")),"Alanud võistlusel ei saa muuta arvestust ega kaalukategooriat.")
            guest=bool(d.get("guest",old["gst"])) or old.get("late",False)
            candidate={**old,**{name:p[name] for name in ("sex","ages","cat")}}
            need(not old["bw"] or guest or inclass(s,candidate,old["bw"]),"Salvestatud kehakaal ei vasta kategooriale. Säilita VV-märge või paranda kaalumisandmed.")
            if "pb" in d:old["pb"]=p["pb"]
            for field in ("blocks","liftoff"):
                if field in d:
                    need(d[field] in (True,False,None),"Vali jah, ei või määramata.")
                    old[field]=d[field]
            old["gst"]=guest
            for name in ("first","last","club","sex","ages","cat","year"):old[name]=p[name]
        else:s["people"].append(p)
    elif op=="remove_person":
        need(not s["phase"] and not s["active"],"Võistlus on alanud. Eemaldamise asemel märgi katkestamine.")
        s["people"].remove(athlete(s,d["id"]))
    elif op=="draw":
        need(s["people"] and not s["phase"] and not s["active"],"Uus LOT-loos on võimalik enne võistluse algust, kui nimekiri pole tühi.")
        # One random permutation of globally unique lots; door sheet groups them by class.
        lots=list(range(1,len(s["people"])+1));secrets.SystemRandom().shuffle(lots)
        for p,n in zip(s["people"],lots):p["lot"]=n
        s.update(locked=True,draws=True)
    elif op=="weigh":
        p=athlete(s,d["id"]);need(s["locked"],"Esmalt loosi LOT-numbrid.")
        bw=number(d["bw"],500); guest=bool(d["guest"]) or p.get("late",False)
        need(inclass(s,p,bw) or guest,class_error(s,p,bw))
        ws=[number(v) for v in d["openers"]]
        candidate={**p,"gst":guest,"bw":bw}
        for l,w in enumerate(ws):records.validate(s,candidate,l,w)
        need(len(ws)==3 and not any(a["order"] for row in p["tries"] for a in row),"Alustatud protokollis kasuta parandust.")
        need(not s["phase"].get(p["session"]), "Sessioon on alanud. Muuda puki kõrgusi protokollis.")
        p.update(bw=bw,gst=guest,rack=racks(d),out="")
        for field in ('blocks','liftoff'):
            if field in d:
                need(d[field] in (True,False,None),'Vali jah, ei või määramata.')
                p[field]=d[field]
        for row,w in zip(p["tries"],ws):row[0]["w"]=w
    elif op=="dns":
        p=athlete(s,d["id"])
        need(not s["phase"].get(p["session"]) and not any(a["order"] for row in p["tries"] for a in row),"Võistlus on alanud.")
        p["out"]=clean(d["reason"]);p["bw"]=number(d["bw"],500) if d.get("bw") else None
    elif op=="rack":
        p=athlete(s,d['id']);p['rack']=racks(d)
        for field in ('blocks','liftoff'):
            if field in d:
                need(d[field] in (True,False,None),'Vali jah, ei või määramata.')
                p[field]=d[field]
    elif op=="session":
        sid=clean(d["name"]); groups=list(dict.fromkeys(clean(v,20) for v in d["groups"]))
        need(1<=len(groups)<=3 and not any(q["name"]==sid for q in s["sessions"]),"Vali uus sessioon ja 1–3 gruppi.")
        s["sessions"].append(dict(name=sid,groups=groups,start=d.get("start") or 0))
    elif op=="age_order":
        order=d["ages"]
        need(len(order)==len(s["ages"]) and set(order)==set(s["ages"]),"Arvestuste loend ei ühti.")
        s["ages"]=order[:]
    elif op=="unassign":
        people=[athlete(s,pid) for pid in d["ids"]]
        need(all(not s["phase"].get(p["session"]) for p in people),"Sessioon on alanud; gruppi ei saa eemaldada.")
        for p in people:p.update(session="",group="")
    elif op=="assign":
        sess=next((x for x in s["sessions"] if x["name"]==d["session"]),None)
        need(sess and d["group"] in sess["groups"],"Vali sessioon ja grupp.")
        for pid in d["ids"]:
            p=athlete(s,pid)
            need(not s["phase"].get(sess["name"]) and not s["phase"].get(p["session"]),"Määra grupid enne sessiooni algust.")
            p.update(session=sess["name"],group=d["group"])
    elif op=="phase":
        session=next(x for x in s["sessions"] if x["name"]==d["session"])
        sid=session["name"];groups=session["groups"]; prev=s["phase"].get(sid)
        need(not s["active"] or settled(locate(s,s["active"])[3]),"Eelmise katse kolm häält puuduvad.")
        need(all(p["session"] for p in s["people"] if p["bw"] and not p["out"]),"Määra kaalutud sportlaste grupid.")
        need(not prev, "Sessioon on juba alustatud.")
        need(all(ph.get("finished") for ph in s["phase"].values()), "Eelmine sessioon veel kestab.")
        first = next_phase(s, session, 0)
        need(first, "Sessioonis pole võistlejaid.")
        s["phase"][sid] = first
    elif op=="pause":
        need(not s['active'] or settled(locate(s,s['active'])[3]),'Lõpeta aktiivne katse enne pausi.')
        minutes=number(d.get('minutes',10),180)
        s['pause']=now+minutes*60;s['pause_started']=now;s['screen']={'mode':'pause_auto'}
    elif op=="pause_end":
        need(s["pause"] and s["pause"]>now,"Aktiivset pausi ei ole.")
        log(s,"Paus","Pausi parandus",s["pause"],now,d.get("reason") or "Sekretär lõpetas pausi");s["pause"]=now;s["screen"]={"mode":"live"}
    elif op=="call":
        call_attempt(s,d['key'],now)
    elif op in ("vote","clock"):
        need(int(d['generation'])==s['generation'],'Katse on vahetunud.')
        if op=='clock' and d.get('run') and d['key']!=s['active']:
            need(role in ('desk','1'),'Kella juhib peakohtunik.')
            need(d['key']==next_attempt(s),'Järgmine katse on muutunud. Kontrolli nime ja raskust.')
            if 'weight' in d:need(float(d['weight'])==locate(s,d['key'])[3]['w'],'Katseraskus on muutunud. Kontrolli uut raskust.')
            call_attempt(s,d['key'],now)
        need(d['key']==s['active'],'Katse on vahetunud.')
        p,l,r,a=locate(s,d["key"])
        if op=="clock":
            need(role in ("desk","1") and not settled(a),"Kella juhib peakohtunik.")
            if d["run"]:
                need(s["clock"] is None,"Kell on juba käivitatud.")
                s["clock"]={"end":now+60+a.get("rest_bonus",0)};a["clock_started"]=now
            else:
                need(s["clock"] and "end" in s["clock"],"Kell ei käi.")
                s["clock"]={"left":max(0,s["clock"]["end"]-now)}
        else:
            seat=int(d["seat"]);card=d["card"]
            need(seat in range(3) and card in CARDS and (role=="desk" or role==str(seat)),"Vigane hääl.")
            if settled(a):return
            if role!='desk' and a['by'][seat]=='desk':return
            a["votes"][seat]=card;a["by"][seat]=role
            if all(a["votes"]):
                a["status"]="done";s["clock"]=None
                if r<3 and not p["out"] and p["tries"][l][r]["w"] is None and p["tries"][l][r]["status"]!="skip":a["due"]=now+60
    elif op=="change_received":
        p,l,r,a=locate(s,d["key"])
        need(r==1 and not a["order"] and not settled(a) and not a["changes"],"Algraskust ei saa muuta.")
        opener_ok(s,p,l,now)
        a["notice_at"]=now
    elif op=="receive":
        p,l,r,a=locate(s,d["key"])
        need(a["due"]>now,"Kaardi tähtaeg ei ole aktiivne.")
        a.update(due=0,received=now)
    elif op in ("weight","fix","votesfix"):
        p,l,r,a=locate(s,d["key"])
        if op=="votesfix":
            cards=d["votes"];need(a["status"]=="done" and len(cards)==3 and all(c in CARDS for c in cards),"Vigane parandus.")
            was_good=passed(a)
            log(s,d["key"],"Otsus",a["votes"],cards,d.get('reason') or 'Sekretäri parandus');a["votes"]=cards
            if not was_good and passed(a):s['correction']={'until':now+5,'name':p['first']+' '+p['last'],'lift':l,'weight':a['w']}
            if r<3 and p["tries"][l][r].get("auto") and not p["tries"][l][r]["order"]:
                p["tries"][l][r]["w"]=a["w"]+(2.5 if passed(a) else 0)
        else:
            w=number(d["w"])
            validation_state=s;validation_person=p
            if op=='fix' and a['order']:
                import copy
                validation_state=copy.deepcopy(s)
                for person in validation_state['people']:
                    for row in person['tries']:
                        for entry in row:
                            if entry['order']>=a['order']:entry['status']='wait'
                validation_person=athlete(validation_state,p['id'])
            records.validate(validation_state,validation_person,l,w,validation_person['tries'][l][r-2] if r>1 and op!='fix' else None)
            if op=="fix":
                need(a["w"] is not None or a["status"]=="skip","Sisesta esmane katsekaart protokolli.")
                log(s,d["key"],"Sisestus",a["w"],w,d.get("reason") or "Sekretäri parandus")
            else:
                need(not settled(a) and not a["order"],"Sportlane on juba kangile kutsutud.")
                need(r==1 or settled(p["tries"][l][r-2]),"Eelmine katse on lõpetamata.")
                if r>1:
                    prior=p["tries"][l][r-2]
                    records.validate(s,p,l,w,prior)
                if a["w"] is not None and not a.get("auto"):
                    need(w!=a["w"],"Raskus on juba protokollis.")
                    limit=1 if r==1 else 2 if (l,r)==(2,3) else 0
                    need(a["changes"]<limit,"Sportlase lubatud muudatused on kasutatud.")
                    if r==1 and not a.get("notice_at"):opener_ok(s,p,l,now)
                    if (l,r)==(2,3):
                        for other in s["people"]:
                            past=other["tries"][l][r-1]
                            if other["session"]==p["session"] and other["group"]==p["group"] and past["order"]:
                                need((w,p["lot"])>(past["w"],other["lot"]),"Raskus rikub kangi või LOT-järjekorda.")
                    if (l,r)==(2,3):
                        a.setdefault('initial_w',a['w']);a.setdefault('weight_changes',[]).append(w)
                    a["changes"]+=1
            if op=='fix' and (l,r)==(2,3):
                slot=d.get('slot')
                history=a.get('weight_changes',[])
                if slot is not None:
                    slot=int(slot);need(0<=slot<=len(history),'Vigane muudatuse lahter.')
                    if slot==0:a['initial_w']=w
                    else:history[slot-1]=w
                    if slot<len(history):w=history[-1]
                elif history:history[-1]=w
                elif 'initial_w' in a:a['initial_w']=w
            a["status"]='wait' if a['status']=='skip' else a['status']
            a["w"]=w;a.pop("auto",None)
            if r<3 and p["tries"][l][r].get("auto") and not p["tries"][l][r]["order"]:
                p["tries"][l][r]["w"]=w+(2.5 if passed(a) else 0)
            if r>1:p["tries"][l][r-2]["due"]=0
    elif op=='skip_lift':
        p,l,r,a=locate(s,d['key'])
        need(not a['order'] and not settled(a),'Juba sooritatud katset ei saa X-iga asendada.')
        for entry in p['tries'][l][r-1:]:
            need(not entry['order'],'Järgmine katse on juba alanud.')
            entry.update(status='skip',w=None,due=0)
        if r>1:p['tries'][l][r-2]['due']=0
        log(s,d['key'],'Loobumine',None,'X','Sama tõsteviisi ülejäänud katsed')
    elif op=='retry':
        import copy
        p,l,r,a=locate(s,d['key']);ph=s['phase'].get(p['session'])
        need(a['status']=='done','Asenduskatse määratakse lõpetatud katsele.')
        need(not s['active'] or settled(locate(s,s['active'])[3]),'Lõpeta aktiivne katse.')
        need(ph and ph['l'] in (l,l+1),'Asenduskatse tuleb määrata enne järgmise ala algust.')
        need(not any(x['order'] for row in p['tries'][l+1:] for x in row),'Järgmine ala on alanud.')
        session=next(x for x in s['sessions'] if x['name']==p['session'])
        target_index=phase_index(session,p['group'],l,r)
        need(not any(entry['order'] and phase_index(session,x['group'],ll,rr+1)>target_index for x in s['people'] if x['session']==p['session'] for ll,row in enumerate(x['tries']) for rr,entry in enumerate(row)), 'Järgmine ring on juba alanud; asenduskatse tuleb määrata enne selle algust.')
        history=a.setdefault('history',[]);history.append({k:copy.deepcopy(v) for k,v in a.items() if k!='history'})
        w=number(d.get('w') or a['w'])
        remaining=queue(s,p['session'],p['group'],l,r)
        validation=copy.deepcopy(s);vp=athlete(validation,p['id']);vp['tries'][l][r-1]['status']='wait'
        records.validate(validation,vp,l,w)
        immediate=bool(records.matches(validation,vp,l,w)) or (l,r)==(2,3)
        a.update(w=w,status='wait',votes=[None]*3,by=[None]*3,order=0,due=0,retry=True,retry_seq=now,
                 rest_bonus=180 if immediate else max(0,3-len(remaining))*60)
        if immediate:a['retry_seq']=-1;a['retry_immediate']=True
        s['phase'][p['session']]={'index':phase_index(next(x for x in s['sessions'] if x['name']==p['session']),p['group'],l,r),'g':p['group'],'l':l,'r':r}
        s['active']='';s['clock']=None
        log(s,d['key'],'Asenduskatse',history[-1]['w'],w,'Kohtunike või žürii otsus')
    elif op=='loading_settings':
        s['equipment']={'bar':number(d['bar'],100),'collars':float(d['collars'])}
        need(0<=s['equipment']['collars']<=20,'Kontrolli lukkude koguraskust.')
    elif op=='loading_confirm':
        load=loading(s);need(load and d['key']==load['key'],'Laaditav katse muutus.')
        counts=d['counts'];need(len(counts)==9 and all(type(n)==int and 0<=n<=30 for n in counts),'Vigased kettakogused.')
        s['confirmed_load']={'key':load['key'],'counts':counts,'equipment':dict(s.get('equipment',{'bar':20,'collars':5}))}
    elif op=="withdraw":
        p=athlete(s,d["id"]);need(not s["active"] or locate(s,s["active"])[0]!=p or settled(locate(s,s["active"])[3]),"Lõpeta aktiivne katse.")
        p["out"]=clean(d["reason"])
        for row in p["tries"]:
            for a in row:
                a["due"]=0
                if not settled(a):a["status"]="skip"
    elif op=='report_settings':
        s['place']=str(d.get('place','')).strip()[:100]
    elif op=="absolute_config":
        need(set(d["ages"])<=set(s["ages"]),"Vigane arvestus.")
        s["absolute"]=list(dict.fromkeys(d["ages"]))
    elif op=="view":
        view=d["view"];need(view.get("mode") in ("live","inter","final","podium","absolute","clear","pause_auto"),"Vigane vaade.")
        view=dict(view)
        if view["mode"] in ("final","podium","absolute","inter"):
            need(view["age"] in s["ages"] and view["sex"] in ("N","M"),"Vali arvestus.")
            cohort=[p for p in s["people"] if not p["gst"] and p["bw"] and view["age"] in p["ages"] and p["sex"]==view["sex"] and (view["mode"]=="absolute" or p["cat"]==view["cat"])]
            need(cohort,"Arvestuses pole kaalutud sportlasi.")
            if view["mode"]=="inter":
                r=int(view["r"]);l=int(view["l"]);ps=[p for p in cohort if p["group"]==view["group"] and p["session"]==view["sid"]]
                need(r in (1,2,3) and l in range(3) and ps and all(p["out"] or all(settled(a) for a in p["tries"][l][:r]) for p in ps),"See voor ei ole veel lõppenud.")
                view["until"]=now+8;view["start"]=now
            else:
                need(all(p["out"] or all(settled(a) for row in p["tries"] for a in row) for p in cohort),"Arvestus ei ole veel lõppenud.")
                if view["mode"]=="absolute":need(view["age"] in s["absolute"],"Absoluutarvestus on välja lülitatud.")
                if view["mode"] in ("absolute","podium"):
                    s.setdefault("shown",[]).append([view["mode"],view["sex"],view["age"],view.get("cat") if view["mode"]=="podium" else ""])
        s["screen"]=view
    elif op=="release":
        s["slots"].pop(str(d["seat"]),None)
    elif op=="notice":
        p=athlete(s,d["id"]);l=int(d["lift"]);need(scheduled(s,p) and l in range(3),"Vali grupp.")
        s.setdefault("notices",{})[str((p["session"],p["group"],l))]=now+60
    else:raise ValueError("Tundmatu toiming.")
    advance_rounds(s, now)
    s["rev"]+=1


def racks(d):
    values=[str(v).strip()[:20] for v in d["rack"]]
    need(len(values)==3,"Sisesta puki kõrgused.")
    return values


def opener_ok(s,p,l,now):
    sid=p["session"];g=p["group"]
    if not sid:return
    sess=next(x for x in s["sessions"] if x["name"]==sid)
    phase=s["phase"].get(sid);groups=participating_groups(s,sid);gi=groups.index(g)
    if phase:need(phase["index"]<phase_index(sess,g,l,1),"Grupp on alustanud.")
    if s.get("notices",{}).get(str((sid,g,l)),0)>now:return
    if gi==0:
        deadline=sess["start"] if l==0 else s["pause"]
        if deadline:need(now<=deadline-180,"Algraskuse muutmise tähtaeg on möödas.")
    elif phase and phase["index"]==phase_index(sess,groups[gi-1],l,3):
        need(len(queue(s,sid,groups[gi-1],l,3))>3,"Eelmisel grupil on jäänud kuni kolm katset.")


def gl(s,p,age=None):
    score=rankdata(p,s,age)[1]
    if not score or not p["bw"]:return 0
    coeff={("Classic","M"):(1199.72839,1025.18162,.00921),("Classic","N"):(610.32796,1045.59282,.03048),
           ("Equipped","M"):(1236.25115,1449.21864,.01644),("Equipped","N"):(758.63878,949.31382,.02435)}
    a,b,c=coeff[(s["mode"],p["sex"])]
    return score*100/(a-b*math.exp(-c*p["bw"]))


def ranked(s,age,sex,cat=None):
    ps=[p for p in s["people"] if age in p["ages"] and p["sex"]==sex and (not cat or cat==p["cat"])
        and not p["gst"] and rankdata(p,s,age)[1]]
    return sorted(ps,key=lambda p:(-(rankdata(p,s,age)[1] if cat else gl(s,p,age)),p["bw"],rankdata(p,s,age)[2]))


PLATES=[25,20,15,10,5,2.5,1.25,.5,.25]
def loading(s):
    current=locate(s,s['active']) if s.get('active') else None
    target=s['active'] if current and not settled(current[3]) else next_attempt(s) or s.get('active')
    if not target:return None
    p,l,r,a=locate(s,target)
    equipment={'bar':20,'collars':5}
    confirmed=s.get('confirmed_load',{})
    if confirmed.get('key')==target:
        counts=confirmed['counts'];error=''
    else:
        remainder=round(((a['w'] or 0)-equipment['bar']-equipment['collars'])*100/2)
        counts=[]
        for plate in PLATES:
            count=max(0,int(remainder//round(plate*100)));counts.append(count);remainder-=round(plate*100)*count
        error='Raskust ei saa selle kangi ja kettakomplektiga laadida.' if remainder else ''
    weight=equipment['bar']+equipment['collars']+2*sum(w*n for w,n in zip(PLATES,counts))
    nxt=None
    sessions=s['sessions'];found=False
    for session in sessions:
        if session['name']==p['session']:found=True
        if not found:continue
        start=phase_index(session,p['group'],l,r) if session['name']==p['session'] else 0
        for i in range(start,len(session['groups'])*9):
            ll,rem=divmod(i,len(session['groups'])*3);gi,rr=divmod(rem,3)
            pending=[x for x in queue(s,session['name'],session['groups'][gi],ll,rr+1) if key(x,ll,rr+1)!=target]
            if pending:
                x=pending[0]
                if x['tries'][ll][rr]['w']:nxt={'key':key(x,ll,rr+1),'weight':x['tries'][ll][rr]['w'],'rack':x['rack'],'lift':ll}
                return dict(key=target,counts=counts,weight=weight,rack=p['rack'],lift=l,next=nxt,error=error,confirmed=confirmed.get('key')==target)
    return dict(key=target,counts=counts,weight=weight,rack=p['rack'],lift=l,next=nxt,error=error,confirmed=confirmed.get('key')==target)
