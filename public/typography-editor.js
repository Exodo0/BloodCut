import {defaultTypography,typographyCss,titleCssColor} from './typography.js';
export function setupTypographyFields(prefix) {
  const root=document.getElementById(prefix+'-typography');
  const fields=[
    ['font','Fuente','select',[['sans','Plex Sans'],['serif','Plex Serif'],['mono','Plex Mono']]],
    ['weight','Peso','select',[['regular','Normal'],['bold','Negrita']]],
    ['align','Alineación','select',[['left','Izquierda'],['center','Centro'],['right','Derecha']]],
    ['outline','Contorno (px)','range',0,12],['outlineColor','Color del contorno','color'],
    ['shadow','Sombra (px)','range',0,20],['shadowColor','Color de la sombra','color'],
    ['boxOpacity','Opacidad del fondo (%)','range',0,100],['spacing','Espacio entre líneas (px)','range',0,24]
  ];
  const inputs={};
  const sample=document.createElement('div');sample.className='type-sample';sample.textContent='Vista previa';
  const text=document.createElement('span');text.textContent='Vista previa';sample.replaceChildren(text);
  for(const [key,label,kind,a,b] of fields) {
    const row=document.createElement('label'),input=document.createElement(kind==='select'?'select':'input'),output=document.createElement('output');
    row.textContent=label;input.id=prefix+'-type-'+key;
    if(kind==='select')for(const [value,name] of a){const option=document.createElement('option');option.value=value;option.textContent=name;input.append(option);}
    else {input.type=kind;if(kind==='range'){input.min=a;input.max=b;input.step=1;row.append(output);}}
    inputs[key]={input,output,kind};row.append(input);root.append(row);
    input.oninput=()=>refresh();
  }
  root.append(sample);
  function read(){return Object.fromEntries(Object.entries(inputs).map(([key,{input,kind}])=>[key,kind==='range'?+input.value:input.value]));}
  function refresh(){const value=read();for(const [key,{output,kind}] of Object.entries(inputs))if(kind==='range')output.textContent=' '+value[key];
    typographyCss(text,value);text.textContent=document.getElementById(prefix+'-text').value||'Vista previa';
    const title=prefix==='title',color=document.getElementById(title?'title-color':'caption-style').value;
    text.style.color=title?titleCssColor(color==='custom'?document.getElementById('title-custom-color').value:color):(color==='highlight'?'yellow':'white');
    sample.style.background=!title||document.getElementById('title-box').checked?'rgba(0,0,0,'+(value.boxOpacity/100)+')':'transparent';}
  function set(value){const v=value||defaultTypography();for(const [key,{input}] of Object.entries(inputs))input.value=v[key];refresh();}
  for(const id of [prefix+'-text',...(prefix==='title'?['title-color','title-custom-color','title-box']:['caption-style'])]){
    const node=document.getElementById(id);node.addEventListener('input',refresh);node.addEventListener('change',refresh);
  }
  set();return {read,set};
}
