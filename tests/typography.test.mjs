import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultTypography,validTypography,validTitleColor,typographyFontFile,typographyFilters} from '../public/typography.js';
test('Tipografía valida fuentes, colores y efectos de texto',()=>{
  const t=defaultTypography();assert.ok(validTypography(t));assert.ok(validTypography(null));
  const custom={...t,font:'serif',weight:'bold',align:'right',outline:4,outlineColor:'#00ff00',shadow:8};
  assert.ok(validTypography(custom));assert.equal(typographyFontFile(custom),'IBMPlexSerif-Bold.ttf');
  assert.match(typographyFilters(custom,1),/text_align=R:borderw=4/);
  for(const v of [{...t,font:'../font'},{...t,outline:13},{...t,shadowColor:'red;bad'},{...t,extra:true}])assert.equal(validTypography(v),false);
  assert.ok(validTitleColor('#12abef'));assert.ok(validTitleColor('white'));assert.equal(validTitleColor('black:bad'),false);
});
