'use strict';
const transport=window.cloudFetch||fetch;
const page=location.pathname,desk=page==='/',prints=['/uks','/kaalumine','/print'].includes(page),phone=page==='/kohtunik';
const L=['Kükk','Lamades surumine','Jõutõmme'],A=['Sub-Junior','Junior','Open','M1','M2','M3','M4'];
const seatNames=['Vasak','Peakohtunik','Parem'],cards=['white','red','blue','yellow'],colors=['Valge','Punane','Sinine','Kollane'];
const root=document.getElementById('app'), $=s=>document.getElementById(s),val=s=>$(s)?.value||'';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>n==null||n===''?'–':Number(n).toLocaleString('et-EE',{maximumFractionDigits:2,useGrouping:false});
const option=(v,t=v)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
const opts=a=>a.map(x=>option(x)).join('');
const field=(label,id,html)=>'<label>'+label+html.replace('<input','<input id="'+id+'"').replace('<select','<select id="'+id+'"')+'</label>';
const input=(id,name,type='text',value='')=>field(name,id,'<input type="'+type+'" value="'+esc(value)+'">');
const select=(id,name,html)=>field(name,id,'<select>'+html+'</select>');
const button=(label,op,attrs='',cls='')=>'<button class="'+cls+'" data-do="'+op+'" '+attrs+'>'+label+'</button>';
const check=(name,v,label,on=false)=>'<label class="check"><input type="checkbox" name="'+name+'" value="'+esc(v)+'" '+(on?'checked':'')+'>'+esc(label)+'</label>';
const checks=name=>[...document.querySelectorAll('input[name="'+name+'"]:checked')].map(n=>n.value);
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const tr=(cells,cls='')=>'<tr class="'+cls+'">'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
const panel=(title,body)=>'<section class="panel"><h2>'+title+'</h2>'+body+'</section>';
const tag=(p)=>esc(p.first+' '+p.last);
const k=(p,l,r)=>[p.id,l,r].join('.');
const attr=(name,v)=>'data-'+name+'="'+esc(v)+'"';
const isDone=a=>['done','skip'].includes(a.status);
const good=a=>a.status==='done'&&a.votes.filter(v=>v==='white').length>=2;
const result=a=>a.status==='skip'?'Loobus':a.status==='done'?(good(a)?'Katse loeb':'Katse ei loe'):a.votes.filter(Boolean).length+'/3';
let s,tab='register',sid='',group='',lift=0,round=1,age='',sex='N',cat='',busy=false,polling=false,delta=0;
let credential=phone?localStorage.getItem('ejtl-ref')||'':'',errorText='',lastRender='',offline=0;
const time=()=>Date.now()/1000+delta;
const left=end=>Math.max(0,Math.ceil(end-time()));
const named=(pid)=>s.people.find(p=>p.id===Number(pid));
function unpack(key){if(!key)return null;const [id,l,r]=key.split('.').map(Number),p=named(id);return {p,l,r,a:p.tries[l][r-1],key};}
const active=()=>unpack(s.active);
const clock=()=>s.clock?('end'in s.clock?left(s.clock.end):Math.ceil(s.clock.left)):60+(active()?.a.rest_bonus||0);
let scoreAge=null;
const counted=(p,l,i,ag=scoreAge)=>ag?s.counted_weights?.[k(p,l,i+1)]?.[ag]??p.tries[l][i].w:p.tries[l][i].w;
const best=(p,l,r=3)=>Math.max(0,...p.tries[l].slice(0,r).map((a,i)=>good(a)?counted(p,l,i):0));
function inDivision(ag,fn){const previous=scoreAge;scoreAge=ag;try{return fn();}finally{scoreAge=previous;}}
const total=p=>{const v=L.map((_,l)=>best(p,l));return v.every(Boolean)?v.reduce((a,b)=>a+b):0;};
const achieved=p=>Math.max(...L.map((_,l)=>Math.min(...p.tries[l].filter((a,i)=>good(a)&&counted(p,l,i)===best(p,l)).map(a=>a.order))));
function gl(p){const coeff=s.mode==='Classic'?(p.sex==='N'?[610.32796,1045.59282,.03048]:[1199.72839,1025.18162,.00921]):(p.sex==='N'?[758.63878,949.31382,.02435]:[1236.25115,1449.21864,.01644]);return total(p)*100/(coeff[0]-coeff[1]*Math.exp(-coeff[2]*p.bw));}
const rank=(list,abs=false)=>list.filter(p=>total(p)&&!p.gst).sort((a,b)=>(abs?gl(b)-gl(a):total(b)-total(a))||a.bw-b.bw||achieved(a)-achieved(b));
const members=(sid,g)=>s.people.filter(p=>p.session===sid&&p.group===g&&p.bw&&!p.out);
const q=(sid,g,l,r)=>members(sid,g).filter(p=>!isDone(p.tries[l][r-1])).sort((a,b)=>{const x=a.tries[l][r-1],y=b.tries[l][r-1],priority=a=>a.retry_immediate?-1:a.retry?1:0;return priority(x)-priority(y)||(x.retry_seq||0)-(y.retry_seq||0)||(x.w??9999)-(y.w??9999)||a.lot-b.lot;});
const sess=()=>s.sessions.find(v=>v.name===sid);
const phase=()=>s.phase[sid];
const asNum=v=>Number(v.replace(',','.'));
const categoryOrder=c=>parseFloat(c.replace('−',''))+(c.endsWith('+')?.5:0);
const sortCat=(a,b)=>categoryOrder(a)-categoryOrder(b);
const statusMsg=msg=>{errorText=msg;if($('err'))$('err').textContent=msg;};
function capture(){const prev={};for(const n of root.querySelectorAll('input[id], select[id], textarea[id]'))prev[n.id]=[n.value,n.checked];return prev;}
function restore(prev){for(const [id,[value,on]] of Object.entries(prev)){const n=$(id);if(!n)continue;if(n.tagName!=='SELECT'||[...n.options].some(o=>o.value===value))n.value=value;if(n.type==='checkbox')n.checked=on;}}
function acceptState(data){
 // A second desk tab may still be editing the previous meet.
 if(desk&&s&&data.finished_meets?.[0]?.id>(s.finished_meets?.[0]?.id||0)){
  dirty.clear();lastRender='';errorText='';tab='register';sid=group=age=cat='';sex='N';lift=0;round=1;
  window.configured=undefined;window.editPerson=null;
  Object.assign(groupUI,newGroupUI());recordPreview=null;recordImportMode='custom';
  for(const d of document.querySelectorAll('dialog[open]'))d.close();
  window.scrollTo(0,0);
 }
 const old=s?.phase[sid], next=data.phase[sid];
 if(desk&&tab==='protocol'&&old&&next&&old.index!==next.index&&group===old.g&&lift===old.l){
  group=next.g;lift=next.l;round=next.r;
 }
 s=data;delta=data.now-Date.now()/1000;
}
async function api(d){
 if(busy){statusMsg('Oota, eelmist sisestust salvestatakse.');return false;}
 busy=true;
 try{const resp=await transport('/action',{method:'POST',headers:{'Content-Type':'application/json','X-Desk':(desk||prints)?'1':'0','X-Ref':credential},body:JSON.stringify({...d,rev:s.rev})});const data=await resp.json();if(!resp.ok)throw Error(data);
 if(d.op==='claim'){credential=data.token;localStorage.setItem('ejtl-ref',credential);lastRender='';}else{acceptState(data);}
 statusMsg('');return true;
 }catch(e){statusMsg(e.message);return false;}finally{busy=false;await refresh(true);}
}
async function refresh(force=false){
 if(polling||busy||(page==='/print'&&printLaunched))return;polling=true;
 try{const resp=await transport('/state',{headers:{'X-Desk':(desk||prints)?'1':'0','X-Ref':credential,'X-Known-Rev':!force&&s?String(s.rev):''},cache:'no-store'});if(!resp.ok){const message=await resp.json();if(resp.status===401&&phone&&credential){credential='';localStorage.removeItem('ejtl-ref');s=undefined;lastRender='';}throw Error(typeof message==='string'?message:'Ühendus puudub.');}const data=await resp.json();if(busy||(s&&data.rev<s.rev))return;
 if(data.unchanged){if(s&&s.rev===data.rev){delta=data.now-Date.now()/1000;if(offline){statusMsg('');offline=0;draw(true);}}return;}
 const opening=!s;acceptState(data);if(offline)statusMsg('');
 if(opening&&desk){if(s.active||Object.keys(s.phase).length)tab='protocol';else if(s.sessions.length)tab='groups';else if(s.locked)tab='weigh';}
 if(!s.sessions.some(v=>v.name===sid)){sid=s.sessions[0]?.name||'';group=s.sessions[0]?.groups[0]||'';}
 if(opening&&desk&&active()){const t=active();sid=t.p.session;group=phase()?.g??t.p.group;lift=phase()?.l??t.l;round=phase()?.r??t.r;}
 if(opening&&desk&&!active()&&phase()){group=phase().g;lift=phase().l;round=phase().r;}
 if(!s.ages.includes(age))age=s.ages[0]||'';
 const outOfDate=lastRender!==String(s.rev);
 if(force||outOfDate||offline){const focused=document.activeElement;
  if(!force&&(desk||phone)&&focused?.matches('input,select,textarea')&&dirty.has(focused.id)&&outOfDate){if(tab==='protocol')updateLive();}
  else{draw(true);lastRender=String(s.rev);}
 }
 offline=0;
 }catch(e){offline++;if(desk||phone)statusMsg(e.message||'Ühendus puudub. Kontrolli serverit.');else if(offline>=(window.EJTL_CLOUD?1:3)){if(page!=='/eeter')root.innerHTML='<div class="screenWaiting">ÜHENDUS PUUDUB<br>'+esc(window.EJTL_CLOUD?(e.message||'OOTAB SERVERIT'):'OOTAB SEKRETÄRI ARVUTIT')+'</div>';else root.replaceChildren();}}
 finally{polling=false;}
}
function liveBox(t){
 if(!t)return '<p class="muted">Aktiivset katset pole.</p>';
 return '<p>'+tag(t.p)+' · '+L[t.l]+' · '+t.r+'. katse · '+fmt(t.a.w)+' · <b>'+result(t.a)+'</b></p>';
}
function signals(a){
 if(!a||a.status!=='done')return '<div class="lights">'+[0,1,2].map(()=>'<div><i class="lamp"></i></div>').join('')+'</div>';
 return '<div class="lights">'+a.votes.map(c=>'<div><i class="lamp '+(c==='white'?'white':'red')+'"></i>'+(c==='white'?'':'<i class="fault '+c+'"></i>')+'</div>').join('')+'</div>';
}
function timers(){return s.people.flatMap(p=>p.tries.flatMap((row,l)=>row.map((a,i)=>({p,l,i,a})).filter(t=>t.a.due))).sort((a,b)=>a.a.due-b.a.due);}
function clubField(){
 const clubs=[...new Set(s.people.map(p=>(p.club||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'et'));
 return field('Klubi','club','<input type="text" list="clubSuggestions" autocomplete="off">')+'<datalist id="clubSuggestions">'+clubs.map(c=>option(c)).join('')+'</datalist>';
}
function register(){
 if(!s.people.length&&!s.locked&& !(window.configured??s.configured)){
  const previous=s.finished_meets?.[0];
  const notice=previous&&!s.can_finish?'<div class="row status" role="status">Võistlus „'+esc(previous.title)+'” on lõpetatud. '+finishedLink(previous)+'</div>':'';
  return notice+panel('Võistluse seadistus','<div class="fields">'+input('title','Võistlus','text',s.title)+input('date','Kuupäev','date',s.date)+input('weigh','Kaalumise kellaaeg','text',s.weigh)+select('variant','Võistlusviis',option('Classic','Klassikaline')+option('Equipped','Varustusega'))+'</div><h3>Võistlusarvestused</h3>'+
  A.map(a=>check('age',a,a,s.ages.includes(a))).join('')+'<div id="customs">'+s.ages.filter(a=>!A.includes(a)).map(a=>'<input name="customage" placeholder="Arvestuse nimetus" value="'+esc(a)+'">').join('')+'</div>'+button('Lisa oma arvestus','custom')+
  '<p>'+check('multi','yes','Sportlane võib osaleda mitmes arvestuses',s.multi)+'</p><h3>Kaaluklassid</h3>'+select('caps','Klasside valik',option('ipf','IPF-i kaaluklassid')+option('own','Oma kaaluklassid'))+'<div class="fields">'+input('women','Naiste ülempiirid (oma klassid)','text',s.classes.N.join('; '))+input('men','Meeste ülempiirid (oma klassid)','text',s.classes.M.join('; '))+'</div><p class="sub">Sisesta oma kaalukategooriate ülempiirid semikooloniga, näiteks 57; 63; 69; 76. Viimasele piirile lisatakse automaatselt plusskategooria (näites 76+). Plusskategooriat ise sisestama ei pea. Piiride muutmisel valitakse automaatselt „Oma kaaluklassid”.</p><div class="row">'+button('Salvesta ja ava nimekiri','setup','','main')+'</div>');
 }
 const xs=s.people;
 const importBox=s.locked?'':'<details><summary>Kleebi nimekiri Excelist</summary><p class="sub">Veerud ilma päiseta: eesnimi, perekonnanimi, klubi, sugu (N/M), sünniaasta, arvestused (komaga), kaaluklass (nt −69). Kopeeri 7–10 veergu Excelist ilma päisereata. Kolm viimast valikulist veergu: varasem parim kükk, surumine ja jõutõmme (sama võistlusviisi võistlustulemused). Need võivad olla tühjad. Võistlusvälisel osalejal peab samuti olema mõni seadistuses olemasolev arvestus. Pärast importimist vali nime kõrval „Muuda”, märgi „Võistlusväline osaleja (VV)” ja salvesta. Arvestuse nimetus üksi VV-staatust ei määra.</p><textarea id="rosterPaste" rows="5" style="width:100%"></textarea>'+button('Lisa tabeli read','import')+'</details>';
 const hd='<div class="fields">'+input('first','Eesnimi')+input('last','Perekonnanimi')+clubField()+input('year','Sünniaasta','number')+select('personsex','Sugu',option('N','Naised')+option('M','Mehed'))+select('personcat','Kaaluklass','')+'</div>'+personalFields()+'<h3>Võistlusarvestus</h3>'+s.ages.map((a,i)=>check('personages',a,a,i===0)).join('')+(window.editPerson?'<div class="row"><label class="check"><input type="checkbox" id="personGuest" '+(named(window.editPerson)?.gst?'checked':'')+(named(window.editPerson)?.late?' disabled':'')+'>Võistlusväline osaleja (VV)</label></div><p class="sub">Osaleb väljaspool paremusjärjestust. Võimaldab sisestada tegeliku kehakaalu ka väljaspool registreeritud kaalukategooria piire.</p>':'')+'<div class="row">'+button(window.editPerson?'Salvesta muudatus':Object.keys(s.phase).length?'Lisa võistlusväline sportlane':'Lisa sportlane','addperson','','main')+'</div>';
 return panel(window.editPerson?'Muuda sportlase andmeid':Object.keys(s.phase).length?'Lisa võistlusväline osaleja':'Lisa võistleja',hd+importBox)+panel('Registreeritud võistlejad · '+xs.length,table(['LOT','Sportlane','Klubi','Arvestus','Klass',''],xs.map(p=>tr([p.lot||'–',tag(p),esc(p.club),p.ages.map(esc).join(', '),p.sex+' '+esc(p.cat)+(p.gst?' · VV':''),button('Muuda','editperson',attr('pid',p.id))+(Object.keys(s.phase).length?'':' '+button('Eemalda','remove_person',attr('pid',p.id)))])))+'<div class="row">'+(s.locked?'<a class="btn" href="/uks" target="_blank">Prindi ukseleht</a><a class="btn" href="/kaalumine" target="_blank">Prindi kaalumisleht</a>':button('Lukusta registreerimine ja loosi LOT-numbrid','draw','','main'))+(s.draws&&!Object.keys(s.phase).length?button('Loosi LOT-numbrid uuesti','draw'):'')+(!xs.length?button('Muuda seadistust','editsetup'):'')+'</div>');
}
function catsFor(){if(!$('personcat'))return;const sx=val('personsex'),caps=s.classes[sx];const arr=s.ipf&&!checks('personages').some(a=>['Sub-Junior','Junior'].includes(a))?caps.slice(1):caps;const old=val('personcat');$('personcat').innerHTML=opts([...arr.map(x=>'−'+x),caps.at(-1)+'+']);if([...$('personcat').options].some(o=>o.value===old))$('personcat').value=old;}
function ordered(){return [...s.people].sort((a,b)=>a.sex.localeCompare(b.sex)||sortCat(a.cat,b.cat)||a.lot-b.lot);}
function weighView(){
 if(!s.locked)return panel('Kaalumisandmed','Esmalt loosi LOT-numbrid.');
 const inp=(p,id,v)=>'<input aria-label="'+id+'" class="small" id="w'+p.id+'_'+id+'" value="'+esc(v??'')+'">';
 return panel('Kaalumisandmed paberlehelt',table(['LOT','Sportlane','Klass','Kehakaal','Kükk','Surumine','Tõmme','Kükipukk','Surumispukk','Turvatalad','Jalaplokid','Liftoff','VV',''],ordered().map(p=>tr([p.lot,tag(p),p.sex+' '+esc(p.cat),inp(p,'bw',p.bw)+'<span class="weightWarning" id="w'+p.id+'_warning" aria-live="polite"></span>',...p.tries.map((r,i)=>inp(p,'o'+i,r[0].w)),...p.rack.map((r,i)=>inp(p,'r'+i,r)),triSelect('w'+p.id+'_blocks','Jalaplokid',p.blocks??false),triSelect('w'+p.id+'_liftoff','Liftoff',p.liftoff??true),'<input type="checkbox" aria-label="Väljaspool arvestust" id="w'+p.id+'_vv" '+(p.gst?'checked':'')+'>',button('Salvesta','weigh',attr('pid',p.id))+' '+button('Ei osale','dns',attr('pid',p.id))+(p.out?' '+esc(p.out):'')])))+'<div class="row">'+button('Salvesta täidetud read','weighbulk')+'</div>');
}
function weightError(p){
 const input=$('w'+p.id+'_bw');if(!input||!input.value.trim()||$('w'+p.id+'_vv')?.checked)return '';
 const bw=Number(input.value.trim().replace(',','.'));if(!Number.isFinite(bw)||bw<=0)return 'Sisesta korrektne kehakaal.';
 const caps=s.ipf&&!p.ages.some(a=>['Sub-Junior','Junior'].includes(a))?s.classes[p.sex].slice(1):s.classes[p.sex];
 const upper=caps.find(n=>bw<=n), actual=upper===undefined?caps.at(-1)+'+':'−'+upper;
 if(actual===p.cat)return '';
 const upperLimit=Number(p.cat.replace(/[−+]/g,'')),idx=caps.indexOf(upperLimit),lower=p.cat.endsWith('+')?upperLimit:idx>0?caps[idx-1]:0;const range=p.cat.endsWith('+')?'üle '+fmt(lower)+' kg':lower?(lower+.01).toFixed(2)+'–'+upperLimit.toFixed(2)+' kg':'kuni '+upperLimit.toFixed(2)+' kg';return 'Sisestatud kehakaal '+fmt(bw)+' kg ei vasta '+p.cat+' kategooriale. Lubatud kehakaal: '+range+'. Vajadusel märgi VV.';
}
function validateWeights(){
 for(const p of s.people){const node=$('w'+p.id+'_bw');if(!node)continue;const error=weightError(p);
 node.setAttribute('aria-invalid',String(!!error));node.setCustomValidity(error);
 $('w'+p.id+'_warning').textContent=error;
 const save=root.querySelector('[data-do="weigh"][data-pid="'+p.id+'"]');if(save)save.disabled=!!error;
 }
}
function weightRow(p){const prefix='w'+p.id+'_';return {id:p.id,bw:val(prefix+'bw'),openers:[0,1,2].map(i=>val(prefix+'o'+i)),rack:[0,1,2].map(i=>val(prefix+'r'+i)),guest:$(prefix+'vv').checked,blocks:triValue(prefix+'blocks'),liftoff:triValue(prefix+'liftoff')};}
function ageOrderPanel(){return panel('Arvestuste järjekord','<p class="sub">Paiguta arvestused nooremast vanemani. Mitmes arvestuses osaleja prinditakse üks kord, esimese sobiva arvestuse alla. Kõik tema arvestused jäävad nime juurde.</p>'+table(['Arvestus','Järjekord'],s.ages.map((a,i)=>tr([esc(a),button('↑','age_order',attr('index',i)+' '+attr('step',-1)+(i===0?' disabled':''))+button('↓','age_order',attr('index',i)+' '+attr('step',1)+(i===s.ages.length-1?' disabled':''))]))));}
const newGroupUI=()=>({view:'',sex:'',age:'',cat:'',search:'',sort:'name',direction:1,selected:new Set()});
const groupUI=newGroupUI();
const groupLabel=g=>/^grupp\b/i.test(g)?g:'Grupp '+g;
function groupBase(){return s.people.filter(p=>groupUI.view?p.session===sid&&p.group===groupUI.view:!p.session||!p.group);}
function groupRows(){return groupBase().filter(p=>(!groupUI.sex||p.sex===groupUI.sex)&&(!groupUI.age||p.ages.includes(groupUI.age))&&(!groupUI.cat||p.cat===groupUI.cat)&&(!groupUI.search||(p.first+' '+p.last).toLocaleLowerCase('et').includes(groupUI.search.toLocaleLowerCase('et')))).sort((a,b)=>{let n=0;switch(groupUI.sort){case 'lot':n=(a.lot||0)-(b.lot||0);break;case 'cat':n=a.sex.localeCompare(b.sex)||sortCat(a.cat,b.cat);break;case 'age':n=a.ages.join(', ').localeCompare(b.ages.join(', '),'et');break;default:n=(a.last+' '+a.first).localeCompare(b.last+' '+b.first,'et');}return groupUI.direction*n||a.id-b.id;});}
function groupSelection(){const visible=groupRows();const ids=new Set(visible.map(p=>String(p.id)));for(const id of groupUI.selected)if(!ids.has(id))groupUI.selected.delete(id);const n=groupUI.selected.size;if($('groupCount'))$('groupCount').textContent='Valitud: '+n+' sportlast';if($('groupAll')){$('groupAll').checked=!!visible.length&&n===visible.length;$('groupAll').indeterminate=n>0&&n<visible.length;}for(const b of root.querySelectorAll('[data-do="assign"],[data-do="unassign"]'))b.disabled=!n||!!s.phase[sid]||(!sess()&&b.dataset.do==='assign');}
function groupsView(){
 if(groupUI.view&&!sess()?.groups.includes(groupUI.view))groupUI.view='';
 const g=sess()?.groups||[],head=(key,label)=>button(label+(groupUI.sort===key?(groupUI.direction===1?' ↑':' ↓'):''),'groupSort',attr('sort',key),'sortHead');
 const tabs=button('Määramata ('+s.people.filter(p=>!p.session||!p.group).length+')','groupView',attr('view',''),groupUI.view?'':'on')+g.map(x=>button(groupLabel(x)+' ('+s.people.filter(p=>p.session===sid&&p.group===x).length+')','groupView',attr('view',x),groupUI.view===x?'on':'')).join('');
 const filters='<div class="fields groupFilters">'+select('groupSex','Sugu',option('','Kõik')+option('N','Naised')+option('M','Mehed'))+select('groupAge','Arvestus',option('','Kõik')+opts(s.ages))+select('groupCat','Kaalukategooria',option('','Kõik')+opts([...new Set(s.people.map(p=>p.cat))].sort(sortCat)))+input('groupSearch','Otsi nime','search',groupUI.search)+'</div>';
 const rows=groupRows().map(p=>tr([check('assign',p.id,'',groupUI.selected.has(String(p.id))),p.lot||'–',tag(p),p.ages.map(esc).join(', '),p.sex+' '+esc(p.cat),esc(p.session),esc(p.group)]));
 return '<details open><summary>Sessiooni lisamine</summary>'+panel('Lisa sessioon','<div class="fields">'+input('sessionName','Sessiooni nimi')+input('start','Planeeritud algus','datetime-local')+input('groupNames','Grupid (semikooloniga)','text','1; 2; 3')+'</div>'+button('Lisa sessioon','session','','main'))+'</details>'+panel('Võistlusgrupid','<p class="sub">Määra grupid enne kaalumist. Seejärel loosi LOT-numbrid ja prindi kaalumisjärjekord.</p>'+select('sid','Sessioon',opts(s.sessions.map(x=>x.name)))+'<div class="tabs groupTabs">'+tabs+'</div>'+filters+'<div class="row"><label class="check"><input type="checkbox" id="groupAll">Vali kõik nähtavad</label><span id="groupCount"></span></div>'+table(['Vali',head('lot','LOT'),head('name','Sportlane'),head('age','Arvestus'),head('cat','Kategooria'),'Sessioon','Grupp'],rows)+(rows.length?'':'<p class="sub">Selles vaates pole filtrile vastavaid sportlasi.</p>')+'<div class="row groupActions">'+select('group','Sihtgrupp',g.map(x=>option(x,groupLabel(x))).join(''))+button((groupUI.view?'Tõsta':'Lisa')+' gruppi '+esc(group),'assign','','main')+(groupUI.view?button('Eemalda grupist','unassign'):'')+'</div>'+(s.phase[sid]?'<p class="sub">Sessioon on alanud; gruppide koosseisu muutmine on lukustatud.</p>':''))+'<details><summary>Arvestuste järjekord</summary>'+ageOrderPanel()+'</details>';
}
function pickSession(){return '<div class="row">'+select('sid','Sessioon',opts(s.sessions.map(x=>x.name)))+select('group','Grupp',opts(sess()?.groups||[]))+'</div>';}
function voter(t){
 return seatNames.map((n,i)=>'<div class="voter"><span>'+n+'</span>'+cards.map((c,j)=>button('','vote',attr('key',t.key)+' '+attr('gen',s.generation)+' '+attr('seat',i)+' '+attr('card',c)+' title="'+n+' · '+colors[j]+'" aria-label="'+n+' · '+colors[j]+'"','dot '+c+(t.a.votes[i]===c?' chosen':''))).join('')+'</div>').join('');
}
function completionNotice(){if(!s.people.length||!s.people.every(p=>p.out||p.tries.flat().every(isDone)))return '';return panel('Võistlus on lõppenud','<p>Laadi alla protokollid: kaalukategooriad, absoluutarvestused, püstitatud rekordid ja rekorditabel. Võistlusvälised sportlased on eraldi jaotises.</p><div class="row"><a class="btn" target="_blank" href="/full-report?sex=N">Naiste protokoll PDF</a><a class="btn" target="_blank" href="/full-report?sex=M">Meeste protokoll PDF</a></div>');}
function protocol(){
 const ph=phase(),current=active(),pending=ph?q(sid,ph.g,ph.l,ph.r):[],missing=pending.filter(p=>!p.tries[ph.l][ph.r-1].w),next=unpack(s.next_attempt)?.p;
 const ps=secretaryRows();
 const cells=ps.map(p=>{
  const attempts=p.tries[lift].map((a,i)=>attemptInput(p,lift,i+1));
  if(lift===2)for(let i=1;i<=2;i++)attempts.push(changeInput(p,i));
  const on=current?.p.id===p.id&&current.l===lift&&!isDone(current.a);
  const control=on?'<span class=onAttempt>KATSEL</span>':next?.id===p.id&&ph.g===group&&ph.l===lift&&(!current||isDone(current.a))?button('☐ Kangil','call',attr('key',k(p,lift,ph.r))):'';
  return tr([control,p.lot,tag(p)+(p.gst?' · VV':''),...attempts,button('Pukid','rack',attr('pid',p.id))],'athleteRow'+p.id+' '+(on?'sel ':'')+(awaitingCard(p)?'awaitingCard':''));
 });
 return completionNotice()+panel('Võistlus','<div class="competitionControls">'+pickSession()+'<div class="row">'+select('lift','Avatud tõsteala',L.map((l,i)=>option(i,l)).join(''))+(ph?'':button('Alusta sessiooni','phase','','main'))+input('pauseMinutes','Paus minutites','number','10')+button('Määra paus','pause')+(s.pause>time()?'<span data-pause="'+s.pause+'"></span>'+button('Lõpeta paus','pause_end'):'')+button('Muudatuste lisaminut','notice')+'</div></div><div class="phaseLine">'+(ph?.finished?'Sessioon lõppenud':ph?'Võistlusjärg: '+esc(ph.g)+' · '+L[ph.l]+' · '+ph.r+'. voor'+(missing.length?' · Ootab raskusi':''):'Vali sessioon')+'</div><div class="fixedVoteArea" id="live">'+deskLive()+'</div><div class="protocolTable">'+table(['Kangil','LOT','Sportlane','1. katse','2. katse','3. katse',...(lift===2?['1. muudatus','2. muudatus']:[]),'Toimingud'],cells)+'</div><p class="sub">Enter salvestab katsekaardi. Pliiats avab sekretäri paranduse. X märgib sama ala ülejäänud katsed loobutuks.</p>');
}
function deskLive(){const t=active();return '<div class="liveSummary">'+liveBox(t)+'</div><div class="deskVotes">'+(t&&!isDone(t.a)?voter(t):'<span>Kohtunike valikud ilmuvad aktiivse katse ajal.</span>')+'</div>';}
function awaitingCard(p){return p.tries[lift].some((a,i)=>i<2&&a.status==='done'&&a.due>time()&&p.tries[lift][i+1].w==null&&p.tries[lift][i+1].status!=='skip');}
function secretaryRows(){
 const ps=s.people.filter(p=>p.session===sid&&p.group===group&&p.bw);
 const wait=ps.filter(awaitingCard).sort((a,b)=>Math.max(...b.tries[lift].map(x=>x.order||0))-Math.max(...a.tries[lift].map(x=>x.order||0)));
 const pending=[];
 for(let r=1;r<=3;r++)for(const p of q(sid,group,lift,r))if(!wait.includes(p)&&!pending.includes(p))pending.push(p);
 return [...wait,...pending,...ps.filter(p=>!wait.includes(p)&&!pending.includes(p)).sort((a,b)=>a.lot-b.lot)];
}
function attemptInput(p,l,r){const a=p.tries[l][r-1],key=k(p,l,r),due=r>1?p.tries[l][r-2].due:0,initial=l===2&&r===3?a.initial_w??a.w:a.w;
 const next=r<3?p.tries[l][r]:null,quick=a.status==='done'&&next&&!isDone(next)&&!next.order&&(next.w==null||next.auto);
 const buttons=button('✎','fixmenu',attr('key',key)+' title="Sekretäri parandus" aria-label="Paranda '+r+'. katset"')+(a.status==='done'?button('UUS','retryMenu',attr('key',key)+' title="Määra lisakatse"'):'')+(quick?button('+0','quickWeight',attr('key',key)+' data-add="0"'+(good(a)?' disabled':''))+button('+2.5','quickWeight',attr('key',key)+' data-add="2.5"'):'');
 return '<div class="attemptEntry '+(a.status==='done'?(good(a)?'attemptGood':'attemptBad'):'')+'" title="'+esc(a.status==='done'?result(a):'')+'"><input class="small" aria-label="'+esc(p.last)+' '+r+'. katse" id="kg'+key+'" value="'+esc(a.status==='skip'?'X':initial??'')+'">'+buttons+'<small class="inlineDue" data-end="'+(due||0)+'"></small></div>'+(a.retry?'<small>ASENDUSKATSE</small>':'');
}
function changeInput(p,i){const a=p.tries[2][2],key=k(p,2,3),v=a.weight_changes?.[i-1],on=(a.weight_changes||[]).length===i;return '<div class="changeEntry '+(on?'effectiveChange':'')+'"><input aria-label="'+esc(p.last)+' '+i+'. muudatus" class="small" id="change'+key+'_'+i+'" value="'+esc(v??'')+'">'+(v!=null?button('✎','fixmenu',attr('key',key)+' '+attr('slot',i)):'')+'</div>'+(on?'<small>TELLITUD '+fmt(a.w)+'</small>':'');}
function updateLive(){for(const p of s.people){const row=root.querySelector('.athleteRow'+p.id),t=active();if(row){const on=t?.p.id===p.id&&t.l===lift&&!isDone(t.a);row.classList.toggle('sel',on);row.classList.toggle('awaitingCard',awaitingCard(p));if(on)row.cells[0].innerHTML='<span class=onAttempt>KATSEL</span>';else if(row.cells[0].querySelector('.onAttempt'))row.cells[0].textContent='';}}if($('live'))$('live').innerHTML=deskLive();for(const p of s.people)for(let l=0;l<3;l++)for(let r=1;r<=3;r++){const key=k(p,l,r),a=p.tries[l][r-1],input=$('kg'+key);if(!input)continue;input.parentElement.classList.toggle('attemptGood',good(a));input.parentElement.classList.toggle('attemptBad',a.status==='done'&&!good(a));const due=input.parentElement.querySelector('[data-end]');if(due)due.dataset.end=r>1?p.tries[l][r-2].due||0:0;if(!dirty.has(input.id)&&document.activeElement!==input)input.value=a.status==='skip'?'X':(l===2&&r===3?a.initial_w??a.w:a.w)??'';}}
function division(v,abs=false){return s.people.filter(p=>p.bw&&p.ages.includes(v.age)&&p.sex===v.sex&&(abs||p.cat===v.cat)&&!p.gst);}
function finished(ps){return ps.length>0&&ps.every(p=>p.out||p.tries.flat().every(isDone));}
function boardRows(v){return inDivision(v.age,()=>boardRowsInner(v));}
function boardRowsInner(v){
 const category=division(v),rs=rank(category);
 const rest=category.filter(p=>!rs.includes(p)).sort((a,b)=>a.lot-b.lot);
 return [...rs,...rest].map(p=>[String(rs.includes(p)?rs.indexOf(p)+1:'–'),tag(p),esc(p.club),...L.map((_,l)=>best(p,l)?fmt(best(p,l)):'–'),total(p)?fmt(total(p)):'–']);
}
function broadcastTable(head,rows,numbers=[]){
 return '<table><thead><tr>'+head.map((h,i)=>'<th class="'+(numbers.includes(i)?'numhead':'')+'">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>numbers.includes(i)?'<td class="num"><div class="numwrap" style="width:'+Math.max(2,...rows.map(x=>String(x[i]).length))+'ch">'+v+'</div></td>':'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
}
function presentation(){
 const weightCats=[...new Set(s.people.filter(p=>p.sex===sex&&p.ages.includes(age)).map(p=>p.cat))].sort(sortCat);
 if(!weightCats.includes(cat))cat=weightCats[0]||'';
 const v={age,sex,cat},ps=division(v),ready=finished(ps),absReady=finished(division(v,true))&&s.absolute.includes(age);
 const order=[...s.ages].sort((a,b)=>(A.includes(a)?A.indexOf(a):100+s.ages.indexOf(a))-(A.includes(b)?A.indexOf(b):100+s.ages.indexOf(b)));
 const awardRows=[];
 for(const ag of order)for(const sx of ['N','M']){
  const classes=[...new Set(s.people.filter(p=>p.ages.includes(ag)&&p.sex===sx&&!p.gst&&p.bw).map(p=>p.cat))].sort(sortCat);
  for(const c of [...classes,...(classes.length&&s.absolute.includes(ag)?['ABS']:[])]){
   const absolute=c==='ABS',v0={mode:absolute?'absolute':'podium',age:ag,sex:sx,cat:absolute?'':c};
   const ready0=finished(division(v0,absolute));
   const shown=(s.shown||[]).some(a=>a[0]===v0.mode&&a[1]===sx&&a[2]===ag&&a[3]===v0.cat);
   awardRows.push(tr([esc(ag),sx,esc(c),shown?'Kuvatud':ready0?'Valmis':'Pooleli',button('Näita TOP 3','award',attr('view',JSON.stringify(v0))+(ready0?'':' disabled'))+' '+button('Alusta ükshaaval','award',attr('view',JSON.stringify({...v0,count:1}))+(ready0?'':' disabled'))]));
  }
 }
 return panel('Eetrigraafika ja autasustamine','<div class="fields">'+select('showAge','Arvestus',opts(s.ages))+select('showSex','Sugu',option('N','Naised')+option('M','Mehed'))+select('showCat','Kaalukategooria',opts(weightCats))+'</div>'+pickSession()+'<div class="row">'+select('lift','Vahetabeli tõste',L.map((l,i)=>option(i,l)).join(''))+select('round','Lõpetatud voor',opts([1,2,3]))+'</div><div class="actions">'+button('Vooru vahetabel · 8 s','view',attr('mode','inter'))+button('Lõpptabel','view',attr('mode','final')+(ready?'':' disabled'))+button('Kategooria TOP 3','view',attr('mode','podium')+(ready?'':' disabled'))+button('Absoluutne TOP 3','view',attr('mode','absolute')+(absReady?'':' disabled'))+button('Katsevaade','view',attr('mode','live'))+button('Peida graafika','view',attr('mode','clear'))+'</div><p class="help">Vali kategooria soovitud autasustamise järjekorras. Lõpptulemused avanevad automaatselt pärast kategooria lõpetamist.</p>')+
 panel('Kategooria protokoll',broadcastTable(['KOHT','NIMI','KLUBI','KÜKK','SURUMINE','TÕMME','KOGUSUMMA'],boardRows(v),[3,4,5,6]))+
 panel('Autasustamise järjekord',(s.screen.mode==='podium'||s.screen.mode==='absolute'?'<div class="row">'+[1,2,3].map((n,i)=>button(['Näita pronksi','Lisa hõbe','Näita kogu pjedestaali'][i],'reveal',attr('count',n))).join('')+'</div>':'')+table(['Arvestus','Sugu','Klass','Seis',''],awardRows))+
 panel('Absoluutarvestuse seaded',s.ages.map(a=>check('absage',a,a,s.absolute.includes(a))).join('')+button('Salvesta valik','absolute_config'))+
 panel('Failid','<div class="row"><a class="btn" href="/export" download="EJTL-protokoll.csv">Laadi protokoll (CSV)</a><a class="btn" href="/backup" download="voistlus.sqlite">Laadi varukoopia</a></div>');
}
function finishedLink(entry){
 return '<a class="btn" href="/finished/'+entry.id+'" download="voistlus-'+entry.id+'.sqlite">Laadi varukoopia</a>';
}
function finishPanel(){
 if(!s.finished_meets)return '';
 const archive=s.finished_meets;
 const hint=s.can_finish?'Võid lõpetada ka poolelioleva läbimängu. Programm salvestab senise seisu ja avab uue võistluse seadistuse.':'Praegu pole ühtegi võistlust pooleli.';
 const list=archive.length?'<details><summary>Lõpetatud võistlused ('+archive.length+')</summary>'+
  table(['Võistlus','Lõpetatud',''],archive.map(entry=>tr([esc(entry.title),new Date(entry.ended*1000).toLocaleString('et-EE'),finishedLink(entry)])))+
  (window.EJTL_CLOUD?'<p class="sub">Varasema võistluse avamiseks laadi selle varukoopia alla ja vali „Impordi senine võistlus”.</p>':'')+'</details>':'';
 return '<section class="panel"><div class="headrow"><div><h2>Võistluse lõpetamine</h2><p class="sub">'+hint+'</p></div>'+
  button('Lõpeta võistlus','finish_meet',s.can_finish?'':' disabled')+'</div>'+list+'</section>';
}
function confirmFinish(){
 if(!desk||!s.can_finish)return;
 const revision=s.rev,dialog=document.createElement('dialog');
 dialog.setAttribute('aria-labelledby','finishTitle');
 dialog.innerHTML='<h2 id="finishTitle">Kas lõpetada võistlus „'+esc(s.title)+'”?</h2>'+
  '<p>Programm salvestab praeguse seisu varukoopiana ja avab uue võistluse tühja seadistuse. Kõik kellad peatuvad ja kohtunikud peavad uuesti liituma.</p>'+
  '<div class="row"><button id="cancelFinish" autofocus>Tühista</button><button id="confirmFinish" class="main">Lõpeta ja alusta uut</button></div><p class="note" role="alert"></p>';
 document.body.append(dialog);
 const cancel=dialog.querySelector('#cancelFinish'),submit=dialog.querySelector('#confirmFinish'),error=dialog.querySelector('.note');
 dialog.onclose=()=>dialog.remove();
 cancel.onclick=()=>dialog.close();
 dialog.oncancel=e=>{if(cancel.disabled)e.preventDefault();};
 submit.onclick=async()=>{
  if(s.rev!==revision){error.textContent='Võistluse seis muutus. Sulge aken ja kontrolli seisu enne lõpetamist.';submit.disabled=true;return;}
  cancel.disabled=submit.disabled=true;
  if(await api({op:'finish_meet',confirm:true})){
   dialog.close();draw();window.scrollTo(0,0);
  }else{
   error.textContent=errorText||'Kontrolli võistluse seisu ja proovi uuesti.';
   cancel.disabled=submit.disabled=false;
  }
 };
 dialog.showModal();
}
function connections(){const url=s.urls?.[0]||location.origin;
 const link=r=>url+'/'+r+(s.cloud&&r!=='kohtunik'?'#view='+s.cloud.view_token:'');
 let qr='';if(s.urls?.length&&typeof qrcode==='function'){const image=qrcode(0,'M');image.addData(url+'/kohtunik');image.make();qr='<div class="qr">'+image.createSvgTag(3,12)+'</div>';}
 return (window.EJTL_CLOUD?cloudPanel():'')+finishPanel()+loadingControls()+panel('Ekraanid ja kohtunike telefonid','<p>Kohtuniku kood <strong>'+esc(s.pin)+'</strong></p>'+qr+'<p>'+(s.cloud?'Veebiaadress: ':'Sama kohtvõrgu aadressid: ')+esc((s.urls||[]).join(' · '))+'</p>'+table(['Vaade','Aadress'],[['Kohtuniku telefon · otsused ja peakohtuniku kell','kohtunik'],['Ülekanne 1 · OBS-i ekraanigraafika','eeter'],['Ekraan 1 · platvorm: nimi, raskus, tuled ja kellad','platvorm'],['Ekraan 2 · soojendusala: järjekord ja võistlusseis','soojendus'],['Ekraan 3 · kettavahetajad: laadimine ja pukid','laadijad'],['Lisavaade · ainult sportlase nimi ja raskus','sportlane'],['Lisavaade · ainult tuled ja kellad','tuled']].map(([n,r])=>tr([n,'<a target="_blank" rel="noopener" href="'+link(r)+'">'+esc(link(r))+'</a>'])))+'<h3>Kohtunike kohad</h3>'+seatNames.map((n,i)=>'<div class="row">'+n+' · '+(s.slots.includes(String(i))?'ühendatud '+button('Vabasta koht','release',attr('seat',i)):'vaba')+'</div>').join(''))+panel('Paranduste ajalugu',table(['Aeg','Katse','Toiming','Eelmine','Uus','Põhjus'],s.audit.slice().reverse().map(x=>tr([new Date(x.at*1000).toLocaleTimeString('et'),esc(x.key),esc(x.what),esc(Array.isArray(x.old)?x.old.join(', '):x.old),esc(Array.isArray(x.new)?x.new.join(', '):x.new),esc(x.reason)]))));}
function weighingSections(){
 const groups=s.sessions.flatMap(session=>session.groups.map(g=>({session:session.name,group:g,people:s.people.filter(p=>p.session===session.name&&p.group===g)})));
 const assigned=new Set(groups.flatMap(g=>g.people.map(p=>p.id))),missing=s.people.filter(p=>!assigned.has(p.id));
 if(missing.length)groups.push({session:'',group:'Määramata grupp',people:missing,missing:true});
 return groups.filter(g=>g.people.length).map(g=>({...g,ages:s.ages.map(age=>({age,people:g.people.filter(p=>s.ages.find(a=>p.ages.includes(a))===age).sort((a,b)=>a.sex.localeCompare(b.sex)||sortCat(a.cat,b.cat)||(a.lot||0)-(b.lot||0)||a.id-b.id)})).filter(a=>a.people.length)}));
}
function printView(){return printDocument();}
function tower(){return inDivision(active()?.p.ages[0],()=>towerInner());}
function towerInner(){const t=active();if(!t)return '';const {p,a,l}=t;const ag=p.ages[0];
 let list=s.people.filter(x=>x.sex===p.sex&&x.cat===p.cat&&x.ages.includes(ag)&&(!x.gst||x.id===p.id)).sort((x,y)=>best(y,l)-best(x,l)||x.lot-y.lot);
 const idx=list.indexOf(p),start=Math.max(0,Math.min(idx-1,list.length-4));list=list.slice(start,start+4);
 const top=a.status==='done'?signals(a)+'<div class="verdict '+(good(a)?'ok':'bad')+'">'+result(a)+'</div>':'<div class="logo"><img src="/assets/logo.png" alt="EJTL"></div>';
 const hist=p.tries[l].map(x=>'<span class="'+(x.status==='done'?(good(x)?'ok':'bad'):'')+'">'+fmt(x.w)+'</span>').join('');
 return '<aside class="tower">'+top+'<div class="bluebar">'+esc(ag)+' / '+p.sex+' '+esc(p.cat)+' · '+L[l]+'</div>'+list.map(x=>'<div class="item '+(x===p?'active':'')+'"><span>'+esc(x===p?p.first+' '+p.last:x.last)+(x.gst?' · VV':'')+'</span><span>'+fmt(x===p?a.w:best(x,l)||null)+'</span></div>'+(x===p?recordBadge(t)+'<div class="attempts">'+hist+'</div>':'')).join('')+'</aside>';}
function air(){return inDivision(s.screen.age,()=>airInner());}
function airInner(){if(s.pause>time())return pauseAir();let v=s.screen,mode=v.mode;if(mode==='pause_auto')mode='live';
 if(mode==='inter'&&v.until<=time())mode='live';
 if(mode==='clear')return '';
 if(mode==='live')return tower()+personalCorner()+correctionCorner();
 if(mode==='inter'){
  const cohort=division(v).filter(p=>p.group===v.group&&p.session===v.sid);
  const ranked=cohort.map(p=>({p,b:best(p,v.l,v.r)})).sort((x,y)=>y.b-x.b||x.p.bw-y.p.bw||x.p.lot-y.p.lot);
  const elapsed=Math.max(0,time()-(v.until-8));
  const offset=Math.min(Math.ceil(ranked.length/6)-1,Math.floor(elapsed/8*Math.ceil(ranked.length/6)))*6;
  const slice=ranked.slice(offset,offset+6);
  const visible=ranked.length<=6?ranked:slice;
  return tower()+'<aside class="side"><div class="topline">'+esc(v.group)+' · '+L[v.l]+' / '+v.r+'. vooru järel</div><div class="bluebar">'+esc(v.age)+' / '+v.sex+' '+esc(v.cat)+'</div>'+broadcastTable(['KOHT','NIMI','TULEMUS'],visible.map(x=>[x.b?String(ranked.indexOf(x)+1):'–',esc(x.p.last),fmt(x.b||null)]),[2])+'</aside>';
 }
 const title=mode==='final'?'Lõpptulemused':mode==='absolute'?'Absoluutarvestus':'Autasustamine';
 const abs=mode==='absolute',ps=division(v,abs),ranking=rank(ps,abs);
 let content='';
 if(mode==='final'){const rows=boardRows(v),n=Math.max(1,Math.ceil(rows.length/10)),sheet=Math.floor(time()/7)%n;
 content=broadcastTable(['KOHT','NIMI','KLUBI','KÜKK','SURUMINE','TÕMME','KOGUSUMMA'],rows.slice(sheet*10,sheet*10+10),[3,4,5,6]);}
 else content='<div class="podium">'+[1,0,2].filter(i=>ranking[i]&&(v.count==null||i>=Math.min(3,ranking.length)-v.count)).map(i=>{const p=ranking[i];return '<div class="medal '+(!i?'first':'')+'"><b>'+['I','II','III'][i]+'</b>'+tag(p)+'<br>'+esc(p.club)+'<br>'+fmt(total(p))+(abs?' · '+gl(p).toFixed(2).replace('.',',')+' GL':'')+'</div>';}).join('')+'</div>';
 return '<section class="board '+(mode==='podium'||mode==='absolute'?'awardLower':'')+'"><div class="topline"><h2>'+esc(s.title)+' · '+title+'</h2></div><div class="bluebar">'+esc(v.age)+' / '+v.sex+(abs?'':' '+esc(v.cat))+'</div>'+content+'</section>';
}
function nextLoad(){
 const t=active();if(!t)return null;
 const session=s.sessions.find(x=>x.name===t.p.session);if(!session)return null;
 const groups=session.groups;const start=(t.l*groups.length+groups.indexOf(t.p.group))*3+t.r-1;
 for(let i=start;i<groups.length*9;i++){const l=Math.floor(i/(groups.length*3)),r=i%3+1,g=groups[Math.floor(i/3)%groups.length];
 const pending=q(session.name,g,l,r).filter(p=>k(p,l,r)!==t.key);
 if(pending.some(p=>!p.tries[l][r-1].w))return null;
 const p=pending[0];
 if(p){const a=p.tries[l][r-1];return {p,a,l};}}
 return null;
}
function plates(w){
 const remain=((w-25)/2);
 if(remain<0)return '<p>Standardkang ja lukud kokku 25 kg. Kontrolli laadimist.</p>';
 const sizes=[[25,'#e53b35'],[20,'#1555b2'],[15,'#f3c444'],[10,'#2c9a63'],[5,'#eee'],[2.5,'#383b42'],[1.25,'#b7c1c9'],[.5,'#c5cbd1'],[.25,'#b3bbc5']];
 let units=Math.round(remain*100),parts=[];
 for(const [size,color] of sizes){while(units>=size*100){parts.push([size,color]);units-=size*100;}}
 if(units||Math.abs(remain*100-Math.round(remain*100))>.001)return '<p>Raskus ei sobitu standardse kettakomplektiga.</p>';
 parts.push(['L','#c1c8cf']);const span=Math.max(320,parts.length*30+30);
 let img='<svg class="barbell" viewBox="'+[-span-100,-85,(span+100)*2,170].join(' ')+'" aria-label="Kettad ja lukud mõlemal pool"><rect x="'+(-span-90)+'" y="-4" width="'+((span+90)*2)+'" height="8" fill="#aaa"/>';
 for(const side of [-1,1]){parts.forEach(([v,c],i)=>{const cx=side*(100+i*29),h=v==='L'?30:v>=10?140:45+Number(v)*6;
 img+='<rect x="'+(cx-13)+'" y="'+(-h/2)+'" width="26" height="'+h+'" rx="3" fill="'+c+'" stroke="#a4b3bd"/><text x="'+cx+'" y="4" text-anchor="middle" font-size="12" fill="'+(['#383b42','#1555b2'].includes(c)?'white':'black')+'">'+(v==='L'?'L':fmt(v))+'</text>';});}
 return img+'</svg>';
}
const rackText=(p,l)=>l===0?'Kükipukk '+esc(p.rack[0]||'–'):l===1?'Surumispukk '+esc(p.rack[1]||'–')+' · Turvatalad '+esc(p.rack[2]||'–')+' · Jalaplokid '+triText(p.blocks)+' · Liftoff '+triText(p.liftoff):'';
function publicView(){
 const current=active(),t=page==='/laadijad'&&(!current||isDone(current.a))&&s.next_attempt?unpack(s.next_attempt):current;
 if(page==='/eeter')return air();
 if(page==='/laadijad')return loadersView();
 if(s.pause>time()&&['/platvorm','/sportlane','/tuled'].includes(page))return pauseScreen();
 if(page==='/platvorm')return platformView();
 if(page==='/soojendus')return warmupView();
 if(page==='/tuled')return '<div class="full signalScreen"><div class="clock">'+(t&&t.a.status!=='done'?clock():'–')+'</div>'+signals(t?.a)+'<div class="timers">'+timers().map(x=>'<div>'+esc(x.p.last)+' · '+(x.i+2)+'. '+L[x.l]+'<br>'+left(x.a.due)+' s</div>').join('')+'</div></div>';
 if(!t)return '';
 if(page==='/sportlane')return '<div class="full"><div class="bigName">'+tag(t.p)+'</div><div class="bigKg">'+fmt(t.a.w)+' kg</div></div>';
 const loadQueue=q(t.p.session,t.p.group,t.l,t.r),after=loadQueue[loadQueue.findIndex(p=>p.id===t.p.id)+1];
 const n=after?unpack(k(after,t.l,t.r)):null;
 return '<div class="full"><div class="loadKg">'+fmt(t.a.w)+' kg</div>'+plates(t.a.w)+'<div class="rack">'+rackText(t.p,t.l)+'</div><div class="nextload">'+(n?'Järgmisena · '+fmt(n.a.w)+' kg · '+rackText(n.p,n.l):'')+'</div></div>';
}
const refereeHints=[[["Katse loeb"], ["Sügavus"], ["Põlved lukustamata", "keha pole sirge", "topeltpõrge", "kangi allaliikumine"], ["Katse ebaõnnestus", "Käsklused", "jalgade liikumine", "kõrvaline abi", "küünarnukkide toetus jalgadele", "aeg läbi", "muud vead"]], [["Katse loeb"], ["Küünarnukkide sügavus", "kang ei puuduta keha", "kang puudutab vööd"], ["Küünarnukid lukustamata alguses või lõpus", "kangi allaliikumine"], ["Katse ebaõnnestus", "Käsklused", "pea/õlad/tuharad tõusevad", "kehaga tõukamine", "kõrvaline abi", "aeg läbi", "muud vead"]], [["Katse loeb"], ["Põlved lukustamata", "keha pole sirge", "õlad ees"], ["Kangi allaliikumine", "kangi toetamine reitele"], ["Katse ebaõnnestus", "Käsklused", "kangi lahtilaskmine", "jalgade liikumine", "aeg läbi", "muud vead"]]];
function recordsView(){
 const rows=s.records||[],view=s.record_view?.rows||rows,permissions=[...new Set(rows.map(r=>r.series+'|'+r.age))],series=[...new Set(rows.map(r=>r.series))];
 const heads=['Rekordisari','Võistlusviis','Ala','Sugu','Vanuseklass','Kaaluklass','Tõste','Raskus','Staatus'];
 return wideRecordsView()+'<details><summary>Varasem 9–11 veeruga import</summary>'+panel('Rekordite import Excelist','<p class="sub">Üks rekord või norm real. Kopeeri veerud ilma päiseta: '+heads.join(', ')+'. Soovi korral lisa lõppu rekordiomanik ja kuupäev. Kümnendmärk võib olla koma või punkt. Praegu on toetatud kolmevõistlus.</p><p class="sub">Näide: Eesti / Klassikaline / Kolmevõistlus / N / Noored / -57 / Kükk / 100.5 / Rekord. Staatus on Rekord või Norm. Tõste võib olla Kükk, Surumine, Jõutõmme või Kogusumma.</p><textarea id="recordPaste" rows="6" style="width:100%" aria-label="Rekorditabel Excelist"></textarea><div class="row"><label class="check"><input type="checkbox" id="replaceRecords">Asenda kõik senised rekorditabelid</label>'+button('Impordi rekordid','records_import',''+(Object.keys(s.phase).length?' disabled':''),'main')+'</div>')+
 '</details>'+panel('Võistluse rekordiseaded','<p class="sub">Vali jälgitavad rekordisarjad ning selle võistluse arvestused, mille rekordikatseteks on lubatud 0,5 kg sammuga eriraskused. Kõigi teiste vanuseklasside rekordeid kontrollitakse tulemuse põhjal, kuid nende tõttu eriraskust ei lubata. Eesti rekordite vanuseklass leitakse sünniaasta järgi; võistlusrekorditel kasutatakse osaleja arvestusi. Jälgimine peab vastama võistluse rekordikõlblikkusele.</p><h3>Jälgitavad rekordisarjad</h3>'+series.map(x=>check('recordSeries',x,x,!(s.record_disabled||[]).includes(x))).join('')+'<h3>Eriraskused lubatud</h3>'+permissions.map(x=>check('recordAllowed',x,x.replace('|',' · '),(s.record_allowed||[]).includes(x))).join('')+'<div class="row">'+button('Salvesta rekordiseaded','records_settings','','main')+'</div>')+
 panel('Kehtivad rekordid ja normid · '+rows.length,table([...heads,''],view.map((r,i)=>tr([esc(r.series),r.mode==='Classic'?'Klassikaline':'Varustusega',esc(r.discipline),r.sex,esc(r.age),esc(r.cat),r.lift===3?'Kogusumma':L[r.lift],fmt(r.value),esc(r.kind),button('Muuda','recordedit',attr('index',i))])))+'<p class="sub">Kolmevõistluse rekorditähis on esialgne, kuni sportlasel on kehtiv kogusumma. Programm ei saada tulemusi alaliidu rekordiregistrisse.</p>');
}
function refereeLabel(l,c,i){return '<i class="dot '+c+'" aria-hidden="true"></i><span>'+colors[i]+'</span><span class="refHints">'+refereeHints[l][i].map(text=>'<span>'+esc(text)+'</span>').join('')+'</span>';}
function referee(){
 if(s.role==null)return '<section class="panel phone"><h1>Kohtuniku pult</h1>'+input('pin','Ühenduskood')+'<p>Vali koht platvormi suhtes.</p><div class="actions">'+seatNames.map((n,i)=>button(n,'claim',attr('seat',i)+(s.slots.includes(String(i))?' disabled':''))).join('')+'</div></section>';
 const seat=Number(s.role),current=active(),t=seat===1&&(!current||isDone(current.a))&&s.next_attempt?unpack(s.next_attempt):current,preview=t&&t.key!==s.active;
 return '<section class="panel phone"><span>'+seatNames[seat].toUpperCase()+'</span><h1>'+(t?tag(t.p):'Ootel')+'</h1>'+(t?'<h2>'+L[t.l]+' · '+t.r+'. katse · '+fmt(t.a.w)+' kg</h2><div class="choices">'+cards.map((c,i)=>button(refereeLabel(t.l,c,i),'vote',attr('key',t.key)+' '+attr('gen',s.generation)+' '+attr('seat',seat)+' '+attr('card',c)+' aria-pressed="'+(t.a.votes[seat]===c)+'"'+(preview?' disabled':''),t.a.votes[seat]===c?'chosen':'')).join('')+'</div>'+(seat===1&&!isDone(t.a)?button(s.clock?('end'in s.clock?'Peata kell':'Kell peatatud'):'Käivita '+(60+(t.a.rest_bonus||0))+' s','clock',attr('key',t.key)+' '+attr('weight',t.a.w)+' '+attr('gen',s.generation)+(s.clock&&'left'in s.clock?' disabled':''),'main')+'<p class="clock" id="phoneClock">'+clock()+' s</p>':''):'')+'</section>';
}
const dirty=new Set();
const tabs=[['register','Võistlus ja nimekiri'],['weigh','Kaalumisandmed'],['groups','Sessioonid ja grupid'],['printing','Printimine'],['records','Rekordid'],['protocol','Võistlus'],['air','Ülekanne ja medalid'],['devices','Ekraanid ja failid']];
function renderPublicView(){
 const html=publicView();
 const logo=page==='/eeter'&&root.querySelector('.tower > .logo');
 if(!logo){root.innerHTML=html;return;}
 // Hoia eetris olev logo paigal ka siis, kui rekorditähis või muu graafika uueneb.
 const next=document.createElement('template');
 next.innerHTML=html;
 const nextLogo=next.content.querySelector('.tower > .logo');
 if(!nextLogo){root.replaceChildren(next.content);return;}
 function updateAfter(current,incoming){
  while(current.nextSibling)current.nextSibling.remove();
  while(incoming.nextSibling)current.parentNode.append(incoming.nextSibling);
 }
 updateAfter(logo,nextLogo);
 updateAfter(logo.parentNode,nextLogo.parentNode);
}
function draw(preserve=false){
 if(!s)return;
 if(!desk&&!prints&&!phone){document.body.className=page==='/eeter'?'tv':'screen';renderPublicView();return;}
 if(prints){root.innerHTML=page==='/print'?printDocument():printView();if(page==='/print'&&!printLaunched){printLaunched=true;document.fonts.ready.then(()=>setTimeout(()=>window.print(),200));}return;}
 const scrollPosition=[window.scrollX,window.scrollY];const focusedId=document.activeElement?.id,caret=document.activeElement?.selectionStart;
 const previous=preserve?capture():{};for(const id of Object.keys(previous))if(!dirty.has(id))delete previous[id];
 if(phone){root.innerHTML='<p id="err" class="note">'+esc(errorText)+'</p>'+referee();restore(previous);return;}
 const views={register,weigh:weighView,groups:groupsView,printing:printingView,records:recordsView,protocol,air:presentation,devices:connections};
 root.innerHTML='<header><img src="/assets/logo.png" alt="EJTL"><div><h1>'+esc(s.title)+'</h1><span class="sub">Sekretäri töökoht · v1.11 · '+esc(s.date||'Kuupäev määramata')+'</span></div></header><nav class="tabs">'+tabs.map(([id,n])=>button(n,'tab',attr('tab',id),(id===tab?'on ':'')+(id==='protocol'?'competitionTab':''))).join('')+'</nav><p role="alert" id="err" class="note">'+esc(errorText)+'</p>'+views[tab]();
 for(const [id,v] of Object.entries({sid,group,lift,round,showAge:age,showSex:sex,showCat:cat}))if($(id))$(id).value=v;
 if($('variant'))$('variant').value=s.mode;
 if($('caps'))$('caps').value=s.ipf?'ipf':'own';
 restore(previous);
 if($('personcat')){catsFor();const saved=previous.personcat?.[0];if(saved&&[...$('personcat').options].some(o=>o.value===saved))$('personcat').value=saved;}
 if($('pauseClock'))tick();
 if(preserve){if(focusedId&&$(focusedId)){$(focusedId).focus({preventScroll:true});try{$(focusedId).setSelectionRange(caret,caret);}catch{}}window.scrollTo(...scrollPosition);}
 if(tab==='weigh')validateWeights();
 if(tab==='groups'){for(const [id,key] of [['groupSex','sex'],['groupAge','age'],['groupCat','cat']])if($(id))$(id).value=groupUI[key];groupSelection();}
}
root.addEventListener('input',e=>{if(e.target.id==='groupSearch'){const pos=e.target.selectionStart;groupUI.search=e.target.value;groupUI.selected.clear();draw(true);$('groupSearch').focus();$('groupSearch').setSelectionRange(pos,pos);return;}if(/^w\d+_(bw|vv)$/.test(e.target.id))validateWeights();if(e.target.id)dirty.add(e.target.id);if(['women','men'].includes(e.target.id)&&$('caps')){$('caps').value='own';dirty.add('caps');}});
root.addEventListener('change',e=>{
 const id=e.target.id;
 if(e.target.name==='assign'){if(e.target.checked)groupUI.selected.add(e.target.value);else groupUI.selected.delete(e.target.value);groupSelection();return;}
 if(id==='groupAll'){groupUI.selected=new Set(e.target.checked?groupRows().map(p=>String(p.id)):[]);draw(true);return;}
 if(['groupSex','groupAge','groupCat'].includes(id)){groupUI[{groupSex:'sex',groupAge:'age',groupCat:'cat'}[id]]=val(id);groupUI.selected.clear();draw(true);return;}
 if(/^w\d+_(bw|vv)$/.test(id))validateWeights();
 if(id==='sid'){groupUI.view='';groupUI.selected.clear();sid=val(id);group=sess()?.groups[0]||'';if(phase()){group=phase().g;lift=phase().l;round=phase().r;}}
 else if(id==='group')group=val(id);
 else if(id==='lift')lift=Number(val(id));
 else if(id==='round')round=Number(val(id));
 else if(id==='showAge')age=val(id);
 else if(id==='showCat')cat=val(id);
 else if(id==='showSex')sex=val(id);
 else if(id==='personsex'||e.target.name==='personages'){catsFor();return;}
 else return;
 dirty.delete(id);draw(false);
});
const split=v=>v.split(';').map(x=>x.trim()).filter(Boolean);
async function run(b){
 const {do:op,pid,key,mode}=b.dataset;
 if(op==='finish_meet'){confirmFinish();return;}
 if(window.EJTL_CLOUD&&op.startsWith('cloud')){await cloudAction(op);return;}
 if(await recordAction(b))return;
 if(op==='records_import'){
  const lines=val('recordPaste').trim().split(/\r?\n/).filter(Boolean),fields=['series','mode','discipline','sex','age','cat','lift','value','kind','holder','date'];
  const rows=lines.map((line,i)=>{const cells=line.split('\t').map(x=>x.trim());if(cells.length<9||cells.length>11)throw Error('Rekorditabeli real '+(i+1)+' peab olema 9–11 veergu.');return Object.fromEntries(fields.map((f,j)=>[f,cells[j]||'']));});
  if(await api({op,rows,replace:$('replaceRecords').checked})){dirty.delete('recordPaste');draw();}return;
 }
 if(op==='records_settings'){await api({op,allowed:checks('recordAllowed'),disabled:[...new Set((s.records||[]).map(r=>r.series))].filter(x=>!checks('recordSeries').includes(x))});return;}

 if(op==='groupView'){groupUI.view=b.dataset.view;groupUI.selected.clear();draw(true);return;}
 if(op==='groupSort'){groupUI.direction=groupUI.sort===b.dataset.sort?-groupUI.direction:1;groupUI.sort=b.dataset.sort;draw(true);return;}
 if(op==='printdoc'){openPrint(b.dataset.doc);return;}
 if(op==='tab'){dirty.clear();tab=b.dataset.tab;statusMsg('');if(tab==='protocol'&&phase()){group=phase().g;lift=phase().l;}draw();return;}
 if(op==='custom'){const x=document.createElement('input');x.name='customage';x.placeholder='Arvestuse nimetus';$('customs').append(x);x.focus();return;}
 if(op==='editsetup'){window.configured=false;draw();return;}
 if(op==='setup'){
 const ages=[...checks('age'),...[...document.querySelectorAll('[name=customage]')].map(n=>n.value.trim()).filter(Boolean)];
 window.configured=true;
 if(!await api({op,title:val('title'),date:val('date'),weigh:val('weigh'),mode:val('variant'),ages,absolute:ages,multi:checks('multi').length>0,ipf:val('caps')==='ipf',classes:{N:split(val('women')),M:split(val('men'))}})){window.configured=false;draw(true);}
 return;
 }
 if(op==='remove_person'){if(confirm('Eemaldada võistleja registreerimisnimekirjast?'))await api({op,id:pid});return;}
 if(op==='editperson'){window.editPerson=Number(pid);const p=named(pid);draw();
 for(const id of ['first','last','club','year']){$(id).value=p[id];dirty.add(id);}
 for(let i=0;i<3;i++){$('pb'+i).value=p.pb?.[i]??'';dirty.add('pb'+i);}for(const f of ['blocks','liftoff']){$(f).value=p[f]===true?'yes':p[f]===false?'no':'';dirty.add(f);}
 $('personsex').value=p.sex;for(const e of document.querySelectorAll('[name=personages]'))e.checked=p.ages.includes(e.value);
 catsFor();$('personcat').value=p.cat;$('first').focus();return;}
 if(op==='import'){
  const lines=val('rosterPaste').trim().split(/\r?\n/).filter(Boolean);
  const rows=lines.map((line,i)=>{const cols=line.split('\t').map(x=>x.trim());if(cols.length<7||cols.length>10)throw Error('Real '+(i+1)+' peab olema 7–10 veergu.');
   const [first,last,club,sex,year,aa,raw]=cols;let cat=raw.replace(/kg/ig,'').trim().replace(/^-/,'−');if(/^\d+$/.test(cat))cat='−'+cat;
   return {first,last,club,sex:sex.toUpperCase(),year,ages:aa.split(',').map(x=>x.trim()),cat,pb:[7,8,9].map(j=>cols[j]||null)};});
  if(await api({op,rows})){dirty.delete('rosterPaste');$('rosterPaste').value='';}return;
 }
 if(op==='addperson'){const ok=await api({op:window.editPerson?'edit_person':Object.keys(s.phase).length?'late':'person',id:window.editPerson,...(window.editPerson?{guest:$('personGuest').checked}:{}),first:val('first'),last:val('last'),year:val('year'),club:val('club'),pb:[0,1,2].map(i=>val('pb'+i)),blocks:triValue('blocks'),liftoff:triValue('liftoff'),sex:val('personsex'),ages:checks('personages'),cat:val('personcat')});
 if(ok){window.editPerson=null;draw(true);for(const id of ['first','last','year','club','pb0','pb1','pb2','blocks','liftoff']){dirty.delete(id);$(id).value='';}$('blocks').value='no';$('liftoff').value='yes';$('first').focus();}return;}
 if(op==='draw'){if(confirm(s.draws?'Loosida kõigile uued LOT-numbrid? Seejärel prindi kaalumisjärjekord uuesti.':'Loosida unikaalsed LOT-numbrid?'))await api({op});return;}
 if(op==='dns'){const reason=prompt('Mitteosalemise põhjus','Ei osale');if(reason)await api({op,id:pid,reason,bw:val('w'+pid+'_bw')});return;}
 if(op==='weigh'||op==='weighbulk'){
 const selected=op==='weigh'?[named(pid)]:ordered().filter(p=>val('w'+p.id+'_bw')&&(!p.bw||[...dirty].some(k=>k.startsWith('w'+p.id+'_'))));
 if(!selected.length)return statusMsg('Täidetud või muudetud ridu ei ole.');
 const invalid=selected.find(p=>weightError(p));if(invalid){validateWeights();statusMsg(invalid.first+' '+invalid.last+': '+weightError(invalid));return;}
 const rows=selected.map(weightRow);if(await api(op==='weigh'?{op,...rows[0]}:{op,rows})){for(const p of selected)for(const key of [...dirty])if(key.startsWith('w'+p.id+'_'))dirty.delete(key);}
 return;
 }
 if(op==='session'){const name=val('sessionName'),groups=split(val('groupNames')),start=val('start');
 if(await api({op,name,groups,start:start?new Date(start).getTime()/1000:0})){sid=name;group=groups[0];dirty.clear();draw();}return;}
 if(op==='age_order'){const order=s.ages.slice(),i=Number(b.dataset.index),j=i+Number(b.dataset.step);if(j>=0&&j<order.length){[order[i],order[j]]=[order[j],order[i]];await api({op,ages:order});}return;}
 if(op==='assign'||op==='unassign'){const ids=[...groupUI.selected];if(!ids.length)return statusMsg('Märgi sportlased.');if(await api({op,ids,session:sid,group})){groupUI.selected.clear();draw(true);}return;}
 if(op==='phase'){if(await api({op,session:sid})){group=phase().g;lift=phase().l;round=phase().r;dirty.clear();draw();}return;}
 if(op==='pause_end'){await api({op});return;}
 if(op==='pause'){await api({op,minutes:val('pauseMinutes')});return;}
 if(op==='notice'){const p=members(sid,group)[0];if(p&&confirm('Kas teadustaja kuulutas selle grupi algraskuste lisaminuti välja?'))await api({op,id:p.id,lift});return;}
 if(op==='quickWeight'){const t=unpack(key),nextKey=k(t.p,t.l,t.r+1);if(await api({op:'weight',key:nextKey,w:t.a.w+Number(b.dataset.add)})){dirty.delete('kg'+nextKey);draw(true);}return;}
 if(op==='retryMenu'){const t=unpack(key),dialog=document.createElement('dialog');dialog.innerHTML='<h2>Määra lisakatse · '+tag(t.p)+'</h2><p>'+esc(L[t.l])+' · '+t.r+'. katse. Asenduskatse määratakse sama vooru lõppu, arvestades rekordikatse ja viimase jõutõmbekatse erandeid.</p>'+input('retryW','Katseraskus','text',t.a.w)+'<button id="retrySave">Määra lisakatse</button> <button id="retryClose">Sulge</button><p id="retryError" class="note"></p>';document.body.append(dialog);dialog.showModal();$('retryClose').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();$('retrySave').onclick=async()=>{if(await api({op:'retry',key,w:val('retryW')}))dialog.close();else $('retryError').textContent=errorText;};return;}
 if(op==='weight'){const w=val('kg'+key).trim();if(await api({op:/^x$/i.test(w)?'skip_lift':op,key,w}))dirty.delete('kg'+key);return;}
 if(op==='thirdchange'){const slot=Number(b.dataset.slot),a=unpack(key).a;if(slot!==((a.weight_changes||[]).length+1))return statusMsg('Kasuta muudatusi järjekorras; olemasoleva sisestuse parandamiseks vajuta pliiatsit.');if(await api({op:'weight',key,w:val('change'+key+'_'+slot)}))dirty.delete('change'+key+'_'+slot);return;}
 if(op==='report_settings'){await api({op,place:val('reportPlace')});return;}
 if(op==='loading_settings'){await api({op,bar:val('barWeight'),collars:val('collarWeight')});return;}
 if(op==='loading_confirm'){await api({op,key:s.loading.key,counts:[0,1,2,3,4,5,6,7,8].map(i=>Number(val('loadCount'+i)))});return;}

 if(op==='call'||op==='receive'||op==='change_received'){await api({op,key});return;}
 if(op==='vote'){
 if(phone&&s.role!=null&&unpack(key)?.a.status==='done')return statusMsg('Paranduse saab teha sekretär.');
 await api({op,key,generation:Number(b.dataset.gen),seat:Number(b.dataset.seat),card:b.dataset.card});return;
 }
 if(op==='clock'){await api({op,key,generation:Number(b.dataset.gen),run:!s.clock,...(b.dataset.weight?{weight:Number(b.dataset.weight)}:{})});return;}
 if(op==='claim'){await api({op,pin:val('pin'),seat:Number(b.dataset.seat)});return;}
 if(op==='release'){if(confirm('Vabastada koht uue telefoni jaoks?'))await api({op,seat:b.dataset.seat});return;}
 if(op==='withdraw'){const reason=prompt('Katkestamise põhjus');if(reason)await api({op,id:pid,reason});return;}
 if(op==='rack'){
 const p=named(pid),dialog=document.createElement('dialog');dialog.innerHTML='<h2>'+tag(p)+'</h2><div class="fields">'+p.rack.map((v,i)=>input('rackEdit'+i,['Kükipukk','Surumispukk','Turvatalad'][i],'text',v)).join('')+triSelect('rackBlocks','Jalaplokid',p.blocks)+triSelect('rackLiftoff','Liftoff',p.liftoff)+'</div><div class="row"><button id="saveRack">Salvesta</button><button id="closeRack">Sulge</button></div><p id="rackError" class="note"></p>';document.body.append(dialog);dialog.showModal();$('closeRack').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();$('saveRack').onclick=async()=>{if(await api({op:'rack',id:pid,rack:[0,1,2].map(i=>val('rackEdit'+i)),blocks:triValue('rackBlocks'),liftoff:triValue('rackLiftoff')}))dialog.close();else $('rackError').textContent=errorText;};return;
 }
 if(op==='fixmenu'){
 const k0=key||k(named(pid),lift,round),t=unpack(k0),slot=Number(b.dataset.slot||0),history=t.a.weight_changes||[],w=slot?history[slot-1]:t.l===2&&t.r===3?t.a.initial_w??t.a.w:t.a.w;
 const dialog=document.createElement('dialog');let votes=t.a.votes.slice();
 dialog.innerHTML='<h2>'+tag(t.p)+' · '+L[t.l]+' · '+t.r+'. katse</h2>'+input('fixW','Parandatud raskus','text',w??'')+'<div class="row"><button id="saveWeight">Paranda raskus</button></div>'+(t.a.status==='done'?'<h3>Kohtunike otsused</h3><div id="fixVotes" class="row">'+seatNames.map((name,i)=>'<div class="voter"><span>'+name+'</span>'+cards.map((c,j)=>'<button class="dot '+c+(votes[i]===c?' chosen':'')+'" data-seat="'+i+'" data-card="'+c+'" aria-label="'+name+' '+colors[j]+'"></button>').join('')+'</div>').join('')+'</div><button id="saveVotes">Paranda otsus</button> <button id="retryAttempt">Anna asenduskatse</button>':'')+' <button id="dismiss">Sulge</button><p id="fixError" class="note"></p>';
 document.body.append(dialog);dialog.showModal();$('dismiss').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 if($('fixVotes'))$('fixVotes').onclick=e=>{const b=e.target.closest('[data-card]');if(!b)return;votes[Number(b.dataset.seat)]=b.dataset.card;for(const x of b.parentElement.querySelectorAll('button'))x.classList.toggle('chosen',x===b);};
 const send=async d=>{if(await api(d)){dirty.delete('kg'+k0);dirty.delete('change'+k0+'_'+slot);dialog.close();draw(true);}else $('fixError').textContent=errorText;};
 if($('saveVotes'))$('saveVotes').onclick=()=>send({op:'votesfix',key:k0,votes});
 if($('retryAttempt'))$('retryAttempt').onclick=()=>send({op:'retry',key:k0,w:val('fixW')});
 $('saveWeight').onclick=()=>send({op:'fix',key:k0,w:val('fixW'),...(t.l===2&&t.r===3?{slot}:{})});return;
 }
 if(op==='reveal'){await api({op:'view',view:{...s.screen,count:Number(b.dataset.count)}});return;}
 if(op==='award'){await api({op:'view',view:JSON.parse(b.dataset.view)});return;}
 if(op==='absolute_config'){await api({op,ages:checks('absage')});return;}
 if(op==='view'){await api({op,view:{mode,age,sex,cat,sid,group,l:lift,r:round}});return;}
}
let voteChain=Promise.resolve();
root.addEventListener('click',e=>{const b=e.target.closest('[data-do]');if(!b)return;if(b.dataset.do==='vote')voteChain=voteChain.then(()=>run(b)).catch(err=>statusMsg(err.message));else run(b).catch(err=>statusMsg(err.message));});
root.addEventListener('keydown',e=>{
 if(e.key!=='Enter')return;
 const id=e.target.id;
 if(id.startsWith('kg')){e.preventDefault();run({dataset:{do:'weight',key:id.slice(2)}}).catch(err=>statusMsg(err.message));}
 if(id.startsWith('change')){e.preventDefault();const [key,slot]=id.slice(6).split('_');run({dataset:{do:'thirdchange',key,slot}}).catch(err=>statusMsg(err.message));}
});
addEventListener('beforeunload',e=>{if(s&&((desk&&Object.keys(s.phase).length)||(phone&&credential))){e.preventDefault();e.returnValue='';}});

function tick(){
 if(!s||offline>=(window.EJTL_CLOUD?1:3))return;
 if(['/tuled','/eeter','/platvorm','/soojendus','/sportlane','/laadijad'].includes(page)){renderPublicView();}
 document.querySelectorAll('[data-pause]').forEach(n=>n.textContent=pauseTime(Number(n.dataset.pause)));
 if($('phoneClock'))$('phoneClock').textContent=clock()+' s';
 document.querySelectorAll('[data-end]').forEach(n=>n.textContent=Number(n.dataset.end)>time()?left(Number(n.dataset.end))+' s':'');
}
refresh();setInterval(refresh,550);setInterval(tick,250);
