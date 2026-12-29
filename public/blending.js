export const blendModes={normal:'Normal',multiply:'Multiplicar',screen:'Trama',overlay:'Superponer',darken:'Oscurecer',lighten:'Aclarar',difference:'Diferencia'};
export function blendFilter(mode) {
  if(mode==='overlay')return "blend=all_expr='if(lte(A,127.5),2*A*B/255,255-2*(255-A)*(255-B)/255)'";
  if(['multiply','screen','darken','lighten','difference'].includes(mode))return 'blend=all_mode='+mode;
  return null;
}
