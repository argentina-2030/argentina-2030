// No key required. Cached, bounded background polling; the game remains usable without the source.
import seed from '../seed/rival-roster.json' with {type:'json'};
import {parseProfile,normalizeFootballPosition,identityMatches,injuryEvidence,PROVIDER,SOURCE} from './live.mjs';
import {shift} from './weekly.mjs';
import {matchFor} from './club-live.mjs';
import {currentClub,sameClub,clubKey} from './club-identity.mjs';
const API='https://api.almanacstats.com/v1';
const dayFmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Cordoba',year:'numeric',month:'2-digit',day:'2-digit'});
const localDay=t=>dayFmt.format(t);
const FINAL=new Set(['FT','AET','PEN']);
const norm=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const clubNorm=s=>norm(s).replace(/\b(fc|cf|afc|ac|as|ssc|club)\b/g,'').replace(/\s+/g,' ').trim();
const clubAlias={'bayern munich':'bayern munchen','club brujas':'brugge','atletico de madrid':'atletico madrid','inter':'inter milan','brighton':'brighton hove albion','coventry':'coventry city','lyon':'olympique lyonnais','roma':'roma','leeds':'leeds united','mainz 05':'mainz','borussia monchengladbach':'borussia m gladbach','fc copenhague':'copenhagen','sporting':'sporting cp'};
const clubEq=(p,t)=>sameClub(p.club,t)||!!(p.clubSlug&&t?.slug===p.clubSlug||p.club&&t?.name&&[clubNorm(p.club),clubAlias[clubNorm(p.club)]].some(n=>n&&[clubNorm(t.name),clubNorm(t.slug)].includes(n)));
const validClub=m=>m?.home?.name&&m?.away?.name&&m.home.national!==true&&m.away.national!==true&&m.home.slug!=='argentina'&&m.away.slug!=='argentina';
const kick=m=>Date.parse(String(m?.start_at||'').replace(' ','T').replace(/\+00$/,'Z'));
const num=(v,max)=>v!=null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=max?Number(v):null;
const matchUrl=m=>SOURCE+'/match/'+String(m.start_at).slice(0,10)+'-'+m.home.slug+'-vs-'+m.away.slug+'-'+m.mid;
const fullname=(a,b)=>norm(a)&&norm(a)===norm(b);
const initialName=(a,b)=>{const x=norm(a).split(' '),y=norm(b).split(' ');return x.length>1&&y.length>1&&x[0].length===1&&x[0]===y[0][0]&&x.slice(1).join(' ')===y.slice(1).join(' ')};
const idMatch=(p,r)=>r&&((p.verifiedSlug&&r.slug===p.verifiedSlug)||fullname(r.name,p.name));
export function rivalRoster(editorial,now=Date.now()){
 const date=localDay(now),codes=[...new Set(Object.values(editorial.matches||{}).filter(m=>m.status==='Confirmado'&&(!m.date||m.date>=shift(date,-10))).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')).map(m=>m.op))].slice(0,2);
 return [...new Set([...codes,...['USA','CAN','MEX']])].flatMap(op=>(editorial.rivalRoster?.[op]||seed[op]||[]).map(p=>({...p,op,key:op+'/'+p.id})));
}
export function rivalIdentity(p,d){
 if(!identityMatches(p,d))return false;
 const n=norm(d.nationality?.name??d.nationality);
 if(p.nationality)return n===norm(p.nationality);
 if(p.op==='USA')return ['united states','usa','united states of america','us'].includes(n);
 if(p.op==='CAN')return n==='canada';
 if(p.op==='MEX')return n==='mexico';
 return p.op==='KOR'?['south korea','korea republic','korea republic of','republic of korea','korea south'].includes(n):p.op==='JPN'?n==='japan':false;
}
export async function refreshRivalProfile(store,editorial,{now=Date.now(),fetcher=fetch,onProfile=null}={}){
 const items=rivalRoster(editorial,now),state=await store.get('profiles')||{cursor:0,players:{},checks:{}};
 if(!items.length)return state;
 const cursor=state.cursor||0,p=items[cursor%items.length],attempt=Math.floor(cursor/items.length),tries=[p.slug,p.name.split(/\s+/).slice(1).concat(p.name.split(/\s+/)[0]).join('-').toLowerCase()].filter(Boolean);
 const slug=state.players[p.key]?.slug||tries[attempt%tries.length];let status='missing';
 try{
  const r=await fetcher(PROVIDER+encodeURIComponent(slug)+'/profile',{headers:{accept:'application/json'},signal:AbortSignal.timeout(7000)});
  if(r.ok){const d=(await r.json()).data;if(rivalIdentity(p,d)){state.players[p.key]=parseProfile(d,slug,now);status='ok';if(onProfile)await onProfile(p,d,slug,now)}else status='identity'}
  else if(r.status!==404)status='error';
 }catch{status='error'}
 state.checks[p.key]={at:now,status};state.cursor=cursor+1;state.checkedAt=now;
 // Keep tracked roster only. A new opponent automatically enters the rotation after the editorial adds its roster.
 const keys=new Set(items.map(x=>x.key));for(const k of Object.keys(state.players))if(!keys.has(k))delete state.players[k];for(const k of Object.keys(state.checks))if(!keys.has(k))delete state.checks[k];
 await store.setJSON('profiles',state);return state;
}
export function playersForMatch(detail,tracked){
 if(!validClub(detail)||!FINAL.has(detail.status)||!Number.isInteger(detail.mid)||!Number.isFinite(kick(detail)))return [];
 const date=localDay(kick(detail)),url=matchUrl(detail),rows=[];
 for(const p of tracked){
  const sides=['home','away'].filter(side=>clubEq(p,detail[side]));
  if(sides.length!==1)continue;
  const side=sides[0],other=side==='home'?'away':'home',matches=(detail['lineup_'+side]||[]).filter(r=>idMatch(p,r));
  const injury=(detail.injuries||[]).filter(r=>r.side===side&&/injur/i.test(r.reason||'')&&(fullname(r.player,p.name)||initialName(r.player,p.name)));
  const row={key:p.key,op:p.op,id:p.id,name:p.name,priority:p.priority,club:detail[side].name,updatedAt:0};
  if(matches.length===1){
   const stats=matches[0],min=num(stats.minutes,130);
   if(min!=null){row.match={mid:detail.mid,date,clubMatch:true,club:detail[side].name,opponent:detail[other].name,competition:typeof detail.league==='string'?detail.league:detail.league?.name||'',min,position:min>0?normalizeFootballPosition(stats.position??stats.pos):null,goals:num(stats.goals,20),assists:num(stats.assists,20),rating:num(stats.rating,10)>0?num(stats.rating,10):null,source:'AlmanacStats',url}}
  }
  if(injury.length===1&&!(row.match?.min>0))row.availability={status:'duda',date,title:'Lesión informada',body:'La ficha de este partido lo registra como lesionado. No indica una fecha de regreso confirmada.',source:'AlmanacStats',url};
  if(row.match||row.availability)rows.push(row);
 }
 return rows;
}
export function mergeObservation(previous,row,now){
 const next={...previous,club:row.club||previous?.club,updatedAt:now,matches:[...(previous?.matches||[])]};
 if(row.match){const old=next.matches.find(m=>m.mid===row.match.mid)||{};const m={...old,...Object.fromEntries(Object.entries(row.match).filter(([,v])=>v!=null))};next.matches=[m,...next.matches.filter(x=>x.mid!==m.mid)].sort((a,b)=>b.date.localeCompare(a.date)||b.mid-a.mid).slice(0,8);}
 if(row.availability&&(!next.availability||row.availability.date>=next.availability.date))next.availability=row.availability;
 if(row.match?.min>0&&next.availability&&row.match.date>next.availability.date)delete next.availability;
 return next;
}
export async function refreshClubCurrent(store,editorial,daily,trackedRoster,{now=Date.now(),fetcher=fetch,pause=ms=>new Promise(r=>setTimeout(r,ms)),onMatches=null}={}){
 const saved=await store.get('current')||{arg:{},rivals:{},queue:{},checkedAt:0,lastVerified:0};
 const ps=await store.get('profiles')||{players:{}};
 const arg=trackedRoster.map(p=>{const f=daily.profiles?.[p.id],club=currentClub(p.id,editorial.clubs,daily.profiles,now);return {...p,key:p.id,club,clubSlug:sameClub(club,f?.club)?f?.clubSlug:null,verifiedSlug:f?.slug}});
 const rivals=rivalRoster(editorial,now).map(p=>{const f=ps.players[p.key];return {...p,club:f?.club||p.club,clubSlug:f?.clubSlug,verifiedSlug:f?.slug}});
 const tracked=[...arg,...rivals];
 // Index clubs once: large fixture lists must remain cheap on the free Worker.
 const clubSlugs=new Set(),clubNames=new Set(),canonicalClubs=new Set(tracked.map(p=>clubKey(p.club)).filter(Boolean));
 for(const p of tracked){if(p.clubSlug)clubSlugs.add(p.clubSlug);if(p.club){const n=clubNorm(p.club);clubNames.add(n);if(clubAlias[n])clubNames.add(clubAlias[n])}}
 const hasTrackedClub=t=>canonicalClubs.has(clubKey(t))||clubSlugs.has(t.slug)||clubNames.has(clubNorm(t.name))||clubNames.has(clubNorm(t.slug));
 const local=localDay(now),yesterday=shift(local,-1);
 const out={...saved,arg:{...saved.arg},rivals:{...saved.rivals},queue:{...saved.queue},checkedAt:now,online:true};
 const observations=[];let requests=0;const read=async path=>{if(requests++)await pause(1200);const r=await fetcher(API+path,{headers:{accept:'application/json'},signal:AbortSignal.timeout(6500)});if(!r.ok)throw Error('Club HTTP '+r.status);return (await r.json()).data};
 try{
  const utc=new Date(now),date=utc.getUTCHours()<3&&utc.getUTCMinutes()%20===5?shift(utc.toISOString().slice(0,10),-1):utc.toISOString().slice(0,10);
  const list=await read('/matches?date='+date+'&limit=200&prio=1');if(!Array.isArray(list))throw Error('Lista no disponible');
  const manual=(editorial.clubAgenda||[]).filter(m=>m.date>=yesterday&&m.date<=local);
  const linked=new Set(manual.map(m=>matchFor(m,list,editorial.clubs||{})?.mid).filter(Boolean));
  for(const m of list){if(!validClub(m)||!Number.isInteger(m.mid)||!Number.isFinite(kick(m))||kick(m)>now+2*3600000||kick(m)<now-36*3600000)continue;
    if(!linked.has(m.mid)&&!hasTrackedClub(m.home)&&!hasTrackedClub(m.away))continue;
    const old=out.queue[m.mid]||{};out.queue[m.mid]={...old,kick:kick(m),final:FINAL.has(m.status),lastSeen:now};
  }
  // Continue watching yesterday's queued matches; re-read incomplete or initially delayed final statistics.
  for(const [id,q] of Object.entries(out.queue))if(q.kick<now-36*3600000)delete out.queue[id];
  const pending=Object.entries(out.queue).filter(([,q])=>(q.final||now-q.kick>=105*60000)&&(!q.checked||now-q.checked>=((q.complete?90:15)*60000))&&(!q.complete||now-q.kick<6*3600000)).sort((a,b)=>Number(!!a[1].checked)-Number(!!b[1].checked)||(a[1].checked||0)-(b[1].checked||0)||b[1].kick-a[1].kick).slice(0,3);
  for(const [id,q] of pending){
   try{const d=await read('/match/'+id);if(d?.mid!==Number(id)||!validClub(d))continue;
    q.checked=now;if(!FINAL.has(d.status))continue;q.final=true;
    const rows=playersForMatch(d,tracked);q.complete=rows.some(r=>r.match?.min>0&&r.match?.rating!=null);
    for(const r of rows){let dest=r.op?(out.rivals[r.op]??={}):out.arg;dest[r.id]=mergeObservation(dest[r.id],r,now);}
    if(rows.length){out.lastVerified=now;observations.push(...rows)}
   }catch{out.online=false;break}
  }
 }catch{out.online=false}
 const active=new Set(rivals.map(p=>p.op));for(const c of Object.keys(out.rivals))if(!active.has(c))delete out.rivals[c];
 await store.setJSON('current',out);if(onMatches&&observations.length)await onMatches(observations,now);return out;
}
export async function currentView(store,editorial,daily,now=Date.now()){
 const current=await store.get('current')||{arg:{},rivals:{},checkedAt:0,lastVerified:0,online:null},profiles=await store.get('profiles')||{players:{},checks:{}},arg={...current.arg},rivals={};
 for(const [id,f] of Object.entries(daily.profiles||{})){if(f.availability){const p=arg[id]||{},played=(p.matches||[]).some(m=>m.min>0&&m.date>f.availability.date);if(!played&&(!p.availability||f.availability.date>p.availability.date))arg[id]={...p,availability:f.availability}}}
 for(const p of rivalRoster(editorial,now)){
  const f=profiles.players[p.key],e=current.rivals?.[p.op]?.[p.id]||{},matches=new Map((f?.matches||[]).filter(m=>m.clubMatch).map(m=>[localDay(Date.parse(m.date)),{...m,date:localDay(Date.parse(m.date))}]));
  for(const m of e.matches||[]){const old=matches.get(m.date)||{};matches.set(m.date,{...old,...Object.fromEntries(Object.entries(m).filter(([,v])=>v!=null))})}
  const manual=(editorial.rivalClubEvidence||[]).filter(q=>q.op===p.op&&q.id===p.id);
  for(const q of manual)for(const m of q.matches||[]){const old=matches.get(m.date)||{};matches.set(m.date,{...old,...m,clubMatch:true,position:m.min>0?normalizeFootballPosition(m.position)||old.position||null:null})}
  const rows=[...matches.values()].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8);
  let availability=[f?.availability,e.availability,...manual.map(q=>q.availability)].filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date))[0]||null;
  if(availability&&rows.some(m=>m.min>0&&m.date>availability.date))availability=null;
  (rivals[p.op]??=[]).push({id:p.id,name:p.name,club:e.updatedAt>(f?.updated||0)?e.club:f?.club||p.club,watch:!!p.watch,group:p.group||null,position:normalizeFootballPosition(p.position)||f?.position||null,dob:f?.dob||null,height:f?.height??null,foot:f?.foot||null,matches:rows,availability,checkedAt:profiles.checks[p.key]?.at||0,verifiedAt:Math.max(f?.updated||0,e.updatedAt||0,...manual.map(q=>Date.parse(q.date)||0))});
 }
 return {checkedAt:current.checkedAt,lastVerified:current.lastVerified,online:current.online,profileCheckedAt:profiles.checkedAt||0,arg,rivals};
}
