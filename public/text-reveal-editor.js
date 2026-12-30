export function setupTextRevealEditor(prefix) {
  const box=document.getElementById(prefix+'-reveal-fields');
  const select=(values)=>{const s=document.createElement('select');for(const [value,label] of values){const o=document.createElement('option');o.value=value;o.textContent=label;s.append(o);}return s;};
  const label=(name,input)=>{const l=document.createElement('label');l.append(name,input);box.append(l);return input;};
  const mode=label('Revelado de texto',select([['none','Sin revelado'],['character','Máquina de escribir'],['word','Palabra por palabra']]));
  function time(name,min){const i=document.createElement('input');i.type='number';i.min=min;i.max=10;i.step='.1';i.value=min?'1':'0';return label(name,i);}
  const enter=time('Entrada (s)',.1),exit=time('Salida inversa (s)',0);
  const ease=label('Interpolación del revelado',select([['linear','Lineal'],['easeIn','Acelerar'],['easeOut','Desacelerar'],['easeInOut','Suave']]));
  mode.id=prefix+'-reveal-mode';enter.id=prefix+'-reveal-enter';exit.id=prefix+'-reveal-exit';ease.id=prefix+'-reveal-ease';
  function update(){for(const i of [enter,exit,ease]){i.parentElement.hidden=mode.value==='none';i.disabled=mode.value==='none';}}
  mode.onchange=update;
  function set(t={}){const r=t.reveal;mode.value=r?.unit||'none';enter.value=(r?.enterMs??1000)/1000;exit.value=(r?.exitMs??0)/1000;ease.value=r?.easing||'linear';update();}
  function read(){return mode.value==='none'?null:{unit:mode.value,enterMs:Math.round(+enter.value*1000),exitMs:Math.round(+exit.value*1000),easing:ease.value};}
  set();return {set,read};
}
