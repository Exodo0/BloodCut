// Masks use canvas coordinates before clip transforms.
export function maskStyle(s) {
  if(!s.maskType||s.maskType==='none')return {image:'none',composite:'add'};
  const x=(s.maskX??50),y=(s.maskY??50),rx=(s.maskWidth??80)/2,ry=(s.maskHeight??80)/2,f=(s.maskFeather??0)/100;
  if(s.maskType==='ellipse')return {
    image:'radial-gradient(ellipse '+rx+'% '+ry+'% at '+x+'% '+y+'%, black '+(1-f)*100+'%, transparent 100%)',
    composite:'add'
  };
  const axis=(direction,center,radius)=>'linear-gradient(to '+direction+', transparent '+(center-radius)+'%, black '+(center-radius+radius*f)+'%, black '+(center+radius-radius*f)+'%, transparent '+(center+radius)+'%)';
  return {image:axis('right',x,rx)+', '+axis('bottom',y,ry),composite:'intersect'};
}
export function maskFilter(s) {
  if(!s.maskType||s.maskType==='none')return '';
  const x=s.maskX/100,y=s.maskY/100,rx=s.maskWidth/200,ry=s.maskHeight/200,f=s.maskFeather/100;
  const dx='abs((X/W-'+x+')/'+rx+')',dy='abs((Y/H-'+y+')/'+ry+')';
  const edge=d=>f?'clip((1-('+d+'))/'+f+',0,1)':'lte('+d+',1)';
  const alpha=s.maskType==='ellipse'?edge('sqrt('+dx+'^2+'+dy+'^2)'):'('+edge(dx)+')*('+edge(dy)+')';
  return "geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='alpha(X,Y)*("+alpha+")'";
}
export function wipeFilter(s) {
  if(!s.fadeInMs||!['wipeLeft','wipeRight'].includes(s.transitionType))return '';
  const p='T/'+s.fadeInMs*0.001,coordinate=s.transitionType==='wipeLeft'?'X/W':'1-X/W';
  const alpha='clip(('+p+'-('+coordinate+'))*100,0,1)';
  return "geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='alpha(X,Y)*("+alpha+")'";
}
export function previewWipe(s,elapsed) {
  if(!s.fadeInMs||!['wipeLeft','wipeRight'].includes(s.transitionType))return null;
  const p=Math.max(0,Math.min(1,elapsed/s.fadeInMs))*101;
  return 'linear-gradient(to '+(s.transitionType==='wipeLeft'?'right':'left')+', black '+Math.max(0,p-1)+'%, transparent '+p+'%)';
}
