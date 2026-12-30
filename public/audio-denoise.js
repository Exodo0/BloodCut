export const validNoiseReduction=n=>Number.isInteger(n)&&n>=0&&n<=100;
export function noiseReductionFilters(n) {
  if(!validNoiseReduction(n))throw Error('Reducción de ruido inválida');
  if(!n)return '';
  return ',afftdn=nr='+Number((n*0.24).toFixed(2))+':nf=-45:tn=0';
}
