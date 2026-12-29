const cleanName=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=120&&!/[\\/\x00-\x1f]/.test(v);
export const validMediaTags=tags=>Array.isArray(tags)&&tags.length<=12&&tags.every(t=>cleanName(t)&&t.length<=32&&!t.includes(','))&&new Set(tags.map(t=>t.toLocaleLowerCase())).size===tags.length;
export function validMediaBins(bins) {
  if(!Array.isArray(bins)||bins.length>500||bins.some(b=>!b||typeof b.id!=='string'||!b.id||['all','root','__keep__'].includes(b.id)||!cleanName(b.name)||(b.parentId!=null&&typeof b.parentId!=='string')))return false;
  const map=new Map(bins.map(b=>[b.id,b]));if(map.size!==bins.length)return false;
  const names=new Set();
  for(const b of bins) {
    const key=JSON.stringify([b.parentId??null,b.name.toLocaleLowerCase()]);if(names.has(key))return false;names.add(key);
    const seen=new Set([b.id]);let parent=b.parentId;
    while(parent!=null){if(seen.has(parent)||!map.has(parent)||seen.size>=8)return false;seen.add(parent);parent=map.get(parent).parentId;}
  }
  return true;
}
export function validMediaLibrary(project) {
  const bins=project.mediaBins??[];if(!validMediaBins(bins))return false;
  const ids=new Set(bins.map(b=>b.id));
  return project.media.every(m=>(m.binId==null||ids.has(m.binId))&&(m.favorite==null||typeof m.favorite==='boolean')&&(m.tags==null||validMediaTags(m.tags)));
}
export function validMediaInfo(info,bins) {
  return !!info&&typeof info==='object'&&!Array.isArray(info)&&Object.keys(info).length>0&&Object.keys(info).every(k=>['name','binId','favorite','tags'].includes(k))&&
    (!Object.hasOwn(info,'name')||cleanName(info.name))&&(info.binId==null||bins.some(b=>b.id===info.binId))&&
    (!Object.hasOwn(info,'favorite')||typeof info.favorite==='boolean')&&(!Object.hasOwn(info,'tags')||validMediaTags(info.tags));
}
export function indexBins(bins) {
  const map=new Map(bins.map(b=>[b.id,b])),paths=new Map(),ancestors=new Map();
  for(const b of bins) {
    const names=[],ids=new Set();let current=b;
    while(current&&ids.size<8&&!ids.has(current.id)){ids.add(current.id);names.unshift(current.name);current=map.get(current.parentId);}
    paths.set(b.id,names.join(' / '));ancestors.set(b.id,ids);
  }
  return {path:id=>paths.get(id)||'',contains:(id,selected)=>selected==='all'||(selected==='root'?id==null:!!ancestors.get(id)?.has(selected))};
}
export const binPath=(bins,id)=>indexBins(bins).path(id);
export const inMediaBin=(bins,id,selected)=>indexBins(bins).contains(id,selected);
