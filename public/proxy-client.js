export function setupProxies({api,onChange,report}) {
  const $=id=>document.getElementById(id),modeSelect=$('proxy-mode'),profileSelect=$('proxy-profile');
  let mode='auto',profile=540,items=new Map(),requested=new Set(),signature='',busy=false,refreshing=false,timer=null;
  try {const p=JSON.parse(localStorage.getItem('bloodcut-proxy')||'{}');if(['auto','proxy','original'].includes(p.mode))mode=p.mode;if([540,720].includes(p.profile))profile=p.profile;}catch{}
  modeSelect.value=mode;profileSelect.value=String(profile);
  function persist(){try{localStorage.setItem('bloodcut-proxy',JSON.stringify({mode,profile}));}catch{}}
  function display() {
    const values=[...items.values()],ready=values.filter(i=>i.status==='ready'),pending=values.filter(i=>['queued','running'].includes(i.status));
    const failed=values.filter(i=>i.status==='failed').length,mb=ready.reduce((s,i)=>s+(i.bytes||0),0)/1048576;
    const progress=pending.find(i=>i.status==='running');
    $('proxy-status').textContent=ready.length+' listos · '+mb.toFixed(1)+' MB'+(pending.length?' · '+pending.length+' pendientes'+(progress?' · '+Math.round((progress.progress||0)*100)+'%':''):'')+(failed?' · '+failed+' fallidos':'');
    $('proxy-cancel').hidden=!pending.length;$('proxy-clear').disabled=!!pending.length||busy;$('proxy-generate').disabled=busy||!values.some(i=>i.eligible&&i.status!=='ready');
  }
  async function refresh() {
    if(refreshing)return;refreshing=true;const p=profile;
    try {
      const result=await api('/api/proxies?profile='+p);if(p!==profile)return;
      items=new Map(result.items.map(i=>[i.mediaId,i]));
      const next=JSON.stringify([mode,profile,result.items.map(i=>[i.mediaId,i.status])]);
      display();if(next!==signature){signature=next;onChange();}
    }catch(e){report(e.message);}finally{refreshing=false;}
  }
  async function enqueue(ids) {
    if(!ids.length)return;
    try {for(let i=0;i<ids.length;i+=200)await api('/api/proxies',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mediaIds:ids.slice(i,i+200),profile})});}
    catch(e){report(e.message);}finally{await refresh();}
  }
  function ensure(ids) {
    if(mode==='original')return;
    const wanted=[...new Set(ids)].filter(id=>{const i=items.get(id);return i?.status==='missing'&&i.eligible&&(mode==='proxy'||i.auto)&&!requested.has(id);});
    if(wanted.length){wanted.forEach(id=>requested.add(id));queueMicrotask(()=>void enqueue(wanted));}
  }
  function url(id) {return mode!=='original'&&items.get(id)?.status==='ready'?'/api/proxy-media/'+encodeURIComponent(id)+'?profile='+profile:'/api/media/'+encodeURIComponent(id);}
  modeSelect.onchange=()=>{mode=modeSelect.value;requested.clear();persist();signature='';display();onChange();void refresh();};
  profileSelect.onchange=()=>{profile=+profileSelect.value;items=new Map();requested.clear();signature='';persist();onChange();void refresh();};
  $('proxy-generate').onclick=async()=>{busy=true;display();try{await enqueue([...items.values()].filter(i=>i.eligible&&!['ready','queued','running'].includes(i.status)).map(i=>i.mediaId));}finally{busy=false;display();}};
  $('proxy-cancel').onclick=async()=>{try{await api('/api/proxies/cancel',{method:'POST'});requested.clear();await refresh();}catch(e){report(e.message);}};
  $('proxy-clear').onclick=async()=>{
    if(!confirm('¿Vaciar las copias de proxy? Los medios originales se conservarán.'))return;
    try {await api('/api/proxies/clear',{method:'POST'});mode='original';modeSelect.value=mode;requested.clear();persist();signature='';await refresh();onChange();}
    catch(e){report(e.message);}
  };
  return {url,ensure,refresh,status:id=>items.get(id),start(){void refresh();timer=setInterval(()=>void refresh(),2000);},stop(){clearInterval(timer);}};
}
