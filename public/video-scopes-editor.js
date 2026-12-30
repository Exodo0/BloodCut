import {scopeWidth as W,scopeHeight as H} from './video-scopes.js';
const colors={r:'#ff7067',g:'#65db91',b:'#72a9ff',luma:'#eee3d3'};
export function setupVideoScopes({analyze,getPosition,getDuration,getRevision}) {
  const $=id=>document.getElementById('scope-'+id),canvas=$('canvas'),ctx=canvas.getContext('2d');
  let result=null,busy=false;
  function paint() {
    const kind=$('kind').value,b=result?.bins?.[kind],w=canvas.width,h=canvas.height;
    ctx.fillStyle='#171a21';ctx.fillRect(0,0,w,h);ctx.font='11px sans-serif';ctx.textBaseline='middle';
    if(!b)return;
    const x=34,y=12,pw=w-x-12,ph=h-y-25;
    const grid=(left,top,width,height)=>{
      ctx.strokeStyle='#343943';ctx.lineWidth=1;ctx.beginPath();
      for(let i=0;i<=4;i++){const yy=top+height*i/4;ctx.moveTo(left,yy);ctx.lineTo(left+width,yy);}
      for(let i=0;i<=4;i++){const xx=left+width*i/4;ctx.moveTo(xx,top);ctx.lineTo(xx,top+height);}ctx.stroke();
    };
    const map=(bins,left,top,width,height,color)=>{
      const peak=Math.max(1,...bins),rgb=color;
      for(let i=0;i<bins.length;i++)if(bins[i]){
        const alpha=Math.log1p(bins[i])/Math.log1p(peak);
        ctx.fillStyle='rgba('+rgb.join(',')+','+alpha+')';
        const col=i%W,row=Math.floor(i/W);
        ctx.fillRect(left+col*width/W,top+row*height/H,Math.ceil(width/W),Math.ceil(height/H));
      }
    };
    ctx.fillStyle='#aeb4c0';
    if(kind==='histogram') {
      grid(x,y,pw,ph);const peak=Math.max(1,...Object.values(b).flat());
      for(const channel of ['luma','r','g','b']){
        ctx.strokeStyle=colors[channel];ctx.beginPath();b[channel].forEach((v,i)=>{
          const xx=x+i*pw/(W-1),yy=y+ph-v/peak*ph;i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);
        });ctx.stroke();
      }
    } else if(kind==='vectorscope') {
      const side=Math.min(pw,ph),left=x+(pw-side)/2,top=y+(ph-side)/2;
      grid(left,top,side,side);map(b,left,top,side,side,[108,226,190]);
      ctx.strokeStyle='#6c7783';ctx.beginPath();ctx.arc(left+side/2,top+side/2,side/2,0,Math.PI*2);ctx.stroke();
      for(const [name,r,g,b] of [['R',1,0,0],['Y',1,1,0],['G',0,1,0],['C',0,1,1],['B',0,0,1],['M',1,0,1]]) {
        const l=.2126*r+.7152*g+.0722*b,px=left+side*(.5+(b-l)/1.8556),py=top+side*(.5-(r-l)/1.5748);
        ctx.strokeStyle='#aeb4c0';ctx.strokeRect(px-3,py-3,6,6);ctx.fillStyle='#d6dbe3';ctx.fillText(name,px+5,py);
      }
      ctx.fillStyle='#aeb4c0';ctx.fillText('Cb / Cr',x,h-9);return;
    } else if(kind==='parade') {
      const channels=['r','g','b'],part=pw/3,rgbs=[[255,90,82],[75,218,125],[85,150,255]];
      channels.forEach((c,i)=>{grid(x+i*part,y,part-2,ph);map(b[c],x+i*part,y,part-2,ph,rgbs[i]);
        ctx.fillStyle=colors[c];ctx.fillText(c.toUpperCase(),x+i*part+part/2,h-9);});
    } else {grid(x,y,pw,ph);map(b,x,y,pw,ph,[116,229,191]);}
    if(kind!=='histogram'){
      ctx.fillStyle='#aeb4c0';for(const [v,yy] of [['100',y],['50',y+ph/2],['0',y+ph]])ctx.fillText(v,2,yy);
    }
  }
  function update() {
    $('sample').disabled=busy||!getDuration();
    if(result&&!busy)$('status').textContent='Fotograma '+(result.frameMs/1000).toFixed(3)+' s · '+
      (result.revision!==getRevision()?'Proyecto modificado. Actualiza la muestra.':'Luma media '+(result.levels.mean*100).toFixed(1)+' %');
  }
  $('kind').onchange=()=>{paint();$('legend').textContent={histogram:'Rojo · verde · azul · luma',waveform:'Luma BT.709 · posición horizontal y nivel (%)',parade:'Canales R, G y B · nivel (%)',vectorscope:'Croma BT.709 · referencias de colores saturados'}[$('kind').value];};
  $('sample').onclick=async()=>{
    if(busy||!getDuration())return;busy=true;update();$('status').textContent='Componiendo fotograma…';
    try {
      result=await analyze({frameMs:Math.max(0,Math.min(Math.round(getPosition()),getDuration()-1)),includeBins:true});paint();
    } catch(e){$('status').textContent=e.message;}
    finally {busy=false;$('sample').disabled=!getDuration();if(result&&$('status').textContent.startsWith('Componiendo'))update();}
  };
  update();paint();return {update};
}
