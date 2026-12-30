import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const game=fs.readFileSync('public/game.js','utf8'),part=(a,b)=>game.slice(game.indexOf(a),game.indexOf(b,game.indexOf(a)+a.length));
const shared={id:'mixed',date:'2026-12-30',time:'17:00',label:'Mixed clubs',players:['alexis','JPN/kamada','KOR/kim'],playerNames:{alexis:{name:'Alexis Mac Allister',op:'ARG'},'JPN/kamada':{name:'Daichi Kamada',op:'JPN'},'KOR/kim':{name:'Kim Ji-soo',op:'KOR'}}};
const rival={id:'rival',date:'2026-12-30',time:'18:00',label:'Rival only',players:['JPN/sakamoto'],playerNames:{'JPN/sakamoto':{name:'Tatsuhiro Sakamoto',op:'JPN'}}};
const result={status:'live',players:[{id:'alexis',state:'playing',op:'ARG',minutes:38},{id:'JPN/kamada',state:'playing',op:'JPN',minutes:38},{id:'KOR/kim',state:'bench',op:'KOR',minutes:0}]};
function setup(){const banner={hidden:false,innerHTML:''};const ctx=vm.createContext({clubLive:{agenda:[shared,rival],matches:{mixed:result,rival:{status:'live',players:[{id:'JPN/sakamoto',op:'JPN',state:'playing',minutes:40}]}}},reality:{clubAgenda:[{...shared,players:['alexis']}]},safeClubAgenda:a=>a||[],escape:String,player:()=>null,$:()=>banner,clubMatchState:()=>({key:'live'}),argentinaDate:()=>shared.date,clubDayTitle:()=>shared.date,btn:s=>s,clubFeedNote:()=>'',clubMatchRow:m=>m.players.map(id=>m.playerNames[id].name).join(' · '),page:'home',planContext:()=>({op:'KOR'})});vm.runInContext(part('function clubPlayerTeam','function clubPerson')+part('function clubPerson','function liveSnapshot')+part('function clubLiveSummary','async function loadClubLive')+part('function clubFollowContent','function refreshClubClock'),ctx);ctx.liveSnapshot=m=>{const r=ctx.clubLive.matches[m.id];return {...r,players:r.players.filter(p=>m.players.includes(p.id))}};return {ctx,banner}}
test('Argentina sees only its players in shared club fixtures, and rivals see only their own country',()=>{
 const {ctx,banner}=setup();assert.deepEqual(Array.from(ctx.clubTrackedAgenda('ARG'),m=>Array.from(m.players)),[['alexis']]);
 assert.deepEqual(Array.from(ctx.clubTrackedAgenda('JPN'),m=>Array.from(m.players)),[['JPN/kamada'],['JPN/sakamoto']]);
 assert.match(ctx.clubFollowContent(0,'ARG'),/Alexis Mac Allister/);assert.doesNotMatch(ctx.clubFollowContent(0,'ARG'),/Kamada|Kim|Sakamoto/);
 assert.match(ctx.clubFollowContent(0,'KOR'),/Kim Ji-soo/);assert.doesNotMatch(ctx.clubFollowContent(0,'KOR'),/Alexis|Kamada/);
 assert.match(ctx.rivalLivePanel('JPN'),/data-team="JPN".*Daichi Kamada/);assert.doesNotMatch(ctx.rivalLivePanel('JPN'),/Alexis|Kim/);
 ctx.clubLiveSummary();assert.match(banner.innerHTML,/Alexis Mac Allister/);assert.doesNotMatch(banner.innerHTML,/Kamada|Kim|Sakamoto/);
 ctx.page='rival';assert.equal(ctx.clubLiveScope(),'KOR');ctx.page='home';assert.equal(ctx.clubLiveScope(),'ARG');
});
test('live minutes are rendered from verified source statistics, with no estimate of individual minutes',()=>{
 const {ctx}=setup();vm.runInContext(part('function clubPlayerStatus','function clubMatchRow'),ctx);
 const view=ctx.clubPlayerStatus({id:'JPN/kamada',role:'starter',state:'playing',minutes:38},{status:'live'},shared);assert.match(view,/Titular · En cancha · 38 min jugados/);
 assert.doesNotMatch(ctx.clubPlayerStatus({id:'JPN/kamada',state:'unknown'},{status:'live'},shared),/min jugados/);
});
