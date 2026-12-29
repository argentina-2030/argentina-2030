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
 assert.equal(kor.analysis.length,3);
 assert(kor.analysis.some(a=>a.title.includes('Lee Kang-in')));
 assert(!JSON.stringify(kor).includes('variante de cinco defensores'));
 assert(!JSON.stringify(kor).includes('predomina'));
 assert(kor.analysis.every(a=>a.url.includes('kfa.or.kr')));
 assert(!JSON.stringify(kor).includes('Wyscout'));
});

test('observed maps preserve roster identity, use historic shirts and never fill missing averages with nominal positions',()=>{
 const context=vm.createContext({window:{}});
 vm.runInContext(fs.readFileSync(new URL('../public/reality.js',import.meta.url),'utf8'),context);
 const kor=context.window.ARG_REALITY.opponents.KOR,ids=kor.roster.map(p=>p.id),japan=context.window.ARG_REALITY.opponents.JPN;
 vm.runInContext(fs.readFileSync(new URL('../public/position-data.js',import.meta.url),'utf8'),context);
 assert.deepEqual(kor.roster.map(p=>p.id),ids);
 assert.equal(new Set(kor.roster.map(p=>p.number)).size,26);
 const data=context.window.ARG_POSITION_DATA;
 assert.equal(kor.matches.length,6);
 assert.equal(Object.keys(data.rival.KOR).length,5);
 for(const [date,map] of Object.entries(data.rival.KOR)){
  const m=kor.matches.find(q=>q.date===date);
  assert.equal(map.points.length,11);assert.equal(map.points.filter(p=>p.keeper).length,1);
  assert.equal(new Set(map.points.map(p=>p.id)).size,11);assert.equal(new Set(map.points.map(p=>p.number)).size,11);
  assert(map.points.every(p=>m.players.some(q=>q.id===p.id&&q.number===p.number)&&p.x>=0&&p.x<=100&&p.y>=0&&p.y<=100));
 }
 assert(!data.rival.KOR['2026-09-24']);assert.equal(Object.keys(data.rival.JPN).length,5);assert(!data.rival.JPN['2026-11-17']);for(const [date,map] of Object.entries(data.rival.JPN)){const m=japan.matches.find(q=>q.date===date);assert.equal(map.points.length,11);assert(map.points.every(p=>m.players.some(q=>q.id===p.id&&q.number===p.number)));}
 assert.equal(Object.keys(data.club).length,0);
});

test('editorial focus prioritizes candidates after the last call-up, including a previously reserved candidate',()=>{
 const id='a_moreno',row=['a_moreno','Aníbal Moreno',1999,'M','MD,MC',80,82,'anibal-moreno','Club'];
 const doc={...seed,editorialFocus:[id],reserve:[...new Set([...seed.reserve,id])],candidates:[...seed.candidates.filter(r=>r[0]!==id),row]};
 const tracked=dailyRoster(doc);
 assert(tracked.some(p=>p.id===id));
 const alternatives=tracked.filter(p=>!doc.latest.ids.includes(p.id));
 if(!doc.latest.ids.includes(id))assert.equal(alternatives[0].id,id);
 assert.equal(tracked[0].id,doc.latest.ids[0]);
});

test('convocatoria keeps the previous squad first and manual observations distinct from performance',()=>{
 const game=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
 const fn=game.slice(game.indexOf('function candidateGroups('),game.indexOf('function candidateList('));
 const people=['official','manual','a','b','c','d','e','f'].map(id=>({id,name:id}));
 const ctx=vm.createContext({players:people,player:id=>people.find(p=>p.id===id),isHabitual:p=>p.id==='official',latestIds:new Set(['official']),reality:{latest:{ids:['official']},editorialFocus:['manual']},callsFor:()=>[],compareCandidates:()=>0,spotlightEvidence:p=>p.id==='manual'?null:{score:100,date:'2026-12-26'},youthIds:new Set()});
 const result=vm.runInContext(fn+'\ncandidateGroups(0)',ctx);
 assert.equal(result.habitual[0].id,'official');
 assert.equal(result.spotlight.length,5);
 assert.equal(result.spotlight[0].id,'manual');
 assert.equal(result.evidence.get('manual').manual,true);
 assert.equal(result.evidence.get('a').manual,undefined);
 assert(result.more.some(p=>p.id==='e'));
});

