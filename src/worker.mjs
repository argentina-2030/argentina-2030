import {storage} from './store.mjs';
import {refreshRadarSlot,radarView} from './lib/radar.mjs';
import {positionStatus} from './lib/position-provider.mjs';
import {getDaily,refreshPart,PARTS} from './lib/live.mjs';
import {refreshClubCurrent,refreshRivalProfile,currentView,rivalRoster} from './lib/club-current.mjs';
import {archiveCached,archiveProfile,archiveMatchRows,archiveReport,archiveView,weeklyPublicPositions} from './lib/club-archive.mjs';
import {getClubLive} from './lib/club-live.mjs';
import {currentClub} from './lib/club-identity.mjs';
import {refreshAgendaSlot,mergeAgenda} from './lib/agenda-refresh.mjs';
import {previousWeek,refreshWeekFixtures,refreshWeekGroup,publishWeek,dailyRoster} from './lib/weekly.mjs';
import {validateEditorial,mergeNationalMinutes} from './lib/editorial-schema.mjs';
import clubAgenda from './lib/club-agenda.mjs';
import nationalMinutes from './lib/national-minutes.mjs';
import weeklySeed from './lib/weekly-seed.mjs';
import editorialSeed from './seed/editorial.json' with {type:'json'};
import reportSeed from './seed/weekly-data.json' with {type:'json'};

const VERSION='19.5.51-cf.55';
const headers={'x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'same-origin'};
const json=(value,status=200,cache='no-store')=>Response.json(value,{status,headers:{...headers,'cache-control':cache}});
const noMethod=()=>json({error:'Método no permitido'},405);
const clean=(str,max)=>typeof str==='string'?str.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g,'').trim().slice(0,max):'';
// A validated editorial seed committed to GitHub is the daily publish path. Preserve
// newer authenticated D1 edits; use the newer Git revision when the day or revision advances.
function editorialStorage(env){
 const raw=storage(env.DB,'editorial');
 return {...raw,async get(key){
  const saved=await raw.get(key);
  if(key!=='latest')return saved;
  if(!saved)return structuredClone(editorialSeed);
  const seedNewer=editorialSeed.reviewed>saved.reviewed||
    editorialSeed.reviewed===saved.reviewed&&Date.parse(editorialSeed.publishedAt||'')>Date.parse(saved.publishedAt||'');
  if(!seedNewer)return saved;
  return {...editorialSeed,nationalMinutes:mergeNationalMinutes(saved.nationalMinutes,editorialSeed.nationalMinutes)};
 }};
}
const stores=env=>({
 editorial:editorialStorage(env),
 daily:storage(env.DB,'daily'),
 weekly:storage(env.DB,'weekly'),
 live:storage(env.DB,'club-live'),
 jobs:storage(env.DB,'jobs'),
 agenda:storage(env.DB,'agenda'),
 radar:storage(env.DB,'radar'),
 positions:storage(env.DB,'positions'),
 current:storage(env.DB,'club-current')
});
async function authorized(req,env) {
  const bearer=req.headers.get('authorization')||'';
  if(!env.EDITORIAL_TOKEN||!bearer.startsWith('Bearer ')||bearer.length>400)return false;
  const enc=new TextEncoder();
  const a=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(bearer.slice(7))));
  const b=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(env.EDITORIAL_TOKEN)));
  let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
