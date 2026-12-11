"""Rekorditabelid, katseraskuste kontroll ja võistlusesisesed rekorditähised."""
import re
from decimal import Decimal
from datetime import date

AGES={'Noored':'Sub-Junior','Juuniorid':'Junior','Avatud':'Open','Sub-Junior':'Sub-Junior','Junior':'Junior','Open':'Open',**{f'M{i}':f'M{i}' for i in range(1,5)}}
LIFTS={'Kükk':0,'Surumine':1,'Lamades surumine':1,'Jõutõmme':2,'Kogusumma':3}

def passed(a):return a['status']=='done' and a['votes'].count('white')>=2

def age_classes(s,p):
    try:
        age=int(s.get('date','')[:4])-int(p['year'])
    except (ValueError,TypeError):return set()
    if age<14:return set()
    if age<=18:return {'Sub-Junior','Junior','Open'}
    if age<=23:return {'Junior','Open'}
    return {'Open',*[f'M{i}' for i in range(1,min(4,(age-40)//10+1)+1)]} if age>=40 else {'Open'}

def applies(s,p,row):
    if p['gst'] or row['mode']!=s['mode'] or row['sex']!=p['sex'] or row['cat']!=p['cat']:return False
    return row['age'] in (age_classes(s,p) if row['series']=='Eesti' else {AGES.get(a,a) for a in p['ages']})

def key(row):return [row[k] for k in ('series','mode','discipline','sex','age','cat','lift')]
def permission(row):return row['series']+'|'+row['age']
def allowed(s,row):return permission(row) in s.get('record_allowed',[])
def tracking(s,row):return row['series'] not in s.get('record_disabled',[])

def best(p,l):return max([a['w'] for a in p['tries'][l] if passed(a)]+[0])

def history(s,include_invalid=False):
    values={};events=[]
    for p in s['people']:
        if not include_invalid and any(all(a['status'] in ('done','skip') for a in row) and not any(passed(a) for a in row) for row in p['tries']):continue
        if not include_invalid and p.get('out') and not all(best(p,l) for l in range(3)):continue
        for l,tries in enumerate(p['tries']):
            for i,a in enumerate(tries):
                if passed(a):events.append((a['order'],p,l,i,a))
    for _,p,l,i,a in sorted(events,key=lambda e:e[0]):
        scores=values.setdefault(p['id'],[0,0,0]);scores[l]=max(scores[l],a['w'])
        yield p,l,i,a,scores[:]

def replay(s):
    """Replay actual attempts once; derive each entered division independently."""
    rows=[dict(r) for r in s.get('records',[])]
    achievements=[]; counted={}; division_scores={}
    for p,l,i,a,raw_scores in history(s,include_invalid=True):
        attempt_key=f"{p['id']}.{l}.{i+1}"
        ages=set(age_classes(s,p))|{AGES.get(x,x) for x in p['ages']}
        eligible=[(index,row) for index,row in enumerate(rows) if tracking(s,row) and applies(s,p,row)]
        values={}
        for age in ages:
            previous=division_scores.setdefault((p['id'],age),[0,0,0])
            potential=previous[:];potential[l]=max(potential[l],a['w'])
            qualifies=any(row['age']==age and (potential[l] if row['lift']==l else sum(potential) if row['lift']==3 and l==2 and all(potential) else -1)>=row['value']+(0 if row['kind']=='Norm' else .5)-1e-8 for _,row in eligible)
            # A single entered division retains its valid record attempt. In a
            # parallel division only that division's own record earns fractions.
            value=a['w'] if len(p['ages'])<2 or qualifies else float(Decimal(str(a['w']))//Decimal('2.5')*Decimal('2.5'))
            values[age]=value
            previous[l]=max(previous[l],value)
        counted[attempt_key]={**values,**{age:values.get(AGES.get(age,age),a['w']) for age in p['ages']}}
        invalid=any(all(x['status'] in ('done','skip') for x in row) and not any(passed(x) for x in row) for row in p['tries']) or (p.get('out') and not all(best(p,j) for j in range(3)))
        for index,row in eligible:
            if invalid:continue
            scores=division_scores.get((p['id'],row['age']),raw_scores)
            # Individual records always use the actual lift. Totals use the
            # corresponding age division's counted lifts.
            v=raw_scores[l] if row['lift']==l else sum(scores) if row['lift']==3 and l==2 and all(scores) else None
            if v is not None and v>=row['value']+(0 if row['kind']=='Norm' else .5)-1e-8:
                final=all(best(p,j) for j in range(3))
                achievements.append(dict(pid=p['id'],key=attempt_key,record=index,value=v,final=final,previous=row['value'],previous_kind=row['kind'],date=s.get('date','')))
                row.update(value=v,kind='Rekord',holder=p['first']+' '+p['last'],pid=p['id'],date=s.get('date',''))
    return rows,achievements,counted

def standings(s):return replay(s)[:2]

def counted_weight(s,p,l,i,age,values=None):
    a=p['tries'][l][i]
    if not passed(a) or not age:return a['w']
    values=replay(s)[2] if values is None else values
    return values.get(f"{p['id']}.{l}.{i+1}",{}).get(age,a['w'])

def matches(s,p,l,w,rows=None,counted=None):
    if rows is None or counted is None:
        current,_,weights=replay(s)
        if rows is None:rows=current
        if counted is None:counted=weights
    result=[]
    for i,row in enumerate(rows):
        if not tracking(s,row) or not applies(s,p,row):continue
        scores=[max([counted_weight(s,p,j,n,row['age'],counted) for n,a in enumerate(p['tries'][j]) if passed(a)]+[0]) for j in (0,1)]
        value=w if row['lift']==l else sum(scores)+w if row['lift']==3 and l==2 and all(scores) else None
        if value is not None and value>=row['value']+(0 if row['kind']=='Norm' else .5)-1e-8:
            result.append(dict(record=i,series=row['series'],age=row['age'],lift=row['lift'],value=value,permitted=allowed(s,row) and (row['series']!='Eesti' or row['age'] in {AGES.get(a,a) for a in p['ages']})))
    return result

def validate(s,p,l,w,prior=None):
    if Decimal(str(w))*2 != (Decimal(str(w))*2).to_integral_value():raise ValueError('Katseraskus peab olema 0,5 kg sammuga.')
    exceptional=any(x['permitted'] for x in matches(s,p,l,w))
    normal=Decimal(str(w))%Decimal('2.5')==0
    if not normal and not exceptional:raise ValueError('Raskus ei ole 2,5 kg kordne ja lubatud rekordierand puudub. Kontrolli rekorditabeleid ja võistluse rekordiseadeid.')
    if prior and passed(prior):
        if w<prior['w']+(.5 if exceptional else 2.5)-1e-8:raise ValueError('Järgmine raskus peab kasvama vähemalt 2,5 kg, lubatud rekordikatsel vähemalt 0,5 kg.')
    elif prior and w<prior['w']:raise ValueError('Ebaõnnestunud katse raskust ei saa vähendada.')

def parse_rows(raw):
    result=[];seen=set()
    for n,r in enumerate(raw,1):
        try:
            series=str(r['series']).strip();mode={'Klassikaline':'Classic','Varustusega':'Equipped','Classic':'Classic','Equipped':'Equipped'}[r['mode']]
            discipline=r['discipline'];sex=r['sex'].upper();age=AGES.get(r['age'],r['age'].strip());cat=r['cat'].strip().replace('-','−')
            cat=cat.replace('kg','').replace(' ','')
            if cat.startswith('+'):cat=cat[1:]+'+'
            if cat and cat[0].isdigit() and not cat.endswith('+'):cat='−'+cat
            if not re.fullmatch(r'(?:−[0-9]+(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?\+)',cat):raise ValueError('Vigane kaaluklass.')
            if series=='Eesti' and age not in set(AGES.values()):raise ValueError('Eesti vanuseklass: Noored, Juuniorid, Open või M1–M4.')
            lift=LIFTS[r['lift']];value=float(Decimal(str(r['value']).replace(',','.')));kind=r['kind']
            if not series or sex not in ('N','M') or discipline!='Kolmevõistlus' or value<=0 or value>5000 or value*2!=int(value*2) or kind not in ('Rekord','Norm') or not age:raise ValueError('Kontrolli andmeid. Praegu on toetatud kolmevõistlus.')
            row=dict(series=series,mode=mode,discipline=discipline,sex=sex,age=age,cat=cat,lift=lift,value=value,kind=kind,holder=r.get('holder',''),date=r.get('date',''))
            ident=tuple(key(row))
            if ident in seen:raise ValueError('Sama rekordi kohta on mitu rida.')
            seen.add(ident);result.append(row)
        except (KeyError,ValueError,ArithmeticError,OverflowError) as e:raise ValueError(f'Rekorditabeli rida {n}: {e}') from e
    if not result:raise ValueError('Rekorditabel on tühi.')
    return result

def overview(s):
    rows,events,counted=replay(s);hits={};confirmed={}
    for p in s['people']:
        for l,tries in enumerate(p['tries']):
            for i,a in enumerate(tries):
                if a['w'] and a['status']=='wait':hits[f"{p['id']}.{l}.{i+1}"]=matches(s,p,l,a['w'],rows,counted)
    for e in events:
        row=rows[e['record']];confirmed.setdefault(e['key'],[]).append(dict(series=row['series'],age=row['age'],lift=row['lift'],final=e['final']))
    return dict(rows=rows,hits=hits,achievements=confirmed)
