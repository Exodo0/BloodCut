import test from 'node:test';
import assert from 'node:assert/strict';
import {titleTemplates,resolveTitleTemplate,buildTitleTemplate,validTemplateSettings,validTitleTemplates} from '../public/title-templates.js';
import {titleMotion,validTitleMotion} from '../public/title-motion.js';
import {validTypography,validTitleColor} from '../public/typography.js';

test('Los diseños originales producen capas editables y animadas',()=>{
  assert.ok(titleTemplates.length>=6);
  for(const t of titleTemplates) {
    const resolved=resolveTitleTemplate(t.id),layers=buildTitleTemplate(t.id,[],resolved.settings,1234);
    assert.ok(layers.length>=2,t.id);
    for(const l of layers) {
      assert.ok(l.startMs>=1234&&l.endMs>l.startMs&&l.endMs<=1234+t.durationMs);
      assert.ok(validTitleMotion(l.motion)&&validTypography(l.typography)&&validTitleColor(l.color));
      assert.ok(titleMotion(l,Math.floor((l.startMs+l.endMs)/2)).opacity>0);
    }
  }
});
test('Los diseños personales conservan ajustes y rechazan entradas inválidas',()=>{
  const id='12345678-1234-1234-1234-123456789abc',base=resolveTitleTemplate('eclipse');
  const settings={...base.settings,headline:'Mi título',subtitle:'',accent:'#12abef',durationMs:2000};
  const custom=[{id,name:'Mi diseño',baseId:'eclipse',settings}];
  assert.ok(validTitleTemplates(custom));assert.ok(validTemplateSettings(settings));
  const layers=buildTitleTemplate(id,custom,settings,500);
  assert.equal(layers.length,1);assert.equal(layers[0].text,'Mi título');
  assert.equal(buildTitleTemplate(id,custom,{...settings,durationMs:-1},0),null);
  assert.equal(buildTitleTemplate('missing',custom,settings,0),null);
  assert.equal(validTitleTemplates([...custom,...custom]),false);
});