async function editorialView(s){
  const old=await s.editorial.get('latest'),generated=await s.agenda.get('current'),tracked=dailyRoster(old),daily=await getDaily(s.daily,tracked);
  return {...old,clubAgenda:mergeAgenda(old?.clubAgenda??clubAgenda,generated,Date.now(),{clubs:old?.clubs||{},profiles:daily.profiles,tracked}),nationalMinutes:mergeNationalMinutes(nationalMinutes,old?.nationalMinutes)};
}
async function editorial(req,env,s) {
  const old=await s.editorial.get('latest');
  if(req.method==='GET')return json(await editorialView(s),200,'public, max-age=60');
  if(req.method!=='PUT')return noMethod();
  if(!await authorized(req,env))return json({error:'No autorizado'},401);
  if(Number(req.headers.get('content-length')||0)>800000)return json({error:'Informe demasiado grande'},413);
  const raw=await req.text();if(raw.length>800000)return json({error:'Informe demasiado grande'},413);
  let doc;try{doc=JSON.parse(raw)}catch{return json({error:'JSON inválido'},400)}
  if(!validateEditorial(doc))return json({error:'Informe editorial incompleto o inválido'},400);
  if(old?.reviewed>doc.reviewed)return json({error:'Ya existe un informe más reciente'},409);
  const next={...doc,clubAgenda:doc.clubAgenda??old?.clubAgenda??clubAgenda,nationalMinutes:mergeNationalMinutes(nationalMinutes,old?.nationalMinutes,doc.nationalMinutes),publishedAt:new Date().toISOString()};
  await s.editorial.setJSON('latest',next);
  return json({ok:true,reviewed:next.reviewed,publishedAt:next.publishedAt,news:doc.news.length,activity:doc.activity.length,availability:Object.keys(doc.availability).length});
}
async function chat(req,env,url){
  const room=url.searchParams.get('team');
  if(room!=='ARG'){
    if(!/^[A-Z]{3}$/.test(room||'')||room==='TBD')return json({error:'Selección inválida'},400);
    const editorial=await editorialStorage(env).get('latest');
    // Public rooms belong only to configured opponents, never arbitrary rooms.
    if(!Object.values(editorial.matches||{}).some(f=>f.op===room))return json({error:'Rival no incorporado'},400);
  }
  if(req.method==='GET'){
    const since=Math.min(Date.now(),Math.max(0,Number(url.searchParams.get('since'))||0));
    const {results}=await env.DB.prepare('SELECT id,author,text,at FROM chat_messages WHERE room=? AND at>=? ORDER BY at DESC LIMIT 200').bind(room,since).all();
    return json({messages:results.reverse()});
  }
  if(req.method!=='POST')return noMethod();
  if(req.headers.get('origin')&&req.headers.get('origin')!==url.origin)return json({error:'Origen no permitido'},403);
  if(Number(req.headers.get('content-length')||0)>4096)return json({error:'Mensaje demasiado largo'},413);
  const raw=await req.text();if(raw.length>4096)return json({error:'Mensaje demasiado largo'},413);
  let doc;try{doc=JSON.parse(raw)}catch{return json({error:'Formato inválido'},400)}
  const author=clean(doc?.author,40),text=clean(doc?.text,500);
  if(!author||!text)return json({error:'Escribí un nombre y un comentario.'},400);
  const at=Date.now(),id=crypto.randomUUID();
  const ip=req.headers.get('CF-Connecting-IP')||'unknown';
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ip))),b=>b.toString(16).padStart(2,'0')).join('').slice(0,24);
  const rateKey=Math.floor(at/5000)+':'+digest;
  const result=await env.DB.prepare('INSERT OR IGNORE INTO chat_messages(id,author,text,at,rate_key,room) VALUES(?,?,?,?,?,?)').bind(id,author,text,at,rateKey,room).run();
  if(!result.meta?.changes)return json({error:'Esperá unos segundos antes de escribir otro mensaje.'},429);
  return json({messages:[{id,author,text,at}]},201);
}
async function weekly(env) {
  // The database keeps all weeks. Read the latest reports without issuing one D1 query per week.
  const {results}=await env.DB.prepare("SELECT value FROM kv WHERE namespace='weekly' AND key LIKE 'report/%' ORDER BY key DESC LIMIT 240").all();
  const map=new Map([...weeklySeed,...(reportSeed.reports||[])].map(x=>[x.start,x]));
  for(const row of results){const report=JSON.parse(row.value);if(report?.start&&Array.isArray(report.rows))map.set(report.start,report)}
  return {reports:[...map.values()].sort((a,b)=>b.start.localeCompare(a.start)),source:'AlmanacStats',publication:'Lunes 08:00 (Argentina)'};
}
// Cron is independent of frontend deploys. Each task runs in its own invocation.
// Report only validated provider data; retain the old observations if the source fails.
const CRON_DAILY='*/2 0,1 * * *';
const CRON_WEEKLY='* 9 * * 1,2';
const CRON_FIXTURES='0,3,6,9,12,15,18,21 10 * * 1,2';
const CRON_AGENDA='*/5 * * * *';
const CRON_PUBLISH='0 11 * * 1,2';
async function runJob(s,name,key,run){
  const previous=await s.jobs.get(name);
  if(previous?.key===key&&previous?.ok)return previous;
  const start=Date.now();
  try{
    const result=await run();
    const status={key,ok:true,at:Date.now(),duration:Date.now()-start,
      ...(result?.part?{segment:result.part,valid:result.ok,missing:result.missing,errors:result.errors}:{}),
      ...(result?.rows?{rows:result.rows.length}:{}),
      ...(result?.checked?{days:result.checked.length}:{}),
      ...(typeof result?.matches==='number'?{archivedMatches:result.matches,archivedPlayers:result.players}:{}),
    };
    await s.jobs.setJSON(name,status);return status;
  }catch(error){
    await s.jobs.setJSON(name,{key,ok:false,at:Date.now(),error:String(error?.name||'Error').slice(0,80)});
    console.warn('Argentina 2030 scheduled update',name,error?.message);
    throw error;
  }
}
async function syncClubArchive(env,s,doc,daily,current,scheduledAt){
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Cordoba',year:'numeric',month:'2-digit',day:'2-digit'}).format(scheduledAt);
 return runJob(s,'club-archive-daily',day+'/'+(doc.publishedAt||doc.reviewed||''),async()=>{
  const initialized=await s.jobs.get('club-archive-backfill');
  if(!initialized?.ok){
   for(const r of (await weekly(env)).reports)await archiveReport(env.DB,r);
   await s.jobs.setJSON('club-archive-backfill',{ok:true,at:Date.now()});
  }
  return archiveCached(env.DB,doc,daily,current,await s.current.get('profiles'),scheduledAt.getTime());
 });
}
export async function scheduled(controller,env){
  const scheduledAt=new Date(controller.scheduledTime),minute=scheduledAt.getUTCMinutes(),hour=scheduledAt.getUTCHours();
  const today=scheduledAt.toISOString().slice(0,10),s=stores(env);
  if(controller.cron===CRON_DAILY){
    const index=hour*30+Math.floor(minute/2);
    const group=index<14?0:index<28?1:index<40?2:3;
    if(index<54){const offset=[0,14,28,40][group],part=PARTS[group];return runJob(s,'daily/'+part+'/'+(index-offset),today,async()=>refreshPart(part,s.daily,{playerSlot:index-offset,tracked:dailyRoster(await s.editorial.get('latest')),onProfile:(p,d,slug,now)=>archiveProfile(env.DB,p,d,slug,now)}))}
  }
  if(controller.cron===CRON_WEEKLY){
    const i=Math.floor(minute/15),slot=minute%15;
    return runJob(s,'weekly/group-'+i+'/'+slot,today,()=>refreshWeekGroup(i,s.weekly,s.editorial,{playerSlot:slot}));
  }
  if(controller.cron===CRON_FIXTURES){const slot=minute/3;return runJob(s,'weekly/fixtures/'+slot,today,()=>refreshWeekFixtures(s.weekly,{daySlot:slot}));}
  if(controller.cron===CRON_AGENDA){
    // Interleave the original agenda/radar jobs with continuous match polling.
    if(minute%10===5)return runJob(s,'club-current',scheduledAt.toISOString().slice(0,16),async()=>{const doc=await s.editorial.get('latest'),tracked=dailyRoster(doc),daily=await getDaily(s.daily,tracked);const result=await refreshClubCurrent(s.current,doc,daily,tracked,{now:controller.scheduledTime,onMatches:(rows,now)=>archiveMatchRows(env.DB,rows,now)});await syncClubArchive(env,s,doc,daily,result,scheduledAt);return result});
    const agendaSlot=(hour-2)*6+minute/10;
    if(hour>=2&&agendaSlot>=0&&agendaSlot<8)return runJob(s,'agenda/'+agendaSlot,today,async()=>{const doc=await s.editorial.get('latest'),tracked=dailyRoster(doc);return refreshAgendaSlot(agendaSlot,s.agenda,async()=>(await getDaily(s.daily,tracked)).profiles,{tracked,clubs:doc.clubs||{},now:controller.scheduledTime})});
    const index=(hour-3)*6+minute/10-2;
    if(index>=0&&index<=30)return runJob(s,'radar/'+index,today,async()=>refreshRadarSlot(index,s.radar,{now:controller.scheduledTime,tracked:index===0?(await getDaily(s.daily,dailyRoster(await s.editorial.get('latest')))).profiles:{}}));
    if(hour>=8&&minute===0)return runJob(s,'agenda-today',scheduledAt.toISOString().slice(0,13),async()=>{const doc=await s.editorial.get('latest'),tracked=dailyRoster(doc);return refreshAgendaSlot(0,s.agenda,async()=>(await getDaily(s.daily,tracked)).profiles,{tracked,clubs:doc.clubs||{},now:controller.scheduledTime})});
    if(hour>=8&&!(hour>=9&&hour<=11&&[1,2].includes(scheduledAt.getUTCDay())))return runJob(s,'rival-profiles',scheduledAt.toISOString().slice(0,16),async()=>refreshRivalProfile(s.current,await s.editorial.get('latest'),{now:controller.scheduledTime,onProfile:(p,d,slug,now)=>archiveProfile(env.DB,p,d,slug,now)}));
    // SportsAPI Pro job deliberately disabled: public-map editorial review only.
  }
  if(controller.cron===CRON_PUBLISH)return runJob(s,'weekly/publish',today,async()=>{const report=await publishWeek(s.weekly,s.editorial,{maxDetails:4});await archiveReport(env.DB,report);return report});
}

