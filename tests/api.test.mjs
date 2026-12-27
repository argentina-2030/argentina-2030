import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import worker from '../src/worker.mjs';
import {storage} from '../src/store.mjs';
import {validateEditorial} from '../src/lib/editorial-schema.mjs';
import seed from '../src/seed/editorial.json' with {type:'json'};
import {fromFixtures,mergeAgenda} from '../src/lib/agenda-refresh.mjs';
import {refreshPart,getDaily} from '../src/lib/live.mjs';
import {refreshWeekGroup,previousWeek} from '../src/lib/weekly.mjs';
import roster from '../src/lib/priority-roster.mjs';
function makeEnv(){
 const sql=new DatabaseSync(':memory:');for(const name of ['0001_initial.sql','0002_club_minutes.sql','0004_rival_chat.sql'])sql.exec(fs.readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8'));
 const wrap=(query,args=[])=>({bind:(...a)=>wrap(query,a),first:async()=>sql.prepare(query).get(...args)||null,all:async()=>({results:sql.prepare(query).all(...args)}),run:async()=>{const r=sql.prepare(query).run(...args);return {meta:{changes:Number(r.changes)}}}});
 return {DB:{prepare:wrap},EDITORIAL_TOKEN:'test-secret',ASSETS:{fetch:()=>new Response('Argentina 2030')}};
}
const base='https://arg.test';
async function req(env,route,init={}){return worker.fetch(new Request(base+route,init),env,{waitUntil(){}})}
test('static, health, initial verified editorial, weekly and daily routes',async(t)=>{
 t.mock.method(Date,'now',()=>Date.parse('2026-12-26T20:00:00Z'));
 const env=makeEnv();
 assert(validateEditorial(seed));
 assert.equal(await (await req(env,'/')).text(),'Argentina 2030');
 assert.equal((await (await req(env,'/api/health')).json()).ok,true);
 const editorial=await (await req(env,'/api/editorial')).json();
 assert.equal(editorial.matches['mar-1'].op,'KOR');
 assert.equal(editorial.matches['mar-2'].op,'JPN');
 assert.equal(editorial.nationalMinutes.length,5);
 assert((await (await req(env,'/api/weekly-data')).json()).reports.length>=1);
 assert.equal((await (await req(env,'/api/daily-data')).json()).total,54);
 const rivalWeek=await(await req(env,'/api/club-weekly?team=KOR&week=2026-12-14')).json();assert(rivalWeek.teams.includes('JPN'));assert.equal(rivalWeek.report.rows.find(p=>p.id==='lee-kang-in').matches.reduce((n,m)=>n+m.minutes,0),146);
 const archive=await(await req(env,'/api/club-weekly?team=ARG')).json();assert(archive.weeks.includes('2026-12-14'));assert(archive.history.some(p=>p.player==='alexis'&&p.minutes===90&&p.week==='2026-12-21'));
 assert.equal((await req(env,'/.netlify/functions/editorial')).status,200);
});
test('D1 chat writes, reads, origin check, rate limiting',async(t)=>{
 t.mock.method(Date,'now',()=>Date.parse('2026-12-26T19:30:00Z'));
 const env=makeEnv(),url='/api/chat?team=ARG',input={author:'Prueba',text:'Mensaje comprobado'};
 const init={method:'POST',headers:{origin:base,'CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify(input)};
 assert.equal((await req(env,url,init)).status,201);
 assert.equal((await req(env,url,init)).status,429);
 const list=await (await req(env,url)).json();assert.equal(list.messages.length,1);assert.equal(list.messages[0].text,input.text);
 assert.equal((await req(env,url,{...init,headers:{origin:'https://otro.test'}})).status,403);
});
test('administrative editorial API requires a secret and retains validated data',async()=>{
 const env=makeEnv(),path='/api/editorial';
 const nextDay=new Date(Date.parse(seed.reviewed+'T12:00:00Z')+86400000).toISOString().slice(0,10);
 const report={...seed,reviewed:nextDay};
 assert.equal((await req(env,path,{method:'PUT',body:JSON.stringify(report)})).status,401);
 assert.equal((await req(env,path,{method:'PUT',headers:{Authorization:'Bearer test-secret'},body:JSON.stringify(report)})).status,200);
 assert.equal((await (await req(env,path)).json()).reviewed,nextDay);
 assert.equal((await req(env,path,{method:'PUT',headers:{Authorization:'Bearer test-secret'},body:JSON.stringify(seed)})).status,409);
});
test('daily slot uses one provider request, retains valid observations, avoids identity confusion',async()=>{
 const env=makeEnv(),s=storage(env.DB,'daily'),now=Date.parse('2026-12-26T21:00:00Z');
 let calls=0;
 const fetcher=async u=>{calls++;const p=roster.find(p=>u.includes('/'+p.slug+'/'));return Response.json({data:{name:p.name,dob:p.y+'-01-01',club:{name:'Test Club',slug:'test-club'},form:[{date:'2026-12-25',min:77,rating:'7.8',goals:0,assists:1,league:'League',side:'home',home:{name:'Test Club',slug:'test-club',national:false},away:{name:'Rival'},hs:2,as:1}],stats:{},season:[]}})};
 await refreshPart('core-a',s,{playerSlot:0,fetcher,clock:()=>now});
 assert.equal(calls,1);assert.equal((await getDaily(s)).profiles.dibu.recentAvg,7.8);
 await refreshPart('core-a',s,{playerSlot:1,fetcher,clock:()=>now});
 assert.equal((await getDaily(s)).parts[0].ok,2);
 await refreshPart('core-a',s,{playerSlot:0,fetcher:async()=>new Response('',{status:503}),clock:()=>now+86400000});
 assert.equal((await getDaily(s)).profiles.dibu.updated,now);
});
test('weekly slot writes one player and keeps earlier rows',async()=>{
 const env=makeEnv(),s=storage(env.DB,'weekly'),e=storage(env.DB,'editorial',{latest:seed}),now=Date.parse('2026-12-28T10:00:00Z');let calls=0;
 const fetcher=async u=>{calls++;const p=roster.find(p=>u.includes('/'+p.slug+'/'));if(!p)return new Response('',{status:404});return Response.json({data:{name:p.name,dob:p.y+'-01-01',club:{name:'Test Club',slug:'test-club'},form:[],season:[]}})};
 await refreshWeekGroup(0,s,e,{now,clock:()=>now,playerSlot:0,fetcher});
 await refreshWeekGroup(0,s,e,{now,clock:()=>now,playerSlot:1,fetcher});
 assert.equal(calls,2);const w=previousWeek(now);const part=await s.get('part/'+w.start+'/0');assert.equal(part.rows.length,15);assert(part.rows.filter(x=>x.status==='ok').length>=1);
});
test('agenda only includes tracked, verified clubs and keeps manual fixtures',()=>{
 const now=Date.parse('2026-12-26T15:00:00Z');
 const profiles={alexis:{status:'ok',updated:now,club:'Liverpool',clubSlug:'liverpool'}};
 const rows=fromFixtures([{mid:99,start_at:'2026-12-26T17:30:00Z',home:{name:'Hull City',slug:'hull-city'},away:{name:'Liverpool',slug:'liverpool'},status:'NS'}],profiles,now);
 assert.equal(rows.length,1);assert.equal(rows[0].time,'14:30');assert.deepEqual(rows[0].players,['alexis']);
 const merged=mergeAgenda(seed.clubAgenda,{days:{'2026-12-26':rows}},now);
 assert.equal(merged.filter(x=>x.date==='2026-12-26'&&x.players.includes('alexis')).length,1);
});

test('a newer versioned editorial is visible even if an older D1 edit exists',async()=>{
 const env=makeEnv(),store=storage(env.DB,'editorial');
 await store.setJSON('latest',{...seed,reviewed:'2026-12-25'});
 assert.equal((await (await req(env,'/api/editorial')).json()).reviewed,seed.reviewed);
});

test('radar and per-player position endpoints show honest activation status',async()=>{
 const env=makeEnv();
 const r=await (await req(env,'/api/radar')).json();assert.deepEqual(r.players,[]);assert.equal(r.status,null);
 const p=await (await req(env,'/api/club-positions?id=alexis')).json();assert.equal(p.status.enabled,false);assert.deepEqual(p.rows,[]);
 assert.equal((await req(env,'/api/club-positions?id=../bad')).status,400);
});

test('manual focus accepts up to five unique priorities and optional provider stays off even with a configured key',async()=>{
 const env=makeEnv();
 assert(validateEditorial({...seed,editorialFocus:['a_moreno','echeverri']}));
 assert(!validateEditorial({...seed,editorialFocus:['a_moreno','a_moreno']}));
 assert(!validateEditorial({...seed,editorialFocus:['a','b','c','d','e','f']}));
 env.SPORTSAPI_KEY='test-placeholder-not-real-key';
 const p=await (await req(env,'/api/club-positions?id=alexis')).json();
 assert.equal(p.status.enabled,false);assert.equal(p.status.mode,'editorial');
});

test('public rival chats use separate rooms, keep the Argentina conversation and reject unknown opponents',async(t)=>{
 t.mock.method(Date,'now',()=>Date.parse('2026-12-27T16:00:00Z'));
 const env=makeEnv();
 const post=(team,ip,message)=>req(env,'/api/chat?team='+team,{method:'POST',headers:{origin:base,'CF-Connecting-IP':ip},body:JSON.stringify({author:'Usuario de prueba',text:message})});
 assert.equal((await post('ARG','192.0.2.1','General')).status,201);
 assert.equal((await post('KOR','192.0.2.2','Observación Corea')).status,201);
 assert.equal((await post('JPN','192.0.2.3','Observación Japón')).status,201);
 assert.equal((await post('KOR','192.0.2.2','Repetición')).status,429);
 for(const [code,expected] of [['ARG','General'],['KOR','Observación Corea'],['JPN','Observación Japón']]){
  const data=await (await req(env,'/api/chat?team='+code)).json();
  assert.deepEqual(data.messages.map(m=>m.text),[expected]);
 }
 assert.equal((await req(env,'/api/chat?team=TBD')).status,400);
 assert.equal((await req(env,'/api/chat?team=XYZ')).status,400);
 assert.equal((await req(env,'/api/chat?team=KOR',{method:'POST',headers:{origin:'https://otra.test'},body:'{}'})).status,403);
});
test('rival room migration retains historical common chat rows',()=>{
 const sql=new DatabaseSync(':memory:');
 sql.exec(fs.readFileSync(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8'));
 sql.prepare('INSERT INTO chat_messages VALUES(?,?,?,?,?)').run('legacy','Autor','Histórico',12,'r1');
 sql.exec(fs.readFileSync(new URL('../migrations/0004_rival_chat.sql',import.meta.url),'utf8'));
 assert.equal(sql.prepare('SELECT room FROM chat_messages WHERE id=?').get('legacy').room,'ARG');
});
