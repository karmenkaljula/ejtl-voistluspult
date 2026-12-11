/* Saalivaated kasutavad sama protokolli ja järjestusreegleid nagu sekretäri töölaud. */
function platformTimers() {
 const pending = timers();
 const pages = Math.max(1, Math.ceil(pending.length / 4));
 const offset = (Math.floor(time() / 10) % pages) * 4;
 return pending.slice(offset, offset + 4).map(({p,l,i,a}) =>
  '<div class="cardTimer"><span>' + esc(p.last) + ' · ' + L[l] + ' · ' + (i+2) + '. KATSE</span>' +
  '<strong>' + left(a.due) + ' s</strong></div>').join('');
}

function platformView() {
 if(s.pause>time())return pauseScreen();
 const t = active();
 const value = t && !isDone(t.a) ? clock() : '–';
 const pause = s.pause && s.pause > time();
 const clockLabel = pause ? 'ALADEVAHELINE PAUS' : 'KATSEAEG';
 const remaining = pause ? left(s.pause) + ' s' : value + (value === '–' ? '' : ' s');
 return '<section class="platform">' +
  '<div class="platformName">' + (t ? tag(t.p) : 'OOTAB SPORTLAST') + '</div>' +
  '<div class="platformMetrics"><div class="platformWeight">' + (t ? fmt(t.a.w) : '–') + '</div>' +
  '<div class="platformClock"><span>' + clockLabel + '</span><strong>' + remaining + '</strong></div></div>' +
  '<div class="attemptBadges">'+recordBadge(t)+'</div><div class="platformSignals">' + signals(t?.a) + '</div>' +
  '<div class="platformVerdict">' + (t && isDone(t.a) ? result(t.a) : '') + '</div>' +
  '<div class="platformTimers">' + platformTimers() + '</div></section>';
}

function currentGroup() {
 // A new session may start while the previous athlete's decision is still on air.
 const session = s.sessions.find(x => s.phase[x.name] && !s.phase[x.name].finished) ||
  s.sessions.slice().reverse().find(x => s.phase[x.name]);
 if (!session) return null;
 return {session, ...s.phase[session.name]};
}

function screenPage(items, capacity, pinned = []) {
 const rest = items.filter(item => !pinned.includes(item));
 const size = Math.max(1, capacity - pinned.length);
 const count = Math.max(1, Math.ceil(rest.length / size));
 const index = Math.floor(time() / 10) % count;
 return {items: [...pinned, ...rest.slice(index * size, (index + 1) * size)], index, count};
}

function pageLabel(index, count) {
 return count > 1 ? '<span class="pageLabel">' + (index + 1) + ' / ' + count + '</span>' : '';
}

