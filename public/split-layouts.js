export const splitLayouts={
  columns:{label:'Dos columnas',cells:[[0,0,50,100],[50,0,50,100]]},
  rows:{label:'Dos filas',cells:[[0,0,100,50],[0,50,100,50]]},
  three:{label:'Una arriba y dos abajo',cells:[[0,0,100,50],[0,50,50,50],[50,50,50,50]]},
  grid:{label:'Cuadrícula de cuatro',cells:[[0,0,50,50],[50,0,50,50],[0,50,50,50],[50,50,50,50]]}
};
export function layoutSettings(layout,index,gap=0) {
  const [left,top,width,height]=splitLayouts[layout].cells[index];
  return {fit:'cover',cropX:50,cropY:50,cropFrames:[],rotation:0,
    keyframes:[{timeMs:0,scale:1,x:(left+width/2-50)/100,y:(top+height/2-50)/100}],
    maskType:'rectangle',maskX:50,maskY:50,maskWidth:width-gap,maskHeight:height-gap,
    maskFeather:0,maskInverted:false,maskBoundsKeys:[],maskKeyframes:[],
    opacityPct:100,opacityKeyframes:[],blendMode:'normal',canvasBackground:{mode:'none',color:'#20242c',blur:60}};
}
