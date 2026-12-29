export const fontFamilies={sans:'Plex Sans',serif:'Plex Serif',mono:'Plex Mono'};
export const fontNames={sans:'IBMPlexSans',serif:'IBMPlexSerif',mono:'IBMPlexMono'};
export const titlePalette={white:'#ffffff',yellow:'#ffff00',coral:'#ff806e',black:'#000000'};
export const validTitleColor=c=>Object.hasOwn(titlePalette,c)||(typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c));
export const titleCssColor=c=>titlePalette[c]||c;
export const titleFfmpegColor=c=>'0x'+titleCssColor(c).slice(1);
export const defaultTypography=()=>({font:'sans',weight:'regular',align:'center',outline:0,outlineColor:'#000000',
  shadow:0,shadowColor:'#000000',boxOpacity:65,spacing:0});
export function validTypography(t) {
  if(t==null)return true;
  const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b,hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
  return typeof t==='object'&&Object.keys(t).every(k=>Object.hasOwn(defaultTypography(),k))&&
    Object.hasOwn(fontFamilies,t.font)&&['regular','bold'].includes(t.weight)&&['left','center','right'].includes(t.align)&&
    int(t.outline,0,12)&&hex(t.outlineColor)&&int(t.shadow,0,20)&&hex(t.shadowColor)&&int(t.boxOpacity,0,100)&&int(t.spacing,0,24);
}
export const typographyFontFile=t=>fontNames[t.font]+'-'+(t.weight==='bold'?'Bold':'Regular')+'.ttf';
export function typographyCss(node,t) {
  const v=t||defaultTypography();
  node.style.fontFamily='"'+fontFamilies[v.font]+'"';node.style.fontWeight=v.weight==='bold'?'700':'400';
  node.style.textAlign=v.align;
  node.style.webkitTextStrokeWidth=(v.outline/10.8)+'cqw';node.style.webkitTextStrokeColor=v.outlineColor;
  node.style.paintOrder='stroke fill';
  node.style.textShadow=v.shadow?((v.shadow/10.8)+'cqw '+(v.shadow/10.8)+'cqw 0 '+v.shadowColor):'none';
  node.style.lineHeight='calc(1.2em + '+v.spacing/10.8+'cqw)';
  node.style.setProperty('--text-box-opacity',String(v.boxOpacity/100));
}
export function typographyFilters(t,scale) {
  const v=t||defaultTypography(),px=n=>Math.round(n*scale),color=s=>'0x'+s.slice(1);
  return ':text_align='+({left:'L',center:'C',right:'R'})[v.align]+
    ':borderw='+px(v.outline)+':bordercolor='+color(v.outlineColor)+
    ':shadowx='+px(v.shadow)+':shadowy='+px(v.shadow)+':shadowcolor='+color(v.shadowColor)+
    ':line_spacing='+px(v.spacing)+':boxcolor=black@'+v.boxOpacity/100+':boxborderw='+px(12);
}
