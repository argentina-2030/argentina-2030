import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
let serial=0;
const context=vm.createContext({clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),mapName:p=>p.name,drillId:()=>`t${++serial}`});
vm.runInContext(source.match(/^function roleScore\(.*$/m)[0]+'\n'+source.slice(source.indexOf('const drillPresetTypes='),source.indexOf('function drillMakeRecord(')),context);
const preset=(type,players,starters=[])=>JSON.parse(JSON.stringify(vm.runInContext('drillPresetTokens',context)(type,players,starters)));
const roles=['POR','LE','DFC','DFC','LD','MD','MD','EI','MP','ED','DC'];
const group=r=>r==='POR'?'GK':['LE','LD','DFC'].includes(r)?'DEF':['MD','MC','MP'].includes(r)?'MID':'ATT';
const roster=Array.from({length:2},(_,i)=>roles.map((r,j)=>({id:'p'+i+'_'+j,name:r+' '+i+' '+j,roles:[r],group:group(r)}))).flat();
const counts=(tokens,color)=>tokens.filter(t=>t.color===color).length;
const unique=tokens=>new Set(tokens.filter(t=>t.kind==='player').map(t=>t.player)).size;
test('9v9+4 creates 9 celeste, 9 red, 4 yellow, no repeat players',()=>{
 const t=preset('nineplus4',roster);
 assert.equal(t.length,22);assert.equal(counts(t,'celeste'),9);assert.equal(counts(t,'rojo'),9);assert.equal(counts(t,'amarillo'),4);assert.equal(unique(t),22);assert.equal(t.filter(p=>p.kind==='vacant').length,0);
});
test('Pressing against build-up uses two opposed, role-balanced 4-2-3-1 teams',()=>{
 const t=preset('presion',roster);
 assert.equal(unique(t),22);
 for(const color of ['celeste','rojo']) {const team=t.filter(t=>t.color===color);assert.equal(team.length,11);assert.deepEqual(team.map(t=>t.slotRole),roles);const keeper=team.find(t=>t.slotRole==='POR');assert.ok(color==='celeste'?keeper.x<15:keeper.x>85);assert.equal(roster.find(p=>p.id===keeper.player).group,'GK');}
});
test('11v0 includes 28 players, prioritizes the actual XI and both pairs attack to the right',()=>{
 const extras=roles.slice(0,6).map((r,i)=>({id:'extra'+i,name:'Extra '+i,roles:[r],group:group(r)}));
 const t=preset('doble',[...roster,...extras],roster.slice(0,11).map(p=>p.id));
 assert.equal(t.length,28);assert.equal(unique(t),28);assert.equal(counts(t,'celeste'),11);assert.equal(counts(t,'blanco'),17);
 assert.deepEqual(new Set(t.filter(p=>p.color==='celeste').map(t=>t.player)),new Set(roster.slice(0,11).map(p=>p.id)));
 for(const color of ['celeste','blanco']){const players=t.filter(p=>p.color===color);assert.ok(players.filter(t=>t.slotRole==='POR').every(t=>t.x<25));assert.ok(players.filter(t=>t.slotRole==='DC').every(t=>t.x>75));}
});
test('incomplete selections keep vacant roles instead of inventing players',()=>{
 const limited=roster.filter(p=>p.group!=='GK').slice(0,12);
 for(const type of ['nineplus4','presion','doble']){const t=preset(type,limited);assert.equal(t.length,22);assert.equal(unique(t),12);assert.equal(t.filter(t=>t.kind==='vacant').length,10);assert.ok(t.filter(t=>t.slotRole==='POR').every(t=>t.kind==='vacant'));}
});
test('empty selection provides 22 editable vacancies',()=>{
 for(const type of ['nineplus4','presion','doble']){const t=preset(type,[]);assert.equal(t.length,22);assert.ok(t.every(t=>t.kind==='vacant'));}
});
