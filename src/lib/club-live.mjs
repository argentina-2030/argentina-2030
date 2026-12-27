import agendaSeed from './club-agenda.mjs';
import roster from './priority-roster.mjs';
import {sameClub} from './club-identity.mjs';
export const BASE='https://api.almanacstats.com/v1';
export const SOURCE='https://almanacstats.com';
const norm=x=>String(x||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const teamCore=x=>norm(x).replace(/\b(football club|football association|association football club|futebol clube|club de futbol|sport club|f c|fc|cf|ssc|as|ac|afc|ud|societa sportiva calcio|olympique|club atletico)\b/g,' ').replace(/\s+/g,' ').trim();
const aliases={'brighton':'brighton and hove albion','sporting':'sporting clube de portugal','benfica':'sport lisboa e benfica','roma':'roma','atletico de madrid':'atletico madrid','manchester city':'manchester city','manchester united':'manchester united','lyon':'lyonnais','inter':'internazionale milano','fiorentina':'fiorentina','como':'como','le mans':'le mans','rayo vallecano':'rayo vallecano','ipswich town':'ipswich town','newcastle':'newcastle united','tottenham':'tottenham hotspur','coventry city':'coventry city','nottingham forest':'nottingham forest','parma':'parma'};
function teamEq(expected,team){
 const a=teamCore(expected),b=teamCore(team?.name),c=teamCore(team?.slug),v=aliases[a]||a;
 if(!a||a.length<3)return false;
 return sameClub(expected,team)||[b,c].some(t=>t===a||t===v);
}
const known={
 dibu:'Chelsea',rulli:'Manchester City',musso:'Atlético de Madrid',montiel:'River Plate',giay:'Palmeiras',anselmino:'Chelsea',troilo:'Parma',balerdi:'Roma',licha:'Manchester United',medina:'Bayer Leverkusen',taglia:'Lyon',vega:'Zenit',equif:'Bayer Leverkusen',perrone:'Como',palacios:'Ipswich Town',valentin:'Chelsea',alexis:'Liverpool',enzo:'Manchester City',nico_paz:'Como','soulé':'Roma',mastan:'Fiorentina',dibu_f:'Atlético de Madrid',prestianni:'Benfica',almada:'River Plate',flaco_lopez:'Palmeiras',santi_castro:'Roma',julian_alvarez:'Atlético de Madrid',cuti:'Atlético de Madrid',molina:'Roma',lautaro:'Inter',echeverri:'Benfica'
};
const seededPairs=[
 ['Ipswich Town','Brentford'],['Hull City','Liverpool'],['Newcastle United','Manchester City'],
 ['Coventry City','Chelsea'],['Manchester United','Nottingham Forest'],
 ['Everton','Manchester City'],['Benfica','Sporting'],
 ['Manchester United','Brentford'],['Aston Villa','Liverpool'],['Ipswich Town','Chelsea'],
 ['Manchester United','Brighton'],['Rayo Vallecano','Atlético de Madrid'],['Fiorentina','Lazio'],['Arsenal','Ipswich Town'],['Liverpool','Coventry City'],['Roma','Frosinone'],
 ['Inter','Sassuolo'],['Como','Lecce'],['Le Mans','Lyon'],['Chelsea','Newcastle United'],['Manchester City','Tottenham'],['Parma','Napoli']
];
const pairs=Object.fromEntries(agendaSeed.filter(m=>!m.teams&&m.date==='2026-12-26').map((m,i)=>[m.id,seededPairs[i]]));
const kick=m=>Date.parse(m.date+'T'+m.time+':00-03:00');
const start=m=>Date.parse(String(m.start_at||'').replace(' ','T').replace(/\+00$/,'Z'));
export function matchFor(m,list,clubs={}){
 const explicit=m.teams||pairs[m.id],expected=(m.players||[]).map(id=>clubs[id]||known[id]).filter(Boolean);
 const matches=list.filter(x=>Number.isInteger(x.mid)&&x.home&&x.away&&Math.abs(start(x)-kick(m))<=90*60000).filter(x=>{
  if(explicit?.length===2)return (teamEq(explicit[0],x.home)&&teamEq(explicit[1],x.away))||(teamEq(explicit[1],x.home)&&teamEq(explicit[0],x.away));
  const label=norm(m.label),mentioned=t=>[teamCore(t.name),teamCore(t.slug)].some(s=>s.length>=4&&(' '+label+' ').includes(' '+s+' '))||Object.keys(aliases).some(a=>teamEq(a,t)&&(' '+label+' ').includes(' '+a+' '));
  const home=expected.some(c=>teamEq(c,x.home)),away=expected.some(c=>teamEq(c,x.away));
  return (home&&(away||mentioned(x.away)))||(away&&mentioned(x.home));
 });
 return matches.length===1?matches[0]:null;
}
const nameMatch=(name,full)=>{const n=norm(name),f=norm(full);if(!n||!f)return false;if(n===f)return true;const a=n.split(' '),b=f.split(' ');return a[0]?.length===1&&a[0]===b[0]?.[0]&&a.slice(1).join(' ')===b.slice(1).join(' ')};
const playerName=id=>roster.find(p=>p.id===id)?.name||({cuti:'Cristian Romero',molina:'Nahuel Molina',lautaro:'Lautaro Martínez',echeverri:'Claudio Echeverri'}[id]);
const liveStatuses=new Set(['LIVE','1H','2H','HT','ET','BT','P','INT','SUSP']);
const finishedStatuses=new Set(['FT','AET','PEN']);
const safeMinute=m=>/^\d{1,3}(\+\d{1,2})?$/.test(String(m))?String(m):null;
export function participation(d,id,clubs={}){
 const name=playerName(id);if(!name)return {id,state:'unknown'};
 const candidate=['home','away'].filter(side=>teamEq(clubs[id]||known[id],d[side]));
 if((clubs[id]||known[id])&&!candidate.length)return {id,state:'unknown'};
 const sides=candidate.length?candidate:['home','away'];
 const matches=[];
 for(const side of sides){
  const lineup=d.lineups?.[side];if(!lineup)continue;
  const starts=(lineup.start||[]).filter(p=>nameMatch(p.name,name));
  const subs=(lineup.subs||[]).filter(p=>nameMatch(p.name,name));
  if(starts.length+subs.length!==1)continue;
  const starter=starts.length===1,ev=(d.events||[]).filter(e=>e.side===side);
  const subIn=ev.find(e=>/^subst/i.test(e.type)&&nameMatch(e.assist,name));
  const subOut=ev.find(e=>/^subst/i.test(e.type)&&nameMatch(e.player,name));
  const red=ev.find(e=>/^card$/i.test(e.type)&&/red card|second yellow/i.test(e.detail||'')&&nameMatch(e.player,name));
  const goals=ev.filter(e=>/^goal$/i.test(e.type)&&!/missed|cancelled|disallowed|own goal/i.test(e.detail||'')&&nameMatch(e.player,name)).length;
  const assists=ev.filter(e=>/^goal$/i.test(e.type)&&!/missed|cancelled|disallowed|own goal/i.test(e.detail||'')&&nameMatch(e.assist,name)).length;
  let state=starter?'starter':'bench',minute=null;
  if(finishedStatuses.has(d.status))state=starter||subIn?'played':'unused';
  else if(liveStatuses.has(d.status)){
   if(subOut){state='off';minute=safeMinute(subOut.minute)}
   else if(red){state='off';minute=safeMinute(red.minute)}
   else if(subIn){state='on';minute=safeMinute(subIn.minute)}
   else if(starter)state='playing';
  }
  const stats=(d['lineup_'+side]||[]).find(p=>p.slug===roster.find(r=>r.id===id)?.slug||norm(p.name)===norm(name));
  matches.push({id,state,minute,goals,assists,minutes:Number.isFinite(stats?.minutes)?stats.minutes:null});
 }
 return matches.length===1?matches[0]:{id,state:'unknown'};
}
export function snapshot(m,d,clubs={},now=Date.now()){
 const status=liveStatuses.has(d.status)?'live':finishedStatuses.has(d.status)?'finished':['PST','POSTPONED'].includes(d.status)?'postponed':['CANC','ABD','AWD','WO'].includes(d.status)?'cancelled':'scheduled';
 const score=d.home?.score!=null&&d.away?.score!=null?d.home.score+' – '+d.away.score:null;
 const title=d.home.name+' vs. '+d.away.name;
 return {id:m.id,mid:d.mid,status,phase:d.status,minute:safeMinute(d.minute),score,home:d.home.name,away:d.away.name,updatedAt:now,players:m.players.map(id=>participation(d,id,clubs)),url:SOURCE+'/match/'+String(d.start_at).slice(0,10)+'-'+d.home.slug+'-vs-'+d.away.slug+'-'+d.mid,title};
}
export async function getClubLive(store,editorial,{now=Date.now(),fetcher=fetch,pause=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const saved=await store.get('current',{type:'json'})||{matches:{}};
 if(now-saved.checkedAt<60000)return saved;
 const doc=await editorial.get('latest',{type:'json'})||{};
 const agenda=doc.clubAgenda??agendaSeed,clubs=doc.clubs||{};
 const wanted=agenda.filter(m=>Number.isFinite(kick(m))&&now>=kick(m)-75*60000&&now<=kick(m)+210*60000&&!['cancelled','postponed'].includes(m.status));
 const out={source:SOURCE,checkedAt:now,online:true,matches:{...saved.matches}};
 // Retain confirmed finals; keep nonfinal snapshots only for their fixture, with freshness enforced on client.
 for(const [id,row] of Object.entries(out.matches)){const m=agenda.find(m=>m.id===id);if(!m||now-row.updatedAt>10*864e5||m.teams?.length===2&&!((teamEq(m.teams[0],{name:row.home})&&teamEq(m.teams[1],{name:row.away}))||(teamEq(m.teams[1],{name:row.home})&&teamEq(m.teams[0],{name:row.away}))))delete out.matches[id];else if(row.players)row.players=row.players.filter(p=>m.players.includes(p.id));}
 if(!wanted.length){await store.setJSON('current',out);return out}
 let last=0;
 const read=async path=>{if(last)await pause(Math.max(0,1150-(Date.now()-last)));last=Date.now();let r=await fetcher(BASE+path,{signal:AbortSignal.timeout(6500),headers:{accept:'application/json'}});if(!r.ok)throw Error('HTTP '+r.status);return (await r.json()).data};
 try{
  const all=await read('/matches?scope=live&limit=200');
  if(!Array.isArray(all))throw Error('live list missing');
  const queue=[];
  for(const m of wanted){
   if(out.matches[m.id]?.status==='finished'&&out.matches[m.id]?.players?.length===m.players.length&&out.matches[m.id].players.every(p=>p.state!=='unknown'))continue;
   let found=matchFor(m,all,clubs),old=out.matches[m.id];
   if(found)queue.push([m,found.mid]);
   else if(old?.mid)queue.push([m,old.mid]);
   else queue.push([m,null]);
  }
  const dates=new Map();
  for(const [m,mid] of queue){
   if(!mid&&!dates.has(m.date)){
    const rows=await read('/matches?date='+m.date+'&limit=200&prio=1');
    dates.set(m.date,Array.isArray(rows)?rows:[]);
   }
  }
  for(const [m,mid] of queue){
   const found=mid||matchFor(m,dates.get(m.date)||[],clubs)?.mid;if(!found)continue;
   try{
    const detail=await read('/match/'+found);
    if(detail?.mid!==found||!matchFor(m,[detail],clubs))continue;
    out.matches[m.id]=snapshot(m,detail,clubs,now);
   }catch(e){out.online=false;console.warn('club live detail',e.message)}
  }
 }catch(e){out.online=false;console.warn('club live',e.message)}
 await store.setJSON('current',out);return out;
}