async function readRadar(env,s){
  const {results}=await env.DB.prepare("SELECT value FROM kv WHERE namespace='radar' AND key LIKE 'player/%' ORDER BY updated_ms DESC LIMIT 250").all();
  return radarView(results.map(r=>JSON.parse(r.value)),await s.radar.get('status'));
}
export default {
  async scheduled(controller,env,ctx){ctx.waitUntil(scheduled(controller,env));},
  async fetch(req,env,ctx){
    const url=new URL(req.url),path=url.pathname.replace(/^\/\.netlify\/functions\//,'/api/');
    if(!path.startsWith('/api/'))return env.ASSETS.fetch(req);
    const name=path.slice(5);
    if(!env.DB)return json({error:'Base D1 no configurada'},503);
    const s=stores(env);
    try{
      if(name==='health'){
        if(req.method!=='GET')return noMethod();
        await env.DB.prepare('SELECT 1 AS ok FROM kv LIMIT 1').all();
        return json({ok:true,version:VERSION,storage:'D1',scheduled:true});
      }
      if(name==='editorial')return await editorial(req,env,s);
      if(name==='chat')return await chat(req,env,url);
      if(req.method!=='GET')return noMethod();
      if(name==='daily-data')return json(await getDaily(s.daily,dailyRoster(await s.editorial.get('latest'))),200,'public,max-age=180');
      if(name==='club-current'){const doc=await s.editorial.get('latest');return json(await currentView(s.current,doc,await getDaily(s.daily,dailyRoster(doc))),200,'public,max-age=60');}
      if(name==='radar')return json(await readRadar(env,s),200,'public,max-age=300');
      if(name==='club-positions'){
        const id=url.searchParams.get('id')||'';
        if(!/^[a-z0-9_áéíóúñ-]{1,150}$/i.test(id))return json({error:'Jugador inválido'},400);
        const rows=await s.positions.get('player/'+id)||[];
        return json({rows,status:{...await positionStatus(s.positions,false),mode:'editorial'}},200,'public,max-age=300');
      }
      if(name==='club-weekly'){const team=url.searchParams.get('team')||'ARG',week=url.searchParams.get('week')||'';if(!/^[A-Z]{3}$/.test(team)||week&&!/^\d{4}-\d{2}-\d{2}$/.test(week))return json({error:'Selección o semana inválida'},400);const doc=await s.editorial.get('latest');const data=await archiveView(env.DB,doc,team,week,Date.now(),{getCaches:async()=>({daily:await getDaily(s.daily,dailyRoster(doc)),current:await s.current.get('current'),profiles:await s.current.get('profiles')}),legacy:async()=>(await weekly(env)).reports});if(team==='ARG'){try{data.report.positions=await weeklyPublicPositions(env.DB,data.report)}catch{data.report.positions={}}}return json(data,200,'public,max-age=120');}
      if(name==='weekly-data')return json(await weekly(env),200,'public,max-age=120');
      if(name==='club-live'){
        // Lock each minute to avoid duplicate provider calls from several viewers.
        const now=Date.now(),minute=Math.floor(now/60000)*60000;
        const cached=await s.live.get('current');
        if(cached?.checkedAt&&Date.now()-cached.checkedAt<60000)return json(cached,200,'public,max-age=30');
        const lease=await env.DB.prepare("INSERT INTO kv(namespace,key,value,updated_ms) VALUES('jobs','live','{}',?) ON CONFLICT(namespace,key) DO UPDATE SET updated_ms=excluded.updated_ms WHERE kv.updated_ms<excluded.updated_ms").bind(minute).run();
        if(!lease.meta?.changes)return json(cached||{matches:{},online:false,checkedAt:Date.now()},200,'no-store');
        const doc=await editorialView(s),own=dailyRoster(doc),daily=await getDaily(s.daily,own),profiles=(await s.current.get('profiles'))?.players||{};
        const tracked=Object.fromEntries([...own.map(p=>({...p,key:p.id,op:'ARG',club:currentClub(p.id,doc.clubs,daily.profiles,now)})),...rivalRoster(doc,now).map(p=>({...p,club:profiles[p.key]?.club||p.club}))].filter(p=>p.club).map(p=>[p.key,p]));
        const result=await getClubLive(s.live,{get:()=>doc},{now,tracked});
        return json(result,200,'public,max-age=30');
      }
      if(name==='status'){
        // Exposes task timestamps, not secret keys or personal messages.
        const daily=await getDaily(s.daily,dailyRoster(await s.editorial.get('latest'))),agenda=await s.agenda.get('current'),publish=await s.jobs.get('weekly/publish'),current=await s.current.get('current'),profiles=await s.current.get('profiles'),archive=await s.jobs.get('club-archive-daily');
        return json({version:VERSION,now:new Date().toISOString(),daily:{lastAttempt:daily.lastAttempt,lastVerified:daily.lastVerified,total:daily.total,parts:daily.parts},agendaChecked:agenda?.checkedAt||null,weekly:publish,clubCurrent:{checkedAt:current?.checkedAt||null,lastVerified:current?.lastVerified||null,online:current?.online??null,rivalProfilesCheckedAt:profiles?.checkedAt||null},clubArchive:archive,radar:(await s.radar.get('status'))?.attemptedAt||null,positions:{...await positionStatus(s.positions,false),mode:'editorial'}});
      }
      return json({error:'No encontrado'},404);
    }catch(error){console.warn('Argentina 2030 API',name,error?.name);return json({error:'Servicio temporalmente no disponible'},503)}
  }
};
