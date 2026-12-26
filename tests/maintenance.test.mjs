import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import seed from '../src/seed/editorial.json' with {type:'json'};
import {dailyRoster,weeklyRoster} from '../src/lib/weekly.mjs';
import {getDaily} from '../src/lib/live.mjs';

test('daily and weekly roster follow new call-ups and reserve exclusions',()=>{
 const doc={...seed,latest:{...seed.latest,ids:['nuevo_2030',...seed.latest.ids.slice(1)]},candidates:[...seed.candidates,['nuevo_2030','Jugador Nuevo',2008,'M','MC',70,85,'jugador-nuevo','Club']],reserve:[...seed.reserve,'dibu']};
 const rows=dailyRoster(doc);
 assert.equal(rows.length,54);
 assert.equal(rows[0].id,'nuevo_2030');
 assert(!rows.some(p=>p.id==='dibu'));
 assert(weeklyRoster(doc).length<=60);
});
test('daily merge selects newest profile after a change of segment',async()=>{
 const tracked=dailyRoster(seed),id=tracked[0].id;
 const data={
  'core-a':{part:'core-a',attemptedAt:20,profiles:{[id]:{updated:20,status:'ok'}},checks:{[id]:{at:20,status:'ok'}}},
  'alternatives-b':{part:'alternatives-b',attemptedAt:10,profiles:{[id]:{updated:10,status:'ok'}},checks:{[id]:{at:10,status:'ok'}}}
 };
 const res=await getDaily({get:async k=>data[k]||null},tracked);
 assert.equal(res.profiles[id].updated,20);
 assert.equal(res.lastVerified,20);
});
test('Korea report loads without altering the official squad or changing other rivals',()=>{
 const context=vm.createContext({window:{}});
 vm.runInContext(fs.readFileSync(new URL('../public/reality.js',import.meta.url),'utf8'),context);
 const kor=context.window.ARG_REALITY.opponents.KOR,originalRoster=JSON.stringify(kor.roster),japan=JSON.stringify(context.window.ARG_REALITY.opponents.JPN);
 vm.runInContext(fs.readFileSync(new URL('../public/rival-scout.js',import.meta.url),'utf8'),context);
 assert.equal(JSON.stringify(kor.roster),originalRoster);
 assert.equal(JSON.stringify(context.window.ARG_REALITY.opponents.JPN),japan);
 assert.match(kor.context,/4-4-2/);
 assert.equal(kor.analysis.length,6);
 assert(kor.analysis.some(a=>a.title.includes('Lee Kang-in')));
 assert(kor.analysis.some(a=>a.evidence.includes('cinco defensores')));
 assert(!JSON.stringify(kor).includes('Wyscout'));
});

test('public average-position maps preserve the opponent roster and distinguish missing data',()=>{
 const context=vm.createContext({window:{}});
 vm.runInContext(fs.readFileSync(new URL('../public/reality.js',import.meta.url),'utf8'),context);
 const kor=context.window.ARG_REALITY.opponents.KOR,roster=JSON.stringify(kor.roster),japan=JSON.stringify(context.window.ARG_REALITY.opponents.JPN);
 vm.runInContext(fs.readFileSync(new URL('../public/position-data.js',import.meta.url),'utf8'),context);
 assert.equal(JSON.stringify(kor.roster),roster);
 assert.equal(JSON.stringify(context.window.ARG_REALITY.opponents.JPN),japan);
 const data=context.window.ARG_POSITION_DATA,points=data.rival.KOR['2026-11-17'].points;
 assert.equal(points.length,11);
 assert.equal(points.filter(p=>p.keeper).length,1);
 assert.equal(new Set(points.map(p=>p.id)).size,11);
 assert(points.every(p=>kor.roster.some(q=>q.id===p.id)&&p.x>=0&&p.x<=100&&p.y>=0&&p.y<=100));
 assert.equal(kor.matches.length,5);
 assert.equal(Object.keys(data.rival.KOR).length,1);
 assert.equal(Object.keys(data.club).length,0);
});
