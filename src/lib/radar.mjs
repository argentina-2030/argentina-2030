// Daily scouting beyond the known roster, using the documented public AlmanacStats API.
import {PROVIDER,SOURCE,parseProfile} from './live.mjs';
import roster from './weekly-roster.mjs';
import {localDay,shift} from './weekly.mjs';
const API='https://api.almanacstats.com/v1';
const final=new Set(['FT','AET','PEN']);
const number=v=>v==null||v===''||!Number.isFinite(Number(v))?null:Number(v);
const norm=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const clean=(s,max=120)=>String(s||'').trim().slice(0,max);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ts=s=>Date.parse(String(s||'').replace(' ','T').replace(/\+00$/,'Z'));
const safeSlug=s=>typeof s==='string'&&/^[a-z0-9-]{1,120}$/.test(s);
const blocked=new Set(['lionel-messi','nicolas-otamendi','angel-di-maria']);
const roleMap={goalkeeper:['GK','POR'],defender:['D','PD'],midfield:['M','PD'],midfielder:['M','PD'],attack:['F','PD'],attacker:['F','PD'],forward:['F','PD']};
const countries=/argentina|england|spain|italy|germany|france|portugal|netherlands|belgium|brazil|mexico|greece|turkey|saudi|united states|world|europe|south america/i;
const competitions=/premier.league|championship|la.liga|serie.a|bundesliga|ligue.1|primeira.liga|eredivisie|pro.league|super.lig|libertadores|sudamericana|champions.league|europa.league|primera.division|liga.profesional|liga.mx|major.league.soccer/i;
async function get(fetcher,url){
 const r=await fetcher(url,{signal:AbortSignal.timeout(5000),headers:{accept:'application/json'}});
 if(!r.ok)throw Error('AlmanacStats HTTP '+r.status);
 const d=(await r.json()).data;if(!d)throw Error('AlmanacStats missing data');return d;
}
export function noteworthy(p){
 const m=number(p.minutes),r=number(p.rating),g=number(p.goals)||0,a=number(p.assists)||0;
 return m>=45&&r>=7.5&&r<=10||m>=20&&g+a>=2;
}
export function rankFixtureList(rows,tracked,day){
 const clubs=new Set(Object.values(tracked||{}).map(p=>p.clubSlug).filter(Boolean));
 const seen=new Set(),out=[];
 for(const x of rows){
  if(!Number.isSafeInteger(x.mid)||seen.has(x.mid)||!final.has(x.status)||!Number.isFinite(ts(x.start_at))||localDay(ts(x.start_at))!==day||x.home?.national===true||x.away?.national===true||!x.home?.slug||!x.away?.slug)continue;
  const league=typeof x.league==='string'?x.league:x.league?.name||x.league?.slug||'';
  if(/women|femin|u1[789]|u2[013]|youth|reserve|amistoso selec|national team/i.test(league+' '+x.home.name+' '+x.away.name))continue;
  const country=x.league?.country||'';
  if(!countries.test(country)&&!competitions.test(league)&&!clubs.has(x.home.slug)&&!clubs.has(x.away.slug))continue;
  seen.add(x.mid);out.push({mid:x.mid,league:clean(league),day,home:x.home.slug,away:x.away.slug,tracked:clubs.has(x.home.slug)||clubs.has(x.away.slug),domestic:/argentina/i.test(country)});
 }
 // Rotate the non-priority fixtures daily; preserve national league and international coverage.
 const order=x=>((x.mid*2654435761+Number(day.replaceAll('-','')))%4294967296);
 return out.sort((a,b)=>Number(b.domestic)-Number(a.domestic)||Number(b.tracked)-Number(a.tracked)||order(a)-order(b));
}
export function verifiedCandidate(p,profile,match,side,now){
 if(!safeSlug(p.slug)||profile?.slug!==p.slug||norm(profile.nationality?.name)!=='argentina'||blocked.has(norm(p.slug))||!noteworthy(p))return null;
 if(norm(profile.name)!==norm(p.name)&&norm(profile.full_name)!==norm(p.name))return null;
 const y=Number(String(profile.dob||'').slice(0,4)),year=new Date(now).getUTCFullYear();
 if(!Number.isInteger(y)||y<year-43||y>year-15)return null;
 const own=match[side],opp=match[side==='home'?'away':'home'];
 if(!own?.slug||!opp?.slug||own.national===true||opp.national===true||!final.has(match.status)||!Number.isSafeInteger(match.mid)||!Number.isFinite(ts(match.start_at))||ts(match.start_at)>now)return null;
 const day=localDay(ts(match.start_at)),byName=roster.filter(r=>norm(r.name)===norm(profile.name)||r.slug===p.slug);
 const known=byName.filter(r=>Math.abs(r.y-y)<=1);
 if(byName.length&&!known.length)return null; // homonym, not a new candidate
 const [group,role]=roleMap[norm(profile.position)]||roleMap[norm(p.position)]||['M','PD'];
 const m={mid:match.mid,date:day,clubMatch:true,club:clean(own.name),opponent:clean(opp.name),competition:clean(match.league?.name||match.league?.slug||match.league||'Club'),min:number(p.minutes),goals:number(p.goals),assists:number(p.assists),rating:number(p.rating)>0&&number(p.rating)<=10?number(p.rating):null,url:SOURCE+'/match/'+String(match.start_at).slice(0,10)+'-'+own.slug+'-vs-'+opp.slug+'-'+match.mid};
 const f=parseProfile(profile,p.slug,now);
 return {id:known[0]?.id||'radar-'+p.slug,name:clean(profile.name,80),y,group,role,slug:p.slug,club:clean(profile.club?.name||own.name),nationality:'Argentina',lastSeen:day,match:m,profile:f};
}
export function mergeRadar(before,entry){
 const map=new Map((before?.matches||[]).map(m=>[m.mid,m]));map.set(entry.match.mid,entry.match);
 const latest=[...map.values()].sort((a,b)=>b.date.localeCompare(a.date)||b.mid-a.mid).slice(0,20);
 return {...entry,lastSeen:latest[0].date,matches:latest};
}
export async function refreshRadarSlot(slot,store,{now=Date.now(),fetcher=fetch,pause=sleep,tracked={}}={}){
 const day=localDay(now-6*3600000),today=localDay(now),key='queue/'+today;
 let queue=await store.get(key);
 // Scan two UTC dates that intersect the previous Argentine day.
 if(slot===0||!queue){
  const days=[day,shift(day,1)],all=[];let checked=0;
  for(const [i,d] of days.entries()){if(i)await pause(1200);try{const rows=await get(fetcher,API+'/matches?date='+d+'&limit=200&prio=1');if(Array.isArray(rows)){all.push(...rows);checked++}}catch(e){console.warn('Radar schedule',e.message)}}
  if(!checked)throw Error('Radar: sin calendario verificado');
  queue={day,checked,items:rankFixtureList(all,tracked,day).slice(0,30),attemptedAt:now,scanned:0,verified:0,errors:0};
  await store.setJSON(key,queue);await store.setJSON('status',queue);
  if(slot===0)return queue;
 }
 const item=queue.items[slot-1];if(!item)return queue;
 try{
  const match=await get(fetcher,API+'/match/'+item.mid);
  if(match.mid!==item.mid||!final.has(match.status)||!Number.isFinite(ts(match.start_at))||localDay(ts(match.start_at))!==queue.day)throw Error('Radar: partido no verificado');
  const knownBySlug=new Map(roster.map(p=>[p.slug,p]));const knownByName=new Map(roster.map(p=>[norm(p.name),p]));
  const candidates=['home','away'].flatMap(side=>(Array.isArray(match['lineup_'+side])?match['lineup_'+side]:[]).filter(p=>safeSlug(p.slug)&&!blocked.has(norm(p.slug))&&noteworthy(p)).map(p=>({p,side,known:knownBySlug.has(p.slug)||knownByName.has(norm(p.name))})));
  candidates.sort((a,b)=>Number(b.known)-Number(a.known)||(number(b.p.rating)||0)-(number(a.p.rating)||0)||b.p.minutes-a.p.minutes);
  // Two known and three previously unknown high performers per match, with nationality checked.
  const wanted=[...candidates.filter(x=>x.known).slice(0,2),...candidates.filter(x=>!x.known).slice(0,3)];
  for(const {p,side} of wanted){
   await pause(1200);
   try{
    let identity=await store.get('identity/'+p.slug),profile=identity?.profile;
    if(!profile||now-identity.at>7*864e5){profile=await get(fetcher,PROVIDER+encodeURIComponent(p.slug)+'/profile');await store.setJSON('identity/'+p.slug,{profile:{slug:profile.slug,name:profile.name,full_name:profile.full_name,nationality:profile.nationality,dob:profile.dob,position:profile.position,club:profile.club,form:profile.nationality?.name==='Argentina'?profile.form:[],season:profile.nationality?.name==='Argentina'?profile.season:[],stats:profile.nationality?.name==='Argentina'?profile.stats:{}},at:now});}
    const found=verifiedCandidate(p,profile,match,side,now);if(!found)continue;
    const entry=mergeRadar(await store.get('player/'+found.id),found);await store.setJSON('player/'+found.id,entry);queue.verified++;
   }catch(e){queue.errors++;console.warn('Radar profile',e.message);if(/429/.test(e.message))break}
  }
  queue.scanned++;queue.lastVerified=now;
 }catch(e){queue.errors++;console.warn('Radar match',e.message)}
 queue.attemptedAt=now;await store.setJSON(key,queue);await store.setJSON('status',queue);return queue;
}
export function radarView(entries,status,now=Date.now()){
 const players=entries.filter(x=>x?.nationality==='Argentina'&&x.id&&x.matches?.length).map(x=>({id:x.id,name:x.name,y:x.y,group:x.group,role:x.role,slug:x.slug,club:x.club,lastSeen:x.lastSeen,matches:x.matches.filter(m=>m.date<=localDay(now)).slice(0,8),profile:x.profile})).sort((a,b)=>b.lastSeen.localeCompare(a.lastSeen));
 return {source:SOURCE,players,status:status?{day:status.day,scanned:status.scanned,total:status.items?.length||0,verified:status.verified,errors:status.errors,attemptedAt:status.attemptedAt,lastVerified:status.lastVerified||null}:null};
}
