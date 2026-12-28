import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const c=vm.createContext({window:{}});
for(const n of ['players','copa-2028','rival-abp'])vm.runInContext(fs.readFileSync(new URL('../public/'+n+'.js',import.meta.url),'utf8'),c);
const w=c.window,model=op=>w.ARG_RIVAL_ABP.get(op);
test('Korea separates public verified headers and public corner takers; no guessed side',()=>{
 const t=model('KOR').tabs;assert(t.corner.unknown.some(x=>x.name==='Son Heung-min'));assert(t.corner.targets.some(x=>x.name==='Kim Min-jae'&&x.kind==='head'&&x.n===2));assert(t.against.targets.some(x=>x.kind==='head'));assert.equal(t.corner.left.length,0);
});
test('Japan identifies corner and free kick players using independent federation match reports',()=>{
 const t=model('JPN').tabs;assert(t.corner.unknown.some(x=>x.name==='Junya Ito'));assert(t.corner.targets.some(x=>x.name==='Koki Ogawa'&&x.kind==='head'));assert(t.free.targets.some(x=>x.name==='Shio Fukuda'&&x.kind==='head'));assert(t.against.targets.some(x=>x.name==='Gustavo Gómez'&&x.kind==='head'));
});
test('All Copa rival dossiers have a graphic model and dated evidence; missing roles stay empty',()=>{
 for(const op of [...c.ARG_COPA.south.filter(x=>x!=='ARG'),...c.ARG_COPA.candidates]){const m=model(op);assert(m.hasEvidence,op);for(const t of Object.values(m.tabs))for(const e of t.cases)assert(e.url.startsWith('https://')&&/^20\d\d/.test(e.date))}
 assert(model('URU').tabs.free.targets.some(x=>x.name.includes('Araújo')&&x.kind==='head'));assert.equal(model('ARU').tabs.corner.targets.length,0);assert.equal(model('PAN').tabs.corner.targets[0].n,2);assert.equal(model('USA').tabs.free.targets[0].kind,'other');
});
test('Player corrections in canonical catalogue',()=>{
 const b=w.ARG_PLAYERS.find(x=>x[0]==='juvenil_brian_gutierrez'),v=w.ARG_PLAYERS.find(x=>x[0]==='valentin');assert.equal(b[2],2007);assert.equal(b[8],'Montevideo City Torque');assert.equal(w.ARG_YOUTH_CLUBS[b[0]],b[8]);assert.equal(v[3],'M');assert(v[4].startsWith('MC'));
});
