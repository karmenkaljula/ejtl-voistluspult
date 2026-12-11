/* v1.8: derived live presentation; no separate copy of meet state. */
const pauseTime=end=>{const n=left(end);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
function pauseScreen(){return '<div class="pauseScreen"><span>PAUS</span><strong>'+pauseTime(s.pause)+'</strong></div>';}
function personalCorner(){const t=active();if(!t||t.r!==3||!t.a.clock_started||time()-t.a.clock_started>=6||!t.p.pb?.[t.l])return '';return '<aside class="personalCorner">'+esc(L[t.l])+'<br>VARASEM PARIM '+fmt(t.p.pb[t.l])+'</aside>';}
function correctionCorner(){const c=s.correction;if(!c||c.until<=time())return '';return '<aside class="correctionCorner">PARANDUS: KATSE LOEB<br>'+esc(L[c.lift])+' · '+esc(c.name)+' · '+fmt(c.weight)+' kg</aside>';}
function pauseAir(){
 const clock='<aside class="pauseCorner">PAUS '+pauseTime(s.pause)+'</aside>';
 if(s.screen.mode!=='pause_auto'){const pause=s.pause;s.pause=null;try{return air()+clock;}finally{s.pause=pause;}}
 const pages=[];
 for(const age of s.ages)for(const sex of ['N','M']){
  const previousAge=scoreAge;scoreAge=age;
  const people=s.people.filter(p=>p.bw&&!p.gst&&p.sex===sex&&p.ages.includes(age));
  for(const cat of [...new Set(people.map(p=>p.cat))].sort(sortCat)){
   const cohort=people.filter(p=>p.cat===cat);
   const complete=cohort.every(p=>p.out||p.tries.flat().every(isDone));
   let ll=-1;for(let l=0;l<3;l++)if(cohort.every(p=>p.out||p.tries[l].every(isDone)))ll=l;
   if(ll<0)continue;
   const rows=complete?boardRows({age,sex,cat}):cohort.slice().sort((a,b)=>best(b,ll)-best(a,ll)||a.bw-b.bw||a.lot-b.lot).map((p,i)=>[best(p,ll)?i+1:'–',esc(p.last),fmt(best(p,ll)||null)]);
   for(let i=0;i<rows.length;i+=8)pages.push({title:age+' / '+sex+' '+cat+' · '+(complete?'LÕPPTULEMUSED':L[ll]),heads:complete?['KOHT','NIMI','KLUBI','KÜKK','SURUMINE','TÕMME','KOGUSUMMA']:['KOHT','NIMI','TULEMUS'],rows:rows.slice(i,i+8)});
  }
  if(s.absolute.includes(age)){const ranked=rank(people,true);for(let i=0;i<ranked.length;i+=8)pages.push({title:age+' / '+sex+' · ABSOLUUTARVESTUS',heads:['KOHT','NIMI','KOGUSUMMA','GL'],rows:ranked.slice(i,i+8).map((p,j)=>[i+j+1,tag(p),fmt(total(p)),fmt(gl(p))])});}
  scoreAge=previousAge;
 }
 const p=pages[Math.floor((time()-(s.pause_started||time()))/10)%Math.max(1,pages.length)];
 return (p?'<section class="board"><div class="bluebar">'+esc(p.title)+'</div>'+broadcastTable(p.heads,p.rows)+'</section>':'')+clock;
}
const platePictures=[[25,450,15,65],[20,450,495,65],[15,400,1000,90],[10,325,1517,128],[5,228,78,761],[2.5,190,481,781],[1.25,160,880,795],[.5,134,1277,734],[.25,112,1672,745]];
function loadersView(){
 const data=s.loading,scale=Math.min(innerWidth/1920,innerHeight/1200);
 const cell=(i)=>{const [w,d,x,y]=platePictures[i],n=data?.counts[i]||0;return '<div class="plateCell">'+(n?'<div class="platePhoto" role="img" aria-label="'+w+' kg" style="width:'+d*.78+'px;height:'+d*.78+'px;background-position:'+(-x*.78)+'px '+(-y*.78)+'px"></div><div class="plateCount">'+n+'x</div>':'')+'</div>';};
 const kg=n=>Number(n).toString()+' kg',rack=data?.rack||[],l=data?.lift;
 const currentRack=l===0?esc(rack[0]||'–'):l===1?esc(rack[1]||'–')+' <small>/ turvatala '+esc(rack[2]||'–')+'</small>':'';
 const n=data?.next,nextRack=n?(n.lift===0?' ('+esc(n.rack[0]||'–')+')':n.lift===1?' ('+esc(n.rack[1]||'–')+'/'+esc(n.rack[2]||'–')+')':''):'';
 return '<div class="loaderViewport"><div class="loaderCanvas" style="transform:translate(-50%,-50%) scale('+scale+')"><div class="largePlates">'+[0,1,2,3].map(cell).join('')+'</div><div class="smallPlates">'+[4,5,6,7,8].map(cell).join('')+'</div><div class="loadInformation"><div class="currentLoad"><div><h2>KANGI RASKUS</h2><strong>'+(data&&!data.error?kg(data.weight):'–')+'</strong></div><div>'+(currentRack?'<h2>Puki kõrgus:</h2><strong>'+currentRack+'</strong>':'')+'</div></div><div class="nextLoadInfo"><h2>JÄRGMISE KATSE RASKUS</h2><div>'+(n?kg(n.weight)+'<small>'+nextRack+'</small>':'')+'</div></div></div>'+(data?.error?'<div class="loadError">'+esc(data.error)+'</div>':'')+'</div></div>';
}
function loadingControls(){return '';}
addEventListener('resize',()=>{if(typeof s!=='undefined'&&s&&page==='/laadijad')draw();});
