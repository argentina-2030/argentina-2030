import roster from './priority-roster.mjs';
import {SOURCE} from './live.mjs';
import {localDay,shift} from './weekly.mjs';
const API='https://api.almanacstats.com/v1';
const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Argentina/Cordoba',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const normalize=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const verifiedClub=(p,t)=>p.clubSlug&&t?.slug&&p.clubSlug===t.slug||p.club&&t?.name&&normalize(p.club)===normalize(t.name);
const parseKick=m=>Date.parse(String(m.start_at||'').replace(' ','T').replace(/\+00$/,'Z'));
const stage=s=>['FT','AET','PEN'].includes(s)?'finished':['PST','POSTPONED'].includes(s)?'postponed':['CANC','ABD','AWD','WO'].includes(s)?'cancelled':'scheduled';
export function fromFixtures(raw,profiles,now=Date.now(),trackedRoster=roster){
 const tracked=trackedRoster.filter(p=>profiles[p.id]?.status==='ok'&&now-profiles[p.id].updated<14*86400000);
 const result=[];
 for(const m of Array.isArray(raw)?raw:[]){
  const kick=parseKick(m);if(!Number.isSafeInteger(m?.mid)||!Number.isFinite(kick)||!m.home?.name||!m.away?.name||!m.home.slug||!m.away.slug||m.home.national||m.away.national||m.home.slug==='argentina'||m.away.slug==='argentina')continue;
  const trackedHere=tracked.filter(p=>verifiedClub(profiles[p.id],m.home)||verifiedClub(profiles[p.id],m.away));
  if(!trackedHere.length)continue;
  const date=localDay(kick),time=fmt.format(kick);
  const label=m.home.name+' vs. '+m.away.name+' · '+trackedHere.map(p=>p.name).join(', ');
  result.push({id:'provider-'+m.mid,date,time,label:label.slice(0,200),players:trackedHere.map(p=>p.id).slice(0,20),status:stage(m.status),source:'AlmanacStats',url:SOURCE+'/match/'+String(m.start_at).slice(0,10)+'-'+m.home.slug+'-vs-'+m.away.slug+'-'+m.mid,teams:[m.home.name,m.away.name],providerMid:m.mid,updatedAt:new Date(now).toISOString(),...(m.home.score!=null&&m.away.score!=null?{score:m.home.score+' – '+m.away.score}:{})});
 }
 return result;
}
export async function refreshAgendaSlot(daySlot,store,daily,{now=Date.now(),fetcher=fetch,tracked=roster}={}){
 const date=shift(localDay(now),daySlot),response=await fetcher(API+'/matches?date='+date+'&limit=200&prio=1',{headers:{accept:'application/json'},signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('Agenda HTTP '+response.status);
 const raw=(await response.json()).data;if(!Array.isArray(raw))throw Error('Agenda incompleta');
 const profiles=await daily(),current=await store.get('current')||{days:{}};
 const rows=fromFixtures(raw,profiles,now,tracked);
 // Keep previous observations if no qualified clubs were obtained. Never erase a confirmed source record because the feed is partial.
 const days={...current.days};
 const merged=new Map((days[date]||[]).map(m=>[m.id,m]));for(const r of rows)merged.set(r.id,r);if(merged.size)days[date]=[...merged.values()];
 for(const k of Object.keys(days))if(k<shift(localDay(now),-3)||k>shift(localDay(now),10))delete days[k];
 await store.setJSON('current',{checkedAt:now,days});
 return {rows,checkedAt:now,date};
}
export function mergeAgenda(manual,generated,now=Date.now()){
 const min=shift(localDay(now),-7),max=shift(localDay(now),10);
 const rows=(manual||[]).filter(x=>x.date>=min&&x.date<=max),extra=Object.values(generated?.days||{}).flat().filter(x=>x.date>=min&&x.date<=max);
 // Keep manually supplied entries rather than producing duplicate matches with the same players and time.
 for(const x of extra){
  const other=rows.find(m=>m.date===x.date&&Math.abs(Date.parse(m.date+'T'+m.time+'-03:00')-Date.parse(x.date+'T'+x.time+'-03:00'))<=30*60000&&m.players?.some(id=>x.players.includes(id)));
  if(!other)rows.push(x);
  else if(other.id.startsWith('club-')&&x.teams) {
    // Link the manual match to the verified provider, leaving its user-visible label intact.
    const i=rows.indexOf(other);rows[i]={...other,teams:x.teams,providerMid:x.providerMid,url:x.url,updatedAt:x.updatedAt,...(x.status==='finished'||x.status==='postponed'||x.status==='cancelled'?{status:x.status,score:x.score}:{}),players:[...new Set([...other.players,...x.players])].slice(0,20)};
  }
 }
 return rows.sort((a,b)=>(a.date+'T'+a.time).localeCompare(b.date+'T'+b.time)).slice(0,450);
}
