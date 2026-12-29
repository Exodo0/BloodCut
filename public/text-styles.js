import {defaultTypography,validTypography,validTitleColor} from './typography.js';
const type=patch=>({...defaultTypography(),...patch});
export const builtinTextStyles=[
  {id:'clean',name:'Limpio',kind:'both',typography:type({font:'sans',weight:'bold',outline:2}),captionStyle:'classic',color:'white',size:80,box:false},
  {id:'impact',name:'Impacto',kind:'both',typography:type({font:'sans',weight:'bold',outline:5,shadow:3}),captionStyle:'bold',color:'yellow',size:110,box:false},
  {id:'editorial',name:'Editorial',kind:'both',typography:type({font:'serif',weight:'regular',outline:1,spacing:4}),captionStyle:'classic',color:'coral',size:84,box:false},
  {id:'highlight',name:'Resaltado',kind:'both',typography:type({font:'mono',weight:'bold',boxOpacity:85}),captionStyle:'highlight',color:'white',size:76,box:true}
];
export function validTextStyles(styles) {
  return Array.isArray(styles)&&styles.length<=100&&new Set(styles.map(s=>s?.id)).size===styles.length&&styles.every(s=>
    s&&typeof s.id==='string'&&!!s.id&&!builtinTextStyles.some(b=>b.id===s.id)&&typeof s.name==='string'&&s.name.trim().length>0&&s.name.length<=80&&
    ['title','caption'].includes(s.kind)&&s.typography!=null&&validTypography(s.typography)&&
    (s.kind==='caption'?['classic','bold','highlight'].includes(s.captionStyle):validTitleColor(s.color)&&
      Number.isInteger(s.size)&&s.size>=24&&s.size<=160&&typeof s.box==='boolean'));
}
export function textStyleFromItem(kind,item) {
  const typography={...(item.typography||defaultTypography())};
  return kind==='caption'?{kind,typography,captionStyle:item.style||'classic'}:
    {kind,typography,color:item.color,size:item.size,box:!!item.box};
}
export function applyTextStyle(kind,item,style) {
  return kind==='caption'?{...item,typography:{...style.typography},style:style.captionStyle||'classic'}:
    {...item,typography:{...style.typography},color:style.color||'white',size:style.size||80,box:!!style.box};
}
