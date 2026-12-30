// Pitch is expressed in equal-tempered semitones at a fixed sample rate.
export const validPitch = n => Number.isInteger(n)&&n>=-12&&n<=12;
export const pitchRate = n => Math.round(48000*Math.pow(2,n/12));
export function pitchFilters(n) {
  if(!validPitch(n))throw Error('Tono inválido');
  if(!n)return '';
  const rate=pitchRate(n);
  return ',asetrate='+rate+',aresample=48000,atempo='+(48000/rate);
}
