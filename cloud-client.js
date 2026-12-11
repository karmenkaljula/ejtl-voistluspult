/* Loaded only by the authenticated internet server. Local mode uses fetch unchanged. */
'use strict';
const cloudParams=new URLSearchParams(location.hash.slice(1));
if(cloudParams.has('view'))sessionStorage.setItem('ejtl-view',cloudParams.get('view'));
// Keep the fragment: OBS reloads the full source URL. Fragments are not sent to servers.
window.cloudFetch=async function(url,options={}){
 const headers=new Headers(options.headers||{});
 headers.set('X-CSRF',window.EJTL_CLOUD.csrf);
 headers.set('X-View',sessionStorage.getItem('ejtl-view')||'');
 if(location.pathname==='/kohtunik')headers.set('X-Client','referee');
 if(url==='/action')headers.set('X-Request-ID',crypto.randomUUID());
 const tries=url==='/action'?2:1;
 for(let i=0;i<tries;i++){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
  try{
   const response=await fetch(url,{...options,headers,signal:controller.signal,cache:'no-store'});
   if(response.status===503&&i+1<tries)continue;
   return response;
  }catch(e){if(i+1===tries)throw Error('Ühendus katkes. Salvestamine ei ole kinnitatud; kontrolli värsket seisu enne uut sisestust.');}
  finally{clearTimeout(timer);}
 }
};

function cloudPanel(){
 return panel('Veebiversioon ja varukoopiad','<p>Interneti kaudu ühendatud seadmed kasutavad sama võistlust. Ekraanide lingid annavad ainult vaatamisõiguse.</p><div class="row"><a class="btn" href="/backup" download="voistlus.sqlite">Laadi varukoopia</a>'+button('Automaatsed varukoopiad','cloudBackups')+button('Impordi senine võistlus','cloudImport')+button('Logi välja','cloudLogout')+'</div>');
}
function cloudDialog(html){
 const d=document.createElement('dialog');d.className='cloudDialog';d.innerHTML=html+'<p class="note" role="alert" id="cloudError"></p><button id="cloudClose">Sulge</button>';
 document.body.append(d);d.showModal();d.querySelector('#cloudClose').onclick=()=>d.close();d.onclose=()=>d.remove();return d;
}
async function cloudAction(op){
 if(op==='cloudLogout'){
  const resp=await cloudFetch('/logout',{method:'POST'});if(!resp.ok)throw Error(await resp.json());location.href='/login';return;
 }
 if(op==='cloudBackups'){
  const resp=await cloudFetch('/cloud/backups');const rows=await resp.json();if(!resp.ok)throw Error(rows);
  cloudDialog('<h2>Automaatsed varukoopiad</h2><p>Salvestatakse andmete muutumisel kuni üks kord minutis. Alles jääb 120 viimast koopiat.</p><div class="backupList">'+rows.map(v=>'<p><a download="voistlus.sqlite" href="/cloud/backups/'+esc(v.name)+'">'+new Date(v.at*1000).toLocaleString('et-EE')+'</a></p>').join('')+(rows.length?'':'<p>Varukoopiad tekivad võistluse andmete muutmisel.</p>')+'</div>');return;
 }
 if(op==='cloudImport'){
  const d=cloudDialog('<h2>Impordi senine võistlus</h2><p>Laadi vanast programmist varukoopia ja vali see fail. Esmalt näed imporditava võistluse kokkuvõtet.</p><input id="cloudFile" type="file" accept=".sqlite"><div id="cloudPreview"></div><button id="cloudInspect">Vaata fail üle</button><button id="cloudCommit" hidden>Asenda võistlus valitud failiga</button>');
  const file=d.querySelector('#cloudFile'),preview=d.querySelector('#cloudPreview'),commit=d.querySelector('#cloudCommit'),inspect=d.querySelector('#cloudInspect');
  let selected=null;
  file.onchange=()=>{selected=null;commit.hidden=true;preview.textContent='';};
  async function send(confirm){
   const error=d.querySelector('#cloudError');error.textContent='';
   if(!file.files[0]){error.textContent='Vali voistlus.sqlite fail.';return;}
   if(confirm&&selected!==file.files[0])return;
   if(busy){error.textContent='Oota eelmise sisestuse salvestamist.';return;}
   busy=true;inspect.disabled=commit.disabled=true;
   try{
    const form=new FormData();form.append('file',file.files[0]);form.append('commit',confirm?'1':'0');
    const resp=await cloudFetch('/cloud/import',{method:'POST',body:form}),data=await resp.json();if(!resp.ok)throw Error(data);
    if(confirm){dirty.clear();s=undefined;lastRender='';d.close();statusMsg('Võistlus imporditud. Kohtunikud peavad uuesti liituma.');}
    else{selected=file.files[0];preview.innerHTML='<h3>'+esc(data.title)+'</h3><p>'+esc(data.date)+' · '+data.people+' sportlast · '+data.sessions+' sessiooni</p><p>Asendab veebis oleva võistluse „'+esc(data.current_title)+'” ('+data.current_people+' sportlast). Enne asendamist tehakse automaatne varukoopia. Kohtunike ühendused vabastatakse.</p>';commit.hidden=false;}
   }catch(e){error.textContent=e.message;}
   finally{busy=false;inspect.disabled=commit.disabled=false;await refresh(true);}
  }
  inspect.onclick=()=>send(false);commit.onclick=()=>send(true);
 }
}
