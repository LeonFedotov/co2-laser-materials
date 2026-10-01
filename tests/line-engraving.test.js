import test from 'node:test';
import assert from 'node:assert/strict';
import { materials } from '../laser-materials.js';
import { emptyWorkspace, initialProfile, testComplete, testRecipe, stockSignature, choicesFor, limitErrors, parseWorkspace } from '../src/domain.js';
import { exportRows, libraryXml, singleRecipeExport, testPattern, projectXml, profileStartingSettings } from '../src/exports.js';

test('acrylic scoring exports as a named surface Line preset, while raster stays Scan', () => {
  const p=initialProfile(),w=emptyWorkspace(),rows=exportRows(materials,p,w);
  const lines=rows.filter(r=>r.option.recipe.engravingMode==='line');
  assert.equal(lines.length,3);
  for(const row of lines) {
    assert.equal(row.reason,'');
    const r=row.option.recipe,xml=singleRecipeExport(row.material,'engraving',r.id,r.id,'',p,w).xml;
    assert.match(xml,/Thickness="-1.0000" NoThickTitle="Line engraving"/);
    assert.match(xml,/<CutSetting type="Cut">/);
    assert.doesNotMatch(xml,/<interval |<scanOpt |<overscan /);
    assert.match(xml,/app suggestions, not manufacturer-tested/);
    assert.doesNotMatch(xml,/TESTED \d/);
    const raster=rows.find(x=>x.material.id===row.material.id && x.process==='engraving' && x.option.recipe.engravingMode!=='line');
    assert.match(libraryXml([raster],new Set([raster.key]),p),/<CutSetting type="Scan">/);
    assert.match(libraryXml([row,raster],new Set([row.key,raster.key]),p),/NoThickTitle="Engraving"/);
  }
});

test('line grids use separate vector layers, no raster overscan, and both axis limits', () => {
  const p=initialProfile(),m=materials.find(m=>m.id==='cast-clear');
  const config={type:'line',thicknessMm:3,rows:3,cols:3,speedMin:100,speedMax:150,powerMin:15,powerMax:20,minMode:'same',passes:1,intervalMm:null,cellMm:10,gapMm:6,marginMm:5,scrapWidth:100,scrapHeight:100,overscanMm:10,airOn:true};
  const pattern=testPattern(config,p),xml=projectXml(pattern,config,p,m);
  assert.deepEqual(pattern.errors,[]);assert.equal(pattern.overscan,0);
  assert.equal(new Set(pattern.cells.map(c=>`${c.settings.speed}/${c.settings.maxPower}`)).size,9);
  assert.ok(pattern.cells.every(c=>c.process==='engraving' && c.settings.engravingMode==='line'));
  assert.equal((xml.match(/<CutSetting type="Cut">/g)||[]).length,10);
  assert.doesNotMatch(xml,/<CutSetting type="Scan">|<interval |<overscan /);
  assert.match(xml,/<index Value="29"\/><name Value="Labels — OUTPUT OFF"/);
  assert.ok(testPattern(config,{...p,yMaxSpeed:120}).errors.some(x=>x.includes('Y-axis')));
  assert.ok(testPattern(config,{...p,maxCutSpeed:120}).errors.some(x=>x.includes('limit')));
  const r=m.engraving.find(r=>r.engravingMode==='line');
  assert.equal(profileStartingSettings(r,{...p,yMaxSpeed:125},'engraving').speed,125);
});

test('saved scoring tests retain Line mode through backup, preferred recipe and export', () => {
  const p=initialProfile(),w=emptyWorkspace(),m=materials.find(m=>m.id==='cast-clear'),r=m.engraving.find(r=>r.engravingMode==='line');
  const t={id:'line-observation',materialId:m.id,process:'engraving',engravingMode:'line',methodId:r.id,method:r.method,date:'2026-10-01',profileId:p.id,profileSnapshot:p,thicknessMm:3,variant:'',stockSignature:stockSignature(m,3,''),speed:125,minPower:15,maxPower:15,passes:1,focusMm:0,lensInches:2,air:'Low air',intervalMm:null,outcome:'good'};
  assert.ok(testComplete(t));assert.ok(!testComplete({...t,engravingMode:'fill'}));
  assert.equal(testRecipe(t).engravingMode,'line');w.tests.push(t);
  const restored=parseWorkspace(JSON.stringify(w),materials);
  assert.equal(choicesFor(m,'engraving',r.id,p,restored)[0].recipe.engravingMode,'line');
  const xml=singleRecipeExport(m,'engraving',r.id,t.id,'',p,restored).xml;
  assert.match(xml,/<CutSetting type="Cut">/);assert.match(xml,/NoThickTitle="Line engraving"/);
  assert.deepEqual(limitErrors({...t,airOn:true},p,'engraving'),[]);
});
