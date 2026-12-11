/* Paberlehed ja valikulised sportlase lisaandmed. */
let printLaunched=false;
const printDocs=[['order','Kaalumisjärjekord'],['equipment','Varustuse kontrolli lehed'],['weigh','Kaalumislehed'],['athlete','Võistlejakaardid kaalumisele'],['attempts','Nimelised katsekaardid'],['racks','Puki kõrguste lehed']];
const triText=v=>v===true?'JAH':v===false?'EI':'–';
const triValue=id=>val(id)==='yes'?true:val(id)==='no'?false:null;
function triSelect(id,label,value){return field(label,id,'<select>'+[['','Määramata'],['yes','Jah'],['no','Ei']].map(([v,t])=>'<option value="'+v+'"'+((value===true?'yes':value===false?'no':'')===v?' selected':'')+'>'+t+'</option>').join('')+'</select>');}
function personalFields(){return '<details><summary>Varasemad parimad tulemused ja surumise valikud (valikuline)</summary><p class="sub">Sama võistlusviisi parimad võistlustulemused. Teadmata tulemused jäta tühjaks.</p><div class="fields">'+[0,1,2].map(i=>input('pb'+i,['Parim kükk','Parim surumine','Parim jõutõmme'][i])).join('')+triSelect('blocks','Jalaplokid',false)+triSelect('liftoff','Liftoff',true)+'</div></details>';}
function allPrintGroups(){return s.sessions.flatMap(session=>session.groups.map(g=>({session:session.name,group:g})));}
function printingView(){return panel('Võistluse täisprotokoll',input('reportPlace','Võistluse toimumiskoht','text',s.place||'')+button('Salvesta koht','report_settings')+'<p>Kõik katsed, lõpptulemused, absoluutarvestused ja rekordid. Poolelioleva võistluse väljund on esialgne.</p><div class="row"><a class="btn" href="/full-report?sex=N" target="_blank">Naiste protokoll PDF</a><a class="btn" href="/full-report?sex=M" target="_blank">Meeste protokoll PDF</a><a class="btn" href="/full-report.xlsx?sex=N" download="Naiste-protokoll.xlsx">Naiste Excel</a><a class="btn" href="/full-report.xlsx?sex=M" download="Meeste-protokoll.xlsx">Meeste Excel</a></div>')+panel('Printimine','<p class="sub">Vali kogu võistlus, üks grupp või üks sportlane. Nimelised dokumendid trüki pärast LOT-loosi. Uue loosi järel prindi need uuesti.</p><div class="fields">'+select('printScope','Grupp',option('','Kõik grupid')+allPrintGroups().map((g,i)=>option(i,g.session+' · '+groupLabel(g.group))).join(''))+select('printPerson','Sportlane',option('','Kõik valitud grupi sportlased')+ordered().map(p=>option(p.id,p.first+' '+p.last+' · LOT '+(p.lot||'–'))).join(''))+select('printDiscipline','Katsekaartide komplekt',option('three','Kolmevõistlus · 11 kaarti')+option('bench','Üksikala surumine · 5 kaarti'))+'</div>'+(!s.draws?'<p class="note">LOT-numbrid on veel loosimata.</p>':'')+printDocs.map(([id,label])=>'<div class="printChoice"><label class="check"><input type="checkbox" name="printDocs" value="'+id+'" checked>'+label+'</label>'+button('Prindi eraldi','printdoc',attr('doc',id))+'</div>').join('')+'<div class="printChoice"><label class="check"><input type="checkbox" id="printBlank">Prindi tühjad katsekaardid varuks</label><label>Komplektide arv<input id="printCopies" type="number" min="1" max="100" value="10"></label>'+button('Prindi varukaardid','printdoc',attr('doc','blank'))+'</div><div class="row">'+button('Prindi kogu komplekt','printdoc',attr('doc','all'),'main')+'</div><p class="sub">Varukomplektide arv kehtib kogu võistlusele. Üksikala valik muudab siin ainult katsekaartide vormi.</p>');}
function openPrint(doc){
 const docs=doc==='all'?checks('printDocs'):[doc];if(doc==='all'&&$('printBlank').checked)docs.push('blank');
 if(!docs.length)return statusMsg('Vali vähemalt üks dokument.');
 const copies=Number(val('printCopies'));if(docs.includes('blank')&&(!Number.isInteger(copies)||copies<1||copies>100))return statusMsg('Varukomplektide arv peab olema täisarv 1–100.');
 const q=new URLSearchParams({docs:docs.join(','),scope:val('printScope'),person:val('printPerson'),discipline:val('printDiscipline'),copies:String(copies||10)});
 window.open('/print?'+q.toString(),'_blank');
}
function selectedPrintGroups(params){
 let groups=weighingSections();const scope=params.get('scope'),person=params.get('person');
 if(scope!==null&&scope!==''){const selected=allPrintGroups()[Number(scope)];groups=selected?groups.filter(g=>g.session===selected.session&&g.group===selected.group):[];}
 if(person)groups=groups.map(g=>({...g,ages:g.ages.map(a=>({...a,people:a.people.filter(p=>String(p.id)===person)})).filter(a=>a.people.length)})).filter(g=>g.ages.length);
 return groups;
}
function paperHeader(title,g){return '<header class="paperHeader"><h1>'+esc(s.title)+'</h1><h2>'+esc(title)+'</h2>'+(g?'<p>'+esc(g.session?g.session+' · ':'')+esc(g.missing?g.group:groupLabel(g.group))+'</p>':'')+'<p>'+esc(s.date)+' · '+esc(s.weigh)+'</p></header>';}
function printTable(heads,rows,cls=''){return '<table class="paperTable '+cls+'"><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(c=>'<tr>'+c.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';}
function athleteLine(p){return tag(p)+(p.gst?' · VV':'')+(p.ages.length>1?'<small>'+p.ages.map(esc).join(', ')+'</small>':'');}
function groupPaper(g,type){
 let body=paperHeader(type==='equipment'?'Varustuse kontrolli leht':type==='order'?'Kaalumisjärjekord':type==='weigh'?'Kaalumisleht':'Puki kõrguste leht',g);
 if(g.missing)body+='<p class="paperWarning">Määra sportlastele võistlusgrupp.</p>';
 for(const a of g.ages){body+='<h3 class="paperAge">'+esc(a.age)+'</h3>';const cats=[...new Set(a.people.map(p=>p.sex+'|'+p.cat))];
  for(const key of cats){const people=a.people.filter(p=>p.sex+'|'+p.cat===key),p=people[0];body+='<h4 class="paperCategory">'+(p.sex==='N'?'Naised':'Mehed')+' '+esc(p.cat)+'</h4>';
   const heads=type==='equipment'?['LOT','Sportlane','Märkused (kohtunik)','Allkiri (võistleja)']:type==='order'?['LOT','Sportlane']:type==='weigh'?['LOT','Sportlane','Kehakaal','Kükk','Surumine','Jõutõmme']:['LOT','Sportlane','Kükipukk','Surumispukk','Turvatalad','Jalaplokid','Liftoff','Allkiri'];
   const cells=people.map(p=>[p.lot||'–',athleteLine(p),...(type==='equipment'?['','']:type==='order'?[]:type==='weigh'?['','','','']:['','','','Jah / Ei','Jah / Ei',''])]);
   body+=printTable(heads,cells,type==='equipment'?'equipmentPaper':type==='racks'?'rackPaper':type==='weigh'?'weighPaper':'orderPaper');
  }
 }return '<section class="paperGroup">'+body+'</section>';
}
function athletePaper(p){return '<section class="athletePaper"><h2>VÕISTLEJAKAART · KAALUMINE</h2><h3>'+tag(p)+'</h3><p>'+(p.sex==='N'?'NAISED':'MEHED')+' '+esc(p.cat)+' · LOT '+(p.lot||'–')+'</p><p>'+p.ages.map(esc).join(', ')+(p.gst?' · VV':'')+'</p>'+'<div class="bodyweightWrite">Kehakaal: <span></span></div>'+printTable(['Kükk','Surumine','Jõutõmme'],[['','','']],'athleteWeights')+'<p class="confirmText">Kinnitan, et kehakaal ja algraskused on õiged.</p><div class="paperSignature">Sportlase allkiri: __________________________</div></section>';}
function attemptCard(p,l,bench=false){
 const title=['KÜKK','SURUMINE','JÕUTÕMME'][l];
 return '<section class="attemptCard lift'+l+'"><h2>'+title+'</h2><div class="cardBody"><h3>'+ (p?tag(p):'NIMI: __________________')+'</h3><div class="cardMeta">'+(p?(p.sex==='N'?'NAISED':'MEHED')+' '+esc(p.cat)+' · '+p.ages.map(esc).join(', '):'KATEGOORIA: ______ · VANUSEKLASS: ______')+'</div><div class="cardLot">LOT '+(p?(p.lot||'–'):'________')+'</div><div class="attemptBoxes">'+[1,2,3].map(i=>'<div><div class="weightBox"></div><span>'+i+'. KATSE</span></div>').join('')+'</div>'+((l===2||bench)?'<div class="changeCaption">3. KATSE MUUTMINE</div><div class="attemptBoxes changes">'+['3–1','3–2'].map(x=>'<div><div class="weightBox"></div><span>'+x+'</span></div>').join('')+'</div>':'')+'<div class="attemptSignature">SPORTLASE / TREENERI ALLKIRI<div></div></div></div></section>';
}
function attemptSheet(p,bench=false){const lifts=bench?[1,1,1,1,1]:[0,0,0,1,1,1,2,2,2,2,2];return '<section class="attemptSheet">'+Array.from({length:12},(_,i)=>i<lifts.length?attemptCard(p,lifts[i],bench):'<div class="emptyCard"></div>').join('')+'</section>';}
function printDocument(){
 document.body.className='printpage printPack';
 const params=new URLSearchParams(location.search||''),docs=page==='/uks'?['order']:page==='/kaalumine'?['weigh']:(params.get('docs')||'order').split(',');
 const groups=selectedPrintGroups(params),people=groups.flatMap(g=>g.ages.flatMap(a=>a.people)),bench=params.get('discipline')==='bench';
 let html='<button class="noprint" onclick="window.print()">Prindi</button>';
 if(!s.draws)html+='<p class="noprint note">LOT-numbrid on veel loosimata.</p>';
 for(const doc of [...new Set(docs)]){
  if(['order','weigh','racks','equipment'].includes(doc))html+=groups.map(g=>groupPaper(g,doc)).join('');
  if(doc==='athlete')for(let i=0;i<people.length;i+=6)html+='<section class="athleteSheet">'+people.slice(i,i+6).map(athletePaper).join('')+'</section>';
  if(doc==='attempts')html+=people.map(p=>attemptSheet(p,bench)).join('');
  if(doc==='blank'){const count=Math.min(100,Math.max(1,Math.floor(Number(params.get('copies'))||10)));for(let i=0;i<count;i++)html+=attemptSheet(null,bench);}
 }
 return html+(people.length||docs.includes('blank')?'':'<p>Valikusse ei kuulu ühtegi sportlast.</p>');
}
function personalBadge(t){
 if(!t)return '';const l=t.l,p=t.p,initial=p.pb?.[l];if(!initial)return '';
 let previous=initial;for(const a of p.tries[l])if(good(a)&&a!==t.a&&(!t.a.order||a.order<t.a.order))previous=Math.max(previous,a.w);
 let label='VARASEM PARIM '+fmt(previous);
 if(t.a.w>previous)label=isDone(t.a)?good(t.a)?'UUS ISIKLIK REKORD · '+fmt(t.a.w):label:'ISIKLIKU REKORDI KATSE · VARASEM PARIM '+fmt(previous);
 return '<div class="personalBadge">'+label+'</div>';
}
