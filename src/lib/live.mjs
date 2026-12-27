import roster from './priority-roster.mjs';
export const SOURCE='https://almanacstats.com';
export const PROVIDER='https://api.almanacstats.com/v1/player/';
export const PARTS=['core-a','core-b','alternatives-a','alternatives-b'];
const groupsFor=tracked=>[tracked.slice(0,14),tracked.slice(14,28),tracked.slice(28,40),tracked.slice(40,54)];
const norm=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const num=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const str=(v,max=140)=>typeof v==='string'?v.trim().slice(0,max):null;
const sum=(rows,k)=>rows.some(r=>num(r[k])!=null)?rows.reduce((n,r)=>n+(num(r[k])||0),0):null;
const avg=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
export function identityMatches(p,d){
 if(!d?.name)return false;
 if(d.dob&&p.y&&Math.abs(Number(String(d.dob).slice(0,4))-p.y)>1)return false;
 const toks=norm(p.name).split(' ');
 return [norm(d.name),norm(d.full_name)].filter(Boolean).some(n=>n===norm(p.name)||toks.every(t=>n.split(' ').includes(t))||n.split(' ').every(t=>toks.includes(t)));
}
export function clubMatchContext(m,club){const own=m?.[m.side],other=m?.[m.side==='home'?'away':'home'];return !!(['home','away'].includes(m?.side)&&own&&other&&own.national!==true&&other.national!==true&&norm(own.slug||own.name)!=='argentina'&&norm(other.slug||other.name)!=='argentina'&&(own.national===false||club?.slug&&own.slug===club.slug||club?.name&&norm(own.name)===norm(club.name)))}
// A dated source observation, not a medical prognosis or March availability.
export function injuryEvidence(d,slug,now=Date.now()){
 const day=new Date(now).toISOString().slice(0,10);
 const entries=(Array.isArray(d.sidelined)?d.sidelined:[]).map(r=>({type:String(r.type?.name||r.type||r.reason||r.name||''),start:String(r.start||r.start_date||r.from||'').slice(0,10),end:String(r.end||r.end_date||r.to||'').slice(0,10)})).filter(r=>/injur|lesi[oó]n/i.test(r.type)&&/^\d{4}-\d{2}-\d{2}$/.test(r.start)&&r.start<=day&&(!r.end||r.end>=day)&&(!r.end?Date.parse(day)-Date.parse(r.start)<=60*864e5:true)).sort((a,b)=>b.start.localeCompare(a.start));
 const r=entries[0];if(!r)return null;
 if((Array.isArray(d.form)?d.form:[]).some(m=>num(m.min)>0&&String(m.date).slice(0,10)>r.start))return null;
 return {status:'duda',date:r.start,title:'Lesión informada',body:'Registro público de lesión; seguimiento de disponibilidad, sin pronóstico confirmado para la Selección.',source:'AlmanacStats',url:SOURCE+'/player/'+encodeURIComponent(slug)};
}
// Only explicit position data; a player's profile role must never be copied into a match.
const positionLabels={
 'g':'Arquero','gk':'Arquero','por':'Arquero','arq':'Arquero','goalkeeper':'Arquero','arquero':'Arquero','portero':'Arquero',
 'd':'Defensor','df':'Defensor','def':'Defensor','defence':'Defensor','defense':'Defensor','defender':'Defensor','defensor':'Defensor',
 'cb':'Defensor central','dfc':'Defensor central','centre back':'Defensor central','center back':'Defensor central','central defender':'Defensor central','defensor central':'Defensor central',
 'lb':'Lateral izquierdo','le':'Lateral izquierdo','left back':'Lateral izquierdo','lateral izquierdo':'Lateral izquierdo',
 'rb':'Lateral derecho','ld':'Lateral derecho','right back':'Lateral derecho','lateral derecho':'Lateral derecho',
 'm':'Mediocampista','mf':'Mediocampista','med':'Mediocampista','midfielder':'Mediocampista','midfield':'Mediocampista','mediocampista':'Mediocampista',
 'dm':'Mediocampista defensivo','cdm':'Mediocampista defensivo','md':'Mediocampista defensivo','defensive midfielder':'Mediocampista defensivo','mediocampista defensivo':'Mediocampista defensivo',
 'cm':'Mediocampista central','mc':'Mediocampista central','central midfielder':'Mediocampista central','mediocampista central':'Mediocampista central',
 'am':'Mediapunta','cam':'Mediapunta','mp':'Mediapunta','attacking midfielder':'Mediapunta','mediapunta':'Mediapunta',
 'f':'Delantero','fw':'Delantero','att':'Delantero','del':'Delantero','forward':'Delantero','attack':'Delantero','attacker':'Delantero','delantero':'Delantero',
 'st':'Delantero centro','cf':'Delantero centro','striker':'Delantero centro','centre forward':'Delantero centro','center forward':'Delantero centro','delantero centro':'Delantero centro',
 'lw':'Extremo izquierdo','ei':'Extremo izquierdo','left winger':'Extremo izquierdo','extremo izquierdo':'Extremo izquierdo',
 'rw':'Extremo derecho','ed':'Extremo derecho','right winger':'Extremo derecho','extremo derecho':'Extremo derecho',
 'lm':'Mediocampista izquierdo','left midfielder':'Mediocampista izquierdo','mediocampista izquierdo':'Mediocampista izquierdo',
 'rm':'Mediocampista derecho','right midfielder':'Mediocampista derecho','mediocampista derecho':'Mediocampista derecho',
 'med del':'Mediocampista / delantero','mediocampista delantero':'Mediocampista / delantero'
};
export function normalizeFootballPosition(v){
 const raw=typeof v==='string'?v:v&&typeof v==='object'?(v.name||v.code||v.short):'';
 const key=norm(String(raw||'').replace(/[-/]/g,' '));return Object.hasOwn(positionLabels,key)?positionLabels[key]:null;
}
export function parseProfile(d,slug,now=Date.now()){
 const matches=(Array.isArray(d.form)?d.form:[]).filter(x=>x&&x.date&&num(x.min)>0&&Date.parse(x.date)<=now&&Number.isFinite(Date.parse(x.date))).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,5).map(m=>({date:str(m.date),clubMatch:clubMatchContext(m,d.club),club:str(m[m.side]?.name),opponent:str(m.side==='home'?m.away?.name:m.home?.name)||'—',competition:str(m.league)||'—',min:num(m.min),position:normalizeFootballPosition(m.position??m.pos),goals:num(m.goals),assists:num(m.assists),rating:num(m.rating)>0&&num(m.rating)<=10?num(m.rating):null,score:m.hs!=null&&m.as!=null?String(m.hs)+' – '+String(m.as):''}));
 const season=(Array.isArray(d.season)?d.season:[]).filter(r=>!r.club?.national&&!/friendly|friendlies|amistoso/i.test(r.competition||''));
 const rated=season.filter(r=>num(r.rating)>0&&num(r.appearances)>0),den=rated.reduce((n,r)=>n+num(r.appearances),0);
 return {status:'ok',availability:injuryEvidence(d,slug,now),slug,updated:now,name:str(d.name),position:normalizeFootballPosition(d.position),club:str(d.club?.name),clubSlug:str(d.club?.slug),dob:str(d.dob),nationality:str(d.nationality?.name),height:num(d.height_cm),foot:str(d.foot),latest:matches[0]?.date||null,recentCount:matches.length,recentAvg:avg(matches.map(m=>m.rating).filter(Number.isFinite)),recentMinutes:sum(matches,'min'),recentGoals:sum(matches,'goals'),recentAssists:sum(matches,'assists'),matches,season:{apps:sum(season,'appearances'),minutes:sum(season,'minutes'),goals:sum(season,'goals'),assists:sum(season,'assists'),rating:den?rated.reduce((n,r)=>n+num(r.rating)*num(r.appearances),0)/den:null},stats:{duels:num(d.stats?.duel_won),duels90:num(d.stats?.duels_p90),tackles90:num(d.stats?.tackles_p90),interceptions90:num(d.stats?.interceptions_p90),passes90:num(d.stats?.passes_p90),key90:num(d.stats?.key_passes_p90),goals90:num(d.stats?.goals_p90),sample:num(d.stats?.matches)}};
}
export async function refreshPart(part,store,{fetcher=fetch,pause=ms=>new Promise(r=>setTimeout(r,ms)),clock=()=>Date.now(),playerSlot=null,tracked=roster,onProfile=null}={}){
 const group=groupsFor(tracked)[PARTS.indexOf(part)];if(!group)throw new Error('unknown segment');
 const wanted=playerSlot===null?group:group.slice(playerSlot,playerSlot+1);
 const old=await store.get(part,{type:'json'})||{},profiles={...(old.profiles||{})},checks=playerSlot===null?{}:{...(old.checks||{})};let ok=0,missing=0,errors=0,rateLimited=false;
 const started=clock(),pending=[];
 // Starts no more than one request per 1.15s; 14 profiles/segment fit in the 30s scheduled limit.
 for(const [i,p] of wanted.entries()){
  if(i)await pause(1150);
  if(clock()-started>23500||rateLimited)break;
  const job=(async()=>{
   try{
    const res=await fetcher(PROVIDER+encodeURIComponent(p.slug)+'/profile',{signal:AbortSignal.timeout(6000),headers:{accept:'application/json'}});
    if(res.status===429){rateLimited=true;throw new Error('Límite de la fuente');}
    if(res.status===404){missing++;checks[p.id]={status:'missing',at:clock()};return}
    if(!res.ok)throw new Error('HTTP '+res.status);
    const d=(await res.json()).data;
    if(!identityMatches(p,d)){missing++;checks[p.id]={status:'identity',at:clock()};return}
    const profile=parseProfile(d,p.slug,clock());profiles[p.id]=profile;checks[p.id]={status:'ok',at:clock()};ok++;
    if(onProfile)await onProfile(p,d,p.slug,clock());
   }catch(e){errors++;checks[p.id]={status:'error',at:clock()};console.warn('football data',p.id,e?.message);}
  })();pending.push(job);
 }
 await Promise.all(pending);
 if(playerSlot!==null){const date=new Date(clock()).toISOString().slice(0,10),today=group.map(p=>checks[p.id]).filter(q=>q?.at&&new Date(q.at).toISOString().slice(0,10)===date);ok=today.filter(q=>q.status==='ok').length;missing=today.filter(q=>q.status==='missing'||q.status==='identity').length;errors=today.filter(q=>q.status==='error').length;}
 const snapshot={part,attemptedAt:clock(),target:group.length,ok,missing,errors,profiles,checks};
 await store.setJSON(part,snapshot);
 return snapshot;
}
export async function getDaily(store,tracked=roster){
 const parts=await Promise.all(PARTS.map(key=>store.get(key,{type:'json'})));
 const valid=parts.filter(Boolean),profiles={},checks={};
 // A player can move to another segment after a new call-up; use only the newest observation.
 for(const p of valid){
  for(const [id,v] of Object.entries(p.profiles||{}))if(!profiles[id]||v.updated>profiles[id].updated)profiles[id]=v;
  for(const [id,v] of Object.entries(p.checks||{}))if(!checks[id]||v.at>checks[id].at)checks[id]=v;
 }
 const groups=groupsFor(tracked),today=new Date(Math.max(0,...valid.map(x=>x.attemptedAt||0))).toISOString().slice(0,10);
 const counts=groups.map((group,i)=>{
  const current=group.map(p=>checks[p.id]).filter(q=>q?.at&&new Date(q.at).toISOString().slice(0,10)===today);
  return {part:PARTS[i],attemptedAt:parts[i]?.attemptedAt||0,target:group.length,ok:current.filter(q=>q.status==='ok').length,missing:current.filter(q=>q.status==='missing'||q.status==='identity').length,errors:current.filter(q=>q.status==='error').length};
 });
 return {source:SOURCE,lastAttempt:Math.max(0,...valid.map(x=>x.attemptedAt||0)),lastVerified:Math.max(0,...Object.values(profiles).map(p=>p.updated||0)),total:tracked.length,parts:valid.length?counts:[],profiles,checks};
}
