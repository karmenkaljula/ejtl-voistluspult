let recordImportMode='custom',recordPreview=null;
const wideHeads=['Vanuseklass','Kaaluklass','Kükk','Küki staatus','Surumine','Surumise staatus','Jõutõmme','Jõutõmbe staatus','Kogusumma','Kogusumma staatus','Küki omanik','Küki kuupäev','Surumise omanik','Surumise kuupäev','Jõutõmbe omanik','Jõutõmbe kuupäev','Kogusumma omanik','Kogusumma kuupäev'];
function recordBoxes(){return (recordImportMode==='eesti'?['Eesti']:s.ages).flatMap(age=>['N','M'].map(sex=>({age,sex})));}
function wideRecordsView(){return panel('Rekordid Excelist', '<div class="row">'+button('Võistlusarvestuste rekordid','recordmode',attr('mode','custom'),recordImportMode==='custom'?'on':'')+button('Eesti rekordid','recordmode',attr('mode','eesti'),recordImportMode==='eesti'?'on':'')+'</div><p>Üks vanuseklass ja kaaluklass real. Kopeeri 10 veergu ilma päiseta; omanike ja kuupäevadega kuni 18 veergu. Tulemus ja staatus peavad mõlemad olema täidetud või mõlemad tühjad. Staatus: Norm või Rekord. Kaaluklass: -74 või 105+. Kümnendmärk: koma või punkt. Exceli kaaluklassi veerg vorminda tekstina.</p><p>Võistlusviis: '+esc(s.mode==='Classic'?'Klassikaline':'Varustusega')+' · Kolmevõistlus. Eesti tabel võib sisaldada kõiki vanuseklasse, sõltumata võistluse arvestustest.</p><div class="row"><a class="btn" href="/record-template" download="Rekordite-mall.xlsx">Laadi Exceli mall</a></div>'+recordBoxes().map((b,i)=>'<h3>'+esc(b.age)+' · '+(b.sex==='N'?'Naised':'Mehed')+'</h3><textarea id="wideRecord'+i+'" rows="4" style="width:100%" aria-label="'+esc(b.age)+' '+b.sex+'"></textarea>').join('')+'<p>Imporditud read lisatakse või uuendatakse sama sarja, soo, vanuseklassi, kaaluklassi ja tõste kaupa. Muud rekordid säilivad. Tühjad lahtrid ei kustuta olemasolevaid rekordeid.</p>'+button('Kontrolli ja näita eelvaadet','recordpreview','','main')+'<div id="widePreview"></div>')+panel('Võistluse täisprotokoll','<p>Kõik katsed, lõpptulemused, absoluutarvestused, püstitatud rekordid ja uuendatud rekorditabel. Poolelioleva võistluse väljund märgitakse esialgseks. PDF-i salvestamiseks vali avanenud printimisaknas „Salvesta PDF-ina”.</p><div class="row"><a class="btn" href="/full-report" target="_blank">Täisprotokoll · PDF / print</a><a class="btn" href="/full-report.xlsx" download="Voistluse-taisprotokoll.xlsx">Täisprotokoll · Excel</a></div>');}
function parseWideRecords(text,box,state){
 const lifts=['Kükk','Surumine','Jõutõmme','Kogusumma'],rows=[];
 for(const [i,line] of text.split(/\r?\n/).entries()){
  if(!line.trim())continue;
  const c=line.split('\t').map(x=>x.trim());
  if(c.length<10||c.length>18)throw Error(`${box.age} ${box.sex}, rida ${i+1}: vaja on 10–18 veergu. Kopeeri ka tühjad lõpuveerud.`);
  if(!c[0]||!c[1])throw Error(`Rida ${i+1}: vanuseklass ja kaaluklass on kohustuslikud.`);
  if(box.age==='Eesti'&&!['Noored','Sub-Junior','Juuniorid','Junior','Avatud','Open','M1','M2','M3','M4'].includes(c[0]))throw Error(`Rida ${i+1}: Eesti vanuseklass peab olema Noored, Juuniorid, Open või M1–M4.`);
  if(box.age!=='Eesti'&&c[0]!==box.age)throw Error(`Rida ${i+1}: vanuseklass peab olema ${box.age}.`);
  let cat=c[1].replace(/kg/gi,'').replace(/\s/g,'').replace(/^−/,'-');if(cat.startsWith('+'))cat=cat.slice(1)+'+';
  if(!/^-?\d+(?:[.,]\d+)?\+?$/.test(cat)||cat.startsWith('-')&&cat.endsWith('+'))throw Error(`Rida ${i+1}: vigane kaaluklass.`);
  cat=cat.replace(',','.');
  for(let l=0;l<4;l++){
   const value=c[2+l*2],kind=c[3+l*2],holder=c[10+l*2]||'',date=c[11+l*2]||'';
   if(!value&&!kind){if(holder||date)throw Error(`Rida ${i+1}: ${lifts[l]} tulemus puudub.`);continue;}
   const n=Number(value.replace(',','.'));
   if(!value||!Number.isFinite(n)||n<=0||n>5000||!Number.isInteger(n*2)||!['Norm','Rekord'].includes(kind))throw Error(`Rida ${i+1}, ${lifts[l]}: kontrolli tulemust ja staatust (Norm või Rekord).`);
   rows.push({series:box.age==='Eesti'?'Eesti':'Võistlusrekord',mode:state.mode,discipline:'Kolmevõistlus',sex:box.sex,age:c[0],cat,lift:lifts[l],value:n,kind,holder,date});
  }
 }
 return rows;
}
function wideFingerprint(){return JSON.stringify([recordImportMode,...recordBoxes().map((_,i)=>val('wideRecord'+i))]);}
async function recordAction(b){const op=b.dataset.do;
 if(op==='recordmode'){recordImportMode=b.dataset.mode;recordPreview=null;for(const id of [...dirty])if(id.startsWith('wideRecord'))dirty.delete(id);draw();return true;}
 if(op==='recordpreview'){
  const rows=recordBoxes().flatMap((box,i)=>parseWideRecords(val('wideRecord'+i),box,s));if(!rows.length)throw Error('Kleebi kõigepealt rekorditabel.');
  const canon=a=>({Noored:'Sub-Junior',Juuniorid:'Junior',Avatud:'Open'}[a]||a),seen=new Set();for(const r of rows){const key=JSON.stringify([r.series,r.sex,canon(r.age),r.cat.replace(/^-/,'').replace(/^−/,''),r.lift]);if(seen.has(key))throw Error('Sama rekord esineb mitu korda: '+r.age+' '+r.cat+' '+r.lift);seen.add(key);}
  recordPreview={rows,fingerprint:wideFingerprint()};$('widePreview').innerHTML='<h3>Eelvaade · '+rows.length+' rekordit/normi</h3>'+table(['Sari','Sugu','Vanuseklass','Klass','Tõste','Tulemus','Staatus','Omanik','Kuupäev'],rows.map(r=>tr([r.series,r.sex,r.age,r.cat,r.lift,fmt(r.value),r.kind,r.holder,r.date].map(esc))))+button('Salvesta eelvaate rekordid','recordsave','','main');return true;
 }
 if(op==='recordsave'){if(!recordPreview||recordPreview.fingerprint!==wideFingerprint())throw Error('Andmed muutusid. Ava uus eelvaade.');if(await api({op:'records_import',rows:recordPreview.rows})){recordPreview=null;for(const id of [...dirty])if(id.startsWith('wideRecord'))dirty.delete(id);draw();}return true;}
 if(op==='recordedit'){
  const index=Number(b.dataset.index),r=s.records[index],dlg=document.createElement('dialog');dlg.innerHTML='<h2>Muuda rekordi lähteandmeid</h2><p>Võistlustulemuste põhjal arvutatud rekordid uuenevad automaatselt. Siin parandad võistluseelset tabelit.</p>'+[['series','Rekordisari'],['age','Vanuseklass'],['cat','Kaaluklass'],['value','Tulemus'],['holder','Omanik'],['date','Kuupäev']].map(([id,label])=>input('re_'+id,label,'text',r[id])).join('')+select('re_sex','Sugu',opts(['N','M']))+select('re_mode','Võistlusviis',option('Classic','Klassikaline')+option('Equipped','Varustusega'))+select('re_lift','Tõste',opts(['Kükk','Surumine','Jõutõmme','Kogusumma']))+select('re_kind','Staatus',opts(['Norm','Rekord']))+'<div class="row"><button id="re_save">Salvesta</button><button id="re_cancel">Loobu</button></div><p id="re_error" role="alert"></p>';document.body.append(dlg);$('re_kind').value=r.kind;$('re_sex').value=r.sex;$('re_mode').value=r.mode;$('re_lift').value=['Kükk','Surumine','Jõutõmme','Kogusumma'][r.lift];dlg.showModal();$('re_cancel').onclick=()=>dlg.close();dlg.onclose=()=>dlg.remove();$('re_save').onclick=async()=>{const row={...r,lift:['Kükk','Surumine','Jõutõmme','Kogusumma'][r.lift]};for(const id of ['series','age','cat','value','holder','date','kind','sex','mode','lift'])row[id]=val('re_'+id);if(await api({op:'records_edit',index,row}))dlg.close();else $('re_error').textContent=errorText;};return true;
 }
 return false;
}