test('editorial goal improves game form and the chance of being scorer without an external feed; duplicates and old games do not inflate it',()=>{
 const game=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
 const code=game.slice(game.indexOf('function clubFormSignal('),game.indexOf('function gameLevel('))+game.slice(game.indexOf('function goalWeight('),game.indexOf('function scorer('));
 const p={id:'alexis'},now=Date.parse('2026-12-26T19:30:00Z');
 const ctx=vm.createContext({acts:[],feed:null,radarEvidence:{},clubCurrent:{arg:{}},feedFor:()=>ctx.feed,activitiesFor:()=>ctx.acts,clamp:(n,a,b)=>Math.max(a,Math.min(b,n)),effective:()=>91});
 vm.runInContext(code,ctx);
 const before=ctx.clubFormSignal(p,now);
 assert.equal(before.bonus,0);assert.equal(before.scoring,1);
 const match={date:'2026-12-26',status:'jugado',club:'Liverpool',opponent:'Hull City',minutes:90,goals:1,assists:0,rating:7.38,url:'https://almanacstats.com/match/example',source:'AlmanacStats'};
 ctx.acts=[match];const after=ctx.clubFormSignal(p,now);
 assert(after.bonus>1);assert(after.scoring>1);assert(after.scoring<=1.8);
 ctx.feed={status:'ok',matches:[{...match,clubMatch:true,min:90}]};const duplicate=ctx.clubFormSignal(p,now);
 assert.equal(duplicate.bonus,after.bonus);assert.equal(duplicate.scoring,after.scoring);
 ctx.clubCurrent.arg.alexis={matches:[{...match,clubMatch:true,min:90}]};assert.equal(ctx.clubFormSignal(p,now).bonus,after.bonus);
 ctx.acts=[];ctx.feed=null;assert(ctx.clubFormSignal(p,now).bonus>1);ctx.clubCurrent.arg={};ctx.acts=[match];
 assert.equal(ctx.clubFormSignal(p,now+22*86400000).bonus,0);
 ctx.acts=[{...match,goals:0,rating:5.5}];ctx.feed=null;
 assert(ctx.clubFormSignal(p,now).bonus<0);
 // A great defensive display affects the level even without goals.
 ctx.acts=[{...match,goals:0,rating:8.8}];assert(ctx.clubFormSignal(p,now).bonus>0);
});

test('convocatoria groups by main position without losing priority or unassigned players',()=>{
 const game=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
 const code=game.slice(game.indexOf('const candidatePositionGroups='),game.indexOf('function playerTable()'));
 const ctx=vm.createContext({candidatePosition:'all'});
 vm.runInContext(code,ctx);
 const list=[{id:'med1',group:'M'},{id:'def1',group:'D'},{id:'gk',group:'GK'},{id:'att',group:'F'},{id:'med2',group:'M'},{id:'new',group:'U'},{id:'unknown'}];
 const inspect=value=>JSON.parse(JSON.stringify(value));
 const groups=inspect(ctx.groupCandidatesByPosition(list));
 assert.deepEqual(groups.map(g=>g.key),['GK','D','M','F','U']);
 assert.deepEqual(groups[2].players.map(p=>p.id),['med1','med2']);
 assert.deepEqual(groups[4].players.map(p=>p.id),['new','unknown']);
 assert.equal(groups.flatMap(g=>g.players).length,list.length);
 assert.deepEqual(inspect(ctx.groupCandidatesByPosition(list,'D')).map(g=>g.players.map(p=>p.id)),[['def1']]);
 assert.equal(ctx.groupCandidatesByPosition([], 'GK').length,0);
 ctx.candidatePosition='M';
 assert.match(ctx.candidatePositionControl(),/value="M" selected>Mediocampistas/);
});

test('rival video link opens the supplied Drive folder for Korea and Japan',()=>{
 const game=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
 const code=game.slice(game.indexOf('const rivalVideoFolders='),game.indexOf('function rivalView()'));
 const ctx=vm.createContext({escape:s=>s});
 vm.runInContext(code,ctx);
 const link=ctx.rivalVideoLink('KOR');
 assert.match(link,/href="https:\/\/drive\.google\.com\/drive\/folders\/1PUuhR6-xeeCMiakW9TyjlmLoNOaRhzMv"/);
 assert.match(link,/target="_blank" rel="noopener noreferrer"/);
 assert.match(link,/Informe y videos/);
 assert.match(ctx.rivalVideoLink('JPN'), /href="https:\/\/drive\.google\.com\/drive\/folders\/1a_cEnQ2DQwyIo4v5ILmxKU87zPE5wc1e"/);
 assert.equal(ctx.rivalVideoLink('BRA'),'');
 const rivalHeader=game.slice(game.indexOf('function normalRivalView(){'),game.indexOf(' if(!r)return top(',game.indexOf('function normalRivalView(){')));
 assert.match(rivalHeader,/rivalChooser\(f\)\+rivalVideoLink\(f.op\)\+\(f.op!==.*?btn\('Balón parado','rivalabpopen:.*?\+copaEntry\('rival'\)/);
 assert.doesNotMatch(rivalHeader,/btn\('Plan de partido'/);
 const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/<button data-page="tactics">.*?Plan de partido<\/span><\/button>/);
});
