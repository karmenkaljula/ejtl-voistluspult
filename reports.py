"""Offline meet reports and Office Open XML exports; Python standard library only."""
import io
import zipfile
from html import escape
import meet
import records

LIFTS=['Kükk','Surumine','Jõutõmme','Kogusumma']
WIDE=['Vanuseklass','Kaaluklass','Kükk','Küki staatus','Surumine','Surumise staatus','Jõutõmme','Jõutõmbe staatus','Kogusumma','Kogusumma staatus','Küki omanik','Küki kuupäev','Surumise omanik','Surumise kuupäev','Jõutõmbe omanik','Jõutõmbe kuupäev','Kogusumma omanik','Kogusumma kuupäev']
def cell(v,style=0):return (v,style)
def text(c):return c[0] if isinstance(c,tuple) else c
def style(c):return c[1] if isinstance(c,tuple) else 0
def cname(n):
    out=''
    while n:n,r=divmod(n-1,26);out=chr(65+r)+out
    return out

def workbook(sheets):
    """Strings are inline strings, never formulas, including imported athlete names."""
    out=io.BytesIO();ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    def xml(v):return escape(str(v),quote=True)
    with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+''.join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in range(1,len(sheets)+1))+'</Types>')
        z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        z.writestr('xl/workbook.xml',f'<workbook xmlns="{ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+''.join(f'<sheet name="{xml(name)}" sheetId="{i}" r:id="rId{i}"/>' for i,(name,_) in enumerate(sheets,1))+'</sheets></workbook>')
        z.writestr('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+''.join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1,len(sheets)+1))+f'<Relationship Id="rId{len(sheets)+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
        z.writestr('xl/styles.xml',f'''<styleSheet xmlns="{ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDF2E3"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFDADA"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="2" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>''')
        for i,(name,rows) in enumerate(sheets,1):
            width=max((len(r) for r in rows),default=1);cols=''.join(f'<col min="{c}" max="{c}" width="{min(35,max(12,max((len(str(text(r[c-1]))) if len(r)>=c else 0 for r in rows[1:]),default=12)+2))}" customWidth="1"'+(' style="4"' if name=='Rekordimall' and c==2 else '')+'/>' for c in range(1,width+1))
            data=[]
            for ri,row in enumerate(rows,1):
                cells=[]
                for ci,c in enumerate(row,1):
                    v=text(c);st=3 if ri==1 else style(c);ref=f'{cname(ci)}{ri}'
                    if v is None:v=''
                    if isinstance(v,(int,float)):cells.append(f'<c r="{ref}" s="{st}"><v>{v}</v></c>')
                    else:cells.append(f'<c r="{ref}" s="{st}" t="inlineStr"><is><t xml:space="preserve">{xml(v)}</t></is></c>')
                data.append(f'<row r="{ri}">'+''.join(cells)+'</row>')
            z.writestr(f'xl/worksheets/sheet{i}.xml',f'<worksheet xmlns="{ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>{cols}</cols><sheetData>'+''.join(data)+'</sheetData><pageSetup orientation="landscape" paperSize="9"/></worksheet>')
    return out.getvalue()

def template():
    info=[['Rekordite Exceli mall – juhis'],['Täida leht Rekordimall. Üks vanuseklass ja kaaluklass real.'],['Kopeeri A:J ilma päiseta; omanike ja kuupäevadega A:R.'],['Kaaluklass on tekst: -74, 105+. Staatus: Norm või Rekord.'],['Puuduva tulemuse puhul jäta nii tulemus kui staatus tühjaks.'],['Kümnendmärk koma või punkt. Kuupäev tekstina: pp.kk.aaaa.'],['Naised ja mehed kleebi programmis eri väljadesse.'],['Eesti tabelis sobivad Noored, Juuniorid, Open, M1, M2, M3, M4.'],['Muus võistluses peab vanuseklass vastama kleepimisvälja arvestusele.'],['Allpool olevad näited on ainult vormistusnäited, mitte kehtivad rekordid.']]
    return workbook([('Juhis',info),('Rekordimall',[WIDE]+[['',cell('',4)]+['']*16 for _ in range(30)]),('Näidis – mitte pärisrekordid',[WIDE,['Koolinoored','-74',130,'Norm',100,'Norm',140,'Norm',355,'Norm']])])

def finished(s):
    return bool(s['people']) and all(p.get('out') or all(a['status'] in ('done','skip') for row in p['tries'] for a in row) for p in s['people'])

def report(s):
    complete=finished(s);title=s.get('title','Võistlus')+' · '+s.get('date','')+(' · LÕPPTULEMUSED' if complete else ' · ESIALGNE SEIS')
    heads=['Arvestus','Sugu','Klass','Koht','LOT','Nimi','Klubi','Sünniaasta','Kehakaal']+[f'{l} {r}' for l in LIFTS[:3] for r in (1,2,3)]+['Parim kükk','Parim surumine','Parim jõutõmme','Kogusumma','GL','Staatus']
    protocol=[heads];absolute=[['Arvestus','Sugu','Koht','LOT','Nimi','Klubi','Klass','Kehakaal','Kogusumma','GL']]
    def catkey(c):return (float(c.replace('−','').replace('-','').replace('+','')),c.endswith('+'))
    for age in s['ages']:
        for sex in ['N','M']:
            people=[p for p in s['people'] if age in p['ages'] and p['sex']==sex]
            for cat in sorted({p['cat'] for p in people},key=catkey):
                ranked=meet.ranked(s,age,sex,cat);places={p['id']:i+1 for i,p in enumerate(ranked)}
                for p in sorted([p for p in people if p['cat']==cat],key=lambda p:(places.get(p['id'],9999),p.get('lot') or 9999)):
                    scores,total,_=meet.rankdata(p,s,age);attempts=[]
                    for l,row in enumerate(p['tries']):
                        for i,a in enumerate(row):
                            if a['status']=='done':attempts.append(cell(f"{records.counted_weight(s,p,l,i,age):g} {'✓' if meet.passed(a) else '✗'}",1 if meet.passed(a) else 2))
                            elif a['status']=='skip':attempts.append('Loobus')
                            else:attempts.append('Ootel'+(f" ({a['w']:g})" if a.get('w') else ''))
                    status='Võistlusväline' if p['gst'] else p.get('out') or ('Kogusummata' if not total else '')
                    protocol.append([age,sex,cat,places.get(p['id'],''),p.get('lot'),p['first']+' '+p['last'],p['club'],p['year'],p['bw'],*attempts,*[v or '' for v in scores],total or '',round(meet.gl(s,p,age),4) if total else '',status])
            if age in s.get('absolute',[]):
                for i,p in enumerate(meet.ranked(s,age,sex),1):absolute.append([age,sex,i,p.get('lot'),p['first']+' '+p['last'],p['club'],p['cat'],p['bw'],meet.rankdata(p,s,age)[1],round(meet.gl(s,p,age),4)])
    current,events=records.standings(s);ach=[['Sari','Sugu','Vanuseklass','Klass','Tõste','Nimi','Tulemus','Eelmine tulemus','Eelmine staatus','Kuupäev']]
    people={p['id']:p for p in s['people']}
    for e in events:
        if not e['final']:continue
        r=current[e['record']];p=people[e['pid']]
        ach.append([r['series'],r['sex'],r['age'],r['cat'],LIFTS[r['lift']],p['first']+' '+p['last'],e['value'],e['previous'],e['previous_kind'],s.get('date','')])
    # Only final records enter the final register. Provisional achievements remain on screens.
    final=[dict(r) for r in s.get('records',[])]
    for e in events:
        if e['final']:
            p=people[e['pid']];final[e['record']].update(value=e['value'],kind='Rekord',holder=p['first']+' '+p['last'],date=s.get('date',''))
    register=[['Sari','Võistlusviis','Sugu','Vanuseklass','Tõste','Klass','Tulemus','Staatus','Omanik','Sünniaasta','Klubi','Kehakaal','Võistlus / koht','Kuupäev']]
    for r in sorted(final,key=lambda r:(r['series'],r['mode'],r['sex'],list(records.AGES.values()).index(r['age']) if r['age'] in records.AGES.values() else 99,r['age'],r['lift'],catkey(r['cat']))):
        new=next((people[e['pid']] for e in reversed(events) if e['final'] and records.key(s['records'][e['record']])==records.key(r)),None)
        register.append([r['series'],'Klassikaline' if r['mode']=='Classic' else 'Varustusega',r['sex'],r['age'],LIFTS[r['lift']],r['cat'],r['value'],r['kind'],r.get('holder',''),new['year'] if new else '',new['club'] if new else '',new['bw'] if new else '',s.get('title','') if new else '',r.get('date','')])
    notes=[['Võistluse aruanne'],[title],['✓ Katse loeb (roheline); ✗ katse ei loe (punane). Ootel raskus ei ole tulemus.'],['Eesti rekordite tabel on võistlusjärgne arvestus, mitte ametlik kinnitus.'],['Seniste rekordite sünniaasta, klubi, kehakaal ja koht puuduvad, kui neid algandmetes ei olnud.'],['Võistlusvälised osalejad on protokollis, kuid ei osale paremusjärjestuses ega rekordiarvestuses.']]
    return title,[('Info',notes),('Täisprotokoll',protocol),('Absoluutarvestused',absolute),('Püstitatud rekordid',ach),('Rekorditabel',register)]

def export_sheets(s,sex=None):
    """Never combine men's and women's absolute rankings in a sheet."""
    title,source=report(s);result=[source[0]]
    for sx in ([sex] if sex in ('N','M') else ['N','M']):
        prefix='Naised' if sx=='N' else 'Mehed'
        for index,(name,rows) in enumerate(source[1:],1):
            column=2 if index==4 else 1
            selected=[row for row in rows[1:] if row[column]==sx]
            if index==1:
                guests=[row for row in selected if row[-1]=='Võistlusväline']
                selected=[row for row in selected if row[-1]!='Võistlusväline']
                result.append((prefix+' võistlusvälised',[rows[0],*guests]))
            result.append(((prefix+' '+name)[:31],[rows[0],*selected]))
    return title,result

def html_report(s):
    title,sheets=export_sheets(s)
    out=['<!doctype html><html lang="et"><meta charset="utf-8"><title>'+escape(title)+'</title><style>@font-face{font-family:Barlow;src:url(/assets/barlow.ttf)}body{font-family:Barlow,Arial,sans-serif;font-size:10px;color:#101820}h1{font-size:20px}h2{font-size:15px;margin-top:8mm}table{border-collapse:collapse;width:100%;margin-bottom:5mm}th,td{border:1px solid #bbb;padding:3px;text-align:left;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}h3{break-after:avoid}thead{display:table-header-group}tr{break-inside:avoid}th{background:#dbeafe}.s1{background:#ddf2e3;color:#075b2b}.s2{background:#ffdada;color:#991b1b}section{break-before:page}section:first-of-type{break-before:auto}@page{size:A4 landscape;margin:8mm}@media print{.controls{display:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style><div class="controls"><button onclick="print()">Prindi / salvesta PDF-ina</button> <a href="/full-report.xlsx" download="Voistluse-taisprotokoll.xlsx">Laadi Excel</a><p>PDF: A4, rõhtpaigutus; lülita brauseri päised/jalused välja.</p></div><h1>'+escape(title)+'</h1><p>✓ Katse loeb · ✗ Katse ei loe. Eesti rekordid vajavad ametlikku kinnitamist.</p>']
    for name,rows in sheets[1:]:
        # Group record register by series/mode/sex/age/lift for EJTL-style sections.
        groups=[]
        if name.endswith('Rekorditabel'):
            for row in rows[1:]:
                label=' · '.join(map(str,row[:5]))
                if not groups or groups[-1][0]!=label:groups.append((label,[rows[0][5:]]))
                groups[-1][1].append(row[5:])
        else:groups=[(name,rows)]
        out.append('<section><h2>'+escape(name)+'</h2>')
        for label,data in groups:
            if label!=name:out.append('<h3>'+escape(label)+'</h3>')
            out.append('<table><thead><tr>'+''.join('<th>'+escape(str(c))+'</th>' for c in data[0])+'</tr></thead><tbody>')
            for row in data[1:]:out.append('<tr>'+''.join(f'<td class="s{style(c)}">'+escape(str(text(c) if text(c) is not None else ''))+'</td>' for c in row)+'</tr>')
            out.append('</tbody></table>')
        if len(rows)==1:out.append('<p>Andmed puuduvad.</p>')
        out.append('</section>')
    out.append('<script>document.fonts.ready.then(()=>setTimeout(()=>print(),200))</script></html>')
    return ''.join(out).encode()

def publication(s,sex):
    """One sex per public PDF. Sections share the same ranking/record source as the meet."""
    import json,base64
    from pathlib import Path
    title,sheets=report(s);sections=[]
    def add(title,heads,rows,widths=None,attempts=None):
        sections.append(dict(title=title,heads=heads,rows=rows,widths=widths or {},attempts=attempts or []))
    protocols=sheets[1][1]
    for guest in (False,True):
        for age in s['ages']:
            rows=[r for r in protocols[1:] if r[0]==age and r[1]==sex and (r[-1]=='Võistlusväline')==guest]
            if not rows:continue
            groups=[]
            for cat in dict.fromkeys(r[2] for r in rows):
                selected=[]
                for r in rows:
                    if r[2]!=cat:continue
                    cells=[r[3] if r[3] else 'v.a' if guest else '–',r[5],r[7],r[6],r[8]]
                    cells += [{'content':str(text(c)).replace(' ✓','').replace(' ✗',''),'result':style(c)} for c in r[9:18]]
                    cells += r[18:23]
                    selected.append(cells)
                groups.append({'label':cat,'rows':selected})
            add(('VÕISTLUSVÄLISED · ' if guest else '')+age+' · '+('NAISED' if sex=='N' else 'MEHED'),['Koht','Nimi','Sünd','Klubi','Kaal','K 1','K 2','K 3','S 1','S 2','S 3','J 1','J 2','J 3','Kükk','Surumine','Tõmme','Kogusumma','GL'],groups,{'0':9,'1':36,'2':11,'3':35,'4':12},list(range(5,14)))
    for age in s.get('absolute',[]):
        rows=[r for r in sheets[2][1][1:] if r[0]==age and r[1]==sex]
        if rows:add('ABSOLUUTARVESTUS · '+age,['Koht','Nimi','Klubi','Klass','Kehakaal','Kogusumma','GL'],[{'label':'','rows':[[r[2],r[4],r[5],r[6],r[7],r[8],r[9]] for r in rows]}])
    rows=[r for r in sheets[3][1][1:] if r[1]==sex]
    add('PÜSTITATUD REKORDID',['Sari','Vanuseklass','Klass','Tõste','Nimi','Tulemus','Eelmine','Eelmine staatus','Kuupäev'],[{'label':'','rows':[[r[i] for i in [0,2,3,4,5,6,7,8,9]] for r in rows]}])
    groups=[]
    for r in sheets[4][1][1:]:
        if r[2]!=sex:continue
        label=' · '.join(str(v) for v in [r[0],r[1],r[3],r[4]])
        if not groups or groups[-1]['label']!=label:groups.append({'label':label,'rows':[]})
        groups[-1]['rows'].append(r[5:])
    add('UUENDATUD REKORDITABEL',['Klass','Tulemus','Staatus','Rekordiomanik','Sünd','Klubi','Kehakaal','Võistlus / koht','Kuupäev'],groups)
    payload={'title':s['title'],'date':s.get('date',''),'place':s.get('place',''),'sex':sex,'finished':finished(s),'sections':sections,'font':base64.b64encode((Path(__file__).parent/'assets/barlow.ttf').read_bytes()).decode()}
    data=json.dumps(payload,ensure_ascii=False).replace('<','\\u003c')
    return ('''<!doctype html><html lang="et"><meta charset="utf-8"><title>PDF-protokoll</title><style>body{font:18px Arial;padding:30px}button{font:inherit;padding:12px}</style><h1>Võistluse PDF-protokoll</h1><p id="status">Koostan PDF-i…</p><button id="download" disabled>Laadi PDF uuesti alla</button><script src="/assets/jspdf.js"></script><script src="/assets/autotable.js"></script><script>const data='''+data+''';
function build(){
 const doc=new jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
 doc.addFileToVFS('Barlow.ttf',data.font);doc.addFont('Barlow.ttf','Barlow','normal');doc.setFont('Barlow');
 const sx=data.sex==='N'?'NAISED':'MEHED';let y=30;
 const heading=()=>{doc.setFontSize(15);doc.setTextColor(15,20,25);doc.text(data.title,10,12);doc.setFontSize(10);doc.text(sx+' · '+data.date+(data.place?' · '+data.place:'')+(data.finished?'':' · ESIALGNE SEIS'),10,19);};heading();
 data.sections.forEach((section,index)=>{
  if(index){doc.addPage();heading();y=30;}
  doc.setFontSize(12);doc.text(section.title,10,y);y+=6;
  if(!section.rows.length||!section.rows.some(g=>g.rows.length)){doc.setFontSize(10);doc.text('Andmed puuduvad.',10,y);return;}
  section.rows.forEach(group=>{
   if(y>170){doc.addPage();heading();y=30;}
   if(group.label){doc.setFontSize(10);doc.text(group.label,10,y);y+=3;}
   doc.autoTable({startY:y,margin:{left:10,right:10,top:28,bottom:13},head:section.attempts.length?[[...section.heads.slice(0,5).map(content=>({content,rowSpan:2})),...['KÜKK','SURUMINE','JÕUTÕMME'].map(content=>({content,colSpan:3,styles:{halign:'center'}})),...section.heads.slice(14).map(content=>({content,rowSpan:2}))],['1.','2.','3.','1.','2.','3.','1.','2.','3.']]:[section.heads],body:group.rows.map(r=>r.map(c=>c==null?'':c)),theme:'plain',styles:{font:'Barlow',fontStyle:'normal',fontSize:8,cellPadding:1.2,textColor:[15,20,25],overflow:'linebreak',lineColor:[200,205,210],lineWidth:0.1},headStyles:{fillColor:[232,238,243],fontStyle:'normal'},columnStyles:Object.fromEntries(Object.entries(section.widths).map(([k,v])=>[k,{cellWidth:v}])),rowPageBreak:'avoid',
    didParseCell:h=>{if(h.section==='body'&&h.cell.raw&&h.cell.raw.result){h.cell.styles.textColor=h.cell.raw.result===1?[0,110,55]:[180,25,30];}},
    didDrawCell:h=>{if(h.section==='body'&&h.cell.raw&&h.cell.raw.result===2){doc.setDrawColor(180,25,30);doc.setLineWidth(.2);doc.line(h.cell.x+1,h.cell.y+h.cell.height/2,h.cell.x+h.cell.width-1,h.cell.y+h.cell.height/2);}},
    didDrawPage:()=>heading()});y=doc.lastAutoTable.finalY+6;
  });
 });
 const pages=doc.getNumberOfPages();for(let i=1;i<=pages;i++){doc.setPage(i);doc.setFontSize(8);doc.setTextColor(80);doc.text('Roheline: katse loeb · Punane läbikriipsutatud: katse ei loe',10,204);doc.text(i+' / '+pages,280,204);}
 doc.save((data.sex==='N'?'Naiste':'Meeste')+'-protokoll-'+(data.date||'voistlus')+'.pdf');document.getElementById('status').textContent='PDF on koostatud. Fail sobib kodulehele üleslaadimiseks.';document.getElementById('download').disabled=false;
}
document.getElementById('download').onclick=build;try{build();}catch(e){document.getElementById('status').textContent='PDF-i loomine ebaõnnestus: '+e.message;}
</script></html>''').encode()
