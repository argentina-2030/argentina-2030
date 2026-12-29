import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({window:{}});
for(const n of ['rival-abp','rival-abp-static'])vm.runInContext(fs.readFileSync(new URL('../public/'+n+'.js',import.meta.url),'utf8'),ctx);
const render=ctx.window.ARG_ABP_STATIC.render;
test('static role board shows both corners, free kick and documented headers without replay',()=>{
 const h=render('KOR');assert.match(h,/Córner izquierdo/);assert.match(h,/Córner derecho/);assert.match(h,/Tiros libres/);assert.match(h,/Son Heung-min/);assert.match(h,/Kim Min-jae/);assert.match(h,/2 cabezazos registrados/);assert.match(h,/Córners · lado no identificado/);assert.match(h,/Lee Kang-in · 19/);assert.match(h,/Lee Dong-gyeong · 14/);assert.match(h,/Son Heung-min · 7/);assert.match(h,/Patrones de córner · Corea del Sur/);assert.match(h,/defensa mixta/);assert.match(h,/Wyscout/);assert.match(h,/No hay base suficiente/);assert.doesNotMatch(h,/data-action|data-sp-control/);
 const j=render('JPN');assert.doesNotMatch(j,/Patrones de córner · Corea del Sur/);assert.match(j,/Junya Ito/);assert.match(j,/Koki Ogawa/);assert.match(j,/Shio Fukuda/);assert.match(j,/Takefusa Kubo/);
 const p=render('PAR');assert.match(p,/Diego Gómez/);assert.match(p,/Gustavo Gómez/);assert.match(p,/Otros rematadores/);
 assert.match(render('UNK'),/Todavía no hay acciones documentadas/);
});
