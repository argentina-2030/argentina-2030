import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=read('scripts/game-workflow-extension.js');
const game=read('public/game.js');
const logic=source.slice(0,source.indexOf('// Save hooks catch'));
function setup(){
 const roster=[...Array.from({length:30},(_,i)=>({id:'p'+i,name:'Jugador '+i,roles:['MC'],group:'M'}))];
 const ctx=vm.createContext({window:{},teamCode:'ARG',MAX_SQUAD:30,state:{squad:[],lineup:Array(11).fill(null),trainings:[]},player:id=>roster.find(p=>p.id===id),mapName:p=>p.name,reportedOut:()=>false,drillPresetTypes:['doble','eightplus3','nineplus4','tenplus3','presion'],drillPresetRoles:['POR','LE','DFC','LD','MD','MC','MP','EI','ED','DC','COM','PD'],drillFit:()=>100,drillSlotAssignment:(slots,pool)=>slots.map((_,i)=>pool[i]||null),drillPresetRosterKey:()=> 'v1-123',drillPairPoint:()=>({x:30,y:40}),drillId:()=> 'new',notify:()=>{},save:()=>{},render:()=>{},fillSquadPositions:(ids,old)=>old||{},cleanLinks:()=>[],boardsFor:()=>ctx.board,phases:['attack','defense','press','build'],specialPhase:k=>k==='press'||k==='build',specialBoardPositions:()=>({}),boardPoint:()=>({x:50,y:50}),lineupPending:''});
 vm.runInContext(logic,ctx);
 const ref=vm.runInContext('ARG_LATEST_STARTING_XI',ctx);
 roster.push(...ref.ids.map(id=>({id,name:id,roles:['MC'],group:'M'})));
 return {ctx,roster,ref,run:(code)=>vm.runInContext(code,ctx)};
}
test('the latest XI is the documented starting 4-3-3 against Costa Rica and contains 11 unique real player IDs',()=>{
 const {ctx,ref}=setup();
 const data=vm.createContext({window:{}});
 vm.runInContext(read('public/players.js'),data);
 for(const id of ref.ids)assert(data.window.ARG_PLAYERS.some(p=>p[0]===id),id);
 assert.equal(ref.date,'2026-11-18');assert.equal(ref.formation,'4-3-3');
 assert.equal(new Set(ref.ids).size,11);assert.deepEqual(Array.from(ref.ids),['dibu','vega','medina','licha','giay','alexis','perrone','enzo','prestianni','julian_alvarez','nico_paz']);
 assert.match(read('public/argentina-reports.js'),/RCB    6    L\. Martínez/);
 ctx.state.squad=['p0','p1'];ctx.board={annotations:{ball:{x:10,y:10},arrows:[1]},rivals:[1],attack:{},defense:{},press:{},build:{}};
 assert.equal(vm.runInContext('applyLatestStartingXI()',ctx),true);
 assert.deepEqual(Array.from(ctx.state.lineup),Array.from(ref.ids));assert.equal(ctx.state.squad.length,13);assert.equal(ctx.state.formation,'4-3-3');
 assert.equal(ctx.board.annotations.arrows.length,1);assert.equal(ctx.board.rivals.length,1);assert.equal(Object.keys(ctx.board.attack).length,11);
});
test('when the squad is full, no player is silently removed to make space',()=>{
 const {ctx,ref}=setup();ctx.state.squad=Array.from({length:30},(_,i)=>'p'+i);
 const plan=vm.runInContext('latestStartingXIPlan(state.squad,ARG_LATEST_STARTING_XI.ids)',ctx);
 assert.equal(plan.excess,11);assert.equal(vm.runInContext('applyLatestStartingXI()',ctx),false);assert.equal(ctx.state.squad.length,30);
});
test('successive call-up changes replace stale drill identities while retaining coordinates, colors, ball, marks and unavailable settings',()=>{
 const {ctx,run}=setup();
 const t=(id,p,x,color)=>({id,kind:'player',player:p,name:p,fullName:p,x,y:22,color,slotRole:'MC'});
 const d={id:'test',type:'nineplus4',presetKey:'v1-1',tokens:[t('one','p0',12,'celeste'),t('two','p1',24,'rojo'),{id:'ball',kind:'ball',x:50,y:50,color:'blanco'}],marks:[{id:'draw'}],unavailable:['p2']};
 ctx.state.squad=['p0','p1','p2','p3'];ctx.state.trainings=[d];run('synchronizeTrainingRoster()');
 ctx.state.squad=['p1','p2','p3'];run('synchronizeTrainingRoster()');
 assert.equal(d.tokens[0].kind,'vacant');assert.equal(d.tokens[0].x,12);
 ctx.state.squad.push('p4');run('synchronizeTrainingRoster()');assert.equal(d.tokens[0].player,'p4');
 ctx.state.squad=ctx.state.squad.filter(id=>id!=='p4');ctx.state.squad.push('p5');run('synchronizeTrainingRoster()');assert.equal(d.tokens[0].player,'p5');
 assert.equal(d.tokens[0].color,'celeste');assert.equal(d.tokens[0].x,12);assert.equal(d.tokens[1].player,'p1');assert.equal(d.tokens[2].kind,'ball');assert.equal(d.marks[0].id,'draw');assert.deepEqual(Array.from(d.unavailable),['p2']);
 assert(d.tokens.filter(t=>t.kind==='player').every(t=>ctx.state.squad.includes(t.player)));
});
test('custom drills do not get extra fichas simply because the squad grew, and can replace the vacated slot',()=>{
 const {ctx,run}=setup();const d={id:'free',type:'libre',tokens:[{id:'a',kind:'player',player:'p0',name:'old',x:17,y:27,color:'rojo'}],marks:[],unavailable:[]};
 ctx.state.squad=['p0'];ctx.state.trainings=[d];run('synchronizeTrainingRoster()');
 ctx.state.squad.push('p1');run('synchronizeTrainingRoster()');assert.equal(d.tokens.length,1);assert.equal(d.tokens[0].player,'p0');
 ctx.state.squad=['p1','p2'];run('synchronizeTrainingRoster()');assert.equal(d.tokens.length,1);assert.equal(d.tokens[0].player,'p2');assert.equal(d.tokens[0].x,17);
});
test('workflow is compiled into online and standalone builds exactly once',()=>{
 assert.equal((game.match(/BEGIN GENERATED GAME WORKFLOW EXTENSION/g)||[]).length,1);
 assert.match(read('public/index.html'),/game\.js\?v=cf70/);
 assert.match(read('public/Argentina-2030.html'),/function synchronizeTrainingRoster\(/);
});
test('Trayectoria contains an explicit Partidos anteriores entry for the three imported Wyscout reports',()=>{
 const context=vm.createContext({page:'history',argentinaOverview:()=>'<h2>Argentina · análisis post Mundial</h2>Tres informes Wyscout · nueva etapa sin Messi ni Otamendi.<button>Ver mapa, pases y datos ↗</button>'});
 const start=source.indexOf('const previousArgentinaOverview='),end=source.indexOf('// Save hooks catch every route');
 vm.runInContext(source.slice(start,end),context);
 assert.match(context.argentinaOverview(),/<h2>Partidos anteriores<\/h2>/);
 assert.match(context.argentinaOverview(),/Ver informe Wyscout/);
 context.page='minutes';assert.match(context.argentinaOverview(),/análisis post Mundial/);
 assert.match(game,/followTabs\('history'\)\+argentinaOverview\(\)/);
 assert.match(read('public/Argentina-2030.html'),/function syncStoredPlans\(/);
});

test('Argentina match reports show eleven nominal starters, the measured map, pass network, and specific SofaScore links without fabricated ratings',()=>{
 const d=vm.createContext({window:{}});
 for(const f of ['reality.js','rival-scout.js','position-data.js','argentina-reports.js'])vm.runInContext(read('public/'+f),d);
 const rs=d.window.ARG_POSITION_DATA.argentinaReports;
 const ctx=vm.createContext({escape:String,sourceLink:(url,label)=>'<a href="'+url+'">'+label+'</a>',fieldLines:()=>'<div class="field"></div>',argentinaReports:()=>rs,
 argentinaReportBody:()=>'<div class="arg-report-modal"><h3>Posiciones y mapa de pases</h3><div></div><div class="report-pair-highlight">original</div></div>',
 argentinaReportPositionMap:()=>'<div data-wyscout-map></div>',argentinaNetwork:()=>'<div data-pass-map></div>',
 followTabs:()=>'<nav></nav>',rivalView:()=>'<div class="row-actions rival-actions">',rivalClubPanel:()=>'<section>club</section>',copaDossierView:()=>'<div class="row-actions">Sin coordenadas de seguimiento registradas.</div>',rivalMatchPanel:()=>'<div class="rival-map-empty"><p>Sin posiciones promedio comprobadas para este encuentro.</p></div><div class="rival-match-details">',profileModal:()=>{},weeklyTeam:'ARG',planContext:()=>({op:'KOR'})});
 vm.runInContext(source.slice(source.indexOf('// BEGIN ARGENTINA REPORT VIEWS')),ctx);
 for(const m of rs){
  ctx.m=m;const points=vm.runInContext('argStartingPoints(m)',ctx);
  assert.equal(points.length,11);assert.deepEqual(Array.from(points,p=>p.number).sort((a,b)=>a-b),Array.from(m.points.filter(p=>p.starter),p=>p.number).sort((a,b)=>a-b));
  const html=vm.runInContext('argentinaReportBody(m)',ctx);
  assert.match(html,/arg-starting-pitch/);assert.match(html,/data-wyscout-map/);assert.match(html,/data-pass-map/);assert.match(html,/sofascore.com\/es\/football\/match\//);
  assert.match(html,/arg-report-match-selector/);assert.match(html,/report-pair-highlight/);
  assert.equal(html.includes('9.4'),m.date==='2026-11-18');
 }
 assert.match(vm.runInContext('followTabs("weekly")',ctx),/sofa-follow-team/);
 assert.match(vm.runInContext('rivalMatchPanel({},"KOR",{date:"2026-09-24"},"KFA")',ctx),/ecuador-south-korea\/KUbshVb/);
 assert.doesNotMatch(vm.runInContext('rivalMatchPanel({},"KOR",{date:"2026-09-24"},"KFA")',ctx),/Sin posiciones promedio/);
 assert.match(vm.runInContext('copaDossierView({},"USA")',ctx),/usa\/4724/);
 assert.match(vm.runInContext('sofaTeamUrl("GUF")',ctx),/french-guiana\/52906/);
 assert.match(read('public/Argentina-2030.html'),/function argStartingPitch\(/);
});
