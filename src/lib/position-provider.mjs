// Optional documented provider; keys never leave the Worker or go into Git.
// The free tier has 100 requests/day. A maximum of 4 schedule pages and
// 32 single-match position lookups (36 total) are dispatched by cron each day.
import {localDay,shift} from './weekly.mjs';
const API='https://api.sportsapipro.com/v2/football';
const SOURCE='https://sportsapipro.com';
const norm=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const team=s=>norm(s).replace(/\b(football club|football|club atletico|club de futbol|futebol clube|fussball club|associazione calcio|societa sportiva|sociedade anonima desportiva|association football|football association|s a d|fc|cf|ac|sc|ssc|afc|club|calcio|futbol|futebol|fk)\b/g,' ').replace(/\s+/g,' ').trim();
const matchesTeam=(s,t)=>{const a=team(s),b=team(t);return a.length>=3&&a===b};
const num=v=>v==null||v===''||!Number.isFinite(Number(v))?null:Number(v);
const pos=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
const round=v=>Math.round(v*10)/10;
const ts=s=>Date.parse(String(s||'').replace(' ','T').replace(/\+00$/,'Z'));
const clean=s=>String(s||'').trim().slice(0,120);
async function request(key,endpoint,fetcher){
 const r=await fetcher(API+endpoint,{headers:{'x-api-key':key,accept:'application/json'},signal:AbortSignal.timeout(6500)});
 if(!r.ok)throw Error('SportsAPI HTTP '+r.status);
 const d=await r.json();if(d.success===false)throw Error('SportsAPI: respuesta sin éxito');return d;
}
export function fixtureTargets(profiles,radar=[],day){
 const targets=[];
 for(const [id,p] of Object.entries(profiles||{}))for(const m of p.matches||[]){
  if(m.clubMatch!==true||!m.club||!m.opponent||!Number.isFinite(ts(m.date))||localDay(ts(m.date))!==day||!(m.min>0))continue;
  targets.push({id,name:p.name,slug:p.slug,club:m.club,opponent:m.opponent,date:day,kickoff:ts(m.date),minutes:m.min,priority:true});
 }
 for(const p of radar)for(const m of p.matches||[])if(m.date===day&&!targets.some(q=>q.id===p.id&&q.club===m.club&&q.opponent===m.opponent)){
  targets.push({id:p.id,name:p.name,slug:p.slug,club:m.club,opponent:m.opponent,date:day,minutes:m.min,priority:false});
 }
 return targets;
}
export function matchTargets(events,targets,day){
 const out=[];
 for(const e of events||[]){
  if(!Number.isSafeInteger(e.id)||e.status?.type!=='finished'||!Number.isFinite(e.startTimestamp)||localDay(e.startTimestamp*1000)!==day||e.homeTeam?.gender==='F'||e.awayTeam?.gender==='F')continue;
  const found=[];
  for(const p of targets){
   if(p.kickoff&&Math.abs(p.kickoff-e.startTimestamp*1000)>7200000)continue;
   const h=e.homeTeam,a=e.awayTeam;if(!h||!a)continue;
   const has=(name,t)=>[t.name,t.shortName,t.slug].some(v=>matchesTeam(name,v));
   const side=has(p.club,h)&&has(p.opponent,a)?'home':has(p.club,a)&&has(p.opponent,h)?'away':null;
   if(side)found.push({...p,side});
  }
  if(found.length)out.push({id:e.id,day,targets:found});
 }
 // Do not associate a player with an ambiguous fixture.
 for(const x of out)x.targets=x.targets.filter(q=>out.filter(g=>g.targets.some(p=>p.id===q.id&&p.club===q.club&&p.opponent===q.opponent)).length===1);
 return out.filter(x=>x.targets.length).sort((a,b)=>b.targets.filter(p=>p.priority).length-a.targets.filter(p=>p.priority).length||b.targets.length-a.targets.length||a.id-b.id);
}
export function extractPositions(data,fixture){
 const result=[];
 for(const side of ['home','away']){
  const rows=Array.isArray(data?.[side])?data[side].filter(p=>pos(p.averageX)&&pos(p.averageY)&&num(p.pointsCount)>0):[];
  // Orient by the observed own goalkeeper. Never substitute formation coordinates.
  const keepers=rows.filter(q=>q.player?.position==='G'||q.player?.position==='GK');
  if(!keepers.length)continue;
  const g=keepers.reduce((n,q)=>n+q.averageX,0)/keepers.length;
  if(g>20&&g<80)continue;
  if(keepers.some(q=>g<=20?q.averageX>25:q.averageX<75))continue;
  for(const p of fixture.targets.filter(t=>t.side===side)){
   const found=rows.filter(q=>norm(q.player?.name)===norm(p.name)||norm(q.player?.slug)===norm(p.slug));
   if(found.length!==1)continue;const q=found[0];
   result.push({id:p.id,row:{date:fixture.day,club:clean(p.club),opponent:clean(p.opponent),minutes:p.minutes, x:round(g<=20?q.averageY:100-q.averageY),y:round(g<=20?100-q.averageX:q.averageX),samples:num(q.pointsCount),method:'Posición promedio de acciones · SportsAPI Pro (ataque hacia arriba)',source:'SportsAPI Pro',url:SOURCE}});
  }
 }
 return result;
}
export async function refreshPositionSlot(slot,store,{key,profiles={},radar=[],now=Date.now(),fetcher=fetch}={}){
 if(!key)return {enabled:false};
 const day=shift(localDay(now),-1),qkey='queue/'+day;
 let queue=await store.get(qkey)||{day,items:[],pages:0,errors:0,processed:0,mapped:0,attemptedAt:now,totalPages:4};
 // Four top-priority pages, one request per scheduled invocation.
 if(slot<4){
  if(slot>=queue.totalPages)return queue;
  try{const d=await request(key,'/schedule/'+day+'?page='+(slot+1),fetcher);
   if(!Array.isArray(d.events))throw Error('SportsAPI: sin calendario');
   const filtered=matchTargets(d.events,fixtureTargets(profiles,radar,day),day);
   const map=new Map(queue.items.map(x=>[x.id,x]));for(const x of filtered)map.set(x.id,x);
   queue.items=[...map.values()].sort((a,b)=>b.targets.filter(t=>t.priority).length-a.targets.filter(t=>t.priority).length||b.targets.length-a.targets.length||a.id-b.id).slice(0,32);
   queue.pages++;queue.totalPages=Math.min(4,Number(d.totalPages)||1);
  }catch(e){queue.errors++;console.warn('Position schedule',e.message)}
 }else{
  const item=queue.items[slot-4];if(!item)return queue;
  try{
   const data=await request(key,'/match/'+item.id+'/average-positions',fetcher);
   if(data.matchId!==item.id)throw Error('SportsAPI: identidad del partido');
   const found=extractPositions(data.data,item);
   for(const {id,row} of found){
    const old=await store.get('player/'+id)||[],rows=[row,...old.filter(x=>x.date!==row.date||x.club!==row.club||x.opponent!==row.opponent)].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,400);
    await store.setJSON('player/'+id,rows);queue.mapped++;
   }
   queue.processed++;queue.lastVerified=now;
  }catch(e){queue.errors++;console.warn('Position match',e.message)}
 }
 queue.attemptedAt=now;await store.setJSON(qkey,queue);await store.setJSON('status',queue);return queue;
}
export async function positionStatus(store,enabled){
 const s=await store.get('status');
 return {enabled:!!enabled,source:SOURCE,day:s?.day||null,pages:s?.pages||0,processed:s?.processed||0,mapped:s?.mapped||0,errors:s?.errors||0,attemptedAt:s?.attemptedAt||null,lastVerified:s?.lastVerified||null};
}
