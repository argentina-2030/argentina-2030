import priority from './priority-roster.mjs';
import {identityMatches,PROVIDER,SOURCE} from './live.mjs';
import allPlayers from './weekly-roster.mjs';
export const zone='America/Argentina/Cordoba';
const API='https://api.almanacstats.com/v1';
const norm=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const slug=s=>norm(s).replace(/ /g,'-');
const n=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const str=(v,max=140)=>typeof v==='string'?v.trim().slice(0,max):'';
const dateTime=s=>Date.parse(String(s||'').replace(' ','T').replace(/\+00$/,'Z'));
export function localDay(t){const pp=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(t);return ['year','month','day'].map(k=>pp.find(p=>p.type===k)?.value).join('-')}
export function shift(day,count){return new Date(Date.parse(day+'T12:00:00Z')+count*864e5).toISOString().slice(0,10)}
export function previousWeek(now=Date.now()){const day=localDay(now),dow=new Date(day+'T12:00:00Z').getUTCDay();const mon=shift(day,-((dow+6)%7)-7);return {start:mon,end:shift(mon,6)}}
const inside=(d,w)=>d>=w.start&&d<=w.end;
export function weeklyRoster(doc={}){
 const latest=Array.isArray(doc.latest?.ids)&&doc.latest.ids.length?doc.latest.ids:priority.slice(0,28).map(p=>p.id),pmap=new Map(allPlayers.map(p=>[p.id,p]));
 for(const r of doc.candidates||[])if(Array.isArray(r)&&r[0]&&r[1])pmap.set(r[0],{id:r[0],name:r[1],y:r[2],slug:r[7]||slug(r[1])});
 const focus=Array.isArray(doc.editorialFocus)?doc.editorialFocus.slice(0,5):[];
 const extras=[...focus,...(doc.priorityExtra||[]),...priority.map(p=>p.id),...['nico_gonzalez','echeverri','barrenechea','oconnell','kevin','soler','benitez']];
 const reserve=new Set(doc.reserve||[]);
 const ids=[...new Set([...latest,...extras])].filter(id=>(latest.includes(id)||focus.includes(id)||!reserve.has(id))&&(pmap.has(id)||priority.some(p=>p.id===id))).slice(0,60);
 return ids.map(id=>pmap.get(id)||priority.find(p=>p.id===id)).filter(Boolean).map(p=>({...p,priority:latest.includes(p.id)}));
}
export const dailyRoster=doc=>weeklyRoster(doc).slice(0,54);
function matchURL(m,date){return Number.isInteger(m.mid)&&m.home?.slug&&m.away?.slug?SOURCE+'/match/'+date+'-'+m.home.slug+'-vs-'+m.away.slug+'-'+m.mid:SOURCE}
const count=v=>{const a=n(v);return Number.isInteger(a)&&a>=0&&a<=20?a:null};
const mins=v=>{const a=n(v);return Number.isInteger(a)&&a>=0&&a<=130?a:null};
export function parseWeekProfile(p,d,w,now=Date.now()){
 if(!identityMatches(p,d))return {...p,club:'',clubSlug:'',status:'identity',matches:[],injuries:[],checkedAt:now};
 const all=Array.isArray(d.form)?d.form:[],matches=[],seen=new Set();
 for(const m of all){
  const t=dateTime(m.date);if(!Number.isFinite(t)||t>now||!['home','away'].includes(m.side))continue;
  const day=localDay(t),own=m[m.side],other=m[m.side==='home'?'away':'home'];
  if(!inside(day,w)||!own||!other||own.national===true||other.national===true||own.slug==='argentina'||other.slug==='argentina')continue;
  const min=mins(m.min);if(min===null||m.hs==null||m.as==null)continue;
  const key=m.mid||day+'-'+other.slug;if(seen.has(key))continue;seen.add(key);
  matches.push({mid:m.mid||null,date:day,club:str(own.name),clubSlug:str(own.slug),opponent:str(other.name),opponentSlug:str(other.slug),competition:str(m.league)||'Club',minutes:min,goals:count(m.goals),assists:count(m.assists),yellow:count(m.yellow),red:count(m.red),status:min>0?'played':'zero',url:matchURL(m,String(m.date).slice(0,10)),source:'AlmanacStats'});
 }
 const injuries=(Array.isArray(d.sidelined)?d.sidelined:[]).filter(x=>/injury/i.test(x.type||'')&&/^\d{4}-\d{2}-\d{2}$/.test(x.start||'')&&/^\d{4}-\d{2}-\d{2}$/.test(x.end||'')&&x.start<=w.end&&x.end>=w.start).map(x=>({start:x.start,end:x.end,source:'AlmanacStats',url:SOURCE+'/player/'+encodeURIComponent(p.slug)}));
 return {...p,club:str(d.club?.name),clubSlug:str(d.club?.slug),status:'ok',checkedAt:now,matches:matches.sort((a,b)=>a.date.localeCompare(b.date)),injuries};
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function refreshWeekGroup(i,store,editorial,{now=Date.now(),fetcher=fetch,pause=sleep,clock=()=>Date.now(),playerSlot=null}={}){
 const w=previousWeek(now),doc=await editorial.get('latest',{type:'json'})||{},wanted=weeklyRoster(doc).slice(i*15,(i+1)*15),key='part/'+w.start+'/'+i,old=await store.get(key,{type:'json'})||{},prior=new Map((old.rows||[]).map(p=>[p.id,p])),rows=new Map(),start=clock(),jobs=[];
 let limited=false;
 const slice=playerSlot===null?wanted:wanted.slice(playerSlot,playerSlot+1);
 for(const [j,p] of slice.entries()){
  if(j)await pause(1150);
  if(clock()-start>22500||limited)break;
  jobs.push((async()=>{try{
   const res=await fetcher(PROVIDER+encodeURIComponent(p.slug)+'/profile',{signal:AbortSignal.timeout(6500),headers:{accept:'application/json'}});
   if(res.status===429){limited=true;throw Error('rate')}
   if(!res.ok)throw Error('HTTP '+res.status);
   const parsed=parseWeekProfile(p,(await res.json()).data,w,clock());
   if(parsed.status==='ok')rows.set(p.id,parsed);else throw Error('identity');
  }catch{const before=prior.get(p.id);rows.set(p.id,before?.status==='ok'?{...before,priority:p.priority,stale:true}:{...p,club:'',clubSlug:'',status:'unavailable',matches:[],injuries:[],checkedAt:clock()})}})());
 }
 await Promise.all(jobs);
 const report={...w,group:i,callDate:doc.latest?.date||'2026-11-03',checkedAt:clock(),rows:wanted.map(p=>rows.get(p.id)||prior.get(p.id)||{...p,status:'unavailable',matches:[],injuries:[]})};
 await store.setJSON(key,report);return report;
}
function matchStart(x){return dateTime(x.start_at)}
const finals=new Set(['FT','AET','PEN']);
export async function refreshWeekFixtures(store,{now=Date.now(),fetcher=fetch,pause=sleep,daySlot=null}={}){
 const w=previousWeek(now),old=await store.get('fixtures/'+w.start,{type:'json'})||{},all=new Map((old.matches||[]).map(x=>[x.mid,x])),checked=daySlot===null?[]:[...(old.checked||[])];
 // UTC calendar covers the Argentine Monday through Sunday, including the last three hours.
 for(const i of daySlot===null?[0,1,2,3,4,5,6,7]:[daySlot]){if(daySlot===null&&i)await pause(1150);const day=shift(w.start,i);
  try{const r=await fetcher(API+'/matches?date='+day+'&limit=200&prio=1',{headers:{accept:'application/json'},signal:AbortSignal.timeout(2300)});if(!r.ok)continue;const list=(await r.json()).data;if(!Array.isArray(list))continue;if(!checked.includes(day))checked.push(day);
   for(const x of list){const t=matchStart(x);if(Number.isInteger(x.mid)&&finals.has(x.status)&&Number.isFinite(t)&&inside(localDay(t),w)&&x.home?.slug&&x.away?.slug)all.set(x.mid,{mid:x.mid,start_at:x.start_at,status:x.status,league:x.league,home:{slug:x.home.slug,name:x.home.name},away:{slug:x.away.slug,name:x.away.name}})}
  }catch{}
 }
 const doc={...w,checkedAt:now,checked,matches:[...all.values()]};await store.setJSON('fixtures/'+w.start,doc);return doc;
}
function nameMatches(part,full){
 const a=norm(part),b=norm(full);if(!a||!b)return false;if(a===b)return true;const aa=a.split(' '),bb=b.split(' ');
 return aa[0].length===1&&aa[0]===bb[0][0]&&aa.slice(1).join(' ')===bb.slice(1).join(' ');
}
export function matchEvidence(p,fixture,detail,w){
 if(!detail||detail.mid!==fixture.mid||!finals.has(detail.status))return null;
 const side=detail.home?.slug===p.clubSlug?'home':detail.away?.slug===p.clubSlug?'away':null;if(!side)return null;
 const opp=detail[side==='home'?'away':'home'],own=detail[side],t=matchStart(detail);if(!own||!opp||!Number.isFinite(t)||!inside(localDay(t),w))return null;
 const d={mid:detail.mid,date:localDay(t),club:own.name,clubSlug:own.slug,opponent:opp.name,opponentSlug:opp.slug,competition:detail.league?.slug||detail.league?.name||'Club',source:'AlmanacStats',url:matchURL(detail,String(detail.start_at).slice(0,10))};
 const stats=(detail['lineup_'+side]||[]).filter(x=>x.slug===p.slug||norm(x.name)===norm(p.name));
 if(stats.length===1&&mins(stats[0].minutes)!==null){const s=stats[0];return {...d,minutes:mins(s.minutes),goals:count(s.goals),assists:count(s.assists),yellow:count(s.yellow),red:count(s.red),status:s.minutes>0?'played':'zero'}}
 const l=detail.lineups?.[side];if(!l||!Array.isArray(l.start)||!Array.isArray(l.subs))return null;
 const on=l.start.some(x=>nameMatches(x.name,p.name)),bench=l.subs.some(x=>nameMatches(x.name,p.name));
 const events=Array.isArray(detail.events)?detail.events:[];
 if(bench&&!on&&!events.some(e=>e.side===side&&/^subst/i.test(e.type||'')&&nameMatches(e.assist,p.name)))return {...d,minutes:0,goals:0,assists:0,yellow:null,red:null,status:'bench'};
 // Do not infer "not called" from missing player names in an incomplete feed.
 return null;
}
export async function publishWeek(store,editorial,{now=Date.now(),fetcher=fetch,pause=sleep,clock=()=>Date.now(),seedRows=null,maxDetails=14}={}){
 const w=previousWeek(now),doc=await editorial.get('latest',{type:'json'})||{},wanted=weeklyRoster(doc),old=await store.get('report/'+w.start,{type:'json'}),parts=seedRows?[{rows:seedRows}]:await Promise.all([0,1,2,3].map(i=>store.get('part/'+w.start+'/'+i,{type:'json'}))),map=new Map(parts.filter(Boolean).flatMap(x=>x.rows).map(p=>[p.id,p])),prior=new Map((old?.rows||[]).map(p=>[p.id,p]));
 const rows=wanted.map(p=>{let r=map.get(p.id),o=prior.get(p.id);if(!r||r.status!=='ok'&&o?.status==='ok')r=o||r;return {...p,...(r||{}),priority:p.priority,matches:[...(r?.matches||[])],injuries:[...(r?.injuries||[])],status:r?.status||'unavailable'}});
 // Merge verified editorial records only; never invent minutes, or replace known results with a missing observation.
 for(const row of rows){
  for(const a of doc.activity||[]){if(a.player!==row.id||!inside(a.date,w)||!['jugado','sin minutos'].includes(a.status)||!/^https:\/\//.test(a.url||'')||row.matches.some(m=>m.date===a.date))continue;
   const min=mins(a.minutes);if(a.status==='jugado'&&(min===null||min===0))continue;
   row.matches.push({date:a.date,club:a.club||row.club||'',opponent:a.opponent,competition:a.competition,minutes:a.status==='sin minutos'?0:min,goals:count(a.goals),assists:count(a.assists),yellow:null,red:null,status:a.status==='sin minutos'?'zero':'played',source:a.source,url:a.url});
  }
  const av=doc.availability?.[row.id];if(av&&av.status==='baja'&&inside(av.date,w)&&/^https:\/\//.test(av.url||''))row.injuries.push({start:av.date,end:av.expectedReturn||w.end,source:av.source,url:av.url,description:av.title});
 }
 const fixtureSet=await store.get('fixtures/'+w.start,{type:'json'})||{},started=clock(),pending=new Map();
 for(const row of rows){if(!row.clubSlug)continue;for(const m of fixtureSet.matches||[]){
  if(m.home.slug!==row.clubSlug&&m.away.slug!==row.clubSlug)continue;
  if(row.matches.some(x=>x.mid===m.mid||x.date===localDay(matchStart(m))&&norm(x.opponent)===norm(m.home.slug===row.clubSlug?m.away.name:m.home.name)))continue;
  if(!pending.has(m.mid))pending.set(m.mid,{m,rows:[]});pending.get(m.mid).rows.push(row);
 }}
 let attempted=0,last=0;
 for(const [mid,{m,rows:targets}] of pending){
  if(clock()-started>18000||attempted>=maxDetails)break;
  try{if(last)await pause(Math.max(0,1150-(clock()-last)));last=clock();attempted++;
   const res=await fetcher(API+'/match/'+mid,{signal:AbortSignal.timeout(1700),headers:{accept:'application/json'}});if(!res.ok)continue;const detail=(await res.json()).data;
   for(const row of targets){const evidence=matchEvidence(row,m,detail,w);if(evidence)row.matches.push(evidence)}
  }catch{}
 }
 for(const row of rows){const before=prior.get(row.id);for(const m of before?.matches||[])if(!row.matches.some(x=>m.mid&&x.mid===m.mid||x.date===m.date&&norm(x.opponent)===norm(m.opponent)))row.matches.push(m);row.matches.sort((a,b)=>a.date.localeCompare(b.date));}
 const result={...w,generatedAt:now,callDate:doc.latest?.date||parts.find(Boolean)?.callDate||'2026-11-03',source:SOURCE,coverage:parts.filter(Boolean).length,rows};
 await store.setJSON('report/'+w.start,result);return result;
}
