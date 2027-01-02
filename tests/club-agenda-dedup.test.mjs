import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('Club agenda merges manual and live fixtures, retaining the live ID and all distinct players',()=>{
 const s=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
 const date='2027-01-02',now=Date.parse(date+'T11:30:00-03:00');
 const fixture=(id,time,label,players,extra={})=>({id,date,time,label,players,teams:label.split(' vs. '),status:'scheduled',...extra});
 const manual=[
  fixture('manual1','10:00','Rayo Vallecano vs. Atlético de Madrid',['julian','giuliano','cuti','musso']),
  fixture('manual2','11:00','Fiorentina vs. Lazio',['mastan','pelle'])
 ];
 const feed=[
  fixture('live1','10:00','Rayo Vallecano de Madrid S. A. D. vs. Club Atlético de Madrid S.A.D.',['musso','giuliano','julian','JPN/a'],{providerMid:1}),
  fixture('live2','11:00','Associazione Calcio Fiorentina vs. Società Sportiva Lazio S.p.A.',['mastan','pelle'],{providerMid:2}),
  fixture('live3','11:00','Associazione Calcio Fiorentina U21 vs. Società Sportiva Lazio U21',['other'],{providerMid:3}),
  fixture('live4','10:00','Rayo Vallecano vs. Real Madrid',['other'],{providerMid:4})
 ];
 const ctx=vm.createContext({reality:{clubAgenda:manual},player:()=>null,now,feed});
 vm.runInContext(s.match(/const norm=s=>[^\n]+/)[0]+'\n'+s.slice(s.indexOf('function safeClubAgenda('),s.indexOf('function clubLiveScope()'))+'\n'+s.slice(s.indexOf('function liveSnapshot('),s.indexOf('function clubMatchState(')),ctx);
 vm.runInContext("clubLive={agenda:feed,matches:{live1:{updatedAt:now,status:'live',score:'1–2',players:[{id:'julian',state:'off'},{id:'JPN/a',op:'JPN',state:'playing'}]},live2:{updatedAt:now,status:'live',players:[{id:'pelle',state:'playing'}]}}}",ctx);
 const rows=vm.runInContext("clubTrackedAgenda('ARG',now)",ctx);
 assert.equal(rows.length,4);
 const r=rows.find(m=>m.id==='live1');assert.equal(r.label,manual[0].label);
 assert.deepEqual(Array.from(r.players).sort(),['cuti','giuliano','julian','musso']);
 assert.equal(rows.find(m=>m.id==='live2').label,manual[1].label);
 assert.equal(vm.runInContext("liveSnapshot(clubTrackedAgenda('ARG',now).find(m=>m.id==='live1'),now).score",ctx),'1–2');
 assert.equal(vm.runInContext("clubTrackedAgenda('JPN',now).length",ctx),1);
});
