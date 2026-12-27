// Week-by-week historical club minutes. A missing match is never recorded as zero.
// D1 keys retain each player's club day across cache rotation and future opponent changes.
import {clubMatchContext,SOURCE} from './live.mjs';
import {weeklyRoster,shift} from './weekly.mjs';
import {rivalRoster} from './club-current.mjs';
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Cordoba',year:'numeric',month:'2-digit',day:'2-digit'});
const localDay=t=>fmt.format(t);
const dayRE=/^\d{4}-\d{2}-\d{2}$/;
const teamRE=/^[A-Z]{3}$/;
const idRE=/^[\p{L}\p{N}_-]{1,100}$/u;
const str=(v,n=160)=>typeof v==='string'?v.slice(0,n):'';
const num=(v,max=130)=>v!==null&&v!==undefined&&v!==''&&Number.isInteger(Number(v))&&Number(v)>=0&&Number(v)<=max?Number(v):null;
const rating=v=>v!=null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>0&&Number(v)<=10?Number(v):null;
const dateTime=v=>Date.parse(String(v||'').replace(' ','T').replace(/\+00$/,'Z'));
const dayOf=v=>dayRE.test(String(v))?String(v):Number.isFinite(dateTime(v))?localDay(dateTime(v)):'';
export function monday(day){const n=Date.parse(day+'T12:00:00Z');return Number.isFinite(n)?shift(day,-((new Date(n).getUTCDay()+6)%7)):''}
const weekOf=t=>monday(localDay(t));
function identity(p){return {team:p.op||p.team||'ARG',id:p.id,name:str(p.name||p.id),club:str(p.club),priority:!!p.priority}}
export function appearance(p,m,{rank=2,now=Date.now()}={}){
 const q=identity(p),day=dayOf(m.date),min=num(m.minutes??m.min);
 if(!teamRE.test(q.team)||!idRE.test(q.id||'')||!dayRE.test(day)||day>localDay(now)||day<'2026-07-20'||min==null||!m.club||!m.opponent||!/^https:\/\//.test(m.url||'')||/^(argentina|selecci[oó]n)$/i.test(m.club))return null;
 return {...q,week:monday(day),day,club:str(m.club),opponent:str(m.opponent),competition:str(m.competition||'Club'),minutes:min,goals:num(m.goals,20),assists:num(m.assists,20),yellow:num(m.yellow,10),red:num(m.red,2),rating:rating(m.rating),mid:num(m.mid,2e9),source:str(m.source||'AlmanacStats',80),url:str(m.url,700),rank,observedAt:now};
}
function snapshot(p,week,now,injuries=[]){const q=identity(p);return {...q,week,checkedAt:now,injuries}}
const rosterSQL=`INSERT INTO club_week_roster(team,week,player,name,club,priority,injuries,checked_at)
SELECT json_extract(value,'$.team'),json_extract(value,'$.week'),json_extract(value,'$.id'),json_extract(value,'$.name'),COALESCE(json_extract(value,'$.club'),''),json_extract(value,'$.priority'),COALESCE(json_extract(value,'$.injuries'),'[]'),json_extract(value,'$.checkedAt') FROM json_each(?)
WHERE json_extract(value,'$.id') IS NOT NULL
ON CONFLICT(team,week,player) DO UPDATE SET name=excluded.name,
 club=CASE WHEN excluded.checked_at>=checked_at AND excluded.club<>'' THEN excluded.club ELSE club END,
 priority=MAX(priority,excluded.priority),
 injuries=CASE WHEN excluded.injuries<>'[]' THEN excluded.injuries ELSE injuries END,
 checked_at=MAX(checked_at,excluded.checked_at)
WHERE excluded.checked_at>checked_at OR excluded.priority>priority OR (excluded.injuries<>'[]' AND excluded.injuries<>injuries)`;
const matchSQL=`INSERT INTO club_minutes(team,player,week,day,name,club,opponent,competition,minutes,goals,assists,yellow,red,rating,mid,source,url,rank,observed_at)
SELECT json_extract(value,'$.team'),json_extract(value,'$.id'),json_extract(value,'$.week'),json_extract(value,'$.day'),json_extract(value,'$.name'),json_extract(value,'$.club'),json_extract(value,'$.opponent'),json_extract(value,'$.competition'),json_extract(value,'$.minutes'),json_extract(value,'$.goals'),json_extract(value,'$.assists'),json_extract(value,'$.yellow'),json_extract(value,'$.red'),json_extract(value,'$.rating'),json_extract(value,'$.mid'),json_extract(value,'$.source'),json_extract(value,'$.url'),json_extract(value,'$.rank'),json_extract(value,'$.observedAt') FROM json_each(?)
WHERE json_extract(value,'$.id') IS NOT NULL
ON CONFLICT(team,player,day) DO UPDATE SET
 name=excluded.name,club=excluded.club,opponent=excluded.opponent,competition=excluded.competition,minutes=excluded.minutes,
 goals=COALESCE(excluded.goals,goals),assists=COALESCE(excluded.assists,assists),yellow=COALESCE(excluded.yellow,yellow),red=COALESCE(excluded.red,red),rating=COALESCE(excluded.rating,rating),mid=COALESCE(excluded.mid,mid),source=excluded.source,url=excluded.url,rank=excluded.rank,observed_at=excluded.observed_at
WHERE excluded.rank>rank OR (excluded.rank=rank AND excluded.observed_at>=observed_at AND (excluded.minutes<>minutes OR excluded.club<>club OR excluded.opponent<>opponent OR excluded.goals IS NOT goals OR excluded.assists IS NOT assists OR excluded.yellow IS NOT yellow OR excluded.red IS NOT red OR excluded.rating IS NOT rating OR excluded.mid IS NOT mid))`;
export async function writeArchive(db,matches=[],roster=[]){
 const valid=matches.filter(Boolean),snap=new Map();
 for(const m of valid)snap.set(m.team+'/'+m.week+'/'+m.id,snapshot(m,m.week,m.observedAt));
 for(const p of roster)snap.set(p.team+'/'+p.week+'/'+p.id,p);
 // SQL bulk writes in bounded batches; safe across parallel cron invocations, never delete history.
 const bulk=async(sql,rows)=>{for(let i=0;i<rows.length;i+=100)await db.prepare(sql).bind(JSON.stringify(rows.slice(i,i+100))).run()};
 await bulk(rosterSQL,[...snap.values()]);
 await bulk(matchSQL,valid);
 return {matches:valid.length,players:snap.size};
}
export async function archiveProfile(db,p,d,slug,now=Date.now()){
 const matches=[];
 for(const m of Array.isArray(d.form)?d.form:[]){
  if(!clubMatchContext(m,d.club)||m.hs==null||m.as==null||!Number.isFinite(dateTime(m.date))||dateTime(m.date)>now)continue;
  const own=m[m.side],other=m[m.side==='home'?'away':'home'];
  matches.push(appearance(p,{...m,club:own.name,opponent:other.name,competition:typeof m.league==='string'?m.league:m.league?.name,source:'AlmanacStats',url:m.mid&&own.slug&&other.slug?SOURCE+'/match/'+String(m.date).slice(0,10)+'-'+m.home.slug+'-vs-'+m.away.slug+'-'+m.mid:SOURCE+'/player/'+encodeURIComponent(slug)},{rank:1,now}));
 }
 return writeArchive(db,matches,[snapshot({...p,club:d.club?.name||p.club},weekOf(now),now)]);
}
export async function archiveMatchRows(db,rows,now){
 const matches=[],roster=[];
 for(const r of rows){
  if(r.match)matches.push(appearance(r,r.match,{rank:2,now}));
  if(r.availability&&dayRE.test(r.availability.date)&&/^https:\/\//.test(r.availability.url||''))roster.push(snapshot(r,monday(r.availability.date),now,[{start:r.availability.date,description:r.availability.title,url:r.availability.url,source:r.availability.source}]));
 }
 return writeArchive(db,matches,roster);
}
export async function archiveReport(db,report){
 if(!report?.rows||!dayRE.test(report.start))return;
 const now=report.generatedAt||Date.now(),matches=[],roster=[];
 for(const p of report.rows){
  roster.push(snapshot(p,report.start,p.checkedAt||now,p.injuries||[]));
  for(const m of p.matches||[])matches.push(appearance(p,m,{rank:m.source==='AlmanacStats'?2:3,now}));
 }
 return writeArchive(db,matches,roster);
}
export function cachedRecords(doc,daily,current,profiles,now=Date.now()){
 const arg=weeklyRoster(doc),rivals=rivalRoster(doc,now),all=[...arg,...rivals],pmap=new Map(all.map(p=>[(p.op||'ARG')+'/'+p.id,p])),matches=[],roster=[],week=weekOf(now);
 for(const p of all){
  const f=p.op?profiles?.players?.[p.key]:daily.profiles?.[p.id],c=p.op?current?.rivals?.[p.op]?.[p.id]:current?.arg?.[p.id];
  const person={...p,club:c?.club||f?.club||doc.clubs?.[p.id]||p.club};
  const n=c?.availability||f?.availability;
  roster.push(snapshot(person,week,now,n?.date&&monday(n.date)===week?[{start:n.date,description:n.title,url:n.url,source:n.source}]:[]));
  for(const m of f?.matches||[])if(m.clubMatch===true)matches.push(appearance(person,{...m,source:'AlmanacStats',url:SOURCE+'/player/'+encodeURIComponent(f.slug)},{rank:1,now:f.updated||now}));
  for(const m of c?.matches||[])if(m.clubMatch===true)matches.push(appearance(person,m,{rank:2,now:c.updatedAt||now}));
 }
 const edited=Date.parse(doc.publishedAt)||now;
 for(const m of doc.activity||[]){const p=pmap.get('ARG/'+m.player);if(!p||!['jugado','sin minutos'].includes(m.status)||!m.club)continue;matches.push(appearance(p,{...m,minutes:m.status==='sin minutos'?0:m.minutes},{rank:3,now:edited}));}
 for(const q of doc.rivalClubEvidence||[]){
  const p=pmap.get(q.op+'/'+q.id)||doc.rivalRoster?.[q.op]?.find(x=>x.id===q.id);if(!p)continue;
  for(const m of q.matches||[])matches.push(appearance({...p,op:q.op},m,{rank:3,now:edited}));
  if(q.availability?.date&&dayRE.test(q.availability.date))roster.push(snapshot({...p,op:q.op},monday(q.availability.date),edited,[{start:q.availability.date,description:q.availability.title,url:q.availability.url,source:q.availability.source}]));
 }
 return {matches:matches.filter(Boolean),roster};
}
export async function archiveCached(db,doc,daily,current,profiles,now){const data=cachedRecords(doc,daily,current,profiles,now);return writeArchive(db,data.matches,data.roster)}
const historySQL=`SELECT r.week,r.player,r.name,r.club,r.priority,COALESCE(m.pj,0) pj,m.minutes,m.goals,m.assists
FROM club_week_roster r LEFT JOIN
 (SELECT week,player,SUM(minutes) minutes,SUM(CASE WHEN minutes>0 THEN 1 ELSE 0 END) pj,SUM(goals) goals,SUM(assists) assists FROM club_minutes WHERE team=? GROUP BY week,player) m
 ON m.week=r.week AND m.player=r.player WHERE r.team=? ORDER BY r.week DESC,r.name`;
function rowMatch(m){return {mid:m.mid,date:m.day,club:m.club,opponent:m.opponent,competition:m.competition,minutes:m.minutes,goals:m.goals,assists:m.assists,yellow:m.yellow,red:m.red,rating:m.rating,source:m.source,url:m.url,status:m.minutes>0?'played':'zero'}}
export async function archiveView(db,doc,team,requested,now=Date.now(),fallback={}){
 const active=['ARG',...new Set(rivalRoster(doc,now).map(x=>x.op))],{results:past}=await db.prepare('SELECT DISTINCT team FROM club_week_roster ORDER BY team').all(),teams=[...new Set([...active,...past.map(x=>x.team)])];
 const {results:history}=await db.prepare(historySQL).bind(team,team).all();
 const current=weekOf(now),weeks=[...new Set([...history.map(r=>r.week),...(active.includes(team)?[current]:[])])].filter(w=>dayRE.test(w)).sort().reverse();
 // While the first scheduled archive job is pending, show verified observations already held in the published seed/cache.
 const cache=history.length?{}:fallback.getCaches?await fallback.getCaches():fallback;
 const preview=cachedRecords(doc,cache.daily||{profiles:{}},cache.current||{},cache.profiles||{},now);
 if(team==='ARG'&&!history.length&&fallback.legacy){for(const rep of await fallback.legacy())for(const p of rep.rows||[]){preview.roster.push(snapshot(p,rep.start,p.checkedAt||rep.generatedAt||now,p.injuries||[]));for(const m of p.matches||[]){const v=appearance(p,m,{rank:m.source==='AlmanacStats'?2:3,now:rep.generatedAt||now});if(v)preview.matches.push(v)}}}
 const preMatches=preview.matches.filter(m=>m.team===team),preRoster=preview.roster.filter(p=>p.team===team);
 for(const m of [...preMatches,...preRoster])if(!weeks.includes(m.week))weeks.push(m.week);
 weeks.sort().reverse();const selected=weeks.includes(requested)?requested:(weeks[0]||current);
 const {results:storedRows}=await db.prepare('SELECT * FROM club_week_roster WHERE team=? AND week=? ORDER BY priority DESC,name').bind(team,selected).all();
 const {results:storedMatches}=await db.prepare('SELECT * FROM club_minutes WHERE team=? AND week=? ORDER BY day,player').bind(team,selected).all();
 const roster=new Map(storedRows.map(p=>[p.player,{id:p.player,name:p.name,club:p.club,priority:!!p.priority,status:'ok',matches:[],injuries:JSON.parse(p.injuries||'[]')}]));
 const matchMap=new Map(storedMatches.map(m=>[m.player+'/'+m.day,{...m}]));
 for(const p of preRoster.filter(p=>p.week===selected))if(!roster.has(p.id))roster.set(p.id,{id:p.id,name:p.name,club:p.club,priority:p.priority,status:'unavailable',matches:[],injuries:p.injuries||[]});
 for(const m of preMatches.filter(m=>m.week===selected)){const key=m.id+'/'+m.day,old=matchMap.get(key);if(!old||m.rank>old.rank||m.rank===old.rank&&m.observedAt>old.observed_at)matchMap.set(key,{...m,player:m.id,observed_at:m.observedAt});}
 for(const m of matchMap.values()){if(!roster.has(m.player))roster.set(m.player,{id:m.player,name:m.name,club:m.club,priority:!!m.priority,status:'ok',matches:[],injuries:[]});const p=roster.get(m.player);p.matches.push(rowMatch(m));p.status='ok'}
 // Overlay selected-week live preview into the cumulative matrix, using the identical de-duplicated rows.
 const hist=history.filter(r=>r.week!==selected);
 // A read-only preview of seed observations, before the first persist job, must not
 // omit weeks that can already be verified. Persisted weeks remain authoritative.
 const historical=new Map(hist.map(r=>[r.week+'/'+r.player,r]));
 const byPlayerWeek=new Map();
 for(const m of preMatches.filter(m=>m.week!==selected)){const key=m.week+'/'+m.id,dayKey=m.day;let q=byPlayerWeek.get(key);if(!q){q=new Map();byPlayerWeek.set(key,q)}const old=q.get(dayKey);if(!old||m.rank>old.rank||m.rank===old.rank&&m.observedAt>=old.observedAt)q.set(dayKey,m)}
 for(const p of preRoster.filter(p=>p.week!==selected)){const key=p.week+'/'+p.id;if(!historical.has(key))historical.set(key,{week:p.week,player:p.id,name:p.name,club:p.club,priority:Number(p.priority),pj:0,minutes:null,goals:null,assists:null})}
 for(const [key,days] of byPlayerWeek){const old=historical.get(key);if(old?.minutes!=null)continue;const ms=[...days.values()],p=ms[0];historical.set(key,{week:p.week,player:p.id,name:p.name,club:p.club,priority:Number(p.priority),pj:ms.filter(m=>m.minutes>0).length,minutes:ms.reduce((a,m)=>a+m.minutes,0),goals:ms.some(m=>m.goals!=null)?ms.reduce((a,m)=>a+(m.goals||0),0):null,assists:ms.some(m=>m.assists!=null)?ms.reduce((a,m)=>a+(m.assists||0),0):null})}
 hist.length=0;hist.push(...historical.values());
 const rows=[...roster.values()].sort((a,b)=>Number(b.priority)-Number(a.priority)||a.name.localeCompare(b.name));for(const p of rows){p.matches.sort((a,b)=>a.date.localeCompare(b.date));hist.push({week:selected,player:p.id,name:p.name,club:p.club,priority:Number(p.priority),pj:p.matches.filter(m=>m.minutes>0).length,minutes:p.matches.length?p.matches.reduce((a,m)=>a+m.minutes,0):null,goals:p.matches.some(m=>m.goals!=null)?p.matches.reduce((a,m)=>a+(m.goals||0),0):null,assists:p.matches.some(m=>m.assists!=null)?p.matches.reduce((a,m)=>a+(m.assists||0),0):null})}
 return {team,teams,weeks,history:hist,report:{start:selected,end:shift(selected,6),team,rows,open:selected===current,callDate:team==='ARG'?doc.latest?.date:null},lastArchived:(await db.prepare('SELECT MAX(observed_at) last FROM club_minutes').first())?.last||0};
}

// Read the public, already verified map cache in one D1 query. Do not infer positions
// from a player's role or from a lineup, and never read private browser references.
const posTeam=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\b(fc|cf|ac|sc|ssc|afc|club|football|futbol|calcio)\b/g,' ').replace(/\s+/g,' ').trim();
export async function weeklyPublicPositions(db,report){
 const rows=report?.rows||[],byId=new Map(rows.filter(p=>idRE.test(p.id)).map(p=>[p.id,p])),out={};
 if(!byId.size)return out;
 const keys=[...byId.keys()].map(id=>'player/'+id);
 const {results}=await db.prepare("SELECT key,value FROM kv WHERE namespace='positions' AND key IN (SELECT value FROM json_each(?))").bind(JSON.stringify(keys)).all();
 for(const entry of results){
  const id=entry.key.slice(7),p=byId.get(id);if(!p)continue;
  let maps;try{maps=JSON.parse(entry.value)}catch{continue}if(!Array.isArray(maps))continue;
  const seen=new Set();
  for(const q of maps){
   if(!q||q.date<report.start||q.date>report.end||!dayRE.test(q.date)||!Number.isFinite(q.x)||!Number.isFinite(q.y)||q.x<0||q.x>100||q.y<0||q.y>100||!posTeam(q.club)||!posTeam(q.opponent))continue;
   const match=p.matches?.find(m=>m.minutes>0&&m.date===q.date&&posTeam(m.club)===posTeam(q.club)&&posTeam(m.opponent)===posTeam(q.opponent));
   if(!match)continue;const key=q.date+'|'+posTeam(q.club)+'|'+posTeam(q.opponent);if(seen.has(key))continue;seen.add(key);
   (out[id]??=[]).push({date:q.date,club:match.club,opponent:match.opponent,x:q.x,y:q.y,method:str(q.method,180),source:str(q.source,80),url:/^https:\/\//.test(q.url||'')?str(q.url,700):''});
  }
 }
 return out;
}
