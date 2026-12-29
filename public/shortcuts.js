export const shortcutActions=[
  ['play','Reproducir o pausar','Space'],['split','Dividir','KeyS'],['marker-add','Añadir marcador','KeyM'],
  ['delete','Eliminar selección','Delete'],['duplicate','Duplicar','Mod+KeyD'],['select-all','Seleccionar todo','Mod+KeyA'],
  ['clips-cut','Cortar clips','Mod+KeyX'],['clips-copy','Copiar clips','Mod+KeyC'],['clips-paste','Pegar clips','Mod+KeyV'],
  ['attributes-copy','Copiar atributos','Mod+Alt+KeyC'],['attributes-paste','Pegar atributos','Mod+Alt+KeyV'],
  ['range-mark-in','Marcar entrada del rango','KeyI'],['range-mark-out','Marcar salida del rango','KeyO'],
  ['link-clips','Vincular clips','Alt+KeyL'],['unlink-clips','Desvincular clips','Alt+Shift+KeyL'],
  ['undo','Deshacer','Mod+KeyZ'],['redo','Rehacer','Mod+Shift+KeyZ'],['redo-alt','Rehacer (alternativo)','Mod+KeyY'],
  ['deselect','Quitar selección','Escape'],['previous-frame','Fotograma anterior','ArrowLeft'],['next-frame','Fotograma siguiente','ArrowRight'],
  ['start','Ir al inicio','Home'],['end','Ir al final','End'],
  ['timeline-zoom-in','Acercar línea de tiempo','Equal'],['timeline-zoom-out','Alejar línea de tiempo','Minus'],
  ['timeline-fit','Ajustar línea de tiempo','Digit0'],
  ['save-project','Guardar proyecto','Mod+KeyS'],['open-project','Abrir proyecto','Mod+KeyO']
];
const special=new Set(['Space','Delete','Backspace','Escape','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown','Equal','Minus']);
const validCode=c=>special.has(c)||/^(Key[A-Z]|Digit[0-9]|F([1-9]|1[0-2]))$/.test(c);
export function shortcutFromEvent(e) {
  if(!validCode(e.code)||e.isComposing)return null;
  const parts=[];if(e.ctrlKey||e.metaKey)parts.push('Mod');if(e.altKey)parts.push('Alt');if(e.shiftKey)parts.push('Shift');
  return [...parts,e.code].join('+');
}
export function validShortcut(s) {
  if(typeof s!=='string')return false;
  const parts=s.split('+'),code=parts.pop();
  if(!validCode(code)||parts.some(p=>!['Mod','Alt','Shift'].includes(p)))return false;
  if(parts.join('+')!==['Mod','Alt','Shift'].filter(p=>parts.includes(p)).join('+'))return false;
  return !(['Alt+F4','Alt+ArrowLeft','Alt+ArrowRight','Alt+Home','Mod+KeyL','Mod+KeyT','Mod+KeyW','Mod+KeyN','Mod+KeyR',
    'Mod+Shift+KeyT','Mod+Shift+KeyI','Mod+Shift+KeyJ','Mod+Shift+KeyN','F1','F3','F5','F6','F7','F10','F11','F12'].includes(s));
}
export function shortcutLabel(s) {
  if(!s)return 'Sin asignar';
  const labels={Mod:'Ctrl',Shift:'Mayús',Space:'Espacio',Delete:'Supr',Backspace:'Retroceso',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Home:'Inicio',End:'Fin',PageUp:'Re Pág',PageDown:'Av Pág',Equal:'=',Minus:'−'};
  return s.split('+').map(p=>labels[p]||p.replace(/^(Key|Digit)/,'')).join(' + ');
}
export function loadShortcuts(raw) {
  const result=Object.fromEntries(shortcutActions.map(([id,,key])=>[id,key]));
  if(!raw||typeof raw!=='object')return result;
  for(const [id] of shortcutActions)if(Object.hasOwn(raw,id)&&(raw[id]===''||validShortcut(raw[id])))result[id]=raw[id];
  const used=new Set();for(const [id] of shortcutActions){const key=result[id];if(key&&used.has(key))result[id]='';else if(key)used.add(key);}
  return result;
}
export function setupShortcuts({run}) {
  const $=id=>document.getElementById(id),dialog=$('shortcuts-dialog'),list=$('shortcuts-list'),message=$('shortcuts-status');
  let bindings;try{bindings=loadShortcuts(JSON.parse(localStorage.getItem('bloodcut-shortcuts')||'null'));}catch{bindings=loadShortcuts(null);}
  let capturing=null;
  function save(){try{localStorage.setItem('bloodcut-shortcuts',JSON.stringify(bindings));}catch{}}
  function render() {
    list.replaceChildren();
    for(const [id,label] of shortcutActions) {
      const row=document.createElement('div'),name=document.createElement('span'),key=document.createElement('button'),clear=document.createElement('button');
      row.className='shortcut-row';name.textContent=label;key.type=clear.type='button';
      key.textContent=capturing===id?'Pulsa una tecla…':shortcutLabel(bindings[id]);
      key.onclick=()=>{capturing=id;message.textContent='Pulsa la combinación. Esc cancela.';render();};
      clear.textContent='Quitar';clear.disabled=!bindings[id];clear.onclick=()=>{bindings[id]='';capturing=null;save();message.textContent='Atajo eliminado.';render();};
      row.append(name,key,clear);list.append(row);
    }
  }
  $('shortcuts-open').onclick=()=>{capturing=null;message.textContent='';render();dialog.showModal();};
  $('shortcuts-close').onclick=()=>dialog.close();
  $('shortcuts-reset').onclick=()=>{bindings=loadShortcuts(null);capturing=null;save();message.textContent='Atajos predeterminados restaurados.';render();};
  dialog.addEventListener('close',()=>{capturing=null;});
  document.addEventListener('keydown',e=>{
    if(dialog.open){
      if(!capturing)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.code==='Escape'){capturing=null;message.textContent='Cambio cancelado.';render();return;}
      const key=shortcutFromEvent(e);
      if(!validShortcut(key)){message.textContent='Combinación no disponible.';return;}
      const conflict=shortcutActions.find(([id])=>id!==capturing&&bindings[id]===key);
      if(conflict){message.textContent='Ya está asignado a '+conflict[1]+'.';return;}
      bindings[capturing]=key;capturing=null;save();message.textContent='Atajo guardado.';render();return;
    }
    if(document.querySelector('dialog[open]')||e.repeat||e.target.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    if(e.code==='Space'&&e.target.closest?.('button'))return;
    const key=shortcutFromEvent(e),action=shortcutActions.find(([id])=>bindings[id]&&bindings[id]===key);
    if(action){e.preventDefault();run(action[0]);}
  },true);
}
