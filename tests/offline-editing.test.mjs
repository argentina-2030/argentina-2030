import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const source=fs.readFileSync('public/game.js','utf8');
const slice=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end));
const mapCode=slice('function squadMapPoint(', 'function resetSquadFilters(');
const linksCode=slice('function cleanLinks(', 'function relationSVG(');
const guardCode=slice("const OFFLINE_KEY=", 'function restoreRoster(');
const saveCode=slice('function save(){try{localStorage.setItem(campaignKey()', 'function notify(');
const touchCode=slice('function selectSquadToken(', "document.addEventListener('click',e=>{if(skipSquadClick");
const toggleCode=slice('function toggleCall(', 'function autoSquad(');
const snapshotCode=slice('function matchLineup()', 'function placeLineupPlayer(');
const refreshCode=slice('function refreshSquadSelection(', 'function selectSquadToken(');
const functionLine=name=>source.split('\n').find(s=>s.startsWith('function '+name+'('));
const data=Object.fromEntries([
 ['keeper',{id:'keeper',name:'Arquero',group:'GK',roles:['POR']}],
 ['right',{id:'right',name:'Lateral derecho',group:'D',roles:['LD']}],
 ['mid',{id:'mid',name:'Mediocampista',group:'M',roles:['MC']}],
 ['forward',{id:'forward',name:'Delantero',group:'F',roles:['DC']}]
]);
function localBrowser(store,protocol='https:',online=false){
 const handlers={},status={},classes={add(){},remove(){},toggle(){}},rect={left:0,top:0,right:500,bottom:300,width:500,height:300};
 const field={getBoundingClientRect:()=>rect,querySelector:()=>null,classList:classes};
 const initial={squad:[],lineup:Array(11).fill(null),squadPositions:{},squadLinks:[],match:null,boards:{},trainings:[]};
 const state=JSON.parse(store.get('campaign')||JSON.stringify(initial));
 const fake={state,teamCode:'ARG',campaignKey:()=>'campaign',localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},$:(s)=>s==='#free-squad-field'?field:s==='.save-status span'?status:null,
  player:id=>data[id],reality:{latest:{ids:[]}},latestIds:new Set(),referenceSquadLayout:{},MAX_SQUAD:30,clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),selectedMapPlayer:'',page:'squad',squadDrag:null,skipSquadClick:null,
  location:{protocol},navigator:{onLine:online},window:{matchMedia:()=>({matches:false})},storage:(k,d)=>JSON.parse(store.get(k)||'null')??d,
  clearSquad:()=>{throw Error('La convocatoria se vació al volver a abrir')},notify(){},setTimeout(){},render(){ctx.save()},
  document:{addEventListener:(n,fn)=>{handlers[n]=fn},querySelectorAll:()=>[]},fetch(){throw Error('No hay conexión')},
  phases:['attack','defense','press','build'],boardsFor:()=>state.boards,activeDrill:()=>state.trainings[0]};
 const ctx=vm.createContext(fake);
 vm.runInContext([mapCode,linksCode,guardCode,saveCode,refreshCode,touchCode,toggleCode,snapshotCode,functionLine('moveBoard'),functionLine('drillMove')].join('\n'),ctx);
 function run(cmd){return vm.runInContext(cmd,ctx)}
 function drag(id,dx,dy){
  const wrap={style:{},classList:classes},token={dataset:{squadToken:id},closest:s=>s==='[data-mapped-player]'?wrap:null,setPointerCapture(){}};
  const target={closest:s=>s==='[data-squad-token]'?token:null};
  const e={pointerId:1,pointerType:'touch',clientX:100,clientY:100,target,preventDefault(){}};
  handlers.pointerdown(e);handlers.pointermove({...e,clientX:100+dx,clientY:100+dy});handlers.pointerup({...e,clientX:100+dx,clientY:100+dy});
  return wrap.style;
 }
 return {ctx,state,status,run,drag};
}
test('downloaded or installed offline game can add and remove players, move map tokens by touch, and resume the same editable work after reopening',()=>{
 for (const protocol of ['file:','https:']){
  const store=new Map();
  const a=localBrowser(store,protocol);
  a.run("toggleCall('keeper');toggleCall('right');toggleCall('mid')");
  assert.deepEqual([...a.state.squad],['keeper','right','mid']);
  assert.equal(a.state.squadPositions.keeper.x,10);assert.equal(a.state.squadPositions.right.y,87);
  a.drag('mid',50,-30);
  const moved={...a.state.squadPositions.mid};
  assert.equal(moved.x,65);assert.equal(moved.y,33);
  a.run("state.lineup[0]='keeper';state.lineup[1]='right';state.lineup[2]='mid';toggleCall('right');toggleCall('forward');moveBoard('attack','mid',63,40)");
  a.state.trainings.push({id:'exercise',tokens:[{id:'ball',x:30,y:30}]});
  a.run("drillMove('ball',80,65)");
  assert.match(a.status.textContent,/Guardado local/);
  const b=localBrowser(store,protocol);b.run('beginRosterSession()');
  assert.deepEqual([...b.state.squad],['keeper','mid','forward']);
  assert.equal(b.state.lineup[1],null);assert.deepEqual(b.state.squadPositions.mid,moved);
  assert.deepEqual(b.state.boards.attack.mid,{x:63,y:40});
  assert.deepEqual(b.state.trainings[0].tokens[0],{id:'ball',x:80,y:65});
  b.drag('mid',-50,30);b.run("toggleCall('forward');toggleCall('right')");
  assert.equal(b.state.squadPositions.mid.x,55);assert.equal(b.state.squadPositions.mid.y,43);
  assert.deepEqual([...localBrowser(store,protocol).state.squad],['keeper','mid','right']);
 }
});
test('simulation can start and complete 90 minutes with no network, preserving the result locally',()=>{
 const code=slice('function start(override=false)', 'function otherGame(');
 const ids=Array.from({length:22},(_,i)=>'p'+i);
 const players=Object.fromEntries(ids.map((id,i)=>[id,{id,name:'Jugador '+i,group:i===0?'GK':'M'}]));
 const state={squad:ids,lineup:ids.slice(0,11),match:null,stageDone:false,morale:82,formation:'4-3-3',tactics:{style:'control',tempo:'medium',mentality:'balanced',press:'medium',width:'normal'},playerData:Object.fromEntries(ids.map(id=>[id,{fitness:98}]))};
 let saved;
 const ctx=vm.createContext({state,teamCode:'ARG',navigator:{onLine:false},MIN_SQUAD:22,MAX_SQUAD:30,player:id=>players[id],upcoming:()=>({op:'KOR',kind:'friendly'}),reportedOut:()=>false,closeModal(){},go(){},notify:s=>{throw Error(s)},boardsFor:()=>({}),keepSimulationXI(){},matchLineup:()=>state.match.lineup,profile:()=>({att:85,def:85,mid:85,overall:85}),teams:{KOR:{name:'Corea del Sur',rating:80}},clamp:(n,a,b)=>Math.max(a,Math.min(b,n)),round:Math.round,formations:{'4-3-3':Array.from({length:11},(_,i)=>[i===0?'POR':'MC'])},clubFormSignal:()=>({scoring:1}),effective:()=>85,attrs:p=>state.playerData[p.id],save:()=>{saved=JSON.parse(JSON.stringify(state))},render(){},fetch(){throw Error('No hay conexión')}});
 vm.runInContext(code+"\nstart();advance(true)",ctx);
 assert.equal(saved.match.minute,90);assert.equal(saved.match.fixture.op,'KOR');assert.equal(saved.match.lineup.length,11);
 assert.ok(saved.match.events.length>=6);assert.ok(Number.isInteger(saved.match.gf));assert.ok(Number.isInteger(saved.match.ga));
});