function groupQueue(view) {
 const ps = s.people.filter(p => p.session === view.session.name && p.group === view.g && p.bw && !p.out && p.tries[view.l][view.r-1].status!=='skip');
 const t = active();
 const onBar = t && !isDone(t.a) && t.p.session === view.session.name &&
  t.p.group === view.g && t.l === view.l && t.r === view.r ? t.p : null;
 const waiting = q(view.session.name, view.g, view.l, view.r).filter(p => p !== onBar);
 const missing = waiting.some(p => !p.tries[view.l][view.r - 1].w);
 const next = !view.finished && !(s.pause > time()) ? unpack(s.next_attempt)?.p : null;
 const completed = ps.filter(p => p !== onBar && !waiting.includes(p)).sort((a,b) => a.lot - b.lot);
 const ordered = [...(onBar ? [onBar] : []), ...waiting, ...completed];
 const pinned = ordered.length > 13 ? [onBar, next].filter(Boolean) : [];
 const page = screenPage(ordered, 13, pinned);
 const rows = page.items.map(p => {
  const attempt = p.tries[view.l][view.r - 1];
  let label = String(waiting.indexOf(p) + 1 + (onBar ? 1 : 0));
  let rowClass = '';
  if (p === onBar) { label = 'KANGIL'; rowClass = 'onBar'; }
  else if (p.out || attempt.status === 'skip') { label = 'LOOBUS'; rowClass = 'completed'; }
  else if (attempt.status === 'done') { label = ''; rowClass = 'completed'; }
  else if (!attempt.w) { label = 'OOTAB RASKUST'; rowClass = 'awaiting'; }
  else if (p === next) { label = 'JÄRGMINE'; rowClass = 'upNext'; }
  const name = p === onBar ? tag(p) : esc(p.last);
  return '<tr class="' + rowClass + '"><td>' + label + '</td><td title="' + tag(p) + '">' +
   name + (p.gst ? ' · VV' : '') + '</td><td>' + (attempt.status==='done'?'':attempt.w?fmt(attempt.w):'') + '</td><td>' + p.lot + '</td></tr>';
 }).join('');
 const state = view.finished ? 'SESSIOON LÕPPENUD' : s.pause > time() ?
  'ALADEVAHELINE PAUS · ' + left(s.pause) + ' s' : L[view.l] + ' · ' + view.r + '. VOOR';
 return '<section class="queuePanel"><div class="queueTitle"><span>' + esc(view.session.name) +
  '</span><h1>GRUPP ' + esc(view.g) + '</h1><h2>' + state + '</h2></div>' +
  '<table class="queueTable"><colgroup><col style="width:25%"><col style="width:44%">' +
  '<col style="width:20%"><col style="width:11%"></colgroup><thead><tr>' +
  ['JÄRJEKORD','NIMI','RASKUS','LOT'].map(x => '<th>' + x + '</th>').join('') +
  '</tr></thead><tbody>' + rows + '</tbody></table><div class="queueFoot">' +
  (missing ? 'JÄRJEKORD TÄPSUSTUB KATSERASKUSTE SAABUMISEL' : '') + pageLabel(page.index, page.count) + '</div></section>';
}

function groupDivisions(view) {
 const keys = new Map();
 for (const p of s.people) {
  if (p.session !== view.session.name || p.group !== view.g || !p.bw || p.gst) continue;
  for (const age of p.ages) {
   const v = {age, sex:p.sex, cat:p.cat};
   keys.set(JSON.stringify([age,p.sex,p.cat]), v);
  }
 }
 return [...keys.values()].sort((a,b) => s.ages.indexOf(a.age) - s.ages.indexOf(b.age) ||
  a.sex.localeCompare(b.sex) || sortCat(a.cat,b.cat));
}

function liveScores(p){
 const actual=L.map((_,l)=>best(p,l));
 const failed=p.out||p.tries.some(row=>row.every(isDone)&&!row.some(good));
 const projected=L.map((_,l)=>actual[l]||(!p.out&&!p.tries[l].every(isDone)?p.tries[l][0].w||0:0));
 return {actual,projected,failed,subtotal:actual.reduce((a,b)=>a+b,0),forecast:!failed&&projected.every(Boolean)?projected.reduce((a,b)=>a+b,0):0,complete:actual.every(Boolean)};
}
function liveGL(p){const v=liveScores(p);if(!v.subtotal||v.failed)return 0;const coeff=s.mode==='Classic'?(p.sex==='N'?[610.32796,1045.59282,.03048]:[1199.72839,1025.18162,.00921]):(p.sex==='N'?[758.63878,949.31382,.02435]:[1236.25115,1449.21864,.01644]);return v.subtotal*100/(coeff[0]-coeff[1]*Math.exp(-coeff[2]*p.bw));}
function standingRows(v,absolute=false){return inDivision(v.age,()=>{
 const cohort=division(v,absolute),ranked=cohort.filter(p=>!liveScores(p).failed&&liveScores(p).subtotal).sort((a,b)=>(absolute?liveGL(b)-liveGL(a):liveScores(b).forecast-liveScores(a).forecast)||a.bw-b.bw||(liveScores(a).complete&&liveScores(b).complete?achieved(a)-achieved(b):a.lot-b.lot));
 const rest=cohort.filter(p=>!ranked.includes(p)).sort((a,b)=>a.lot-b.lot);
 const forecast=n=>'<span class="forecastValue">'+fmt(n||null)+'</span>';
 return [...ranked,...rest].map(p=>{const x=liveScores(p),place=ranked.includes(p)?String(ranked.indexOf(p)+1):'–',name=esc(p.last)+(p.out?' · LOOBUS':'');
  return absolute?[place,name,liveGL(p)?fmt(liveGL(p)):'–',String(p.lot),fmt(p.bw)]:[place,name,...x.actual.map((n,l)=>n?fmt(n):forecast(x.projected[l])),x.complete?fmt(x.subtotal):forecast(x.forecast),String(p.lot),fmt(p.bw)];
 });
});}

