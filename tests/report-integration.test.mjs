import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const read=f=>fs.readFileSync(new URL('../public/'+f,import.meta.url),'utf8');
function context(){const c=vm.createContext({window:{},escape:s=>String(s),block:(title,body)=>title+body,fieldLines:()=>'',sourceLink:(url,l)=>l,render:()=>{},document:{addEventListener(){}}});
 for(const f of ['reality.js','rival-scout.js','position-data.js','argentina-reports.js'])vm.runInContext(read(f),c);
 vm.runInContext('const positionData=window.ARG_POSITION_DATA;',c);
 return c}
test('Japan report has 5 verified maps, separate Oiwa dossier and no invented Paraguay average',()=>{const c=context(),d=c.window.ARG_POSITION_DATA,j=c.window.ARG_REALITY.opponents.JPN;assert.equal(Object.keys(d.rival.JPN).length,5);assert.equal(j.matches.length,6);assert(!d.rival.JPN['2026-11-17']);for(const m of Object.values(d.rival.JPN)){assert.equal(m.points.length,11);assert.equal(m.points.filter(p=>p.keeper).length,1)}assert.match(d.dossiers.JPN.coach.scope,/Sub-23/);assert.match(d.samples.JPN.scope,/Moriyasu/);assert.equal(d.dossiers.JPN.abp.corners.reduce((a,r)=>a+r[2]+r[3],0),13);assert.equal(d.dossiers.JPN.abp.freekicks.reduce((a,r)=>a+r[2]+r[3],0),9)});
test('Argentina reports retain all page text; direct passing relationships use the exact matrix and missing rows remain null',()=>{const c=context(),d=c.window.ARG_POSITION_DATA;
const game=read('game.js'),section=game.slice(game.indexOf('function argentinaReports()'),game.indexOf('function historyView()'));vm.runInContext(section,c);
const expected={'2026-10-04':[11,13,27,22],'2026-11-14':[9,13,26,15],'2026-11-18':[8,7,25,19]};
for(const m of d.argentinaReports){const [a,b,pages,points]=expected[m.date];assert.deepEqual(Array.from(c.reportPair(m,8,20)),[a,b]);assert.equal(d.argentinaReportPages[m.date].length,pages);assert.equal(m.points.length,points);assert(m.points.every(p=>p.x>=0&&p.x<=100&&p.y>=0&&p.y<=100));assert.match(c.argentinaReportBody(m,'8'),/Enzo → Alexis/);assert.match(c.argentinaNetwork(m,'8'),/arg-network-lines/)}
assert.equal(d.argentinaReports.find(m=>m.op==='Burkina Faso').matrix.filter(x=>x==null).length,4);assert.equal(d.argentinaReports.find(m=>m.op==='Costa Rica').matrix.filter(x=>x==null).length,1);assert.match(c.argentinaOverview(),/24 pases entre ambos/);
});