test('online squad is editable even during a paused simulation, including removing a live starter and adding a new player without altering the simulation bench',()=>{
 const store=new Map();const a=localBrowser(store,'https:',true);
 a.run("toggleCall('keeper');toggleCall('right');toggleCall('mid');state.lineup[0]='keeper';state.lineup[1]='right';state.match={minute:45,used:['keeper','right'],lineup:['keeper','right'],boards:{attack:{right:{x:30,y:40}}}}");
 a.run("toggleCall('right');toggleCall('forward')");
 assert.deepEqual([...a.state.squad],['keeper','mid','forward']);
 assert.deepEqual([...a.state.match.squad],['keeper','right','mid']);
 assert.deepEqual([...a.state.match.lineup],['keeper','right']);
 assert.equal(a.state.lineup[1],null);
 a.drag('mid',50,-30);
 assert.equal(a.state.squadPositions.mid.x,65);
 const b=localBrowser(store,'https:',true);b.run('beginRosterSession()');
 assert.deepEqual([...b.state.squad],['keeper','mid','forward']);
 assert.deepEqual([...b.state.match.squad],['keeper','right','mid']);
 assert(!b.state.match.squad.includes('forward'));
});
test('map names stay clear: no removal X is rendered on any player, even on touch screens',()=>{
 const css=fs.readFileSync('public/style.css','utf8');
 assert.match(css,/\.squad-free-pitch \.squad-token-remove\{display:none!important\}/);
 const token=source.slice(source.indexOf('function freeMapToken('),source.indexOf('function squadMapHTML('));
 assert.doesNotMatch(token,/squad-token-remove|>×</);
 assert.match(token,/data-squad-token/);
 assert.match(source,/id="squad-selected-action"/);
 assert.match(source,/btn\('Quitar '\+escape\(mapName\(p\)\),'call:'\+escape\(p\.id\)/);
 assert.match(source,/class="candidate-pick" data-action="call:/);
 const html=fs.readFileSync('public/index.html','utf8');
 assert.match(html,/style\.css\?v=[\w.-]+/);
 assert.match(html,/game\.js\?v=[\w.-]+/);
});

test('live simulation advances one minute per timer tick and pauses at 45 and 90',()=>{
 const code=slice('function start(override=false)', 'function otherGame(');
 const ids=Array.from({length:22},(_,i)=>'p'+i);
 const players=Object.fromEntries(ids.map((id,i)=>[id,{id,name:'Jugador '+i,group:i===0?'GK':'M'}]));
 const state={squad:ids,lineup:ids.slice(0,11),match:null,stageDone:false,morale:82,formation:'4-3-3',tactics:{style:'control',tempo:'medium',mentality:'balanced',press:'medium',width:'normal'},playerData:Object.fromEntries(ids.map(id=>[id,{fitness:98}]))};
 let saved, timer, tickId=0;
 const ctx=vm.createContext({page:'match',document:{hidden:false,getElementById:()=>null},$:()=>({hidden:true}),setTimeout:fn=>{timer=fn;return ++tickId},clearTimeout:()=>{timer=null},simulationClock:()=>'',simulationStatus:()=>'',simulationEvents:()=>'',simulationStats:()=>'',state,teamCode:'ARG',navigator:{onLine:false},MIN_SQUAD:22,MAX_SQUAD:30,player:id=>players[id],upcoming:()=>({op:'KOR',kind:'friendly'}),reportedOut:()=>false,closeModal(){},go(){},notify:s=>{throw Error(s)},boardsFor:()=>({}),keepSimulationXI(){},matchLineup:()=>state.match.lineup,profile:()=>({att:85,def:85,mid:85,overall:85}),teams:{KOR:{name:'Corea del Sur',rating:80}},clamp:(n,a,b)=>Math.max(a,Math.min(b,n)),round:Math.round,formations:{'4-3-3':Array.from({length:11},(_,i)=>[i===0?'POR':'MC'])},clubFormSignal:()=>({scoring:1}),effective:()=>85,attrs:p=>state.playerData[p.id],save:()=>{saved=JSON.parse(JSON.stringify(state))},render(){},fetch(){throw Error('No hay conexión')}});
 vm.runInContext(code+"\nstart()",ctx);
 assert.equal(state.match.minute,0);
 for(let i=1;i<=45;i++){const fn=timer;timer=null;assert.equal(typeof fn,'function');fn();assert.equal(state.match.minute,i)}
 assert.equal(timer,null);
 vm.runInContext('startSimulation()',ctx);
 for(let i=46;i<=90;i++){const fn=timer;timer=null;assert.equal(typeof fn,'function');fn();assert.equal(state.match.minute,i)}
 assert.equal(timer,null);
 assert.equal(saved.match.minute,90);assert.equal(saved.match.fixture.op,'KOR');assert.equal(saved.match.lineup.length,11);
 assert.ok(saved.match.events.length>=6);assert.ok(Number.isInteger(saved.match.gf));assert.ok(Number.isInteger(saved.match.ga));
});