function standingChunks(divisions, absolute, size) {
 const chunks = [];
 for (const v of divisions) {
  const rows = standingRows(v, absolute);
  const count = Math.max(1, Math.ceil(rows.length / size));
  for (let i = 0; i < count; i++) chunks.push({v, rows:rows.slice(i*size, (i+1)*size), index:i, count});
 }
 return chunks;
}

function divisionTitle(v, absolute) {
 return esc(v.age) + ' · ' + (v.sex === 'N' ? 'NAISED' : 'MEHED') + (absolute ? '' : ' ' + esc(v.cat));
}

function standingHead(absolute=false){
 const heads=absolute?['KOHT','NIMI','LOT','KAAL','PUNKTID']:['KOHT','NIMI','LOT','KAAL','KÜKK','SURUMINE','TÕMME','KOGUSUMMA'];
 const widths=absolute?[8,42,10,18,22]:[6,22,6,10,12,14,12,18];
 return {heads,widths,cols:'<colgroup>'+widths.map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup>'};
}
function standingsHeader(absolute=false){const {heads,cols}=standingHead(absolute);return '<table class="sharedStandingsHeader">'+cols+'<thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead></table>';}
function standingCard(chunk,absolute=false){
 const {v,rows,index,count}=chunk,{cols}=standingHead(absolute),order=absolute?[0,1,3,4,2]:[0,1,6,7,2,3,4,5];
 return '<section class="standingCard"><div class="divisionTitle">'+divisionTitle(v,absolute)+pageLabel(index,count)+'</div><table>'+cols+'<tbody>'+rows.map(row=>'<tr>'+order.map(i=>'<td'+(i===1?' title="'+row[i]+'"':'')+'>'+row[i]+'</td>').join('')+'</tr>').join('')+'</tbody></table></section>';
}

function categoryPages(chunks,budget=17) {
 // Title + column headings consume two rows. Keep readable, fixed-size text.
 const pages = []; let current = []; let used = 0;
 for (const chunk of chunks) {
  const cost = chunk.rows.length + 1;
  if (used + cost > budget && current.length) { pages.push(current); current = []; used = 0; }
  current.push(chunk); used += cost;
 }
 if (current.length) pages.push(current);
 return pages;
}

function warmupView() {
 if(s.pause>time())return warmupBreak();
 const view = currentGroup();
 if (!view) return '<div class="screenWaiting">OOTAB SESSIOONI ALGUST</div>';
 const divisions = groupDivisions(view);
 const pages = categoryPages(standingChunks(divisions, false, 6));
 const pageIndex = pages.length ? Math.floor(time() / 10) % pages.length : 0;
 const absoluteKeys = new Map();
 for (const v of divisions) if (s.absolute.includes(v.age)) absoluteKeys.set(JSON.stringify([v.age,v.sex]), v);
 const absPages=categoryPages(standingChunks([...absoluteKeys.values()],true,5),7);
 const absIndex=absPages.length?Math.floor(time()/10)%absPages.length:0;
 const absPage={items:absPages[absIndex]||[],index:absIndex,count:absPages.length};
 const categoryCards = (pages[pageIndex] || []).map(chunk => standingCard(chunk)).join('');
 const absCards = absPage.items.map(chunk => standingCard(chunk, true)).join('');
 return '<div class="warmup"><div class="warmupHeader"><img src="/assets/logo.png" alt="EJTL">' +
  '<span>' + esc(s.title) + '</span></div><div class="warmupBody">' + groupQueue(view) +
  '<div class="standingsPanel"><section class="categoriesPanel"><h2>KAALUKATEGOORIATE VÕISTLUSSEIS' +
  pageLabel(pageIndex, pages.length) + '</h2>'+standingsHeader()+'<div class="categoryCards">' +
  (categoryCards || '<p class="emptyStandings">GRUPIS ON VÕISTLUSVÄLISED OSALEJAD</p>') +
  '</div></section><section class="absolutePanel"><h2>JOOKSEV ABSOLUUTARVESTUS · IPF GL' + pageLabel(absPage.index,absPage.count) +
  '</h2>'+standingsHeader(true)+'<div class="absoluteCards">' + (absCards || '<p class="emptyStandings">ABSOLUUTARVESTUST POLE VALITUD</p>') +
  '</div></section><div class="standingsNote">HALL: ALGRASKUS / PROGNOOS · GL: SOORITATUD TÕSTETE PÕHJAL</div></div></div></div>';
}

function warmupBreak(){
 const divisions=new Map(),absolutes=new Map();
 for(const p of s.people){
  if(!p.bw||p.gst)continue;
  for(const age of p.ages){const v={age,sex:p.sex,cat:p.cat};divisions.set(JSON.stringify([age,p.sex,p.cat]),v);if(s.absolute.includes(age))absolutes.set(JSON.stringify([age,p.sex]),v);}
 }
 const order=(a,b)=>s.ages.indexOf(a.age)-s.ages.indexOf(b.age)||(a.sex==='N'?0:1)-(b.sex==='N'?0:1)||sortCat(a.cat,b.cat);
 const pages=[...categoryPages(standingChunks([...divisions.values()].sort(order),false,11),14).map(chunks=>({chunks,absolute:false})),...categoryPages(standingChunks([...absolutes.values()].sort(order),true,11),14).map(chunks=>({chunks,absolute:true}))];
 const index=Math.max(0,Math.floor((time()-(s.pause_started||0))/15))%Math.max(1,pages.length),current=pages[index];
 return '<div class="warmup warmupBreak"><div class="warmupHeader"><img src="/assets/logo.png" alt="EJTL"><span>'+esc(s.title)+'</span><strong>PAUS '+pauseTime(s.pause)+'</strong></div><div class="breakStandings"><h1>'+(current?.absolute?'JOOKSEV ABSOLUUTARVESTUS · IPF GL':'KAALUKATEGOORIATE VÕISTLUSSEIS')+pageLabel(index,pages.length)+'</h1>'+(current?standingsHeader(current.absolute)+current.chunks.map(c=>standingCard(c,current.absolute)).join(''):'<p>OOTAB KAALUMISANDMEID</p>')+'</div><div class="breakFoot"><span>HALL: ALGRASKUS / PROGNOOS · GL: SOORITATUD TÕSTETE PÕHJAL</span><span>TABEL VAHETUB IGA 15 SEKUNDI JÄREL</span></div></div>';
}

function recordBadge(t){
 if(!t||isDone(t.a))return '';
 const done=isDone(t.a),items=done?(s.record_view?.achievements?.[t.key]||[]):(s.record_view?.hits?.[t.key]||[]);
 if(!items.length)return '';
 const names={'Sub-Junior':'NOORTE','Junior':'JUUNIORIDE','Open':'AVATUD KLASSI','M1':'M1','M2':'M2','M3':'M3','M4':'M4'};
 const groups=new Map();
 for(const x of items){const k=x.series+'|'+x.lift;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x);}
 const lines=[];
 for(const [key,list] of groups){const series=list[0].series,ages=[...new Set(list.map(x=>x.age))].sort((a,b)=>['Sub-Junior','Junior','M4','M3','M2','M1','Open'].indexOf(a)-['Sub-Junior','Junior','M4','M3','M2','M1','Open'].indexOf(b)).map(a=>names[a]||a.toUpperCase()),lift=list[0].lift;
  if(done&&series!=='Eesti'&&!list.every(x=>x.final))continue;
  const ageText=ages.length>1?ages.slice(0,-1).join(', ')+' JA '+ages.at(-1):ages[0];
  const title=series==='Eesti'?ageText+' EESTI REKORD':'VÕISTLUSREKORD';
  const liftText=['KÜKIS','SURUMISES','JÕUTÕMBES','KOGUSUMMAS'][lift];
  lines.push((done?(list.every(x=>x.final)?'UUS ':'ESIALGNE '):'')+title+(series==='Eesti'?' '+liftText:''));
 }
 if(!lines.length)return '';
 return '<div class="recordBadge '+(done?'':'recordBlink')+'" style="animation-delay:-'+(time()%1.4).toFixed(3)+'s">'+[...new Set(lines)].map(x=>'<div>'+esc(x)+'</div>').join('')+'</div>';
}
