import roster from './priority-roster.mjs';
import {SOURCE} from './live.mjs';
import {localDay,shift} from './weekly.mjs';
import {currentClub,sameClub,sameFixture,shortClub,clubKey} from './club-identity.mjs';
const API='https://api.almanacstats.com/v1';
const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Argentina/Cordoba',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const parseKick=m=>Date.parse(String(m.start_at||'').replace(' ','T').replace(/\+00$/,'Z'));
const stage=s=>['FT','AET','PEN'].includes(s)?'finished':['PST','POSTPONED'].includes(s)?'postponed':['CANC','ABD','AWD','WO'].includes(s)?'cancelled':'scheduled';
export function fromFixtures(raw,profiles,now=Date.now(),trackedRoster=roster,clubs={}){
 const tracked=trackedRoster.map(p=>({...p,club:currentClub(p.id,clubs,profiles,now)})).filter(p=>p.club);
 const result=[];
 for(const m of Array.isArray(raw)?raw:[]){
  const kick=parseKick(m);if(!Number.isSafeInteger(m?.mid)||!Number.isFinite(kick)||!m.home?.name||!m.away?.name||!m.home.slug||!m.away.slug||m.home.national||m.away.national||m.home.slug==='argentina'||m.away.slug==='argentina')continue;
  const trackedHere=tracked.filter(p=>sameClub(p.club,m.home)||sameClub(p.club,m.away));
  if(!trackedHere.length)continue;
  const date=localDay(kick),time=fmt.format(kick);
  const label=shortClub(m.home.name)+' vs. '+shortClub(m.away.name);
  result.push({id:'provider-'+m.mid,date,time,label:label.slice(0,200),players:trackedHere.map(p=>p.id).slice(0,20),status:stage(m.status),source:'AlmanacStats',url:SOURCE+'/match/'+String(m.start_at).slice(0,10)+'-'+m.home.slug+'-vs-'+m.away.slug+'-'+m.mid,teams:[m.home.name,m.away.name],providerMid:m.mid,updatedAt:new Date(now).toISOString(),...(m.home.score!=null&&m.away.score!=null?{score:m.home.score+' – '+m.away.score}:{})});
 }
 return result;
}
export async function refreshAgendaSlot(daySlot,store,daily,{now=Date.now(),fetcher=fetch,tracked=roster,clubs={}}={}){
 const date=shift(localDay(now),daySlot),response=await fetcher(API+'/matches?date='+date+'&limit=200&prio=1',{headers:{accept:'application/json'},signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('Agenda HTTP '+response.status);
 const raw=(await response.json()).data;if(!Array.isArray(raw))throw Error('Agenda incompleta');
 const profiles=await daily(),current=await store.get('current')||{days:{}};
 const rows=fromFixtures(raw,profiles,now,tracked,clubs);
 // Keep previous observations if no qualified clubs were obtained. Never erase a confirmed source record because the feed is partial.
 const days={...current.days};
 const merged=new Map((days[date]||[]).map(m=>[m.id,m]));for(const r of rows)merged.set(r.id,r);if(merged.size)days[date]=[...merged.values()];
 for(const k of Object.keys(days))if(k<shift(localDay(now),-3)||k>shift(localDay(now),10))delete days[k];
 await store.setJSON('current',{checkedAt:now,days});
 return {rows,checkedAt:now,date};
}
// Reviewed fixture dates override contradictory feed registrations and schedules.
export function mergeAgenda(manual,generated,now=Date.now(),{clubs={},profiles={},tracked=roster}={}){
 const min=shift(localDay(now),-7),max=shift(localDay(now),10);
 const inWindow=x=>x.date>=min&&x.date<=max;
 const available=Object.fromEntries(tracked.map(p=>[p.id,currentClub(p.id,clubs,profiles,now)]));
 const resolve=(m,strict=false)=>{
  if(!m.teams?.length)return strict?null:m;
  const ids=new Set(m.players.filter(id=>!available[id]?!strict:m.teams.some(t=>sameClub(available[id],t))));
  for(const p of tracked)if(available[p.id]&&m.teams.some(t=>sameClub(available[p.id],t)))ids.add(p.id);
  if(!ids.size)return null;
  return {...m,label:m.teams.map(shortClub).join(' vs. '),players:[...ids].slice(0,20)};
 };
 const rows=(manual||[]).filter(inWindow).map(m=>resolve(m)).filter(Boolean);
 const verifiedRows=rows.filter(m=>m.teams?.length===2);
 // Premier League festive fixtures are manually checked through Jan 7. A feed
 // match for these clubs on the wrong date or against a different team is not trusted.
 const reviewedPL=new Set(['chelsea','manchester city','manchester united','ipswich town','liverpool','tottenham','bournemouth']);
 for(const raw of Object.values(generated?.days||{}).flat().filter(inWindow)){
  const x=resolve(raw,raw.date>='2026-12-27'&&Object.keys(available).some(k=>available[k]));if(!x)continue;
  const same=verifiedRows.find(m=>m.date===x.date&&sameFixture(m.teams,x.teams));
  if(same){
   // Keep official date/time and identity; only attach live/final data for this pair.
   if(Math.abs(Date.parse(same.date+'T'+same.time+'-03:00')-Date.parse(x.date+'T'+x.time+'-03:00'))<=30*60000){
    const i=rows.findIndex(m=>m.id===same.id),old=rows[i];
    rows[i]={...old,providerMid:x.providerMid,url:x.url||old.url,updatedAt:x.updatedAt||old.updatedAt,...(old.status!=='finished'&&['finished','postponed','cancelled'].includes(x.status)?{status:x.status,score:x.score}:{}),players:[...new Set([...old.players,...x.players])].slice(0,20)};
   }continue;
  }
  if(x.date>='2026-12-27'&&x.date<='2027-01-07'&&x.teams?.some(t=>reviewedPL.has(clubKey(t))))continue;
  if(verifiedRows.some(m=>m.date===x.date&&m.teams?.some(t=>x.teams?.some(q=>sameClub(t,q)))))continue;
  const other=rows.find(m=>m.id===x.id||m.date===x.date&&(sameFixture(m.teams,x.teams)||!m.teams&&Math.abs(Date.parse(m.date+'T'+m.time+'-03:00')-Date.parse(x.date+'T'+x.time+'-03:00'))<=30*60000&&m.players?.some(id=>x.players.includes(id))));
  if(!other)rows.push(x);
  else if(!other.teams&&x.teams&&other.id.startsWith('club-')){
   const i=rows.indexOf(other);rows[i]={...other,teams:x.teams,providerMid:x.providerMid,url:x.url,updatedAt:x.updatedAt,...(x.status==='finished'||x.status==='postponed'||x.status==='cancelled'?{status:x.status,score:x.score}:{}),players:[...new Set([...other.players,...x.players])].slice(0,20)};
  }
 }
 return rows.sort((a,b)=>(a.date+'T'+a.time).localeCompare(b.date+'T'+b.time)).slice(0,450);
}
