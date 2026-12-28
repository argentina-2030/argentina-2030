import test from 'node:test';import assert from 'node:assert/strict';
import '../public/copa-2028.js';
import {rivalRoster} from '../src/lib/club-current.mjs';
const A=globalThis.ARG_COPA;
test('priority rivals are planning priorities, without changing six qualifying slots',()=>{
 assert.deepEqual(A.priorityRivals,['USA','CAN','MEX']);const s=A.init(11);assert.deepEqual(s.gold.qualified,[]);A.goldTo(s,'2027-07-11');assert.equal(s.gold.qualified.length,6);
});
test('all confirmed CT rivals have documented call-ups; each starting lineup uses unique registered players',()=>{
 for(const op of [...A.south.filter(x=>x!=='ARG'),...A.priorityRivals]){const r=A.scout[op];assert(r.roster.length>=20,op);assert.equal(new Set(r.roster.map(x=>x.id)).size,r.roster.length,op);for(const m of r.matches){assert.equal(new Set(m.lineup).size,11,op);assert(m.lineup.every(id=>r.roster.some(p=>p.id===id)),op);}}
 for(const op of A.priorityRivals){assert(A.scout[op].matches.length>=2);assert(A.scout[op].study.setpiece.plays.length);assert(rivalRoster({matches:{}},Date.parse('2026-12-28')).some(x=>x.op===op))}
});
