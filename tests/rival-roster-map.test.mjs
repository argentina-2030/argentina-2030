import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const js=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8'),reality=fs.readFileSync(new URL('../public/reality.js',import.meta.url),'utf8');
const part=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)+a.length));
const ctx=vm.createContext({window:{},escape:s=>String(s??''),sourceLink:()=>'',block:()=>''});
vm.runInContext(reality,ctx);
vm.runInContext(fs.readFileSync(new URL('../public/position-data.js',import.meta.url),'utf8'),ctx);
vm.runInContext([part('const rivalKitPrimary=','const catalanStages='),part('const formations=','const tacticsConfig='),part('const rivalRosterRoleLanes=','function rivalView(){')].join('\n'),ctx);
const reports=ctx.window.ARG_REALITY.opponents;
test('each full Korea and Japan call-up appears exactly once in its own horizontal roster map, with the keeper at the left',()=>{
 for(const [code,report] of Object.entries(reports)){
  const positions=ctx.rivalRosterPositions(report);
  assert.equal(positions.length,report.roster.length);
  assert.equal(new Set(positions.map(p=>p.p.name)).size,report.roster.length);
  assert.equal(new Set(positions.map(p=>p.x+'|'+p.y)).size,report.roster.length);
  assert.equal(positions.filter(p=>p.role==='POR').length,3);
  assert(positions.filter(p=>p.role==='POR').every(p=>p.x===10));
  assert(positions.every(p=>p.x>=10&&p.x<=90&&p.y>=12&&p.y<=88));
  const html=ctx.rivalRosterMap(report,code);
  assert.equal((html.match(/class="rival-roster-token/g)||[]).length,report.roster.length);
  assert.match(html,/--rival-color:#f5c64b/);
  assert(html.includes(code==='KOR'?'--rival-color:#dc344b':'--rival-color:#2456c5'));
  assert.match(ctx.rivalRosterSection(report,code,'Federacion'),/Ver lista y clubes/);
  assert(report.roster.every(p=>html.includes('>'+p.number+'</i>')));
 }
});
test('observed flank roles are placed on corresponding sides, unknown midfielders remain in their documented line',()=>{
 const p=ctx.rivalRosterPositions(reports.KOR),byName=name=>p.find(q=>q.p.name===name);
 assert(byName('Lee Myung-jae').y<byName('Kim Ji-soo').y);
 assert(byName('Kim Ji-soo').y<byName('Kim Min-jae').y);
 assert(byName('Kim Min-jae').y<byName('Choi Jun').y);
 assert.equal(byName('Kim Min-jae').role,'DCD');
 assert.equal(byName('Lee Kang-in').role,'ED');
 assert.equal(byName('Son Heung-min').x,90);
 assert.equal(byName('Son Jeong-beom').role,'MED');
 assert.equal(byName('Son Jeong-beom').x,50);
 const f={roster:[{name:'Arquero',group:'ARQ'},{name:'Defensor',group:'DEF'},{name:'Extremo',group:'MED/DEL'},{name:'Delantero',group:'DEL'}],matches:[]};
 const q=ctx.rivalRosterPositions(f);assert.deepEqual(Array.from(q,p=>p.x),[10,30,70,90]);
 assert.match(ctx.rivalRosterMap({roster:[]},'NEW'),/Todavía no hay/);
});
