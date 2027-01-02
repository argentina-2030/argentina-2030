(()=>{
'use strict';
const nationalData={ARG:window.ARG_PLAYERS||[]};
const storage=(key,fall)=>{try{return JSON.parse(localStorage.getItem(key))??fall}catch{return fall}};
const put=(key,v)=>{try{localStorage.setItem(key,JSON.stringify(v));return true}catch{return false}};
const MIN_SQUAD=22,MAX_SQUAD=30;
const reality=window.ARG_REALITY||{version:'',updated:'',latest:{ids:[]},calls:[],clubs:{},news:[],windows:[],matches:{}};
reality.clubs['juvenil_brian_gutierrez']='Montevideo City Torque';
const playerEdits=storage('argentina2030-player-edits-v1',{});
const personalNews=storage('argentina2030-notes-v1',[]);
const plans=storage('argentina2030-plans-v1',{}),inbox=storage('argentina2030-inbox-v1',[]);
const editorialCache=storage('argentina2030-editorial-cache-v1',null);
let dailyStatus=storage('argentina2030-daily-status-v1',{lastAttempt:0,total:54,parts:[]}),dailyBusy=false;
let editorialLoaded=false,showUniverse=false;
const radarRows=storage('argentina2030-radar-rows-v1',[]),radarEvidence=storage('argentina2030-radar-evidence-v1',{});
let clubCurrent=storage('argentina2030-club-current-v1',{arg:{},rivals:{},checkedAt:0}),clubCurrentBusy=false;
let radarStatus=storage('argentina2030-radar-status-v1',null);
const remoteClubPositions={},remotePositionStatus={};
let proposalRole=storage('argentina2030-proposer-role','Integrante'),planSlot=storage('argentina2030-plan-slot',''),lockedToken='';
const agendaEdits=storage('argentina2030-agenda-edits-v1',{});
const marchAgendaRevision=reality.marchAgendaRevision,confirmedMarch={...reality.matches};
const marchSlots=['mar-1','mar-2'];
if(marchAgendaRevision&&storage('argentina2030-march-agenda-revision',null)!==marchAgendaRevision.id){
 const previous=Object.fromEntries(marchSlots.filter(k=>agendaEdits[k]).map(k=>[k,agendaEdits[k]]));
 if(Object.keys(previous).length)put('argentina2030-agenda-edits-before-'+marchAgendaRevision.id,previous);
 marchSlots.forEach(k=>delete agendaEdits[k]);put('argentina2030-agenda-edits-v1',agendaEdits);
 // Keep notes for Japan with Japan; retain replaced scenarios in the local archive.
 if(plans['mar-1']||plans['mar-2']){
  if(plans['mar-1'])plans['archive-mar-1-JPN']=plans['mar-1'];
  if(plans['mar-2'])plans['archive-mar-2-AUS']=plans['mar-2'];
  if(plans['mar-1'])plans['mar-2']=plans['mar-1'];else delete plans['mar-2'];
  delete plans['mar-1'];put('argentina2030-plans-v1',plans);
 }
 put('argentina2030-march-agenda-revision',marchAgendaRevision.id);
}
const latestIds=new Set(reality.latest.ids);
const youthIds=new Set(window.ARG_YOUTH_IDS||[]);
const formerIds=new Set(reality.calls.flatMap(x=>x.ids));
const priorityExtra=new Set(reality.priorityExtra||[]),reserveIds=new Set(reality.reserve||[]);
const priority=p=>latestIds.has(p.id)?0:reserveIds.has(p.id)?3:priorityExtra.has(p.id)||watchPlayer(p)||p.id.startsWith('custom-')?1:formerIds.has(p.id)?2:3;
const watchPlayer=p=>reality.news.some(n=>n.player===p.id&&n.watch)||personalNews.some(n=>n.player===p.id&&n.watch);
const callsFor=p=>[...(latestIds.has(p.id)?[reality.latest]:[]),...reality.calls.filter(c=>c.ids.includes(p.id))];
const ageOf=p=>p.y?currentStage().year-p.y:'—';
const isPriority=p=>priority(p)<3;
function availabilityOf(p){
 const a=reality.availability?.[p.id],b=clubCurrent.arg?.[p.id]?.availability;
 const n=a&&(!b||a.date>=b.date)?a:b;if(!n)return null;
 if(['duda','baja'].includes(n.status)&&(clubCurrent.arg?.[p.id]?.matches||[]).some(m=>m.min>0&&m.date>n.date))return {...n,status:'seguimiento',title:'Volvió a registrar minutos',body:'Hay una participación posterior al parte. Confirmar disponibilidad actual; no equivale a alta médica.',expectedReturn:null,fifa:null};
 return n;
}
function availabilityLabel(p){
 const n=availabilityOf(p);if(!n)return 'Sin informe reciente';
 const labels={duda:'En duda',baja:'Baja informada',recuperado:'Regreso informado',seguimiento:'En seguimiento'};
 let label=labels[n.status]||'En seguimiento';
 if(n.status!=='recuperado'&&n.expectedReturn&&n.expectedReturn>='2027-03-22')label+=' · alerta marzo';
 else if(n.fifa==='baja'||n.fifa==='duda')label+=' · alerta fecha FIFA';
 return label;
}
function availabilityBadge(p){const n=availabilityOf(p);return n?'<span class="reality-pill '+(n.status==='baja'?'danger-status':n.status==='duda'?'watch':'')+'">'+escape(availabilityLabel(p))+'</span>':''}
function reportedOut(p){const n=availabilityOf(p);if(!n||n.status!=='baja')return false;const fixtureDate=upcoming()?.date||reality.windows.find(w=>w.id===upcoming()?.window)?.from||'';return n.fifa==='baja'||!!(n.expectedReturn&&fixtureDate&&n.expectedReturn>fixtureDate)}
function activitiesFor(id){return (reality.activity||[]).filter(a=>a.player===id).sort((a,b)=>b.date.localeCompare(a.date))}
// Real-world evidence affects the simulation without changing the permanent base
// rating. Editorial records take precedence, so no live data provider is required.
function clubFormSignal(p,now=Date.now()){
 const records=new Map(),finite=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
 const record=(m,source)=>{
  const date=String(m?.date||'').slice(0,10),time=Date.parse(date+'T00:00:00Z');
  if(!Number.isFinite(time)||time>now||now-time>21*864e5)return;
  const min=finite(m.minutes??m.min),goals=finite(m.goals),assists=finite(m.assists),rating=finite(m.rating);
  if(min==null&&!(goals>0)&&!(assists>0))return;
  // A club appearance is counted once, even when the same match has multiple sources.
  const old=records.get(date)||{};const fields={date,club:m.club,opponent:m.opponent,minutes:min,goals,assists,rating:rating>0&&rating<=10?rating:null,impact:finite(m.impact),source};
  records.set(date,{...old,...Object.fromEntries(Object.entries(fields).filter(([,v])=>v!==null&&v!==undefined&&v!==''))});
 };
 const f=feedFor(p);if(f?.status==='ok')for(const m of f.matches||[])if(m.clubMatch===true)record(m,'AlmanacStats');
 for(const m of radarEvidence[p.id]?.matches||[])if(m.clubMatch===true)record(m,'AlmanacStats');
 for(const m of clubCurrent.arg?.[p.id]?.matches||[])if(m.clubMatch===true)record(m,m.source||'AlmanacStats');
 for(const m of activitiesFor(p.id))if(m.status==='jugado'&&m.club&&/^https:\/\//.test(m.url||'')&&!/^(argentina|selecci[oó]n)/i.test(m.club))record(m,m.source||'Revisión editorial');
 const rows=[...records.values()].sort((a,b)=>b.date.localeCompare(a.date));
 let rsum=0,rden=0,goals=0,assists=0;
 for(const m of rows){const decay=Math.max(0,1-(now-Date.parse(m.date+'T00:00:00Z'))/(21*864e5)),sample=m.minutes>0?clamp(m.minutes/90,.2,1):.55;
  const signal=m.rating!=null?(m.rating-6.8)*1.7:m.impact!=null?clamp(m.impact,-2,2):null;
  if(signal!=null){rsum+=signal*decay*sample;rden+=sample}
  goals+=Math.min(4,Math.max(0,m.goals||0))*decay;assists+=Math.min(4,Math.max(0,m.assists||0))*decay;
 }
 const latest=rows[0],fresh=latest?Math.max(0,1-(now-Date.parse(latest.date+'T00:00:00Z'))/(21*864e5)):0;
 const recent=(goals*.85+assists*.45)+(latest?(Math.max(0,latest.goals||0)*.65+Math.max(0,latest.assists||0)*.25)*fresh:0);
 const bench=rows.slice(0,3).filter(m=>m.minutes===0).length;
 const bonus=clamp((rden?rsum/rden:0)+Math.min(3.1,recent)-bench*.22,-3.5,5);
 const scoring=clamp(1+goals*.16+assists*.035+bonus*.045,.82,1.80);
 return {bonus:Math.round(bonus*10)/10,scoring,latest:latest||null};
}
function currentFormBonus(p){return clubFormSignal(p).bonus}
function gameLevel(p){return clamp(Math.round(attrs(p).rating+currentFormBonus(p)),50,99)}
// The public lists show only the direction of recent documented club form.
function formDirection(form){return form?.latest&&Number.isFinite(form.bonus)?Math.sign(form.bonus):0}
function formDirectionLabel(form){const d=formDirection(form);return d>0?'Buen momento':d<0?'Rendimiento reciente a la baja':''}
function formIndicatorHTML(form){const d=formDirection(form),label=formDirectionLabel(form);return d?'<span class="form-indicator '+(d>0?'positive':'negative')+'" aria-label="'+label+'" title="'+label+'">'+(d>0?'+':'−')+'</span>':''}

const plainName=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
const canonicalId=id=>{const old=additions.ARG.find(r=>r[0]===id);if(!old)return id;return nationalData.ARG.find(r=>plainName(r[1])===plainName(old[1]))?.[0]||id};

const archived=storage('argentina2030-archived',{CAT:[],ARG:[]});for(const k of ['CAT','ARG'])if(!Array.isArray(archived[k]))archived[k]=[];
const teamCode='ARG';
const additions=storage('argentina2030-added',{CAT:[],ARG:[]});additions.CAT=Array.isArray(additions.CAT)?additions.CAT:[];additions.ARG=Array.isArray(additions.ARG)?additions.ARG:[];
function buildPlayers(code,includeArchived=false){return nationalData[code].concat(additions[code]||[],code==='ARG'?radarRows:[]).filter(r=>(includeArchived||!archived[code].includes(r[0]))).filter((r,i,all)=>all.findIndex(q=>q[0]===r[0]||q[1].normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase()===r[1].normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase())===i).map(([id,name,y,group,roles,rating,potential,slug,club,tag])=>({id,name,y,group,roles:roles.split(','),rating,potential,slug,club:reality.clubs[id]||club,tag,...(playerEdits[id]||{})}));}
let players=buildPlayers(teamCode);
const player=id=>players.find(p=>p.id===id);
const teams={
 PAN:{name:'Panamá',flag:'🇵🇦',rating:77},JAM:{name:'Jamaica',flag:'🇯🇲',rating:73},HON:{name:'Honduras',flag:'🇭🇳',rating:70},CUW:{name:'Curazao',flag:'🇨🇼',rating:70},HAI:{name:'Haití',flag:'🇭🇹',rating:69},GUA:{name:'Guatemala',flag:'🇬🇹',rating:68},CUB:{name:'Cuba',flag:'🇨🇺',rating:60},GUY:{name:'Guyana',flag:'🇬🇾',rating:59},LCA:{name:'Santa Lucía',flag:'🇱🇨',rating:57},VIN:{name:'San Vicente y las Granadinas',flag:'🇻🇨',rating:56},ARU:{name:'Aruba',flag:'🇦🇼',rating:53},PUR:{name:'Puerto Rico',flag:'🇵🇷',rating:56},NCA:{name:'Nicaragua',flag:'🇳🇮',rating:62},GUF:{name:'Guayana Francesa',flag:'🇬🇫',rating:61},DOM:{name:'República Dominicana',flag:'🇩🇴',rating:64},SLV:{name:'El Salvador',flag:'🇸🇻',rating:65},SUR:{name:'Surinam',flag:'🇸🇷',rating:68},TRI:{name:'Trinidad y Tobago',flag:'🇹🇹',rating:67},
 CAT:{name:'Catalunya',flag:'',rating:85},NOR:{name:'Noruega',flag:'🇳🇴',rating:81},SCO:{name:'Escòcia',flag:'🏴󠁧󠁢󠁳󠁣󠁴󠁿',rating:77},AUT:{name:'Àustria',flag:'🇦🇹',rating:80},DEN:{name:'Dinamarca',flag:'🇩🇰',rating:82},CRO:{name:'Croàcia',flag:'🇭🇷',rating:83},SUI:{name:'Suïssa',flag:'🇨🇭',rating:82},GER:{name:'Alemanya',flag:'🇩🇪',rating:88},FRA:{name:'França',flag:'🇫🇷',rating:91},ESP:{name:'Espanya',flag:'🇪🇸',rating:90},POR:{name:'Portugal',flag:'🇵🇹',rating:88},NED:{name:'Països Baixos',flag:'🇳🇱',rating:86},ENG:{name:'Anglaterra',flag:'🏴󠁧󠁢󠁥󠁮󠁧󠁿',rating:89},ARG:{name:'Argentina',flag:'🇦🇷',rating:91},BRA:{name:'Brasil',flag:'🇧🇷',rating:89},JPN:{name:'Japón',flag:'🇯🇵',rating:81},AUS:{name:'Australia',flag:'🇦🇺',rating:78},TBD:{name:'Rival por definir',flag:'⚪',rating:0},KOR:{name:'Corea del Sur',flag:'🇰🇷',rating:80},CHN:{name:'China',flag:'🇨🇳',rating:69},SAU:{name:'Arabia Saudita',flag:'🇸🇦',rating:75},IRN:{name:'Irán',flag:'🇮🇷',rating:78},QAT:{name:'Qatar',flag:'🇶🇦',rating:73},NZL:{name:'Nueva Zelanda',flag:'🇳🇿',rating:72},IDN:{name:'Indonesia',flag:'🇮🇩',rating:68},CRC:{name:'Costa Rica',flag:'🇨🇷',rating:75},BOL:{name:'Bolivia',flag:'🇧🇴',rating:70},NGA:{name:'Nigeria',flag:'🇳🇬',rating:80},SEN:{name:'Senegal',flag:'🇸🇳',rating:82},ALG:{name:'Argelia',flag:'🇩🇿',rating:80},EGY:{name:'Egipto',flag:'🇪🇬',rating:80},CAN:{name:'Canadá',flag:'🇨🇦',rating:79},UKR:{name:'Ucrania',flag:'🇺🇦',rating:80},TUN:{name:'Túnez',flag:'🇹🇳',rating:76},IND:{name:'India',flag:'🇮🇳',rating:61},UAE:{name:'Emiratos Árabes Unidos',flag:'🇦🇪',rating:72},UZB:{name:'Uzbekistán',flag:'🇺🇿',rating:75},IRQ:{name:'Irak',flag:'🇮🇶',rating:74},MAR:{name:'Marroc',flag:'🇲🇦',rating:83},USA:{name:'Estats Units',flag:'🇺🇸',rating:78},URU:{name:'Uruguai',flag:'🇺🇾',rating:85},ITA:{name:'Itàlia',flag:'🇮🇹',rating:85},BEL:{name:'Bèlgica',flag:'🇧🇪',rating:84},COL:{name:'Colòmbia',flag:'🇨🇴',rating:83},CHI:{name:'Xile',flag:'🇨🇱',rating:77},PAR:{name:'Paraguai',flag:'🇵🇾',rating:79},ECU:{name:'Equador',flag:'🇪🇨',rating:83},PER:{name:'Perú',flag:'🇵🇪',rating:76},VEN:{name:'Veneçuela',flag:'🇻🇪',rating:76},MEX:{name:'Mèxic',flag:'🇲🇽',rating:79}
};
// Representative home-kit tones for the tactical board, not match-day kit confirmations.
const rivalKitPrimary={
 PAN:'#df263d',JAM:'#f9ce35',HON:'#f6f6f6',CUW:'#1949ab',HAI:'#214ba8',GUA:'#73c9eb',CUB:'#d62e3c',GUY:'#f1cd28',LCA:'#46b9e8',VIN:'#f6d23a',ARU:'#66b6e8',PUR:'#d82f41',NCA:'#2875cc',GUF:'#19894c',DOM:'#e52d3c',SLV:'#2156bd',SUR:'#17864a',TRI:'#d93643',
 KOR:'#dc344b',JPN:'#2456c5',BRA:'#f8d435',URU:'#72c6e9',GER:'#f4f5f2',FRA:'#183f90',ESP:'#d72d36',POR:'#c82d39',NED:'#f48627',ENG:'#f3f5f5',ITA:'#2468c3',
 CHI:'#d63543',PAR:'#d94a49',ECU:'#f6d33c',COL:'#f7d33d',PER:'#f5f4ef',VEN:'#8e2547',BOL:'#168843',MEX:'#187a4c',USA:'#f3f5f7',CAN:'#d6293c',CRC:'#db3140',
 MAR:'#c72b39',NGA:'#15834e',SEN:'#f4f5ef',ALG:'#f2f4ee',EGY:'#d32d3e',TUN:'#f8f6ef',AUS:'#f6ca36',NZL:'#f7f7f3',CHN:'#dc3442',SAU:'#197c48',IRN:'#f4f5f0',QAT:'#842546',IDN:'#d83b43',
 IND:'#2875bd',UAE:'#f4f5f2',UZB:'#f2f4f8',IRQ:'#19914d',UKR:'#f3d238',NOR:'#d73146',SCO:'#193b6b',AUT:'#d83242',DEN:'#cf3041',CRO:'#de383f',SUI:'#d63543',BEL:'#ca303d',ARG:'#73c4e9',CAT:'#f4d33e',TBD:'#8e97a7'
};
const rivalKitYellow=new Set(['BRA','ECU','COL','AUS','UKR','CAT']);
function rivalKit(op='TBD'){
 const field=Object.hasOwn(rivalKitPrimary,op)?rivalKitPrimary[op]:rivalKitPrimary.TBD;
 return {field,keeper:rivalKitYellow.has(op)?'#703e9e':'#f5c64b'};
}
function rivalKitInk(hex){
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>.24?'#142e43':'#ffffff';
}
function rivalKitStyle(op,keeper=false){const kit=rivalKit(op),fill=keeper?kit.keeper:kit.field;return '--rival-color:'+fill+';--rival-ink:'+rivalKitInk(fill)}
const catalanStages=[
{name:'Nations League',year:2027,group:['CAT','NOR','SCO','AUT'],rounds:6,goal:'Acabar entre els dos primers del grup.',dates:['MAR','MAR','JUN','JUN','SET','SET'],days:[24,28,8,12,3,7],knockouts:[['Semifinal','DEN'],['Final','POR']]},
{name:'Eurocopa',year:2028,group:['CAT','CRO','DEN','SUI'],rounds:3,goal:'Superar la fase de grups.',dates:['JUN','JUN','JUN'],days:[12,17,22],knockouts:[['Vuitens de final','NED'],['Quarts de final','GER'],['Semifinal','FRA'],['Final','ESP']]},
{name:'Copa del Món',year:2030,group:['CAT','JPN','MAR','USA'],rounds:3,goal:'Superar la fase de grups.',dates:['JUN','JUN','JUN'],days:[10,15,20],knockouts:[['Setzens de final','COL'],['Vuitens de final','URU'],['Quarts de final','BRA'],['Semifinal','ENG'],['Final','ARG']]}
];
const argentinaStages=[
{name:'Agenda internacional',year:2027,group:['ARG','CHI','PAR','ECU'],rounds:10,goal:'Preparar las ventanas FIFA de 2027.',dates:[],days:[],knockouts:[]},
{name:'Copa América',year:2028,group:['ARG','ECU','PER','VEN'],rounds:3,goal:'Superar la fase de grupos.',dates:['JUN','JUN','JUN'],days:[12,17,22],knockouts:[['Cuartos de final','CHI'],['Semifinal','COL'],['Final','BRA']]},
{name:'Copa del Mundo',year:2030,group:['ARG','JPN','MAR','AUT'],rounds:3,goal:'Superar la fase de grupos.',dates:['JUN','JUN','JUN'],days:[10,15,20],knockouts:[['Dieciseisavos de final','USA'],['Octavos de final','URU'],['Cuartos de final','GER'],['Semifinal','FRA'],['Final','ESP']]}
];
let stages=teamCode==='CAT'?catalanStages:argentinaStages;
const nationalName=()=>teams[teamCode].name;
const formations={
 '4-3-3':[['POR',50,89],['LE',17,70],['DFC',39,72],['DFC',61,72],['LD',83,70],['MC',26,47],['MD',50,56],['MC',74,47],['EI',18,22],['DC',50,17],['ED',82,22]],
 '4-2-3-1':[['POR',50,89],['LE',17,71],['DFC',39,72],['DFC',61,72],['LD',83,71],['MD',34,54],['MD',66,54],['EI',17,31],['MP',50,32],['ED',83,31],['DC',50,13]],
 '3-4-2-1':[['POR',50,89],['DFC',24,72],['DFC',50,75],['DFC',76,72],['LE',13,48],['MC',38,52],['MC',62,52],['LD',87,48],['MP',33,29],['MP',67,29],['DC',50,13]],
 '4-4-2':[['POR',50,89],['LE',16,71],['DFC',38,72],['DFC',62,72],['LD',84,71],['EI',14,45],['MC',39,48],['MD',61,48],['ED',86,45],['DC',35,19],['DC',65,19]]
};
const tacticsConfig=[
['style','Estil de joc',[['control','Control i possessió'],['direct','Atac vertical'],['counter','Transició i contraatac']]],
['mentality','Mentalitat',[['balanced','Equilibrada'],['attack','Ofensiva'],['defend','Prudent']]],
['press','Pressió',[['medium','Mitjana'],['high','Alta'],['low','Bloc baix']]],
['tempo','Ritme',[['medium','Mitjà'],['high','Alt'],['low','Pausat']]],
['width','Amplitud ofensiva',[['normal','Equilibrada'],['wide','Amplia'],['narrow','Interior']]],
['defWidth','Amplitud defensiva',[['normal','Equilibrada'],['narrow','Proteger carril central'],['wide','Cerrar bandas']]],
['compact','Compactación',[['balanced','Equilibrada'],['tight','Bloque corto'],['loose','Bloque extendido']]]
];
const campaignKey=()=> 'argentina2030-campaign-'+teamCode;
const $=s=>document.querySelector(s);
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const round=n=>Math.round(n);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const currentStage=()=>stages[state.cycle];
const attrs=(p)=>state.playerData[p.id];
const avg=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0;
const initials=name=>name.split(' ').slice(0,2).map(x=>x[0]).join('').toUpperCase();
const shortName=name=>name==='Lamine Yamal'?'Lamine Yamal':name==='Dani Olmo'?'Dani Olmo':name.endsWith('García')?name[0]+'. García':name.split(' ').slice(-1)[0];
const groupLabel={GK:'Porters',D:'Defenses',M:'Migcampistes',F:'Davanters',U:'Sin posición'};
const flags={W:'V',D:'E',L:'D'};
function agendaFixtures(){return reality.windows.flatMap(w=>Array.from({length:w.max},(_,i)=>{
 const slot=w.id+'-'+(i+1),official=reality.matches[slot]||{},local=agendaEdits[slot]||{},f={...official,...local},date=f.date||'';
 const md=date||w.from;
 return {kind:'friendly',op:teams[f.op]?f.op:'TBD',home:false,day:Number(md.slice(8,10)),month:['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'][Number(md.slice(5,7))-1],label:'Fecha FIFA · '+w.label+' '+(i+1),slot,window:w.id,range:w.range,date,venue:f.venue||'Por definir',status:local.op||local.date||local.venue?'Escenario local':official.status||'Pendiente',source:official.source||'',confirmation:official.confirmation||'',revision:reality.version};
 }));}
function syncAgenda(c){
 if(c.cycle!==0)return c;
 const n=(c.records||[]).length+(c.match?1:0);
 const old=c.fixtures||[],head=old.slice(0,n).map(f=>f.slot?f:{...f,legacy:true});
 const used=new Set(head.map(f=>f.slot).filter(Boolean));
 c.fixtures=head.concat(agendaFixtures().filter(f=>!used.has(f.slot)));
 if(marchAgendaRevision&&c.marchAgendaRevision!==marchAgendaRevision.id){
  // Existing Japan board follows that opponent to the second match. Keep original boards untouched.
  if(c.boards?.['mar-1-JPN']&&!c.boards['mar-2-JPN'])c.boards['mar-2-JPN']=JSON.parse(JSON.stringify(c.boards['mar-1-JPN']));
  // Preserve the dates and contents of previously saved exercises, recalculating match-day offsets.
  const oldBase={'mar-1-JPN':'2027-03-26','mar-2-AUS':'2027-03-30'};
  for(const d of c.trainings||[]){
   if(!oldBase[d.fixture])continue;
   const date=d.date||drillShift(oldBase[d.fixture],d.day);
   if(!date)continue;
   const slot=date<='2027-03-25'?'mar-1':'mar-2';
   const f=c.fixtures.find(q=>q.slot===slot);
   if(f?.date&&f.op===confirmedMarch[slot]?.op){const day=drillDistance(date,f.date);if(day>=-8&&day<=8){d.fixture=slot+'-'+f.op;d.rival=teams[f.op].name;d.day=day;d.date=date}}
  }
  if(c.trainingView){
   const active=(c.trainings||[]).find(d=>d.id===c.trainingView.active);
   if(active){c.trainingView.fixture=active.fixture;c.trainingView.day=active.day}
   else{c.trainingView.marchV1=false;c.trainingView.active=''}
  }
  c.marchAgendaRevision=marchAgendaRevision.id;
 }
 c.agendaRevision=reality.version;
 if(!c.done&&c.records.length<c.fixtures.length){c.stageDone=false;c.stageResult=''}
 return c;
}
function fixturesFor(c){
 if(c===0)return agendaFixtures();
 const s=stages[c],x=s.group; return Array.from({length:s.rounds},(_,i)=>({kind:'group',op:x[1+i%3],home:i%2===0,day:s.days[i],month:s.dates[i],other:x.filter(t=>t!==teamCode&&t!==x[1+i%3]),label:'Jornada '+(i+1)}))
}
function newState(manager=storage('argentina2030-manager-name','Seleccionador')){
 let pd={}; players.forEach(p=>pd[p.id]={rating:p.rating,fitness:98,form:70,caps:0,goals:0}); 
 let squad=[];
 return {team:teamCode,manager,cycle:0,squad,squadPositions:{},lineup:Array(11).fill(null),formation:'4-3-3',tactics:{style:'control',mentality:'balanced',press:'medium',tempo:'medium',width:'normal'},fixtures:fixturesFor(0),records:[],history:[],playerData:pd,morale:82,stageDone:false,stageResult:'',match:null,done:false};
}
function readCampaign(){let saved=storage(campaignKey(),null);if(!saved&&teamCode==='CAT')saved=storage('sc2030-manager-v1',null);if(!saved||!saved.playerData||!saved.fixtures||!Array.isArray(saved.squad)||saved.team&&saved.team!==teamCode)saved=newState();
saved.team=teamCode;for(const old of saved.squad||[]){let id=canonicalId(old);if(id!==old&&saved.playerData[old]&&!saved.playerData[id])saved.playerData[id]=saved.playerData[old]}saved.squad=(saved.squad||[]).map(canonicalId);saved.lineup=(saved.lineup||[]).map(id=>id?canonicalId(id):null);if(saved.match){const m=saved.match;m.used=(m.used||[]).map(canonicalId);m.goals=(m.goals||[]).map(canonicalId);m.lineup=(m.lineup||saved.lineup).map(id=>id?canonicalId(id):null);m.squad=[...new Set([...(Array.isArray(m.squad)?m.squad:saved.squad).map(canonicalId),...m.used,...m.lineup.filter(Boolean)])].filter(id=>player(id));}for(const p of players)if(!saved.playerData[p.id])saved.playerData[p.id]={rating:p.rating,fitness:98,form:70,caps:0,goals:0};
saved.squad=[...new Set(saved.squad.filter(id=>player(id)))].slice(0,MAX_SQUAD);saved.lineup=(saved.lineup||[]).map(id=>saved.squad.includes(id)?id:null);
if(saved.match&&saved.match.lineup.some(id=>!id||!player(id))) saved.match=null;
if(saved.agendaRevision!==reality.version&&saved.playerData.prestianni?.rating===79&&!playerEdits.prestianni)saved.playerData.prestianni.rating=84;return syncAgenda(saved);}
let state=readCampaign();
function switchTeam(code){ /* Argentina es la única selección de este sitio. */ }
let page=typeof matchMedia==='function'&&matchMedia('(max-width: 760px)').matches?'home':'squad',filter='all',search='',showOnly=false,toastTimer,squadOrder='priority';
function save(){try{localStorage.setItem(campaignKey(),JSON.stringify(state));$('.save-status span').textContent=teamCode==='CAT'?'Partida desada':'Guardado local'}catch{$('.save-status span').textContent=teamCode==='CAT'?'Desament no disponible':'Guardado no disponible'}}
function notify(msg){let el=$('#toast');el.textContent=loc(msg);el.classList.add('toast-show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('toast-show'),2800)}
function roleScore(p,role){if(!p)return 0;if(p.roles.includes(role))return 1;if(role==='POR'||p.group==='GK')return .22;let defens=['LE','LD','DFC'],mid=['MC','MD','MP'],front=['EI','ED','DC'];if([defens,mid,front].some(a=>a.includes(role)&&p.roles.some(r=>a.includes(r))))return .82;if((role==='MP'||role==='EI'||role==='ED')&&p.roles.some(r=>['MP','EI','ED'].includes(r)))return .88;return .6}
function autoLineup(){const used=new Set();state.lineup=formations[state.formation].map(([role])=>{const p=state.squad.map(player).filter(p=>p&&!used.has(p.id)&&(role==='POR'?p.group==='GK':p.group!=='GK')).sort((a,b)=>effective(b,role)-effective(a,role))[0];if(p)used.add(p.id);return p?.id||null});save()}
function effective(p,role){const a=attrs(p);return (gameLevel(p)+(a.form-70)*.065)*(0.82+a.fitness*.0018)*roleScore(p,role)*(reportedOut(p)?.75:1)}
function upcoming(){return state.fixtures[state.records.length]||null}
function stageRecords(){return state.records}
function result(rec){return rec.gf>rec.ga?'W':rec.gf<rec.ga?'L':rec.winner?(rec.winner===teamCode?'W':'L'):'D'}
function stats(records){return {p:records.length,w:records.filter(r=>result(r)==='W').length,d:records.filter(r=>result(r)==='D').length,l:records.filter(r=>result(r)==='L').length,gf:records.reduce((n,r)=>n+r.gf,0),ga:records.reduce((n,r)=>n+r.ga,0)}}
function allRecords(){return state.history.flatMap(h=>h.records).concat(state.records)}
function tableData(){if(state.cycle===1&&state.copa2028?.copa&&state.fixtures.some(f=>f.copaId)){let c=state.copa2028.copa;return copaAPI().copaTable(c,c.groups.findIndex(g=>g.includes(teamCode)))}const grp=currentStage().group;let t=Object.fromEntries(grp.map(id=>[id,{id,p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0}]));
 function update(a,b,gf,ga){for(const [id,x,y] of [[a,gf,ga],[b,ga,gf]]){const v=t[id];v.p++;v.gf+=x;v.ga+=y;if(x>y){v.w++;v.pts+=3}else if(x===y){v.d++;v.pts++}else v.l++}}
 state.records.filter(r=>r.kind==='group').forEach(r=>{update(teamCode,r.op,r.gf,r.ga);if(r.other)update(...r.other)});
 return Object.values(t).sort((a,b)=>b.pts-a.pts||(b.gf-b.ga)-(a.gf-a.ga)||b.gf-a.gf||grp.indexOf(a.id)-grp.indexOf(b.id))}
function profile(ids=state.lineup,board=boardsFor()){const attack=[],mid=[],def=[],all=[];ids.forEach((id,i)=>{const p=player(id),a=boardPoint('attack',i,id,board,state.formation,ids),d=boardPoint('defense',i,id,board,state.formation,ids),role=formations[state.formation][i][0];const val=p?effective(p,p.roles.includes(role)?role:p.roles[0]):0;all.push(val);if(i===0){def.push(val);return}if(a.y<43)attack.push(val);else if(a.y<=70)mid.push(val);if(d.y>=57)def.push(val);else if(d.y>=32)mid.push(val)});const overall=avg(all),fallback=overall*.70;return {att:(attack.length?avg(attack):fallback)*clamp(.88+attack.length*.035,.88,1.08),mid:mid.length?avg(mid):fallback,def:(def.length?avg(def):fallback)*clamp(.83+def.length*.035,.85,1.06),overall}}

function nextLabel(f){return f?(f.slot?(f.date?f.date.split('-').reverse().join('/'):(f.range||'Fecha por definir')):f.day+' '+f.month+' '+currentStage().year):''}
function teamIcon(id){return id===teamCode?'<div class="team-symbol cat"></div>':'<div class="team-symbol">'+teams[id].flag+'</div>'}
function teamSmall(id){return id===teamCode?(teamCode==='CAT'?'🟨🟥':'🇦🇷'):teams[id].flag}
function top(title,sub='',right=''){return '<div class="page-top"><div><h1>'+title+'</h1>'+(sub?'<p class="page-sub">'+sub+'</p>':'')+'</div>'+right+'</div>'}
function btn(label,action,cls='secondary',extra=''){return '<button class="btn '+cls+'" data-action="'+action+'" '+extra+'>'+label+'</button>'}
function block(title,content,extra=''){return '<section class="card pad"><div class="section-header"><h2>'+title+'</h2>'+extra+'</div>'+content+'</section>'}
function tableHTML(full=false){const t=tableData();return '<div class="table-wrap"><table class="table-tight"><thead><tr><th>#</th><th>Selecció</th><th>PJ</th>'+(full?'<th>PG</th><th>PE</th><th>PP</th><th>GF</th><th>GC</th>':'')+'<th>DG</th><th>Pts</th></tr></thead><tbody>'+t.map((r,i)=>'<tr class="'+(r.id===teamCode?'cat-row':'')+'"><td class="rank">'+(i+1)+'</td><td>'+teamSmall(r.id)+' '+teams[r.id].name+'</td><td>'+r.p+'</td>'+(full?'<td>'+r.w+'</td><td>'+r.d+'</td><td>'+r.l+'</td><td>'+r.gf+'</td><td>'+r.ga+'</td>':'')+'<td>'+(r.gf-r.ga>0?'+':'')+(r.gf-r.ga)+'</td><td><b>'+r.pts+'</b></td></tr>').join('')+'</tbody></table></div>'}
function fixturesHTML(all=false){if(state.cycle===0)return agendaList(all);let start=all?0:Math.max(0,state.records.length-1),end=all?state.fixtures.length:Math.min(state.fixtures.length,start+4);return '<div class="fixture-list">'+state.fixtures.slice(start,end).map((f,i)=>{let r=state.records[start+i];return '<div class="fixture"><div class="date">'+f.day+'<br>'+f.month+'</div><div class="flag">'+teams[f.op].flag+'</div><div><b>'+teams[f.op].name+'</b><small>'+f.label+' · '+(f.home?'Local':'Visitant')+'</small></div>'+(r?'<span class="score-pill '+(result(r)==='W'?'win':result(r)==='L'?'loss':'')+'">'+r.gf+' – '+r.ga+(r.pens?' ('+r.pens+')':'')+'</span>':start+i===state.records.length?'<span class="badge yellow">Proper</span>':'<span class="score-pill">–</span>')+'</div>'}).join('')+'</div>'}
function nextCard(){let f=upcoming();if(state.cycle===0&&!state.stageDone&&f)return agendaHero(f);if(state.stageDone||!f)return '<div class="hero"><div class="hero-label"><span>CICLE COMPLETAT</span><span class="badge dark">'+currentStage().year+'</span></div><h1>'+escape(state.stageResult||'Fi de la competició')+'</h1><p style="color:#d3e1e8;margin:12px 0 22px">'+(state.done?'Has completat el projecte 2030. Consulta la teva trajectòria.':'Prepara la propera competició internacional.')+'</p>'+btn(state.done?'Veure trajectòria':'Avançar al proper cicle',state.done?'nav:history':'nextcycle','primary')+'</div>';
 return '<section class="hero"><div class="hero-label"><span>PROPER PARTIT · '+escape(f.label)+'</span><span class="badge dark">'+nextLabel(f)+'</span></div><div class="versus"><div>'+teamIcon(teamCode)+'<div class="team-name">'+nationalName()+'</div><div class="team-detail">Valoració '+round(profile().overall)+'</div></div><div class="vs-label">VS</div><div>'+teamIcon(f.op)+'<div class="team-name">'+teams[f.op].name+'</div><div class="team-detail">Valoració '+teams[f.op].rating+'</div></div></div><div class="hero-bottom"><small>'+ (f.copaId?escape(f.venue):(f.home?(teamCode==='CAT'?'Barcelona · Estadi nacional':'Buenos Aires · Estadio nacional'):'Partit a domicili'))+'<br>'+currentStage().name+' '+currentStage().year+'</small>'+btn(state.match?'Continuar partit':'Preparar partit','nav:'+ (state.match?'match':'tactics'),'primary')+'</div></section>'}
function statsHTML(){let s=stats(allRecords());return '<div class="stat-grid"><div class="stat"><div class="label">Valoració de l’11</div><div class="value">'+round(profile().overall)+'</div><small>Sobre 100</small></div><div class="stat"><div class="label">Confiança</div><div class="value">'+state.morale+'%</div><div class="progress"><i style="width:'+state.morale+'%"></i></div></div><div class="stat"><div class="label">Victòries</div><div class="value">'+s.w+'<span style="font-size:16px;color:var(--muted)"> / '+s.p+'</span></div><small>Trajectòria</small></div></div>'}
function homeView(){if(state.cycle===0)return workspaceHome();let f=upcoming(),r=allRecords(),best=state.squad.map(player).sort((a,b)=>attrs(b).rating-attrs(a).rating).slice(0,3);return top('Bienvenido, '+escape(state.manager.split(' ')[0]),'Armá tu propia Selección Argentina rumbo a 2030.','<div class="row-actions">'+btn('Elegir convocatoria','nav:squad','primary')+btn('Cambiar mi nombre','settings','secondary')+'</div>')+'<div class="card pad" style="margin-bottom:18px"><h2>Tu selección, tus decisiones</h2><p class="note" style="margin-top:8px">Elegí de 22 a 30 jugadores, sumá cualquier candidato que quieras y compartí tu lista con el cuerpo técnico. Cada integrante guarda su propia partida. Iglu es el espacio común para conversar.</p><div class="row-actions" style="margin-top:12px">'+btn('Añadir jugador','addplayer','secondary')+btn('Abrir Iglu','nav:iglu','secondary')+'</div></div><div class="layout"><div class="stack">'+nextCard()+statsHTML()+block('Calendari',fixturesHTML(),btn('Veure tots','nav:competition','secondary small'))+'</div><div class="stack">'+block('Classificació del grup',tableHTML(),'<span class="badge">Fase de grups</span>')+block('Objectiu del projecte','<h3>'+currentStage().goal+'</h3><div class="objective"><div class="objective-row"><span>Progrés del cicle</span><b>'+state.records.length+'/'+state.fixtures.length+'</b></div><div class="progress"><i style="width:'+Math.min(100,state.records.length/state.fixtures.length*100)+'%"></i></div></div><div class="mini-row" style="margin-top:15px"><span class="note">Últims partits</span><div class="form-strip">'+Array.from({length:5},(_,i)=>{let v=r.slice(-5)[i];return '<span class="form-dot '+(v?result(v):'')+'">'+(v?flags[result(v)]:'·')+'</span>'}).join('')+'</div></div>')+block('Jugadors clau','<div class="mini-list">'+best.map(p=>'<div class="mini-row"><div class="player-name"><div class="initials">'+initials(p.name)+'</div><div><b>'+escape(p.name)+'</b><small>'+p.roles[0]+' · '+ageOf(p)+' anys</small></div></div><span class="rating">'+attrs(p).rating+'</span></div>').join('')+'</div>',btn('Convocatòria','nav:squad','secondary small'))+'</div></div><p class="source-note">Simulació no oficial. Les competicions i valoracions de joc són fictícies. Les dades en línia es mostren per separat.</p>'}
function condition(p){let n=attrs(p).fitness;return '<div class="cond-bar"><div class="progress"><i style="width:'+n+'%;background:'+(n<65?'#b34a40':n<82?'#c59b31':'#258251')+'"></i></div>'+n+'%</div>'}
// Convocatoria: una pizarra libre, independiente del once y del entrenamiento.
const referenceSquadLayout={
 dibu:[8,44],rulli:[8,54],musso:[8,64],beltran_s:[8,74],
 vega:[29,11],taglia:[29,21],valentin:[29,31],licha:[29,44],medina:[29,54],
 anselmino:[17,70],troilo:[29,67],balerdi:[29,77],giay:[29,87],montiel:[43,93],
 alexis:[50,35],equif:[50,47],perrone:[50,61],palacios:[50,74],
 prestianni:[73,13],almada:[73,25],soulé:[73,51],enzo:[73,64],nico_paz:[73,82],mastan:[73,93],dibu_f:[59,91],
 julian_alvarez:[91,43],flaco_lopez:[91,56],santi_castro:[91,69]
};
let candidateDetailOpen=false;
let candidateScope='all',candidatePosition='all',selectedMapPlayer='',squadDrag=null,relationMode=false,relationFirst='',skipSquadClick=null;
function mapName(p){
 if(p.group==='U'&&p.id.startsWith('custom-'))return p.name;
 return ({dibu:'Dibu',licha:'Lisandro',alexis:'Alexis',equif:'Equi',enzo:'Enzo',almada:'Thiago',nico_paz:'Nico Paz',mastan:'Mastantuono',prestianni:'Prestianni',soulé:'Soulé',julian_alvarez:'Julián',flaco_lopez:'Flaco López',santi_castro:'Castro',dibu_f:'Giuliano',beltran_s:'Beltrán',valentin:'Barco'}[p.id]||displayShort(p));
}
function squadMapPoint(p){return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=5&&p.x<=95&&p.y>=7&&p.y<=94}
function cleanSquadPositions(raw,ids){
 const src=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
 return Object.fromEntries(ids.filter(id=>Object.hasOwn(src,id)&&squadMapPoint(src[id])).map(id=>[id,{x:Math.round(src[id].x*10)/10,y:Math.round(src[id].y*10)/10}]));
}
// Orientación del mapa: arco propio a la izquierda, ataque hacia la derecha.
const naturalSquadZones={
 POR:{x:[10,15,7],y:[47,60,34,73,21,86,13]},
 LE:{x:[29,20,37,24],y:[14,25,36,9,42]},
 LD:{x:[29,20,37,24],y:[87,76,65,93,59]},
 DFC:{x:[29,20,36,25],y:[43,63,53,31,75,20,85]},
 MD:{x:[45,39,51,43],y:[50,63,37,76,24]},
 MC:{x:[55,48,62,51],y:[43,57,30,70,50,81,20]},
 MP:{x:[69,63,75,66],y:[49,62,36,75,23,87,13]},
 EI:{x:[75,65,83,70],y:[15,27,38,9,48]},
 ED:{x:[75,65,83,70],y:[86,74,63,93,53]},
 DC:{x:[89,82,93,78],y:[49,62,36,75,23,86,13]},
 PD:{x:[53,44,62,34,73,22,85,10,93],y:[50,37,63,24,76,12,88]}
};
function squadNaturalRole(p){
 const groupDefaults={GK:'POR',D:'DFC',M:'MC',F:'DC'};
 return (Array.isArray(p?.roles)?p.roles:[]).find(r=>r!=='PD'&&Object.hasOwn(naturalSquadZones,r))||groupDefaults[p?.group]||'PD';
}
function freeSquadSlot(points,p){
 const occupied=Object.values(points),zone=naturalSquadZones[squadNaturalRole(p)],slots=[];
 // Cercanía al puesto primero; alternar carriles sin mover a los demás convocados.
 for(let i=0;i<zone.x.length;i++)for(let j=0;j<zone.y.length;j++)slots.push({x:zone.x[i],y:zone.y[j],cost:i*2.4+j});
 slots.sort((a,b)=>a.cost-b.cost);
 // Los nombres se leen mejor si los puntos tienen suficiente separación horizontal o vertical.
 const clearance=q=>occupied.length?Math.min(...occupied.map(v=>Math.max(Math.abs(q.x-v.x)/14,Math.abs(q.y-v.y)/11))):Infinity;
 let chosen=slots.find(q=>clearance(q)>=1);
 // En una zona muy poblada, priorizar una ficha libre y lo más próxima posible al rol.
 if(!chosen)chosen=slots.filter(q=>clearance(q)>0).sort((a,b)=>clearance(b)-clearance(a)||a.cost-b.cost)[0];
 if(!chosen){const fallback=[];for(let x=6;x<=94;x+=4)for(let y=8;y<=92;y+=4)fallback.push({x,y});chosen=fallback.sort((a,b)=>clearance(b)-clearance(a)||Math.hypot(a.x-zone.x[0],a.y-zone.y[0])-Math.hypot(b.x-zone.x[0],b.y-zone.y[0]))[0]}
 return {x:chosen.x,y:chosen.y};
}
function fillSquadPositions(ids,raw={},reference=false,roster=null){
 const points=cleanSquadPositions(raw,ids),known=roster?new Map(roster.map(p=>[p.id,p])):null;
 // Mantener el mapa anterior y todas las ubicaciones manuales o compartidas.
 if(reference)for(const id of ids){if(Object.hasOwn(referenceSquadLayout,id)&&!Object.hasOwn(points,id)){const [x,y]=referenceSquadLayout[id];points[id]={x,y}}}
 for(const id of ids)if(!Object.hasOwn(points,id))points[id]=freeSquadSlot(points,known?.get(id)||player(id));
 return points;
}
function squadPositions(){
 const reference=!state.squadPositions&&state.squad.length===reality.latest.ids.length&&state.squad.every(id=>latestIds.has(id));
 return state.squadPositions=fillSquadPositions(state.squad,state.squadPositions,reference);
}
function placeSquadPlayer(id,x,y){
 if(!state.squad.includes(id)||!Number.isFinite(x)||!Number.isFinite(y))return false;
 const pos=squadPositions();pos[id]={x:Math.round(clamp(x,5,95)*10)/10,y:Math.round(clamp(y,7,94)*10)/10};save();return true;
}
function addSquadPlayer(id,point=null){
 if(!player(id))return false;
 if(state.match)keepSimulationXI();
 if(state.squad.includes(id)){if(point)return placeSquadPlayer(id,point.x,point.y);return false}
 if(state.squad.length>=MAX_SQUAD){notify('Máximo 30 jugadores. Quitá uno antes de agregar otro.');return false}
 const points=squadPositions();state.squad.push(id);const q=point&&Number.isFinite(point.x)&&Number.isFinite(point.y)?{x:Math.round(clamp(point.x,5,95)*10)/10,y:Math.round(clamp(point.y,7,94)*10)/10}:freeSquadSlot(points,player(id));points[id]=q;selectedMapPlayer=id;save();return true;
}
function resetSquadFilters(){search='';filter='all';showOnly=false;candidateScope='all';candidatePosition='all';squadOrder='priority';selectedMapPlayer=''}
function cleanLinks(raw,ids){
 const allowed=new Set(ids),seen=new Set();
 return (Array.isArray(raw)?raw:[]).filter(pair=>{if(!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1]||!allowed.has(pair[0])||!allowed.has(pair[1]))return false;const key=JSON.stringify([...pair].sort());if(seen.has(key))return false;seen.add(key);return true}).slice(0,150);
}
function relationSVG(links,points){
 return '<svg class="relation-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+links.filter(([a,b])=>points[a]&&points[b]).map(([a,b])=>'<line x1="'+points[a].x+'" y1="'+points[a].y+'" x2="'+points[b].x+'" y2="'+points[b].y+'" vector-effect="non-scaling-stroke"/>').join('')+'</svg>';
}
function toggleRelation(a,b){
 if(!state.squad.includes(a)||!state.squad.includes(b)||a===b)return false;
 const links=cleanLinks(state.squadLinks,state.squad),i=links.findIndex(pair=>pair.includes(a)&&pair.includes(b));if(i>=0)links.splice(i,1);else links.push([a,b]);state.squadLinks=links;save();return true;
}
function stashRoster(){
 if(state.match)keepSimulationXI();
 if(!state.squad.length)return;
 const draft={at:Date.now(),squad:[...state.squad],points:squadPositions(),lineup:[...state.lineup],links:cleanLinks(state.squadLinks,state.squad),boards:state.boards||{}};
 const sig=JSON.stringify([draft.squad,draft.points,draft.lineup,draft.links,draft.boards]);
 state.savedRosterDrafts=[JSON.parse(JSON.stringify(draft)),...(Array.isArray(state.savedRosterDrafts)?state.savedRosterDrafts:[]).filter(d=>d&&JSON.stringify([d.squad,d.points,d.lineup,d.links,d.boards])!==sig)].slice(0,20);
}
function clearSquad(){stashRoster();state.squad=[];state.squadPositions={};state.squadLinks=[];state.lineup=Array(11).fill(null);state.boards={};relationMode=false;relationFirst='';resetSquadFilters();save();return true}
const OFFLINE_KEY='argentina2030-offline-v1';
function offlineFile(){return typeof location!=='undefined'&&location.protocol==='file:'}
// Never clear the user's work by entering/reloading the online game. Nueva is explicit.
function beginRosterSession(){if(state.match)keepSimulationXI()}
function restoreRoster(i){
 const draft=state.savedRosterDrafts?.[i];if(!draft||!Array.isArray(draft.squad))return false;
 stashRoster();state.squad=[...new Set(draft.squad.filter(id=>player(id)))].slice(0,MAX_SQUAD);state.squadPositions=fillSquadPositions(state.squad,draft.points);state.squadLinks=cleanLinks(draft.links,state.squad);state.lineup=Array.from({length:11},(_,i)=>state.squad.includes(draft.lineup?.[i])?draft.lineup[i]:null);state.boards=JSON.parse(JSON.stringify(draft.boards||{}));resetSquadFilters();save();return true;
}
function draftsModal(){const list=(state.savedRosterDrafts||[]).filter(d=>d&&Array.isArray(d.squad));modal('Recuperar convocatoria','<div class="choose-list">'+list.map((d,i)=>'<button class="choose-row" data-action="restoredraft:'+i+'"><b>'+d.squad.length+' jugadores</b><small>'+escape(new Date(d.at).toLocaleString('es-AR'))+'</small><span>Abrir ›</span></button>').join('')+'</div>',true)}
function quickAdd(value=search,point=null){
 const name=String(value||'').trim();if(!name||name.length>80||/[<>]/.test(name)||!slugify(name)){notify('Escribí un nombre válido.');return false}
 const existing=players.find(p=>norm(p.name)===norm(name)||norm(mapName(p))===norm(name));let id=existing?.id;
 if(!id){const matches=players.filter(p=>norm(p.name).includes(norm(name))||norm(mapName(p)).includes(norm(name)));if(matches.length===1)id=matches[0].id;else if(matches.length>1){notify('Elegí un jugador de los resultados o escribí el nombre completo.');return false}}
 if(!id){if(state.squad.length>=MAX_SQUAD){notify('Máximo 30 jugadores.');return false}const archivedPlayer=buildPlayers(teamCode,true).find(p=>norm(p.name)===norm(name));if(archivedPlayer){const next={...archived,ARG:archived.ARG.filter(i=>i!==archivedPlayer.id)};if(!put('argentina2030-archived',next))return false;archived.ARG=next.ARG;id=archivedPlayer.id;players=buildPlayers(teamCode)}else{const row=rowFromFields(name,null,'');if(!row)return false;const next={...additions,ARG:[...additions.ARG,row]};if(!put('argentina2030-added',next)){notify('No se pudo guardar el jugador.');return false}additions.ARG.push(row);players=buildPlayers(teamCode);id=row[0]}state.playerData[id]||={rating:player(id).rating,fitness:98,form:70,caps:0,goals:0}}
 if(!state.squad.includes(id)){if(!addSquadPlayer(id,point))return false}else if(point)placeSquadPlayer(id,point.x,point.y);
 search='';candidatePosition='all';if(candidateScope!=='youth'||!youthIds.has(id))candidateScope='all';selectedMapPlayer=id;render();$('#player-search')?.focus();return true;
}
function freeMapToken(p,point,readonly=false){
 const selected=!readonly&&selectedMapPlayer===p.id,n=readonly?null:availabilityOf(p),concern=n&&['baja','duda'].includes(n.status);
 const name=escape(mapName(p)),id=escape(p.id),full=escape(p.name);
 return '<div class="squad-free-token '+(selected?'selected ':'')+(p.group==='GK'?'keeper ':'')+(concern?'has-alert ':'')+'" data-mapped-player="'+id+'" style="left:'+point.x+'%;top:'+point.y+'%">'+
 (readonly?'<div class="squad-token-label"><b>'+name+'</b><i></i></div>':'<button type="button" class="squad-token-label" data-squad-token="'+id+'" aria-label="'+full+' · mover libremente con las flechas" aria-pressed="'+selected+'" title="'+full+' · arrastrar"><b>'+name+'</b><i></i></button>')+'</div>';
}
function squadMapHTML(received=null){
 const readonly=!!received,list=readonly?received.squad:state.squad.map(player).filter(Boolean),points=readonly?fillSquadPositions(list.map(p=>p.id),received.proposal?.squadMap,false,list):squadPositions();
 return '<div class="roster-map-scroll free-map-scroll"><div class="roster-pitch squad-free-pitch '+(readonly?'readonly-map':'')+'" '+(readonly?'':'id="free-squad-field"')+' aria-label="Campo de la convocatoria"><div class="roster-lines" aria-hidden="true"><i class="rp-mid"></i><i class="rp-circle"></i><i class="rp-pen left"></i><i class="rp-pen right"></i><i class="rp-six left"></i><i class="rp-six right"></i><i class="rp-arc left"></i><i class="rp-arc right"></i></div>'+
 relationSVG(cleanLinks(readonly?received.proposal?.squadLinks:state.squadLinks,list.map(p=>p.id)),points)+list.map(p=>freeMapToken(p,points[p.id],readonly)).join('')+'</div></div>';
}
function jumpSquadSection(section){
 const target=section==='list'?$('.squad-candidates'):section==='map'?$('.squad-map-card'):null;
 if(!target)return;
 target.scrollIntoView({block:'start',behavior:'auto'});
}
function squadSummary(){
 const n=state.squad.length,valid=n>=MIN_SQUAD&&n<=MAX_SQUAD;
 return '<div class="squad-summary-main"><div class="squad-total"><strong>'+n+'</strong><span>/ '+MAX_SQUAD+'</span></div><div><b>'+ (n===0?'Sin convocados':valid?'Convocatoria lista':n<MIN_SQUAD?'Faltan '+(MIN_SQUAD-n)+' para confirmar':'Supera el máximo')+'</b><small>22–30 jugadores</small></div></div>'+
 '<div class="squad-confirm">'+imageButtons('squad',!n,true)+btn('Ir al plan de partido','confirmsquad','primary',!valid?'disabled':'')+'</div>';
}
function squadActions(){return btn('Lista anterior','latestconfirm','secondary')+btn('Nueva','clearsquad','secondary',!state.squad.length?'disabled':'')+btn('Administrar jugadores','nav:scouting','secondary')}
function squadSelectedAction(){
 const p=state.squad.includes(selectedMapPlayer)?player(selectedMapPlayer):null;
 return p&&!relationMode?btn('Quitar '+escape(mapName(p)),'call:'+escape(p.id),'secondary small'):'';
}
function squadView(){
 return '<div class="squad-page">'+top('Convocatoria',upcoming()?'<button class="next-rival-link" data-action="nextrival">'+teamSmall(upcoming().op)+' '+escape(loc(teams[upcoming().op].name))+' · '+escape(nextLabel(upcoming()))+' · '+escape(upcoming().venue||'')+' <span>Ver rival →</span></button>':'','<div class="row-actions squad-header-actions" id="squad-actions">'+squadActions()+'</div>')+
 '<section class="card squad-summary" id="squad-summary" aria-live="polite">'+squadSummary()+'</section>'+
 (state.match?'<div class="notice" style="margin-bottom:12px">La convocatoria es editable. El partido simulado conserva su propia lista.</div>':'')+
 '<div class="squad-workbench free-squad-workbench"><section class="card squad-map-card"><div class="squad-map-header"><span class="map-free-hint">'+(relationMode?'Tocá dos fichas para unirlas o separarlas':'Ubicación inicial automática · movimiento libre')+'</span><div class="row-actions squad-map-actions"><span id="squad-selected-action">'+squadSelectedAction()+'</span><button class="btn secondary small '+(relationMode?'relation-active':'')+'" data-action="relations" aria-pressed="'+relationMode+'">Relacionar</button></div></div><div class="touch-board-hint"><span>Arrastrá las fichas con el dedo.</span><button class="btn secondary small squad-jump" data-action="squadmobile:list">↑ Jugadores</button></div><div id="squad-map">'+squadMapHTML()+'</div></section>'+
 '<section class="card squad-candidates" data-candidate-details="'+candidateDetailOpen+'"><div class="candidate-header"><div class="candidate-heading"><h2>Jugadores</h2><button class="btn secondary small candidate-detail-toggle" data-action="candidatedetails" aria-pressed="'+candidateDetailOpen+'">'+(candidateDetailOpen?'Menos datos':'Más datos')+'</button></div><div class="quick-add"><input type="search" id="player-search" maxlength="80" placeholder="Buscar o escribir nombre" value="'+escape(search)+'" aria-label="Buscar o agregar jugador"><button class="btn primary" data-action="quickadd" title="Agregar al mapa" aria-label="Agregar al mapa">+</button></div>'+
 '<div class="candidate-filters candidate-scope">'+[['all','Prioritarios'],['more','Más jugadores'],['youth','Juveniles'],['selected','Mi lista']].map(([id,label])=>'<button class="candidate-filter '+(candidateScope===id&&!search.trim()?'active':'')+'" data-action="squadscope:'+id+'" aria-pressed="'+(candidateScope===id&&!search.trim())+'">'+label+'</button>').join('')+'</div>'+
 candidatePositionControl()+
 ' <div id="radar-status" class="note" style="font-size:11px;padding:3px 0">'+radarStatusText()+'</div></div><div id="player-table" class="candidate-scroll" role="region" aria-label="Lista desplazable de jugadores" tabindex="0">'+playerTable()+'</div><div class="squad-scroll-footer"><span>Deslizá la lista</span><button type="button" class="btn secondary small squad-jump" data-action="squadmobile:map">Ver cancha ↓</button></div></section></div></div>';
}
// The default list is deliberately short: previous call-up, habitual internationals,
 // plus a maximum of five alternatives with current, documented club performances.
function isHabitual(p){return latestIds.has(p.id)||!reserveIds.has(p.id)&&reality.calls.filter(c=>c.ids.includes(p.id)).length>=2}
function spotlightEvidence(p,now=Date.now()){
 const recent=date=>{const t=Date.parse(date);return Number.isFinite(t)&&t<=now&&now-t<=21*864e5};
 if(availabilityOf(p)?.status==='baja'||reportedOut(p)||reserveIds.has(p.id))return null;
 const records=new Map(),record=m=>{
  if(!recent(m.date)||!(Number(m.minutes??m.min)>0))return;
  const key=String(m.date).slice(0,10)+'|'+norm(m.opponent||'');
  const before=records.get(key)||{};
  records.set(key,{...before,...Object.fromEntries(Object.entries(m).filter(([,v])=>v!=null&&v!==''))});
 };
 const f=feedFor(p);
 if(f?.status==='ok'&&now-f.updated<14*864e5)for(const m of f.matches||[])if(m.clubMatch===true)record(m);
 for(const m of radarEvidence[p.id]?.matches||[])record(m);
 for(const a of activitiesFor(p.id))if(a.status==='jugado'&&a.club&&/^https:\/\//.test(a.url||'')&&!/^(argentina|selecci[oó]n)/i.test(a.club))record(a);
 for(const r of weeklyReports||[])if(recent(r.end))for(const row of r.rows||[])if(row.id===p.id)for(const m of row.matches||[])if(m.status==='played'&&m.club&&/^https:\/\//.test(m.url||''))record(m);
 const matches=[...records.values()],ratings=matches.map(m=>Number(m.rating)).filter(n=>n>0&&n<=10),avgRating=ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:null;
 const contributions=matches.reduce((n,m)=>n+Math.max(0,Number(m.goals)||0)+Math.max(0,Number(m.assists)||0),0);
 const high=ratings.some(n=>n>=7.8)||ratings.length>=2&&avgRating>=7.2;
 const recentReports=reality.news.filter(n=>n.player===p.id&&n.watch&&/^rendimiento/i.test(n.type||'')&&recent(n.date)&&/^https:\/\//.test(n.url||'')).sort((a,b)=>b.date.localeCompare(a.date));
 const news=recentReports[0],curated=(reality.spotlightEditorial||[]).includes(p.id);
 const newest=matches.map(m=>m.date).concat(news?[news.date]:[]).sort().at(-1)||'',freshness=newest?Math.max(0,21-(now-Date.parse(newest))/864e5):0;
 if(high||contributions>=1){
  // Not a public rating; it is a deterministic signal that only orders the shortlist.
  return {score:100+(high?18:0)+Math.min(24,contributions*6)+Math.min(8,matches.length*2)+(avgRating!=null?Math.max(0,avgRating-6.8)*8:0)+freshness/3,date:newest,reason:contributions?contributions+' participaciones de gol recientes':'Buen rendimiento reciente'};
 }
 if(news)return {score:(curated?70:44)+freshness/2,date:news.date,reason:'Rendimiento documentado: '+news.title};
 return null;
}
function candidateGroups(now=Date.now()){
 const habitual=players.filter(isHabitual).sort((a,b)=>{
  if(latestIds.has(a.id)!==latestIds.has(b.id))return Number(latestIds.has(b.id))-Number(latestIds.has(a.id));
  if(latestIds.has(a.id))return reality.latest.ids.indexOf(a.id)-reality.latest.ids.indexOf(b.id);
  return callsFor(b).length-callsFor(a).length||compareCandidates(a,b,'priority');
 });
 const ids=new Set(habitual.map(p=>p.id));
 const focus=(reality.editorialFocus||[]).map(player).filter(p=>p&&!ids.has(p.id)).slice(0,5);
 const focusIds=new Set(focus.map(p=>p.id));
 const manual=focus.map(p=>({p,e:{...(spotlightEvidence(p,now)||{}),manual:true,reason:'Prioridad de seguimiento · no implica convocatoria ni rendimiento verificado'}}));
 const automatic=players.filter(p=>!ids.has(p.id)&&!focusIds.has(p.id)).map(p=>({p,e:spotlightEvidence(p,now)})).filter(q=>q.e).sort((a,b)=>b.e.score-a.e.score||b.e.date.localeCompare(a.e.date)||a.p.name.localeCompare(b.p.name,'es')).slice(0,5-focus.length);
 const ranked=[...manual,...automatic];
 const spotlight=ranked.map(q=>q.p),evidence=new Map(ranked.map(q=>[q.p.id,q.e]));
 for(const p of spotlight)ids.add(p.id);
 const projectedOrder=['juvenil_ignacio_ovando','facundo_herrera','juvenil_matias_satas','tobias_andrada','juvenil_santiago_espindola','juvenil_tomas_aranda','leonel_flores','juvenil_juan_cruz_meza','juvenil_lautaro_pereyra','juvenil_lucas_silva','juvenil_juan_miguel_arrayago','juvenil_giovanni_cantizano'];
 const projected=players.filter(p=>!ids.has(p.id)&&(youthIds.has(p.id)||p.id==='facundo_herrera')).sort((a,b)=>{const rank=p=>projectedOrder.includes(p.id)?projectedOrder.indexOf(p.id):999;return rank(a)-rank(b)||a.name.localeCompare(b.name,'es')});
 projected.forEach(p=>ids.add(p.id));
 const more=players.filter(p=>!ids.has(p.id)).sort((a,b)=>a.name.localeCompare(b.name,'es'));
 return {habitual,spotlight,projected,more,evidence};
}
function candidateList(groups=null){
 const query=norm(search);
 // Searching is global, even when another group has been selected.
 if(query)return players.filter(p=>norm(p.name).includes(query)||norm(mapName(p)).includes(query)).sort((a,b)=>{const rank=p=>norm(p.name)===query||norm(mapName(p))===query?0:norm(p.name).startsWith(query)?1:2;return rank(a)-rank(b)||compareCandidates(a,b,'priority')});
 if(candidateScope==='latest')return reality.latest.ids.map(player).filter(Boolean);
 if(candidateScope==='youth')return players.filter(p=>youthIds.has(p.id)).sort((a,b)=>compareCandidates(a,b,'priority'));
 if(candidateScope==='selected')return state.squad.map(player).filter(Boolean);
 groups||=candidateGroups();
 return candidateScope==='more'?groups.more:[...groups.habitual,...groups.spotlight,...groups.projected];
}
// Posición principal únicamente para organizar la búsqueda; la pizarra sigue siendo libre.
const candidatePositionGroups=[['GK','Arqueros'],['D','Defensores'],['M','Mediocampistas'],['F','Delanteros'],['U','Sin posición']];
function groupCandidatesByPosition(list,position='all'){
 const byGroup=new Map(candidatePositionGroups.map(([key])=>[key,[]]));
 for(const p of list) (byGroup.get(p.group)||byGroup.get('U')).push(p);
 return candidatePositionGroups.filter(([key])=>position==='all'||position===key)
  .map(([key,label])=>({key,label,players:byGroup.get(key)})).filter(g=>g.players.length);
}
function candidatePositionControl(){
 return '<label class="candidate-position-control" for="candidate-position">Posición <select id="candidate-position" aria-label="Filtrar jugadores por posición">'+
 [['all','Todas'],...candidatePositionGroups].map(([id,label])=>'<option value="'+id+'"'+(candidatePosition===id?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'+positionChips(candidatePosition,'squadposition');
}
function positionChips(active,action){return '<div class="position-chips" role="group" aria-label="Posición">'+[['all','Todos'],['GK','ARQ'],['D','DEF'],['M','MED'],['F','DEL'],['U','Otros']].map(([k,label])=>'<button type="button" data-action="'+action+':'+k+'" aria-pressed="'+(active===k)+'">'+label+'</button>').join('')+'</div>'}
function playerTable(){
 const main=candidateScope==='all'&&!search.trim(),groups=main||candidateScope==='more'&&!search.trim()?candidateGroups():null,list=candidateList(groups),sections=groupCandidatesByPosition(list,candidatePosition);
 return sections.map(({key,label,players:members})=>{let lastSection='';
 return '<section class="candidate-position-group" aria-label="'+label+'"><h3 class="candidate-position-heading">'+label+'</h3>'+members.map(p=>{
 const selected=state.squad.includes(p.id),n=availabilityOf(p),clubForm=clubFormSignal(p),formLabel=formDirectionLabel(clubForm),alert=n&&['baja','duda'].includes(n.status);
 const section=main?(groups.evidence.has(p.id)?(groups.evidence.get(p.id).manual?'En observación':'En buen momento'):groups.projected.includes(p)?'Proyección · Sub-20 y jóvenes':'Habituales'):'';
 const heading=section&&section!==lastSection?'<div class="candidate-section">'+section+'</div>':'';lastSection=section;
 const info=groups?.evidence.get(p.id),rad=radarEvidence[p.id]?.matches?.find(m=>Date.parse(m.date)>=Date.now()-21*864e5),reason=info?' title="'+escape(info.reason)+'"':'';
 return heading+'<article class="candidate-row free-candidate-row '+(selected?'is-selected':'')+'" data-squad-candidate="'+escape(p.id)+'">'+
 ('<button type="button" class="candidate-drag" data-squad-candidate="'+escape(p.id)+'" title="Arrastrar al mapa" aria-label="Arrastrar '+escape(p.name)+' al mapa">⠿</button>')+
 '<button type="button" class="candidate-pick" data-action="call:'+escape(p.id)+'" aria-pressed="'+selected+'" aria-label="'+(selected?'Quitar ':'Convocar ')+escape(p.name)+(formLabel?' · '+formLabel:'')+'" '+'><span class="candidate-body"><span class="candidate-identity"><span class="candidate-name">'+escape(p.name)+'</span>'+formIndicatorHTML(clubForm)+'</span><span class="candidate-meta"'+reason+'>'+escape(displayClub(p))+'<span class="candidate-extra">'+(clubForm.latest&&(!rad||clubForm.latest.date>=String(rad.date).slice(0,10))?' · '+escape([clubForm.latest.minutes!=null?clubForm.latest.minutes+' min':'',clubForm.latest.goals?clubForm.latest.goals+' G':'',clubForm.latest.assists?clubForm.latest.assists+' A':''].filter(Boolean).join(' · ')):'')+(rad&&(!clubForm.latest||String(rad.date).slice(0,10)>clubForm.latest.date)?' · '+escape((rad.min||0)+' min vs. '+rad.opponent):'')+((youthIds.has(p.id)||p.id==='facundo_herrera')&&!latestIds.has(p.id)&&candidateScope!=='youth'?' · Proyección':'')+'</span></span>'+(alert?'<span class="candidate-alert">'+escape(availabilityLabel(p))+'</span>':'')+'</span><span class="candidate-right">'+'<span class="candidate-toggle '+(selected?'selected':'')+'" aria-hidden="true">'+(selected?'✓':'+')+'</span></span></button>'+
 '<button type="button" class="candidate-info" data-action="profile:'+escape(p.id)+'" aria-label="Ficha de '+escape(p.name)+'" title="Ver ficha">ⓘ</button></article>';
 }).join('')+'</section>';
 }).join('')+(!sections.length?'<div class="candidate-empty">'+(list.length?'Sin resultados en esta posición':search.trim()?btn('Sumar '+escape(search.trim()),'quickadd','primary block'):'Sin resultados')+'</div>':'');
}
function radarStatusText(){return radarStatus?.day?'Radar · '+escape(radarStatus.day.split('-').reverse().join('/'))+' · '+(radarStatus.scanned||0)+' partidos revisados':'Radar diario · próxima revisión automática'}
function refreshSquadCandidates(changedId=''){
 const status=$('#radar-status');if(status)status.innerHTML=radarStatusText();
 const el=$('#player-table');if(!el)return;
 if(changedId&&candidateScope!=='selected'){
  const row=[...document.querySelectorAll('#player-table article[data-squad-candidate]')].find(x=>x.dataset.squadCandidate===changedId),pick=row?.querySelector('.candidate-pick'),mark=pick?.querySelector('.candidate-toggle');
  if(row&&pick&&mark){const selected=state.squad.includes(changedId);row.classList.toggle('is-selected',selected);pick.setAttribute('aria-pressed',String(selected));pick.setAttribute('aria-label',(selected?'Quitar ':'Convocar ')+player(changedId).name+(pick.querySelector('.form-indicator')?' · '+pick.querySelector('.form-indicator').title:''));mark.classList.toggle('selected',selected);mark.textContent=selected?'✓':'+';return}
 }
 const scroll=el.scrollTop||0;el.innerHTML=playerTable();el.scrollTop=scroll;
}
function refreshSquadSelection(changedId=''){
 if(page!=='squad'||!$('#squad-map'))return render();
 let table=$('#player-table'),field=$('#squad-map .roster-map-scroll'),scrollX=field?.scrollLeft||0;
 $('#squad-summary').innerHTML=squadSummary();$('#squad-map').innerHTML=squadMapHTML();$('#squad-actions').innerHTML=squadActions();refreshSquadCandidates(changedId);const action=$('#squad-selected-action');if(action)action.innerHTML=squadSelectedAction();
 let next=$('#squad-map .roster-map-scroll');if(next)next.scrollLeft=scrollX;$('#nav-count').textContent=state.squad.length+'/'+MAX_SQUAD;save();
}
function selectSquadToken(id){
 selectedMapPlayer=id;
 const action=$('#squad-selected-action');if(action)action.innerHTML=squadSelectedAction();
 document.querySelectorAll('#free-squad-field [data-mapped-player]').forEach(el=>{const yes=el.dataset.mappedPlayer===id;el.classList.toggle('selected',yes);el.querySelector('[data-squad-token]')?.setAttribute('aria-pressed',String(yes))});
}
// Touch assistance is limited to the nearest visible token; mouse hit testing is unchanged.
function nearestTouchToken(e,field,selector){
 if(e.pointerType!=='touch'||!field?.querySelectorAll)return null;
 let best=null,distance=23;
 for(const el of field.querySelectorAll(selector)){
  const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;
  const d=Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
  if(d<distance){best=el;distance=d}
 }
 return best;
}
function fieldPoint(rect,x,y){return {x:clamp((x-rect.left)/rect.width*100,5,95),y:clamp((y-rect.top)/rect.height*100,7,94)}}
function overField(rect,x,y){return x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom}
document.addEventListener('pointerdown',e=>{
 if(page!=='squad'||squadDrag||e.isPrimary===false||(e.pointerType==='mouse'&&e.button!==0))return;
 const field=$('#free-squad-field'),token=e.target.closest?.('[data-squad-token]')||nearestTouchToken(e,e.target.closest?.('#free-squad-field'),'[data-squad-token]'),handle=e.target.closest?.('.candidate-drag[data-squad-candidate]');if(!field||!token&&!handle)return;
 const el=token||e.target.closest('button')||handle,id=token?token.dataset.squadToken:handle.dataset.squadCandidate;if(!player(id))return;
 const pos=token?squadPositions()[id]:null,rect=field.getBoundingClientRect();
 if(!rect.width||!rect.height||token&&!pos)return;
 squadDrag={id,el,field,pointer:e.pointerId,kind:token?'token':'candidate',startX:e.clientX,startY:e.clientY,pos,rect,moved:false,ghost:null,wrap:token?.closest('[data-mapped-player]')};
 if(token){selectSquadToken(id);if(e.pointerType==='touch')e.preventDefault()}
 el.setPointerCapture?.(e.pointerId);
});
document.addEventListener('pointermove',e=>{
 const v=squadDrag;if(!v||v.pointer!==e.pointerId)return;
 if(!v.moved&&Math.hypot(e.clientX-v.startX,e.clientY-v.startY)<5)return;
 v.moved=true;e.preventDefault();
 if(v.kind==='token'){
  v.next={x:clamp(v.pos.x+(e.clientX-v.startX)/v.rect.width*100,5,95),y:clamp(v.pos.y+(e.clientY-v.startY)/v.rect.height*100,7,94)};
  v.wrap.style.left=v.next.x+'%';v.wrap.style.top=v.next.y+'%';v.wrap.classList.add('dragging');const rel=v.field.querySelector('.relation-lines');if(rel)rel.outerHTML=relationSVG(cleanLinks(state.squadLinks,state.squad),{...squadPositions(),[v.id]:v.next});
 }else{
  if(!v.ghost){v.ghost=document.createElement('div');v.ghost.className='squad-drag-ghost';v.ghost.textContent=mapName(player(v.id));document.body.append(v.ghost)}
  v.ghost.style.left=e.clientX+'px';v.ghost.style.top=e.clientY+'px';
  const rect=v.field.getBoundingClientRect();v.field.classList.toggle('drop-target',overField(rect,e.clientX,e.clientY));
 }
},{passive:false});
function endSquadDrag(e,cancel=false){
 const v=squadDrag;if(!v||v.pointer!==e.pointerId)return;squadDrag=null;
 v.ghost?.remove();v.field.classList.remove('drop-target');if(v.moved){skipSquadClick=v.el;setTimeout(()=>{if(skipSquadClick===v.el)skipSquadClick=null},400)}
 if(v.kind==='token'){
  v.wrap.classList.remove('dragging');
  if(v.moved&&v.next&&!cancel){placeSquadPlayer(v.id,v.next.x,v.next.y);selectSquadToken(v.id)}
  else if(cancel){v.wrap.style.left=v.pos.x+'%';v.wrap.style.top=v.pos.y+'%';const rel=v.field.querySelector('.relation-lines');if(rel)rel.outerHTML=relationSVG(cleanLinks(state.squadLinks,state.squad),squadPositions())}
  return;
 }
 if(!v.moved||cancel)return;
 const rect=v.field.getBoundingClientRect();
 if(overField(rect,e.clientX,e.clientY)&&addSquadPlayer(v.id,fieldPoint(rect,e.clientX,e.clientY))){selectedMapPlayer=v.id;refreshSquadSelection()}
}
document.addEventListener('pointerup',e=>endSquadDrag(e));
document.addEventListener('pointercancel',e=>endSquadDrag(e,true));
document.addEventListener('lostpointercapture',e=>endSquadDrag(e,true));
document.addEventListener('click',e=>{if(skipSquadClick&&skipSquadClick.contains(e.target)){e.stopImmediatePropagation();e.preventDefault();skipSquadClick=null}},true);
document.addEventListener('click',e=>{
 if(page!=='squad')return;
 const t=e.target.closest?.('[data-squad-token]');
 if(t){const id=t.dataset.squadToken;selectSquadToken(id);if(relationMode){if(relationFirst&&relationFirst!==id){toggleRelation(relationFirst,id);relationFirst='';refreshSquadSelection()}else{relationFirst=relationFirst===id?'':id;selectSquadToken(relationFirst)}}return}
 const f=e.target.closest?.('#free-squad-field');if(f&&!e.target.closest('[data-mapped-player]')&&search.trim()&&!relationMode){quickAdd(search,fieldPoint(f.getBoundingClientRect(),e.clientX,e.clientY))}
});
document.addEventListener('keydown',e=>{
 if(page!=='squad')return;
 if(e.target.id==='player-search'&&e.key==='Enter'){e.preventDefault();quickAdd();return}
 const t=e.target.closest?.('[data-squad-token]');if(!t)return;const id=t.dataset.squadToken,q=squadPositions()[id];if(!q)return;
 if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();toggleCall(id);return}
 if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();
 const d=e.shiftKey?5:1.5;if(placeSquadPlayer(id,q.x+(e.key==='ArrowRight'?d:e.key==='ArrowLeft'?-d:0),q.y+(e.key==='ArrowDown'?d:e.key==='ArrowUp'?-d:0))){const p=state.squadPositions[id],el=t.closest('[data-mapped-player]');el.style.left=p.x+'%';el.style.top=p.y+'%';selectSquadToken(id)}
});
const phases=['attack','defense','press','build'];
const phaseName={attack:'Con balón · ataque',defense:'Sin balón · defensa',press:'Presión vs Salida rival',build:'Salida nuestra vs Presión'};
const phaseState=value=>Object.fromEntries(phases.map(p=>[p,value]));
const specialPhase=phase=>phase==='press'||phase==='build';
// El arco de Argentina está abajo; las posiciones son puntos de partida, nunca restricciones.
const tacticalPresets={
 press:[['POR',50,90],['LE',15,62],['DFC',39,64],['DFC',61,64],['LD',85,62],['MD',35,49],['MD',65,49],['EI',19,33],['MP',50,33],['ED',81,33],['DC',50,20]],
 build:[['POR',50,90],['LE',12,74],['DFC',40,81],['DFC',57,81],['LD',86,72],['MD',26,64],['MD',44,63],['EI',15,49],['MP',36,49],['ED',72,48],['DC',40,33]],
 build4312:[['POR',50,90],['LE',12,74],['DFC',40,81],['DFC',57,81],['LD',86,72],['MC',21,64],['MD',40,65],['MC',61,60],['MP',28,47],['DC',22,32],['DC',53,35]]
};
function initialRivals(phase){
 const coords=phase==='press'?[[50,8],[12,18],[38,19],[62,19],[88,18],[35,29],[65,29],[16,39],[50,38],[84,39],[50,46]]:
 phase==='build'?[[50,8],[15,29],[38,28],[62,28],[85,29],[35,47],[65,47],[23,62],[50,63],[77,62],[49,76]]:
 [[50,8],[15,22],[38,22],[62,22],[85,22],[36,35],[64,35],[20,49],[50,49],[80,49],[50,62]];
 return coords.map(([x,y],i)=>({x,y,...(i===0?{keeper:true}:{})}));
}
function initialBoardBall(phase){return ({attack:{x:55,y:47},defense:{x:55,y:39},press:{x:50,y:12},build:{x:50,y:86}})[phase]||null}
function specialBoardPositions(phase,ids,lookup,board={}){
 if(!specialPhase(phase))return {};
 const preset=phase==='build'&&board.buildShape==='4-3-1-2'?'build4312':phase,
       slots=tacticalPresets[preset].map(([role,x,y])=>({role,x,y})),
       selected=[...new Set(ids.filter(Boolean))].map(lookup).filter(Boolean),
       assigned=drillSlotAssignment(slots,selected,[],'presion');
 const used=new Set(assigned.filter(Boolean).map(p=>p.id));
 // Un once libre puede no coincidir con los roles previstos; ningún titular queda fuera.
 for(const p of selected.filter(p=>!used.has(p.id))){
  const candidates=slots.map((q,i)=>({q,i})).filter(({i})=>!assigned[i]);
  const target=candidates.find(({q})=>p.group==='GK'?q.role==='POR':q.role!=='POR')||candidates[0];
  if(target)assigned[target.i]=p;
 }
 return Object.fromEntries(slots.flatMap((q,i)=>assigned[i]?[[assigned[i].id,{x:q.x,y:q.y}]]:[]));
}

const shirtHistory=id=>reality.shirtHistory?.[id]||[];
function shirtNumber(id){const v=state.shirtOverrides?.[id];return Number.isInteger(v)&&v>=1&&v<=99?v:shirtHistory(id)[0]?.number??null}
function boardKey(){const f=planContext();return planKey(f)+'-'+(f.op||'TBD')}
function boardsFor(){state.boards||={};const b=state.boards[boardKey()]||={};for(const phase of phases)if(!b[phase]||typeof b[phase]!=='object'||Array.isArray(b[phase]))b[phase]={};return b}
function validPoint(p){return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=5&&p.x<=95&&p.y>=5&&p.y<=95}
let selectedRival=phaseState(-1);
const blankAnnotation=()=>({ball:null,ballHidden:true,arrows:[]});
let arrowMode=phaseState(false),arrowStart=phaseState(null),arrowDrawing=null;
const roundedBoardPoint=p=>({x:Math.round(clamp(p.x,5,95)*10)/10,y:Math.round(clamp(p.y,5,95)*10)/10});
function cleanBoardAnnotations(raw){
 return Object.fromEntries(phases.map(phase=>{
  const q=raw?.[phase],ball=validPoint(q?.ball)?roundedBoardPoint(q.ball):q?.ballHidden===true||(specialPhase(phase)&&q?.ball===null)?null:initialBoardBall(phase);
  const arrows=(Array.isArray(q?.arrows)?q.arrows:[]).filter(a=>validPoint(a?.from)&&validPoint(a?.to)&&Math.hypot(a.from.x-a.to.x,a.from.y-a.to.y)>=2).slice(0,40).map(a=>({from:roundedBoardPoint(a.from),to:roundedBoardPoint(a.to)}));
  return [phase,{ball,arrows,...(ball===null?{ballHidden:true}:{})}];
 }));
}
function annotationsFor(){const b=boardsFor();b.annotations=cleanBoardAnnotations(b.annotations);return b.annotations}
function toggleBoardBall(phase){if(!phases.includes(phase))return false;const a=annotationsFor()[phase];a.ball=a.ball?null:initialBoardBall(phase);if(a.ball)delete a.ballHidden;else a.ballHidden=true;arrowMode[phase]=false;arrowStart[phase]=null;save();render();return true}
function moveBoardBall(phase,x,y){if(!phases.includes(phase)||!Number.isFinite(x)||!Number.isFinite(y))return false;const a=annotationsFor()[phase];if(!a.ball)return false;a.ball=roundedBoardPoint({x,y});save();return true}
function addBoardArrow(phase,from,to){if(!phases.includes(phase)||!validPoint(from)||!validPoint(to)||Math.hypot(from.x-to.x,from.y-to.y)<2)return false;const a=annotationsFor()[phase];if(a.arrows.length>=40){notify('Hasta 40 flechas por pizarra.');return false}a.arrows.push({from:roundedBoardPoint(from),to:roundedBoardPoint(to)});save();return true}
function undoBoardArrow(phase,all=false){if(!phases.includes(phase))return false;const a=annotationsFor()[phase];if(!a.arrows.length)return false;if(all)a.arrows=[];else a.arrows.pop();save();render();return true}
function toggleArrowMode(phase){if(!phases.includes(phase))return;const enabled=!arrowMode[phase];arrowMode=phaseState(false);arrowStart=phaseState(null);arrowMode[phase]=enabled;render()}
// The saved tactical plan always uses the same canonical vertical coordinates.
// Horizontal view rotates the coordinates, never the player labels or the saved plan.
let planPitchHorizontal=storage('argentina2030-pitch-view-v1','vertical')==='horizontal';
function boardViewPoint(p,horizontal=false){return p&&horizontal?{...p,x:100-p.y,y:p.x}:p}
function boardCanonicalPoint(p,horizontal=false){return p&&horizontal?{...p,x:p.y,y:100-p.x}:p}
function boardIsHorizontal(pitch){return pitch?.dataset?.orientation==='horizontal'}
function boardKeyMove(p,key,step,horizontal=false){
 const q=boardViewPoint(p,horizontal);
 return {x:clamp(q.x+(key==='ArrowRight'?step:key==='ArrowLeft'?-step:0),5,95),y:clamp(q.y+(key==='ArrowDown'?step:key==='ArrowUp'?-step:0),5,95)};
}
function boardMarksHTML(phase,raw,readonly=false,horizontal=false){
 const marks=cleanBoardAnnotations(raw)[phase],ball=boardViewPoint(marks.ball,horizontal),arrows=marks.arrows.map(a=>({from:boardViewPoint(a.from,horizontal),to:boardViewPoint(a.to,horizontal)})),marker='movement-head-'+phase+(readonly?'-received':'-live');
 const lines=arrows.map(a=>'<line x1="'+a.from.x+'" y1="'+a.from.y+'" x2="'+a.to.x+'" y2="'+a.to.y+'" marker-end="url(#'+marker+')"/>').join('');
 const origin=boardViewPoint(arrowStart[phase],horizontal),draft=!readonly&&origin?'<circle class="arrow-origin" cx="'+origin.x+'" cy="'+origin.y+'" r="1.5"/>':'';
 return '<svg class="movement-arrows" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="'+marker+'" markerWidth="4.2" markerHeight="4.2" refX="3.6" refY="2.1" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0 L4.2 2.1 L0 4.2 Z"/></marker></defs>'+lines+draft+(!readonly?'<line class="movement-preview" visibility="hidden" marker-end="url(#'+marker+')"/>':'')+'</svg>'+(ball?(readonly?'<span class="board-ball" style="left:'+ball.x+'%;top:'+ball.y+'%" aria-hidden="true"></span>':'<button class="board-ball" type="button" data-board-ball="true" data-phase="'+phase+'" style="left:'+ball.x+'%;top:'+ball.y+'%" aria-label="Pelota · arrastrar libremente" title="Pelota"></button>'):'');
}
function boardAnnotationControls(phase){
 const a=annotationsFor()[phase],active=arrowMode[phase];
 return '<div class="annotation-toolbar">'+btn(a.ball?'⚽ Quitar pelota':'⚽ + Pelota','boardball:'+phase,'secondary small ball-tool','aria-pressed="'+!!a.ball+'" title="'+(a.ball?'Quitar pelota de esta pizarra':'Añadir pelota a esta pizarra')+'"')+btn(active?'Terminar flechas':'↗ Flecha','boardarrow:'+phase,'secondary small '+(active?'annotation-active':''),'aria-pressed="'+active+'"')+btn('Deshacer flecha','boardundo:'+phase,'secondary small',a.arrows.length?'':'disabled')+(a.arrows.length>1?btn('Borrar flechas','boardcleararrows:'+phase,'secondary small'):'')+(active?'<small class="note annotation-hint">Arrastrá para dibujar o tocá dos puntos.</small>':'')+'</div>';
}
function arrowPoint(e,rect,horizontal=false){return roundedBoardPoint(boardCanonicalPoint({x:(e.clientX-rect.left)/Math.max(1,rect.width)*100,y:(e.clientY-rect.top)/Math.max(1,rect.height)*100},horizontal))}
function startBoardArrow(e,pitch,phase){
 const rect=pitch.getBoundingClientRect(),horizontal=boardIsHorizontal(pitch),point=arrowPoint(e,rect,horizontal),start=arrowStart[phase]||point;
 arrowDrawing={pitch,phase,rect,horizontal,start,point,hadStart:!!arrowStart[phase],pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
 e.preventDefault();pitch.setPointerCapture?.(e.pointerId);
}
function updateBoardArrow(e){
 const a=arrowDrawing;if(!a||a.pointer!==e.pointerId)return false;
 if(Math.hypot(e.clientX-a.x,e.clientY-a.y)>=4)a.moved=true;e.preventDefault();
 const start=boardViewPoint(a.start,a.horizontal),to=boardViewPoint(arrowPoint(e,a.rect,a.horizontal),a.horizontal),line=a.pitch.querySelector('.movement-preview');
 if(line){line.setAttribute('x1',start.x);line.setAttribute('y1',start.y);line.setAttribute('x2',to.x);line.setAttribute('y2',to.y);line.setAttribute('visibility','visible')}return true;
}
function endBoardArrow(e,cancel=false){
 const a=arrowDrawing;if(!a||a.pointer!==e.pointerId)return false;arrowDrawing=null;
 if(!cancel){const to=arrowPoint(e,a.rect,a.horizontal);if(a.moved||a.hadStart){addBoardArrow(a.phase,a.start,to);arrowStart[a.phase]=null}else arrowStart[a.phase]=a.point}
 const line=a.pitch.querySelector('.movement-preview');if(line)line.setAttribute('visibility','hidden');
 // Suppress the synthetic click from releasing on a player.
 skipArrowClick=true;setTimeout(()=>{skipArrowClick=false},400);render();return true;
}
let skipArrowClick=false;
function cleanRivals(raw){
 return Object.fromEntries(phases.map(phase=>{
  let hasKeeper=false;
  const points=(Array.isArray(raw?.[phase])?raw[phase]:specialPhase(phase)?initialRivals(phase):[]).filter(validPoint).slice(0,11).map(p=>{
   const point={x:Math.round(p.x*10)/10,y:Math.round(p.y*10)/10};
   if(p.keeper===true&&!hasKeeper){point.keeper=true;hasKeeper=true}return point;
  });
  return [phase,points];
 }));
}
function rivalsFor(){const b=boardsFor();b.rivals=cleanRivals(b.rivals);return b.rivals}
function rivalPoint(phase,index){return rivalsFor()[phase]?.[index]}
function freeRivalPoint(phase,existing){
 const used=[...existing,...state.lineup.flatMap((id,i)=>id?[boardPoint(phase,i)]:[])],grid=[];
 for(const y of [12,25,39,53,67,81,91])for(const x of [12,31,50,69,88])grid.push({x,y});
 const distance=p=>used.length?Math.min(...used.map(q=>Math.hypot(p.x-q.x,p.y-q.y))):100;
 return grid.find(p=>p.y<=53&&distance(p)>13)||grid.sort((a,b)=>distance(b)-distance(a))[0];
}
function addRivals(phase,all=false){
 if(!phases.includes(phase))return false;const r=rivalsFor(),points=r[phase];
 if(all){
  // Mirrored perspective: the opposing goal is at the top of either board.
  r[phase]=initialRivals(phase);
  selectedRival[phase]=-1;
 }else{
  if(points.length>=11)return false;points.push(freeRivalPoint(phase,points));selectedRival[phase]=points.length-1;
 }
 save();render();return true;
}
function moveRival(phase,index,x,y){
 if(!phases.includes(phase)||!Number.isInteger(index)||!Number.isFinite(x)||!Number.isFinite(y))return false;
 const r=rivalsFor();if(!r[phase][index])return false;r[phase][index]={...r[phase][index],x:Math.round(clamp(x,5,95)*10)/10,y:Math.round(clamp(y,5,95)*10)/10};save();return true;
}
function removeRivals(phase,all=false,index=selectedRival[phase]){
 if(!phases.includes(phase))return false;const r=rivalsFor(),points=r[phase];if(!points.length)return false;
 if(all)r[phase]=[];else points.splice(index>=0&&index<points.length?index:points.length-1,1);
 selectedRival[phase]=-1;save();render();return true;
}
function selectRival(phase,index){
 selectedRival[phase]=index;document.querySelectorAll('.board-rival-token[data-phase="'+phase+'"]').forEach(t=>{let on=Number(t.dataset.rivalIndex)===index;t.classList.toggle('selected',on);t.setAttribute('aria-pressed',String(on))});
}
function rivalTokens(phase,raw,readonly=false,op=planContext().op,horizontal=false){
 const points=cleanRivals(raw)[phase].map(p=>boardViewPoint(p,horizontal));
 return points.map((p,i)=>{
  const cls='board-rival-token'+(p.keeper?' board-rival-keeper':''),label=p.keeper?'Arquero rival':'Ficha rival '+(i+1),position='left:'+p.x+'%;top:'+p.y+'%;'+rivalKitStyle(op,p.keeper);
  return readonly?'<span class="'+cls+'" style="'+position+'" aria-hidden="true"></span>':'<button type="button" class="'+cls+(selectedRival[phase]===i?' selected':'')+'" data-rival-index="'+i+'" data-phase="'+phase+'" style="'+position+'" aria-label="'+label+' · arrastrar libremente" aria-pressed="'+(selectedRival[phase]===i)+'" title="'+label+' · arrastrar; Suprimir para quitar"></button>';
 }).join('');
}
function rivalBoardControls(phase){
 const count=rivalsFor()[phase].length;
 return '<div class="rival-board-toolbar"><span class="rival-board-count"><i style="'+rivalKitStyle(planContext().op)+'"></i> Rival <b>'+count+'/11</b></span><div class="row-actions">'+btn('+ Rival','addrival:'+phase,'secondary small',count>=11?'disabled':'')+btn(count?'Recolocar rivales':'Añadir 11 rivales','fillrivals:'+phase,'secondary small','title="Colocar los 11 rivales"')+btn('Quitar','removerival:'+phase,'secondary small',!count?'disabled':'')+btn('Vaciar','clearrivals:'+phase,'secondary small',!count?'disabled':'')+'</div></div>';
}
function boardPoint(phase,i,id=state.lineup[i],board=boardsFor(),formation=state.formation,ids=state.lineup,lookup=player){let pos=board?.[phase]?.[id];if(validPoint(pos))return pos;if(specialPhase(phase)){const p=specialBoardPositions(phase,ids,lookup,board)[id];if(p)return p}let [,x,y]=formations[formation][i];return {x,y:phase==='defense'&&i!==0?clamp(y+9,5,95):y}}
function moveBoard(phase,id,x,y){if(!phases.includes(phase)||!state.lineup.includes(id)||!id||!Number.isFinite(x)||!Number.isFinite(y))return false;const b=boardsFor();b[phase]||={};b[phase][id]={x:Math.round(clamp(x,5,95)*10)/10,y:Math.round(clamp(y,5,95)*10)/10};save();return true}
function resetBoard(phase,form=state.formation){if(specialPhase(phase)){const b=boardsFor();if(phase==='build')b.buildShape=form==='4-3-1-2'?'4-3-1-2':'4-2-3-1';b[phase]=specialBoardPositions(phase,state.lineup,player,b);save();render();notify('Pizarra recolocada. Podés mover libremente cada jugador.');return}if(!phases.includes(phase)||!formations[form])return;let b=boardsFor();b[phase]={};state.lineup.forEach((id,i)=>{if(id){let [,x,y]=formations[form][i];b[phase][id]={x,y}}});save();render();notify('Pizarra recolocada. Podés mover libremente cada jugador.')}
function fieldLines(){return '<div class="field"><div class="half-line"></div><div class="center-circle"></div><div class="box-line top"></div><div class="box-line bottom"></div><div class="six-box top"></div><div class="six-box bottom"></div></div>'}
function displayShort(p){if(!p)return 'Elegir';if(['alexis','enzo','nico_paz','julian_alvarez','dibu','licha','cuti','dibu_f','flaco_lopez','santi_castro','valentin','nico_gonzalez'].includes(p.id))return ({alexis:'Alexis',enzo:'Enzo',nico_paz:'Nico Paz',julian_alvarez:'Julián',dibu:'Dibu',licha:'Lisandro',cuti:'Cuti',dibu_f:'Giuliano',flaco_lopez:'J. López',santi_castro:'S. Castro',valentin:'Barco',nico_gonzalez:'Nico G.'})[p.id];return shortName(p.name)}
let lineupPending='',lineupDrag=null,skipLineupClick=false;
function matchLineup(){return state.match?(state.match.lineup||=state.lineup.slice()):state.lineup}
function matchSquad(){if(!state.match)return state.squad;return state.match.squad||=[...new Set([...state.squad,...(state.match.used||[]),...matchLineup().filter(Boolean)])]}
function keepSimulationXI(){if(state.match){matchLineup();matchSquad();state.match.boards||=JSON.parse(JSON.stringify(boardsFor()))}}
function placeLineupPlayer(id,phase='',point=null,replace=''){
 if(!state.squad.includes(id)||!player(id))return false;
 keepSimulationXI();
 const old=state.lineup.indexOf(id),target=replace?state.lineup.indexOf(replace):-1,b=boardsFor();
 if(old>=0){
  if(phases.includes(phase)&&point){moveBoard(phase,id,point.x,point.y);lineupPending='';render();return true}
  return false;
 }
 let index=target>=0?target:state.lineup.indexOf(null);
 if(index<0){lineupPending=id;render();return false}
 const replaced=state.lineup[index],oldPositions=replaced?Object.fromEntries(phases.map(k=>[k,boardPoint(k,index,replaced,b)])):{};
 if(!replaced&&player(id).group==='GK'&&state.lineup[0]&&player(state.lineup[0]).group!=='GK'){state.lineup[index]=state.lineup[0];index=0}
 state.lineup[index]=id;
 const p=squadPositions()[id]||{x:50,y:50};
 for(const k of phases){
  if(replaced&&oldPositions[k])b[k][id]={...oldPositions[k]};
  else if(!specialPhase(k)&&!validPoint(b[k][id]))b[k][id]={x:clamp(p.y,5,95),y:clamp(100-p.x,5,95)};
 }
 if(phases.includes(phase)&&point)b[phase][id]=roundedBoardPoint(point);
 lineupPending='';save();render();return true;
}
function lineupToggle(id){
 if(!state.squad.includes(id))return false;
 keepSimulationXI();
 const old=state.lineup.indexOf(id);
 if(lineupPending&&old>=0&&lineupPending!==id&&state.squad.includes(lineupPending))return placeLineupPlayer(lineupPending,'',null,id);
 if(old>=0){state.lineup[old]=null;lineupPending='';save();render();return true}
 if(lineupPending===id){lineupPending='';render();return false}
 return placeLineupPlayer(id);
}
function lineupPicker(){
 const current=state.lineup.filter(id=>id&&state.squad.includes(id)&&player(id)),bench=state.squad.filter(id=>!current.includes(id)&&player(id)),full=current.length>=11;
 if(!bench.includes(lineupPending))lineupPending='';
 const chip=(id,chosen)=>{
  const p=player(id),pending=lineupPending===id,swapTarget=chosen&&lineupPending,action=chosen?(swapTarget?'Reemplazar a ':'Quitar del once a '):pending?'Cancelar selección de ':full?'Elegir suplente para sustituir: ':'Añadir al once a ';
  const symbol=chosen?'↓':'↑';
  return '<div class="lineup-chip '+(chosen?'on ':'')+(pending?'pending ':'')+(swapTarget?'swap-target':'')+'"><button type="button" class="lineup-choice '+(chosen?'on':'')+'" data-action="lineuptoggle:'+escape(id)+'" aria-pressed="'+(chosen||pending)+'" aria-label="'+escape(action+p.name)+'" title="'+escape(p.name)+'" '+''+'><span class="lineup-player-name">'+escape(p.name)+'</span>'+'<span class="lineup-player-action" aria-hidden="true">'+symbol+'</span>'+'</button>'+(!chosen?'<button type="button" class="lineup-grip" data-lineup-drag="'+escape(id)+'" title="Arrastrar a una pizarra" aria-label="Arrastrar '+escape(p.name)+'">⠿</button>':'')+'</div>';
 };
 const duplicates=duplicateNumbers();
 const hint=lineupPending?'<div class="lineup-instruction replacing" role="status"><span><b>'+escape(player(lineupPending).name)+'</b> seleccionado. Tocá al titular que sale.</span>'+btn('Cancelar','lineupcancel','secondary small')+'</div>':state.squad.length?'<p class="lineup-instruction">'+(full?'↑ Suplente y después ↓ titular para intercambiarlos.':'↑ Sumar al once · ↓ Pasar al banco')+'</p>':'';
 return '<section class="card lineup-picker lineup-selection" aria-label="Selección del once"><div class="lineup-section lineup-starter-section"><header class="lineup-section-head"><h2>Titulares <span class="lineup-section-count">'+current.length+'/11</span></h2>'+btn('Dorsales'+(duplicates.length?' · revisar':''),'numbers','secondary small',!state.squad.length?'disabled':'')+'</header>'+
 (current.length?'<div class="lineup-choices lineup-starters">'+current.map(id=>chip(id,true)).join('')+'</div>':'<p class="lineup-empty">'+(state.squad.length?'Todavía no elegiste titulares.':'Primero armá tu convocatoria.')+'</p>')+
 '</div><div class="lineup-section lineup-bench-section"><header class="lineup-section-head"><h2>Suplentes <span class="lineup-section-count">'+bench.length+'</span></h2></header>'+hint+(state.match?'<p class="note">Plan editable · los cambios del partido simulado se hacen en Simulación.</p>':'')+
 (bench.length?'<div class="lineup-choices lineup-available">'+bench.map(id=>chip(id,false)).join('')+'</div>':state.squad.length?'<p class="lineup-empty">No quedan suplentes disponibles.</p>':btn('Armar convocatoria','nav:squad','primary small'))+
 '</div></section>';
}
document.addEventListener('pointerdown',e=>{
 const h=e.target.closest?.('[data-lineup-drag]');if(page!=='tactics'||!h||e.pointerType==='mouse'&&e.button!==0)return;
 lineupDrag={id:h.dataset.lineupDrag,pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false,h};h.setPointerCapture?.(e.pointerId);e.preventDefault();
});
document.addEventListener('pointermove',e=>{
 const d=lineupDrag;if(!d||d.pointer!==e.pointerId)return;if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;d.moved=true;
 if(!d.ghost){d.ghost=document.createElement('div');d.ghost.className='lineup-drag-ghost';d.ghost.textContent=displayShort(player(d.id));document.body.appendChild(d.ghost)}
 d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';e.preventDefault();
});
function endLineupDrag(e,cancelled=false){
 const d=lineupDrag;if(!d||d.pointer!==e.pointerId)return;lineupDrag=null;d.ghost?.remove();
 if(cancelled)return;if(!d.moved){lineupToggle(d.id);return}
 const el=document.elementFromPoint(e.clientX,e.clientY),pitch=el?.closest('.free-pitch[data-phase]');if(!pitch)return;
 const rect=pitch.getBoundingClientRect(),point=boardCanonicalPoint({x:(e.clientX-rect.left)/rect.width*100,y:(e.clientY-rect.top)/rect.height*100},boardIsHorizontal(pitch)),replace=el.closest('.board-token[data-player]')?.dataset.player||'';
 placeLineupPlayer(d.id,pitch.dataset.phase,point,replace);e.preventDefault();
}
document.addEventListener('pointerup',e=>endLineupDrag(e));
document.addEventListener('pointercancel',e=>endLineupDrag(e,true));
function boardRelations(phase,ids,board,form,links,lookup=player,horizontal=false){return relationSVG(cleanLinks(links,ids.filter(Boolean)),Object.fromEntries(ids.flatMap((id,i)=>id?[[id,boardViewPoint(boardPoint(phase,i,id,board,form,ids,lookup),horizontal)]]:[])))}
function boardHTML(phase,d=null){const form=d?.formation||state.formation,ids=d?.lineup||state.lineup,board=d?{...(d.proposal?.boards||{}),buildShape:d.proposal?.buildShape}:boardsFor(),editable=!d,lookup=d?id=>d.squad.find(q=>q.id===id):player,horizontal=editable&&planPitchHorizontal;
 return '<div class="pitch-container free-pitch-container"><div class="pitch free-pitch'+(horizontal?' horizontal-pitch':'')+(editable&&page==='tactics'&&arrowMode[phase]?' drawing-arrows':'')+'" data-orientation="'+(horizontal?'horizontal':'vertical')+'" data-phase="'+phase+'" aria-label="'+phaseName[phase]+'">'+fieldLines()+(horizontal?'<span class="pitch-direction">Arco propio · Arco rival →</span>':'<span class="pitch-direction">↑ Arco rival</span>')+boardRelations(phase,ids,board,form,d?d.proposal?.squadLinks:state.squadLinks,lookup,horizontal)+ids.map((id,i)=>{let p=lookup(id);if(!p){if(!editable)return '';const pos=boardViewPoint(boardPoint(phase,i,id,board,form,ids,lookup),horizontal),role=formations[form][i][0];return '<button type="button" class="mobile-lineup-slot" style="left:'+pos.x+'%;top:'+pos.y+'%" data-action="pitchpick:'+phase+':'+i+'" aria-label="Elegir '+role+'"><strong>+</strong><small>'+role+'</small></button>'}let {x,y}=boardViewPoint(boardPoint(phase,i,id,board,form,ids,lookup),horizontal),num=d?(d.proposal?.numbers?.[id]??shirtHistory(id)[0]?.number):shirtNumber(id);
 let content='<div class="shirt">'+(p?(num??'—'):'+')+'</div><b>'+escape(displayShort(p))+'</b>';
 let cls='pitch-player board-token '+(p.group==='GK'?'gk ':'');
 return editable?'<button class="'+cls+'" style="left:'+x+'%;top:'+y+'%" data-action="'+(lineupPending?'lineuptoggle:'+escape(id):'boardplayer:'+phase+':'+i)+'" data-player="'+escape(id||'')+'" data-i="'+i+'" data-phase="'+phase+'" aria-label="'+escape((p?p.name+' dorsal '+(num??'sin confirmar'):'Elegir jugador')+'; arrastrar o usar flechas para mover')+'">'+content+'</button>':'<div class="'+cls+'" style="left:'+x+'%;top:'+y+'%">'+content+'</div>'}).join('')+rivalTokens(phase,d?d.proposal?.rivals:board.rivals,!editable,d?(d.proposal?.plan?.op||'TBD'):planContext().op,horizontal)+boardMarksHTML(phase,d?d.proposal?.annotations:board.annotations,!editable,horizontal)+'</div></div>'
}
let mobilePitchPick=null;
function pitchRoleGroup(role){return role==='POR'?'GK':['LE','LD','DFC'].includes(role)?'D':['MC','MD','MP'].includes(role)?'M':'F'}
function pitchPicker(phase,index,group){
 if(!phases.includes(phase)||!Number.isInteger(index)||index<0||index>=11)return;
 const role=formations[state.formation][index][0],old=state.lineup[index],current=player(old);
 group=group||pitchRoleGroup(role);mobilePitchPick={phase,index,group};
 const list=state.squad.map(player).filter(p=>p&&(group==='all'||p.group===group)).sort((a,b)=>Number(b.roles.includes(role))-Number(a.roles.includes(role)));
 const sections=groupCandidatesByPosition(list,group);
 modal('Elegí jugador · '+role,'<div class="pitch-picker">'+(current?'<div class="pitch-picker-current"><b>'+escape(current.name)+'</b><div class="row-actions">'+btn('Ver ficha','profile:'+old,'secondary small')+btn('Pasar al banco','pitchremove:'+index,'secondary small')+'</div></div>':'')+
 positionChips(group,'pitchfilter')+
 '<div class="pitch-picker-list">'+sections.map(({label,players:members})=>'<h3>'+label+'</h3><div class="pitch-picker-grid">'+members.map(p=>{const on=state.lineup.includes(p.id),isCurrent=p.id===old;return '<button type="button" class="pitch-pick-player'+(isCurrent?' current':'')+'" data-action="pitchassign:'+index+':'+escape(p.id)+'" '+(isCurrent?'disabled':'')+'><span><b>'+escape(p.name)+'</b><small>'+escape(p.roles.join(' / ')||'Sin posición')+' · '+(isCurrent?'Actual':on?'Titular · intercambiar':'Suplente')+'</small></span><strong>'+(isCurrent?'✓':on?'↔':'+')+'</strong></button>'}).join('')+'</div>').join('')+(!sections.length?'<p class="note">No hay convocados en este grupo.</p>':'')+(!state.squad.length?btn('Ir a convocatoria','mobilego:squad','primary block'):'')+'</div></div>',true)
}
function setPitchSlot(index,id){
 if(!Number.isInteger(index)||index<0||index>=11||!state.squad.includes(id)||!player(id))return false;
 const old=state.lineup[index],from=state.lineup.indexOf(id);
 if(from===index)return false;
 keepSimulationXI();
 const boards=boardsFor(),target=Object.fromEntries(phases.map(k=>[k,{...boardPoint(k,index,old,boards)}])),source=from>=0?Object.fromEntries(phases.map(k=>[k,{...boardPoint(k,from,id,boards)}])):null;
 if(from>=0)state.lineup[from]=old||null;
 state.lineup[index]=id;
 for(const k of phases){boards[k]||={};boards[k][id]=target[k];if(from>=0&&old)boards[k][old]=source[k]}
 lineupPending='';save();closeModal();render();return true;
}
function removePitchSlot(index){if(!Number.isInteger(index)||index<0||index>=11)return;keepSimulationXI();state.lineup[index]=null;lineupPending='';save();closeModal();render()}
function duplicateNumbers(){let counts={};for(const id of state.squad){const n=shirtNumber(id);if(n!==null)(counts[n]||=[]).push(id)}return Object.entries(counts).filter(([,ids])=>ids.length>1)}
function numbersModal(){let dup=duplicateNumbers();modal('Dorsales de la convocatoria','<p class="note">Último dorsal verificado de 2026. Se priorizan las actas de noviembre y luego la lista FIFA del Mundial. Podés editar cualquier dorsal (1–99); vacío recupera la referencia. Una coincidencia histórica entre jugadores no se reasigna automáticamente.</p>'+(dup.length?'<p class="notice">Dorsales repetidos: '+dup.map(([n,ids])=>n+' · '+ids.map(id=>escape(player(id)?.name)).join(' / ')).join('; ')+'</p>':'')+'<div class="shirt-editor">'+state.squad.map(id=>{let p=player(id),h=shirtHistory(id);return '<div class="shirt-row"><div><b>'+escape(p.name)+'</b><small>'+ (h.length?h.map(q=>q.number+' · '+sourceLink(q.url,q.source+' '+q.date)).join(' / '):'Sin dorsal comprobado')+'</small></div><input type="number" min="1" max="99" aria-label="Dorsal de '+escape(p.name)+'" data-shirt-id="'+escape(id)+'" value="'+(shirtNumber(id)??'')+'"></div>'}).join('')+'</div><p id="numbers-error" class="form-feedback"></p>'+btn('Guardar dorsales','savenumbers','primary block'),true)}
function saveNumbers(){const next={...(state.shirtOverrides||{})};for(const input of document.querySelectorAll('[data-shirt-id]')){let id=input.dataset.shirtId,v=input.value.trim(),num=Number(v);if(!v||num===shirtHistory(id)[0]?.number){delete next[id];continue}if(!Number.isInteger(num)||num<1||num>99){$('#numbers-error').textContent='Los dorsales deben ser números enteros entre 1 y 99.';return}next[id]=num}state.shirtOverrides=next;save();closeModal();render();notify(duplicateNumbers().length?'Dorsales guardados. Revisá las coincidencias.':'Dorsales guardados.')}
function boardPresetControls(phase){
 if(!specialPhase(phase))return '';
 const build=phase==='build',shape=boardsFor().buildShape||'4-2-3-1';
 return '<div class="board-preset-toolbar">'+(build?btn('4-2-3-1','boardpreset:build:4-2-3-1','secondary small '+(shape==='4-2-3-1'?'preset-selected':''),'title="Recolocar Argentina con sobrecarga izquierda"')+btn('4-3-1-2','boardpreset:build:4-3-1-2','secondary small '+(shape==='4-3-1-2'?'preset-selected':''),'title="Recolocar Argentina con sobrecarga izquierda"'):btn('Recolocar Argentina','boardpreset:press:4-2-3-1','secondary small'))+'</div>';
}
function boardPanel(phase){return '<section class="card board-card" data-board-phase="'+phase+'"><div class="table-top"><div><h2>'+phaseName[phase]+'</h2></div><div class="row-actions board-image-actions">'+imageButtons(phase,false,true)+'</div></div>'+boardPresetControls(phase)+rivalBoardControls(phase)+boardAnnotationControls(phase)+'<div class="touch-board-hint board-touch-hint">Tocá una camiseta para elegir · Arrastrá para mover</div>'+boardHTML(phase)+'</section>'}
function tacticalContext(){const f=planContext(),known=state.fixtures.filter(q=>q.op!=='TBD'&&q.slot);return '<div class="card pad tactical-context"><div><h2>'+teamSmall(f.op)+' '+escape(loc(teams[f.op]?.name||'Rival por definir'))+'</h2><p class="note">'+escape(nextLabel(f)||f.range||'Plan general')+' · '+escape(f.venue||'')+' · '+escape(f.status||'Escenario')+'</p></div><div class="row-actions">'+(known.length>1?'<select id="board-rival-choice" aria-label="Cambiar rival">'+known.map(q=>'<option value="'+escape(q.slot)+'" '+(q.slot===f.slot?'selected':'')+'>'+escape(loc(teams[q.op].name))+' · '+escape(nextLabel(q)||q.range)+'</option>').join('')+'</select>':'')+btn('Informe del rival','nav:rival','secondary')+'</div></div>'}
function tacticalPlanInline(){const d=planData();return '<div class="plan-editor-grid">'+PLAN_FIELDS.map(([key,label])=>'<label><b>'+label+'</b><textarea data-inline-plan="'+key+'" maxlength="1200" rows="4" placeholder="Consigna, relación, comportamiento a entrenar…">'+escape(d[key]||'')+'</textarea></label>').join('')+'</div><p class="note">Las notas se guardan automáticamente en tu navegador y se incluyen en las propuestas que decidas compartir.</p>'}
function saveInlinePlan(key,value){if(!PLAN_FIELDS.some(([k])=>k===key))return;const id=planKey(planContext()),next={...(plans[id]||{}),[key]:String(value).slice(0,1200)};if(put('argentina2030-plans-v1',{...plans,[id]:next}))plans[id]=next}
let boardDrag=null,skipBoardClick=null;
document.addEventListener('pointerdown',e=>{if(page!=='tactics'||boardDrag||e.isPrimary===false||e.button!==0&&e.pointerType==='mouse')return;const pitch=e.target.closest?.('.free-pitch[data-phase]'),p=pitch?.dataset.phase;if(page==='tactics'&&pitch&&arrowMode[p]&&!e.target.closest?.('.board-ball[data-board-ball]')){startBoardArrow(e,pitch,p);return}const selector='.board-token[data-player],.board-rival-token[data-rival-index],.board-ball[data-board-ball]',token=e.target.closest?.(selector)||(!e.target.closest?.('.mobile-lineup-slot')&&nearestTouchToken(e,pitch,selector));if(!token||!pitch)return;const phase=token.dataset.phase,isBall=token.dataset.boardBall!==undefined,isRival=token.dataset.rivalIndex!==undefined,index=Number(token.dataset.rivalIndex),rect=pitch.getBoundingClientRect(),point=isBall?annotationsFor()[phase].ball:isRival?rivalPoint(phase,index):boardPoint(phase,Number(token.dataset.i));if(!point)return;const horizontal=boardIsHorizontal(pitch);boardDrag={token,phase,id:token.dataset.player,index,isRival,isBall,rect,horizontal,x:e.clientX,y:e.clientY,point:boardViewPoint(point,horizontal),pointer:e.pointerId,moved:false};if(isRival)selectRival(phase,index);if(e.pointerType==='touch')e.preventDefault();token.setPointerCapture?.(e.pointerId)});
document.addEventListener('pointermove',e=>{if(updateBoardArrow(e))return;let d=boardDrag;if(!d||d.pointer!==e.pointerId)return;if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;d.moved=true;e.preventDefault();let x=clamp(d.point.x+(e.clientX-d.x)/d.rect.width*100,5,95),y=clamp(d.point.y+(e.clientY-d.y)/d.rect.height*100,5,95);d.next=boardCanonicalPoint({x,y},d.horizontal);d.token.style.left=x+'%';d.token.style.top=y+'%';d.token.classList.add('dragging');const svg=d.token.closest('.free-pitch').querySelector('.relation-lines');if(svg&&!d.isRival&&!d.isBall){const board={...boardsFor(),[d.phase]:{...boardsFor()[d.phase],[d.id]:d.next}};svg.outerHTML=boardRelations(d.phase,state.lineup,board,state.formation,state.squadLinks,player,d.horizontal)}},{passive:false});
function finishDrag(e){const cancel=e.type==='pointercancel'||e.type==='lostpointercapture';if(endBoardArrow(e,cancel))return;let d=boardDrag;if(!d||d.pointer!==e.pointerId)return;boardDrag=null;d.token.classList.remove('dragging');if(cancel){d.token.style.left=d.point.x+'%';d.token.style.top=d.point.y+'%';const svg=d.token.closest('.free-pitch')?.querySelector('.relation-lines');if(svg&&!d.isRival&&!d.isBall)svg.outerHTML=boardRelations(d.phase,state.lineup,boardsFor(),state.formation,state.squadLinks,player,d.horizontal);return}if(d.moved&&d.next){if(d.isBall)moveBoardBall(d.phase,d.next.x,d.next.y);else if(d.isRival)moveRival(d.phase,d.index,d.next.x,d.next.y);else moveBoard(d.phase,d.id,d.next.x,d.next.y);skipBoardClick=d.token;setTimeout(()=>{if(skipBoardClick===d.token)skipBoardClick=null},400);const bars=$('#team-bars');if(bars)bars.innerHTML=loc(profileBars())}}
document.addEventListener('click',e=>{const r=e.target.closest?.('.board-rival-token[data-rival-index]');if(r)selectRival(r.dataset.phase,Number(r.dataset.rivalIndex))});
document.addEventListener('pointerup',finishDrag);document.addEventListener('pointercancel',finishDrag);document.addEventListener('lostpointercapture',finishDrag);
document.addEventListener('click',e=>{if(skipArrowClick&&e.target.closest?.('.free-pitch')){e.stopImmediatePropagation();e.preventDefault();skipArrowClick=false;return}if(skipBoardClick&&skipBoardClick.contains(e.target)){e.stopImmediatePropagation();e.preventDefault();skipBoardClick=null}},true);
document.addEventListener('keydown',e=>{const ball=e.target.closest?.('.board-ball[data-board-ball]');if(ball){const phase=ball.dataset.phase,p=annotationsFor()[phase].ball;if(!p)return;if(['Delete','Backspace'].includes(e.key)){e.preventDefault();toggleBoardBall(phase);return}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const horizontal=boardIsHorizontal(ball.closest('.free-pitch')),q=boardKeyMove(p,e.key,e.shiftKey?5:1.5,horizontal),{x,y}=q,next=boardCanonicalPoint(q,horizontal);moveBoardBall(phase,next.x,next.y);ball.style.left=x+'%';ball.style.top=y+'%'}return}if(e.key==='Escape'&&page==='tactics'&&phases.some(p=>arrowMode[p])){arrowMode=phaseState(false);arrowStart=phaseState(null);render();return}let r=e.target.closest?.('.board-rival-token[data-rival-index]');if(r){const phase=r.dataset.phase,i=Number(r.dataset.rivalIndex),p=rivalPoint(phase,i);if(!p)return;if(['Delete','Backspace'].includes(e.key)){e.preventDefault();removeRivals(phase,false,i);return}if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const horizontal=boardIsHorizontal(r.closest('.free-pitch')),q=boardKeyMove(p,e.key,e.shiftKey?5:1.5,horizontal),{x,y}=q,next=boardCanonicalPoint(q,horizontal);moveRival(phase,i,next.x,next.y);r.style.left=x+'%';r.style.top=y+'%'}return}let el=e.target.closest?.('.board-token[data-player]');if(!el||!el.dataset.player||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const p=boardPoint(el.dataset.phase,Number(el.dataset.i)),horizontal=boardIsHorizontal(el.closest('.free-pitch')),q=boardKeyMove(p,e.key,e.shiftKey?5:1.5,horizontal),{x,y}=q,next=boardCanonicalPoint(q,horizontal);moveBoard(el.dataset.phase,el.dataset.player,next.x,next.y);el.style.left=x+'%';el.style.top=y+'%';const bars=$('#team-bars');if(bars)bars.innerHTML=loc(profileBars())});
document.addEventListener('change',e=>{if(e.target.dataset.preset&&e.target.value){resetBoard(e.target.dataset.preset,e.target.value)}});
document.addEventListener('input',e=>{if(e.target.dataset.inlinePlan)saveInlinePlan(e.target.dataset.inlinePlan,e.target.value)});
let rivalMatch=0,rivalObservedOp='';
const positionData=window.ARG_POSITION_DATA||{rival:{},club:{}};
let privatePositions=storage('argentina2030-private-positions-v1',{rival:{},club:{}});
function positionRef(op,m){return positionData.rival?.[op]?.[m?.date]||null}
function validPos(p){return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=100&&p.y>=0&&p.y<=100}
function positionToken(p,name,number,keeper=false,op=null){return '<div class="pitch-player rival-token position-token '+(keeper?'gk':'')+'" style="left:'+Math.max(4,Math.min(96,p.x))+'%;top:'+Math.max(4,Math.min(96,p.y))+'%'+(op?';'+rivalKitStyle(op,keeper):'')+'"><div class="shirt">'+escape(number??'•')+'</div><b>'+escape(shortName(name||'Jugador'))+'</b></div>'}
function rivalPitch(report,m,ref,op){
 const items=ref?ref.points.filter(validPos).map(p=>{const q=report.roster.find(q=>q.id===p.id);return {...p,name:p.name||q?.name}}):m.lineup&&(m.slots||formations[m.shape])?(m.slots||formations[m.shape]).map(([role,x,y],i)=>{const key=m.lineup[i],p=(m.players||[]).find(q=>(q.id??q.number)===key)||report.roster.find(q=>(q.id||q.number)===key);return {x,y,id:p?.id??p?.number,name:p?.name,number:p?.number,keeper:i===0,role}}):[];
 if(!items.length)return '<div class="rival-map-empty"><p class="note">'+(ref?'Sin posiciones promedio registradas.':m.lineup?.length?'Once documentado · disposición sin confirmar.':'Sin alineación comprobada.')+'</p>'+(!ref&&m.lineup?.length?'<ul>'+m.lineup.map(id=>'<li>'+escape(report.roster.find(p=>p.id===id||p.number===id)?.name||id)+'</li>').join('')+'</ul>':'')+'</div>';
 const placements=[];
 // Keep the measured point fixed and move only overlapping number labels.
 for(const p of items){
  let pt={x:p.x,y:p.y},n=0;
  if(ref)while(placements.some(q=>Math.hypot((q.x-pt.x)*.75,q.y-pt.y)<6.2)&&n<70){n++;const a=n*2.39996,r=2.6*Math.sqrt(n);pt={x:Math.max(4,Math.min(96,p.x+Math.cos(a)*r)),y:Math.max(4,Math.min(96,p.y+Math.sin(a)*r))};}
  placements.push(pt);
 }
 const numbered=items.map((p,i)=>{
  const pos=placements[i],name=p.name||'Jugador',num=p.number??'—',moved=ref&&(pos.x!==p.x||pos.y!==p.y);
  return (moved?'<svg class="rival-position-leader" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="'+p.x+'" y1="'+p.y+'" x2="'+pos.x+'" y2="'+pos.y+'" stroke="white" stroke-width=".35"/><circle cx="'+p.x+'" cy="'+p.y+'" r=".6" fill="white"/></svg>':'')+
  '<'+((typeof page!=='undefined'&&page==='copa')?'button type="button" data-action="copaplayer:'+escape(p.id)+'"':'div')+' class="rival-match-token'+(p.keeper?' keeper':'')+'" style="left:'+pos.x+'%;top:'+pos.y+'%;'+rivalKitStyle(op,p.keeper)+'" title="'+escape(name)+'"><i>'+escape(num)+'</i>'+(!ref?'<b>'+escape(name)+'</b>':'')+'</'+((typeof page!=='undefined'&&page==='copa')?'button':'div')+'>';
 }).join('');
 return '<div class="rival-map-display"><div class="pitch rival-pitch rival-study-pitch '+(ref?'average-pitch':'')+'">'+fieldLines()+numbered+'</div>'+(ref?'<div class="rival-number-legend">'+items.map(p=>'<span><b style="'+rivalKitStyle(op,p.keeper)+'">'+escape(p.number??'—')+'</b>'+escape(p.name||'Jugador')+'</span>').join('')+'</div>':'')+'</div>';
}
function rivalMapControls(op,m){
 const ref=positionRef(op,m);
 return '<div class="rival-map-meta">'+(ref?.observations?.length?'<ul class="position-observations">'+ref.observations.map(t=>'<li>'+escape(t)+'</li>').join('')+'</ul>':'')+(ref?.points?.length===11&&(typeof page==='undefined'||page!=='copa')?'<div class="row-actions position-actions">'+btn('Llevar a pizarra con balón','rivalto:attack','secondary small')+btn('Llevar a pizarra sin balón','rivalto:defense','secondary small')+'</div>':'')+(m.positionUrl?'<div class="position-source">'+sourceLink(m.positionUrl,'Ficha de posiciones')+'</div>':'')+'</div>';
}
function loadOpponentReference(phase){
 const f=planContext(),r=reality.opponents?.[f.op],m=r?.matches?.[rivalMatch],ref=positionRef(f.op,m);
 if(!ref||ref.points.length!==11||!phases.includes(phase))return;
 if(rivalsFor()[phase].length&&!confirm('¿Reemplazar las fichas del rival en esta pizarra?'))return;
 rivalsFor()[phase]=ref.points.map(p=>({x:Math.round((100-p.x)*10)/10,y:Math.round((100-p.y)*10)/10,...(p.keeper?{keeper:true}:{})}));
 selectedRival[phase]=-1;save();go('tactics');
}
function clubPositionCard(p,q){
 return '<article><div class="club-position-meta"><b>'+escape(q.club||'Club')+' · '+escape(q.opponent||'Rival')+'</b><small class="note">'+escape(q.date)+' · '+escape(q.method||q.source||'Posición promedio')+(Number.isFinite(q.minutes)?' · '+q.minutes+' min':'')+'</small></div><div class="pitch club-position-pitch">'+fieldLines()+positionToken(q,p.name,null,p.group==='GK')+'</div>'+sourceLink(q.url,'Ficha del partido')+'</article>';
}
function clubPositionRows(p){return [...new Map([...(remoteClubPositions[p.id]||[]),...(positionData.club?.[p.id]||[]),...(privatePositions.club?.[p.id]||[])].filter(validPos).map(r=>[r.date+'|'+plainName(r.club)+'|'+plainName(r.opponent),r])).values()].sort((a,b)=>b.date.localeCompare(a.date))}
async function loadClubPositions(p){
 if(!/^https?:$/.test(location.protocol)||!navigator.onLine)return;
 try{const r=await fetch('/api/club-positions?id='+encodeURIComponent(p.id),{signal:AbortSignal.timeout(7500)});if(!r.ok)return;const d=await r.json();
  remoteClubPositions[p.id]=Array.isArray(d.rows)?d.rows.filter(validPos):[];remotePositionStatus[p.id]=d.status||null;
  const el=$('.club-position-detail[data-player]');if(el?.dataset.player===p.id){const open=el.open;el.outerHTML=clubPositionPanel(p);const next=$('.club-position-detail[data-player]');if(next?.dataset.player===p.id)next.open=open;}
 }catch{}
}
function radarProfile(p){
 const r=radarEvidence[p.id];if(!r?.matches?.length)return '';
 return '<details class="club-position-detail"><summary>Radar de actuaciones · '+r.matches.length+' registros</summary><p class="note">Actuaciones destacadas verificadas · AlmanacStats. Nacionalidad informada: Argentina; elegibilidad a confirmar.</p>'+r.matches.slice(0,5).map(m=>'<p class="note"><b>'+escape(m.date+' · '+m.club+' vs. '+m.opponent)+'</b><br>'+escape([m.min+' min',m.rating!=null?'Nota '+Number(m.rating).toFixed(2):'',m.goals?m.goals+' G':'',m.assists?m.assists+' A':''].filter(Boolean).join(' · '))+' '+sourceLink(m.url,'Partido')+'</p>').join('')+'</details>';
}
function clubPositionPanel(p){
 const rows=clubPositionRows(p);
 return '<details class="club-position-detail" data-player="'+escape(p.id)+'"><summary>Posiciones promedio en su club'+(rows.length?' · '+rows.length+' partidos':'')+'</summary>'+(rows.length?'<label class="note" for="club-position-match">Partido</label><select id="club-position-match" data-player="'+escape(p.id)+'">'+rows.map((q,i)=>'<option value="'+i+'">'+escape(q.date+' · '+(q.club||'Club')+' vs. '+(q.opponent||'Rival'))+'</option>').join('')+'</select><div id="club-position-card" class="club-position-grid">'+clubPositionCard(p,rows[0])+'</div>':'<p class="note">'+('Sin mapas promedio verificados en la revisión de fuentes públicas para este jugador todavía.')+' No se usa la alineación inicial como posición promedio.</p>')+'<p class="note">Referencia de su función en cada partido. No modifica el lugar que elijas para él en Argentina ni su valoración.</p>'+'</details>';
}
document.addEventListener('change',e=>{if(e.target.id!=='club-position-match')return;const p=player(e.target.dataset.player),q=p&&clubPositionRows(p)[Number(e.target.value)],card=$('#club-position-card');if(q&&card)card.innerHTML=clubPositionCard(p,q)});
function rivalChooser(f){
 const known=copaPlanFixtures().filter(q=>q.op!=='TBD'&&q.slot);
 if(known.length<2)return '';
 if(known.length===2)return '<div class="row-actions rival-switch" role="group" aria-label="Elegir rival">'+known.map(q=>'<button type="button" class="btn '+(q.slot===f.slot?'primary':'secondary')+'" data-action="rival-choice:'+escape(q.slot)+'" aria-pressed="'+String(q.slot===f.slot)+'" title="'+escape(nextLabel(q)||q.range||'')+'">'+teamSmall(q.op)+' '+escape(loc(teams[q.op].name))+'</button>').join('')+'</div>';
 return '<select id="board-rival-choice" aria-label="Elegir rival">'+known.map(q=>'<option value="'+escape(q.slot)+'" '+(q.slot===f.slot?'selected':'')+'>'+escape(loc(teams[q.op].name))+' · '+escape(nextLabel(q)||q.range)+'</option>').join('')+'</select>';
}
function switchRivalSlot(slot){
 const f=copaPlanFixtures().find(q=>q.slot===slot&&q.op!=='TBD');
 if(!f)return false;
 if(planSlot===f.slot)return true;
 spStop(true);arrowMode=phaseState(false);arrowStart=phaseState(null);
 planSlot=f.slot;put('argentina2030-plan-slot',planSlot);render();return true;
}
let rivalChoiceInteractionUntil=0;
document.addEventListener('pointerdown',e=>{if(e.target.closest?.('.rival-switch,#board-rival-choice'))rivalChoiceInteractionUntil=Date.now()+1800},true);
function currentMatchText(m,includeRating=true){
 return [m.date?.split('-').reverse().join('/'),m.opponent?'vs. '+m.opponent:'',m.min===0?'Sin minutos':m.min!=null?m.min+' min':'',m.goals?m.goals+' G':'',m.assists?m.assists+' A':'',includeRating&&m.rating!=null?Number(m.rating).toFixed(1):''].filter(Boolean).join(' · ');
}
function currentMatchRows(rows){return '<div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Rival</th><th>Min.</th><th>G</th><th>A</th><th>Nota</th></tr></thead><tbody>'+rows.map(m=>'<tr><td>'+escape(m.date.split('-').reverse().join('/'))+'</td><td>'+escape(m.opponent||'—')+'</td><td>'+fmt(m.min)+'</td><td>'+fmt(m.goals)+'</td><td>'+fmt(m.assists)+'</td><td>'+fmt(m.rating,1)+'</td></tr>').join('')+'</tbody></table></div>'}
function latestClubPanel(p){const rows=clubCurrent.arg?.[p.id]?.matches||[];return rows.length?'<h3>Partidos de club · actualización durante el día</h3>'+currentMatchRows(rows):'';}
// Reference XI comes from actual documented national-team starts, never club ratings.
function rivalStarterReference(report){
 const roster=Array.isArray(report?.roster)?report.roster:[],byId=new Map();
 for(const p of roster){for(const k of [p.id,p.number])if(k!=null)byId.set(String(k),p)}
 const count=new Map(),seenDates=new Set(),matches=[...(report?.matches||[])].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).filter(m=>{
  if(!m.date||seenDates.has(m.date)||!Array.isArray(m.lineup)||m.lineup.length!==11||new Set(m.lineup.map(String)).size!==11||!m.lineup.every(id=>byId.has(String(id))||(m.players||[]).some(p=>String(p.id??p.number)===String(id))))return false;
  seenDates.add(m.date);return true;
 }).slice(0,5);
 matches.forEach((m,mi)=>m.lineup.forEach((id,order)=>{
  const p=byId.get(String(id));if(!p)return;const key=p.id||p.name,old=count.get(key);
  if(old)old.starts++;else count.set(key,{p,starts:1,latest:mi,order});
 }));
 return {sample:matches.length,players:[...count.values()].sort((a,b)=>b.starts-a.starts||a.latest-b.latest||a.order-b.order).slice(0,11)};
}
function rivalFollowGroup(p,roster=[]){
 const same=roster.find(q=>(q.id&&q.id===p.id)||q.name===p.name);
 const groups={ARQ:'Arquero',GK:'Arquero',DEF:'Defensor',D:'Defensor',MED:'Mediocampista',M:'Mediocampista',DEL:'Delantero',F:'Delantero','MED/DEL':'Mediocampista / delantero'};
 const declared=groups[same?.group]||groups[p.group];
 if(declared&&declared!=='Mediocampista / delantero')return declared;
 const pos=String(p.position||'');
 return /^(Arquero|Defensor|Mediocampista|Delantero)\b/.test(pos)?pos.startsWith('Mediocampista /')?pos:pos.split(' ')[0]:/^Lateral/.test(pos)?'Defensor':/^Mediapunta/.test(pos)?'Mediocampista':/^Extremo/.test(pos)?'Delantero':declared||'No registrado';
}
function rivalFollowMatch(m){
 if(!m)return '<span class="note">Sin partido registrado</span>';
 const pos=m.min===0?'Sin ingresar':m.position&&m.min>0?'Puesto: '+m.position:'Puesto no registrado';
 return escape(currentMatchText(m,false))+'<small class="note rival-match-position">'+escape(pos)+'</small>';
}
function rivalFollowMinutes(p,now=Date.now()){
 const recent=(p.matches||[]).filter(x=>Date.parse(x.date)>=now-21*864e5&&Date.parse(x.date)<=now&&Number.isFinite(x.min));
 return recent.length?recent.reduce((n,x)=>n+x.min,0):'—';
}
function rivalFollowTable(rows,roster,priority=false){
 if(!rows.length)return '<p class="note">Seguimiento pendiente de la primera revisión de las fichas.</p>';
 return '<div class="table-wrap"><table class="rival-follow-table"><thead><tr><th>Jugador</th><th>Posición habitual</th><th>Club</th><th>Último partido / puesto</th><th>Min. registrados (21 días)</th><th>Disponibilidad</th></tr></thead><tbody>'+rows.map(p=>'<tr><td><b>'+escape(p.name)+'</b>'+(priority&&p.starts?'<small class="note rival-match-position">Titular '+p.starts+'/'+p.sample+'</small>':p.watch?'<small class="note rival-match-position">En observación</small>':'')+'</td><td class="rival-follow-role">'+escape(rivalFollowGroup(p,roster))+'</td><td>'+escape(p.club||'—')+'</td><td>'+rivalFollowMatch(p.matches?.[0])+'</td><td>'+rivalFollowMinutes(p)+'</td><td>'+(p.availability?'<span class="reality-pill watch" title="'+escape(p.availability.body)+'">'+escape(p.availability.title)+'</span><small class="note rival-match-position">'+escape(p.availability.date)+'</small>':'<span class="note">Sin parte reciente</span>')+'</td></tr>').join('')+'</tbody></table></div>';
}
function rivalClubPanel(op,report={}){
 const roster=report.roster||[],rows=clubCurrent.rivals?.[op]||[],reference=rivalStarterReference(report);
 const lookup=p=>rows.find(q=>(p.id&&q.id===p.id)||q.name===p.name);
 const priority=reference.players.map(({p,starts})=>({...p,...lookup(p),starts,sample:reference.sample}));
 const primary=new Set(priority.map(p=>p.name)),all=[...rows,...roster.filter(p=>!lookup(p))],others=all.filter(p=>!primary.has(p.name)),known=rows.filter(p=>p.matches?.some(m=>Date.parse(m.date)>=Date.now()-30*864e5)||p.availability);
 const alerts=others.filter(p=>p.availability),rest=known.filter(p=>!p.availability).sort((a,b)=>(b.matches?.[0]?.date||'').localeCompare(a.matches?.[0]?.date||''));
 const brief=p=>'<article class="rival-current-row"><div><b>'+escape(p.name)+'</b><small class="note">'+escape(rivalFollowGroup(p,roster)+' · '+(p.club||''))+'</small></div><div>'+ (p.availability?'<span class="reality-pill watch">'+escape(p.availability.title)+'</span><small class="note">'+escape(p.availability.date+' · '+p.availability.body)+'</small>':rivalFollowMatch(p.matches?.[0]))+'</div></article>';
 const checked=clubCurrent.checkedAt?new Date(clubCurrent.checkedAt).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',dateStyle:'short',timeStyle:'short'}):'Primera consulta automática pendiente';
 const first=priority.length?'<div class="rival-priority-follow"><h3>Titulares de referencia</h3><p class="note">Frecuencia en los '+reference.sample+' onces registrados; a igualdad, el más reciente. No es un pronóstico del próximo once.</p>'+rivalFollowTable(priority,roster,true)+'</div>':rest.slice(0,4).map(brief).join('');
 return block('Actualidad del rival','<p class="note">'+escape(checked)+' · '+known.length+'/'+(rows.length||roster.length)+' con observaciones recientes.</p>'+first+(alerts.length?'<h3 class="rival-other-alerts">Otras novedades de disponibilidad</h3>'+alerts.map(brief).join(''):'')+'<details id="rival-club-detail" class="club-position-detail" '+(rivalClubExpanded?'open':'')+'><summary>Ver seguimiento de todos los jugadores</summary>'+rivalFollowTable([...priority,...others],roster)+'</details>','<span class="badge '+(clubCurrent.online===false?'yellow':'')+'">'+(clubCurrent.online===false?'Últimos datos conservados':'Seguimiento')+'</span>');
}
let rivalClubExpanded=false;
document.addEventListener('toggle',e=>{if(e.target.id==='rival-club-detail')rivalClubExpanded=e.target.open},true);
// Carpetas de trabajo compartidas por rival; Google Drive conserva sus propios permisos.
const rivalVideoFolders={KOR:'https://drive.google.com/drive/folders/1PUuhR6-xeeCMiakW9TyjlmLoNOaRhzMv',JPN:'https://drive.google.com/drive/folders/1a_cEnQ2DQwyIo4v5ILmxKU87zPE5wc1e'};
function rivalVideoLink(op){
 const url=rivalVideoFolders[op];
 if(!url)return '';
 return '<a class="btn secondary rival-video-link" href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">Informe y videos ↗</a>';
}
// Full call-up, not a starting eleven or tracking map. Prefer the most recently
// observed starting role, otherwise use the published position group.
const rivalRosterRoleLanes={POR:0,LE:1,DCI:1,DFC:1,DCD:1,LD:1,DEF:1,MI:2,MCI:2,MD:2,MC:2,MED:2,MCD:2,MDER:2,MP:3,EI:3,ED:3,'MED/DEL':3,DC:4,DEL:4,UNKNOWN:2};
const rivalRosterRoleNames={POR:'Arquero',LE:'Lateral izquierdo',DCI:'Central izquierdo',DFC:'Defensor central',DCD:'Central derecho',LD:'Lateral derecho',DEF:'Defensor',MI:'Volante izquierdo',MCI:'Mediocampista interior izquierdo',MD:'Mediocampista defensivo',MC:'Mediocampista',MED:'Mediocampista',MCD:'Mediocampista interior derecho',MDER:'Volante derecho',MP:'Mediapunta',EI:'Extremo izquierdo',ED:'Extremo derecho','MED/DEL':'Mediocampista / delantero',DC:'Delantero',DEL:'Delantero',UNKNOWN:'Sin puesto preciso'};
const rivalRosterBands={LE:[12,21],DCI:[30,40],DFC:[45,55],DEF:[45,55],DCD:[60,70],LD:[79,88],MI:[12,20],MCI:[27,35],MD:[43,57],MC:[43,57],MED:[43,57],UNKNOWN:[43,57],MCD:[65,73],MDER:[80,88],EI:[12,29],MP:[39,61],'MED/DEL':[39,61],ED:[71,88],POR:[30,70],DC:[25,75],DEL:[25,75]};
function rivalRosterPositions(report){
 const roster=Array.isArray(report?.roster)?report.roster:[],observed=new Map();
 for(const m of [...(report?.matches||[])].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))){
  const shape=m.slots||formations[m.shape];if(!shape||!Array.isArray(m.lineup))continue;
  m.lineup.forEach((id,i)=>{let [role,x]=shape[i]||[];if(role==='DFC')role=x<45?'DCI':x>55?'DCD':'DFC';if(['MC','MD'].includes(role)&&x!==50)role=x<50?'MCI':'MCD';if(role&&id!=null&&!observed.has(String(id)))observed.set(String(id),role)});
 }
 const lanes=Array.from({length:5},()=>[]),xs=[10,30,50,70,90],declared={ARQ:'POR',GK:'POR',DEF:'DEF',D:'DEF',MED:'MED',M:'MED',DEL:'DEL',F:'DEL','MED/DEL':'MED/DEL'};
 for(const p of roster){
  const group=Object.hasOwn(declared,p.group)?declared[p.group]:'UNKNOWN',explicit=[...(Array.isArray(p.roles)?p.roles:[]),p.role,p.position].find(role=>role&&Object.hasOwn(rivalRosterRoleLanes,role));
  const seen=observed.get(String(p.id??p.number??'')),role=group==='POR'?'POR':seen||explicit||group,lane=rivalRosterRoleLanes[role]??2;
  const band=rivalRosterBands[role]||[43,57];lanes[lane].push({p,role,lane,observed:!!seen,band});
 }
 return lanes.flatMap((items,lane)=>{
  const groups=new Map();for(const v of items){const k=v.band.join(':');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(v)}
  const rows=[...groups.values()].sort((a,b)=>a[0].band[0]-b[0].band[0]);
  const out=[];for(const row of rows){const n=row.length,[lo,hi]=row[0].band,center=(lo+hi)/2;row.forEach((v,i)=>{const step=n>1?Math.min(8,(hi-lo)/(n-1)):0,y=center+(i-(n-1)/2)*step;out.push({...v,x:xs[lane],y:Math.round(y*10)/10})})}
  // Eliminate crowded vertical slots within each column while retaining flank order.
  const minGap=Math.min(7,76/Math.max(1,out.length-1));for(let i=1;i<out.length;i++)out[i].y=Math.max(out[i].y,out[i-1].y+minGap);
  if(out.length&&out.at(-1).y>88){out.at(-1).y=88;for(let i=out.length-2;i>=0;i--)out[i].y=Math.min(out[i].y,out[i+1].y-minGap)}
  return out.map(v=>({...v,y:Math.round(v.y*10)/10}));
 });
}
function rivalRosterMap(report,op){
 const items=rivalRosterPositions(report);if(!items.length)return '<p class="note">Todavía no hay una convocatoria incorporada.</p>';
 const density=Math.max(...Array.from({length:5},(_,i)=>items.filter(v=>v.lane===i).length));
 return '<div class="roster-map-scroll rival-roster-scroll" tabindex="0" aria-label="Mapa de convocados del rival, desplazable horizontalmente"><div class="roster-pitch squad-free-pitch readonly-map rival-roster-pitch" style="--roster-density:'+density+'" role="group" aria-label="Última convocatoria del rival · mapa por posiciones">'+
 '<div class="roster-lines" aria-hidden="true"><i class="rp-mid"></i><i class="rp-circle"></i><i class="rp-pen left"></i><i class="rp-pen right"></i><i class="rp-six left"></i><i class="rp-six right"></i><i class="rp-arc left"></i><i class="rp-arc right"></i></div>'+
 items.map(({p,role,x,y})=>{const detail=escape([p.name,rivalRosterRoleNames[role],p.club].filter(Boolean).join(' · ')),abbr={POR:'ARQ',DCI:'CI',DCD:'CD',DFC:'CEN',LE:'LI',LD:'LD',MCI:'MI',MCD:'MD',MDER:'VD',MI:'VI',UNKNOWN:'—','MED/DEL':'MP/DEL'}[role]||role;return '<'+((typeof page!=='undefined'&&page==='copa')?'button type="button" data-action="copaplayer:'+escape(p.id)+'"':'div')+' class="rival-roster-token'+(role==='POR'?' keeper':'')+'" style="left:'+x+'%;top:'+y+'%;'+rivalKitStyle(op,role==='POR')+'" title="'+detail+'" aria-label="'+detail+'"><i aria-hidden="true">'+escape(p.number??'—')+'</i><span><b>'+escape(p.name)+'</b><small>'+escape(abbr)+'</small></span></'+((typeof page!=='undefined'&&page==='copa')?'button':'div')+'>'}).join('')+'</div></div>';
}
function rivalRosterSection(report,op,fed){
 const roster=Array.isArray(report.roster)?report.roster:[],numbers=roster.some(p=>p.number!=null),roles=new Map(rivalRosterPositions(report).map(v=>[v.p,v.role]));
 const table='<div class="table-wrap"><table><thead><tr>'+(numbers?'<th>Dorsal</th>':'')+'<th>Jugador</th><th>Posición</th><th>Club en convocatoria</th></tr></thead><tbody>'+roster.map(p=>'<tr>'+(numbers?'<td>'+escape(p.number??'—')+'</td>':'')+'<td><b>'+escape(p.name)+'</b></td><td>'+escape(rivalRosterRoleNames[roles.get(p)]||p.group)+'</td><td>'+escape(p.club)+'</td></tr>').join('')+'</tbody></table></div>';
 return '<section class="card pad rival-roster-card"><div class="section-header"><h2>'+escape(report.squadLabel||'Última convocatoria')+'</h2></div>'+rivalRosterMap(report,op)+'<p class="note rival-roster-note">Puesto de referencia (no posición promedio). '+escape(report.numberLabel||'Dorsales registrados')+'. LI/LD: laterales · CI/CD: centrales. '+sourceLink(report.numberSource,'Planilla de dorsales')+'</p><details class="club-position-detail"><summary>Ver lista y clubes</summary><p class="note">'+escape(report.squadNote||'Convocatoria registrada; no anticipa la próxima.')+'</p>'+table+sourceLink(report.squadSource,'Convocatoria oficial '+fed)+'</details></section>';
}
function rivalMatchPanel(r,op,m,fed){
 const ref=positionRef(op,m);
 return '<section class="card pad rival-match-card"><div class="table-top"><div><h2>Partidos del rival</h2><small class="note">'+escape(m.date)+' · '+escape(m.shape||'Amistoso')+'</small></div><select id="rival-match" aria-label="Partido del rival">'+r.matches.map((q,i)=>'<option value="'+i+'" '+(i===rivalMatch?'selected':'')+'>'+escape(q.title)+'</option>').join('')+'</select></div><div class="rival-match-maps"><div><h3>Once inicial</h3>'+rivalPitch(r,m,null,op)+'<small class="note">Ubicación nominal del once; no son posiciones medidas.</small></div><div><h3>Posiciones promedio</h3>'+(ref?rivalPitch(r,m,ref,op)+'<p class="note rival-map-caption">'+escape(ref.method||'Mapa de acciones del partido.')+(ref.dimensions?' · '+escape(ref.dimensions)+' (amplitud × profundidad del gráfico)':'')+'</p>':'<div class="rival-map-empty"><p class="note">Sin posiciones promedio comprobadas para este encuentro.</p></div>')+'</div></div>'+rivalMapControls(op,m)+'<div class="rival-match-details"><p>'+escape(m.summary||'')+'</p>'+(m.subs?'<p class="note"><b>Cambios:</b> '+escape(m.subs)+'</p>':'')+sourceLink(m.url,'Ficha del partido')+(m.lineupSource?' · '+sourceLink(m.lineupSource,'Once oficial'):'')+'</div></section>';
}

function rivalDossier(op){return positionData.dossiers?.[op]||null}
function dossierCoachPanel(op){
 const c=rivalDossier(op)?.coach;if(!c)return '';
 return block(c.title,'<p class="note">'+escape(c.scope)+'</p><div class="report-coach-grid">'+c.points.map(([label,value])=>'<div><b>'+escape(label)+'</b><p>'+escape(value)+'</p></div>').join('')+'</div><div class="report-links">'+c.links.map(([label,url])=>sourceLink(url,label)).join(' · ')+'</div>');
}
let passProfile=0;
function rivalPassPanel(op){
 const d=rivalDossier(op),all=d?.passers;if(!all?.length)return '';
 const [name,rows]=all[Math.min(passProfile,all.length-1)],max=Math.max(...rows.map(r=>r[1]));
 return block('Mapa de pases · ciclo anterior','<p class="note">Wyscout, p. 14 · cinco receptores más frecuentes que figuran para cada pasador en el gráfico. Los números del mapa no son el acumulado de los cinco partidos.</p><label class="report-select">Pasador <select id="rival-passer">'+all.map(([n],i)=>'<option value="'+i+'" '+(i===passProfile?'selected':'')+'>'+escape(n)+'</option>').join('')+'</select></label><div class="pass-hub"><div class="pass-hub-source"><b>'+escape(name)+'</b><small>Pasador</small></div><div class="pass-hub-targets">'+rows.map(([n,num])=>'<div class="pass-hub-row"><span class="pass-hub-edge" style="--edge:'+Math.max(2,Math.round(num/max*7))+'px"></span><b>'+num+'</b><span>'+escape(n)+'</span></div>').join('')+'</div></div><p class="note">Seko lidera los pases completados de la muestra: 309/338. Esquema de conexiones dirigidas; no representa ubicaciones ni centralidad global.</p>');
}
function observedAbpPanel(op){
 const a=rivalDossier(op)?.abp;if(!a)return '';
 const table=(title,rows)=>'<div><h4>'+title+'</h4><div class="table-wrap"><table class="report-compact-table"><thead><tr><th>Lanzador</th><th>Pie</th><th>Izq.</th><th>Der.</th></tr></thead><tbody>'+rows.map(([n,p,l,r])=>'<tr><td>'+escape(n)+'</td><td>'+escape(p)+'</td><td>'+l+'</td><td>'+r+'</td></tr>').join('')+'</tbody></table></div></div>';
 const map=([label,name,type,x,y])=>'<div><h4>'+escape(label)+'</h4><div class="sp-pitch report-abp-pitch"><div class="sp-goal"></div><div class="sp-box"></div><div class="sp-small-box"></div><div class="sp-arc"></div><div class="sp-endline"></div><div class="sp-player sp-receiver" style="left:'+x+'%;top:'+y+'%"><i></i><b>'+escape(name)+'</b></div></div><small>'+escape(type)+'</small></div>';
 return '<div class="observed-abp"><h4>'+escape(a.scope)+'</h4><div class="report-two-col">'+table('Córners · 13',a.corners)+table('Tiros libres · 9',a.freekicks)+'</div><div class="report-abp-maps">'+a.targets.slice(0,3).map(map).join('')+'</div><p class="note">'+escape(a.note)+' Ubicaciones aproximadas del gráfico agregado: no son trayectorias.</p></div>';
}
if(typeof document!=='undefined')document.addEventListener('change',e=>{if(e.target.id==='rival-passer'){passProfile=Number(e.target.value);render()}});
function rivalSamplePanel(op){
 const data=window.ARG_POSITION_DATA?.samples?.[op];if(!data)return '';
 return block('Cinco partidos · septiembre–noviembre','<p class="note">'+escape(data.scope)+'</p>'+(data.highlights?'<div class="report-coach-grid">'+data.highlights.map(([n,t])=>'<div><b>'+escape(n)+'</b><p>'+escape(t)+'</p></div>').join('')+'</div>':'')+'<div class="rival-sample-grid">'+data.metrics.map(([label,value])=>'<div><b>'+escape(value)+'</b><small>'+escape(label)+'</small></div>').join('')+'</div><details class="club-position-detail"><summary>Participación y rendimientos en la selección</summary><div class="table-wrap"><table><thead><tr><th>Jugador</th><th>Min.</th><th>Dato destacado</th></tr></thead><tbody>'+data.players.map(([name,min,note])=>'<tr><td><b>'+escape(name)+'</b></td><td>'+escape(min)+'</td><td>'+escape(note)+'</td></tr>').join('')+'</tbody></table></div></details>');
}

/* Japan: pre-March scouting of Go Oiwa, kept separate from Moriyasu's senior-team archive. */
let oiwaAnalysisExpanded=true;

const oiwaSpainMatch={"date":"2026-11-13","shape":"4-4-2","positionPage":3,"passPage":15,"points":[{"number":1,"id":1,"name":"A. Pisano","starter":true,"keeper":true,"x":50.0,"y":92.0,"passX":50.0,"passY":91.9},{"number":3,"id":3,"name":"Keita Kosugi","starter":true,"keeper":false,"x":16.5,"y":50.2,"passX":16.7,"passY":50.3},{"number":4,"id":4,"name":"K. Kita","starter":true,"keeper":false,"x":34.9,"y":61.9,"passX":35.0,"passY":61.9},{"number":5,"id":5,"name":"R. Ichihara","starter":true,"keeper":false,"x":67.1,"y":60.7,"passX":67.0,"passY":60.8},{"number":2,"id":2,"name":"R. Umeki","starter":true,"keeper":false,"x":78.1,"y":55.1,"passX":78.0,"passY":55.2},{"number":7,"id":7,"name":"N. Ishiwatari","starter":true,"keeper":false,"x":40.8,"y":51.7,"passX":40.8,"passY":51.8},{"number":13,"id":13,"name":"S. Saito","starter":true,"keeper":false,"x":29.3,"y":40.4,"passX":29.4,"passY":40.5},{"number":20,"id":20,"name":"H. Ishii","starter":true,"keeper":false,"x":75.7,"y":40.1,"passX":75.5,"passY":40.2},{"number":10,"id":10,"name":"R. Sato","starter":true,"keeper":false,"x":29.0,"y":42.7,"passX":29.2,"passY":42.8},{"number":9,"id":9,"name":"K. Shiogai","starter":true,"keeper":false,"x":50.2,"y":34.3,"passX":50.2,"passY":34.5},{"number":14,"id":14,"name":"Yuto Ozeki","starter":true,"keeper":false,"x":59.7,"y":49.6,"passX":59.7,"passY":49.7},{"number":8,"id":8,"name":"Yotaro Nakajima","starter":false,"keeper":false,"x":50.6,"y":49.6,"passX":50.6,"passY":49.7},{"number":11,"id":11,"name":"Yumeki Yokoyama","starter":false,"keeper":false,"x":16.9,"y":28.5,"passX":17.1,"passY":28.7},{"number":18,"id":18,"name":"Y. Shimamoto","starter":false,"keeper":false,"x":41.3,"y":34.6,"passX":41.4,"passY":34.8},{"number":15,"id":15,"name":"S. Mori","starter":false,"keeper":false,"x":86.2,"y":56.2,"passX":86.0,"passY":56.3},{"number":6,"id":6,"name":"S. Nagano","starter":false,"keeper":false,"x":49.4,"y":55.1,"passX":49.4,"passY":55.1},{"number":16,"id":16,"name":"S. Sasa","starter":false,"keeper":false,"x":74.9,"y":44.6,"passX":74.8,"passY":44.8},{"number":24,"id":24,"name":"S. Ishibashi","starter":false,"keeper":false,"x":85.9,"y":30.0,"passX":85.8,"passY":30.2}],"columns":[{"number":1,"name":"A. Pisano"},{"number":3,"name":"Keita Kosugi"},{"number":4,"name":"K. Kita"},{"number":5,"name":"R. Ichihara"},{"number":2,"name":"R. Umeki"},{"number":7,"name":"N. Ishiwatari"},{"number":13,"name":"S. Saito"},{"number":20,"name":"H. Ishii"},{"number":10,"name":"R. Sato"},{"number":9,"name":"K. Shiogai"},{"number":14,"name":"Yuto Ozeki"},{"number":8,"name":"Yotaro Nakajima"},{"number":11,"name":"Yumeki Yokoyama"},{"number":18,"name":"Y. Shimamoto"},{"number":15,"name":"S. Mori"},{"number":6,"name":"S. Nagano"},{"number":16,"name":"S. Sasa"},{"number":24,"name":"S. Ishibashi"}],"matrix":[[0,0,9,7,2,1,0,1,0,1,0,1,0,0,0,0,0,0],[0,0,4,0,1,4,9,0,8,4,0,3,4,1,0,1,0,0],[8,14,0,21,0,4,5,1,8,3,0,1,1,2,0,0,0,0],[6,3,29,0,10,9,3,8,5,3,1,6,0,0,0,1,1,2],[5,0,2,7,0,3,2,1,2,1,1,3,0,0,0,0,0,0],[0,8,5,12,4,0,2,0,7,0,0,6,0,0,0,0,0,0],[0,3,4,2,1,4,0,0,6,4,1,5,0,0,0,0,0,0],[0,0,0,3,5,0,2,0,2,2,1,1,0,0,0,0,0,0],[0,3,6,3,3,8,6,0,0,0,1,4,0,0,0,0,0,0],[0,1,0,0,0,0,2,0,2,0,1,3,0,0,0,0,0,0],[0,0,1,4,0,0,0,1,0,1,0,0,0,0,0,0,0,0],[0,4,2,9,2,3,2,1,4,2,0,0,1,0,0,2,0,1],[0,0,1,0,0,0,0,0,0,0,0,0,0,3,0,0,0,0],[0,0,2,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0],[0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,6],[0,0,1,0,0,0,0,0,0,0,0,0,2,0,2,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,1,0,0,1,0,0,1],[0,0,0,1,0,0,0,0,0,0,0,0,0,0,5,0,1,0]]};
let oiwaSpainPassSelection='all';
function oiwaSpainConnections(){
 const m=oiwaSpainMatch;
 return m.matrix.flatMap((row,i)=>row.map((n,j)=>({from:m.columns[i],to:m.columns[j],n})).filter(e=>e.n>0)).sort((a,b)=>b.n-a.n);
}
function oiwaSpainNetwork(selection='all'){
 const m=oiwaSpainMatch,individual=selection!=='all'&&selection!=='squad';
 const points=m.points.filter(p=>selection==='all'?p.starter:true).map(p=>({...p,x:p.passX,y:p.passY}));
 const byNum=new Map(points.map(p=>[p.number,p]));
 const connections=oiwaSpainConnections(),selectedEdges=connections.filter(e=>byNum.has(e.from.number)&&byNum.has(e.to.number)&&(individual?(String(e.from.number)===selection||String(e.to.number)===selection):e.n>=4));
 const top=individual?selectedEdges.filter(e=>e.n>=1):selectedEdges;
 const occupied=[],placed=points.map(p=>{let x=p.x,y=p.y,n=0;while(occupied.some(q=>Math.hypot((q.x-x)*.78,q.y-y)<6.5)&&n<70){n++;const a=n*2.39996,r=2.7*Math.sqrt(n);x=Math.max(4,Math.min(96,p.x+Math.cos(a)*r));y=Math.max(4,Math.min(96,p.y+Math.sin(a)*r));}occupied.push({x,y});return {...p,px:x,py:y}});
 const placedByNum=new Map(placed.map(p=>[p.number,p]));
 const lines=top.map(e=>{const a=placedByNum.get(e.from.number),b=placedByNum.get(e.to.number),dx=b.px-a.px,dy=b.py-a.py,l=Math.hypot(dx,dy)||1,off=1.3,ax=a.px-dy/l*off+dx/l*2,ay=a.py+dx/l*off+dy/l*2,bx=b.px-dy/l*off-dx/l*2.8,by=b.py+dx/l*off-dy/l*2.8;return '<line x1="'+ax+'" y1="'+ay+'" x2="'+bx+'" y2="'+by+'" stroke="'+(individual?'#ffdd6a':'#d4eafe')+'" stroke-width="'+Math.min(1.7,.25+e.n/19)+'" opacity=".85" marker-end="url(#oiwa-pass-arrow)"><title>'+escape(e.from.name+' → '+e.to.name+': '+e.n)+'</title></line>'}).join('');
 const nodes=placed.map(p=>'<button type="button" data-action="oiwaspainpass:'+p.number+'" class="rival-match-token arg-network-node '+(p.starter?'':'substitute')+(String(p.number)===selection?' selected':'')+'" style="left:'+p.px+'%;top:'+p.py+'%" title="'+escape(p.name)+'" aria-label="'+escape(p.number+' · '+p.name)+'" aria-pressed="'+String(String(p.number)===selection)+'"><i>'+p.number+'</i></button>').join('');
 const legend='<div class="rival-number-legend">'+points.map(p=>'<span><b>'+p.number+'</b>'+escape(p.name)+(p.starter?'':' (S)')+'</span>').join('')+'</div>';
 const current=m.columns.find(p=>String(p.number)===selection);
 const list=individual?selectedEdges:selectedEdges.slice(0,12);
 return '<div class="pitch rival-pitch rival-study-pitch average-pitch arg-network" id="oiwa-spain-pass-pitch">'+fieldLines()+'<svg class="arg-network-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="oiwa-pass-arrow" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M0 0 L4 2 L0 4" fill="#fff"/></marker></defs>'+lines+'</svg>'+nodes+'</div><p class="note">Wyscout p. 15 · '+(individual?'todas las conexiones registradas del jugador (incluye suplentes)':'conexiones de 4 o más pases en la misma dirección')+'. Celeste: titular; gris: suplente. Las etiquetas pueden desplazarse ligeramente para evitar superposición.</p>'+legend+'<h4>'+escape(current?'Conexiones de '+current.name:'Conexiones principales')+'</h4><div class="report-edge-list">'+list.map(e=>'<div><span>'+escape(e.from.name+' → '+e.to.name)+'</span><b>'+e.n+'</b></div>').join('')+'</div>';
}
function changeOiwaSpainPass(value){
 const v=String(value);
 if(!['all','squad'].includes(v)&&!oiwaSpainMatch.points.some(p=>String(p.number)===v))return false;
 oiwaSpainPassSelection=v;
 const select=document.getElementById('oiwa-spain-pass-selector'),body=document.getElementById('oiwa-spain-pass-body');
 if(select)select.value=v;
 if(body)body.innerHTML=oiwaSpainNetwork(v);
 return true;
}
function oiwaSpainGraphics(){
 const m=oiwaSpainMatch,nominal={...m,lineup:[1,3,4,5,2,13,7,14,20,10,9],slots:[['GK',50,91],['LB',13,69],['LCB',38,72],['RCB',62,72],['RB',87,69],['LM',13,44],['LCM',38,46],['RCM',62,46],['RM',87,44],['CF',38,22],['CF',62,22]],players:m.points};
 const roster={roster:m.points};
 return '<section id="oiwa-spain-graphics" aria-label="Once, posiciones promedio y mapa de pases de Japón Sub-21"><div class="rival-match-maps"><div><h4>Once inicial</h4>'+rivalPitch(roster,nominal,null,'JPN')+'<p class="note">4-4-2 · formación nominal Wyscout, p. 3.</p></div><div><h4>Posiciones promedio</h4>'+argentinaReportPositionMap(m)+'<p class="note">Japón · 47 m de amplitud × 35 m de profundidad del gráfico.</p></div></div><section class="arg-pass-section" style="max-width:760px"><h4>Mapa de pases</h4><p class="note">Seleccioná un futbolista en la cancha o en la lista para ver los pases enviados y recibidos.</p><select id="oiwa-spain-pass-selector" aria-label="Mapa de pases Japón Sub-21"><option value="all" '+(oiwaSpainPassSelection==='all'?'selected':'')+'>Titulares · principales conexiones</option><option value="squad" '+(oiwaSpainPassSelection==='squad'?'selected':'')+'>Todos los jugadores · incluye suplentes</option>'+m.columns.map(p=>'<option value="'+p.number+'" '+(String(p.number)===oiwaSpainPassSelection?'selected':'')+'>'+escape(p.number+' · '+p.name)+'</option>').join('')+'</select><div id="oiwa-spain-pass-body">'+oiwaSpainNetwork(oiwaSpainPassSelection)+'</div><details class="club-position-detail"><summary>Matriz de pases · Wyscout p. 15</summary><p class="note">446 pases entre jugadores registrados en la matriz (447 pases precisos del equipo en el resumen de p. 5). No se asigna el pase restante a ningún jugador.</p>'+argentinaPassTable(m)+'</details></section></section>';
}
function oiwaAnalysisPanel(op){
 if(op!=='JPN')return '';
 const table=(heads,rows)=>'<div class="table-wrap"><table class="table-tight"><thead><tr>'+heads.map(x=>'<th>'+escape(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+escape(String(x))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const forms=[['4-4-2',67,'60,93%','7,88','4–2'],['4-4-1-1',18,'66,78%','5,93','3–0'],['4-2-3-1',15,'73,65%','5,27','5–0']];
 const shapeRows=forms.map(([shape,n,pos,ppda,g])=>'<div class="oiwa-shape"><div><b>'+shape+'</b><strong>'+n+'%</strong></div><div class="oiwa-bar" role="img" aria-label="'+shape+' · '+n+'%"><i style="width:'+n+'%"></i></div><small>Posesión '+pos+' · PPDA '+ppda+' · goles '+g+'</small></div>').join('');
 const principles=[
 ['Construcción asociativa','Centrales con gran volumen de pases y precisión; dos mediocentros apoyan la progresión. Circular, atraer y conectar con laterales y extremos. Hipótesis: orientar nuestra presión y limitar el acceso a ambos pivotes.'],
 ['Desequilibrio exterior','84,3% de los regates se producen en el último tercio; 86,5% en los carriles exteriores (redondeo del mapa). Yokoyama, Ishibashi y Kosugi concentran gran parte del desequilibrio. Observar si la mayor libera a sus extremos con circulación interior o asociaciones lateral-extremo.'],
 ['Presión y transición','PPDA entre 5,27 y 7,88 según sistema en Juegos Asiáticos; 65,1% de las recuperaciones en tercios medio y ofensivo. Ante España sube a 15,0: no asumir presión alta constante. Preparar una primera salida ante dos presionantes, tercer hombre y progresión tras superar la primera línea.'],
 ['Segunda línea y finalización','Shimamoto, Ishii y Nakajima suman seis goles; 72 de 101 tiros dentro del área. Controlar llegadas de mediocampistas y mediapuntas, no solo al delantero centro.'],
 ['Balón parado','29 córneres registrados; 10 remates de córner en la tabla de Wyscout, sin gol. Vigilar rematadores centrales y segundas jugadas; no confundir ausencia de gol con ausencia de peligro.'],
 ['Adaptación al rival','4-4-2 en los tres partidos eliminatorios, con sustituciones que mantienen su estructura; 4-4-1-1 y 4-2-3-1 en fase de grupos. El informe técnico AFC 2026 documenta también 4-3-3 y 4-2-3-1.']
 ];
 const matchRows=[['20/09/26','Kirguistán','7–0','4-2-3-1'],['23/09/26','Tailandia','3–0','4-4-1-1'],['26/09/26','Corea del Norte','1–0','4-4-2'],['30/09/26','Uzbekistán','1–1 (P)','4-4-2'],['03/10/26','Corea del Sur','0–1','4-4-2']];
 const phases=[
 ['Salida nuestra vs. presión','Hipótesis de 4-4-2 sin balón: mediapunta junto al 9; atraer a la primera línea y usar tercer hombre detrás de ella.'],
 ['Presión nuestra vs. salida','Orientar a un central, tapar simultáneamente pivotes; vigilar lateral y receptor exterior.'],
 ['Con balón','Superioridades interiores ante doble pivote, cambios de orientación, atacar la espalda del lateral tras pérdida rival.'],
 ['Sin balón','Controlar recepción exterior y apoyo del lateral, defender centro y llegada de segunda línea; proteger la transición tras pérdida propia.']
 ];
 const intro='<p><b>Hipótesis de modelo:</b> control desde la posesión, desequilibrio exterior, aceleración en el último tercio y recuperación rápida tras pérdida. Línea de cuatro como referencia; posible 4-2-3-1 con paso a 4-4-2 sin balón, no confirmado en la mayor.</p><p class="note">Juegos Asiáticos 2026 · cinco partidos de Japón U23 en Wyscout (U21 para JFA). Oiwa fue designado para asumir en marzo de 2027. El análisis describe su equipo juvenil y propone transferencias a validar, no una alineación confirmada de la selección mayor.</p>';
 const kpis='<div class="oiwa-kpis">'+[['5','Partidos'],['12–2','Goles'],['14,23','xG'],['101','Remates']].map(([value,label])=>'<div><b>'+value+'</b><small>'+label+'</small></div>').join('')+'</div>';
 return '<section class="card pad oiwa-analysis" id="oiwa-analysis" aria-labelledby="oiwa-heading"><div class="section-header"><h2 id="oiwa-heading">Analisis de Go Oiwa (nuevo entrenador)</h2><span class="badge">Informe Wyscout</span></div>'+intro+kpis+
 '<button type="button" class="btn secondary" data-action="oiwa-analysis-toggle" aria-expanded="'+oiwaAnalysisExpanded+'" aria-controls="oiwa-analysis-detail">'+(oiwaAnalysisExpanded?'Ocultar análisis táctico':'Ver análisis táctico completo')+'</button><div id="oiwa-analysis-detail" class="club-position-detail" '+(oiwaAnalysisExpanded?'':'hidden')+'>'+
 '<h3>1. Muestra y sistemas</h3>'+table(['Fecha','Rival','Resultado de Japón','Sistema inicial'],matchRows)+'<p class="note">Siete de los doce goles frente a Kirguistán. Priorizar los tres partidos eliminatorios para extrapolar a Argentina. Resultado de Uzbekistán 1–1 antes de la definición por penales.</p><div class="oiwa-shapes">'+shapeRows+'</div><p class="note">Wyscout, pp. 5–10. Posesión y PPDA por estructura, contextualizados por rivales y marcador.</p>'+
 '<h3>2. Principios de juego</h3><div class="report-coach-grid">'+principles.map(([title,body])=>'<div><b>'+escape(title)+'</b><p>'+escape(body)+'</p></div>').join('')+'</div>'+
 '<h3>3. Construcción y desequilibrio</h3>'+table(['Jugador','Pases','Precisión','Progresivos'],[['Tsuchiya','361','96%','49'],['Nagano','274','92%','34'],['Ichihara','239','94%','38'],['Nakajima','213','90%','27'],['Ozeki','199','90%','29']])+
 '<p class="note">Wyscout, pp. 3–4, 12. Los centrales son protagonistas de la circulación. Los mapas de pases muestran receptores frecuentes, no una secuencia táctica completa.</p>'+
 table(['Jugador','Regates','Centros'],[['Yumeki Yokoyama','40','24'],['Sena Ishibashi','29','16'],['Keita Kosugi','8','20'],['Rei Umeki','0','13']])+'<p class="note">Wyscout, pp. 13, 16. Más de la mitad de los regates se concentra sobre el sector izquierdo del mapa; observar su traslado a la mayor sin asumir la misma asimetría.</p>'+
 '<h3>4. Finalización</h3>'+table(['Jugador','Goles','Remates','xG'],[['Shimamoto','2','12','2,14'],['Ishii','2','9','1,87'],['Nakajima','2','5','1,43'],['Yokoyama','1','16','1,70'],['Michiwaki','0','8','1,29']])+'<p class="note">Wyscout, p. 14. Remates dentro del área: 72 de 101. No confundir el rendimiento juvenil con una predicción de eficacia ante Argentina.</p>'+
 '<h3>5. Transferencia a la selección mayor</h3><p>El 4-2-3-1 ya apareció con Moriyasu frente a Brasil y Paraguay en noviembre de 2026. Oiwa también utilizó 4-3-3 en otras competencias juveniles. Priorizar principios sobre un dibujo fijo: amplitud, relaciones interior-exterior, apoyos de mediocentros y cambios de ritmo.</p><p>Roles a contrastar en la convocatoria: Kamada como mediapunta, Sano y Tanaka como posibles mediocentros, Kubo/Doan/Ito/Nakamura/Sakamoto en sectores exteriores. No constituyen una convocatoria ni un once probable confirmado.</p>'+
 '<h3>6. Consideraciones para el plan de Argentina</h3><div class="report-coach-grid">'+phases.map(([title,body])=>'<div><b>'+escape(title)+'</b><p>'+escape(body)+'</p></div>').join('')+'</div><p class="note">Vulnerabilidades hipotéticas: espalda de laterales adelantados, espacio detrás de la primera presión y superioridad interior ante dos mediocentros. Confirmarlas con vídeo antes de incorporarlas como certezas.</p>'+
 '<h3 id="oiwa-spain">7. Contraste ante España U21 · 13/11/2026</h3><p><b>España 2–0 Japón</b> · Ángel Alarcón (22′), Pablo García (89′). Amistoso internacional. El resultado no refleja por sí solo la producción ofensiva japonesa. El informe de partido aporta una sexta observación independiente de los cinco encuentros de Juegos Asiáticos.</p>'+
 '<div class="oiwa-kpis">'+[['4-4-2','Todo el partido'],['1,46','xG de Japón'],['13 / 6','Remates / a puerta'],['15,0','PPDA de Japón']].map(([value,label])=>'<div><b>'+value+'</b><small>'+label+'</small></div>').join('')+'</div>'+
 '<h4>Once inicial y estructura</h4><p><b>Pisano</b> · Umeki, Ichihara, Kita, Kosugi · Ishii, Ozeki, Ishiwatari, Saito · Shiogai, Sato. Wyscout mantiene el 4-4-2 en los cuatro intervalos (1′–23′, 23′–66′, 66′–78′ y 78′–90+4′). Nakajima entró por Ozeki y terminó como delantero junto a Shimamoto. En las posiciones promedio, Japón ocupa 47 m de ancho y 35 m de largo (España: 46 m y 46 m); no equivale a medir la distancia del bloque sin balón.</p>'+oiwaSpainGraphics()+
 table(['Indicador','Japón','España'],[['Posesión','44%','56%'],['Posesión 1.º / 2.º tiempo','39% / 50%','61% / 50%'],['xG 1.º / 2.º tiempo','0,77 / 0,69','1,70 / 0,12'],['Remates / a portería','13 / 6','8 / 3'],['Remates dentro del área','9','7'],['Pases progresivos precisos','61 de 78 (78%)','35 de 52 (67%)'],['Pases al último tercio','68','53'],['Duración media de posesión','15 s','20 s'],['PPDA','15,0','11,6'],['Recuperaciones (bajas / medias / altas)','82 (37 / 31 / 14)','63 (30 / 24 / 9)'],['Recuperaciones en mitad rival','27','20'],['Regates exitosos','15 de 23 (65%)','6 de 21 (29%)'],['Duelos ganados','54%','44%'],['Córneres / con remate','8 / 4','1 / 1']])+
 '<h4>Patrones que se sostienen y ajustes</h4><div class="report-coach-grid">'+[
 ['Estructura estable','El 4-4-2 se mantiene aun con marcador en contra y siete cambios. Sato, con 8 pases progresivos (7 precisos), conecta más que Shiogai (2); Nakajima termina junto al 9. Posible pareja de roles complementarios, a validar en mayores.'],
 ['Centrales como organizadores','Ichihara completó 14 de 14 pases progresivos y Kita 7 de 9. La red muestra 29 pases Ichihara→Kita y 21 Kita→Ichihara. Kosugi completó 8 de 8 progresivos. Presionar centrales sin liberar recepción de mediocentros y lateral izquierdo.'],
 ['Más verticalidad con menos posesión','15 s por posesión, 78 progresivos y 62% de posesiones que alcanzan mitad rival. No atribuirlo todo al contraataque: Wyscout solo etiqueta uno. La circulación puede acelerar por dentro y por fuera sin necesitar dominar el tiempo de balón.'],
 ['Presión adaptable','PPDA 15,0 frente a 5,27–7,88 en la muestra asiática por sistema. Aun así recupera 82 balones, 14 altos y 27 en mitad rival. La intensidad de presión no es fija: alternar alturas es una hipótesis para comprobar en vídeo.'],
 ['Amenaza de banda y área','18 ataques por izquierda (0,50 xG), 16 centrales (0,63) y 11 por derecha (0,33). Saito 0,51 xG; Shiogai 0,38. 15 de 23 regates exitosos. Vigilar sector izquierdo sin perder protección central.'],
 ['Córner y continuidad','8 córneres, 4 remates derivados; Saito cabecea al 56′ (0,23 xG). Priorizar primera disputa y segunda acción, también con marcador favorable.'],
 ['Ajuste tras el descanso','Posesión 39%→50%; xG de España cae de 1,70 a 0,12. Japón produce 0,69 xG en el segundo tiempo. El estado del marcador y los cambios españoles también pueden explicar el giro: no atribuir causalidad exclusiva a Oiwa.'],
 ['Riesgo central','Los 1,82 xG españoles se atribuyen al carril central del ataque en el mapa. Preparar ocupación entre líneas y ataque central, pero revisar las secuencias de los goles antes de declarar un defecto estructural.']
 ].map(([title,body])=>'<div><b>'+escape(title)+'</b><p>'+escape(body)+'</p></div>').join('')+'</div>'+
 '<h4>Referencias para la reunión y el entrenamiento</h4><ul class="oiwa-video-list"><li><b>Salida propia:</b> disponer una alternativa a los dos puntas; progresar por tercer hombre si saltan y circular si esperan.</li><li><b>Presión propia:</b> orientar la salida de Ichihara/Kita hacia un costado, con vigilancia sobre Kosugi y el doble pivote.</li><li><b>Defensa:</b> proteger carril central, controlar extremos y remate de segunda línea; evitar córneres innecesarios.</li><li><b>Marcador favorable:</b> no bajar la atención; Japón siguió creando ocasiones y conservó su estructura.</li></ul>'+
 '<p class="note"><b>Fuente:</b> Hudl Wyscout, Spain U21 – Japan U21 2–0, 25 páginas: formación y posiciones (pp. 2–3), dinámica y estadísticas (pp. 4–5), organización (p. 10), tiros (p. 13) y mapa de pases (p. 15). Las observaciones juveniles son hipótesis de transferencia a la absoluta, no certezas del debut de Oiwa.</p>'+
 '<h3>8. Prioridades de vídeo</h3><ol class="oiwa-video-list"><li>Corea del Sur – Japón (03/10/2026): final, comportamiento con marcador adverso.</li><li>Uzbekistán – Japón (30/09/2026): partido equilibrado y prolongado.</li><li>Corea del Norte – Japón (26/09/2026): estructura del bloque y gestión de la ventaja.</li><li>España U21 – Japón U21 (13/11/2026): informe contrastado arriba; revisar secuencias completas de goles, presión y progresión.</li><li>Japón – Brasil (14/11/2026): continuidad con la selección mayor de Moriyasu.</li><li>Japón, primer amistoso de marzo de 2027 (previsto el 25/03 en Hiroshima): validar las hipótesis antes del partido de Tokio.</li></ol>'+
 '<p class="note"><b>Fuentes:</b> Hudl Wyscout, informe Japan U23, 18 páginas (muestra 20/09–03/10/2026; pp. 3–17). '+sourceLink('https://assets.the-afc.com/2026_AFC_U23_Asian_Cup_/AFC-U23-Asian-Cup-Saudi-Arabia-2026-Technical-Report.pdf#page=54','Informe técnico AFC · p. 54')+' · '+sourceLink('https://www.jfa.jp/news/00036552/','JFA · designación de Oiwa')+' · '+sourceLink('https://www.jfa.jp/eng/national_team/news/00037032/','JFA · Japón–Brasil')+' · '+sourceLink('https://jfa.jp/samuraiblue/news/00036981/','JFA · agenda de marzo')+'</p></div></section>';
}
function toggleOiwaAnalysis(){
 const el=document.getElementById('oiwa-analysis-detail'),button=document.querySelector('[data-action="oiwa-analysis-toggle"]');if(!el||!button)return;
 oiwaAnalysisExpanded=el.hidden;el.hidden=!oiwaAnalysisExpanded;button.setAttribute('aria-expanded',String(oiwaAnalysisExpanded));button.textContent=oiwaAnalysisExpanded?'Ocultar análisis táctico':'Ver análisis táctico completo';
}

function rivalView(){let f=planContext();return (f.copaId?'<div class="row-actions" style="margin-bottom:14px">'+btn('Dossier Copa América · '+copaName(f.op),'copadossier:'+f.op,'primary')+'</div>':'')+normalRivalView()}
function normalRivalView(){
 let f=planContext(),r=reality.opponents?.[f.op],side=loc(teams[f.op]?.name||'Por definir'),right='<div class="row-actions rival-actions">'+rivalChooser(f)+rivalVideoLink(f.op)+(f.op!=='TBD'?btn('Balón parado','rivalabpopen:'+f.op,'secondary'):'')+copaEntry('rival')+'</div>',subtitle=escape([nextLabel(f),f.venue,f.status].filter(Boolean).join(' · '));
 if(!r)return top('Informe del rival · '+escape(side),subtitle,right)+rivalLivePanel(f.op)+rivalClubPanel(f.op)+block('Pendiente de investigación','<p class="note">Todavía no hay una convocatoria, once o análisis comprobado incorporado para este rival. El dossier se incorporará cuando haya información comprobada.</p>')+(f.op!=='TBD'?rivalAnalysisSection(f.op)+rivalChatSection(f.op):'');
 if(rivalObservedOp!==f.op){rivalMatch=0;rivalObservedOp=f.op}
 let m=r.matches[Math.min(rivalMatch,r.matches.length-1)],ref=positionRef(f.op,m),updates=[...new Map([...(r.news||[]),...(reality.opponentUpdates||[]).filter(x=>x.op===f.op)].map(x=>[x.date+'|'+x.title,x])).values()].sort((a,b)=>b.date.localeCompare(a.date)),fed=r.federation||'JFA';
 return top(teamSmall(f.op)+' '+escape(side),subtitle,right)+rivalLivePanel(f.op)+rivalClubPanel(f.op,r)+
 '<div class="card pad rival-head"><div><h2>'+escape(r.coach.name)+'</h2><p><b>'+escape(r.coach.status)+'</b></p><p>'+escape(r.coach.bio)+'</p>'+sourceLink(r.coach.official,'Nombramiento '+fed)+' · '+sourceLink(r.coach.url,'Declaraciones / información')+'</div><div><small class="note">Revisión · '+escape(r.date)+'</small><p class="note">'+escape(r.context||'La evidencia corresponde al ciclo Moriyasu. Se actualizará con el primer material de Oiwa.')+'</p></div></div>'+
 oiwaAnalysisPanel(f.op)+dossierCoachPanel(f.op)+rivalRosterSection(r,f.op,fed)+
 (r.recentResults?block('Últimos partidos','<div class="rival-results">'+r.recentResults.map(q=>'<div><small>'+escape(q.date)+'</small><b>'+escape(q.score)+'</b><span>'+escape(q.op)+'</span></div>').join('')+'</div>'+sourceLink(r.resultsSource,'Historial oficial')):'')+
 rivalMatchPanel(r,f.op,m,fed)+rivalSamplePanel(f.op)+rivalPassPanel(f.op)+rivalAnalysisSection(f.op)+block('Novedades',updates.map(n=>'<article class="rival-news"><small>'+escape(n.date)+' · '+escape(n.source)+'</small><h3>'+escape(n.title)+'</h3><p>'+escape(n.body)+'</p>'+sourceLink(n.url,'Fuente')+'</article>').join(''))+
 rivalChatSection(f.op);
}
// Compact public scouting; playbacks model only the recorded sequence, not full tracking.
const rivalAnalysisOpen=new Set(),rivalChatOpen=new Set(),rivalPlaySelection=new Map();
let spPlayback={key:'',value:0,running:false,last:0,frame:null};
function rivalStudy(op){return window.ARG_RIVAL_SCOUT?.[op]||globalThis.ARG_COPA?.scout?.[op]?.study||null}
function selectedRivalPlay(op){const plays=rivalStudy(op)?.setpiece?.plays||[];return plays.find(p=>p.id===rivalPlaySelection.get(op))||plays[0]}
function rivalPlayGeometry(play){
 const t=play.scene,front=[50,76],goal=[50,7],corner=[5,9],near=[46,31];
 if(t==='sequence')return null;
 if(t==='rebound')return {ball:[[40,76],[32,8],[49,33],[48,7]],kicker:[40,76],receiver:[49,33],keeper:[32,14]};
 if(t==='corner-run')return {ball:[corner,[60,39],goal],receiver:[60,39],runner:[60,73]};
 if(t==='corner')return {ball:[corner,near,goal],receiver:near};
 if(t==='save')return {ball:[front,[50,14],[50,12]],kicker:front,keeper:[50,13]};
 return {ball:[front,[49,38],goal],kicker:front};
}
function rivalPlayMarker(text,point,cls=''){
 return text&&point?'<div class="sp-player '+cls+'" style="left:'+point[0]+'%;top:'+point[1]+'%"><i></i><b>'+escape(text)+'</b></div>':'';
}
function rivalPlayStage(op,play){
 const g=rivalPlayGeometry(play),color=play.side==='En contra'?'#f1b84c':rivalKit(op).field||'#e44350';
 return '<div class="sp-stage" data-play-id="'+escape(play.id)+'" data-op="'+escape(op)+'" style="--sp-color:'+color+'">'+
 (g?'<div class="sp-pitch" role="img" aria-label="Esquema orientativo de la acción"><div class="sp-goal"></div><div class="sp-box"></div><div class="sp-small-box"></div><div class="sp-arc"></div><div class="sp-endline"></div>'+
 (play.scene.startsWith('corner')?'<i class="sp-corner"></i>':'')+
 rivalPlayMarker(play.kicker,g.kicker)+rivalPlayMarker(play.receiver,g.runner||g.receiver,'sp-receiver')+rivalPlayMarker(play.keeper||(g.keeper?'Arquero':''),g.keeper,'sp-keeper')+
 '<i class="sp-ball" style="left:'+g.ball[0][0]+'%;top:'+g.ball[0][1]+'%"></i></div><small class="note sp-geometry-note">Esquema orientativo · sin coordenadas ni posiciones exactas del resto de jugadores.</small>':
 '<div class="sp-no-pitch"><b>Secuencia de la jugada</b><small class="note">Sin datos suficientes para dibujar ubicaciones.</small></div>')+
 '<div class="sp-steps" role="list">'+play.steps.map((step,i)=>'<div role="listitem" class="sp-step'+(i===0?' active':'')+'" data-step="'+i+'">'+escape(step)+'</div>').join('')+'</div>'+
 '<div class="sp-controls"><button type="button" class="btn primary small" data-sp-control="play">▶ Reproducir</button><button type="button" class="btn secondary small" data-sp-control="reset">↻ Reiniciar</button><span class="note sp-time" aria-live="off">1 / '+play.steps.length+'</span></div></div>';
}
function rivalAbpPlayList(op,set,play){
 const plays=set.plays||[];
 return '<div class="abp-play-grid">'+['A favor','En contra'].map(side=>'<section><h4>'+side+'</h4>'+(plays.filter(p=>p.side===side).map(p=>'<button type="button" class="abp-play-button'+(play?.id===p.id?' selected':'')+'" data-action="rivalabpplay:'+escape(op)+':'+escape(p.id)+'" aria-pressed="'+(play?.id===p.id)+'"><b>'+escape(p.title)+'</b><small>'+escape(p.label+' · '+p.outcome)+'</small></button>').join('')||'<p class="note">Sin jugadas verificadas.</p>')+'</section>').join('')+'</div>';
}
const rivalAbpMapSelection=new Map();
function rivalAbpMapView(op){
 const model=window.ARG_RIVAL_ABP?.get(op);if(!model)return '';
 const type=rivalAbpMapSelection.get(op)||model.defaultType,t=model.tabs[type],def=type==='against',pen=type==='penalty';
 const labels={corner:'Córners',free:'Tiros libres',penalty:'Penales',against:'En contra'};
 const has=k=>{const x=model.tabs[k];return x.left.length+x.right.length+x.unknown.length+x.targets.length+x.cases.length>0};
 const group=(title,rows,cls='')=>'<div class="abp-atlas-zone '+cls+'"><h4>'+escape(title)+'</h4>'+(rows.length?rows.map(r=>'<div class="abp-atlas-player '+escape(r.kind)+'"><span class="abp-atlas-dot" aria-hidden="true">'+(r.kind==='kick'?'⚽':r.kind==='head'||r.kind==='assist'?'↑':'•')+'</span><span><b>'+escape(r.name)+'</b><small>'+escape(r.detail)+'</small></span></div>').join(''):'<small class="abp-atlas-empty">Sin dato</small>')+'</div>';
 const cases=t.cases.map(e=>'<li><b>'+escape(e.date+' · '+loc(teams[e.opponent]?.name||e.opponent))+'</b> · '+escape([e.kicker,e.target,e.outcome,e.note].filter(Boolean).join(' · '))+' '+sourceLink(e.url,'Fuente')+'</li>').join('');
 return '<section class="abp-atlas" id="rival-abp-visual"><h3>Lanzadores y rematadores</h3><div class="abp-atlas-tabs" role="group" aria-label="Tipo de balón parado">'+Object.entries(labels).map(([k,v])=>'<button type="button" class="btn '+(k===type?'primary':'secondary')+' small" data-action="rivalabpmap:'+escape(op)+':'+k+'" aria-pressed="'+(k===type)+'">'+v+(has(k)?'':' · —')+'</button>').join('')+'</div><p class="note">'+escape(t.scope)+(def?' · jugadores del adversario en las acciones concedidas':'')+'</p><div class="abp-atlas-field" role="group" aria-label="Cancha esquemática de lanzadores y rematadores"><div class="abp-atlas-lines" aria-hidden="true"><i></i><i></i><i></i></div>'+
 (pen?group('Ejecutantes de penal',t.unknown,'abp-atlas-center'):
 group('Desde la izquierda',t.left,'abp-atlas-left')+group('Desde la derecha',t.right,'abp-atlas-right')+group(def?'Rematadores e intervenciones ante el rival':'En el área · rematadores identificados',t.targets,'abp-atlas-center')+group('Lanzadores · lado no identificado',t.unknown,'abp-atlas-unknown'))+
 '</div><div class="abp-atlas-legend"><span><i class="kick">⚽</i> Lanzador</span><span><i class="head">↑</i> Cabezazo confirmado</span><span><i class="unknown">•</i> Otro remate / gesto sin confirmar</span></div><p class="note">Mapa de roles: agrupaciones ilustrativas, no posiciones simultáneas ni trayectorias. '+escape(t.note||'Las acciones aisladas no identifican un patrón habitual ni todos los jugadores que entran al área.')+'</p>'+(has(type)?'':'<p class="note">Sin ejecutantes o rematadores identificados para esta variante.</p>')+(cases?'<details class="abp-atlas-evidence"><summary>Acciones documentadas · '+t.cases.length+'</summary><ul>'+cases+'</ul></details>':'')+'</section>';
}
function selectRivalAbpMap(op,type){
 const root=document.getElementById('rival-analysis-detail');if(!root||root.dataset.op!==op||!window.ARG_RIVAL_ABP?.types.includes(type))return;
 rivalAbpMapSelection.set(op,type);const el=root.querySelector('#rival-abp-visual');if(el)el.outerHTML=rivalAbpMapView(op);
}
function rivalSetPieces(op){
 const set=rivalStudy(op)?.setpiece,play=selectedRivalPlay(op);
 if(!set)return '<div class="rival-setpieces">'+rivalAbpMapView(op)+'<p class="note">'+(window.ARG_RIVAL_ABP?.get(op).hasEvidence?'Sin secuencias animadas adicionales registradas.':'Todavía no hay acciones documentadas para este rival.')+'</p></div>';
 return '<div class="rival-setpieces">'+rivalAbpMapView(op)+'<p class="sp-pattern"><b>Patrones observados</b> '+escape(set.pattern||'Sin patrón confirmado.')+'</p>'+
 ('<div class="sp-facts"><div><b>Lanzadores · córners y tiros libres</b><p>'+escape(set.takers||'Sin datos comprobados.')+'</p></div><div><b>Rematadores y cabeceadores documentados</b><p>'+escape(set.targets||'Sin datos comprobados.')+'</p></div></div>')+
 observedAbpPanel(op)+(play?'<h3>Jugadas documentadas</h3>'+rivalAbpPlayList(op,set,play)+'<div class="sp-clip" id="rival-abp-clip"><div class="sp-clip-heading"><div><h4>'+escape(play.title)+'</h4><small class="note">'+escape(play.label+' · '+play.side+' · '+play.outcome)+'</small></div>'+(play.url?sourceLink(play.url,'Ficha del partido'):'<small class="note">Fuente: Wyscout, p. 19</small>')+'</div><p>'+escape(play.description)+'</p>'+rivalPlayStage(op,play)+'</div>':'<p class="note">Todavía no hay secuencias de jugadas documentadas.</p>')+'</div>';
}
function rivalAnalysisSection(op){
 const brief=rivalStudy(op)?.brief||[],open=rivalAnalysisOpen.has(op);
 return '<section class="card pad rival-fold rival-analysis" id="rival-analysis-detail" data-op="'+escape(op)+'"><button type="button" class="rival-abp-toggle" data-action="rivalabp:'+escape(op)+'" aria-expanded="'+open+'" aria-controls="rival-abp-panel"><span>Balón parado</span><span class="abp-toggle-symbol" aria-hidden="true">'+(open?'−':'+')+'</span></button><div class="rival-fold-content" id="rival-abp-panel" data-rival-abp-panel'+(open?'':' hidden')+'><h3>Balón parado · '+escape(loc(teams[op]?.name||op))+'</h3>'+rivalSetPieces(op)+
 (brief.length?'<h3>Claves de juego</h3><ul class="rival-brief">'+brief.slice(0,4).map(a=>'<li><b>'+escape(a.title)+'.</b> '+escape(a.text)+' '+sourceLink(a.url,'Ficha')+(a.more?' · '+sourceLink(a.more,'Otra ficha'):'')+'</li>').join('')+'</ul>':'<p class="note">Sin otras observaciones comprobadas.</p>')+'</div></section>';
}
function toggleRivalAbp(op,forceOpen=false){
 const root=document.getElementById('rival-analysis-detail');if(!root||root.dataset.op!==op)return;
 const panel=root.querySelector('[data-rival-abp-panel]'),button=root.querySelector('.rival-abp-toggle');if(!panel||!button)return;
 const open=forceOpen||panel.hidden;panel.hidden=!open;button.setAttribute('aria-expanded',String(open));const symbol=button.querySelector('.abp-toggle-symbol');if(symbol)symbol.textContent=open?'−':'+';
 if(open){rivalAnalysisOpen.add(op);root.scrollIntoView?.({block:'start',behavior:'smooth'})}else{rivalAnalysisOpen.delete(op);spStop(true)}
}
function selectRivalAbpPlay(op,id){
 const root=document.getElementById('rival-analysis-detail');if(!root||root.dataset.op!==op||!rivalStudy(op)?.setpiece?.plays?.some(p=>p.id===id))return;
 rivalPlaySelection.set(op,id);spStop(true);
 const target=root.querySelector('.rival-setpieces');if(target)target.outerHTML=rivalSetPieces(op);
 root.querySelector('#rival-abp-clip')?.scrollIntoView({block:'start',behavior:'smooth'});
}
function spPosition(points,t){
 const x=Math.max(0,Math.min(1,t))*(points.length-1),i=Math.min(points.length-2,Math.floor(x)),u=x-i;
 return [points[i][0]+(points[i+1][0]-points[i][0])*u,points[i][1]+(points[i+1][1]-points[i][1])*u];
}
function spPaint(stage,play,value){
 const step=Math.min(play.steps.length-1,Math.floor(value*play.steps.length));
 stage.querySelectorAll('.sp-step').forEach((el,i)=>{el.classList.toggle('active',i===step);el.classList.toggle('past',i<step)});
 const g=rivalPlayGeometry(play),ball=stage.querySelector('.sp-ball');
 if(g&&ball){const p=spPosition(g.ball,value);ball.style.left=p[0]+'%';ball.style.top=p[1]+'%';}
 if(g?.runner){const p=spPosition([g.runner,g.receiver],Math.min(1,value*1.8)),el=stage.querySelector('.sp-receiver');if(el){el.style.left=p[0]+'%';el.style.top=p[1]+'%'}}
 const time=stage.querySelector('.sp-time'),button=stage.querySelector('[data-sp-control="play"]');
 if(time)time.textContent=(step+1)+' / '+play.steps.length;
 if(button){const label=spPlayback.running?'Ⅱ Pausar':value>=1?'↻ Repetir':value>0?'▶ Continuar':'▶ Reproducir';if(button.textContent!==label)button.textContent=label}
}
function spStop(reset=false){if(spPlayback.frame!=null)cancelAnimationFrame(spPlayback.frame);spPlayback.frame=null;spPlayback.running=false;spPlayback.last=0;if(reset){spPlayback.key='';spPlayback.value=0}}
function spTick(now){
 const stage=document.querySelector('.sp-stage'),play=stage&&selectedRivalPlay(stage.dataset.op);
 if(!stage||!play||stage.dataset.playId!==spPlayback.key||stage.closest('[data-rival-abp-panel]')?.hidden!==false){spStop();return}
 if(spPlayback.last)spPlayback.value=Math.min(1,spPlayback.value+(now-spPlayback.last)/4800);
 spPlayback.last=now;
 if(spPlayback.value>=1)spStop();
 spPaint(stage,play,spPlayback.value);
 if(spPlayback.running)spPlayback.frame=requestAnimationFrame(spTick);
}
document.addEventListener('click',e=>{
 const control=e.target.closest('[data-sp-control]');if(!control)return;
 const stage=control.closest('.sp-stage'),play=stage&&selectedRivalPlay(stage.dataset.op);if(!play)return;
 if(spPlayback.key!==play.id){spStop(true);spPlayback.key=play.id}
 if(control.dataset.spControl==='reset'){spStop();spPlayback.value=0;spPaint(stage,play,0);return}
 if(spPlayback.running){spStop();spPaint(stage,play,spPlayback.value);return}
 if(spPlayback.value>=1)spPlayback.value=0;
 spPlayback.running=true;spPlayback.last=0;spPaint(stage,play,spPlayback.value);spPlayback.frame=requestAnimationFrame(spTick);
});
document.addEventListener('change',e=>{if(e.target.id==='rival-match'){rivalMatch=Number(e.target.value);render()}});

function pitchHTML(){return boardHTML('attack')}
function tacticsControls(phase){return tacticsConfig.filter(([key])=>!phase||(phase==='attack'?['style','mentality','tempo','width'].includes(key):['press','defWidth','compact'].includes(key))).map(([key,label,options])=>'<div class="tactic-select"><label for="tc-'+key+'">'+escape(loc(label))+'</label><select id="tc-'+key+'" data-tactic="'+key+'">'+options.map(([v,l])=>'<option value="'+v+'" '+((state.tactics[key]||options[0][0])===v?'selected':'')+'>'+escape(loc(l))+'</option>').join('')+'</select></div>').join('')}
function imageButtons(kind,disabled=false,compact=false){
 const label={squad:'convocatoria',plan:'las cuatro pizarras',attack:'pizarra con balón',defense:'pizarra sin balón',press:'presión vs salida rival',build:'salida nuestra vs presión'}[kind]||'imagen';
 const off=disabled?'disabled ':'';
 return btn(compact?'Compartir':'Compartir imagen','image-share:'+kind,'whatsapp small',off+'aria-label="Compartir imagen de '+label+'" title="Compartir imagen de '+label+' por WhatsApp u otras apps"')+
 btn(compact?'↓ JPG':'Descargar JPG','image-download:'+kind,'secondary small image-download',off+'aria-label="Descargar imagen de '+label+'" title="Descargar imagen JPG de '+label+'"');
}
function imageSnapshot(kind){
 const author=state.manager?.trim()&&state.manager!=='Seleccionador'?' · '+state.manager.trim():'';
 if(kind==='squad'){
  const points=squadPositions(),selected=state.squad.map(player).filter(Boolean);
  return {kind,title:'Argentina · Convocatoria',subtitle:selected.length+' jugadores'+author,filename:'argentina-convocatoria.jpg',boards:[{
   horizontal:true,label:'Convocatoria',players:selected.map(p=>({id:p.id,name:mapName(p),keeper:p.group==='GK',...points[p.id]})),links:cleanLinks(state.squadLinks,selected.map(p=>p.id)),rivals:[],arrows:[],ball:null
  }]};
 }
 if(kind!=='plan'&&!phases.includes(kind))throw Error('Pizarra inválida');
 const f=planContext(),rival=f.op==='TBD'?'Plan general':loc(teams[f.op]?.name||'Rival'),board=boardsFor(),marks=cleanBoardAnnotations(board.annotations),rivals=cleanRivals(board.rivals),selected=state.lineup.filter(id=>id&&player(id));
 const sub=[rival,nextLabel(f),selected.length+'/11 titulares'].filter(Boolean).join(' · ')+author;
 const boards=(kind==='plan'?phases:[kind]).map(phase=>({
  horizontal:planPitchHorizontal,label:phaseName[phase],players:state.lineup.flatMap((id,i)=>{const p=id&&player(id);return p?[{id:p.id,name:displayShort(p),number:shirtNumber(id),keeper:p.group==='GK',...boardViewPoint(boardPoint(phase,i,id,board),planPitchHorizontal)}]:[]}),
  links:cleanLinks(state.squadLinks,selected),rivals:rivals[phase].map(p=>boardViewPoint(p,planPitchHorizontal)),rivalKit:rivalKit(f.op),arrows:marks[phase].arrows.map(a=>({from:boardViewPoint(a.from,planPitchHorizontal),to:boardViewPoint(a.to,planPitchHorizontal)})),ball:boardViewPoint(marks[phase].ball,planPitchHorizontal)
 }));
 return {kind,title:kind==='plan'?'Argentina · Plan de partido':'Argentina · '+phaseName[kind],subtitle:sub,filename:'argentina-'+(kind==='plan'?'plan-de-partido':kind==='attack'?'con-balon':kind==='defense'?'sin-balon':kind==='press'?'presion-vs-salida-rival':'salida-nuestra-vs-presion')+'.jpg',boards};
}
function exportTacticalImage(kind,share=false){
 if(kind==='squad'&&!state.squad.length)return notify('Agregá algún jugador a la convocatoria.');
 try{const spec=imageSnapshot(kind),canvas=window.ARG_IMAGE_EXPORT.render(spec);
  // No esperar ni abrir un modal antes de invocar el selector nativo de destino.
  window.ARG_IMAGE_EXPORT.deliver(canvas,spec.filename,share,notify).catch(()=>notify('No se pudo crear la imagen. Volvé a intentar.'));
 }catch{notify('No se pudo crear la imagen. Volvé a intentar.')}
}
function boardViewControls(){return '<div class="pitch-view-toolbar"><div class="pitch-view-switch" role="group" aria-label="Vista de cancha">'+btn('Cancha horizontal','boardview:horizontal','secondary small '+(planPitchHorizontal?'pitch-view-selected':''),'aria-pressed="'+planPitchHorizontal+'"')+btn('Cancha vertical','boardview:vertical','secondary small '+(!planPitchHorizontal?'pitch-view-selected':''),'aria-pressed="'+!planPitchHorizontal+'"')+'</div></div>'}
let mobilePlanSection='board',mobilePlanPhase='attack',mobileCalendarOpen=false,compareBoards=true;
function mobilePlanControls(){
 const tabs=[['lineup','Once · '+state.lineup.filter(id=>id&&state.squad.includes(id)).length+'/11'],['board','Pizarra'],['abp','Balón parado']];
 return '<div class="mobile-plan-tabs mobile-segments" role="group" aria-label="Sección del plan de partido">'+tabs.map(([key,label])=>'<button type="button" data-action="mobileplan:'+key+'" aria-pressed="'+(mobilePlanSection===key)+'">'+label+'</button>').join('')+'</div>';
}
function mobilePhaseControls(){
 return '<div class="mobile-phase-tabs mobile-segments" role="group" aria-label="Pizarra táctica">'+[['attack','Con balón'],['defense','Sin balón'],['press','Presión'],['build','Salida']].map(([key,label])=>'<button type="button" data-action="mobilephase:'+key+'" aria-pressed="'+(!compareBoards&&mobilePlanPhase===key)+'">'+label+'</button>').join('')+'<button type="button" class="desktop-compare" data-action="compareboards" aria-pressed="'+compareBoards+'">'+(compareBoards?'Ver una':'Ver todas')+'</button></div>';
}
function mobileMore(){modal('Más secciones','<div class="mobile-more-grid">'+[['rival','◎','Rival'],['competition','▣','Agenda FIFA'],['follow','◷','Seguimiento'],['history','▤','Partidos anteriores'],['iglu','◉','Iglu'],['match','▶','Simulación'],['news','↻','Novedades'],['offline','✈','Modo avión'],['settings','⚙','Configuración']].map(([key,icon,name])=>'<button type="button" data-action="mobilego:'+key+'"><span aria-hidden="true">'+icon+'</span><b>'+name+'</b><i aria-hidden="true">›</i></button>').join('')+'</div>',true)}
function updateMobileNavigation(){
 const active=['home','squad','tactics','training'].includes(page)?page:'more';
 document.querySelectorAll('[data-mobile-page]').forEach(b=>{const selected=b.dataset.mobilePage===active;b.classList.toggle('active',selected);if(selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 document.body.dataset.page=page;
}
function tacticsView(){return top('Plan de partido','','<div class="row-actions board-image-actions">'+imageButtons('plan')+'</div>')+tacticalContext()+mobilePlanControls()+'<div class="mobile-plan-body" data-mobile-plan="'+mobilePlanSection+'" data-plan-compare="'+compareBoards+'">'+lineupPicker()+'<details class="card pad abp-plan" id="arg-setpieces-detail" '+(abpOpen.has(planKey(planContext()))?'open':'')+'><summary class="abp-summary">Balón parado · Argentina</summary><div id="arg-setpieces-host"></div></details>'+mobilePhaseControls()+boardViewControls()+'<div class="two-boards'+(planPitchHorizontal?' horizontal-layout':'')+'" data-mobile-phase="'+mobilePlanPhase+'" data-compare="'+compareBoards+'">'+phases.map(boardPanel).join('')+'</div></div>'}

const abpOpen=new Set();
function mountSetPieces(){
 const d=document.getElementById('arg-setpieces-detail'),host=document.getElementById('arg-setpieces-host');if(!d?.open||!host||host.dataset.mounted||!window.ARG_SETPIECES)return;
 host.dataset.mounted='1';const f=planContext(),roster=state.squad.map(id=>player(id)).filter(Boolean).map(p=>({id:p.id,name:displayShort(p),number:shirtNumber(p.id)??'',keeper:p.group==='GK',roles:p.roles,group:p.group}));
 window.ARG_SETPIECES.mount(host,{key:planKey(f),roster,xi:state.lineup.slice(),color:rivalKit(f.op).field});
}
document.addEventListener('toggle',e=>{if(e.target.id!=='arg-setpieces-detail')return;const k=planKey(planContext());if(e.target.open){abpOpen.add(k);mountSetPieces()}else abpOpen.delete(k)},true);
function profileBars(){let p=profile();return [['Atac',p.att],['Mig del camp',p.mid],['Defensa',p.def]].map(([l,v])=>'<div class="barline"><span>'+l+'</span><div class="progress"><i style="width:'+round(v)+'%"></i></div><b>'+round(v)+'</b></div>').join('')}
function restartSimulationState(old,initial){
 const next={...old,cycle:0,fixtures:initial.fixtures,records:[],history:[],match:null,morale:initial.morale,stageDone:false,stageResult:'',done:false,playerData:initial.playerData,copa2028:old.copa2028?{...old.copa2028,gold:{phase:0,prelims:[],groups:[],matches:[],qualified:[],champion:null},copa:null}:null};
 if(old.cycle===0&&Array.isArray(old.fixtures)&&old.fixtures.length)next.fixtures=old.fixtures;
 return next;
}
function resetSimulationModal(){
 modal('Reiniciar','<p>Se reinician los partidos simulados, sus resultados y la progresión del juego. Se conservan tu convocatoria, once, planes, balón parado y entrenamientos.</p><div class="row-actions" style="margin-top:16px">'+btn('Cancelar','close','secondary')+btn('Reiniciar','restartsim','primary')+'</div>',true)
}
function restartSimulation(){
 state=restartSimulationState(state,newState(state.manager));const u=drillState(),first=marchTrainingDays()[0];if(first){u.fixture=first.fixture;u.day=first.day;u.active=''}
 planSlot=upcoming()?.slot||'';put('argentina2030-plan-slot',planSlot);save();closeModal();go('home');notify('Simulación reiniciada. Tu trabajo se conserva.');
}
function matchEvidence(op){const d=positionData.dossiers?.[op]?.simulation;return d?'<p class="card pad note">Simulación: '+escape(d.scope)+'</p>':''}
function simulationClock(m){return m.minute===90?'90′ · FINAL':m.minute===45&&!simTimer?'45′ · ENTRETIEMPO':String(m.minute).padStart(2,'0')+'′'}
function simulationStatus(m){return m.minute===90?'Finalizado':m.minute===45&&!simTimer?'Entretiempo':simTimer?'En juego':m.minute===0?'Listo':'Pausado'}
function simulationEvents(m){return [...m.events].reverse().map(e=>'<div class="event '+e.type+'"><span class="minute">'+e.minute+'′</span><span class="ev-icon">'+(e.type==='goal'||e.type==='against'?'⚽':e.type==='sub'?'⇄':e.type==='save'?'🧤':'•')+'</span><span>'+escape(loc(e.text))+'</span></div>').join('')}
function simulationStats(m){return compareStat('Posesión',m.pos||50,100-(m.pos||50),'%')+compareStat('Remates',m.shots,m.oppShots)+compareStat('Al arco',m.on,m.oppOn)+compareStat('xG',m.xg,m.oppXg,'',true)}
function simulationControls(m){return m.minute===90?btn('Confirmar resultado','finish','primary block'):btn(simTimer?'❚❚ Pausar':m.minute===45?'▶ Segundo tiempo':m.minute===0?'▶ Jugar':'▶ Continuar','simtoggle','primary')+btn('Cambios '+m.subs+'/5','submodal','secondary',m.subs>=5?'disabled':'')+btn('+1 min','simstep','secondary',simTimer?'disabled':'')}
function matchView(){
 if(state.stageDone)return top('Simulación','La competición ha finalizado.',btn('Reiniciar','restartsimconfirm','secondary'))+nextCard();
 let m=state.match;if(!m)return top('Simulación','',btn('Reiniciar','restartsimconfirm','secondary'))+matchEvidence(upcoming()?.op)+'<div class="layout"><div class="stack">'+nextCard()+block('Preparación','<div class="row-actions">'+btn('Revisar el once','nav:tactics')+btn('Comenzar partido','start','primary')+'</div>')+'</div>'+block('Plan de partido','<div class="tactic-post">'+profileBars()+'</div>')+'</div>';
 const finished=m.minute===90;
 return top(finished?'Final del partido':'Simulación',currentStage().name+' · '+escape(m.fixture.label||''),btn('Reiniciar','restartsimconfirm','secondary'))+
 '<div class="sim-live-layout"><section class="card sim-score-card"><div class="sim-clock-row"><span class="sim-status" id="sim-status">'+simulationStatus(m)+'</span><b id="sim-clock">'+simulationClock(m)+'</b></div><div class="sim-scoreline"><div>'+teamIcon(teamCode)+'<b>'+nationalName()+'</b></div><strong id="sim-score">'+m.gf+' – '+m.ga+'</strong><div>'+teamIcon(m.fixture.op)+'<b>'+escape(teams[m.fixture.op].name)+'</b></div></div><div class="sim-timeline"><div class="sim-track" role="progressbar" aria-label="Tiempo de partido" aria-valuemin="0" aria-valuemax="90" aria-valuenow="'+m.minute+'"><i id="sim-progress" style="width:'+(m.minute/90*100)+'%"></i><b></b></div><div class="sim-minutes"><span>0′</span><span>45′</span><span>90′</span></div></div>'+(m.pens?'<p class="sim-pens">Penales: '+escape(m.pens)+'</p>':'')+'<div class="sim-controls" id="sim-controls">'+simulationControls(m)+'</div>'+(!finished?'<div class="sim-speed"><label>Velocidad <select id="sim-speed"><option value="850" '+(simDelay===850?'selected':'')+'>Normal</option><option value="400" '+(simDelay===400?'selected':'')+'>Rápida</option><option value="180" '+(simDelay===180?'selected':'')+'>Muy rápida</option></select></label>'+btn('Ir al final','fast','secondary small')+'</div>':'')+'</section><section class="card pad sim-event-card"><div class="section-header"><h2>Minuto a minuto</h2></div><div class="events sim-events" id="sim-events">'+simulationEvents(m)+'</div></section><section class="card pad sim-stat-card"><div class="section-header"><h2>Estadísticas</h2></div><div id="sim-stats">'+simulationStats(m)+'</div></section><section class="card pad sim-decisions">'+(finished?'<h2>Partido finalizado</h2>':'<details><summary><b>Decisiones tácticas</b></summary>'+tacticsControls()+'</details>')+'</section></div>';
}
function compareStat(label,a,b,suffix='',decimal=false){let t=Number(a)+Number(b),x=t?Number(a)/t*100:50;return '<div class="compare-stat"><div class="num">'+(decimal?Number(a).toFixed(2):a)+suffix+'</div><div><div class="comp-label">'+label+'</div><div class="compare-bars"><i style="width:'+x+'%"></i><i style="width:'+(100-x)+'%"></i></div></div><div class="num">'+(decimal?Number(b).toFixed(2):b)+suffix+'</div></div>'}
// Copa América 2028 office — results and logistics belong to the local campaign.
const copaAPI=()=>globalThis.ARG_COPA;
let copaTab='overview',copaOrigin='rival',copaOp='BRA';
function copaState(){return state.copa2028||(state.copa2028=copaAPI().init())}
function copaName(id){return escape(loc(teams[id]?.name||id))}
function copaTeam(id){return teamSmall(id)+' '+copaName(id)}
function copaDate(d){return d?d.split('-').reverse().join('/'):'Por definir'}
function copaPlanFixtures(){return state.cycle===0&&state.copa2028?.copa?[...state.fixtures,...copaAPI().argentinaFixtures(state.copa2028)]:state.fixtures}
function copaEntry(origin){if(teamCode!=='ARG'||!copaAPI())return '';return btn('Copa América 2028','copaopen:'+origin,'secondary copa-entry-button')}
function copaStatus(id,s){if(copaAPI().south.includes(id))return 'Participación confirmada';if(s.gold.qualified.includes(id))return 'Clasificado · simulación';if(s.gold.qualified.length)return 'No clasificado · simulación';if(s.gold.phase>=1&&s.gold.prelims.some(x=>x.a===id||x.b===id)&&!s.gold.prelims.some(x=>x.winner===id))return 'Eliminado en preliminares · simulación';return copaAPI().direct.includes(id)?'Copa Oro confirmada · cupo pendiente':'Preliminares · cupo pendiente'}
function copaStandings(ids,rows,title,cut){return '<section class="copa-group"><h3>'+title+'</h3><div class="table-wrap"><table class="table-tight"><thead><tr><th>Selección</th><th>PJ</th><th>DG</th><th>Pts</th></tr></thead><tbody>'+rows.map((r,i)=>'<tr class="'+(r.id==='ARG'?'cat-row':'')+'"><td>'+btn(copaTeam(r.id),'copadossier:'+r.id,'copa-team-link')+(r.p&&i<cut?' <span class="copa-dot" aria-label="Zona de clasificación"></span>':'')+'</td><td>'+r.p+'</td><td>'+((r.gf-r.ga)>0?'+':'')+(r.gf-r.ga)+'</td><td><b>'+r.pts+'</b></td></tr>').join('')+'</tbody></table></div></section>'}
function copaMatchRows(ms,venues=false){return '<div class="copa-scroll">'+(ms.length?ms.map(m=>'<div class="copa-match"><small>'+copaDate(m.date)+(venues&&m.city!=null?' · '+escape(copaAPI().cities[m.city][0]):'')+'</small><div><b>'+copaTeam(m.a)+'</b><strong>'+ (m.ga===null?'–':m.ga+' – '+m.gb)+'</strong><b>'+copaTeam(m.b)+'</b></div>'+(m.pens?'<small>Penales '+escape(m.pens)+'</small>':'')+'</div>').join(''):'<p class="note">Pendiente de sorteo o resultados de la fase anterior.</p>')+'</div>'}
function copaGoldView(s){let g=s.gold,A=copaAPI();return block('Copa Oro 2027 · clasificación', '<p class="note">Reglamento confirmado: dos grupos de ocho (cuatro partidos por equipo), pasan cuatro de cada grupo. Los semifinalistas de Concacaf y los mejores eliminados en cuartos completan seis cupos. Arabia Saudita es invitada, no elegible.</p><div class="row-actions">'+(g.phase<9?btn('Simular '+A.goldLabels[g.phase],'copagold','primary')+btn('Completar Copa Oro','copagoldall','secondary'):'<span class="badge green">Finalizada · simulación</span>')+'</div><div class="copa-timeline">'+A.goldDates.map((d,i)=>'<div class="'+(g.phase>i?'completed':g.phase===i?'current':'')+'"><span>'+copaDate(d)+'</span><b>'+A.goldLabels[i]+'</b></div>').join('')+'</div>'+sourceLink(A.sources.rules,'Reglamento oficial')+' · '+sourceLink(A.sources.gold,'Criterios oficiales'))+
block('Preliminares · marzo','<div class="copa-scroll">'+A.prelim.map(([a,b],i)=>{let r=g.prelims[i];return '<div class="copa-match"><div><b>'+copaTeam(a)+'</b><strong>vs.</strong><b>'+copaTeam(b)+'</b></div>'+(r?'<small>Ida '+r.legs[0].ga+'–'+r.legs[0].gb+' · vuelta '+r.legs[1].ga+'–'+r.legs[1].gb+' ('+copaName(b)+' local) · avanza '+copaName(r.winner)+'</small>':'')+'</div>'}).join('')+'</div>')+
(g.groups.length?block('Grupos · Copa Oro','<div class="copa-grid">'+g.groups.map((ids,i)=>copaStandings(ids,A.goldTable(s,i),'Grupo '+String.fromCharCode(65+i),4)).join('')+'</div><details class="copa-detail"><summary>Resultados de fase de grupos</summary>'+copaMatchRows(g.matches.filter(m=>m.phase==='G'))+'</details>'):'')+
block('Eliminación directa · Copa Oro',copaMatchRows(g.matches.filter(m=>m.phase!=='G'))+(g.champion?'<p><b>Campeón simulado: '+copaTeam(g.champion)+'</b></p>':''))+
block('Alertas para la oficina',g.phase>=7?'<p><b>Seis cupos resueltos en la simulación.</b> '+g.qualified.map(copaTeam).join(' · ')+'</p>':g.phase>=3?'<p>Seguimiento abierto de los grupos: '+g.groups.flat().filter(x=>x!=='SAU').length+' selecciones elegibles. La clasificación se define en cuartos.</p>':g.phase===1?'<p>Ya se conocen los siete ganadores simulados de preliminares.</p>':'<p class="note">Los resultados y alertas se incorporan al avanzar el calendario de 2027.</p>') }
function copaCalendarView(s){let c=s.copa,A=copaAPI();let list=[['Marzo 2027','Preliminares Copa Oro'],['8 abril 2027','Sorteo Copa Oro'],['17 junio – 11 julio 2027','Copa Oro · clasificación'],['Fecha pendiente','Sorteo Copa América'],['Mayo – junio 2028','Preparación Argentina (proyección)'],['9 junio – 9 julio 2028','Copa América'],['Julio 2028','Juegos Olímpicos Los Ángeles']];return block('Calendario del ciclo','<div class="copa-timeline">'+list.map(([d,l])=>'<div><span>'+d+'</span><b>'+l+'</b></div>').join('')+'</div>')+
block('Calendario de Argentina',c?'<div class="copa-scroll">'+A.argentinaFixtures(s).map((f,i,fs)=>{let l=A.logistics(fs[i-1]||f,f),m=c.matches.find(x=>x.id===f.copaId);return '<article class="copa-itinerary"><small>'+copaDate(f.date)+' · '+escape(f.label)+'</small><h3>'+copaTeam(f.op)+(m.ga!==null?' · '+(m.a==='ARG'?m.ga+'–'+m.gb:m.gb+'–'+m.ga):'')+'</h3><p>'+escape(f.venue)+'</p>'+(i?'<p class="note">'+l.days+' días entre partidos · '+l.distance+' km en línea recta</p>':'')+'<p class="note">'+escape(A.cities[f.city][4])+'</p><div class="row-actions">'+btn('Plan de partido','copaplan:'+f.slot,'secondary small')+btn('Entrenamiento','copatrain:'+f.slot,'secondary small')+'</div></article>'}).join('')+'</div>':'<p class="note">El sorteo generará el calendario de Argentina y su itinerario.</p>')+
(c?block('Los 32 partidos del escenario', '<details class="copa-detail" open><summary>24 partidos de grupos</summary>'+copaMatchRows(c.matches.filter(m=>m.phase==='G'),true)+'</details><details class="copa-detail"><summary>8 partidos de eliminación directa</summary>'+copaMatchRows(c.matches.filter(m=>m.phase!=='G'),true)+'</details>'):'')+
block('Sedes candidatas · no oficiales','<div class="copa-grid">'+A.cities.map(v=>'<article class="copa-group"><h3>'+v[0]+'</h3><b>'+v[1]+'</b><p class="note">'+v[4]+' (climatología orientativa, no pronóstico)</p><small>'+v[5]+' · por confirmar disponibilidad.</small></article>').join('')+'</div>')+
block('Juegos Olímpicos · gestión de cargas','<p>LA28 · julio 2028. El calendario publicado ubica el inicio del fútbol masculino inmediatamente después de la Copa América. Planificar liberación de clubes, elegibilidad y descanso; no se presupone clasificación de Argentina ni disponibilidad olímpica.</p>'+sourceLink(A.sources.olympics,'Calendario LA28')+'<h3 style="margin-top:14px">Jugadores jóvenes de tu convocatoria</h3><p class="note">Nacidos desde 2005, criterio sub-23 de referencia (reglamento 2028 pendiente de confirmación).</p><p>'+state.squad.map(player).filter(p=>p?.y>=2005).map(p=>escape(p.name)).join(' · ')+'</p><label for="copa-olympic">Plan de disponibilidad y acuerdos con clubes</label><textarea id="copa-olympic" rows="3" style="width:100%">'+escape(s.olympic||'')+'</textarea>'+btn('Guardar planificación','copaolympic','primary'))}
function copaReport(id){return reality.opponents?.[id]||copaAPI().scout?.[id]||{roster:[],matches:[]}}
function copaPassView(id,r){
 const existing=rivalPassPanel(id);if(existing)return existing;
 const links=r.goalLinks||[];
 return block('Red de pases y relaciones','<p class="note">Sin matriz de pases verificada. No se atribuye centralidad ni volumen de pases a partir de asistencias.</p>'+(links.length?'<h3>Sociedades en acciones de gol</h3><p class="note">Asistencias documentadas en los partidos de referencia; no representa todos los pases.</p><div class="copa-pass-list">'+links.map(([a,b,n])=>'<div><b>'+escape(a)+'</b><span style="--edge-width:'+Math.min(100,n*45)+'%"><i></i><strong>'+n+'</strong></span><b>'+escape(b)+'</b></div>').join('')+'</div>':''));
}
function copaPlayerView(id){const report=copaReport(copaOp),p=report.roster.find(q=>q.id===id||String(q.number)===id);if(!p)return;const current=(clubCurrent.rivals?.[copaOp]||[]).find(q=>q.id===p.id)||{},r={...p,...current};const role=rivalRosterPositions(report).find(q=>q.p.id===p.id)?.role;return modal(escape(p.name),'<p><b>'+escape(rivalRosterRoleNames[role]||rivalFollowGroup(r,report.roster))+'</b> · '+escape(r.club||'Club sin verificar')+(current.verifiedAt?'':' (convocatoria)')+'</p><div class="report-coach-grid"><div><b>Dorsal</b><p>'+escape(p.number??'—')+'</p></div><div><b>Minutos últimos 21 días</b><p>'+rivalFollowMinutes(r)+'</p></div><div><b>Edad / altura / pie hábil</b><p>'+escape([r.dob?Math.floor((Date.now()-Date.parse(r.dob))/31557600000)+' años':null,r.height?r.height+' cm':null,r.foot].filter(Boolean).join(' · ')||'Sin dato verificado')+'</p></div><div><b>Posición promedio</b><p>Consultar el mapa del partido cuando esté registrado.</p></div></div><h3>Último partido de club</h3><p>'+rivalFollowMatch(r.matches?.[0])+'</p>'+sourceLink(report.squadSource,'Fuente de convocatoria')+'<div class="row-actions">'+btn('Cerrar','close')+'</div>',true)}
function copaExtraMatches(r){return (r.extraMatches||[]).map(m=>'<article class="copa-itinerary"><small>'+escape(m.date+' · '+m.coach)+'</small><h3>'+escape(m.title)+'</h3><p>'+escape(m.summary)+'</p>'+sourceLink(m.url,'Ficha del partido')+'</article>').join('')}
function copaDossierView(s,id){
 const A=copaAPI(),r=copaReport(id),coach=A.coaches[id],isPriority=A.priorityRivals.includes(id);
 const gold=s.gold.matches.filter(m=>m.a===id||m.b===id),cm=s.copa?.matches.filter(m=>(m.a===id||m.b===id)&&m.ga!==null)||[];
 const historic=id==='URU'?'2026-11-14':id==='CRC'?'2026-11-18':null;
 const prefix='<div id="copa-dossier-start"></div>'+block(copaTeam(id),'<div class="row-actions">'+(isPriority?'<span class="badge green">Rival confirmado · seguimiento CT</span>':'')+'<span class="badge">'+escape(copaStatus(id,s))+'</span>'+btn('Balón parado','rivalabpopen:'+id,'secondary small')+'</div><h3>Entrenador y ciclo</h3>'+(r.coach?'<p><b>'+escape(r.coach.name)+'</b> · '+escape(r.coach.status||'')+'</p><p>'+escape(r.coach.bio||'')+'</p>'+sourceLink(r.coach.official,'Fuente'):coach?'<p><b>'+escape(coach[0])+'</b> · <small>'+escape(coach[1])+'</small></p><p>'+escape(coach[2])+'</p>'+sourceLink(coach[3],'Fuente / convocatoria'):'<p class="note">Sin entrenador verificado.</p>')+(r.squadNote?'<p class="note">'+escape(r.squadNote)+'</p>':'')+(historic?'<p>'+btn('Informe Wyscout ante Argentina','argreport:'+historic,'secondary')+'</p>':''));
 const games=r.matches||[];if(rivalMatch>=games.length)rivalMatch=0;const m=games[rivalMatch];
 const matchPanel=m?rivalMatchPanel(r,id,m,r.federation||'Federación'):block('Partidos y posiciones promedio','<div class="rival-match-maps"><div><h3>Once inicial</h3><div class="rival-map-empty"><p class="note">Sin planilla inicial registrada.</p></div></div><div><h3>Posiciones promedio</h3><div class="rival-map-empty"><p class="note">Sin coordenadas de seguimiento registradas.</p></div></div></div>');
 return prefix+rivalLivePanel(id)+dossierCoachPanel(id)+rivalClubPanel(id,r)+rivalRosterSection(r,id,r.federation||'Federación')+matchPanel+(r.extraMatches?.length?block('Otros partidos · ciclo diferenciado',copaExtraMatches(r)):'')+rivalSamplePanel(id)+copaPassView(id,r)+rivalAnalysisSection(id)+block('Simulación y observaciones','<details class="copa-detail"><summary>Resultados del escenario simulado</summary>'+copaMatchRows([...gold,...cm])+'</details><label for="copa-note">Observaciones del cuerpo técnico</label><textarea id="copa-note" rows="4" style="width:100%">'+escape(s.notes[id]||'')+'</textarea>'+btn('Guardar observaciones','copanote:'+id,'primary'));
}
function copaRivalButton(id,s,priority=false){return '<button data-action="copadossier:'+id+'" class="copa-rival '+(id===copaOp?'active':'')+'"><b>'+copaTeam(id)+'</b><small>'+escape(priority?'Seguimiento confirmado · CT':copaStatus(id,s))+'</small></button>'}
function copaRivalsView(s){const A=copaAPI(),first=[...A.south.filter(x=>x!=='ARG'),...A.priorityRivals],others=A.candidates.filter(id=>!first.includes(id));return block('Rivales confirmados · seguimiento CT','<p class="note">Estados Unidos, Canadá y México integran el escenario de trabajo. Su plaza oficial de Concacaf se define en Copa Oro 2027.</p><div class="copa-roster">'+first.map(id=>copaRivalButton(id,s,A.priorityRivals.includes(id))).join('')+'</div><details class="copa-detail"><summary>Otros posibles rivales ('+others.length+')</summary><div class="copa-roster">'+others.map(id=>copaRivalButton(id,s)).join('')+'</div></details>')+copaDossierView(s,copaOp)}
function copaOverview(s){let A=copaAPI(),c=s.copa,g=s.gold,next=upcoming(),active=state.cycle===1&&state.fixtures.some(f=>f.copaId),legacy=state.cycle===1&&!active;let days=Math.max(0,Math.ceil((Date.parse('2028-06-09')-Date.now())/86400000));let nextAction=active&&!state.stageDone?btn('Preparar próximo partido','nav:tactics','primary'):active&&state.stageDone?btn('Continuar ciclo 2030','nextcycle','primary'):state.cycle===0?btn('Ir a la preparación 2028','copastart','primary'):'';
return '<section class="copa-hero"><div><span>ESTADOS UNIDOS · 9 JUN – 9 JUL 2028</span><h2>'+ (c?.done?escape(c.outcome):active?'Argentina en competición':days+' días para la Copa América')+'</h2><p>'+ (c?.done?'Campeón simulado: '+copaTeam(c.champion):'Objetivo principal del cuerpo técnico · 16 selecciones')+'</p></div><div class="row-actions">'+nextAction+'</div></section>'+
(legacy?'<div class="notice">Esta partida conserva el escenario anterior de Copa América. Reiniciá la simulación si querés usar el nuevo torneo sin borrar tus pizarras.</div>':'')+
block('Clasificación','<h3>CONMEBOL · 10 confirmadas</h3><div class="copa-tags">'+A.south.map(id=>id==='ARG'?'<span>'+copaTeam(id)+'</span>':btn(copaTeam(id),'copadossier:'+id,'secondary small')).join('')+'</div><h3>Rivales confirmados · seguimiento CT</h3><div class="copa-roster">'+A.priorityRivals.map(id=>copaRivalButton(id,s,true)).join('')+'</div><p class="note">Escenario de trabajo: las plazas oficiales de Concacaf todavía se resuelven en Copa Oro 2027.</p><h3>Concacaf · '+g.qualified.length+'/6 en el escenario</h3><div class="copa-tags">'+(g.qualified.length?g.qualified.map(id=>'<span>'+copaTeam(id)+'</span>').join(''):'<span class="note">Pendientes del resultado de Copa Oro 2027</span>')+'</div>'+btn('Ver Copa Oro','copatab:gold','secondary')+'<p class="note">Estados Unidos, fechas y 16 participantes confirmados; estructura de cuatro grupos, bombos, restricciones, 32 partidos y sedes son escenarios provisionales hasta el reglamento 2028.</p>'+sourceLink(A.sources.copa,'Anuncio oficial CONMEBOL/Concacaf'))+
block('Bombos y sorteo',(!g.qualified.length?'<p class="note">Primero deben resolverse los seis cupos en Copa Oro.</p>'+btn('Ir a Copa Oro','copatab:gold','secondary'):(!c?'<p class="note">Bombos por fuerza del juego, no ranking oficial. Una selección por bombo; 1–2 equipos de Concacaf por grupo.</p>'+btn('Simular sorteo','copadraw','primary'): '<div class="copa-grid">'+c.pots.map((p,i)=>'<div class="copa-group"><h3>Bombo '+(i+1)+'</h3>'+p.map(id=>'<p>'+copaTeam(id)+'</p>').join('')+'</div>').join('')+'</div><p class="note">Sorteo '+escape(c.drawType)+' · escenario de referencia.</p>'+(!active&&!c.matches.some(m=>m.ga!==null)?'<div class="row-actions">'+btn('Repetir sorteo','copadraw')+btn('Cargar grupos manualmente','copamanual')+'</div>':''))))+
block('Grupos y posiciones',c?'<div class="copa-grid">'+c.groups.map((ids,i)=>copaStandings(ids,A.copaTable(c,i),'Grupo '+String.fromCharCode(65+i),2)).join('')+'</div>':'<p class="note">Pendiente del sorteo.</p>')+
block('Cuadro de eliminación directa',c?'<div class="copa-bracket">'+['Q','S','T','F'].map(p=>'<section><h3>'+A.labels[p]+'</h3>'+(c.matches.some(m=>m.phase===p)?copaMatchRows(c.matches.filter(m=>m.phase===p),true):'<p class="note">'+({Q:'A1–B2 · C1–D2 · B1–A2 · D1–C2',S:'Ganadores C1/C2 · C3/C4',T:'Perdedores de semifinales',F:'Ganadores de semifinales'})[p]+'</p>')+'</section>').join('')+'</div>':'<p class="note">Cuartos, semifinales, tercer puesto y final se determinan con los resultados. Argentina disputará de 3 a 6 partidos.</p>')+
(active&&!state.stageDone&&next?block('Próximo partido', '<h3>'+copaTeam(next.op)+'</h3><p>'+copaDate(next.date)+' · '+escape(next.venue)+'</p><div class="row-actions">'+btn('Plan de partido','nav:tactics','primary')+btn('Informe del rival','copadossier:'+next.op)+'</div>'):'')}
function copaView(){let s=copaState();return top('Copa América 2028','Oficina técnica · competición central del ciclo 2030',btn('Volver','nav:'+copaOrigin))+'<div class="copa-tabs">'+[['overview','Competición'],['gold','Copa Oro 2027'],['calendar','Calendario y sedes'],['rivals','Rivales']].map(([k,v])=>btn(v,'copatab:'+k,copaTab===k?'primary':'secondary')).join('')+'</div><div class="copa-content">'+(copaTab==='gold'?copaGoldView(s):copaTab==='calendar'?copaCalendarView(s):copaTab==='rivals'?copaRivalsView(s):copaOverview(s))+'</div>'}
function copaBegin(){if(state.cycle!==0||state.match)return;let s=copaState();copaAPI().goldTo(s,'2027-07-11');if(!s.copa&&!copaAPI().draw(s))return notify('No se pudo generar el sorteo.');if(!state.stageDone)stageEnd('Agenda 2027 · avance de escenario');copaTab='overview';nextCycle()}
function copaActions(a,b){const s=copaState(),A=copaAPI();if(a==='copaplayer'){copaPlayerView(b);return}if(a==='copaplan'){let f=A.argentinaFixtures(s).find(f=>f.slot===b);if(f){planSlot=f.slot;put('argentina2030-plan-slot',planSlot);go('tactics')}return}if(a==='copatrain'){let f=A.argentinaFixtures(s).find(f=>f.slot===b);if(f){let u=drillState();u.fixture=drillFixtureId(f);u.day=-3;u.active='';save();go('training')}return}if(a==='copaopen'){copaOrigin=b==='competition'?'competition':'rival';copaTab='overview';go('copa');return}
 if(a==='copatab'){copaTab=b;render();return}
 if(a==='copadossier'){if(copaOp!==b||page!=='copa'){rivalMatch=0;passProfile=0;rivalClubExpanded=false}copaOp=b;copaTab='rivals';if(page!=='copa')go('copa');else render();document.querySelector('#copa-dossier-start')?.scrollIntoView({block:'start'});return}
 if(a==='copagold')A.advanceGold(s);
 if(a==='copagoldall')A.goldTo(s,'2027-07-11');
 if(a==='copadraw'){if(state.cycle!==0||!A.draw(s))return notify('El sorteo está bloqueado o aún faltan clasificados.');copaTab='overview'}
 if(a==='copastart'){if(state.match)return notify('Terminá el partido en curso.');return modal('Preparación de la Copa América 2028','<p>Se avanzará el calendario a 2028, se simulará la Copa Oro pendiente y se realizará el sorteo si todavía no existe. Los partidos de 2027 que no jugaste quedarán sin disputar; se guardará tu trabajo.</p><div class="row-actions">'+btn('Cancelar','close')+btn('Avanzar a 2028','copastartconfirm','primary')+'</div>',true)}
 if(a==='copastartconfirm'){closeModal();copaBegin();return}
 if(a==='copamanual'){if(state.cycle!==0||!s.copa)return;return modal('Cargar grupos del escenario','<p>Cuatro líneas, cuatro códigos por línea. Deben ser los 16 participantes del escenario, sin repetidos, con 1–2 equipos Concacaf por grupo.</p><textarea id="copa-custom" rows="5" style="width:100%">'+s.copa.groups.map(g=>g.join(' ')).join('\n')+'</textarea>'+btn('Guardar grupos','copamanualsave','primary'),true)}
 if(a==='copamanualsave'){let g=$('#copa-custom')?.value.trim().toUpperCase().split(/\n+/).map(l=>l.trim().split(/[\s,]+/));if(state.cycle!==0||!A.draw(s,g))return notify('Grupos inválidos o simulación iniciada.');closeModal()}
 if(a==='copaolympic')s.olympic=($('#copa-olympic')?.value||'').slice(0,3000);
 if(a==='copanote')s.notes[b]=($('#copa-note')?.value||'').slice(0,6000);
 save();render();
}

function competitionView(){if(state.cycle===0)return agendaView();if(state.cycle===1&&state.fixtures.some(f=>f.copaId))return copaView();let s=currentStage(),t=tableData(),cat=t.find(r=>r.id===teamCode);return top('Competició','Escenario simulado futuro · no es un fixture oficial',state.stageDone?btn(state.done?'Trajectòria':'Següent cicle',state.done?'nav:history':'nextcycle','primary'):'')+'<div class="competition-tabs">'+stages.map((x,i)=>'<div class="cycle-chip '+(i===state.cycle?'current':'')+'"><strong>'+x.name+'</strong><small>'+x.year+' · '+(i<state.cycle?'Completada':i===state.cycle?'En curs':'Pendent')+'</small></div>').join('')+'</div><div class="layout"><div class="stack">'+block('Classificació del grup',tableHTML(true),'<span class="badge">'+cat.pts+' punts</span>')+block('Calendari i resultats',fixturesHTML(true))+'</div><div class="stack">'+block('Format de competició','<p class="note">'+s.rounds+' jornades de fase de grups. Els dos primers avancen a la fase d’eliminació. Les rondes són una simplificació del format real.</p><div class="mini-row" style="margin-top:14px"><b>Ronda actual</b><span class="badge yellow">'+escape(upcoming()?.label||state.stageResult)+'</span></div>')+(state.stageDone?nextCard():block('Proper partit','<div class="fixture"><div class="date">'+upcoming().day+'<br>'+upcoming().month+'</div><div class="flag">'+teams[upcoming().op].flag+'</div><div><b>'+teams[upcoming().op].name+'</b><small>'+upcoming().label+'</small></div></div>'+btn('Preparar partit','nav:tactics','primary block')))+'</div></div>'}
const scaloniSource='https://www.afa.com.ar/a/posts/el-detalle-de-los-97-partidos-de-lionel-scaloni-al-mando-de-la-seleccion-argentina';
const historyDetailsCache=new Map();
function fullHistoryRows(){const base=reality.scaloniHistory||[],extra=nationalMinuteMatches().filter(m=>!base.some(x=>m.mid&&m.mid===x.mid||m.date===x.date&&norm(m.op)===norm(x.op))),rows=[...base.map(x=>{const m=nationalMinuteMatches().find(m=>m.mid&&x.mid&&m.mid===x.mid||m.date===x.date&&norm(m.op)===norm(x.op));return m?{...x,date:m.date,afa:m.official||x.afa,url:x.url||m.source}:x}),...extra.map((m,i)=>({...m,n:base.length+i+1,url:m.source,afa:m.official}))];return rows.sort((a,b)=>a.date.localeCompare(b.date))}

function argentinaReports(){return positionData.argentinaReports||[]}
function argentinaReport(date){return argentinaReports().find(m=>m.date===date)}
function reportConnections(m){
 return m.matrix.flatMap((row,i)=>row?row.map((n,j)=>({from:m.columns[i],to:m.columns[j],n})).filter(e=>e.n>0):[]).sort((a,b)=>b.n-a.n);
}
function reportPair(m,a,b){
 const i=m.columns.findIndex(p=>p.number===a),j=m.columns.findIndex(p=>p.number===b);
 return [m.matrix[i]?.[j]??null,m.matrix[j]?.[i]??null];
}
function argentinaOverview(){
 const reports=argentinaReports().slice().sort((a,b)=>a.date.localeCompare(b.date));if(!reports.length)return '';
 return block('Argentina · análisis post Mundial','<p class="note">Tres informes Wyscout · nueva etapa sin Messi ni Otamendi.</p><div class="arg-report-list">'+reports.map(m=>'<button class="arg-report-card" data-action="argreport:'+m.date+'"><small>'+escape(m.date.split('-').reverse().join('/'))+'</small><b>'+escape(m.op)+' · '+m.gf+'–'+m.ga+'</b><span>'+m.pos+'% posesión · '+m.xg.toFixed(2)+' xG · '+m.shots+' tiros</span><strong>Ver mapa, pases y datos ↗</strong></button>').join('')+'</div><h3>Relación Enzo – Alexis</h3><div class="report-pair-grid">'+reports.map(m=>{const [a,b]=reportPair(m,8,20);return '<div><b>'+escape(m.op)+'</b><span>Enzo → Alexis <strong>'+a+'</strong></span><span>Alexis → Enzo <strong>'+b+'</strong></span><small>'+((a??0)+(b??0))+' pases entre ambos</small></div>'}).join('')+'</div>')+(window.ARG_NETWORK_ANALYSIS?.panel(reports)||'');
}
function argentinaNetwork(m,selection='all'){
 const points=m.points.filter(p=>selection==='all'?p.starter:true),byNum=new Map(points.map(p=>[p.number,p])),edges=reportConnections(m).filter(e=>byNum.has(e.from.number)&&byNum.has(e.to.number)&&e.n>=4&&(selection==='all'||String(e.from.number)===selection||String(e.to.number)===selection)),top=selection==='all'?edges.slice(0,22):edges;
 const lines=top.map(e=>{const a=byNum.get(e.from.number),b=byNum.get(e.to.number);let dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy)||1;const off=1.4,ax=a.x-dy/l*off+dx/l*2,ay=a.y+dx/l*off+dy/l*2,bx=b.x-dy/l*off-dx/l*3,by=b.y+dx/l*off-dy/l*3;return '<line x1="'+ax+'" y1="'+ay+'" x2="'+bx+'" y2="'+by+'" stroke="'+(selection==='all'?'#d4eafe':'#ffdd6a')+'" stroke-width="'+Math.min(1.8,.24+e.n/19)+'" opacity=".82" marker-end="url(#arg-pass-arrow)"><title>'+escape(e.from.name+' → '+e.to.name+': '+e.n)+'</title></line>'}).join('');
 return '<div class="pitch rival-pitch rival-study-pitch average-pitch arg-network">'+fieldLines()+'<svg class="arg-network-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="arg-pass-arrow" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M0 0 L4 2 L0 4" fill="#fff"/></marker></defs>'+lines+'</svg>'+points.map(p=>'<button type="button" data-action="argpass:'+m.date+':'+p.number+'" class="rival-match-token arg-network-node '+(p.starter?'':'substitute')+(String(p.number)===selection?' selected':'')+'" style="left:'+p.x+'%;top:'+p.y+'%" title="'+escape(p.name)+'"><i>'+p.number+'</i></button>').join('')+'</div><p class="note">Posiciones promedio del informe · '+(selection==='all'?'titulares y 22 conexiones más frecuentes entre ellos':'conexiones registradas del jugador; se incluyen suplentes')+' · flechas desde 4 pases.</p><div class="rival-number-legend">'+points.map(p=>'<span><b>'+p.number+'</b>'+escape(p.name)+'</span>').join('')+'</div>';
}
function argentinaReportPositionMap(m){
 const occupied=[],placed=m.points.map(p=>{let x=p.x,y=p.y,n=0;while(occupied.some(q=>Math.hypot((q.x-x)*.78,q.y-y)<6)&&n<50){n++;const a=n*2.39996,r=2.5*Math.sqrt(n);x=Math.max(4,Math.min(96,p.x+Math.cos(a)*r));y=Math.max(4,Math.min(96,p.y+Math.sin(a)*r));}occupied.push({x,y});return {...p,px:x,py:y}});
 return '<div class="pitch rival-pitch rival-study-pitch average-pitch arg-network">'+fieldLines()+placed.map(p=>(p.px!==p.x||p.py!==p.y?'<svg class="rival-position-leader" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="'+p.x+'" y1="'+p.y+'" x2="'+p.px+'" y2="'+p.py+'" stroke="white" stroke-width=".4"/><circle cx="'+p.x+'" cy="'+p.y+'" r=".65" fill="white"/></svg>':'')+'<div class="rival-match-token arg-network-node '+(p.starter?'':'substitute')+'" style="left:'+p.px+'%;top:'+p.py+'%" title="'+escape(p.name)+'"><i>'+p.number+'</i></div>').join('')+'</div><p class="note">Celeste: marcador inicial / gris: suplente. Líneas blancas señalan posiciones con etiquetas separadas para evitar solapamientos. Ubicaciones aproximadas de la pág. '+m.positionPage+'.</p><div class="rival-number-legend">'+m.points.map(p=>'<span><b>'+p.number+'</b>'+escape(p.name)+'</span>').join('')+'</div>';
}
function argentinaPassTable(m){
 return '<div class="table-wrap report-matrix"><table><thead><tr><th>Desde ↓ / hacia →</th>'+m.columns.map(p=>'<th title="'+escape(p.name)+'">'+p.number+'</th>').join('')+'</tr></thead><tbody>'+m.columns.map((p,i)=>'<tr><th>'+p.number+' · '+escape(p.name)+'</th>'+m.columns.map((q,j)=>{const n=m.matrix[i]?.[j];return '<td class="'+(n>=10?'strong-pass':n>=4?'medium-pass':'')+'">'+(n==null?'—':i===j?'·':n)+'</td>'}).join('')+'</tr>').join('')+'</tbody></table></div>';
}
function argentinaReportBody(m,selection='all'){
 const selected=m.columns.find(p=>String(p.number)===String(selection)),all=reportConnections(m),edges=selected?all.filter(e=>e.from.number===selected.number||e.to.number===selected.number):all.slice(0,15);
 const complete=m.matrix.every(Array.isArray),counts=m.columns.map(p=>({p,n:all.filter(e=>e.from.number===p.number||e.to.number===p.number).reduce((a,e)=>a+e.n,0)})).sort((a,b)=>b.n-a.n),pair=reportPair(m,8,20),pages=positionData.argentinaReportPages?.[m.date]||[];
 return '<div class="arg-report-modal"><div class="report-kpis">'+[['Resultado',m.gf+'–'+m.ga],['Posesión',m.pos+'%'],['xG a favor / contra',m.xg.toFixed(2)+' / '+m.xga.toFixed(2)],['Tiros / al arco',m.shots+' / '+m.on],['Pases / precisos',m.passes+' / '+m.accurate]].map(([l,v])=>'<div><small>'+l+'</small><b>'+v+'</b></div>').join('')+'</div><h3>Posiciones y mapa de pases</h3><div class="report-two-col report-pitches"><div><h4>Posiciones promedio</h4>'+argentinaReportPositionMap(m)+'</div><div><h4>Relaciones de pase</h4><select id="arg-pass-selector" data-date="'+m.date+'"><option value="all">Titulares · principales conexiones</option>'+m.columns.map(p=>'<option value="'+p.number+'" '+(String(p.number)===String(selection)?'selected':'')+'>'+escape(p.name)+'</option>').join('')+'</select>'+argentinaNetwork(m,String(selection))+'</div></div><div class="report-pair-highlight"><h3>Enzo ↔ Alexis</h3><b>'+pair[0]+' Enzo → Alexis · '+pair[1]+' Alexis → Enzo</b><p>Mayor interacción registrada: '+escape(counts[0].p.name)+' · '+counts[0].n+' pases enviados y recibidos en las celdas visibles.</p></div><h3>'+escape(selected?'Conexiones de '+selected.name:'Conexiones principales')+'</h3><div class="report-edge-list">'+edges.slice(0,30).map(e=>'<div><span>'+escape(e.from.name)+' → '+escape(e.to.name)+'</span><b>'+e.n+'</b></div>').join('')+'</div><details class="club-position-detail"><summary>Matriz de pases · p. '+m.passPage+'</summary><p class="note">'+(complete?'Matriz de pases entre jugadores del informe.':'PDF recortado: las filas inferiores no están disponibles; — significa dato faltante, no cero.')+'</p>'+argentinaPassTable(m)+'</details><details class="club-position-detail"><summary>Todos los datos de las páginas del informe (texto extraído)</summary><p class="note">Incluye estadísticas de ambos equipos, jugadores, arqueros, remates, duelos, dinámica, recuperaciones, pérdidas, regates, centros y ABP. Los gráficos no tabulados pueden consultarse en el PDF original.</p>'+pages.map(p=>'<details class="report-page"><summary>Pág. '+p.page+' · '+escape(p.title)+'</summary><pre>'+escape(p.text)+'</pre></details>').join('')+'</details></div>';
}
function openArgentinaReport(date,selection='all'){
 const m=argentinaReport(date);if(!m)return;modal('Argentina '+m.gf+'–'+m.ga+' '+m.op+' · '+m.date,'<div id="arg-report-body">'+argentinaReportBody(m,selection)+'</div>',true);
}
function changeArgentinaPass(date,selection){
 const m=argentinaReport(date),node=$('#arg-report-body');if(node&&m){node.innerHTML=argentinaReportBody(m,selection);}
}
if(typeof document!=='undefined')document.addEventListener('change',e=>{if(e.target.id==='arg-pass-selector')changeArgentinaPass(e.target.dataset.date,e.target.value)});
function historyView(){
 const rows=fullHistoryRows(),simulated=allRecords(),years=[...new Set(rows.map(x=>x.date.slice(0,4)))].reverse();
 const w=rows.filter(x=>x.gf>x.ga).length,d=rows.filter(x=>x.gf===x.ga).length,l=rows.filter(x=>x.gf<x.ga).length;
 const gf=rows.reduce((a,x)=>a+x.gf,0),ga=rows.reduce((a,x)=>a+x.ga,0);
 const row=x=>'<article class="history-row"><div class="history-date"><b>'+escape(x.date.slice(8,10)+'/'+x.date.slice(5,7))+'</b><small>#'+x.n+'</small></div><div class="history-op"><b>'+escape(x.op)+'</b><small>'+escape(x.competition)+(x.pens?' · Penales '+escape(x.pens):'')+'</small></div><span class="score-pill '+(x.gf>x.ga?'win':x.gf<x.ga?'loss':'')+'">'+x.gf+' – '+x.ga+'</span><div class="history-actions">'+(argentinaReport(x.date)?btn('Informe Wyscout','argreport:'+x.date,'primary small'):x.mid?btn('Ficha','historymatch:'+x.n,'secondary small'):'')+(x.afa?sourceLink(x.afa,'Ficha AFA'):x.url?sourceLink(x.url,'Fuente'):'')+'</div></article>';
 return top('Partidos anteriores','')+'<div class="card pad history-hero"><div class="career-hero"><div class="avatar">LS</div><div><h2>Lionel Scaloni</h2><p>Selección Argentina · Septiembre 2018 – actualidad</p></div></div><div class="history-titles"><span>Copa América 2021</span><span>Finalissima 2022</span><span>Mundial 2022</span><span>Copa América 2024</span></div></div><div class="stat-grid history-stats"><div class="stat"><div class="label">Partidos</div><div class="value">'+rows.length+'</div></div><div class="stat"><div class="label">Victorias</div><div class="value">'+w+'</div><small>'+d+' empates · '+l+' derrotas</small></div><div class="stat"><div class="label">Goles</div><div class="value">'+gf+' : '+ga+'</div></div></div><section class="card pad history-archive"><div class="section-header"><h2>Partidos del ciclo</h2>'+sourceLink(scaloniSource,'Archivo oficial AFA')+'</div><p class="note">Resultados reales. Definiciones por penales registradas aparte. Hasta '+escape(rows.at(-1)?.date?.split('-').reverse().join('/')||'—')+'.</p><div class="history-years">'+years.map((y,i)=>{const list=rows.filter(x=>x.date.startsWith(y));return '<details class="history-year" '+(i===0?'open':'')+'><summary><span>'+y+'</span><small>'+list.length+' partidos</small></summary>'+list.slice().reverse().map(row).join('')+'</details>'}).join('')+'</div></section>'+argentinaOverview()+
 '<details class="card pad history-year history-sim"><summary><span>Mis partidos simulados</span><small>'+simulated.length+'</small></summary>'+(simulated.length?simulated.slice().reverse().map(x=>'<article class="history-row"><span>'+escape(String(x.year))+'</span><div><b>'+escape(teams[x.op]?.name||x.op)+'</b><small>'+escape(x.label)+'</small></div><b>'+x.gf+' – '+x.ga+'</b><small>Simulación</small></article>').join(''):'<p class="note">Todavía no disputaste partidos simulados.</p>')+'</details>';
}
function historyEvent(e){
 const type=String(e.type||'').toLowerCase(),isSub=type.startsWith('subst'),isGoal=type==='goal',isCard=type==='card',isVar=type==='var';
 const details={'Normal Goal':'Gol','Penalty':'Penal','Own Goal':'Gol en contra','Missed Penalty':'Penal fallado','Yellow Card':'Amarilla','Red Card':'Roja','Second Yellow card':'Segunda amarilla'};
 const desc=isSub?'Sale '+(e.player||'—')+' · Entra '+(e.assist||'—'):isGoal?(details[e.detail]||'Gol')+' · '+(e.player||'')+(e.assist?' · Asistencia: '+e.assist:''):isCard?(details[e.detail]||e.detail||'Tarjeta')+' · '+(e.player||''):isVar?'VAR · '+(e.detail||'')+' · '+(e.player||''):(e.detail||e.type||'')+' · '+(e.player||'');
 return '<div class="history-event"><b>'+escape(String(e.minute??'—'))+'′</b><small>'+escape(e.side==='home'?'Local':'Visitante')+'</small><span>'+escape(desc)+'</span></div>';
}
function historyMatchContent(x,d){
 const line=side=>{const l=d.lineups?.[side],tm=d[side];return '<section class="history-lineup"><h3>'+escape(tm?.name||'Equipo')+'</h3>'+(l?.formation?'<p class="note">'+escape(l.formation)+(l.coach?' · '+escape(l.coach):'')+'</p>':'')+(l?.start?.length?'<ol>'+l.start.map(p=>'<li><span>'+escape(String(p.number??'—'))+'</span>'+escape(p.name||'')+'</li>').join('')+'</ol>':'<p class="note">Once no disponible en la fuente.</p>')+(l?.subs?.length?'<details><summary>Suplentes</summary><ol>'+l.subs.map(p=>'<li><span>'+escape(String(p.number??'—'))+'</span>'+escape(p.name||'')+'</li>').join('')+'</ol></details>':'')+'</section>'};
 return '<div class="history-match-score"><span>'+escape(d.home?.name||'')+'</span><strong>'+escape(String(d.home?.score??'—'))+' – '+escape(String(d.away?.score??'—'))+'</strong><span>'+escape(d.away?.name||'')+'</span></div><div class="history-source-links">'+(x.afa?sourceLink(x.afa,'Ficha oficial AFA'):'')+' '+sourceLink(x.url,'Ficha completa · AlmanacStats')+'</div><div class="history-lineups">'+line('home')+line('away')+'</div><h3 class="history-event-heading">Goles, cambios y otros eventos</h3>'+(d.events?.length?d.events.map(historyEvent).join(''):'<p class="note">No hay eventos publicados en esta fuente. Consultá la ficha completa.</p>');
}
async function openHistoryMatch(n){
 const x=fullHistoryRows().find(m=>m.n===Number(n));if(!x?.mid)return;
 const heading='Argentina vs. '+x.op+' · '+x.date.split('-').reverse().join('/');
 const links=(x.afa?sourceLink(x.afa,'Ficha oficial AFA')+' · ':'')+sourceLink(x.url,'Ficha completa · AlmanacStats');
 modal(heading,'<div id="history-match-data"><p class="note">Consultando ficha del partido…</p>'+links+'</div>',true);
 try{let d=historyDetailsCache.get(x.mid);if(!d){const r=await fetch('https://api.almanacstats.com/v1/match/'+x.mid,{signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();d=(await r.json()).data;if(d?.mid!==x.mid)throw Error();historyDetailsCache.set(x.mid,d)}
  if($('#history-match-data'))$('#history-match-data').innerHTML=historyMatchContent(x,d);
 }catch{if($('#history-match-data'))$('#history-match-data').innerHTML='<p class="note">No se pudo cargar el detalle en este momento. Podés abrir la ficha de origen.</p>'+links}
}

// Entrenamiento: los ejercicios son independientes del once y de la convocatoria.
const drillTypes={
 rondo:{label:'Rondo',description:'Posesión, apoyos y presión',length:18,width:18,shape:'rect'},
 situacion:{label:'Juego de situación',description:'Relacionar una tarea con el plan de partido',length:48,width:36,shape:'half'},
 minipartido:{label:'Minipartido',description:'Equipos y reglas de juego',length:40,width:28,shape:'full'},
 libre:{label:'Diseñar entrenamiento',description:'Diseño desde cero',length:105,width:68,shape:'full'},
 eightplus3:{label:'8v8+3',length:105,width:68,shape:'full'},
 nineplus4:{label:'9v9+4',length:105,width:68,shape:'full'},
 tenplus3:{label:'10v10+3',length:105,width:68,shape:'full'},
 presion:{label:'Presión vs Salida',length:105,width:68,shape:'full'},
 doble:{label:'11v0 (doble posición)',length:105,width:68,shape:'full'}
};
const drillShapes={rect:'Rectángulo sin líneas',full:'Cancha completa',half:'Media cancha',zones:'Tres sectores',grid:'Cuadrícula'};
const drillColors={celeste:{label:'Celeste',hex:'#08afe6'},rosa:{label:'Rosa',hex:'#ed4c8c'},rojo:{label:'Rojo',hex:'#e6403b'},amarillo:{label:'Amarillo',hex:'#f7d44b'},azul:{label:'Azul',hex:'#375bca'},blanco:{label:'Blanco',hex:'#f6f7f7'},verde:{label:'Verde',hex:'#53d799'},negro:{label:'Negro',hex:'#182a37'}};
const drillKinds=['player','rival','neutral','ball','cone','pica','vacant','goal','miniGoal'];
const drillEquipmentColors={cone:'amarillo',pica:'rojo'};
const drillIsGoal=kind=>kind==='goal'||kind==='miniGoal';
const drillGoalAngle=value=>Number.isFinite(value)?((Math.round(value)%360)+360)%360:0;
const drillGoalLabel=kind=>kind==='goal'?'Arco':'Mini-arco';
const drillDays=Array.from({length:17},(_,i)=>i-8);
let drillSanitizedState=null,drillSelection='',drillDrag=null,drillSkipClick=null,drillSearch='',drillColor='celeste',receivedDrill=null;
const drillId=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'d-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
const drillDayText=n=>n<0?'MD−'+Math.abs(n):n>0?'MD+'+n:'MD';
const drillFixtureId=f=>String(f?.slot||'cycle-'+currentStage().year+'-'+(f?.op||'TBD'))+'-'+(f?.op||'TBD');
// Original vector drawing layer for training. All coordinates are relative to the field.
const drillMarkKinds={line:'Línea',arrow:'Flecha',rect:'Rectángulo',square:'Cuadrado',ellipse:'Elipse',circle:'Círculo',triangle:'Triángulo',pen:'Lápiz',text:'Texto'};
let drillMoreTools=false;
const drillMarkTools=[['select','↖','Seleccionar'],['line','╱','Línea'],['arrow','↗','Flecha'],['rect','▭','Rectángulo'],['square','□','Cuadrado'],['circle','○','Círculo'],['ellipse','⬭','Elipse'],['triangle','△','Triángulo'],['pen','✎','Lápiz'],['text','T','Texto']];
const drillMarkBase={stroke:'#ffffff',fill:'#08afe6',filled:false,alpha:24,weight:.6,dashed:false,rotate:0,font:3.5,text:'Texto'};
const drawCopy=x=>JSON.parse(JSON.stringify(x));
const drawRatio=d=>clamp(d.length/d.width,.65,2.8);
// Orientation is a local display preference, not an edit to the exercise.
let drillPitchVertical=storage('argentina2030-training-pitch-view-v1','horizontal')==='vertical';
let drillExpanded=false,drillRosterOpen=false,drillNativeFullscreen=false;
function drillViewPoint(p,vertical=false){return vertical?{...p,x:p.y,y:100-p.x}:p}
function drillCanonicalPoint(p,vertical=false){return vertical?{...p,x:100-p.y,y:p.x}:p}
function drillViewDelta(dx,dy,vertical=false){return vertical?{x:-dy,y:dx}:{x:dx,y:dy}}
function drillViewRatio(d,vertical=false){const r=drawRatio(d);return vertical?1/r:r}
function drillViewAngle(angle,vertical=false){return angle-(vertical?90:0)}
function drillBoardVertical(board){return board?.dataset?.orientation==='vertical'}
function drillViewControls(hasRoster=false){return '<div class="pitch-view-toolbar drill-view-toolbar"><div class="pitch-view-switch" role="group" aria-label="Vista de cancha">'+btn('Cancha horizontal','trainview:horizontal','secondary small '+(!drillPitchVertical?'pitch-view-selected':''),'aria-pressed="'+!drillPitchVertical+'"')+btn('Cancha vertical','trainview:vertical','secondary small '+(drillPitchVertical?'pitch-view-selected':''),'aria-pressed="'+drillPitchVertical+'"')+'</div>'+(hasRoster?btn(drillRosterOpen?'Ocultar convocados':'Convocados','trainfullscreenroster','secondary small training-roster-toggle','id="train-fullscreen-roster" aria-expanded="'+drillRosterOpen+'" '+(drillExpanded?'':'hidden')):'')+btn(drillExpanded?'Salir de pantalla completa':'Pantalla completa','trainfullscreen','secondary small training-fullscreen-toggle','id="train-fullscreen-toggle" aria-pressed="'+drillExpanded+'" title="'+(drillExpanded?'Volver a la vista normal (Esc)':'Ampliar la pizarra a toda la pantalla')+'"')+'</div>'}
function setDrillExpanded(expanded){
 drillExpanded=!!expanded;if(!drillExpanded)drillRosterOpen=false;
 document.body.classList.toggle('training-focus-active',drillExpanded);
 const region=$('#training-focus');region?.classList.toggle('expanded',drillExpanded);region?.classList.toggle('roster-open',drillRosterOpen);
 const button=$('#train-fullscreen-toggle');if(button){button.textContent=drillExpanded?'Salir de pantalla completa':'Pantalla completa';button.setAttribute('aria-pressed',String(drillExpanded));button.title=drillExpanded?'Volver a la vista normal (Esc)':'Ampliar la pizarra a toda la pantalla'}
 const roster=$('#train-fullscreen-roster');if(roster){roster.hidden=!drillExpanded;roster.textContent=drillRosterOpen?'Ocultar convocados':'Convocados';roster.setAttribute('aria-expanded',String(drillRosterOpen))}
}
function closeDrillFullscreen(){
 const owned=drillNativeFullscreen;drillNativeFullscreen=false;setDrillExpanded(false);
 if(owned&&document.fullscreenElement){try{Promise.resolve(document.exitFullscreen?.()).catch(()=>{})}catch{}}
}
function toggleDrillFullscreen(){
 if(drillExpanded){closeDrillFullscreen();return}
 if(!$('#training-focus'))return;
 drillRosterOpen=false;setDrillExpanded(true);
 // The document root survives re-rendering and keeps modals and all edit tools accessible.
 // Where the native API is not available or allowed, the viewport-sized editor still works.
 if(!document.fullscreenElement&&document.documentElement.requestFullscreen){
  try{drillNativeFullscreen=true;Promise.resolve(document.documentElement.requestFullscreen()).then(()=>{if(!drillExpanded&&document.fullscreenElement===document.documentElement)document.exitFullscreen?.()}).catch(()=>{drillNativeFullscreen=false})}catch{drillNativeFullscreen=false}
 }
}
function toggleDrillFullscreenRoster(){if(!drillExpanded)return;drillRosterOpen=!drillRosterOpen;setDrillExpanded(true)}
function drillFullscreenChanged(){if(drillNativeFullscreen&&!document.fullscreenElement){drillNativeFullscreen=false;setDrillExpanded(false)}}
const drawPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=100&&p.y>=0&&p.y<=100;
const roundDraw=p=>({x:Math.round(clamp(p.x,0,100)*10)/10,y:Math.round(clamp(p.y,0,100)*10)/10});
const drawHex=(v,d)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():d;
const drawNum=(v,lo,hi,def)=>typeof v==='number'&&Number.isFinite(v)?clamp(v,lo,hi):def;
const drawLineKind=k=>k==='line'||k==='arrow';
const drawAreaKind=k=>['rect','square','circle','ellipse','triangle'].includes(k);
const drawEqualKind=k=>k==='square'||k==='circle';
const DRAW_LIMIT=80,DRAW_POINT_LIMIT=1200,DRAW_STROKE_LIMIT=72;
let drillDrawTool='select',drillMarkSelection='',drillDrawContext='',drillDrawGesture=null,drillDrawPending=null,skipDrawClick=false;
let drillDrawStyle={...drillMarkBase};
const drillDrawHistories=new Map();
function cleanDrillMarks(raw){
 const ids=new Set(),out=[];let pointsLeft=DRAW_POINT_LIMIT;
 for(const q of Array.isArray(raw)?raw.slice(0,DRAW_LIMIT):[]){
  if(!q||typeof q.id!=='string'||!/^[-\w]{1,120}$/.test(q.id)||ids.has(q.id)||!Object.hasOwn(drillMarkKinds,q.kind)||!drawPoint(q.a)||!drawPoint(q.b))continue;
  const points=q.kind==='pen'&&Array.isArray(q.points)?q.points.filter(drawPoint).slice(0,Math.min(DRAW_STROKE_LIMIT,pointsLeft)).map(roundDraw):[];
  if(q.kind==='pen'&&points.length<2)continue;
  if((drawAreaKind(q.kind)||q.kind==='text')&&(Math.abs(q.a.x-q.b.x)<.5||Math.abs(q.a.y-q.b.y)<.5))continue;
  if(drawLineKind(q.kind)&&Math.hypot(q.a.x-q.b.x,q.a.y-q.b.y)<.5)continue;
  const m={id:q.id,kind:q.kind,a:roundDraw(q.a),b:roundDraw(q.b),stroke:drawHex(q.stroke,drillMarkBase.stroke),fill:drawHex(q.fill,drillMarkBase.fill),filled:q.filled===true,alpha:drawNum(q.alpha,0,100,24),weight:drawNum(q.weight,.25,2,.6),dashed:q.dashed===true,rotate:drawNum(q.rotate,-180,180,0),font:drawNum(q.font,2,10,3.5),text:typeof q.text==='string'?q.text.slice(0,240):'Texto'};
  if(points.length){m.points=points;pointsLeft-=points.length}
  ids.add(q.id);out.push(m);
 }
 return out;
}
function drillMarks(d){if(!Array.isArray(d.marks))d.marks=[];return d.marks}
function markContext(d){if(!d||d.id!==drillDrawContext){drillDrawContext=d?.id||'';drillDrawTool='select';drillMarkSelection='';drillDrawPending=null;drillDrawGesture=null}}
function markHistory(d){let h=drillDrawHistories.get(d.id);if(!h){h={undo:[],redo:[]};drillDrawHistories.set(d.id,h);if(drillDrawHistories.size>18)drillDrawHistories.delete(drillDrawHistories.keys().next().value)}return h}
function rememberMarks(d){const h=markHistory(d);h.undo.push(drawCopy(drillMarks(d)));if(h.undo.length>30)h.undo.shift();h.redo=[]}
function drillUndoMarks(redo=false){const d=activeDrill();if(!d)return false;const h=markHistory(d),from=redo?h.redo:h.undo,to=redo?h.undo:h.redo;if(!from.length)return false;to.push(drawCopy(drillMarks(d)));d.marks=from.pop();drillMarkSelection='';drillDrawPending=null;save();drillRefresh();return true}
function activeMark(d=activeDrill()){return d?.marks?.find(m=>m.id===drillMarkSelection)||null}
function markBounds(m){const ps=m.kind==='pen'&&m.points?.length?m.points:[m.a,m.b];return {x:Math.min(...ps.map(p=>p.x)),y:Math.min(...ps.map(p=>p.y)),r:Math.max(...ps.map(p=>p.x)),b:Math.max(...ps.map(p=>p.y))}}
function markCenter(m){const b=markBounds(m);return {x:(b.x+b.r)/2,y:(b.y+b.b)/2}}
function markPoints(m,fn){return {...m,a:roundDraw(fn(m.a)),b:roundDraw(fn(m.b)),...(m.points?{points:m.points.map(p=>roundDraw(fn(p)))}:{})}}
function moveMarkValue(m,dx,dy){const b=markBounds(m);dx=clamp(dx,-b.x,100-b.r);dy=clamp(dy,-b.y,100-b.b);return markPoints(m,p=>({x:p.x+dx,y:p.y+dy}))}
function rotateMarkPoint(p,c,deg,ratio){const a=deg*Math.PI/180,x=(p.x-c.x)*ratio,y=p.y-c.y;return {x:c.x+(x*Math.cos(a)-y*Math.sin(a))/ratio,y:c.y+x*Math.sin(a)+y*Math.cos(a)}}
function constrainDraw(a,b,kind,ratio,shift=false){
 b=roundDraw(b);let dx=b.x-a.x,dy=b.y-a.y;
 if(drawEqualKind(kind)||shift&&drawAreaKind(kind)){
  const size=Math.min(Math.max(Math.abs(dx)*ratio,Math.abs(dy)),Math.max(0,dx<0?a.x*ratio:(100-a.x)*ratio),Math.max(0,dy<0?a.y:100-a.y));
  b={x:a.x+(dx<0?-1:1)*size/ratio,y:a.y+(dy<0?-1:1)*size};
 }else if(shift&&drawLineKind(kind)){
  const length=Math.hypot(dx*ratio,dy),theta=Math.round(Math.atan2(dy,dx*ratio)/(Math.PI/4))*Math.PI/4;
  b={x:a.x+Math.cos(theta)*length/ratio,y:a.y+Math.sin(theta)*length};
 }
 return roundDraw(b);
}
function newDrillMark(kind,a,b,points=null,style=drillDrawStyle,id=drillId()){
 return {id,kind,a:roundDraw(a),b:roundDraw(b),...style,...(kind==='pen'?{points:(points||[a,b]).map(roundDraw)}:{})};
}
function defaultMarkAt(kind,p,ratio){
 if(kind==='text')return {a:roundDraw({x:p.x-12,y:p.y-4}),b:roundDraw({x:p.x+12,y:p.y+4})};
 const a=roundDraw({x:clamp(p.x-9,0,82),y:clamp(p.y-10,0,80)});
 return {a,b:constrainDraw(a,{x:a.x+18,y:a.y+20},kind,ratio)};
}
function drillAddMark(m){const d=activeDrill();if(!d)return false;const marks=drillMarks(d);if(marks.length>=DRAW_LIMIT){notify('Hasta '+DRAW_LIMIT+' formas por ejercicio.');return false}if((m.points?.length||0)+marks.reduce((a,v)=>a+(v.points?.length||0),0)>DRAW_POINT_LIMIT){notify('Límite de trazos libres. Podés quitar o simplificar alguno.');return false}const [safe]=cleanDrillMarks([m]);if(!safe||marks.some(q=>q.id===safe.id))return false;rememberMarks(d);marks.push(safe);drillMarkSelection=safe.id;drillSelection='';drillDrawTool='select';drillDrawPending=null;save();drillRefresh();return true}
// Quick insertion complements the free-drawing tool; the handles stay editable.
function drillQuickLine(){
 const d=activeDrill();if(!d)return false;
 const rows=[50,35,65,20,80,12,88,28,72],marks=drillMarks(d);
 const y=rows.find(y=>!marks.some(m=>m.kind==='line'&&Math.abs(markCenter(m).y-y)<4))??50;
 return drillAddMark(newDrillMark('line',{x:38,y},{x:62,y},null,{...drillDrawStyle,rotate:0}));
}
function drillLineColor(color){if(!Object.hasOwn(drillColors,color))return false;const ok=setDrillMarkField('stroke',drillColors[color].hex);drillDrawStyle.stroke=drillColors[color].hex;return ok}
function drillSetMarkTool(tool){if(!activeDrill()||!['select',...Object.keys(drillMarkKinds)].includes(tool))return;drillDrawTool=tool;drillDrawPending=null;drillMarkSelection='';drillSelection='';drillRefresh()}
function selectDrawMark(id){const d=activeDrill();if(!d||!drillMarks(d).some(q=>q.id===id))return false;drillMarkSelection=id;drillSelection='';drillDrawTool='select';return true}
function drillDeleteMark(){const d=activeDrill(),m=activeMark(d);if(!d||!m)return false;rememberMarks(d);d.marks=d.marks.filter(q=>q.id!==m.id);drillMarkSelection='';save();drillRefresh();return true}
function drillDuplicateMark(){const d=activeDrill(),m=activeMark(d);if(!d||!m)return false;const copy=moveMarkValue(drawCopy(m),3,3);copy.id=drillId();return drillAddMark(copy)}
function drillLayerMark(up){const d=activeDrill(),m=activeMark(d);if(!d||!m)return false;const i=d.marks.indexOf(m),j=i+(up?1:-1);if(j<0||j>=d.marks.length)return false;rememberMarks(d);[d.marks[i],d.marks[j]]=[d.marks[j],d.marks[i]];save();drillRefresh();return true}
function setDrillMarkField(k,value){
 const d=activeDrill();if(!d)return false;const m=activeMark(d),target=m||drillDrawStyle,old=target[k];let v;
 if(k==='stroke'||k==='fill')v=drawHex(value,target[k]);else if(k==='filled'||k==='dashed')v=!!value;else if(k==='text')v=String(value).slice(0,240);
 else if(['alpha','weight','rotate','font'].includes(k)){const bounds={alpha:[0,100],weight:[.25,2],rotate:[-180,180],font:[2,10]};v=drawNum(Number(value),...bounds[k],target[k]);}else return false;
 if(v===old)return false;if(m)rememberMarks(d);target[k]=v;if(m)save();drillRefresh();return true
}
function changeMarkGeometry(m,handle,p,ratio){
 const old=markBounds(m),center=markCenter(m),point=rotateMarkPoint(p,center,-m.rotate,ratio);let result;
 if(drawLineKind(m.kind)){result={...m,[handle==='a'?'a':'b']:roundDraw(point)}}
 else{
  const fixed={x:handle.includes('w')?old.r:old.x,y:handle.includes('n')?old.b:old.y};
  let drag=constrainDraw(fixed,point,m.kind,ratio),lx=Math.min(fixed.x,drag.x),rx=Math.max(fixed.x,drag.x),ty=Math.min(fixed.y,drag.y),by=Math.max(fixed.y,drag.y);
  if(rx-lx<1||by-ty<1)return m;
  if(m.kind==='pen')result=markPoints(m,q=>({x:lx+(q.x-old.x)/Math.max(.1,old.r-old.x)*(rx-lx),y:ty+(q.y-old.y)/Math.max(.1,old.b-old.y)*(by-ty)}));
  else result={...m,a:roundDraw({x:lx,y:ty}),b:roundDraw({x:rx,y:by})};
 }
 if(m.rotate){const c=markCenter(result),target=rotateMarkPoint(c,center,m.rotate,ratio);result=moveMarkValue(result,target.x-c.x,target.y-c.y)}
 return result
}
function markSVGGeometry(m,ratio,editable,vertical=false){
 const b=markBounds(m),x=b.x*ratio,y=b.y,w=(b.r-b.x)*ratio,h=b.b-b.y,c=markCenter(m),stroke=m.stroke,fill=drawAreaKind(m.kind)&&m.filled?m.fill:'transparent',alpha=m.filled?m.alpha/100:0;
 const st='stroke="'+stroke+'" stroke-width="'+m.weight+'" stroke-linecap="round" stroke-linejoin="round" '+(m.dashed?'stroke-dasharray="'+m.weight*3+' '+m.weight*2+'"':'');
 let body='';
 if(drawLineKind(m.kind)){
  const x1=m.a.x*ratio,y1=m.a.y,x2=m.b.x*ratio,y2=m.b.y;
  body=(editable?'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="transparent" stroke-width="4.5" />':'')+'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" '+st+' />';
  if(m.kind==='arrow'){const pts=drillArrowPoints(x1,y1,x2,y2,m.weight);body+='<polygon points="'+pts.map(p=>p.join(',')).join(' ')+'" fill="'+stroke+'"/>'}
 }else if(m.kind==='pen'){
  const pts=m.points.map(p=>p.x*ratio+','+p.y).join(' ');
  body=(editable?'<polyline points="'+pts+'" stroke="transparent" stroke-width="4.5" fill="none"/>':'')+'<polyline points="'+pts+'" '+st+' fill="none"/>';
 }else if(m.kind==='text'){
  const lines=m.text.split('\n').slice(0,6),space=m.font*1.2;
  body=(editable?'<rect x="'+x+'" y="'+y+'" width="'+Math.max(w,4)+'" height="'+Math.max(h,4)+'" fill="transparent"/>':'')+'<text x="'+c.x*ratio+'" y="'+(c.y-(lines.length-1)*space/2)+'" text-anchor="middle" dominant-baseline="central" fill="'+stroke+'" font-size="'+m.font+'" font-family="Arial,sans-serif" font-weight="700">'+lines.map((line,i)=>'<tspan x="'+c.x*ratio+'" dy="'+(i?space:0)+'">'+escape(line)+'</tspan>').join('')+'</text>';
 }else{
  const props=' fill="'+fill+'" fill-opacity="'+alpha+'" '+st+' pointer-events="all"';
  if(m.kind==='rect'||m.kind==='square')body='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"'+props+'/>';
  else if(m.kind==='circle'||m.kind==='ellipse')body='<ellipse cx="'+(x+w/2)+'" cy="'+(y+h/2)+'" rx="'+w/2+'" ry="'+h/2+'"'+props+'/>';
  else if(m.kind==='triangle')body='<polygon points="'+(x+w/2)+','+y+' '+(x+w)+','+(y+h)+' '+x+','+(y+h)+'"'+props+'/>';
 }
 return '<g transform="rotate('+(m.rotate+(vertical&&m.kind==='text'?90:0))+' '+c.x*ratio+' '+c.y+')"'+(editable?' class="drill-edit-mark" data-drill-mark="'+escape(m.id)+'" tabindex="0" role="button" aria-label="'+escape(drillMarkKinds[m.kind])+'"':'')+'>'+body+'</g>';
}
function drillArrowPoints(x1,y1,x2,y2,weight){const ang=Math.atan2(y2-y1,x2-x1),size=Math.min(Math.max(weight*4,2.4),Math.hypot(x2-x1,y2-y1)*.55),half=size*.52;return [[x2,y2],[x2-Math.cos(ang)*size+Math.sin(ang)*half,y2-Math.sin(ang)*size-Math.cos(ang)*half],[x2-Math.cos(ang)*size-Math.sin(ang)*half,y2-Math.sin(ang)*size+Math.cos(ang)*half]]}
function markSelectionSVG(m,ratio,vertical=false){
 const b=markBounds(m),c=markCenter(m),x=b.x*ratio,y=b.y,w=(b.r-b.x)*ratio,h=b.b-b.y;
 const positions=drawLineKind(m.kind)?[['a',m.a.x*ratio,m.a.y],['b',m.b.x*ratio,m.b.y]]:[['nw',x,y],['ne',x+w,y],['sw',x,y+h],['se',x+w,y+h]];
 return '<g class="drill-mark-selection" transform="rotate('+(m.rotate+(vertical&&m.kind==='text'?90:0))+' '+c.x*ratio+' '+c.y+')">'+(!drawLineKind(m.kind)?'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="none" stroke="#bdeeff" stroke-width=".35" stroke-dasharray="1.2 .8" pointer-events="none"/>':'')+positions.map(([key,hx,hy])=>'<rect class="drill-mark-handle" data-mark-handle="'+key+'" data-drill-mark="'+escape(m.id)+'" x="'+(hx-1.15)+'" y="'+(hy-1.15)+'" width="2.3" height="2.3" rx=".3" fill="#fff" stroke="#1875a1" stroke-width=".4"/>').join('')+'</g>';
}
function drillDrawingInner(d,readonly=false,preview=null,vertical=false){
 const ratio=drawRatio(d),marks=drillMarks(d).map(m=>preview?.id===m.id?preview:m),selected=!readonly&&marks.find(m=>m.id===drillMarkSelection),isNew=preview&&!marks.some(m=>m.id===preview.id);
 const content=marks.map(m=>markSVGGeometry(m,ratio,!readonly,vertical)).join('')+(isNew?markSVGGeometry(preview,ratio,false,vertical):'')+(selected?markSelectionSVG(selected,ratio,vertical):'')+(!readonly&&drillDrawPending?'<circle cx="'+drillDrawPending.x*ratio+'" cy="'+drillDrawPending.y+'" r="1" fill="'+drillDrawStyle.stroke+'" stroke="#20372c" stroke-width=".35"/>':'');
 return vertical?'<g transform="matrix(0 '+(-1/ratio)+' '+(1/ratio)+' 0 0 100)">'+content+'</g>':content;
}
function drillDrawingSVG(d,readonly=false,vertical=false){return '<svg class="drill-drawing-layer" viewBox="0 0 '+100*drillViewRatio(d,vertical)+' 100" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-label="Dibujos del ejercicio">'+drillDrawingInner(d,readonly,null,vertical)+'</svg>'}
function drillDrawingToolbar(d){
 const hist=markHistory(d),tool=drillDrawTool;
 return '<div class="draw-toolbar" role="toolbar" aria-label="Dibujo del entrenamiento"><div class="draw-toolset">'+btn('⚽ + Pelota','trainmarker:ball:1','secondary small ball-tool','title="Añadir una pelota y moverla libremente"')+drillMarkTools.filter(([id])=>drillMoreTools||['select','line','arrow'].includes(id)||id===tool).map(([id,icon,label])=>'<button type="button" class="draw-tool '+(tool===id?'active':'')+'" data-action="traindraw:'+id+'" title="'+label+'" aria-pressed="'+(tool===id)+'"><span aria-hidden="true">'+icon+'</span>'+label+'</button>').join('')+btn(drillMoreTools?'Menos herramientas':'Más herramientas','traintools','secondary small','aria-pressed="'+drillMoreTools+'"')+'</div><div class="draw-history">'+btn('↶','trainmarkundo','secondary small',(hist.undo.length?'':'disabled ')+'title="Deshacer dibujo" aria-label="Deshacer dibujo"')+btn('↷','trainmarkredo','secondary small',(hist.redo.length?'':'disabled ')+'title="Rehacer dibujo" aria-label="Rehacer dibujo"')+'</div></div>';
}
function markInspector(d){
 const m=activeMark(d),kind=m?.kind||drillDrawTool;if(!m&&kind==='select')return '';
 const style=m||drillDrawStyle,opt=(vs,k)=>vs.map(([v,l])=>'<option value="'+v+'" '+(Number(style[k])===v?'selected':'')+'>'+l+'</option>').join('');
 const color=(label,k)=>'<label title="'+label+'">'+label+' <input type="color" data-drill-mark-field="'+k+'" value="'+style[k]+'"></label>';
 const controls=kind==='text'?'<label class="draw-text-label">Texto<input maxlength="240" data-drill-mark-field="text" value="'+escape(style.text)+'" aria-label="Texto de la etiqueta"></label>'+color('Color','stroke')+'<label>Tamaño<select data-drill-mark-field="font">'+opt([[2.5,'Pequeño'],[3.5,'Normal'],[5,'Grande'],[7,'Muy grande']],'font')+'</select></label>':color('Trazo','stroke')+'<label>Grosor<select data-drill-mark-field="weight">'+opt([[.3,'Fino'],[.6,'Medio'],[1,'Grueso'],[1.6,'Muy grueso']],'weight')+'</select></label><label class="draw-check"><input type="checkbox" data-drill-mark-field="dashed" '+(style.dashed?'checked':'')+'> Punteada</label>'+(drawAreaKind(kind)?'<label class="draw-check"><input type="checkbox" data-drill-mark-field="filled" '+(style.filled?'checked':'')+'> Relleno</label>'+(style.filled?color('Color de relleno','fill')+'<label>Opacidad<input type="range" min="0" max="100" step="5" data-drill-mark-field="alpha" value="'+style.alpha+'"></label>':''):'');
 const quickColors=kind==='line'?'<div class="drill-palette draw-line-palette" aria-label="Color de línea">'+Object.entries(drillColors).map(([key,c])=>'<button type="button" class="drill-swatch '+(style.stroke===c.hex?'active':'')+'" style="--swatch:'+c.hex+'" data-action="trainlinecolor:'+key+'" aria-label="Línea '+c.label+'" title="'+c.label+'" aria-pressed="'+(style.stroke===c.hex)+'">'+(style.stroke===c.hex?'✓':'')+'</button>').join('')+'</div>':'';
 return '<div class="draw-inspector">'+quickColors+controls+(m?'<label>Giro °<input class="draw-rotation" type="number" min="-180" max="180" step="15" value="'+Math.round(style.rotate)+'" data-drill-mark-field="rotate"></label><div class="draw-object-actions">'+btn('Duplicar','trainmarkduplicate','secondary small')+btn('Traer adelante','trainmarkup','secondary small',d.marks.at(-1)===m?'disabled':'')+btn('Enviar atrás','trainmarkdown','secondary small',d.marks[0]===m?'disabled':'')+btn('Quitar','trainmarkdelete','secondary small')+'</div>':'<span class="draw-hint">'+(kind==='text'?'Tocá la cancha para insertar texto.':drawLineKind(kind)?'Arrastrá o tocá el origen y el destino.':'Arrastrá sobre la cancha para dibujar.')+'</span>')+'</div>';
}
function drillDrawPoint(e,rect,vertical=false){return roundDraw(drillCanonicalPoint({x:(e.clientX-rect.left)/Math.max(rect.width,1)*100,y:(e.clientY-rect.top)/Math.max(rect.height,1)*100},vertical))}
function refreshDrawPreview(board,d,preview){const layer=board.querySelector('.drill-drawing-layer');if(layer)layer.innerHTML=drillDrawingInner(d,false,preview,drillBoardVertical(board))}
function startDrillDrawing(e,board){
 const d=activeDrill();if(!d||!board)return false;const rect=board.getBoundingClientRect(),vertical=drillBoardVertical(board),p=drillDrawPoint(e,rect,vertical),ratio=drawRatio(d),hit=e.target.closest?.('[data-drill-mark]'),handle=e.target.closest?.('[data-mark-handle]');
 if(drillDrawTool!=='select'){
  const kind=drillDrawTool,origin=drillDrawPending||p;
  drillDrawGesture={type:'new',kind,dId:d.id,board,rect,ratio,vertical,pointer:e.pointerId,start:origin,point:p,hadStart:!!drillDrawPending,moved:false,screen:{x:e.clientX,y:e.clientY},style:{...drillDrawStyle},points:[origin],id:drillId()};
 }else if(hit&&selectDrawMark(hit.dataset.drillMark)){
  const m=drawCopy(activeMark(d));drillDrawGesture={type:handle?'resize':'move',handle:handle?.dataset.markHandle,dId:d.id,board,rect,ratio,vertical,pointer:e.pointerId,start:p,screen:{x:e.clientX,y:e.clientY},original:m,moved:false};
  refreshDrawPreview(board,d);
 }else{
  if(!e.target.closest?.('[data-drill-token]')&&drillMarkSelection){drillMarkSelection='';drillRefresh()}
  return false;
 }
 e.preventDefault();board.setPointerCapture?.(e.pointerId);return true;
}
function updateDrillDrawing(e){
 const g=drillDrawGesture;if(!g||g.pointer!==e.pointerId)return false;const d=activeDrill();if(!d||d.id!==g.dId){drillDrawGesture=null;return true}
 const p=drillDrawPoint(e,g.rect,g.vertical);if(Math.hypot(e.clientX-g.screen.x,e.clientY-g.screen.y)>3)g.moved=true;e.preventDefault();
 if(g.type==='new'){
  if(g.kind==='pen'&&g.moved&&g.points.length<DRAW_STROKE_LIMIT&&Math.hypot(p.x-g.points.at(-1).x,p.y-g.points.at(-1).y)>.8)g.points.push(p);
  const b=constrainDraw(g.start,p,g.kind,g.ratio,e.shiftKey);
  g.preview=newDrillMark(g.kind,g.start,b,g.points,g.style,g.id);
 }else if(g.type==='move')g.preview=moveMarkValue(g.original,p.x-g.start.x,p.y-g.start.y);
 else{const offset=g.vertical&&g.original.kind==='text'?90:0;g.preview=changeMarkGeometry({...g.original,rotate:g.original.rotate+offset},g.handle,p,g.ratio);g.preview.rotate=g.original.rotate;}
 if(g.moved||g.hadStart)refreshDrawPreview(g.board,d,g.preview);return true;
}
function endDrillDrawing(e,cancel=false){
 const g=drillDrawGesture;if(!g||g.pointer!==e.pointerId)return false;const d=activeDrill();if(!d||d.id!==g.dId){drillDrawGesture=null;return true}
 if(!cancel)updateDrillDrawing(e);drillDrawGesture=null;skipDrawClick=true;setTimeout(()=>{skipDrawClick=false},350);if(g.board.hasPointerCapture?.(e.pointerId))g.board.releasePointerCapture(e.pointerId);
 if(cancel){drillDrawPending=null;drillRefresh();return true}
 if(g.type==='new'){
  const p=drillDrawPoint(e,g.rect,g.vertical);
  if(drawLineKind(g.kind)&&!g.moved&&!g.hadStart){drillDrawPending=p;drillRefresh();return true}
  if(g.kind==='pen'&&!g.moved){drillRefresh();return true}
  let m=g.preview;if(!m||!g.moved&&!g.hadStart||g.kind==='text'&&!g.moved){const q=defaultMarkAt(g.kind,p,g.ratio);m=newDrillMark(g.kind,q.a,q.b,undefined,g.style,g.id)}
  if(g.kind==='pen'&&m.points.length<2){drillDrawPending=null;drillRefresh();return true}
  if(drawLineKind(g.kind)&&Math.hypot(m.a.x-m.b.x,m.a.y-m.b.y)<1){drillDrawPending=null;drillRefresh();return true}
  const added=drillAddMark(m);if(added&&m.kind==='text'){const field=$('[data-drill-mark-field="text"]');field?.focus();field?.select?.()}else if(!added){drillDrawPending=null;drillRefresh()}
 }else{
  if(g.moved&&g.preview){rememberMarks(d);d.marks=d.marks.map(m=>m.id===g.original.id?g.preview:m);save()}
  drillRefresh();
 }
 return true;
}
function handleDrawKeys(e){
 if(page!=='training'||['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName)||e.target?.isContentEditable)return false;
 const d=activeDrill(),m=activeMark(d);if(!d)return false;
 if(e.key==='Escape'&&(drillDrawTool!=='select'||m)){e.preventDefault();drillSetMarkTool('select');return true}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();drillUndoMarks(e.shiftKey);return true}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();drillUndoMarks(true);return true}
 if(!m)return false;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='d'){e.preventDefault();drillDuplicateMark();return true}
 if(['Delete','Backspace'].includes(e.key)){e.preventDefault();drillDeleteMark();return true}
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();const s=e.shiftKey?3:1,delta=drillViewDelta(e.key==='ArrowLeft'?-s:e.key==='ArrowRight'?s:0,e.key==='ArrowUp'?-s:e.key==='ArrowDown'?s:0,drillPitchVertical);rememberMarks(d);d.marks=d.marks.map(q=>q.id===m.id?moveMarkValue(q,delta.x,delta.y):q);save();drillRefresh();return true
 }
 return false
}
// Canvas export uses the same geometry, styles, rotation and layer order as the editor.
function drawDrillMarksPNG(g,d,ox,oy,pw,ph,vertical=false){
 const ratio=pw/ph;g.save();g.translate(ox,oy);g.scale(ph/100,ph/100);
 for(const m of drillMarks(d)){
  g.save();const b=markBounds(m),x=b.x*ratio,y=b.y,w=(b.r-b.x)*ratio,h=b.b-b.y,c=markCenter(m);
  g.translate(c.x*ratio,c.y);g.rotate((m.rotate+(vertical&&m.kind==='text'?90:0))*Math.PI/180);g.translate(-c.x*ratio,-c.y);
  g.strokeStyle=m.stroke;g.fillStyle=m.fill;g.lineWidth=m.weight;g.lineCap='round';g.lineJoin='round';g.setLineDash(m.dashed?[m.weight*3,m.weight*2]:[]);g.beginPath();
  if(drawLineKind(m.kind)){g.moveTo(m.a.x*ratio,m.a.y);g.lineTo(m.b.x*ratio,m.b.y);g.stroke();if(m.kind==='arrow'){const pts=drillArrowPoints(m.a.x*ratio,m.a.y,m.b.x*ratio,m.b.y,m.weight);g.beginPath();pts.forEach(([px,py],i)=>i?g.lineTo(px,py):g.moveTo(px,py));g.closePath();g.fillStyle=m.stroke;g.fill()}}
  else if(m.kind==='pen'){m.points.forEach((p,i)=>i?g.lineTo(p.x*ratio,p.y):g.moveTo(p.x*ratio,p.y));g.stroke()}
  else if(m.kind==='text'){g.fillStyle=m.stroke;g.font='bold '+m.font+'px Arial';g.textAlign='center';g.textBaseline='middle';let lines=m.text.split('\n').slice(0,6);lines.forEach((t,i)=>g.fillText(t,c.x*ratio,c.y+(i-(lines.length-1)/2)*m.font*1.2))}
  else if(drawAreaKind(m.kind)){
   if(m.kind==='rect'||m.kind==='square')g.rect(x,y,w,h);else if(m.kind==='ellipse'||m.kind==='circle')g.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);else{g.moveTo(x+w/2,y);g.lineTo(x+w,y+h);g.lineTo(x,y+h);g.closePath()}
   if(m.filled){g.globalAlpha=m.alpha/100;g.fill();g.globalAlpha=1}g.stroke();
  }
  g.restore();
 }
 g.restore();
}

function drillState(){
 if(drillSanitizedState!==state){drillSanitizedState=state;state.trainings=Array.isArray(state.trainings)?state.trainings.slice(0,180).map(cleanDrill).filter(Boolean):[]}
 if(!Array.isArray(state.trainings))state.trainings=[];
 if(!state.fullTrainingPitchV1){for(const d of state.trainings){if(d.type==='libre'&&d.shape==='rect'&&d.length===60&&d.width===42&&!d.tokens.length&&!d.marks.length){d.shape='full';d.length=105;d.width=68}}state.fullTrainingPitchV1=true}
 if(!state.trainingView||typeof state.trainingView!=='object')state.trainingView={fixture:drillFixtureId(upcoming()),day:-4,active:''};
 if(!state.trainingView.marchV1){state.trainingView.marchV1=true;if(state.cycle===0){const first=marchTrainingDays()[0];if(first){state.trainingView.fixture=first.fixture;state.trainingView.day=first.day;state.trainingView.active=''}}}
 if(!drillDays.includes(state.trainingView.day))state.trainingView.day=-3;
 if(typeof state.trainingView.fixture!=='string')state.trainingView.fixture=drillFixtureId(upcoming());if(typeof state.trainingView.active!=='string')state.trainingView.active='';
 return state.trainingView;
}
function drillFixtures(){
 const options=copaPlanFixtures().map(f=>{const planned=f.slot==='mar-1'?'2027-03-25':f.slot==='mar-2'?'2027-03-30':'';return {key:drillFixtureId(f),slot:f.slot||'',label:loc(teams[f.op]?.name||'Rival por definir')+' · '+(nextLabel(f)||f.range||f.label),date:f.date||planned,provisional:!!planned&&!f.date,rival:loc(teams[f.op]?.name||'Rival por definir')}});
 for(const d of state.trainings||[])if(!options.some(f=>f.key===d.fixture)&&d.fixture)options.push({key:d.fixture,label:d.rival+' · Ejercicio guardado',date:'',rival:d.rival});
 if(!options.length)options.push({key:drillFixtureId(null),label:'Plan general',date:'',rival:'Plan general'});
 return options;
}
function drillFixture(){let u=drillState(),f=drillFixtures();return f.find(q=>q.key===u.fixture)||f[0]}
function drillDate(d){
 if(d.date)return d.date;
 const f=drillFixtures().find(x=>x.key===d.fixture);if(!f?.date)return '';
 let dt=new Date(f.date+'T12:00:00Z');if(!Number.isFinite(dt.getTime()))return '';dt.setUTCDate(dt.getUTCDate()+d.day);return dt.toISOString().slice(0,10)
}
function drillDateText(d){let date=drillDate(d);return date?date.split('-').reverse().join('/'):'Fecha por definir'}
function activeDrill(){const u=drillState(),f=drillFixture();let list=state.trainings.filter(d=>d.fixture===f.key&&d.day===u.day);let a=list.find(d=>d.id===u.active)||list[0];if(a)u.active=a.id;return a||null}
// Plantillas: cada lugar es editable y no se cambia la convocatoria ni el plan de partido.
const drillPresetTypes=['doble','eightplus3','nineplus4','tenplus3','presion'];
const drillPresetRoles=['POR','LE','DFC','LD','MD','MC','MP','EI','ED','DC','COM','PD'];
const drillThreeColorNames={celeste:'Equipo 1',rojo:'Equipo 2',amarillo:'Comodines'};
const drillPresetColorNames={eightplus3:drillThreeColorNames,nineplus4:drillThreeColorNames,tenplus3:drillThreeColorNames,presion:{celeste:'Salida',rojo:'Presión'},doble:{celeste:'Titulares',blanco:'Suplentes'}};
function drillFit(p,role){
 if(!p)return 0;
 const roles=Array.isArray(p.roles)?p.roles:[],gk=p.group==='GK'||roles.includes('POR');
 if(role==='COM'||role==='PD')return gk?12:p.group==='MID'||roles.some(r=>['MC','MD','MP'].includes(r))?55:35;
 if(role==='POR')return gk?roles[0]==='POR'?100:90:0;
 if(gk)return 0;
 if(roles.includes(role)){const natural=[['LE','LD','DFC'],['MD','MC','MP'],['EI','ED','DC']].some(line=>line.includes(role)&&line.includes(roles[0]));return roles[0]===role?100:natural?94:84;}
 const fit=roleScore(p,role);
 return fit>=.8?Math.round(fit*100):0;
}
// El plan de ataque usa una cancha vertical: girarla 90º para atacar a la derecha.
function drillPlanSnapshot(){
 const board=boardsFor(),form=formations[state.formation]||formations['4-3-3'];
 return form.map(([role],i)=>{
  const id=state.lineup[i]||'',p=id?player(id):null,point=boardPoint('attack',i,id,board,state.formation);
  const natural=p?.roles?.[0];
  // Un jugador elegido libremente conserva exactamente su ubicación, aunque no coincida con el esquema.
  const matchRole=natural&&drillPresetRoles.includes(natural)&&!p.roles.includes(role)?natural:role;
  return {role:matchRole,id,x:Math.round(clamp(100-point.y,4,96)*10)/10,y:Math.round(clamp(point.x,5,94)*10)/10};
 });
}
function drillPresetSlots(type,plan=[]){
 const shape=type==='eightplus3'?
  [['POR',7,50],['LE',17,17],['DFC',17,50],['LD',17,83],['MC',30,23],['MD',30,50],['MC',30,77],['DC',42,50]]:
  type==='tenplus3'?
  [['POR',7,50],['LE',17,14],['DFC',17,37],['DFC',17,63],['LD',17,86],['MD',29,35],['MD',29,65],['EI',40,18],['ED',40,82],['DC',41,50]]:
  type==='nineplus4'?
  [['POR',7,50],['LE',17,17],['DFC',17,50],['LD',17,83],['MC',30,23],['MD',30,50],['MC',30,77],['EI',42,32],['DC',42,68]]:
  [['POR',7,50],['LE',18,14],['DFC',18,37],['DFC',18,63],['LD',18,86],['MD',29,35],['MD',29,65],['EI',39,14],['MP',39,50],['ED',39,86],['DC',46,50]];
 if(type==='doble'){
  const bases=plan.length===11?plan:shape.map(([role,x,y])=>({role,x:8+(x-7)*2.05,y}));
  return bases.flatMap((q,i)=>[{...q,color:'celeste',starter:true,base:i},{...q,id:'',color:'blanco',starter:false,base:i}]);
 }
 if(type==='presion'){
  // Cancha completa visible, los dos equipos enfrentados dentro de la mitad izquierda.
  // Los puntas se escalonan levemente para que ambas fichas sean manipulables.
  const half=x=>Math.round((3+x*.44)*10)/10;
  return shape.flatMap(([role,x,y])=>[{role,x:half(x),y:role==='DC'?44:y,color:'celeste'},{role,x:half(100-x),y:role==='DC'?56:100-y,color:'rojo'}]);
 }
 const slots=shape.flatMap(([role,x,y])=>[{role,x,y,color:'celeste'},{role,x:100-x,y:100-y,color:'rojo'}]);
 const neutralY=type==='nineplus4'?[11,36,64,89]:['eightplus3','tenplus3'].includes(type)?[14,50,86]:[];
 for(const y of neutralY)slots.push({role:'COM',x:50,y,color:'amarillo'});
 return slots;
}
// Sitúa cada reemplazo muy cerca de su titular, sin desplazar a este último.
// El primer anillo es de ~5–6 m; amplía solo para convocados adicionales.
function drillPairPoint(anchor,occupied,extra=false){
 const close=[[4.3,3.8],[-4.3,3.8],[4.3,-3.8],[-4.3,-3.8],[0,6],[0,-6],[5.5,0],[-5.5,0]];
 const outer=[[7,5],[-7,5],[7,-5],[-7,-5],[0,10],[0,-10],[9,0],[-9,0]];
 const options=(extra?[...close,...outer]:close).map(([dx,dy],i)=>{
  const x=Math.round(clamp(anchor.x+dx,4,96)*10)/10,y=Math.round(clamp(anchor.y+dy,5,94)*10)/10;
  const clearance=Math.min(...occupied.map(t=>Math.hypot((t.x-x)*1.5,t.y-y)));
  return {x,y,clearance,i};
 });
 return options.sort((a,b)=>Number(b.clearance>=6)-Number(a.clearance>=6)||(a.clearance>=6&&b.clearance>=6?a.i-b.i:b.clearance-a.clearance))[0];
}
// Asignación óptima de futbolistas a puestos (incluye vacantes), sin duplicar nombres.
function drillSlotAssignment(slots,players,starters=[],type='presion'){
 const n=slots.length,m=players.length+n,chosen=new Set(starters);
 const scores=slots.map(slot=>Array.from({length:m},(_,j)=>{
  if(j>=players.length)return 0;
  const p=players[j];let fit=drillFit(p,slot.role);
  // Si falta un perfil preciso, completar el ejercicio con otro jugador de campo; el arco sigue reservado a arqueros.
  if(!fit&&['eightplus3','nineplus4','tenplus3','presion'].includes(type)&&slot.role!=='POR'&&p.group!=='GK'&&!p.roles?.includes('POR'))fit=15;
  if(!fit)return -10000000;
  const starterBonus=type==='doble'&&slot.starter&&chosen.has(p.id)?25000:0;
  return 100000+fit*100+starterBonus+(players.length-j);
 }));
 // Algoritmo húngaro rectangular; columnas restantes son fichas vacantes.
 const u=Array(n+1).fill(0),v=Array(m+1).fill(0),p=Array(m+1).fill(0),way=Array(m+1).fill(0);
 for(let i=1;i<=n;i++){
  p[0]=i;let j0=0;const min=Array(m+1).fill(Infinity),used=Array(m+1).fill(false);
  do{used[j0]=true;const i0=p[j0];let delta=Infinity,j1=0;
   for(let j=1;j<=m;j++)if(!used[j]){const cur=-scores[i0-1][j-1]-u[i0]-v[j];if(cur<min[j]){min[j]=cur;way[j]=j0}if(min[j]<delta){delta=min[j];j1=j}}
   for(let j=0;j<=m;j++){if(used[j]){u[p[j]]+=delta;v[j]-=delta}else min[j]-=delta}
   j0=j1;
  }while(p[j0]!==0);
  do{const j1=way[j0];p[j0]=p[j1];j0=j1}while(j0);
 }
 const result=Array(n).fill(null);
 for(let j=1;j<=m;j++)if(p[j]&&j<=players.length&&scores[p[j]-1][j-1]>0)result[p[j]-1]=players[j-1];
 return result;
}
function drillPresetTokens(type,available,starters=[],plan=[]){
 const unique=[...new Map(available.filter(Boolean).map(p=>[p.id,p])).values()],slots=drillPresetSlots(type,plan);
 const token=(slot,p)=>({id:drillId(),kind:p?'player':'vacant',player:p?.id||'',name:p?mapName(p):'',fullName:p?.name||'',x:slot.x,y:slot.y,color:slot.color,slotRole:slot.role});
 if(type!=='doble'){const assigned=drillSlotAssignment(slots,unique,starters,type);return slots.map((q,i)=>token(q,assigned[i]))}
 // Las once fichas del plan son vinculantes, no se reclasifican ni se intercambian.
 const selected=new Map(unique.map(p=>[p.id,p])),fixed=new Map(),locked=new Set();
 for(const [i,q] of slots.entries())if(q.starter&&q.id&&selected.has(q.id)&&!locked.has(q.id)){fixed.set(i,selected.get(q.id));locked.add(q.id)}
 const remaining=slots.map((q,i)=>({q,i})).filter(({i})=>!fixed.has(i)),
       pool=unique.filter(p=>!locked.has(p.id)),
       allocated=drillSlotAssignment(remaining.map(({q})=>q),pool,starters,type),
       assigned=new Map([...fixed,...remaining.map(({i},j)=>[i,allocated[j]])]);
 const tokens=slots.filter(q=>q.starter).map((q,i)=>token(q,assigned.get(i*2)));
 const anchors=tokens.slice();
 for(let i=0;i<anchors.length;i++){
  const q=slots[i*2+1],point=drillPairPoint(anchors[i],tokens);
  tokens.push(token({...q,x:point.x,y:point.y},assigned.get(i*2+1)));
 }
 const used=new Set(tokens.filter(t=>t.kind==='player').map(t=>t.player));
 for(const p of unique.filter(p=>!used.has(p.id))){
  const candidates=anchors.map(q=>({q,fit:drillFit(p,q.slotRole)})).sort((a,b)=>b.fit-a.fit);
  const best=candidates[0]?.fit||0;
  const matching=best?candidates.filter(q=>q.fit===best).map(q=>q.q):[anchors.find(q=>q.slotRole==='MD')||anchors[5]];
  const points=matching.map(q=>({q,...drillPairPoint(q,tokens,true)})).sort((a,b)=>b.clearance-a.clearance);
  const point=points[0];tokens.push(token({role:point.q.slotRole,x:point.x,y:point.y,color:'blanco'},p));
 }
 return tokens;
}
function drillPresetRosterKey(available,starters=[],plan=[],type=''){
 const value=available.map(p=>p.id).join('|')+';'+starters.join('|')+(plan.length?'|doble-v2|'+JSON.stringify(plan):'')+(type==='presion'?'|presion-media-cancha-v2':'');let h=2166136261;
 for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619);
 return 'v1-'+(h>>>0).toString(16);
}
function drillMakeRecord(type,u,f){
 const t=drillTypes[type],unavailable=state.squad.filter(id=>player(id)&&reportedOut(player(id))),available=state.squad.filter(id=>!unavailable.includes(id)).map(player).filter(Boolean),starters=type==='doble'?state.lineup.filter(Boolean):[];
 const preset=drillPresetTypes.includes(type),plan=type==='doble'?drillPlanSnapshot():[];
 return {id:drillId(),fixture:f.key,rival:f.rival,day:u.day,date:'',title:type==='libre'?'Entrenamiento':t.label,type,shape:t.shape,length:t.length,width:t.width,minutes:12,series:3,rest:60,objective:'',rules:'',notes:'',tokens:preset?drillPresetTokens(type,available,starters,plan):[],marks:[],unavailable,presetKey:preset?drillPresetRosterKey(available,starters,plan,type):''};
}
function drillActivateRecord(d,u){
 u.fixture=d.fixture;u.active=d.id;drillSelection='';drillSearch='';drillColor='celeste';drillMarkSelection='';drillDrawTool='select';drillDrawPending=null;save();
}
function drillCreate(type='libre'){
 if(!Object.hasOwn(drillTypes,type))return;const u=drillState(),f=drillFixture(),d=drillMakeRecord(type,u,f);
 const prior=drillPresetTypes.includes(type)?state.trainings.find(q=>q.fixture===f.key&&q.day===u.day&&q.type===type&&q.presetKey===d.presetKey):null;
 if(prior){drillActivateRecord(prior,u);render();return}
 if(state.trainings.length>=180)return notify('Alcanzaste el límite de 180 ejercicios. Exportá o quitá alguno.');
 state.trainings.push(d);state.trainingDefaultV1=true;drillActivateRecord(d,u);render();
 const gaps=d.tokens.filter(t=>t.kind==='vacant').length;
 notify(drillPresetTypes.includes(type)?d.title+' · '+d.tokens.filter(t=>t.kind==='player').length+' futbolistas'+(gaps?' · '+gaps+' vacantes':''):'Entrenamiento creado.');
}
function drillNewModal(){drillCreate('libre')}
function drillSelect(id){const d=state.trainings.find(q=>q.id===id);if(!d)return;const u=drillState();u.fixture=d.fixture;u.day=d.day;u.active=id;drillSelection='';drillSearch='';save();render()}
function drillDay(day){if(!drillDays.includes(day))return;const u=drillState();u.day=day;u.active='';drillSearch='';drillSelection='';save();render()}
function drillCopy(){const d=activeDrill();if(!d)return;if(state.trainings.length>=180)return notify('Alcanzaste el límite de ejercicios.');let copy=JSON.parse(JSON.stringify(d));copy.id=drillId();copy.title=d.title.slice(0,65)+' · copia';state.trainings.push(copy);drillState().active=copy.id;drillSelection='';save();render();notify('Ejercicio duplicado. Podés modificarlo sin tocar el original.')}
function drillDeleteModal(){const d=activeDrill();if(d)modal('Quitar ejercicio','<p>Se eliminará únicamente «'+escape(d.title)+'». La convocatoria, el plan de partido y los demás ejercicios no cambian.</p><div class="row-actions">'+btn('Cancelar','close')+btn('Quitar ejercicio','traindeleteconfirm:'+d.id,'danger')+'</div>',true)}
function drillDelete(id){state.trainings=state.trainings.filter(d=>d.id!==id);drillState().active='';drillSelection='';closeModal();save();render();notify('Ejercicio eliminado.')}
function drillPosition(d,kind){
 // El primer conjunto se distribuye sin superposiciones, con lugar para arrastrarlo.
 let cols=drillIsGoal(kind)?[12,38,62,88,25,75]:kind==='player'?[13,26,39,52,65,78,89]:kind==='rival'?[88,72,56,40,24,12]:[45,55,35,65,25,75];
 let rows=drillIsGoal(kind)?[50,25,75,15,85]:kind==='rival'?[43,28,58,13,73,87]:[25,48,72,15,85,37,61];
 let opts=[];for(const y of rows)for(const x of cols)opts.push({x,y});
 return opts.find(q=>d.tokens.every(t=>Math.hypot((t.x-q.x)*1.1,t.y-q.y)>=9))||{x:clamp(10+Math.random()*80,5,95),y:clamp(12+Math.random()*76,7,93)}
}
function drillAdd(kind,id='',count=1,quiet=false){
 const d=activeDrill();if(!d||!drillKinds.includes(kind))return false;
 let made=0;
 for(let i=0;i<count;i++){
  if(d.tokens.length>=85)break;
  let p=kind==='player'?player(id):null;
  if(kind==='player'&&(!p||!state.squad.includes(id)||d.unavailable.includes(id)||d.tokens.some(t=>t.kind==='player'&&t.player===id)))break;
  const vacancy=p?(d.tokens.find(t=>t.kind==='vacant'&&t.id===drillSelection)||d.tokens.filter(t=>t.kind==='vacant'&&drillFit(p,t.slotRole)>0).sort((a,b)=>drillFit(p,b.slotRole)-drillFit(p,a.slotRole))[0]):null;
  const point=vacancy||drillPosition(d,kind),color=vacancy?.color||(kind==='rival'?'rojo':kind==='neutral'?'amarillo':Object.hasOwn(drillEquipmentColors,kind)?drillEquipmentColors[kind]:kind==='ball'||drillIsGoal(kind)?'blanco':drillColor);
  let token={id:vacancy?.id||drillId(),kind,player:p?.id||'',name:p?mapName(p):'',fullName:p?.name||'',x:point.x,y:point.y,color,...(vacancy?{slotRole:vacancy.slotRole}:{}),...(drillIsGoal(kind)?{angle:0}:{})};if(vacancy)d.tokens.splice(d.tokens.indexOf(vacancy),1,token);else d.tokens.push(token);drillSelection=token.id;drillMarkSelection='';drillDrawTool='select';drillDrawPending=null;made++;
 }
 if(!made&&!quiet)notify(d.tokens.length>=85?'Límite de 85 fichas en un ejercicio.':'El futbolista no está disponible o ya está en cancha.');
 if(made&&!quiet){save();drillRefresh()}
 return !!made;
}
function drillAddAll(){
 const d=activeDrill();if(!d)return;let n=0;for(let id of state.squad)if(!d.unavailable.includes(id)&&!d.tokens.some(t=>t.kind==='player'&&t.player===id)){if(drillAdd('player',id,1,true))n++}
 save();drillRefresh();notify(n+' convocados añadidos a la cancha.')
}
function drillRemove(id){const d=activeDrill();if(!d)return;d.tokens=d.tokens.filter(t=>t.id!==id);if(drillSelection===id)drillSelection='';save();drillRefresh()}
function drillTogglePlayer(id){const d=activeDrill();if(!d)return;const t=d.tokens.find(q=>q.kind==='player'&&q.player===id);if(t)drillRemove(t.id);else drillAdd('player',id)}
function drillAvailability(id){const d=activeDrill();if(!d||!state.squad.includes(id))return;if(d.unavailable.includes(id)){d.unavailable=d.unavailable.filter(q=>q!==id)}else{d.unavailable.push(id);d.tokens=d.tokens.filter(t=>!(t.kind==='player'&&t.player===id));if(!d.tokens.some(t=>t.id===drillSelection))drillSelection=''}save();drillRefresh()}
function drillSetColor(color){if(!Object.hasOwn(drillColors,color))return;drillColor=color;const d=activeDrill(),t=d?.tokens.find(x=>x.id===drillSelection);if(t){t.color=color;if(Object.hasOwn(drillEquipmentColors,t.kind))drillEquipmentColors[t.kind]=color}save();drillRefresh()}
function drillRotateGoal(){const d=activeDrill(),t=d?.tokens.find(q=>q.id===drillSelection);if(!t||!drillIsGoal(t.kind))return false;t.angle=drillGoalAngle((t.angle||0)+45);save();drillRefresh();return true}
function drillMove(id,x,y){const d=activeDrill(),t=d?.tokens.find(q=>q.id===id);if(!t||!Number.isFinite(x)||!Number.isFinite(y))return false;t.x=Math.round(clamp(x,3,97)*10)/10;t.y=Math.round(clamp(y,5,94)*10)/10;save();return true}
function drillLines(shape,vertical=false,ratio=105/68){return '<div class="drill-lines'+(vertical?' drill-lines-vertical':'')+'"'+(vertical?' style="--field-length:'+100*ratio+'%;--field-width:'+100/ratio+'%"':'')+' aria-hidden="true">'+(shape==='full'?'<i class="rp-mid"></i><i class="rp-circle"></i><i class="rp-pen left"></i><i class="rp-pen right"></i><i class="rp-six left"></i><i class="rp-six right"></i><i class="drill-goal left"></i><i class="drill-goal right"></i><i class="drill-spot left"></i><i class="drill-spot right"></i>':shape==='half'?'<i class="drill-half-line"></i><i class="rp-pen right"></i><i class="rp-six right"></i><i class="drill-half-circle"></i>':shape==='zones'?'<i class="drill-third first"></i><i class="drill-third second"></i>':shape==='grid'?'<i class="drill-third first"></i><i class="drill-third second"></i><i class="drill-grid-horizontal"></i>':'')+'</div>'}
function drillTokenHTML(t,readonly=false,compact=false,vertical=false){
 const position=drillViewPoint(t,vertical);
 const colors=drillColors[t.color]||drillColors.celeste,kind=t.kind,name=kind==='player'?t.name||t.fullName:'',full=kind==='player'?t.fullName||t.name:kind==='vacant'?'Vacante '+(t.slotRole||''):drillIsGoal(kind)?drillGoalLabel(kind):({rival:'Ficha rival',neutral:'Comodín',ball:'Pelota',cone:'Cono',pica:'Pica'})[kind],selected=!readonly&&t.id===drillSelection;
 const labelAbove=compact&&(kind==='player'||kind==='vacant')&&(position.y>88||(t.color==='celeste'&&position.y>8)),labelClass=labelAbove?' label-above':'';
 const content=drillIsGoal(kind)?'<i class="drill-porteria" style="--goal-color:'+colors.hex+';--goal-angle:'+drillViewAngle(drillGoalAngle(t.angle),vertical)+'deg" aria-hidden="true"></i>':'<i class="drill-dot '+kind+'" style="--token-color:'+colors.hex+'"></i>'+(kind==='player'?'<b>'+escape(name)+'</b>':'')+(kind==='neutral'?'<small>+</small>':'')+(kind==='vacant'?'<b>'+escape(t.slotRole||'+')+'</b>':'');
 return readonly?'<div class="drill-token '+kind+labelClass+'" style="left:'+position.x+'%;top:'+position.y+'%">'+content+'</div>':'<button type="button" class="drill-token '+kind+labelClass+(selected?' selected':'')+'" data-drill-token="'+escape(t.id)+'" aria-label="'+escape(full+' · '+colors.label+' · mover con flechas')+'" title="'+escape(full+' · '+colors.label)+'" style="left:'+position.x+'%;top:'+position.y+'%">'+content+'</button>';
}
function drillBoard(d,readonly=false){
 const vertical=drillPitchVertical,ratio=drillViewRatio(d,vertical),max=Math.round((vertical?720:600)*ratio);
 return '<div class="drill-canvas-wrap"><div class="drill-board'+(vertical?' drill-vertical':'')+(d.type==='doble'?' double-board':d.type==='presion'?' pressure-board':'')+(!readonly&&drillDrawTool!=='select'?' draw-mode':'')+'" data-orientation="'+(vertical?'vertical':'horizontal')+'" style="--drill-ratio:'+ratio+';aspect-ratio:'+ratio+';max-width:'+max+'px" aria-label="Pizarra del ejercicio · '+d.length+' × '+d.width+' metros">'+drillLines(d.shape,vertical,drawRatio(d))+(d.type==='doble'?'<span class="drill-attack-direction">'+(vertical?'↑ Ataque':'Ataque →')+'</span>':'')+drillDrawingSVG(d,readonly,vertical)+d.tokens.map(t=>drillTokenHTML(t,readonly,['doble','presion'].includes(d.type),vertical)).join('')+'</div></div>';
}
function drillPalette(d){
 const inspector=markInspector(d);if(inspector)return inspector;
 const sel=d.tokens.find(t=>t.id===drillSelection);let color=sel?.color||drillColor;
 return '<div class="drill-tool-row"><div class="drill-palette"><span class="drill-tool-name">'+(sel?'Color de ficha':'Color al incorporar')+'</span>'+Object.entries(drillColors).map(([k,c])=>'<button class="drill-swatch '+(color===k?'active':'')+'" style="--swatch:'+c.hex+'" data-action="traincolor:'+k+'" aria-label="'+escape(c.label)+'" aria-pressed="'+(color===k)+'" title="'+escape(c.label)+'">'+(color===k?'✓':'')+'</button>').join('')+'</div><div class="drill-selected-actions">'+(sel?'<span>'+escape(sel.kind==='player'?sel.name:sel.kind==='vacant'?'Vacante '+(sel.slotRole||''):drillIsGoal(sel.kind)?drillGoalLabel(sel.kind):({rival:'Rival',neutral:'Comodín',ball:'Pelota',cone:'Cono',pica:'Pica'})[sel.kind])+'</span>'+(drillIsGoal(sel.kind)?btn('Girar 45°','trainrotategoal','secondary small','title="Girar arco"'):'')+btn('Quitar ficha','trainremove:'+sel.id,'secondary small')+btn('Deseleccionar','traindeselect','secondary small'):'<span class="note">Tocá una ficha para cambiar su color.</span>')+'</div></div>';
}
function drillRoster(d){
 const q=drillSearch.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
 const list=state.squad.map(player).filter(p=>p&&p.name.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').includes(q)).sort((a,b)=>Number(d.unavailable.includes(a.id))-Number(d.unavailable.includes(b.id))||a.name.localeCompare(b.name,'es'));
 const imported=d.tokens.filter(t=>t.kind==='player'&&!state.squad.includes(t.player));
 return '<div class="drill-roster-count"><b>'+d.tokens.filter(t=>t.kind==='player').length+'</b> en cancha · '+(state.squad.length-state.squad.filter(x=>d.unavailable.includes(x)).length)+' disponibles de tu lista</div>'+list.map(p=>{
 let on=d.tokens.some(t=>t.kind==='player'&&t.player===p.id),off=d.unavailable.includes(p.id),warning=availabilityOf(p)&&['baja','duda'].includes(availabilityOf(p).status);
 return '<div class="drill-roster-row '+(on?'on-field ':'')+(off?'unavailable':'')+'"><button type="button" class="drill-player-pick" data-action="trainplayer:'+escape(p.id)+'" aria-pressed="'+on+'" '+(off?'disabled':'')+'><b>'+escape(p.name)+'</b><small>'+escape(p.roles.join(' / '))+(off?' · No disponible':warning?' · '+escape(availabilityLabel(p)):'')+'</small></button><button class="drill-status '+(off?'off':'')+'" data-action="trainavail:'+escape(p.id)+'" title="'+(off?'Marcar disponible':'Marcar no disponible')+'" aria-label="'+(off?'Habilitar ':'Marcar no disponible a ')+escape(p.name)+'">'+(off?'↺':'−')+'</button><button class="candidate-toggle '+(on?'selected':'')+'" data-action="trainplayer:'+escape(p.id)+'" aria-label="'+(on?'Quitar de cancha a ':'Añadir a cancha a ')+escape(p.name)+'" '+(off?'disabled':'')+'>'+(on?'✓':'+')+'</button></div>';
 }).join('')+imported.map(t=>'<div class="drill-roster-row on-field"><div><b>'+escape(t.fullName||t.name)+'</b><small>Ficha guardada · fuera de tu lista actual</small></div>'+btn('Quitar','trainremove:'+t.id,'secondary small')+'</div>').join('')+(!state.squad.length&&!imported.length?'<div class="candidate-empty"><b>No hay convocados</b><p class="note">Cargá una lista para usar jugadores reales.</p>'+btn('Ir a convocatoria','nav:squad','primary small')+'</div>':'')+(!list.length&&state.squad.length?'<p class="note" style="padding:10px">No hay coincidencias.</p>':'');
}
function drillCounters(d){let n=d.tokens.filter(t=>t.kind==='player').length,r=d.tokens.filter(t=>t.kind==='rival').length,c=d.tokens.filter(t=>t.kind==='neutral').length;
 const names=drillPresetColorNames[d.type],gaps=d.tokens.filter(t=>t.kind==='vacant').length;
 if(names){const groups=Object.entries(names).map(([color,label])=>'<span class="drill-preset-count"><i style="--swatch:'+drillColors[color].hex+'"></i>'+label+' '+d.tokens.filter(t=>['player','vacant','rival','neutral'].includes(t.kind)&&t.color===color).length+'</span>').join('');
 return groups+'<span>'+n+' convocados'+(gaps?' · '+gaps+' vacantes':'')+'</span><span>'+d.length+' × '+d.width+' m</span>'}
 return '<span>'+n+' Argentina</span><span>'+r+' rivales</span><span>'+c+' comodines</span><span>'+d.length+' × '+d.width+' m</span>'}
function drillDetails(d){
 return '<div class="drill-details">'+(drillPresetTypes.includes(d.type)?'<div class="drill-wide">'+btn('Abrir con convocatoria actual','trainnew:'+d.type,'secondary small')+'</div>':'')+
 '<label>Día respecto al partido<select data-drill-field="day">'+drillDays.map(n=>'<option value="'+n+'" '+(d.day===n?'selected':'')+'>'+drillDayText(n)+'</option>').join('')+'</select></label>'+
 '<label>Fecha (opcional)<input type="date" data-drill-field="date" value="'+escape(d.date||'')+'" placeholder="'+escape(drillDateText(d))+'"></label>'+
 '<label>Espacio<select data-drill-field="shape">'+Object.entries(drillShapes).map(([id,t])=>'<option value="'+id+'" '+(d.shape===id?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
 '<label>Largo (m)<input type="number" min="5" max="120" data-drill-field="length" value="'+d.length+'"></label>'+
 '<label>Ancho (m)<input type="number" min="5" max="90" data-drill-field="width" value="'+d.width+'"></label>'+
 '<label>Minutos por serie<input type="number" min="1" max="120" data-drill-field="minutes" value="'+d.minutes+'"></label>'+
 '<label>Series<input type="number" min="1" max="20" data-drill-field="series" value="'+d.series+'"></label>'+
 '<label>Pausa (segundos)<input type="number" min="0" max="600" data-drill-field="rest" value="'+d.rest+'"></label>'+
 '<label class="drill-wide">Objetivos / relaciones a buscar<textarea data-drill-field="objective" maxlength="2000" rows="3" placeholder="Ej.: Enzo y Alexis, reconocer juntos el espacio después de superar la primera línea.">'+escape(d.objective)+'</textarea></label>'+
 '<label class="drill-wide">Consignas y reglas de la tarea<textarea data-drill-field="rules" maxlength="2000" rows="3" placeholder="Ej.: tras pérdida, recuperar juntos; cambiar de equipo al recuperar.">'+escape(d.rules)+'</textarea></label>'+
 '<label class="drill-wide">Observaciones / evaluación<textarea data-drill-field="notes" maxlength="2000" rows="3" placeholder="Qué observar y cómo adaptar la tarea.">'+escape(d.notes)+'</textarea></label></div>';
}
function drillShift(date,offset){const time=Date.parse(date+'T12:00:00Z');return Number.isFinite(time)?new Date(time+offset*864e5).toISOString().slice(0,10):''}
function drillDistance(date,anchor){return Math.round((Date.parse(date+'T12:00:00Z')-Date.parse(anchor+'T12:00:00Z'))/864e5)}
function marchTrainingDays(){
 const fixtures=drillFixtures().filter(f=>['mar-1','mar-2'].includes(f.slot)&&f.date).sort((a,b)=>a.date.localeCompare(b.date)||a.slot.localeCompare(b.slot));
 if(fixtures.length!==2)return [];
 const days=[];
 for(let i=0;i<9;i++){const date=drillShift('2027-03-22',i),f=fixtures.find(x=>date<=x.date)||fixtures.at(-1),day=drillDistance(date,f.date);days.push({date,day,fixture:f.key,match:day===0,rival:f.rival,provisional:f.provisional,matchNumber:fixtures.indexOf(f)+1})}
 return days;
}
function selectTrainingDate(date){
 const item=marchTrainingDays().find(x=>x.date===date);if(!item)return;
 const u=drillState();u.fixture=item.fixture;u.day=item.day;u.active='';u.marchV1=true;drillSelection='';drillSearch='';save();render();
}
function drillCalendar(f,u){
 const timeline=marchTrainingDays(),march=timeline.length&&['mar-1','mar-2'].includes(f.slot);
 const selector='<label>Partido<select id="drill-fixture">'+drillFixtures().map(q=>'<option value="'+escape(q.key)+'" '+(q.key===f.key?'selected':'')+'>'+escape(q.label)+'</option>').join('')+'</select></label>';
 if(march){
  const fixtures=drillFixtures().filter(q=>['mar-1','mar-2'].includes(q.slot)).sort((a,b)=>a.date.localeCompare(b.date)),tentative=fixtures.some(q=>q.provisional);
  const active=timeline.find(t=>t.fixture===f.key&&t.day===u.day);
  return '<section class="card drill-calendar"><div class="drill-context"><div><h2>Concentración · 22–30 marzo</h2><p class="note">Primer entrenamiento: lunes 22/03 · 2 partidos'+(tentative?' · Fechas de partido de planificación, no confirmadas':'')+'</p></div>'+selector+'</div><div class="march-match-plan">'+fixtures.map((q,i)=>'<div><b>Partido '+(i+1)+' · '+escape(q.rival)+'</b><span>'+escape(weekDate(q.date))+(q.provisional?' · Tentativo':'')+'</span></div>').join('')+' '+btn('Editar fechas','nav:competition','secondary small')+'</div><div class="drill-days march-days">'+timeline.map(t=>{const n=state.trainings.filter(q=>q.fixture===t.fixture&&q.day===t.day).length;return '<button class="drill-day '+(t===active?'active ':'')+(t.match?'matchday':'')+'" data-action="traindate:'+t.date+'" aria-pressed="'+(t===active)+'"><small>'+escape(t.date.slice(8,10)+'/'+t.date.slice(5,7))+'</small><b>'+drillDayText(t.day)+'</b><span>'+(t.match?'Partido '+t.matchNumber:n+' '+(n===1?'tarea':'tareas'))+'</span></button>'}).join('')+'</div>'+(!active?'<p class="note">Ejercicio fuera de las fechas de la concentración. Seleccioná un día del calendario para volver.</p>':'')+'</section>';
 }
 return '<section class="card drill-calendar"><div class="drill-context"><div><h2>Microciclo · '+escape(f.rival)+'</h2><p class="note">'+escape(f.date?'Partido: '+weekDate(f.date):'Día del partido pendiente de confirmación')+'</p></div>'+selector+'</div><div class="drill-days">'+[-7,-6,-5,-4,-3,-2,-1,0,1].map(day=>{const n=state.trainings.filter(q=>q.fixture===f.key&&q.day===day).length,date=drillDate({fixture:f.key,date:'',day});return '<button class="drill-day '+(day===u.day?'active ':'')+(day===0?'matchday':'')+'" data-action="trainday:'+day+'" aria-pressed="'+(day===u.day)+'"><b>'+drillDayText(day)+'</b><small>'+(date?date.slice(8,10)+'/'+date.slice(5,7):day===0?'Partido':'')+'</small><span>'+n+' '+(n===1?'tarea':'tareas')+'</span></button>'}).join('')+'</div></section>';
}

// One tab per preset, regardless of how many saved versions exist on the selected day.
function drillVersionLabel(q,i){const base=drillTypes[q.type]?.label;return 'Versión '+(i+1)+(q.title&&q.title!==base?' · '+q.title:'')}
function drillExerciseNav(list,d){
 const presetTabs=drillPresetTypes.map(type=>{
  const records=list.filter(q=>q.type===type),existing=records.find(q=>q.id===d?.id)||records.at(-1);
  const active=d?.type===type;
  return btn(drillTypes[type].label,existing?'trainselect:'+escape(existing.id):'trainnew:'+type,(active?'primary':'secondary')+' drill-preset','aria-pressed="'+active+'"');
 }).join('');
 const custom=list.filter(q=>!drillPresetTypes.includes(q.type));
 const versions=d&&drillPresetTypes.includes(d.type)?list.filter(q=>q.type===d.type):[];
 const options=(records,placeholder='',variant=false)=>(placeholder?'<option value="" disabled '+(!records.some(q=>q.id===d?.id)?'selected':'')+'>'+placeholder+'</option>':'')+records.map((q,i)=>'<option value="'+escape(q.id)+'" '+(q.id===d?.id?'selected id="drill-active-exercise-title"':'')+'>'+escape(variant?drillVersionLabel(q,i):(q.title||'Entrenamiento')+(records.length>1?' · '+(i+1):''))+'</option>').join('');
 const ownExercises=custom.length===1?btn('<span'+(custom[0].id===d?.id?' id="drill-active-exercise-title"':'')+'>'+escape(custom[0].title||'Entrenamiento')+'</span>','trainselect:'+escape(custom[0].id),(d?.id===custom[0].id?'primary':'secondary')+' drill-preset drill-custom-tab','aria-pressed="'+(d?.id===custom[0].id)+'"'):custom.length>1?'<select id="drill-custom-select" class="drill-exercise-select" aria-label="Entrenamientos propios">'+options(custom,'Entrenamientos propios')+'</select>':'';
 const versionPicker=versions.length>1?'<select id="drill-version-select" class="drill-exercise-select" aria-label="Versiones del ejercicio">'+options(versions,'',true)+'</select>':'';
 return '<div class="drill-exercises"><div class="drill-presets drill-unified-presets">'+btn('Diseñar entrenamiento','trainnew:libre','drill-preset drill-design')+presetTabs+ownExercises+versionPicker+'</div></div>';
}
function trainingView(){
 const u=drillState(),f=drillFixture();let d=activeDrill();
 if(!d&&!state.trainingDefaultV1&&state.squad.length&&state.trainings.length<180){d=drillMakeRecord('nineplus4',u,f);state.trainings.push(d);state.trainingDefaultV1=true;drillActivateRecord(d,u)}
 const list=state.trainings.filter(q=>q.fixture===f.key&&q.day===u.day);
 markContext(d);const previousDetails=$('#drill-details-panel'),detailsOpen=!!(d&&previousDetails?.open&&previousDetails.dataset.drillId===d.id);
 return '<div id="training-context">'+top('Entrenamiento','',btn('Abrir compartido','trainimportmodal','secondary'))+'<div class="training-calendar-wrap" data-mobile-calendar="'+mobileCalendarOpen+'"><button type="button" class="mobile-calendar-toggle btn secondary" data-action="mobilecalendar" aria-expanded="'+mobileCalendarOpen+'"><span>Calendario · '+escape(drillDayText(u.day))+'</span><span aria-hidden="true">'+(mobileCalendarOpen?'−':'+')+'</span></button>'+drillCalendar(f,u)+'</div></div>'+
 '<div id="training-focus" class="training-focus'+(drillExpanded?' expanded':'')+(drillRosterOpen?' roster-open':'')+'"><div class="training-focus-top">'+drillExerciseNav(list,d)+drillViewControls(!!d)+(d?'<div class="mobile-training-shortcuts">'+btn('Convocados ↓','mobiletrainroster','secondary small')+'</div>':'')+'</div>'+
 (!d?'<section class="card drill-board-card drill-preview">'+drillBoard({shape:'full',length:105,width:68,tokens:drillPresetTokens('nineplus4',state.squad.filter(id=>player(id)&&!reportedOut(player(id))).map(player)),marks:[]},true)+'</section></div>':
 '<div class="drill-workbench"><section class="card drill-board-card"><div class="squad-map-header"><div><input class="drill-title-input" aria-label="Nombre del entrenamiento" maxlength="80" data-drill-field="title" value="'+escape(d.title)+'"><p class="note">'+drillDayText(d.day)+' · '+escape(drillDateText(d))+'</p></div><div class="row-actions">'+(d.shape!=='full'||d.length!==105||d.width!==68?btn('Cancha completa','trainfull','secondary small'):'')+btn('Duplicar','trainduplicate','secondary small')+btn('Quitar','traindelete','secondary small')+'</div></div><div id="drill-drawing-tools">'+drillDrawingToolbar(d)+'</div><div id="drill-tools">'+drillPalette(d)+'</div><div class="touch-board-hint training-touch-hint">Arrastrá jugadores, pelota y material con el dedo.</div><div id="drill-board-host">'+drillBoard(d)+'</div><div class="drill-counts" id="drill-counts">'+drillCounters(d)+'</div><div class="drill-add-tools">'+btn('+ Rival','trainmarker:rival:1','secondary small')+btn('+ 5 rivales','trainmarker:rival:5','secondary small')+btn('+ Comodín','trainmarker:neutral:1','secondary small')+'<details class="drill-more-equipment"><summary>Más material</summary><div class="row-actions">'+btn('+ Cono','trainmarker:cone:1','secondary small')+btn('+ Pica','trainmarker:pica:1','secondary small')+btn('+ Línea','trainquickline','secondary small')+btn('+ Arco','trainmarker:goal:1','secondary small')+btn('+ Mini-arco','trainmarker:miniGoal:1','secondary small')+'</div></details></div><div class="drill-board-foot"><div class="row-actions">'+btn('Compartir imagen','trainimage','whatsapp small')+btn('Descargar JPG','trainjpg','secondary small')+btn('Copiar enlace','trainshare','secondary small')+btn('JSON','trainjson','secondary small')+'</div></div></section>'+
 '<section class="card drill-roster-card"><div class="candidate-header"><div class="candidate-heading"><div><h2>Convocados</h2></div>'+btn('↑ Pizarra','mobiletrainboard','secondary small mobile-training-back')+btn('Añadir disponibles','trainall','secondary small')+'</div><label class="candidate-search"><span aria-hidden="true">⌕</span><input type="search" id="drill-search" placeholder="Buscar convocado" value="'+escape(drillSearch)+'" aria-label="Buscar convocado para entrenar"></label><p class="note">+ Añadir · ✓ Quitar · − No disponible</p></div><div class="candidate-scroll" id="drill-roster">'+drillRoster(d)+'</div></section></div></div>'+
 '<details class="card pad drill-detail-card" id="drill-details-panel" data-drill-id="'+escape(d.id)+'" '+(detailsOpen?'open':'')+'><summary>Detalles del entrenamiento</summary>'+drillDetails(d)+'</details>');
}
function drillRefresh(){const d=activeDrill();markContext(d);if(page!=='training'||!d||!$('#drill-board-host'))return render();const r=$('#drill-roster'),scroll=r.scrollTop||0;$('#drill-board-host').innerHTML=drillBoard(d);$('#drill-drawing-tools').innerHTML=drillDrawingToolbar(d);$('#drill-tools').innerHTML=drillPalette(d);$('#drill-counts').innerHTML=drillCounters(d);r.innerHTML=drillRoster(d);r.scrollTop=scroll;}
function drillFullPitch(){const d=activeDrill();if(!d)return false;d.shape='full';d.length=105;d.width=68;save();render();return true}
function drillField(key,value){
 const d=activeDrill();if(!d)return false;
 if(['title','objective','rules','notes'].includes(key)){d[key]=String(value).slice(0,key==='title'?80:2000);save();if(key==='title'&&$('#drill-active-exercise-title')){const el=$('#drill-active-exercise-title');el.textContent=el.parentElement.id==='drill-version-select'?drillVersionLabel(d,el.index):(d.title||'Entrenamiento')+(el.tagName==='OPTION'?' · '+el.index:'')}return true}
 if(key==='day'){let n=Number(value);if(!drillDays.includes(n))return false;d.day=n;drillState().day=n;drillState().active=d.id}
 else if(key==='date'){if(value&&!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;d.date=value}
 else if(key==='shape'){if(!Object.hasOwn(drillShapes,value))return false;d.shape=value}
 else if(key==='type'){if(!Object.hasOwn(drillTypes,value))return false;d.type=value}
 else if(['length','width','minutes','series','rest'].includes(key)){const limits={length:[5,120],width:[5,90],minutes:[1,120],series:[1,20],rest:[0,600]},n=Number(value);if(!Number.isFinite(n))return false;d[key]=Math.round(clamp(n,...limits[key]))}
 else return false;
 save();render();return true;
}
function cleanDrill(d){
 const str=(x,n)=>typeof x==='string'?x.slice(0,n):'',safeId=x=>typeof x==='string'&&/^[\p{L}\p{N}_-]{1,120}$/u.test(x),num=(x,min,max,def)=>Number.isFinite(Number(x))?Math.round(clamp(Number(x),min,max)):def;
 if(!d||typeof d!=='object'||!safeId(d.id)||!Object.hasOwn(drillTypes,d.type)||!Array.isArray(d.tokens)||d.tokens.length>85)return null;
 const ids=new Set(),ps=new Set(),tokens=[];
 for(const t of d.tokens){if(!t||!safeId(t.id)||ids.has(t.id)||!drillKinds.includes(t.kind)||!Object.hasOwn(drillColors,t.color)||!Number.isFinite(t.x)||!Number.isFinite(t.y)||t.x<3||t.x>97||t.y<5||t.y>94)continue;if(t.kind==='player'&&(!safeId(t.player)||ps.has(t.player)||!str(t.fullName||t.name,80)))continue;ids.add(t.id);if(t.kind==='player')ps.add(t.player);tokens.push({id:t.id,kind:t.kind,player:t.kind==='player'?t.player:'',name:t.kind==='player'?str(t.name,80):'',fullName:t.kind==='player'?str(t.fullName||t.name,80):'',x:t.x,y:t.y,color:t.color,...(drillPresetRoles.includes(t.slotRole)?{slotRole:t.slotRole}:{}),...(drillIsGoal(t.kind)?{angle:drillGoalAngle(t.angle)}:{})})}
 return {id:d.id,fixture:str(d.fixture,120)||drillFixtureId(upcoming()),rival:str(d.rival,100)||'Plan general',day:drillDays.includes(d.day)?d.day:-3,date:/^\d{4}-\d{2}-\d{2}$/.test(d.date||'')?d.date:'',title:str(d.title,80)||'Ejercicio',type:d.type,shape:Object.hasOwn(drillShapes,d.shape)?d.shape:'rect',length:num(d.length,5,120,18),width:num(d.width,5,90,18),minutes:num(d.minutes,1,120,12),series:num(d.series,1,20,3),rest:num(d.rest,0,600,60),objective:str(d.objective,2000),rules:str(d.rules,2000),notes:str(d.notes,2000),tokens,marks:cleanDrillMarks(d.marks),unavailable:Array.isArray(d.unavailable)?[...new Set(d.unavailable.filter(safeId))].slice(0,30):[],presetKey:/^v1-[0-9a-f]{1,8}$/.test(d.presetKey||'')?d.presetKey:''}
}
function drillPayload(d){return {format:'argentina2030-training-v1',team:'ARG',author:state.manager,exercise:{...d,date:drillDate(d)||d.date||''}}}
async function drillShare(){const d=activeDrill();if(!d)return;if(typeof location==='undefined'||!/^https?:$/.test(location.protocol))return notify('Abrí la versión online para compartir el enlace. Podés descargar JSON.');try{let url=new URL(location.href);const payload=drillPayload(d),packed=await packList(payload);if(packed.length>30002||new TextEncoder().encode(JSON.stringify(payload)).length>100000)return notify('Este ejercicio es grande. Compartí el archivo JSON o PNG.');url.hash='entrenamiento='+packed;await clipboardCopy(url.href)}catch{notify('No se pudo crear el enlace. Descargá el JSON.')}}
function drillJSON(){const d=activeDrill();if(d)saveFile('entrenamiento-'+slugify(d.title||'ejercicio')+'.json',JSON.stringify(drillPayload(d),null,2),'application/json')}
function drillImportModal(){modal('Abrir ejercicio compartido','<p class="note">Pegá un enlace de entrenamiento o el contenido de un JSON compartido. Primero verás una vista previa.</p><textarea id="drill-import" rows="5" class="share-code" placeholder="Enlace o JSON"></textarea>'+btn('Abrir ejercicio','trainimport','primary block'),true)}
async function drillImport(){try{const raw=$('#drill-import').value.trim();let data=raw.startsWith('{')?JSON.parse(raw):JSON.parse(await unpackList(new URL(raw).hash.replace(/^#entrenamiento=/,'')));if(!openDrillPayload(data))throw Error()}catch{notify('No se pudo abrir ese ejercicio. Revisá el enlace o JSON.')}}
function openDrillPayload(data){
 const d=data?.format==='argentina2030-training-v1'&&data.team==='ARG'?cleanDrill(data.exercise):null;if(!d)return false;receivedDrill=d;go('training');modal('Ejercicio compartido','<p class="note">'+escape(typeof data.author==='string'?data.author.slice(0,80):'Integrante')+' · '+escape(d.rival)+' · '+drillDayText(d.day)+'</p><h2>'+escape(d.title)+'</h2>'+drillBoard(d,true)+'<div class="drill-counts">'+drillCounters(d)+'</div><p><b>'+d.series+' × '+d.minutes+' min</b> · pausa '+d.rest+' s</p>'+ (d.objective?'<p><b>Objetivos</b> '+escape(d.objective)+'</p>':'')+(d.rules?'<p><b>Consignas</b> '+escape(d.rules)+'</p>':'')+(d.notes?'<p><b>Observaciones</b> '+escape(d.notes)+'</p>':'')+'<div class="row-actions">'+btn('Guardar copia editable','trainadopt','primary')+btn('Cerrar','close','secondary')+'</div>',true);return true;
}
function drillAdopt(){if(!receivedDrill)return;drillState();if(state.trainings.length>=180)return notify('Alcanzaste el límite de ejercicios.');const d=JSON.parse(JSON.stringify(receivedDrill));d.id=drillId();state.trainings.push(d);receivedDrill=null;closeModal();drillSelect(d.id);notify('Copia guardada. No se modificó tu convocatoria.')}
async function receiveDrillLink(){if(typeof location==='undefined'||!location.hash.startsWith('#entrenamiento='))return;try{const raw=await unpackList(location.hash.slice('#entrenamiento='.length));if(!openDrillPayload(JSON.parse(raw)))throw Error();try{history.replaceState(null,'',location.pathname+location.search)}catch{}}catch{notify('No se pudo abrir ese ejercicio compartido.')}}
function drawDrillEquipmentPNG(g,t,x,y){
 const color=(drillColors[t.color]||drillColors.amarillo).hex;
 g.save();g.translate(x,y);g.fillStyle=color;g.strokeStyle='#ffffffbb';g.lineWidth=1.3;
 if(t.kind==='cone'){
  g.beginPath();g.moveTo(0,-13);g.lineTo(10,9);g.lineTo(-10,9);g.closePath();g.fill();g.stroke();
  g.fillStyle='#ffffff65';g.fillRect(-7,3,14,2);
 }else{
  g.fillStyle='#1e382b';g.beginPath();g.ellipse(0,10,6,3,0,0,Math.PI*2);g.fill();
  g.strokeStyle='#ffffffcc';g.lineCap='round';g.lineWidth=6;g.beginPath();g.moveTo(0,10);g.lineTo(0,-15);g.stroke();
  g.strokeStyle=color;g.lineWidth=4;g.beginPath();g.moveTo(0,10);g.lineTo(0,-15);g.stroke();
 }
 g.restore();
}
function drawDrillGoalPNG(g,t,x,y,ph,fieldWidth){
 const big=t.kind==='goal',mouth=clamp(ph*(big?7.32:3)/fieldWidth,big?34:18,big?100:50),depth=mouth*.44;
 const color=(drillColors[t.color]||drillColors.blanco).hex;
 g.save();g.translate(x,y);g.rotate(drillGoalAngle(t.angle)*Math.PI/180);
 g.fillStyle='#203b2b7a';g.fillRect(-depth/2,-mouth/2,depth,mouth);g.strokeStyle=color;g.lineWidth=1;
 g.globalAlpha=.5;
 for(let i=1;i<4;i++){const xx=-depth/2+depth*i/4;g.beginPath();g.moveTo(xx,-mouth/2);g.lineTo(xx,mouth/2);g.stroke()}
 for(let i=1;i<Math.ceil(mouth/8);i++){const yy=-mouth/2+i*8;g.beginPath();g.moveTo(-depth/2,yy);g.lineTo(depth/2,yy);g.stroke()}
 g.globalAlpha=1;g.lineWidth=2;g.strokeRect(-depth/2,-mouth/2,depth,mouth);g.lineWidth=4;g.beginPath();g.moveTo(depth/2,-mouth/2);g.lineTo(depth/2,mouth/2);g.stroke();g.restore();
}
function drillPNG(mode='png',exercise=null){const d=exercise||activeDrill();if(!d)return;try{
 let c=document.createElement('canvas'),vertical=drillPitchVertical,ratio=drawRatio(d),pw=Math.min(1400,Math.round(750*ratio)),ph=Math.round(pw/ratio),sw=vertical?ph:pw,sh=vertical?pw:ph;c.width=sw+50;c.height=sh+145;let g=c.getContext('2d');g.fillStyle='#132f43';g.fillRect(0,0,c.width,c.height);g.fillStyle='#fff';g.font='bold 27px Arial';g.fillText(d.title.slice(0,65),24,35,sw);g.font='16px Arial';g.fillText(d.rival+' · '+drillDayText(d.day)+' · '+drillDateText(d)+' · '+d.length+' × '+d.width+' m',24,61,sw);
 const ox=25,oy=80;g.save();if(vertical){g.translate(ox,oy+pw);g.rotate(-Math.PI/2);g.translate(-ox,-oy)}g.fillStyle='#557739';g.fillRect(ox,oy,pw,ph);for(let i=0;i<10;i++){g.fillStyle=i%2?'#65823f':'#58783b';g.fillRect(ox+i*pw/10,oy,pw/10,ph)}g.strokeStyle='#eff4d5a0';g.lineWidth=2;g.strokeRect(ox+8,oy+8,pw-16,ph-16);
 const line=(x1,y1,x2,y2)=>{g.beginPath();g.moveTo(ox+x1*pw,oy+y1*ph);g.lineTo(ox+x2*pw,oy+y2*ph);g.stroke()};if(d.shape==='full'){line(.5,.01,.5,.99);g.beginPath();g.arc(ox+pw/2,oy+ph/2,Math.min(pw,ph)*.12,0,Math.PI*2);g.stroke();g.strokeRect(ox+8,oy+ph*.21,pw*.157,ph*.58);g.strokeRect(ox+pw*.843-8,oy+ph*.21,pw*.157,ph*.58);g.strokeRect(ox+8,oy+ph*.365,pw*.052,ph*.27);g.strokeRect(ox+pw*.948-8,oy+ph*.365,pw*.052,ph*.27);g.strokeRect(ox-4,oy+ph*.445,12,ph*.11);g.strokeRect(ox+pw-8,oy+ph*.445,12,ph*.11);g.fillStyle='#eff4d5';for(const x of [.105,.895]){g.beginPath();g.arc(ox+x*pw,oy+ph*.5,2.5,0,Math.PI*2);g.fill()}}
 if(d.shape==='half'){g.strokeRect(ox+pw*.83-8,oy+ph*.23,pw*.17,ph*.54);g.beginPath();g.arc(ox+pw*.01,oy+ph*.5,Math.min(pw,ph)*.14,-Math.PI/2,Math.PI/2);g.stroke()}
 if(['zones','grid'].includes(d.shape)){line(1/3,.01,1/3,.99);line(2/3,.01,2/3,.99);if(d.shape==='grid')line(.01,.5,.99,.5)}
 drawDrillMarksPNG(g,d,ox,oy,pw,ph,vertical);g.restore();
 for(let t of d.tokens){const q=drillViewPoint(t,vertical);let x=ox+q.x/100*sw,y=oy+q.y/100*sh;if(t.kind==='ball'){g.fillStyle='#fff';g.strokeStyle='#24352d';g.lineWidth=1.3;g.beginPath();g.arc(x,y,8,0,Math.PI*2);g.fill();g.stroke();g.fillStyle='#26352f';g.beginPath();for(let k=0;k<5;k++){const a=-Math.PI/2+k*Math.PI*2/5;g.lineTo(x+3.5*Math.cos(a),y+3.5*Math.sin(a))}g.closePath();g.fill();continue}if(drillIsGoal(t.kind)){drawDrillGoalPNG(g,{...t,angle:drillViewAngle(drillGoalAngle(t.angle),vertical)},x,y,ph,d.width);continue}if(t.kind==='cone'||t.kind==='pica'){drawDrillEquipmentPNG(g,t,x,y);continue}g.fillStyle=(drillColors[t.color]||drillColors.celeste).hex;g.beginPath();g.arc(x,y,t.kind==='ball'?7:['doble','presion'].includes(d.type)?10:12,0,Math.PI*2);if(t.kind!=='vacant')g.fill();g.strokeStyle=t.kind==='vacant'?g.fillStyle:'#fff9';g.lineWidth=t.kind==='vacant'?2:1.2;if(t.kind==='vacant')g.setLineDash([4,3]);g.stroke();g.setLineDash([]);if(t.kind==='player'||t.kind==='vacant'){const yy=['doble','presion'].includes(d.type)?(q.y>88||(t.color==='celeste'&&q.y>8)?y-16:y+25):y+27;g.font=['doble','presion'].includes(d.type)?'bold 14px Arial':'bold 15px Arial';g.textAlign='center';g.fillStyle='#ffffff';g.strokeStyle='#1b3227';g.lineWidth=3;g.strokeText(t.kind==='vacant'?t.slotRole||'+':t.name,x,yy);g.fillText(t.kind==='vacant'?t.slotRole||'+':t.name,x,yy);g.textAlign='left'}}g.fillStyle='#eaf2f6';g.font='16px Arial';const legend=drillPresetColorNames[d.type];g.fillText(legend?Object.entries(legend).map(([color,label])=>label+' ('+drillColors[color].label+') '+d.tokens.filter(t=>['player','vacant','neutral','rival'].includes(t.kind)&&t.color===color).length).join(' · ')+(d.type==='doble'?(vertical?' · ↑ Ataque':' · Ataque →'):''):d.series+' × '+d.minutes+' min · pausa '+d.rest+' s · '+d.tokens.filter(t=>t.kind==='player').length+' jugadores · '+d.tokens.filter(t=>t.kind==='rival').length+' rivales',25,c.height-31,sw);if(mode==='share'||mode==='jpg'){window.ARG_IMAGE_EXPORT.deliver(c,'entrenamiento-'+slugify(d.title||'ejercicio')+'.jpg',mode==='share',notify).catch(()=>notify('No se pudo crear la imagen.'));return}c.toBlob(blob=>{if(!blob)return notify('No se pudo crear la imagen.');saveFile('entrenamiento-'+slugify(d.title||'ejercicio')+'.png',blob,'image/png')},'image/png')
 }catch{notify('No se pudo exportar la imagen.')}}
// Selección, arrastre y teclado. No se usan los slots de las pizarras de partido.
document.addEventListener('pointerdown',e=>{if(page!=='training'||drillDrag||e.isPrimary===false||(e.pointerType==='mouse'&&e.button!==0))return;const board=e.target.closest?.('#drill-board-host .drill-board');if(board&&startDrillDrawing(e,board))return;let el=e.target.closest?.('[data-drill-token]')||nearestTouchToken(e,board,'[data-drill-token]');if(!el)return;let t=activeDrill()?.tokens.find(q=>q.id===el.dataset.drillToken);if(!t)return;const pitch=el.closest('.drill-board'),rect=pitch.getBoundingClientRect(),vertical=drillBoardVertical(pitch);drillSelection=t.id;drillMarkSelection='';drillDrawTool='select';drillDrag={el,id:t.id,pointer:e.pointerId,rect,vertical,x:e.clientX,y:e.clientY,start:{x:t.x,y:t.y},moved:false};if(e.pointerType==='touch')e.preventDefault();el.setPointerCapture?.(e.pointerId)});
document.addEventListener('pointermove',e=>{if(updateDrillDrawing(e))return;let v=drillDrag;if(!v||v.pointer!==e.pointerId)return;if(!v.moved&&Math.hypot(e.clientX-v.x,e.clientY-v.y)<4)return;v.moved=true;e.preventDefault();const delta=drillViewDelta((e.clientX-v.x)/v.rect.width*100,(e.clientY-v.y)/v.rect.height*100,v.vertical);v.next={x:clamp(v.start.x+delta.x,3,97),y:clamp(v.start.y+delta.y,5,94)};const q=drillViewPoint(v.next,v.vertical);v.el.style.left=q.x+'%';v.el.style.top=q.y+'%';v.el.classList.add('dragging')},{passive:false});
function endDrillDrag(e){const cancel=e.type==='pointercancel'||e.type==='lostpointercapture';if(endDrillDrawing(e,cancel))return;const v=drillDrag;if(!v||v.pointer!==e.pointerId)return;drillDrag=null;if(cancel){drillRefresh();return}if(v.moved&&v.next){drillMove(v.id,v.next.x,v.next.y);drillSkipClick=v.el;setTimeout(()=>{if(drillSkipClick===v.el)drillSkipClick=null},400);drillRefresh()}else{drillSelection=v.id;drillRefresh()}}
document.addEventListener('pointerup',endDrillDrag);document.addEventListener('pointercancel',endDrillDrag);document.addEventListener('lostpointercapture',endDrillDrag);
document.addEventListener('click',e=>{if(skipDrawClick&&e.target.closest?.('#drill-board-host')){e.stopImmediatePropagation();e.preventDefault();skipDrawClick=false;return}if(drillSkipClick&&drillSkipClick.contains(e.target)){e.stopImmediatePropagation();e.preventDefault();drillSkipClick=null;return}let el=e.target.closest?.('[data-drill-token]');if(el&&page==='training'){drillSelection=el.dataset.drillToken;drillMarkSelection='';drillDrawTool='select';drillRefresh()}},true);
document.addEventListener('keydown',e=>{if(page==='training'){const target=e.target.closest?.('[data-drill-mark]');if(target&&['Enter',' '].includes(e.key)){e.preventDefault();selectDrawMark(target.dataset.drillMark);drillRefresh();return}if(handleDrawKeys(e))return}let el=e.target.closest?.('[data-drill-token]');if(!el||page!=='training')return;let d=activeDrill(),t=d?.tokens.find(q=>q.id===el.dataset.drillToken);if(!t)return;if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();drillRemove(t.id);return}if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();drillSelection=t.id;const step=e.shiftKey?5:1.5,vertical=drillBoardVertical(el.closest('.drill-board')),delta=drillViewDelta(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0,e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0,vertical);if(drillMove(t.id,t.x+delta.x,t.y+delta.y)){const q=drillViewPoint(t,vertical);el.style.left=q.x+'%';el.style.top=q.y+'%';el.classList.add('selected');$('#drill-tools').innerHTML=drillPalette(d)}});
document.addEventListener('input',e=>{if(page!=='training')return;if(e.target.id==='drill-search'){drillSearch=e.target.value;$('#drill-roster').innerHTML=drillRoster(activeDrill());return}let k=e.target.dataset.drillField;if(['title','objective','rules','notes'].includes(k))drillField(k,e.target.value)});
document.addEventListener('input',e=>{if(page!=='training'||e.target.dataset.drillMarkField!=='text')return;const d=activeDrill();if(!d)return;const m=activeMark(d),target=m||drillDrawStyle;const v=e.target.value.slice(0,240);if(v===target.text)return;if(m&&!e.target.dataset.markEditing){rememberMarks(d);e.target.dataset.markEditing='1';$('#drill-drawing-tools').innerHTML=drillDrawingToolbar(d)}target.text=v;if(m){save();const board=$('#drill-board-host .drill-board');if(board)refreshDrawPreview(board,d)}});
document.addEventListener('change',e=>{if(page!=='training')return;if(e.target.dataset.drillMarkField){if(e.target.dataset.drillMarkField==='text'){delete e.target.dataset.markEditing;return}setDrillMarkField(e.target.dataset.drillMarkField,e.target.type==='checkbox'?e.target.checked:e.target.value);return}if(e.target.id==='drill-custom-select'||e.target.id==='drill-version-select'){if(e.target.value)drillSelect(e.target.value);return}if(e.target.id==='drill-fixture'){const u=drillState();u.fixture=e.target.value;const first=marchTrainingDays().find(t=>t.fixture===u.fixture);if(first)u.day=first.day;u.active='';drillSelection='';drillSearch='';save();render();return}let k=e.target.dataset.drillField;if(k&&!['title','objective','rules','notes'].includes(k))drillField(k,e.target.value);});
window.addEventListener('hashchange',receiveDrillLink);
document.addEventListener('fullscreenchange',drillFullscreenChanged);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drillExpanded&&$('#modal')?.hidden){e.preventDefault();e.stopImmediatePropagation();closeDrillFullscreen()}},true);

function render(){const squadScroll=page==='squad'?$('#player-table')?.scrollTop||0:0;const drillScroll=page==='training'?$('.drill-presets')?.scrollLeft||0:0,dayScroll=page==='training'?$('.drill-days')?.scrollLeft||0:0;const views={home:homeView,squad:squadView,tactics:tacticsView,match:matchView,competition:competitionView,history:historyView,minutes:minutesView,weekly:weeklyMinutesView,scouting:scoutingView,news:newsView,iglu:igluView,share:squadShareView,rival:rivalView,training:trainingView,copa:copaView};$('#view').innerHTML=(['copa','scouting','iglu','share','news','rival','tactics','squad','training','minutes','weekly','history'].includes(page)||state.cycle===0&&['home','competition'].includes(page))?views[page]():loc(views[page]());if(page==='squad'&&$('#player-table'))$('#player-table').scrollTop=squadScroll;if(page==='tactics')mountSetPieces();if(page==='training'){if($('.drill-presets'))$('.drill-presets').scrollLeft=drillScroll;if($('.drill-days'))$('.drill-days').scrollLeft=dayScroll}updateShell();updateMobileNavigation();document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',(b.dataset.page===page||page==='copa'&&b.dataset.page===copaOrigin||b.dataset.page==='iglu'&&page==='share'||b.dataset.page==='follow'&&followPages.includes(page))));$('#nav-count').textContent=state.squad.length+'/'+MAX_SQUAD;$('#manager-name').textContent=state.manager;$('.manager .avatar').textContent=initials(state.manager);save()}
function go(p){if(typeof pauseSimulation==='function'&&p!=='match'&&page==='match')pauseSimulation();if(p==='competition'&&page!==p)copaTab='overview';const proposalShortcut=p==='share';if(p==='chat')p='iglu';if(p==='follow'||p==='weekly'){p='weekly';weeklyTeam='ARG';weeklyScope='priority';weeklyWeek='';weeklyWeekPinned=false}if(!['home','squad','tactics','match','competition','history','minutes','scouting','iglu','share','news','rival','training','weekly','copa'].includes(p))return;if(p!==page){if(p==='tactics'){compareBoards=true;mobilePlanSection='board'}spStop(true);if(drillExpanded&&p!=='training')closeDrillFullscreen();lineupPending='';arrowMode=phaseState(false);arrowStart=phaseState(null)}page=p;render();if(p==='iglu')loadChat();if(p==='weekly'){loadWeekly();loadClubWeekly()};window.scrollTo(0,0);if(proposalShortcut)focusSquadProposal()}
function modal(title,content,raw=false){if(typeof pauseSimulation==='function'&&page==='match')pauseSimulation(true);$('#modal').innerHTML=(raw?x=>x:loc)('<div class="modal-box" role="dialog" aria-modal="true" aria-label="'+escape(title)+'"><div class="section-header"><h2>'+escape(title)+'</h2><button class="close" data-action="close" aria-label="Cerrar">×</button></div>'+content+'</div>');$('#modal').hidden=false;$('#modal .close').focus()}
function closeModal(){$('#modal').hidden=true;$('#modal').innerHTML=''}
function slotModal(i){const role=formations[state.formation][i][0];const ids=state.match?matchLineup():state.lineup,active=ids[i];let pool=matchSquad().map(player).filter(p=>p&&p.id!==active&&(role==='POR'?p.group==='GK':p.group!=='GK')&&(!state.match||(!ids.includes(p.id)&&!state.match.used.includes(p.id)))).sort((a,b)=>effective(b,role)-effective(a,role));modal((state.match?'Substituir':'Seleccionar')+' · '+role,'<p class="note">'+(active?'Actual: '+escape(player(active).name)+'. ':'')+(state.match?'Canvis disponibles: '+(5-state.match.subs):'Tria un futbolista convocat.')+'</p><div class="choose-list">'+pool.map(p=>'<button class="choose-row" data-action="pick:'+i+':'+p.id+'"><div class="initials">'+initials(p.name)+'</div><div><b>'+escape(p.name)+'</b><small>'+p.roles.join(' / ')+' · Condició '+attrs(p).fitness+'%'+(ids.includes(p.id)?' · Titular':'')+'</small></div><div class="pick-right"><span class="rating">'+round(effective(p,role))+'</span></div></button>').join('')+'</div>')}
function subModal(){if(!state.match||state.match.subs>=5||state.match.minute===90)return;modal('Substitucions','<p class="note">Tria el jugador que surt del camp.</p><div class="choose-list">'+matchLineup().map((id,i)=>{let p=player(id);return p?'<button class="choose-row" data-action="slot:'+i+'"><div class="initials">'+initials(p.name)+'</div><div><b>'+escape(p.name)+'</b><small>'+formations[state.formation][i][0]+' · Condició '+attrs(p).fitness+'%</small></div><span class="pick-right badge">Canviar</span></button>':''}).join('')+'</div>')}
function toggleCall(id){if(!player(id))return;if(state.match)keepSimulationXI();if(state.squad.includes(id)){state.squad=state.squad.filter(x=>x!==id);state.lineup=state.lineup.map(x=>x===id?null:x);if(state.squadPositions)delete state.squadPositions[id];state.squadLinks=cleanLinks(state.squadLinks,state.squad);if(selectedMapPlayer===id)selectedMapPlayer='';}else if(!addSquadPlayer(id))return;refreshSquadSelection(id)}
function autoSquad(){if(state.match)keepSimulationXI();let best=players.filter(p=>p.group!=='U'&&isPriority(p)&&!reportedOut(p)).sort((a,b)=>compareCandidates(a,b,'priority')),s=[],target=Math.max(MIN_SQUAD,Math.min(MAX_SQUAD,Number(state.targetSize)||26));let d=Math.round((target-3)*.36),m=Math.round((target-3)*.32);for(let [g,n] of [['GK',3],['D',d],['M',m],['F',target-3-d-m]])s.push(...best.filter(p=>p.group===g).slice(0,n).map(p=>p.id));best.forEach(p=>{if(s.length<target&&!s.includes(p.id))s.push(p.id)});if(s.length<MIN_SQUAD)return notify('No hay suficientes candidatos prioritarios sin baja confirmada. Completá manualmente.');state.squad=s;autoLineup();render();notify('Convocatòria actualitzada.')}
function start(override=false){if(state.stageDone)return;if(state.match)return go('match');if(state.squad.length<MIN_SQUAD||state.squad.length>MAX_SQUAD)return notify('Confirmá una convocatoria de entre 22 y 30 jugadores antes de jugar.');if(state.lineup.filter(Boolean).length!==11||new Set(state.lineup).size!==11||!state.lineup.every(id=>state.squad.includes(id))||player(state.lineup[0]).group!=='GK')return notify('Cal un porter i onze titulars diferents i convocats.');const f=upcoming();if(!f)return;if(f.slot){planSlot=f.slot;put('argentina2030-plan-slot',planSlot)}if(f.op==='TBD')return notify('Designá un rival para ensayar este partido en la agenda.');let out=state.lineup.map(player).filter(p=>p&&reportedOut(p));if(out.length&&!override)return modal('Advertencia de disponibilidad','<p class="notice">Según informes públicos, '+escape(out.map(p=>p.name).join(', '))+' presenta una baja prevista para esta ventana. El dato no sustituye una evaluación médica. Podés ensayar un escenario alternativo si querés.</p><div class="row-actions">'+btn('Revisar once','close')+btn('Simular igualmente','startoverride','primary')+'</div>',true);closeModal();state.match={fixture:f,minute:0,gf:0,ga:0,shots:0,oppShots:0,on:0,oppOn:0,xg:0,oppXg:0,pos:50,events:[{minute:0,type:'info',text:'Comença el partit. Catalunya ja és al camp.'}],subs:0,squad:[...state.squad],used:[...state.lineup],lineup:[...state.lineup],boards:JSON.parse(JSON.stringify(boardsFor())),goals:[],pens:null,winner:null};go('match');if(typeof document!=='undefined')startSimulation()}
const random=(a,b)=>Math.random()*(b-a)+a;
function poisson(lambda){let l=Math.exp(-Math.max(.01,lambda)),k=0,p=1;do{k++;p*=Math.random()}while(p>l);return k-1}
function event(m,minute,type,text){m.events.push({minute,type,text})}
function goalWeight(p,role){const roleWeight=({DC:7,ED:5,EI:5,MP:4,MC:2,MD:1,LE:1,LD:1,DFC:1,POR:.01}[role]||1);if(!p)return 0;return roleWeight*(effective(p,role)/80)*(role==='POR'?1:clubFormSignal(p).scoring)}
function scorer(){const ids=matchLineup().map((id,i)=>({id,w:goalWeight(player(id),formations[state.formation][i][0])})).filter(x=>x.id&&x.w>0);let n=Math.random()*ids.reduce((s,p)=>s+p.w,0);return ids.find(p=>(n-=p.w)<=0)?.id||ids[ids.length-1].id}
function simulateMinute(){
 const m=state.match;if(!m||m.minute>=90)return;
 keepSimulationXI();const ids=matchLineup();let base=profile(ids,m.boards),opp=teams[m.fixture.op].rating,home=m.fixture.home?2:-1.5,tech=state.tactics;
 let morale=(state.morale-75)*.045,att=base.att+home+morale,def=base.def+home,mid=base.mid+home;
 let control=tech.style==='control'?5:tech.style==='direct'?-2:-5;let pressing=tech.press==='high'?2.2:tech.press==='low'?-2:0;
 const scout=(typeof window!=='undefined'?window.ARG_POSITION_DATA?.dossiers?.[m.fixture.op]?.simulation:null);
 let possession=clamp(50+(mid-opp)*.85+control+pressing+random(-5,5)-(scout?.press==='high'?1.2:0),27,73);
 let attackMod=tech.mentality==='attack'?1.24:tech.mentality==='defend'?.79:1;
 let oppMod=tech.mentality==='attack'?1.18:tech.mentality==='defend'?.82:1;
 if(tech.style==='counter'){attackMod*=opp>base.overall?1.16:.91;oppMod*=.94}
 if(tech.style==='direct')attackMod*=1.07;
 if(tech.tempo==='high'){attackMod*=1.12;oppMod*=1.07}if(tech.tempo==='low'){attackMod*=.96;oppMod*=.94}
 if(tech.press==='high'){attackMod*=1.06;oppMod*=.96}
 if(tech.width==='wide')attackMod*=1.04;if(tech.width==='narrow')attackMod*=tech.style==='control'?1.06:.97;
 if(tech.defWidth==='narrow')oppMod*=.96;else if(tech.defWidth==='wide')oppMod*=1.02;if(tech.compact==='tight')oppMod*=.94;else if(tech.compact==='loose')oppMod*=1.06;
 let catChance=clamp(.22*Math.exp((att-opp)/27)*attackMod*(.92+possession/100*.2),.06,.75);
 if(scout){oppMod*=clamp(1+(scout.xg-1.4)*.23,.91,1.09);}
 let oppChance=clamp(.21*Math.exp((opp-def)/27)*oppMod*(1.06-possession/100*.12),.06,.75);
 let shots=poisson(2.1/15*(catChance/.22)**.6),oppShots=poisson(1.9/15*(oppChance/.21)**.6);
 let goals=0,oppGoals=0,events=[];
 for(let i=0;i<shots;i++){let x=clamp(random(.04,.18)*(catChance/.22)**.35,.025,.45);m.xg+=x;let on=Math.random()<.43;if(Math.random()<x){on=true;goals++;let id=scorer();m.goals.push(id);events.push({type:'goal',text:'Gol de '+player(id).name+'! Catalunya marca.'})}else if(on&&Math.random()<.46){events.push({type:'info',text:'Ocasió de Catalunya, però el porter rival atura el xut.'})}if(on)m.on++}
 for(let i=0;i<oppShots;i++){const setPiece=scout&&Math.random()<scout.setpieceShare;let x=clamp(random(.04,.19)*(oppChance/.21)**.35,.025,.45);m.oppXg+=x;let on=Math.random()<.42;if(Math.random()<x){on=true;oppGoals++;events.push({type:'against',text:'Gol de '+teams[m.fixture.op].name+(setPiece?' · balón parado (acción simulada).':'. El rival troba espai.')})}else if(on&&Math.random()<.5){events.push({type:'save',text:'Aturada important de '+player(ids[0]).name+'.'})}if(setPiece&&!on)events.push({type:'info',text:'Balón parado de '+teams[m.fixture.op].name+' · remate sin gol (acción simulada).'});if(on)m.oppOn++}
 m.shots+=shots;m.oppShots+=oppShots;m.gf+=goals;m.ga+=oppGoals;
 let min=m.minute;m.posAccum=(Number.isFinite(m.posAccum)?m.posAccum:m.pos*min)+possession;m.minute++;m.pos=round(m.posAccum/m.minute);
 if(!events.length&&m.minute%15===0)events.push({type:'info',text:tech.style==='control'?'Catalunya circula la pilota i busca espais entre línies.':tech.style==='counter'?'Catalunya espera el moment de sortir en transició.':'El ritme del partit augmenta, sense ocasions clares.'});
 events.sort(()=>Math.random()-.5).forEach((e,i)=>event(m,m.minute,e.type,e.text));
 let cost=2+(tech.press==='high'?2:tech.press==='low'?-.4:0)+(tech.tempo==='high'?1.3:tech.tempo==='low'?-.3:0);
 if(m.minute%15===0)ids.forEach(id=>{let a=attrs(player(id));a.fitness=clamp(round(a.fitness-cost-random(0,1.6)),30,100)});
 if(m.minute===45)event(m,45,'info','Descans. Pots ajustar les instruccions i fer canvis.');
 if(m.minute===90){
  if(m.fixture.kind==='knockout'&&m.gf===m.ga){let win=Math.random()<clamp(.5+(base.overall-opp)/75,.25,.75);m.winner=win?teamCode:m.fixture.op;m.pens=win?'5–4':'4–5';event(m,90,win?'goal':'against','Eliminatòria decidida als penals: '+(win?'Catalunya guanya.':'Catalunya queda eliminada.'))}
  event(m,90,'info','Final del partit.')
 }
 save()
}
// Live simulation: each minute is advanced by the same engine; pause at the break.
let simTimer=null,simDelay=850;
function pauseSimulation(repaint=false){if(simTimer!==null){clearTimeout(simTimer);simTimer=null;}if(repaint&&typeof document!=='undefined'&&page==='match')render()}
function paintSimulation(){if(typeof document==='undefined'||page!=='match'||!state.match)return;const m=state.match;const set=(id,value,html=false)=>{const el=document.getElementById(id);if(el){if(html)el.innerHTML=value;else el.textContent=value}};set('sim-clock',simulationClock(m));set('sim-score',m.gf+' – '+m.ga);set('sim-status',simulationStatus(m));const bar=document.getElementById('sim-progress');if(bar){bar.style.width=m.minute/90*100+'%';bar.parentElement.setAttribute('aria-valuenow',m.minute)}set('sim-events',simulationEvents(m),true);set('sim-stats',simulationStats(m),true)}
function startSimulation(){if(!state.match||state.match.minute>=90||simTimer!==null)return;const tick=()=>{simTimer=null;if(page!=='match'||document.hidden||!state.match||state.match.minute>=90||!$('#modal')?.hidden){render();return}simulateMinute();if(state.match.minute===45||state.match.minute===90){render();return}simTimer=setTimeout(tick,simDelay);paintSimulation()};simTimer=setTimeout(tick,simDelay);render()}
function toggleSimulation(){if(simTimer!==null)pauseSimulation(true);else startSimulation()}
function advance(fast=false){pauseSimulation();if(!state.match)return;if(fast){while(state.match.minute<90)simulateMinute()}else simulateMinute();render()}

function otherGame(a,b){let pa=1.1+Math.max(0,teams[a].rating-teams[b].rating)*.04,pb=1.1+Math.max(0,teams[b].rating-teams[a].rating)*.04;return [a,b,poisson(pa),poisson(pb)]}
function stageEnd(outcome){state.stageDone=true;state.stageResult=outcome;if(state.cycle===stages.length-1)state.done=true}
function addKnockout(idx){const s=currentStage();let [label,op]=s.knockouts[idx];state.fixtures.push({kind:'knockout',op,home:false,day:idx===0?26:Math.min(28,2+idx*4),month:idx===0?'JUN':'JUL',label,knockout:idx})}
function finish(){let m=state.match;if(!m||m.minute!==90)return;let f=m.fixture;let rec={kind:f.kind,op:f.op,home:f.home,gf:m.gf,ga:m.ga,pens:m.pens,winner:m.winner,label:f.label,year:currentStage().year,month:f.month,stage:currentStage().name,slot:f.slot||null,other:f.other?otherGame(...f.other):null};state.records.push(rec);let win=result(rec)==='W',draw=result(rec)==='D';state.morale=clamp(state.morale+(win?3:draw?0:-5),35,100);for(const id of m.used){let p=player(id),a=attrs(p);a.caps++;a.form=clamp(a.form+(win?4:draw?1:-3)+m.goals.filter(g=>g===id).length*3,35,99)}m.goals.forEach(id=>attrs(player(id)).goals++);
 for(const p of players){let a=attrs(p);a.fitness=clamp(a.fitness+(m.used.includes(p.id)?random(10,20):random(12,20)),35,100);a.fitness=round(a.fitness)}
 if(state.cycle===0){if(teamCode==='ARG'&&copaAPI()){let w=reality.windows.find(w=>f.slot?.startsWith(w.id+'-'));copaAPI().goldTo(copaState(),f.date||w?.to||'')}if(state.records.length>=state.fixtures.length)stageEnd('Agenda 2027 completada');}
 if(f.copaId&&state.copa2028?.copa){let s=state.copa2028,A=copaAPI();A.record(s,f.copaId,m.gf,m.ga,m.winner,m.pens);state.fixtures=A.argentinaFixtures(s);let next=state.fixtures[state.records.length];let l=A.logistics(f,next);for(const id of m.used){let a=attrs(player(id));a.fitness=round(clamp(a.fitness-15+l.recovery,30,100))}if(s.copa.done)stageEnd(s.copa.outcome);else if(next){planSlot=next.slot;put('argentina2030-plan-slot',planSlot)}}
 if(state.cycle!==0&&!f.copaId&&f.kind==='group'&&state.records.filter(x=>x.kind==='group').length===currentStage().rounds){let rank=tableData().findIndex(x=>x.id===teamCode);if(rank<2)addKnockout(0);else stageEnd('Eliminació en grups')}
 if(state.cycle!==0&&!f.copaId&&f.kind==='knockout'){if(!win)stageEnd('Eliminació · '+f.label);else if(f.knockout===currentStage().knockouts.length-1)stageEnd('Campions!');else addKnockout(f.knockout+1)}
 state.match=null;save();go(state.stageDone?'competition':'home');notify('Resultat registrat: '+nationalName()+' '+rec.gf+' – '+rec.ga+' '+teams[rec.op].name)}
function nextCycle(){if(!state.stageDone||state.done)return;state.history.push({name:currentStage().name,year:currentStage().year,outcome:state.stageResult,records:state.records});const oldYear=currentStage().year;state.cycle++;const delta=currentStage().year-oldYear;state.records=[];state.fixtures=fixturesFor(state.cycle);if(teamCode==='ARG'&&state.cycle===1&&copaAPI()){let s=copaState();copaAPI().goldTo(s,'2027-07-11');if(!s.copa)copaAPI().draw(s);state.fixtures=copaAPI().argentinaFixtures(s);planSlot=state.fixtures[0]?.slot||'';put('argentina2030-plan-slot',planSlot);if(state.trainingView){state.trainingView.fixture=drillFixtureId(state.fixtures[0]);state.trainingView.day=-3;state.trainingView.active=''}}state.stageDone=false;state.stageResult='';state.match=null;for(const p of players){let a=attrs(p),age=p.y?oldYear-p.y:26;let growth=age<24?Math.min(p.potential-a.rating,Math.ceil(delta*random(.7,2.1))):age>31?-Math.ceil(delta*random(.4,1.5)):Math.min(p.potential-a.rating,Math.round(delta*random(0,.8)));a.rating=clamp(a.rating+growth,55,99);a.fitness=99;a.form=70}if(!state.lineup.every(Boolean)||new Set(state.lineup).size!==11)autoLineup();go(state.cycle===1&&state.fixtures.some(f=>f.copaId)?'competition':'home');notify('Benvingut a '+currentStage().name+' '+currentStage().year)}
function pick(i,id){if(!matchSquad().includes(id))return;const ids=state.match?matchLineup():state.lineup;let old=ids[i],p=player(id);if((formations[state.formation][i][0]==='POR')!==(p.group==='GK'))return notify('Posición no compatible.');if(state.match){if(state.match.minute===90||state.match.subs>=5||state.match.used.includes(id))return notify('Este cambio no es posible.');keepSimulationXI();ids[i]=id;state.match.used.push(id);state.match.subs++;event(state.match,state.match.minute,'sub','Entra '+p.name+' por '+player(old).name+'.')}else{let j=ids.indexOf(id);if(j>=0)ids[j]=old;ids[i]=id}if(old&&old!==id){for(const phase of phases){const b=(state.match?state.match.boards:boardsFor())[phase];if(b?.[old]&&!b[id])b[id]={...b[old]}}}closeModal();render();notify(state.match?'Cambio realizado.':'Once actualizado.')}
function settings(){modal('Configuració','<div class="settings-field"><label for="manager-input">Nom del seleccionador</label><input id="manager-input" value="'+escape(state.manager)+'" maxlength="40"></div>'+btn('Desar nom','savename','primary block')+'<p class="note" style="margin:16px 0">La partida es desa en aquest navegador. Si esborres les dades del navegador, es perdrà el progrés.</p><div class="row-actions">'+btn('Exportar partida','export')+btn('Importar partida','import')+'</div><input type="file" id="import-file" accept="application/json" hidden><hr style="margin:20px 0;border:0;border-top:1px solid var(--line)">'+btn('Reiniciar simulación · conservar trabajo','restartsimconfirm','secondary block')+btn('Borrar toda la partida','resetconfirm','danger block')+'<p class="note" style="margin-top:12px">Simulación independiente y no oficial. No afiliada a la AFA ni a FIFA.</p>')}
function handle(action){const [a,b,c]=action.split(':');if(a.startsWith('copa'))return copaActions(a,b);switch(a){
case 'oiwa-analysis-toggle':toggleOiwaAnalysis();break;case 'oiwaspainpass':changeOiwaSpainPass(b);break;
case 'rivalabp':toggleRivalAbp(b);break;case 'rivalabpopen':toggleRivalAbp(b,true);break;case 'rivalabpplay':selectRivalAbpPlay(b,c);break;case 'rivalabpmap':selectRivalAbpMap(b,c);break;
case 'mobilemore':mobileMore();break;
case 'mobilego':closeModal();if(b==='offline')offlineModal();else if(b==='settings')settings();else go(b);break;
case 'boardplayer':if(page==='tactics')pitchPicker(b,Number(c));break;
case 'pitchpick':pitchPicker(b,Number(c));break;
case 'pitchfilter':if(mobilePitchPick)pitchPicker(mobilePitchPick.phase,mobilePitchPick.index,b);break;
case 'pitchassign':setPitchSlot(Number(b),c);break;
case 'pitchremove':removePitchSlot(Number(b));break;
case 'mobileplan':if(['lineup','board','abp'].includes(b)){mobilePlanSection=b;if(b==='abp')abpOpen.add(planKey(planContext()));render()}break;
case 'mobilephase':if(phases.includes(b)){mobilePlanPhase=b;compareBoards=false;render()}break;case 'compareboards':compareBoards=!compareBoards;render();break;
case 'mobilecalendar':mobileCalendarOpen=!mobileCalendarOpen;render();break;
case 'mobiletrainroster':$('.drill-roster-card')?.scrollIntoView({block:'start',behavior:'smooth'});break;
case 'mobiletrainboard':$('#training-focus')?.scrollIntoView({block:'start',behavior:'smooth'});break;
case 'offlinemodal':offlineModal();break;case 'offlineprepare':prepareOffline();break;case 'offlineinstall':installOffline();break;case 'offlineplanshare':shareOfflinePlan();break;case 'offlinetrainshare':shareOfflineTraining();break;
case 'argreport':openArgentinaReport(b);break;case 'argpass':changeArgentinaPass(b,c);break;case 'nationalminutecsv':nationalMinutesCSV();break;case 'weeklycopy':weeklyCopy();break;case 'weeklycsv':weeklyCSV();break;case 'historymatch':openHistoryMatch(b);break;case 'identify':identifyModal();break;case 'saveidentity':saveIdentity();break;case 'editplan':planModal();break;case 'saveplan':savePlan();break;
case 'saveproposal':saveProposal();break;case 'openproposal':{let q=inbox[Number(b)];if(q){peer={kind:'list',data:q.data};go('share')}break}
case 'numbers':numbersModal();break;case 'savenumbers':saveNumbers();break;case 'rivalto':loadOpponentReference(b);break;case 'trainfullscreen':toggleDrillFullscreen();break;case 'trainfullscreenroster':toggleDrillFullscreenRoster();break;case 'trainview':if(b==='horizontal'||b==='vertical'){drillPitchVertical=b==='vertical';put('argentina2030-training-pitch-view-v1',b);render()}break;case 'trainfull':drillFullPitch();break;case 'trainmodal':drillNewModal();break;case 'trainnew':closeModal();drillCreate(drillPresetTypes.includes(b)?b:'libre');break;case 'traindate':selectTrainingDate(b);break;case 'trainday':drillDay(Number(b));break;case 'trainselect':drillSelect(b);break;case 'trainduplicate':drillCopy();break;case 'traindelete':drillDeleteModal();break;case 'traindeleteconfirm':drillDelete(b);break;case 'trainplayer':drillTogglePlayer(b);break;case 'trainavail':drillAvailability(b);break;case 'trainall':drillAddAll();break;case 'trainquickline':drillQuickLine();break;case 'trainlinecolor':drillLineColor(b);break;case 'traintools':drillMoreTools=!drillMoreTools;drillRefresh();break;case 'traindraw':drillSetMarkTool(b);break;case 'trainmarkundo':drillUndoMarks();break;case 'trainmarkredo':drillUndoMarks(true);break;case 'trainmarkduplicate':drillDuplicateMark();break;case 'trainmarkdelete':drillDeleteMark();break;case 'trainmarkup':drillLayerMark(true);break;case 'trainmarkdown':drillLayerMark(false);break;case 'trainmarker':drillAdd(b,'',Math.min(11,Math.max(1,Number(c)||1)));break;case 'traincolor':drillSetColor(b);break;case 'trainrotategoal':drillRotateGoal();break;case 'trainremove':drillRemove(b);break;case 'traindeselect':drillSelection='';drillRefresh();break;case 'trainshare':drillShare();break;case 'trainjson':drillJSON();break;case 'trainpng':drillPNG();break;case 'trainimage':drillPNG('share');break;case 'trainjpg':drillPNG('jpg');break;case 'trainimportmodal':drillImportModal();break;case 'trainimport':drillImport();break;case 'trainadopt':drillAdopt();break;case 'removeproposal':{let i=Number(b),next=inbox.filter((_,j)=>j!==i);if(put('argentina2030-inbox-v1',next)){inbox.splice(0,inbox.length,...next);render();notify('Propuesta retirada de la bandeja.')}break}
case 'exportinbox':saveFile('propuestas-argentina.json',JSON.stringify(inbox,null,2),'application/json');break;
case 'encryptmodal':encryptModal();break;case 'encryptlink':publishEncrypted();break;case 'decryptlink':openEncrypted();break;
case 'boardview':if(b==='horizontal'||b==='vertical'){planPitchHorizontal=b==='horizontal';put('argentina2030-pitch-view-v1',b);render()}break;case 'boardpreset':resetBoard(b,c);break;case 'boardball':toggleBoardBall(b);break;case 'boardarrow':toggleArrowMode(b);break;case 'boardundo':undoBoardArrow(b);break;case 'boardcleararrows':undoBoardArrow(b,true);break;case 'addrival':addRivals(b);break;case 'fillrivals':addRivals(b,true);break;case 'removerival':removeRivals(b);break;case 'clearrivals':removeRivals(b,true);break;case 'lineuptoggle':lineupToggle(b);break;case 'lineupcancel':lineupPending='';render();break;case 'rival-choice':switchRivalSlot(b);break;case 'nextrival':planSlot=upcoming()?.slot||'';put('argentina2030-plan-slot',planSlot);go('rival');break;case 'quickadd':quickAdd();break;case 'relations':relationMode=!relationMode;relationFirst='';render();break;case 'drafts':draftsModal();break;case 'restoredraft':if(restoreRoster(Number(b))){closeModal();go('squad')}break;case 'toggleuniverse':showUniverse=!showUniverse;render();break;case 'latestconfirm':if(state.squad.length)latestListModal();else useLatest();break;case 'uselatest':useLatest();break;case 'editplayer':{let p=player(b);if(p)addPlayerModal({...p,rating:attrs(p).rating});break}case 'confirmedit':confirmAdd(false,b);break;case 'newnote':noteModal();break;case 'playernote':noteModal(b);break;case 'savenote':saveNote();break;case 'removenote':removeNote(b);break;case 'exportnotes':saveFile('seguimiento-argentina.json',JSON.stringify(personalNews,null,2),'application/json');break;case 'editfixture':fixtureModal(b);break;case 'savefixture':saveFixture(b);break;case 'resetfixture':resetFixture(b);break;case 'clearsquad':if(state.squad.length)modal('¿Empezar una nueva convocatoria?','<p>Se vaciará el mapa y se guardará un borrador recuperable. Los candidatos, ejercicios y notas se conservan.</p><div class="row-actions" style="margin-top:14px">'+btn('Cancelar','close')+btn('Empezar desde cero','confirmclear','danger')+'</div>',true);break;case 'confirmclear':if(clearSquad()){closeModal();go('squad');notify('Mapa vacío.');}break;case 'chatrefresh':loadChat();break;case 'chatsend':sendChat();break;case 'confirmsquad':if(validSquad()){go('tactics')}break;case 'sharelink':copyShareLink();break;case 'image-share':exportTacticalImage(b,true);break;case 'image-download':exportTacticalImage(b);break;case 'whatsapp':shareWhatsApp();break;case 'whatsappidentity':saveWhatsAppIdentity();break;case 'whatsappcopy':if(whatsappMessage)clipboardCopy(whatsappMessage);break;case 'lookupnew':lookupNew();break;case 'bulkadd':bulkModal();break;case 'bulkconfirm':confirmBulk();break;case 'archive':archiveModal(b);break;case 'archiveconfirm':archivePlayer(b);break;case 'archived':archiveList();break;case 'restore':restorePlayer(b);break;case 'discover':discoveryModal();break;case 'findclub':findClub();break;case 'inspectcandidate':inspectCandidate(b);break;case 'rosterexport':exportRoster();break;case 'rosterimport':rosterModal();break;case 'rosterconfirm':importRoster();break;case 'nav':go(b);break;case 'navteam':switchTeam(b);break;case 'profile':profileModal(b);break;case 'sync':syncSelected(false);break;case 'syncall':syncSelected(true);break;case 'syncplayer':syncOneFromModal(b);break;case 'addplayer':addPlayerModal();break;case 'confirmadd':confirmAdd();break;case 'confirmaddcall':confirmAdd(true);break;case 'linkslug':linkSlug(b);break;case 'sharecopy':if(validSquad())copyCode();break;case 'sharetext':if(validSquad())clipboardCopy(humanList());break;case 'sharejson':if(validSquad())saveFile('convocatoria-'+teamCode.toLowerCase()+'.json',shareJson(),'application/json');break;case 'confirmgame':confirmGameModal();break;case 'replacegame':confirmGame();break;case 'sharecsv':if(validSquad())downloadCsv();break;case 'sharegame':exportGame();break;case 'readshare':readShare();break;case 'adoptshare':adoptShare();break;case 'clearshare':peer=null;render();break;case 'sharefile':$('#share-file').click();break;case 'stopSync':stopSync=true;break;case 'squadmobile':jumpSquadSection(b);break;case 'candidatedetails':{candidateDetailOpen=!candidateDetailOpen;const panel=$('.squad-candidates'),button=$('.candidate-detail-toggle');if(panel)panel.dataset.candidateDetails=String(candidateDetailOpen);if(button){button.textContent=candidateDetailOpen?'Menos datos':'Más datos';button.setAttribute('aria-pressed',String(candidateDetailOpen))}break}case 'squadposition':if(b==='all'||candidatePositionGroups.some(([k])=>k===b)){candidatePosition=b;const list=$('#player-table');if(list){list.innerHTML=playerTable();list.scrollTop=0}const pos=$('#candidate-position');if(pos)pos.value=b;document.querySelectorAll('.candidate-header .position-chips button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.action==='squadposition:'+b)))}break;case 'squadscope':if(['all','latest','more','youth','selected'].includes(b)){candidateScope=b;search='';render()}break;case 'filter':filter=b;render();break;case 'only':candidateScope=candidateScope==='selected'?'all':'selected';render();break;case 'call':{toggleCall(b);if(!$('#modal').hidden&&player(b))profileModal(b);break}case 'autosquad':autoSquad();break;case 'autolineup':keepSimulationXI();autoLineup();render();notify('Once optimizado.');break;case 'slot':if(state.match&&state.match.minute===90)return notify('El partit ha finalitzat.');if(state.match&&state.match.subs>=5)return notify('Has esgotat els canvis.');slotModal(Number(b));break;
case 'pick':pick(Number(b),c);break;case 'close':closeModal();break;case 'start':start();break;case 'startoverride':start(true);break;case 'advance':case 'simstep':advance();break;case 'simtoggle':toggleSimulation();break;case 'fast':advance(true);break;case 'finish':finish();break;case 'submodal':subModal();break;case 'nextcycle':nextCycle();break;case 'settings':settings();break;
case 'savename':{let n=$('#manager-input').value.trim();if(n){state.manager=n;put('argentina2030-manager-name',n);closeModal();render();notify('Nom desat.')}break}
case 'restartsimconfirm':resetSimulationModal();break;case 'restartsim':restartSimulation();break;case 'resetconfirm':modal('Nova partida?','<p class="note">Es perdrà la trajectòria actual. Exporta la partida abans si la vols conservar.</p><div class="row-actions" style="margin-top:18px">'+btn('Cancel·lar','settings')+btn('Esborrar i començar','reset','danger')+'</div>');break;
case 'reset':{let name=state.manager;state=newState(name);autoLineup();resetSquadFilters();closeModal();go('squad');notify('Nova partida creada.');break}
case 'export':exportGame();notify('Partida exportada.');break;
case 'import':closeModal();go('share');break;
}}
document.addEventListener('click',e=>{let b=e.target.closest('[data-action]');if(b&&!b.disabled){handle(b.dataset.action);return}let nav=e.target.closest('[data-page]');if(nav){go(nav.dataset.page);return}let tb=e.target.closest('[data-team]');if(tb){switchTeam(tb.dataset.team);return}if(e.target.id==='modal')closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});
$('#settings-open').addEventListener('click',settings);
document.addEventListener('input',e=>{if(e.target.id==='player-search'){search=e.target.value;if(search.trim()&&candidatePosition!=='all'){candidatePosition='all';const pos=$('#candidate-position');if(pos)pos.value='all';document.querySelectorAll('.candidate-header .position-chips button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.action==='squadposition:all')))}document.querySelectorAll('.candidate-scope [data-action]').forEach(b=>{const active=!search.trim()&&b.dataset.action==='squadscope:'+candidateScope;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});$('#player-table').innerHTML=playerTable();$('#player-table').scrollTop=0}if(e.target.id==='scout-search'){scoutSearch=e.target.value;$('#scout-table').innerHTML=scoutTable()}});
document.addEventListener('change',async e=>{if(e.target.id==='candidate-position'){const value=e.target.value;if(value==='all'||candidatePositionGroups.some(([key])=>key===value)){candidatePosition=value;const list=$('#player-table');if(list){list.innerHTML=playerTable();list.scrollTop=0}}return}if(e.target.id==='weekly-team'){weeklyTeam=e.target.value;weeklyWeek='';weeklyWeekPinned=false;weeklyWindow='12';render();loadClubWeekly();return}if(e.target.id==='weekly-week'){weeklyWeek=e.target.value;weeklyWeekPinned=weeklyWeek!==(clubWeekly?.weeks?.[0]||weeklyReports[0]?.start);render();loadClubWeekly();return}if(e.target.id==='weekly-window'){weeklyWindow=e.target.value;render();return}if(e.target.id==='national-minute-scope'){nationalMinuteScope=e.target.value;render();return}if(e.target.id==='weekly-scope'){weeklyScope=e.target.value;render();return}if(e.target.id==='board-rival-choice'){switchRivalSlot(e.target.value);return}if(e.target.id==='oiwa-spain-pass-selector'){changeOiwaSpainPass(e.target.value);return}if(e.target.id==='plan-rival'){planSlot=e.target.value;put('argentina2030-plan-slot',planSlot);planModal();return}if(e.target.id==='proposal-role'){proposalRole=e.target.value;put('argentina2030-proposer-role',proposalRole);return}if(e.target.id==='squad-selected-only'){showOnly=e.target.checked;$('#player-table').innerHTML=playerTable();return}if(e.target.id==='squad-all-players'){showUniverse=e.target.checked;$('#player-table').innerHTML=playerTable();return}if(e.target.id==='squad-order'){squadOrder=e.target.value;$('#player-table').innerHTML=playerTable();$('#player-table').scrollTop=0;return}if(e.target.id==='squad-size'){state.targetSize=Number(e.target.value);save();return}if(e.target.id==='auto-sync'){syncOptions.auto=e.target.checked;put('argentina2030-sync-options',syncOptions);if(syncOptions.auto)autoSyncCheck();return}if(e.target.id==='scout-order'){scoutOrder=e.target.value;$('#scout-table').innerHTML=scoutTable();return}if(e.target.id==='share-file'&&e.target.files[0]){try{$('#share-input').value=await e.target.files[0].text();readShare()}catch{notify('No se pudo leer el archivo')}return}if(e.target.dataset.tactic){state.tactics[e.target.dataset.tactic]=e.target.value;save();if(state.match&&state.match.minute<90)notify('Instrucció actualitzada.');return}if(e.target.id==='formation'&&!state.match){state.formation=e.target.value;autoLineup();render();return}
if(e.target.id==='import-file'&&e.target.files[0]){try{let v=JSON.parse(await e.target.files[0].text());if(v.team&&v.team!==teamCode)throw Error('equipo');if(!Array.isArray(v.squad)||!Array.isArray(v.lineup)||!v.playerData||!players.every(p=>v.playerData[p.id])||!stages[v.cycle]||!formations[v.formation]||!v.tactics||!Array.isArray(v.fixtures)||!Array.isArray(v.records)||!Array.isArray(v.history)||!v.squad.every(id=>player(id))||!v.lineup.every(id=>id===null||player(id)))throw Error('format');state=v;closeModal();go('home');notify('Partida importada.')}catch{notify('No s’ha pogut importar aquesta partida.')}}});
/* Public, account-free data and exchange. Only minimal factual fields are cached;
   no provider photos, raw database dumps, private data or credentials are exported. */
const feedCache=storage('argentina2030-public-feed-v1',{});
const feedLinks=storage('argentina2030-feed-links-v1',{});
const syncOptions=storage('argentina2030-sync-options',{auto:true,last:{}});
syncOptions.last=syncOptions.last||{};
const feedKey=(p,code=teamCode)=>code+':'+p.id;
const feedFor=(p,code=teamCode)=>p?feedCache[feedKey(p,code)]||null:null;
const norm=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const slugify=s=>norm(s).replace(/ /g,'-');
const dateLabel=s=>s?new Date(s).toLocaleDateString('es-AR',{day:'2-digit',month:'2-digit',year:'numeric'}):'—';
const num=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?null:Number(v);
const fmt=(v,n=0)=>v==null?'—':Number(v).toLocaleString('es-AR',{minimumFractionDigits:n,maximumFractionDigits:n});
let scoutSearch='',scoutOrder='priority',syncing=false,stopSync=false,syncDone=0,syncTotal=0,syncMessage='',peer=null;
const provider='https://api.almanacstats.com/v1/player/';
const sourceHost='https://almanacstats.com';
function loc(html){if(teamCode==='CAT')return html;const translations=[
['Comença el camí internacional de Catalunya.','Empieza el camino internacional de Argentina.'],['Catalunya ja és al camp.','Argentina ya está en el campo.'],['Catalunya marca.','¡Marca Argentina!'],['Ocasió de Catalunya, però el porter rival atura el xut.','Ocasión de Argentina, pero el arquero rival detiene el remate.'],['Catalunya circula la pilota i busca espais entre línies.','Argentina circula la pelota y busca espacios entre líneas.'],['Catalunya espera el moment de sortir en transició.','Argentina espera el momento de salir en transición.'],['Catalunya guanya.','Argentina gana.'],['Catalunya queda eliminada.','Argentina queda eliminada.'],['Seleccionador de Catalunya','Seleccionador de Argentina'],
['Simulació no oficial. Les competicions i valoracions de joc són fictícies. Les dades en línia es mostren per separat.','Simulación no oficial. Las competiciones y valoraciones del juego son ficticias. Los datos en línea se muestran por separado.'],['Tria fins a 26 futbolistes de','Elegí hasta 26 futbolistas de'],['candidats per representar','candidatos para representar'],['La convocatòria està tancada durant el partit.','La convocatoria está cerrada durante el partido.'],['Clica un jugador al camp per modificar l’alineació.','Hacé clic en un jugador del campo para modificar la alineación.'],['La posició, la forma i la condició influeixen en el rendiment. Les instruccions tàctiques es poden modificar durant el partit.','La posición, la forma y la condición influyen en el rendimiento. Las instrucciones tácticas se pueden modificar durante el partido.'],
['Començar la segona part','Iniciar el segundo tiempo'],['Confirmar i anar a l’onze','Confirmar e ir al once'],['Començar partit','Comenzar partido'],['Jugar 15 minuts','Jugar 15 minutos'],['Simular fins al final','Simular hasta el final'],['Confirmar resultat','Confirmar resultado'],['Fer substitucions','Hacer sustituciones'],['Tria el jugador que surt del camp.','Elegí el jugador que sale del campo.'],['Les accions del partit apareixeran aquí.','Las acciones del partido aparecerán aquí.'],['En joc','En juego'],['Finalitzat','Finalizado'],['Partit en directe','Partido en directo'],['Final del partit','Final del partido'],['Descans','Entretiempo'],['El partit ha finalitzat.','El partido finalizó.'],
['Selecció</th>','Selección</th>'],['Benvingut,','Bienvenido,'],['PROPER PARTIT','PRÓXIMO PARTIDO'],['Proper partit','Próximo partido'],['Preparar partit','Preparar partido'],['Continuar partit','Continuar partido'],['Partit a domicili','Partido de visitante'],['Valoració de l’11','Valoración del 11'],['Valoració','Valoración'],['Confiança','Confianza'],['Victòries','Victorias'],['Trajectòria','Trayectoria'],['Calendari','Calendario'],['Veure tots','Ver todos'],['Classificació del grup','Clasificación del grupo'],['Fase de grups','Fase de grupos'],['Objectiu del projecte','Objetivo del proyecto'],['Progrés del cicle','Progreso del ciclo'],['Últims partits','Últimos partidos'],['Jugadors clau','Jugadores clave'],['Proper','Próximo'],['Visitant','Visitante'],['Competició','Competición'],['Calendari i resultats','Calendario y resultados'],['Ronda actual','Ronda actual'],['punts','puntos'],['jornades de fase de grups. Els dos primers avancen a la fase d’eliminació. Les rondes són una simplificació del format real.','jornadas de fase de grupos. Los dos primeros avanzan a la fase eliminatoria. El formato es una simulación.'],['En curs','En curso'],['Pendent','Pendiente'],['CICLE COMPLETAT','CICLO COMPLETADO'],['Campions!','¡Campeones!'],['Eliminació en grups','Eliminación en grupos'],['Eliminació','Eliminación'],['Fi de la competició','Fin de la competición'],['Prepara la propera competició internacional.','Prepará la próxima competición internacional.'],['Avançar al proper cicle','Avanzar al próximo ciclo'],['Veure trajectòria','Ver trayectoria'],['Següent cicle','Siguiente ciclo'],
['Convocatòria actualitzada.','Convocatoria actualizada.'],['Convocatòria','Convocatoria'],['Millor convocatòria','Mejor convocatoria'],['convocats','convocados'],['Només convocats','Solo convocados'],['Tots','Todos'],['Porters','Arqueros'],['Defenses','Defensores'],['Migcampistes','Mediocampistas'],['Davanters','Delanteros'],['Cerca jugador','Buscar jugador'],['Jugador','Jugador'],['Posició','Posición'],['Edat','Edad'],['Mitjana joc','Media juego'],['Últ. 5 (nota)','Últ. 5 (nota)'],['Club en línia','Club en línea'],['Condició','Condición'],['✓ Convocat<','✓ Convocado<'],['No hi ha jugadors amb aquest filtre.','No hay jugadores con ese filtro.'],
['Tàctica i onze','Táctica y once'],['Onze inicial','Once inicial'],['Millor onze','Mejor once'],['Formació','Formación'],['Seleccionar','Seleccionar'],['Mitjana ajustada','Media ajustada'],['Pla de partit','Plan de partido'],['Equilibri de l’equip','Equilibrio del equipo'],['Atac','Ataque'],['Mig del camp','Mediocampo'],['Defensa','Defensa'],['Banqueta','Banco'],['Estil de joc','Estilo de juego'],['Control i possessió','Control y posesión'],['Transició i contraatac','Transición y contraataque'],['Mentalitat','Mentalidad'],['Equilibrada','Equilibrada'],['Pressió','Presión'],['Mitjana','Media'],['Mitjà','Medio'],['Bloc baix','Bloque bajo'],['Pausat','Pausado'],['Amplada','Amplitud'],['Àmplia','Amplia'],['Interior','Interior'],
['Relat del partit','Relato del partido'],['Estadístiques de partit','Estadísticas del partido'],['Possessió','Posesión'],['Xuts','Remates'],['A porteria','Al arco'],['Decisions durant el partit','Decisiones durante el partido'],['Substitucions','Sustituciones'],['Substituir','Sustituir'],['Canviar','Cambiar'],['Canvis disponibles','Cambios disponibles'],['Comença el partit.','Comienza el partido.'],['Final del partit.','Final del partido.'],['El rival troba espai.','El rival encuentra espacio.'],['Aturada important de','Atajada importante de'],['El ritme del partit augmenta, sense ocasions clares.','El ritmo aumenta, sin ocasiones claras.'],['Pots ajustar les instruccions i fer canvis.','Podés ajustar instrucciones y hacer cambios.'],['Eliminatòria decidida als penals','Eliminatoria decidida por penales'],
['La història del teu projecte com a seleccionador.','La historia de tu proyecto como seleccionador.'],['Partits disputats','Partidos disputados'],['empats','empates'],['derrotes','derrotas'],['Gols','Goles'],['Historial de partits','Historial de partidos'],['Encara no has disputat cap partit.','Todavía no disputaste ningún partido.'],['Palmarès','Palmarés'],['Màxims golejadors','Máximos goleadores'],['Els gols apareixeran aquí.','Los goles aparecerán acá.'],['Completa una competició per afegir-la a la teva trajectòria.','Completá una competición para agregarla a tu trayectoria.'],['Seleccionador nacional','Seleccionador nacional'],['Configuraçió','Configuración'],['Configuració','Configuración'],['Nom del seleccionador','Nombre del seleccionador'],['Desar nom','Guardar nombre'],['Exportar partida','Exportar partida'],['Importar partida','Importar partida'],['Començar de nou','Comenzar de nuevo'],['Tancar','Cerrar'],['anys','años'],['Xile','Chile'],['Paraguai','Paraguay'],['Equador','Ecuador'],['Veneçuela','Venezuela'],['Colòmbia','Colombia'],['Uruguai','Uruguay'],['Alemanya','Alemania'],['França','Francia'],['Espanya','España'],['Àustria','Austria'],['Japó','Japón'],['Marroc','Marruecos'],['Estats Units','Estados Unidos'],['Mèxic','México'],['Anglaterra','Inglaterra'],['Bèlgica','Bélgica'],['Països Baixos','Países Bajos']
];const dict=Object.fromEntries(translations);const pattern=new RegExp(Object.keys(dict).sort((a,b)=>b.length-a.length).map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g');return html.replace(pattern,t=>dict[t]).replace(/(Posición|Condición|Valoración|Competición|Eliminación|Formación|Configuración|Japón)n\b/g,'$1')}
function updateShell(){
 document.body.dataset.national=teamCode;document.documentElement.lang=teamCode==='CAT'?'ca':'es';
 $('#mobile-team').textContent=' · '+nationalName();
 $('#active-banner').innerHTML='<i></i>'+nationalName();
 document.querySelectorAll('[data-team]').forEach(b=>b.classList.toggle('active',b.dataset.team===teamCode));
 const labels={home:'Despatx',squad:'Convocatòria',tactics:'Tàctica i onze',match:'Partit',competition:'Agenda FIFA',history:'Trajectòria'};
 const labelsEs={home:'Inicio',squad:'Convocatoria',tactics:'Plan de partido',match:'Simulación',competition:'Agenda FIFA',history:'Partidos anteriores'};
 document.querySelectorAll('[data-nav-label]').forEach(el=>el.textContent=(teamCode==='CAT'?labels:labelsEs)[el.dataset.navLabel]);
 $('#side-kicker').textContent='';
 const ok=players.filter(p=>feedFor(p)?.updated&&feedFor(p)?.status==='ok').length;
 $('#sync-badge').textContent=offlineFile()||!navigator.onLine?'Sin conexión':syncing?'Actualizando '+syncDone+'/'+syncTotal:'Novedades';
}
let lastRequest=0;
async function publicRequest(slug){
 const wait=Math.max(0,1200-(Date.now()-lastRequest));if(wait)await new Promise(r=>setTimeout(r,wait));
 lastRequest=Date.now();
 const abort=new AbortController();const timer=setTimeout(()=>abort.abort(),10000);
 try{const r=await fetch(provider+encodeURIComponent(slug)+'/profile',{signal:abort.signal,cache:'no-cache'});if(r.status===404)return null;if(r.status===429)throw new Error('Límite de la fuente. Probá más tarde.');if(!r.ok)throw Error('Fuente no disponible · HTTP '+r.status);const j=await r.json();return j.data&&typeof j.data==='object'?j.data:null;}
 finally{clearTimeout(timer)}
}
function identityMatches(p,d){
 if(!d||!d.name)return false;
 if(d.dob&&p.y&&Math.abs(Number(String(d.dob).slice(0,4))-p.y)>1)return false;
 const list=[norm(d.name),norm(d.full_name)].filter(Boolean);
 const toks=norm(p.name).split(' ');
 return list.some(n=>n===norm(p.name)||toks.every(t=>n.split(' ').includes(t))||n.split(' ').every(t=>toks.includes(t)));
}
function clubMatchContext(m,club){const own=m?.[m.side],other=m?.[m.side==='home'?'away':'home'];return !!(['home','away'].includes(m?.side)&&own&&other&&own.national!==true&&other.national!==true&&norm(own.slug||own.name)!=='argentina'&&norm(other.slug||other.name)!=='argentina'&&(own.national===false||club?.slug&&own.slug===club.slug||club?.name&&norm(own.name)===norm(club.name)))}
function parseProfile(d,slug){
 const now=Date.now(),matches=Array.isArray(d.form)?d.form:[],rows=matches
 .filter(m=>m&&m.date&&num(m.min)>0&&!Number.isNaN(Date.parse(m.date))&&Date.parse(m.date)<=now)
 .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,5).map(m=>({date:m.date,clubMatch:clubMatchContext(m,d.club),club:m[m.side]?.name||null,opponent:(m.side==='home'?m.away?.name:m.home?.name)||'—',competition:m.league||'—',min:num(m.min),goals:num(m.goals),assists:num(m.assists),rating:num(m.rating),score:m.hs!=null&&m.as!=null?m.hs+' – '+m.as:''}));
 const rated=rows.filter(m=>m.rating>0&&m.rating<=10),season=(Array.isArray(d.season)?d.season:[]).filter(r=>!r.club?.national&&!/friendly|friendlies|amistoso/i.test(r.competition||''));
 const sum=(rs,k)=>rs.some(r=>num(r[k])!=null)?rs.reduce((n,r)=>n+(num(r[k])||0),0):null;
 let ratedSeason=season.filter(r=>num(r.rating)>0&&num(r.appearances)>0);
 return {status:'ok',slug,updated:now,name:d.name,club:d.club?.name||null,dob:d.dob||null,nationality:d.nationality?.name||null,height:num(d.height_cm),foot:d.foot||null,latest:rows[0]?.date||null,recentCount:rows.length,recentAvg:rated.length?avg(rated.map(m=>m.rating)):null,recentMinutes:sum(rows,'min'),recentGoals:sum(rows,'goals'),recentAssists:sum(rows,'assists'),matches:rows,season:{apps:sum(season,'appearances'),minutes:sum(season,'minutes'),goals:sum(season,'goals'),assists:sum(season,'assists'),rating:ratedSeason.length?ratedSeason.reduce((n,r)=>n+num(r.rating)*num(r.appearances),0)/ratedSeason.reduce((n,r)=>n+num(r.appearances),0):null},
 stats:{duels:num(d.stats?.duel_won),duels90:num(d.stats?.duels_p90),tackles90:num(d.stats?.tackles_p90),interceptions90:num(d.stats?.interceptions_p90),passes90:num(d.stats?.passes_p90),key90:num(d.stats?.key_passes_p90),goals90:num(d.stats?.goals_p90),sample:num(d.stats?.matches)}};
}
async function refreshPlayer(p,code,force=false){
 const key=feedKey(p,code),old=feedCache[key],slug=feedLinks[key]||p.slug||slugify(p.name);
 if(!force&&old?.updated&&Date.now()-old.updated<864e5)return old;
 if(!force&&old?.attempted&&Date.now()-old.attempted<3*864e5)return old;
 const d=await publicRequest(slug);
 if(!d||!identityMatches(p,d)){const issue=!d?'No se encontró ficha':'Identidad no confirmada';const rec=old?.status==='ok'?{...old,attempted:Date.now(),issue}:{status:'missing',attempted:Date.now(),slug,issue};feedCache[key]=rec;put('argentina2030-public-feed-v1',feedCache);return rec;}
 const parsed=parseProfile(d,slug);feedCache[key]=parsed;put('argentina2030-public-feed-v1',feedCache);return parsed;
}
function progressHTML(){return '<div class="scout-bar"><div><b>'+escape(syncMessage||(syncing?'Conectando con fuente pública…':'Sincronización automática disponible'))+'</b><div class="note">'+(syncing?syncDone+' / '+syncTotal+' fichas':'Datos compartidos de la consulta nocturna y fichas complementarias del navegador.')+'</div></div>'+(syncing?btn('Detener','stopSync','secondary small'):'')+'</div>'+(syncing?'<div class="scout-progress"><i style="width:'+Math.round(syncDone/Math.max(1,syncTotal)*100)+'%"></i></div>':'')}
function refreshProgress(){let node=$('#sync-progress');if(node)node.innerHTML=progressHTML();if($('#scout-table')&&page==='scouting')$('#scout-table').innerHTML=scoutTable();updateShell()}
async function syncSelected(all=false,automatic=false){
 if(syncing||discoverBusy)return notify('Ya hay una actualización en curso.');
 if(!navigator.onLine){syncMessage='Sin conexión a internet';refreshProgress();return;}
 const code=teamCode,pool=[...players],now=Date.now();
 let eligible=pool.filter(p=>{let f=feedFor(p,code);return !(f?.updated&&now-f.updated<864e5)&&!(f?.attempted&&now-f.attempted<3*864e5)});
 // Rotating queue: never continually refresh just the same top players.
 eligible.sort((a,b)=>{let aa=feedFor(a,code),bb=feedFor(b,code);return priority(a)-priority(b)||(state.squad.includes(b.id)?1:0)-(state.squad.includes(a.id)?1:0)||(aa?.updated||aa?.attempted||0)-(bb?.updated||bb?.attempted||0)||compareCandidates(a,b,'priority')});if(automatic)eligible=eligible.filter(isPriority);
 if(!all)eligible=eligible.slice(0,automatic?24:30);
 if(!eligible.length){syncMessage='No hay fichas pendientes en la ventana de caché';refreshProgress();return}
 syncing=true;stopSync=false;syncTotal=eligible.length;syncDone=0;let ok=0,missing=0,fail=0;syncMessage='Actualizando '+teams[code].name;refreshProgress();
 for(const p of eligible){if(stopSync)break;try{let f=await refreshPlayer(p,code);if(f?.status==='ok')ok++;else missing++;fail=0}catch(err){fail++;syncMessage='Fuente no disponible: '+String(err.message||err).slice(0,100);if(fail>=2||String(err.message).includes('Límite'))break}
 syncDone++;refreshProgress();}
 syncing=false;syncOptions.last[code]=Date.now();put('argentina2030-sync-options',syncOptions);
 syncMessage=stopSync?'Actualización detenida':fail?'Actualización parcial: '+ok+' fichas; '+syncMessage:ok+' fichas actualizadas · '+missing+' por verificar.';
 refreshProgress();if(!automatic)notify(syncMessage);if(page==='scouting'&&$('#scout-table'))$('#scout-table').innerHTML=scoutTable();else if(page==='squad'&&$('#player-table')&&!squadDrag)refreshSquadCandidates();
}
function autoSyncCheck(){if(dailyStatus.lastAttempt&&typeof location!=='undefined'&&/^https?:$/.test(location.protocol))return;if(!syncOptions.auto||syncing||discoverBusy||!navigator.onLine)return;const last=syncOptions.last[teamCode]||0;if(Date.now()-last>60*60*1000)syncSelected(false,true)}
async function syncOneFromModal(id){
 if(syncing)return notify('Esperá a que termine la actualización en curso.');
 let p=player(id);if(!p)return;const code=teamCode;syncing=true;syncTotal=1;syncDone=0;syncMessage='Consultando '+p.name;updateShell();notify(syncMessage);
 try{let f=await refreshPlayer(p,code,false);syncMessage=f.status==='ok'?'Ficha disponible · '+p.name:'No encontramos una ficha inequívoca. Podés vincularla manualmente.';}
 catch(err){syncMessage='No se pudo conectar: '+String(err.message||err).slice(0,120);}
 finally{syncing=false;syncDone=1;if(code===teamCode){profileModal(id);updateShell();if(page==='scouting'&&$('#scout-table'))$('#scout-table').innerHTML=scoutTable();notify(syncMessage)}}
}
function scoutingView(){
 const updated=players.filter(p=>feedFor(p)?.status==='ok').length,latest=Math.max(0,...players.map(p=>feedFor(p)?.updated||0));
 return top('Candidatos','','<div class="row-actions">'+btn('Añadir candidato','addplayer','primary')+btn('Carga múltiple / Sub-20','bulkadd')+btn('Buscar por club','discover')+'</div>')+
 '<div class="card pad" style="margin-bottom:18px"><div class="section-header"><h2>Administrar universo</h2><span class="badge">Edición local</span></div><p class="note">Base común ordenada por la última convocatoria del 3/11/2026, otras llamadas de 2026 y candidatos. Los clubes iniciales citados corresponden a noviembre; se contrastan con las fichas públicas cuando hay datos posteriores. Añadí futbolistas, editá fichas, archivá candidatos y compartí altas. La base inicial no incluye a Messi ni a Otamendi. Cada integrante puede incorporar libremente cualquier futbolista.</p><div class="row-actions" style="margin-top:12px">'+btn('Ver archivados','archived')+btn('Exportar altas','rosterexport')+btn('Importar altas','rosterimport')+'</div></div><div class="scout-kpis"><div class="stat"><div class="label">Candidatos activos</div><div class="value">'+players.length+'</div><small>Universo ampliable</small></div><div class="stat"><div class="label">Perfiles conectados</div><div class="value">'+updated+'</div><small>Fuente gratuita</small></div><div class="stat"><div class="label">Última consulta</div><div class="value" style="font-size:20px">'+(latest?dateLabel(latest):'Pendiente')+'</div><small>Actualiza al abrir la app</small></div></div>'+
 '<section class="card pad" style="margin-bottom:18px"><div class="section-header"><h2>Actualización de datos</h2><span class="badge green">Sin cuenta ni clave</span></div><div id="sync-progress">'+progressHTML()+'</div><div class="row-actions" style="margin:14px 0">'+btn('Actualizar 30 fichas','sync','primary',syncing?'disabled':'')+btn('Actualizar todos los pendientes','syncall','secondary',syncing?'disabled':'')+'</div><label style="display:flex;gap:8px;align-items:center;font-weight:700;font-size:13px"><input id="auto-sync" type="checkbox" '+(syncOptions.auto?'checked':'')+'> Consulta complementaria al abrir la app, solo si todavía no hay consulta diaria del servidor</label><p class="note" style="margin-top:10px">Consulta pública de <a class="data-link" href="https://almanacstats.com/api-docs" target="_blank" rel="noopener">AlmanacStats</a> (sin registro), con caché diaria y ritmo de una petición cada 1,2 segundos. Su cobertura y actualidad pueden variar. Si no hay rendimiento disponible, se deja en blanco. Las notas recientes solo ajustan ligeramente la fuerza simulada; no son el valor del juego.</p></section>'+
 '<section class="card sticky-filters"><div class="table-top"><div class="row-actions"><input id="scout-search" type="search" placeholder="Buscar jugador o club" value="'+escape(scoutSearch)+'" aria-label="Buscar jugador o club"><select id="scout-order" aria-label="Ordenar"><option value="priority" '+(scoutOrder==='priority'?'selected':'')+'>Convocatorias 2026</option><option value="form" '+(scoutOrder==='form'?'selected':'')+'>Momento reciente</option><option value="minutes" '+(scoutOrder==='minutes'?'selected':'')+'>Minutos últimos 5</option><option value="name" '+(scoutOrder==='name'?'selected':'')+'>Nombre</option></select></div><span class="badge">Clic en jugador para ficha</span></div><div id="scout-table">'+scoutTable()+'</div></section><p class="source-note">Procedencia inicial: <a href="https://www.afa.com.ar/newsroom/posts/seleccion-mayor-prelista-de-convocados" target="_blank" rel="noopener">AFA, prelista 2026</a> · candidatos adicionales curados para simulación. No se garantiza que todos estén activos o sean elegibles.</p>'
}
function scoutTable(){
 let term=norm(scoutSearch);let list=players.filter(p=>!term||norm(p.name+' '+(feedFor(p)?.club||p.club||'')+' '+(p.tag||'')+' '+p.roles.join(' ')).includes(term));
 const forms=new Map(list.map(p=>[p.id,clubFormSignal(p)]));
 let value=p=>scoutOrder==='form'?formDirection(forms.get(p.id)):scoutOrder==='minutes'?(feedFor(p)?.recentMinutes??-1):0;
 list.sort((a,b)=>scoutOrder==='priority'?compareCandidates(a,b,'priority'):scoutOrder==='name'?a.name.localeCompare(b.name):value(b)-value(a));
 return '<div class="table-wrap"><table><thead><tr><th>Jugador</th><th>Posición</th><th>Momento</th><th>Club de referencia</th><th>Min.</th><th>G+A</th><th>Fecha último partido</th><th>Estado</th></tr></thead><tbody>'+list.map(p=>{let f=feedFor(p);let ok=f?.status==='ok';return '<tr class="scout-row"><td><button class="text-player" data-action="profile:'+p.id+'"><strong>'+escape(p.name)+'</strong></button><small style="display:block;color:var(--muted)">'+(state.squad.includes(p.id)?'En tu lista · ':'')+(p.y||'Año pendiente')+(p.tag?' · '+escape(p.tag):'')+'</small>'+candidateBadge(p)+'</td><td><span class="pos '+p.group+'">'+escape(p.group==='U'?'Pendiente':p.roles.join(' / '))+'</span></td><td>'+formIndicatorHTML(forms.get(p.id))+'</td><td>'+escape(displayClub(p))+'</td><td>'+fmt(f?.recentMinutes)+'</td><td>'+((f?.recentGoals!=null&&f?.recentAssists!=null)?f.recentGoals+f.recentAssists:'—')+'</td><td>'+dateLabel(f?.latest)+'</td><td><span class="'+(ok?'live-tag':'stale-tag')+'">'+(ok?'Consultado '+dateLabel(f.updated):f?.status==='missing'?'Sin coincidencia':'Pendiente')+'</span></td></tr>'}).join('')+(list.length?'':'<tr><td colspan="8">No hay jugadores con ese filtro.</td></tr>')+'</tbody></table></div>'
}
function profileModal(id){
 let p=player(id);if(!p)return;let f=feedFor(p),ok=f?.status==='ok';
 const stat=(lab,val)=>'<div><small>'+lab+'</small><b>'+val+'</b></div>';
 const details=ok?'<div class="scout-detail">'+stat('Club según proveedor',escape(f.club||'—'))+stat('Últimos 5 · nota',fmt(f.recentAvg,2))+stat('Últimos 5 · minutos',fmt(f.recentMinutes))+stat('Últimos 5 · goles',fmt(f.recentGoals))+stat('Últimos 5 · asistencias',fmt(f.recentAssists))+stat('Último partido',dateLabel(f.latest))+'</div><p class="note">Consultado '+dateLabel(f.updated)+' · Fuente: <a class="data-link" href="'+sourceHost+'/es/player/'+encodeURIComponent(f.slug)+'" target="_blank" rel="noopener">AlmanacStats</a>. Los partidos pueden incluir club y selección. Las fichas del proveedor pueden estar atrasadas y discrepar del club editorial; se indica la última aparición publicada.</p><div class="table-wrap" style="margin:14px 0"><table><thead><tr><th>Fecha</th><th>Rival</th><th>Min.</th><th>G</th><th>A</th><th>Nota</th></tr></thead><tbody>'+(f.matches||[]).map(m=>'<tr><td>'+dateLabel(m.date)+'</td><td>'+escape(m.opponent)+'</td><td>'+fmt(m.min)+'</td><td>'+fmt(m.goals)+'</td><td>'+fmt(m.assists)+'</td><td>'+fmt(m.rating,2)+'</td></tr>').join('')+'</tbody></table></div><h3>Estadísticas de carrera disponibles</h3><div class="scout-detail">'+stat('Duelos ganados %',fmt(f.stats.duels))+stat('Duelos / 90',fmt(f.stats.duels90,2))+stat('Entradas / 90',fmt(f.stats.tackles90,2))+stat('Intercepciones / 90',fmt(f.stats.interceptions90,2))+stat('Pases / 90',fmt(f.stats.passes90,2))+stat('Pases clave / 90',fmt(f.stats.key90,2))+'</div><p class="note">Muestra histórica de '+fmt(f.stats.sample)+' partidos registrados por la fuente; no corresponde necesariamente a la temporada actual. No hay datos físicos de velocidad.</p>':'<p class="notice">'+escape(f?.issue||'Todavía no hay datos en línea para este jugador.')+' La valoración '+attrs(p).rating+' es un parámetro de simulación, no una nota real.</p>';
 modal(p.name,'<div class="row-actions" style="margin-bottom:10px">'+btn('Editar ficha','editplayer:'+p.id,'secondary',state.match?'disabled':'')+btn('Registrar novedad','playernote:'+p.id,'primary')+'</div><div class="pill-summary"><span class="badge">'+escape(p.roles.join(' / '))+'</span><span class="badge">Nac. '+(p.y||'pendiente')+'</span><span class="badge">Juego '+gameLevel(p)+' / 100 · base '+attrs(p).rating+'</span></div>'+candidateDossier(p)+radarProfile(p)+clubPositionPanel(p)+latestClubPanel(p)+details+'<hr style="border:0;border-top:1px solid var(--line);margin:16px 0"><label for="profile-slug" style="font-weight:700;font-size:13px">Identificador de la ficha (o enlace de AlmanacStats)</label><input id="profile-slug" style="width:100%;margin:7px 0 12px" value="'+escape(feedLinks[feedKey(p)]||p.slug||slugify(p.name))+'"><div class="row-actions">'+btn('Vincular ficha','linkslug:'+p.id,'secondary')+btn('Consultar datos','syncplayer:'+p.id,'primary',syncing?'disabled':'')+btn(state.squad.includes(id)?'Quitar de convocatoria':'Convocar','call:'+id,'secondary',state.match?'disabled':'')+btn('Archivar candidato','archive:'+id,'danger',state.match?'disabled':'')+'</div><p class="note" style="margin-top:12px">Verificamos nombre y año cuando el proveedor los informa. Los datos de juego y la elegibilidad siguen sujetos a revisión manual.</p>');
 loadClubPositions(p);
}
function linkSlug(id){let p=player(id),el=$('#profile-slug');if(!p||!el)return;let value=el.value.trim();try{if(value.startsWith('http')){let u=new URL(value);if(!['almanacstats.com','www.almanacstats.com','api.almanacstats.com'].includes(u.hostname))throw Error();let m=u.pathname.match(/(?:\/player\/)([a-z0-9-]+)/);if(!m)throw Error();value=m[1]}if(!/^[a-z0-9-]{2,100}$/.test(value))throw Error();feedLinks[feedKey(p)]=value;put('argentina2030-feed-links-v1',feedLinks);delete feedCache[feedKey(p)];put('argentina2030-public-feed-v1',feedCache);notify('Identificador vinculado. Consultá la ficha.');profileModal(id)}catch{notify('Introducí un identificador o enlace válido de AlmanacStats.')}}
const roleOptions=['POR','DFC','LD','LE','MD','MC','MP','ED','EI','DC'];
function addPlayerModal(prefill={}){
 const id=prefill.id||'',editing=!!id,roles=(prefill.roles||[prefill.role||'']).filter(r=>r!=='PD').join(',');
 modal(editing?'Editar ficha':'Añadir candidato','<p class="note">'+(editing?'Modificá los datos de tu copia. No cambia la base común.':'Solo el nombre es obligatorio. Completá los demás campos cuando dispongas de los datos.')+'</p><div class="settings-field"><label for="add-name">Nombre y apellido</label><input id="add-name" data-edit-id="'+escape(id)+'" maxlength="80" value="'+escape(prefill.name||'')+'" placeholder="Nombre completo" autocomplete="off"></div><div class="settings-field"><label for="add-role">Posiciones (opcional; principal primero)</label><input id="add-role" list="role-options" value="'+escape(roles)+'" placeholder="Ej.: ED, MP"><datalist id="role-options">'+roleOptions.map(r=>'<option value="'+r+'"></option>').join('')+'</datalist><small class="note">POR · DFC · LD · LE · MD · MC · MP · ED · EI · DC. Podés indicar varias separadas por coma.</small></div><div class="settings-field"><label for="add-year">Año de nacimiento (opcional)</label><input id="add-year" type="number" min="1950" max="2026" value="'+escape(String(prefill.year||prefill.y||''))+'" placeholder="Sin dato"></div><div class="settings-field"><label for="add-club">Club (opcional)</label><input id="add-club" maxlength="100" value="'+escape(prefill.club||'')+'"></div><div class="settings-field"><label for="add-tag">Etiqueta (opcional)</label><input id="add-tag" maxlength="80" value="'+escape(prefill.tag||'')+'" placeholder="Sub-20 2027, seguimiento, etc."></div><details class="add-extra"><summary>Opciones de datos y simulación</summary><div class="settings-field"><label for="add-rating">Valor del juego (estimación, no nota real)</label><input id="add-rating" type="number" min="50" max="99" value="'+escape(prefill.rating??70)+'"></div><div class="settings-field"><label for="add-slug">Identificador o URL de AlmanacStats (opcional)</label><input id="add-slug" placeholder="nombre-apellido" value="'+escape(prefill.slug||'')+'"></div>'+btn('Buscar ficha y autocompletar','lookupnew','secondary block')+'</details><div id="add-feedback" class="form-feedback" role="alert"></div><div class="row-actions" style="margin-top:12px">'+(editing?btn('Guardar cambios','confirmedit:'+id,'primary'):!state.match&&state.squad.length<MAX_SQUAD?btn('Añadir al mapa','confirmaddcall','primary')+btn('Guardar como candidato','confirmadd','secondary'):btn('Guardar como candidato','confirmadd','primary'))+'</div>',true);
}
function addError(message){const e=$('#add-feedback');if(e)e.textContent=message;notify(message)}
function confirmAdd(call=false,editId=''){
 const name=$('#add-name')?.value.trim(),rawYear=$('#add-year')?.value.trim(),year=rawYear?Number(rawYear):null,role=$('#add-role')?.value.trim(),rating=Number($('#add-rating')?.value||70),slugRaw=$('#add-slug')?.value.trim()||'',slug=safeSlug(slugRaw),club=$('#add-club')?.value.trim()||'',tag=$('#add-tag')?.value.trim()||'';
 if(!name||name.length>80||/[<>]/.test(name)||!slugify(name))return addError('Ingresá un nombre válido.');
 if(year!==null&&(!Number.isInteger(year)||year<1950||year>2026))return addError('El año debe tener cuatro cifras entre 1950 y 2026, o quedar vacío.');
 if(!Number.isInteger(rating)||rating<50||rating>99)return addError('El valor simulado debe estar entre 50 y 99.');
 if(slugRaw&&!slug)return addError('El vínculo opcional debe ser un identificador o URL de AlmanacStats. Podés dejarlo vacío.');
 const row=rowFromFields(name,year,role,club,tag,slug||'',rating);
 if(!row)return addError('Si completás la posición, usá un código válido: POR, DFC, LD, LE, MD, MC, MP, ED, EI o DC.');
 const existing=buildPlayers(teamCode,true).find(p=>p.id!==editId&&norm(p.name)===norm(name));
 if(existing){
   if(archived.ARG.includes(existing.id)){if(state.match)return addError('El candidato está archivado. Terminá el partido para rehabilitarlo.');archived.ARG=archived.ARG.filter(i=>i!==existing.id);put('argentina2030-archived',archived);players=buildPlayers(teamCode);if(!state.playerData[existing.id])state.playerData[existing.id]={rating:existing.rating,fitness:98,form:70,caps:0,goals:0}}
   if(call&&state.squad.length<MAX_SQUAD&&!state.squad.includes(existing.id))addSquadPlayer(existing.id);
   render();profileModal(existing.id);return notify('Ese jugador ya estaba en la base. Abrimos su ficha.');
 }
 if(editId){
   if(state.match)return addError('Finalizá el partido antes de editar.');
   const old=player(editId);if(!old)return addError('No se encontró la ficha.');
   const data={name,y:year,group:row[3],roles:row[4].split(','),rating,potential:Math.max(old.potential,rating),slug:slug||null,club,tag};
   if(!put('argentina2030-player-edits-v1',{...playerEdits,[editId]:data}))return addError('No se pudo guardar en este navegador. Revisá el almacenamiento.');
   playerEdits[editId]=data;state.playerData[editId].rating=rating;players=buildPlayers(teamCode);
   if(old.slug!==data.slug){delete feedCache[feedKey(old)];delete feedLinks[feedKey(old)];put('argentina2030-public-feed-v1',feedCache);put('argentina2030-feed-links-v1',feedLinks)}
   render();profileModal(editId);return notify('Ficha actualizada.');
 }
 const id=row[0];if(!put('argentina2030-added',{...additions,ARG:additions.ARG.concat([row])}))return addError('No se pudo guardar en este navegador. Revisá el almacenamiento.');
 additions.ARG.push(row);players=buildPlayers(teamCode);state.playerData[id]={rating,fitness:98,form:70,caps:0,goals:0};
 if(call&&state.squad.length<MAX_SQUAD)addSquadPlayer(id);search=name;filter='all';candidateScope='all';candidatePosition='all';showOnly=false;save();closeModal();go('squad');notify(name+(call&&state.squad.includes(id)?' agregado y convocado.':' agregado a la base.'));
}
function planContext(){let selected=copaPlanFixtures().find(f=>f.slot===planSlot&&f.op!=='TBD');return selected||upcoming()||{op:'TBD',label:'Plan general'}}
const planKey=f=>f?.slot||'cycle-'+currentStage().year+'-'+(f?.op||'TBD');
const PLAN_FIELDS=[['ball','Con balón · salida, progresión y finalización'],['without','Sin balón · bloque, presión y coberturas'],['transition','Transiciones · pérdida y recuperación'],['deadball','Pelota parada'],['ideas','Relaciones, argumentos y tareas de entrenamiento']];
function planData(){const f=planContext(),key=planKey(f);return {key,op:f.op||'TBD',rival:loc(teams[f.op]?.name||'Rival por definir'),date:f.date||'',window:f.range||'',...plans[key]}}
function planHTML(plan=planData()){return '<div class="plan-preview"><p class="note">'+escape(plan.rival||'Rival por definir')+(plan.window?' · '+escape(plan.window):'')+'</p>'+PLAN_FIELDS.filter(([k])=>plan[k]).map(([k,label])=>'<section><b>'+label+'</b><p>'+escape(plan[k])+'</p></section>').join('')+(!PLAN_FIELDS.some(([k])=>plan[k])?'<p class="note">Todavía no hay observaciones tácticas guardadas.</p>':'')+'</div>'}
function planModal(){const f=planContext(),d=planData(),known=state.fixtures.filter(q=>q.op!=='TBD'&&q.slot);
 modal('Plan de partido por rival','<p class="note">Tu plan queda en este navegador. Para enviarlo a un compañero, usá la propuesta cifrada. No se publica en el chat de Iglu.</p>'+ (known.length?'<div class="settings-field"><label for="plan-rival">Rival / ventana</label><select id="plan-rival">'+known.map(q=>'<option value="'+escape(q.slot)+'" '+(q.slot===f.slot?'selected':'')+'>'+escape(loc(teams[q.op].name))+' · '+escape(nextLabel(q)||q.range)+'</option>').join('')+'</select></div>':'')+PLAN_FIELDS.map(([key,label])=>'<div class="settings-field"><label for="plan-'+key+'">'+label+'</label><textarea id="plan-'+key+'" rows="3" maxlength="1200" placeholder="Escribí tus ideas…">'+escape(d[key]||'')+'</textarea></div>').join('')+'<div class="form-feedback" id="plan-error" role="alert"></div>'+btn('Guardar plan','saveplan','primary block'),true)
}
function savePlan(){const f=planContext(),key=planKey(f),next={};for(const [k] of PLAN_FIELDS)next[k]=String($('#plan-'+k)?.value||'').trim().slice(0,1200);
 if(!put('argentina2030-plans-v1',{...plans,[key]:next})){ $('#plan-error').textContent='No se pudo guardar el plan.';return}
 plans[key]=next;closeModal();render();notify('Plan de partido guardado localmente.');
}
function shareObject(){return {format:'argentina2030-list-v2',team:teamCode,manager:state.manager,year:currentStage().year,formation:state.formation,tactics:{...state.tactics},squad:state.squad.map(id=>{let p=player(id);return {id:p.id,name:p.name,y:p.y,group:p.group,roles:p.roles,rating:attrs(p).rating}}),lineup:[...state.lineup],proposal:{role:proposalRole,plan:planData(),buildShape:boardsFor().buildShape==='4-3-1-2'?'4-3-1-2':'4-2-3-1',squadMap:squadPositions(),squadLinks:cleanLinks(state.squadLinks,state.squad),rivals:cleanRivals(boardsFor().rivals),annotations:cleanBoardAnnotations(boardsFor().annotations),boards:Object.fromEntries(phases.map(phase=>[phase,Object.fromEntries(state.lineup.flatMap((id,i)=>id?[[id,boardPoint(phase,i)]]:[]))])),numbers:Object.fromEntries(state.squad.flatMap(id=>shirtNumber(id)!==null?[[id,shirtNumber(id)]]:[]))}}}
const shareJson=()=>JSON.stringify(shareObject(),null,2);
function saveFile(name,body,type){let url=URL.createObjectURL(new Blob([body],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
async function clipboardCopy(text){try{await navigator.clipboard.writeText(text);notify('Copiado. Podés enviarlo a otro integrante.')}catch{let inp=document.createElement('textarea');inp.value=text;inp.style.position='fixed';inp.style.left='-9999px';document.body.append(inp);inp.select();let ok=false;try{ok=document.execCommand('copy')}catch{}inp.remove();if(ok)notify('Copiado.');else modal('Copiar y compartir','<textarea class="share-code" readonly>'+escape(text)+'</textarea><p class="note">Seleccioná todo el texto y copialo manualmente.</p>')}}
function copyCode(){clipboardCopy(shareJson())}
function humanList(){return [nationalName()+' · Convocatoria '+currentStage().year,state.manager,'',...state.squad.map(id=>(state.lineup.includes(id)?'★ ':'• ')+(shirtNumber(id)!==null?shirtNumber(id)+' · ':'')+player(id).name)].join('\n')}
function downloadCsv(){let rows=[['Jugador','Posición','Año','Titular','Momento'],...state.squad.map(id=>{let p=player(id);return [p.name,p.roles.join('/'),p.y,state.lineup.includes(id)?'Sí':'No',formDirectionLabel(clubFormSignal(p))]})];saveFile('convocatoria-'+teamCode.toLowerCase()+'-'+currentStage().year+'.csv','\ufeff'+rows.map(r=>r.map(v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"').join(';')).join('\n'),'text/csv;charset=utf-8')}
function exportGame(){saveFile('partida-'+teamCode.toLowerCase()+'-'+currentStage().year+'.json',JSON.stringify({format:'argentina2030-game-v2',team:teamCode,career:state,additions:additions[teamCode]||[]},null,2),'application/json')}
function safePlan(d){if(!d||typeof d!=='object')return null;let plan={};for(const k of ['key','op','rival','date','window',...PLAN_FIELDS.map(x=>x[0])])if(typeof d[k]==='string')plan[k]=d[k].slice(0,1200);return plan}
function cleanProposal(d){const p=d.proposal;if(p&&typeof p==='object'){let ids=new Set(d.squad.map(p=>p.id));let boards=Object.fromEntries(phases.map(phase=>[phase,Object.fromEntries(Object.entries(p.boards?.[phase]||{}).filter(([id,v])=>ids.has(id)&&validPoint(v)).map(([id,v])=>[id,{x:v.x,y:v.y}]))]));let numbers=Object.fromEntries(Object.entries(p.numbers||{}).filter(([id,n])=>ids.has(id)&&Number.isInteger(n)&&n>=1&&n<=99));d.proposal={buildShape:p.buildShape==='4-3-1-2'?'4-3-1-2':'4-2-3-1',role:typeof p.role==='string'?p.role.slice(0,60):'Integrante',plan:safePlan(p.plan),squadMap:cleanSquadPositions(p.squadMap,d.squad.map(q=>q.id)),squadLinks:cleanLinks(p.squadLinks,d.squad.map(q=>q.id)),rivals:cleanRivals(p.rivals),annotations:cleanBoardAnnotations(p.annotations),boards,numbers}}else d.proposal=null;return d}
function proposalPreview(d){if(!d?.squad||!formations[d.formation])return '';return '<div class="received-squad-map"><h3>Mapa de convocados</h3>'+squadMapHTML(d)+'</div><div class="two-boards received-boards">'+phases.map(phase=>'<div><h3>'+phaseName[phase]+'</h3>'+boardHTML(phase,d)+'</div>').join('')+'</div>'+(d.proposal?.plan&&PLAN_FIELDS.some(([key])=>d.proposal.plan[key])?planHTML(d.proposal.plan):'')}

function inboxHTML(){
 return '<p class="note">Abrí el enlace de un integrante y guardá su propuesta aquí. La bandeja se conserva en este navegador, no se publica en el servidor.</p>'+(inbox.length?inbox.map((q,i)=>'<article class="activity-row"><div><b>'+escape(q.data.manager)+'</b><p class="note">'+escape(q.data.proposal?.role||'Integrante')+' · '+escape(q.data.proposal?.plan?.rival||'Selección')+' · '+q.data.formation+' · '+q.data.squad.length+' jugadores</p><small>'+escape(new Date(q.at).toLocaleDateString('es-AR'))+'</small></div><div class="row-actions">'+btn('Ver','openproposal:'+i,'secondary small')+btn('Quitar','removeproposal:'+i,'secondary small')+'</div></article>').join('')+'<div class="row-actions" style="margin-top:12px">'+btn('Exportar propuestas','exportinbox','secondary')+'</div>':'<p class="notice" style="margin-top:12px">Aún no guardaste propuestas recibidas.</p>');
}
function saveProposal(){if(!peer||peer.kind!=='list')return;let data=JSON.parse(JSON.stringify(peer.data)),sig=JSON.stringify(data);if(inbox.some(x=>JSON.stringify(x.data)===sig))return notify('Ya guardaste esta propuesta.');const q={at:Date.now(),data};let next=[q,...inbox].slice(0,100);if(!put('argentina2030-inbox-v1',next))return notify('No se pudo guardar. Exportá tus propuestas.');inbox.splice(0,inbox.length,...next);render();notify('Propuesta guardada en tu bandeja.')}
function squadProposals(){
 const valid=state.squad.length>=MIN_SQUAD&&state.squad.length<=MAX_SQUAD,disabled=valid?'':'disabled';
 return '<section class="squad-proposals stack" id="squad-propuestas" aria-label="Propuestas de convocatoria" tabindex="-1">'+block('Tu convocatoria','<div class="formation-row"><div><h3>'+escape(state.manager)+'</h3><p class="note">'+state.squad.length+' convocados</p></div></div><div class="settings-field share-role"><label for="proposal-role">Participás como</label><select id="proposal-role">'+['Integrante','Cuerpo técnico','Jugador','Analista','Otro'].map(x=>'<option '+(proposalRole===x?'selected':'')+'>'+x+'</option>').join('')+'</select></div><div class="row-actions" style="margin:12px 0">'+btn('WhatsApp','whatsapp','whatsapp',disabled)+btn('Copiar enlace','sharelink','secondary',disabled)+btn('Cifrar propuesta','encryptmodal','secondary',disabled)+'</div><p class="note">Compartí una copia de tu lista y tus pizarras. Se requieren 22–30 convocados.</p><details class="proposal-export"><summary>Más opciones</summary><div class="row-actions" style="margin:10px 0">'+btn('Copiar solo lista','sharetext','secondary',disabled)+btn('Descargar CSV','sharecsv','secondary',disabled)+btn('Descargar JSON','sharejson','secondary',disabled)+btn('Descargar partida','sharegame','secondary')+'</div><textarea class="share-code" readonly aria-label="Código de convocatoria">'+escape(shareJson())+'</textarea>'+btn('Copiar código','sharecopy','secondary',disabled)+'<p class="note">Los enlaces simples pueden ser vistos por quien los reciba. Cifrá la propuesta si contiene información interna.</p></details>')+
 block('Recibir propuesta','<textarea id="share-input" class="share-code" placeholder="Pegar código o JSON de una convocatoria…" aria-label="Código o JSON recibido"></textarea><div class="row-actions" style="margin-top:10px">'+btn('Comparar','readshare','primary')+btn('Abrir archivo','sharefile','secondary')+'</div><input id="share-file" type="file" accept="application/json,.json,.txt" hidden>') +block('Propuestas recibidas · '+inbox.length,inboxHTML())+'</section>';
}

function validateRow(p){return p&&typeof p.id==='string'&&!['__proto__','constructor','prototype'].includes(p.id)&&/^[\p{L}\p{N}_-]{1,120}$/u.test(p.id)&&typeof p.name==='string'&&p.name.length<=80&&!/[<>]/.test(p.name)&&(p.y===null||Number.isInteger(p.y)&&p.y>=1950&&p.y<=2026)&&['GK','D','M','F','U'].includes(p.group)&&Array.isArray(p.roles)&&p.roles.length>=1&&p.roles.length<=5&&p.roles.every(r=>(['POR','DFC','LD','LE','MD','MC','MP','ED','EI','DC'].includes(r)||r==='PD'&&p.group==='U'&&p.roles.length===1))&&Number.isFinite(p.rating)&&p.rating>=50&&p.rating<=99}
function readShare(raw=$('#share-input').value){
 try{if(raw.length>700000)throw Error('Archivo demasiado grande');let obj=JSON.parse(raw);
 if(obj.format==='argentina2030-game-v2'){if(obj.team!=='ARG'||!obj.career||!Array.isArray(obj.career.squad)||!Array.isArray(obj.career.lineup)||!obj.career.playerData||!Array.isArray(obj.career.records)||!Array.isArray(obj.career.history)||!Array.isArray(obj.career.fixtures)||!Object.hasOwn(formations,obj.career.formation)||!Number.isInteger(obj.career.cycle)||obj.career.cycle<0||obj.career.cycle>2||typeof obj.career.manager!=='string')throw Error('Partida no válida');peer={kind:'game',data:obj};}
 else {if(obj.format!=='argentina2030-list-v2'||obj.team!=='ARG'||!Array.isArray(obj.squad)||obj.squad.length<MIN_SQUAD||obj.squad.length>MAX_SQUAD||!obj.squad.every(p=>validateRow(p))||!Array.isArray(obj.lineup)||obj.lineup.length!==11||!obj.lineup.every(x=>x===null||obj.squad.some(p=>p.id===x))||!Object.hasOwn(formations,obj.formation)||typeof obj.manager!=='string'||obj.manager.length>60||/[<>]/.test(obj.manager)||new Set(obj.squad.map(p=>p.id)).size!==obj.squad.length||new Set(obj.squad.map(p=>norm(p.name))).size!==obj.squad.length)throw Error('Formato de lista no válido');peer={kind:'list',data:cleanProposal(obj)}}
 render();if(page==='share')focusSquadProposal();notify('Comparación preparada.');
 }catch(err){notify('No se pudo importar: '+String(err.message).slice(0,100))}
}
function comparisonHTML(){
 let d=peer.data,team=teams[d.team].name;
 if(peer.kind==='game'){let c=d.career;return block('Partida recibida','<p><b>'+escape(c.manager)+'</b> · '+team+'</p><p class="note">'+c.records.length+' partidos del ciclo actual · '+c.formation+'</p><p class="notice" style="margin:12px 0">Adoptar esta partida reemplazará el progreso de '+team+' en tu navegador. Exportá tu partida antes de continuar.</p><div class="row-actions">'+btn('Adoptar carrera','confirmgame','primary',state.match?'disabled':'')+btn('Descartar','clearshare')+'</div>')}
 let mine=new Set(state.squad.map(id=>norm(player(id).name))),theirs=new Set(d.squad.map(p=>norm(p.name))),common=d.squad.filter(p=>mine.has(norm(p.name))),theirOnly=d.squad.filter(p=>!mine.has(norm(p.name))),myOnly=state.squad.filter(id=>!theirs.has(norm(player(id).name))).map(id=>player(id));
 const group=(title,ps)=>'<div><b>'+title+' · '+ps.length+'</b><p>'+escape(ps.map(p=>p.name).join(', ')||'—')+'</p></div>';
 return block('Lista de '+escape(d.manager),'<div class="proposal-received-head"><p class="note">'+escape(d.proposal?.role||'Integrante')+' · '+d.squad.length+' convocados'+(d.proposal?.plan?.rival?' · '+escape(d.proposal.plan.rival):'')+'</p><div class="row-actions">'+btn('Guardar propuesta','saveproposal','primary')+btn('Cerrar','clearshare','secondary')+'</div></div>'+proposalPreview(d)+'<div class="share-list" style="margin:14px 0">'+group('Coincidencias',common)+group('Solo en la lista recibida',theirOnly)+group('Solo en tu lista',myOnly)+'</div>'+(d.team!==teamCode?'<p class="notice">La lista es de '+team+'. Cambiá de selección antes de adoptarla.</p>':'<div class="row-actions">'+btn('Adoptar lista, dorsales y pizarras','adoptshare','secondary',state.match?'disabled':'')+'</div>'))
}
function tacticsSafe(v){const result={};for(const [k,l,opts] of tacticsConfig)result[k]=opts.some(([a])=>a===v?.[k])?v[k]:opts[0][0];return result}
function adoptShare(){
 if(!peer||peer.kind!=='list'||peer.data.team!==teamCode||state.match)return;const d=peer.data,map=Object.create(null);if(d.squad.some(q=>buildPlayers(teamCode,true).some(p=>norm(p.name)===norm(q.name)&&archived[teamCode].includes(p.id))))return notify('Hay jugadores archivados. Rehabilitalos antes de adoptar la lista.');
 for(let q of d.squad){let existing=players.find(p=>norm(p.name)===norm(q.name)&&(p.y===null||q.y===null||Math.abs(p.y-q.y)<=1));if(existing){map[q.id]=existing.id;continue}let id='custom-'+slugify(q.name)+'-'+q.y;additions[teamCode].push([id,q.name,q.y,q.group,q.roles.join(','),q.rating,Math.min(99,q.rating+7),null]);map[q.id]=id;state.playerData[id]={rating:q.rating,fitness:98,form:70,caps:0,goals:0};}
 put('argentina2030-added',additions);players=buildPlayers(teamCode);stashRoster();state.squad=[...new Set(d.squad.map(p=>map[p.id]))];state.squadLinks=cleanLinks((d.proposal?.squadLinks||[]).map(pair=>pair.map(id=>map[id])),state.squad);state.squadPositions=fillSquadPositions(state.squad,Object.fromEntries(Object.entries(d.proposal?.squadMap||{}).filter(([id])=>map[id]).map(([id,v])=>[map[id],v])));state.formation=d.formation;state.tactics=tacticsSafe(d.tactics);state.lineup=d.lineup.map(id=>map[id]||null);if(d.proposal){const f=planContext(), matching=d.proposal.plan?.op===f.op;state.shirtOverrides||={};Object.entries(d.proposal.numbers||{}).forEach(([id,n])=>{if(map[id])state.shirtOverrides[map[id]]=n});if(matching){const b=boardsFor();b.buildShape=d.proposal.buildShape==='4-3-1-2'?'4-3-1-2':'4-2-3-1';b.rivals=cleanRivals(d.proposal.rivals);b.annotations=cleanBoardAnnotations(d.proposal.annotations);for(const phase of phases)b[phase]=Object.fromEntries(Object.entries(d.proposal.boards?.[phase]||{}).filter(([id])=>map[id]).map(([id,v])=>[map[id],v]));if(d.proposal.plan){const key=planKey(f),next={...plans[key]};for(const [k] of PLAN_FIELDS)if(d.proposal.plan[k])next[k]=d.proposal.plan[k];if(put('argentina2030-plans-v1',{...plans,[key]:next}))plans[key]=next}}}peer=null;save();go('squad');notify('Lista de colega adoptada. Resultados propios conservados.')
}
function safeGameShape(c,ps){
 const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 const plain=(v,len=100)=>typeof v==='string'&&v.length<=len&&!/[<>]/.test(v);
 const validFixture=f=>f&&teams[f.op]&&['group','knockout','friendly'].includes(f.kind)&&plain(f.label,70)&&integer(f.day,1,31)&&plain(f.month,10)&&typeof f.home==='boolean'&&(!f.other||Array.isArray(f.other)&&f.other.length===2&&f.other.every(id=>teams[id]))&&(!('knockout'in f)||integer(f.knockout,0,5));
 const validRecord=r=>r&&teams[r.op]&&integer(r.gf,0,40)&&integer(r.ga,0,40)&&plain(r.label,70)&&plain(r.stage,80)&&plain(r.month,10)&&integer(r.year,2027,2030)&&(!r.pens||/^\d{1,2}–\d{1,2}$/.test(r.pens))&&(!r.other||Array.isArray(r.other)&&r.other.length===4&&teams[r.other[0]]&&teams[r.other[1]]&&integer(r.other[2],0,40)&&integer(r.other[3],0,40));
 if(!integer(c.morale,0,100)||typeof c.stageDone!=='boolean'||typeof c.done!=='boolean'||!plain(c.stageResult,100)||!c.fixtures.every(validFixture)||!c.records.every(validRecord)||c.records.length>c.fixtures.length||!c.history.every(h=>h&&plain(h.name,80)&&integer(h.year,2027,2030)&&plain(h.outcome,100)&&Array.isArray(h.records)&&h.records.every(validRecord)))return false;
 for(const p of ps){let x=c.playerData[p.id];if(x&&(!integer(x.rating,50,99)||!integer(x.fitness,0,100)||!integer(x.form,0,100)||!integer(x.caps,0,200)||!integer(x.goals,0,500)))return false}
 if(c.match){let m=c.match;if(!validFixture(m.fixture)||!integer(m.minute,0,90)||!integer(m.gf,0,40)||!integer(m.ga,0,40)||!integer(m.subs,0,5)||!Array.isArray(m.events)||!m.events.every(e=>e&&integer(e.minute,0,90)&&plain(e.text,500)&&['info','goal','against','sub','save'].includes(e.type))||!Array.isArray(m.used)||!Array.isArray(m.goals)||!m.used.every(id=>ps.some(p=>p.id===id))||!m.goals.every(id=>ps.some(p=>p.id===id))||!['shots','oppShots','on','oppOn','xg','oppXg','pos'].every(k=>typeof m[k]==='number'&&Number.isFinite(m[k])&&m[k]>=0&&m[k]<=100))return false;}
 return true;
}
function confirmGame(){
 if(!peer||peer.kind!=='game'||peer.data.team!=='ARG')return;const d=peer.data,code=d.team,existing=storage('argentina2030-campaign-'+code,null);if(existing?.match)return notify('Finalizá el partido en curso antes de reemplazar esa campaña.');
 const rows=Array.isArray(d.additions)?d.additions.filter(r=>Array.isArray(r)&&r.length>=7&&validateRow({id:r[0],name:r[1],y:r[2],group:r[3],roles:String(r[4]).split(','),rating:r[5]})).slice(0,300):[];
 const oldAdd=additions[code]||[];for(const r of rows){if(typeof r[7]!=='string'||!/^[a-z0-9-]{2,100}$/.test(r[7]))r[7]=null;r[8]=typeof r[8]==='string'?r[8].slice(0,100):'';r[9]=typeof r[9]==='string'?r[9].slice(0,80):''}additions[code]=oldAdd.concat(rows.filter(r=>!oldAdd.some(x=>x[0]===r[0])));
 const c=d.career,ps=buildPlayers(code),ids=new Set(ps.map(p=>p.id));
 if(!safeGameShape(c,ps)||c.squad.length>MAX_SQUAD||!c.squad.every(id=>ids.has(id))||c.lineup.length!==11||!c.lineup.every(id=>id===null||c.squad.includes(id))||!Array.isArray(c.fixtures)||!c.fixtures.every(f=>teams[f.op]&&['group','knockout','friendly'].includes(f.kind))||!c.records.every(r=>teams[r.op]&&Number.isFinite(r.gf)&&Number.isFinite(r.ga))){additions[code]=oldAdd;return notify('La partida contiene jugadores o partidos incompatibles.')}
 c.team=code;c.manager=c.manager.slice(0,40);c.tactics=tacticsSafe(c.tactics);for(let p of ps)if(!c.playerData[p.id])c.playerData[p.id]={rating:p.rating,fitness:98,form:70,caps:0,goals:0};
 put('argentina2030-added',additions);put('argentina2030-campaign-'+code,c);peer=null;
 players=buildPlayers(code);state=readCampaign();closeModal();go('home');notify('Carrera importada en una copia local.')
}
function confirmGameModal(){modal('¿Adoptar esta carrera?','<p class="notice">Esta acción sustituye el progreso de esa selección en tu navegador. Si lo querés conservar, exportalo antes.</p><div class="row-actions" style="margin-top:14px">'+btn('Cancelar','close')+btn('Reemplazar carrera','replacegame','danger')+'</div>')}
function validSquad(){if(state.squad.length<MIN_SQUAD||state.squad.length>MAX_SQUAD){notify('Necesitás entre 22 y 30 convocados para confirmar o compartir.');return false}return true}
function safeSlug(value){let x=String(value||'').trim();if(x.startsWith('https://')){try{const u=new URL(x);if(!['almanacstats.com','www.almanacstats.com','api.almanacstats.com'].includes(u.hostname))return '';x=u.pathname.match(/\/player\/([a-z0-9-]+)/)?.[1]||''}catch{return ''}}return /^[a-z0-9-]{2,100}$/.test(x)?x:''}
function archiveModal(id){const p=player(id);if(!p||state.match)return;modal('Archivar candidato','<p>Retirá a <b>'+escape(p.name)+'</b> del universo activo de '+nationalName()+'. También se quitará de la convocatoria y del once. Se podrá recuperar desde Convocatoria → Administrar jugadores → Ver archivados.</p><div class="row-actions" style="margin-top:16px">'+btn('Cancelar','close')+btn('Archivar','archiveconfirm:'+id,'danger')+'</div>')}
function archivePlayer(id){if(state.match||!player(id))return;archived[teamCode].push(id);put('argentina2030-archived',archived);players=buildPlayers(teamCode);state.squad=state.squad.filter(i=>i!==id);if(state.squadPositions)delete state.squadPositions[id];state.lineup=state.lineup.map(i=>i===id?null:i);closeModal();render();notify('Jugador archivado.')}
function archiveList(){const ps=buildPlayers(teamCode,true).filter(p=>archived[teamCode].includes(p.id));modal('Candidatos archivados','<p class="note">Quitados de la lista activa de este navegador. Se pueden rehabilitar.'+(teamCode==='ARG'?' Messi y Otamendi no figuran en la base inicial; las altas son libres.':'')+'</p><div class="choose-list">'+(ps.length?ps.map(p=>'<div class="choose-row"><div><b>'+escape(p.name)+'</b><small>'+escape(p.roles.join('/'))+'</small></div>'+btn('Rehabilitar','restore:'+p.id)+'</div>').join(''):'<p class="note">No hay candidatos archivados manualmente.</p>')+'</div>')}
function restorePlayer(id){if(state.match)return notify('Finalizá el partido antes de editar el universo.');archived[teamCode]=archived[teamCode].filter(i=>i!==id);put('argentina2030-archived',archived);players=buildPlayers(teamCode);let p=player(id);if(p&&!state.playerData[id])state.playerData[id]={rating:p.rating,fitness:98,form:70,caps:0,goals:0};render();archiveList();notify('Jugador rehabilitado.')}
function rowFromFields(name,y,role,club='',tag='',slug='',rat=70){
 const allowed=['POR','DFC','LD','LE','MD','MC','MP','ED','EI','DC'];const r=String(role||'').toUpperCase().trim().split(/[\/,]/).map(x=>x.trim()).filter(Boolean);if(!r.length)r.push('PD');
 if(!name||name.length>80||/[<>]/.test(name)||!(y===null||Number.isInteger(y)&&y>=1950&&y<=2026)||!r.length||r.length>5||!r.every(x=>allowed.includes(x)||x==='PD'&&r.length===1))return null;
 const first=r[0],g=first==='PD'?'U':first==='POR'?'GK':['LD','LE','DFC'].includes(first)?'D':['MC','MD','MP'].includes(first)?'M':'F';
 return ['custom-'+slugify(name).slice(0,80)+'-'+(y??'sd'),name,y,g,r.join(','),rat,Math.min(99,rat+7),safeSlug(slug)||null,String(club).slice(0,100),String(tag).slice(0,80)];
}
function addRows(rows){
 const names=new Set(buildPlayers(teamCode,true).map(p=>norm(p.name)));let count=0,dupes=[];
 for(const r of rows){if(!r||names.has(norm(r[1]))){if(r)dupes.push(r[1]);continue}names.add(norm(r[1]));additions[teamCode].push(r);state.playerData[r[0]]={rating:r[5],fitness:98,form:70,caps:0,goals:0};count++}
 put('argentina2030-added',additions);players=buildPlayers(teamCode);render();return {count,dupes};
}
function bulkModal(){modal('Carga múltiple de candidatos','<p class="note">Pegá una fila por jugador: <b>Nombre; año (opcional); posición; club (opcional)</b>. Para incluir una lista de Sub-20, asigná la misma etiqueta. Antes de incorporar se validan duplicados y posiciones, sin inventar datos.</p><div class="settings-field"><label>Etiqueta del grupo</label><input id="bulk-tag" maxlength="80" placeholder="Ej.: Sub-20 2027"></div><textarea id="bulk-input" class="share-code" placeholder="Nombre Apellido; 2007; MC; Club&#10;Nombre Apellido; 2008; DFC; Club"></textarea><p class="note">Posiciones: POR, DFC, LD, LE, MD, MC, MP, ED, EI, DC. Para varias posiciones usá una coma.</p><div id="bulk-result"></div>'+btn('Validar e incorporar','bulkconfirm','primary block'))}
function confirmBulk(){const lines=$('#bulk-input').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),tag=$('#bulk-tag').value.trim();if(!lines.length||lines.length>300)return notify('Pegá entre 1 y 300 filas.');const rows=[],bad=[];lines.forEach((line,i)=>{let [n,y,r,c]=line.split(';').map(x=>x.trim());const row=rowFromFields(n,y?Number(y):null,r,c,tag);if(row)rows.push(row);else bad.push(i+1)});if(bad.length){$('#bulk-result').innerHTML='<p class="notice">Revisá las filas '+bad.join(', ')+'. No se importó ninguna.</p>';return}const result=addRows(rows);closeModal();notify(result.count+' candidatos añadidos; '+result.dupes.length+' ya existían.')}
function exportRoster(){saveFile('altas-'+teamCode.toLowerCase()+'.json',JSON.stringify({format:'argentina2030-roster-v1',team:teamCode,rows:additions[teamCode]},null,2),'application/json')}
function rosterModal(){modal('Importar altas compartidas','<p class="note">Pegá aquí el JSON de altas de un colega. Solo se añaden candidatos de la selección actual. No se modifica tu convocatoria ni se aplican bajas.</p><textarea id="roster-input" class="share-code"></textarea>'+btn('Añadir candidatos','rosterconfirm','primary block'))}
function importRoster(){try{const d=JSON.parse($('#roster-input').value);if(d.format!=='argentina2030-roster-v1'||d.team!==teamCode||!Array.isArray(d.rows)||d.rows.length>1000)throw Error();const rows=d.rows.map(r=>Array.isArray(r)?rowFromFields(r[1],r[2],r[4],r[8],r[9],r[7],Number.isInteger(r[5])?Math.max(50,Math.min(99,r[5])):70):null);if(rows.some(x=>!x))throw Error();let result=addRows(rows);closeModal();notify(result.count+' altas incorporadas.')}catch{notify('El archivo no es válido para esta selección.')}}
function encode64(bytes){let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(str).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function decode64(s){if(!/^[A-Za-z0-9_-]+$/.test(s)||s.length>30000)throw Error('Enlace inválido');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0))}
async function transformBytes(bytes,type){const reader=new Blob([bytes]).stream().pipeThrough(type==='gzip'?new CompressionStream('gzip'):new DecompressionStream('gzip')).getReader();let parts=[],size=0;while(true){let {done,value}=await reader.read();if(done)break;size+=value.length;if(size>100000){await reader.cancel();throw Error('Enlace demasiado grande')}parts.push(value)}let buf=new Uint8Array(size),offset=0;for(const v of parts){buf.set(v,offset);offset+=v.length}return buf}
async function packList(d){const bytes=new TextEncoder().encode(JSON.stringify(d));if(typeof CompressionStream==='function')try{return 'g.'+encode64(await transformBytes(bytes,'gzip'))}catch{}return 'j.'+encode64(bytes)}
async function unpackList(token){let [mode,value,...rest]=token.split('.');if(rest.length||!['g','j'].includes(mode))throw Error('Enlace inválido');let b=decode64(value);if(mode==='g')b=await transformBytes(b,'gunzip');return new TextDecoder().decode(b)}
let whatsappMessage='';
async function makeWhatsAppShare(){
 const d=shareObject(),context=d.proposal.plan||{};
 d.proposal.plan=Object.fromEntries(['key','op','rival','date','window'].filter(k=>typeof context[k]==='string').map(k=>[k,context[k]]));
 const u=new URL('https://argentina-2030.matiasmanna.workers.dev/');u.hash='lista='+await packList(d);
 const starters=new Set(d.lineup.filter(Boolean)),numbers=d.proposal.numbers||{};
 const title='Argentina · Convocatoria de '+d.manager+' ('+d.squad.length+')';
 const message=[title,'Ver mapa y pizarras con y sin balón:',u.href,'',...d.squad.map(p=>(starters.has(p.id)?'★ ':'• ')+(numbers[p.id]!=null?numbers[p.id]+' · ':'')+p.name)].join('\n');
 return {url:u.href,message,href:'https://wa.me/?text='+encodeURIComponent(message)};
}
function saveWhatsAppIdentity(){
 const name=String($('#whatsapp-name')?.value||'').trim().slice(0,40);
 if(!name||/[<>]/.test(name)){$('#whatsapp-error').textContent='Ingresá tu nombre.';return}
 state.manager=name;
 const role=$('#whatsapp-role')?.value;
 proposalRole=['Integrante','Cuerpo técnico','Jugador','Analista','Otro'].includes(role)?role:'Integrante';
 put('argentina2030-manager-name',name);put('argentina2030-proposer-role',proposalRole);save();render();shareWhatsApp();
}
async function shareWhatsApp(){
 if(!validSquad())return;
 if(!state.manager.trim()||state.manager==='Seleccionador'){
  modal('Tu nombre','<div class="settings-field"><label for="whatsapp-name">Nombre</label><input id="whatsapp-name" maxlength="40" placeholder="Tu nombre"></div><div class="settings-field"><label for="whatsapp-role">Participás como</label><select id="whatsapp-role">'+['Integrante','Jugador','Cuerpo técnico','Analista','Otro'].map(x=>'<option '+(proposalRole===x?'selected':'')+'>'+x+'</option>').join('')+'</select></div><div class="form-feedback" id="whatsapp-error" role="alert"></div>'+btn('Continuar','whatsappidentity','primary block'),true);return;
 }
 try{
  const share=await makeWhatsAppShare();whatsappMessage=share.message;
  modal('Compartir por WhatsApp','<p><b>'+escape(state.manager)+'</b> · '+state.squad.length+' convocados</p><p class="note wa-note">El enlace incluye tu lista y tus dos pizarras, sin notas internas. Puede verlo quien reciba el enlace.</p><div class="row-actions wa-actions"><a class="btn whatsapp" href="'+escape(share.href)+'" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>'+btn('Copiar mensaje','whatsappcopy','secondary')+'</div><p class="note">Elegí el chat y enviá el mensaje desde WhatsApp.</p>',true);
 }catch{notify('No se pudo preparar el enlace. Copiá la lista desde Iglu.')}
}
async function copyShareLink(){if(!validSquad())return;if(!/^https?:$/.test(location.protocol))return modal('Compartir enlace','<p>Para compartir una convocatoria mediante URL, primero abrí este juego en el sitio publicado. Mientras tanto podés compartir su código de importación.</p>'+btn('Copiar código','sharecopy','primary block'));try{const url=new URL(location.href);url.hash='lista='+await packList(shareObject());await clipboardCopy(url.href)}catch{notify('No se pudo crear el enlace. Podés usar el código de importación.')}}
async function deriveKey(pass,salt){let base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:200000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encryptProposal(d,pass){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const key=await deriveKey(pass,salt);const packed=await packList(d);const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(packed));const all=new Uint8Array(28+encrypted.byteLength);all.set(salt);all.set(iv,16);all.set(new Uint8Array(encrypted),28);return encode64(all)}
async function decryptProposal(token,pass){if(token.length>180000)throw Error('Propuesta demasiado grande');const bytes=decode64(token);if(bytes.length<45)throw Error('Propuesta inválida');const key=await deriveKey(pass,bytes.slice(0,16));const decoded=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28)},key,bytes.slice(28));return unpackList(new TextDecoder().decode(decoded))}
function encryptModal(){if(!validSquad())return;if(typeof location==='undefined'||location.protocol!=='https:'||!window.crypto?.subtle)return notify('El cifrado requiere abrir la versión web segura.');modal('Compartir propuesta cifrada','<p class="note">Se cifran la convocatoria, el once y el plan en tu dispositivo. Quien recibe el enlace necesitará esta clave. Enviá la clave por un canal diferente y no la olvides; no existe recuperación.</p><div class="settings-field"><label for="proposal-pass">Clave de al menos 12 caracteres (preferí una frase larga y única)</label><input type="password" id="proposal-pass" maxlength="200" autocomplete="new-password"></div><div class="form-feedback" id="proposal-error" role="alert"></div>'+btn('Crear enlace cifrado','encryptlink','primary block'),true)}
async function publishEncrypted(){const pass=$('#proposal-pass')?.value||'';if(pass.length<12){$('#proposal-error').textContent='Ingresá una clave de por lo menos 12 caracteres.';return}try{const token=await encryptProposal(shareObject(),pass),url=new URL(location.href);url.hash='propuesta='+token;closeModal();await clipboardCopy(url.href)}catch{$('#proposal-error').textContent='No se pudo cifrar. No se creó un enlace.'}}
async function openEncrypted(){const pass=$('#unlock-pass')?.value||'';try{const raw=await decryptProposal(lockedToken,pass);closeModal();go('share');readShare(raw);if(peer){lockedToken='';history.replaceState(null,'',location.pathname+location.search)}}catch{const e=$('#unlock-error');if(e)e.textContent='Clave incorrecta o propuesta dañada.'}}
async function receiveShareLink(){if(typeof location!=='undefined'&&location.hash.startsWith('#propuesta=')){lockedToken=location.hash.slice(11);go('share');modal('Abrir propuesta cifrada','<p class="note">Ingresá la clave que te envió el autor por separado. La propuesta se descifra en este navegador.</p><div class="settings-field"><label for="unlock-pass">Clave</label><input type="password" id="unlock-pass" autocomplete="off"></div><div id="unlock-error" class="form-feedback" role="alert"></div>'+btn('Abrir propuesta','decryptlink','primary block'),true);return}if(typeof location==='undefined'||!location.hash.startsWith('#lista='))return;try{const raw=await unpackList(location.hash.slice(7)),obj=JSON.parse(raw);if(obj.team!=='ARG')throw Error();go('share');readShare(raw);if(peer){try{history.replaceState(null,'',location.pathname+location.search)}catch{}}}catch{notify('No se pudo abrir esa convocatoria.')}}
window.addEventListener('hashchange',receiveShareLink);
async function lookupNew(){
 if(syncing||discoverBusy)return notify('Esperá a que termine la consulta actual.');
 const form=$('#add-name');if(!form)return;const name=form.value.trim(),slug=safeSlug($('#add-slug').value)||slugify(name);if(!slug)return notify('Ingresá un nombre o identificador.');
 discoverBusy=true;
 try{const d=await publicRequest(slug);if(!d?.name)throw Error();if($('#add-name')!==form)return;const dob=Number(String(d.dob||'').slice(0,4)),pos=String(d.position||'').toLowerCase(),role=pos.includes('goal')?'POR':pos.includes('defen')?'DFC':pos.includes('mid')?'MC':pos.includes('attack')||pos.includes('forward')?'DC':'';addPlayerModal({id:form.dataset.editId||'',name:d.name,year:dob||'',role:($('#add-role')?.value||role),slug,club:d.club?.name||$('#add-club')?.value||'',tag:$('#add-tag')?.value||'',rating:$('#add-rating')?.value||70});notify('Ficha publicada · nacionalidad: '+(d.nationality?.name||'no informada')+'. Revisá la identidad y la posición.')}catch{notify('Ficha no encontrada. Podés completar los campos manualmente.')}finally{discoverBusy=false}
}
let discoverBusy=false,discovered=[],discoveryClub='';
const clubCache=storage('argentina2030-discovery-clubs-v2',{});
function discoveryModal(){modal('Descubrir jugadores por club','<p class="note">Ingresá un club o su enlace de AlmanacStats: consultaremos su plantilla publicada y ordenaremos los jugadores que no están en el universo por nota de temporada. Su nacionalidad y año se verifican al seleccionar la ficha. No se añade a nadie sin tu confirmación.</p><div class="settings-field"><label>Club o enlace</label><input id="discovery-club" placeholder="river-plate-argentina" value="'+escape(discoveryClub)+'"></div><div class="row-actions">'+btn('Buscar club','findclub','primary')+'<a class="data-link" href="https://almanacstats.com/es/team/" target="_blank" rel="noopener">Buscar identificador en AlmanacStats</a></div><div id="discovery-results" style="margin-top:12px"></div>')}
async function findClub(){if(syncing||discoverBusy)return notify('Esperá a que termine la consulta actual.');let slug=$('#discovery-club').value.trim();if(slug.startsWith('https://')){try{const u=new URL(slug);if(!['almanacstats.com','www.almanacstats.com','api.almanacstats.com'].includes(u.hostname))throw Error();slug=u.pathname.match(/\/team\/([a-z0-9-]+)/)?.[1]||''}catch{slug=''}}else slug=slugify(slug);if(!/^[a-z0-9-]{2,100}$/.test(slug))return notify('Ingresá un identificador válido.');discoveryClub=slug;let box=$('#discovery-results');box.textContent='Consultando plantilla…';discoverBusy=true;try{let d=clubCache[slug]&&Date.now()-clubCache[slug].updated<864e5?clubCache[slug].data:null;if(!d){const wait=Math.max(0,1200-(Date.now()-lastRequest));if(wait)await new Promise(r=>setTimeout(r,wait));lastRequest=Date.now();let r=await fetch('https://api.almanacstats.com/v1/team/'+encodeURIComponent(slug)+'/profile',{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('No se encontró el club o la fuente está temporalmente indisponible.');d=(await r.json()).data;clubCache[slug]={updated:Date.now(),data:{name:d.name,squad:d.club?.squad||d.squad||d.wc?.squad||d.players||[]}};put('argentina2030-discovery-clubs-v2',clubCache);d=clubCache[slug].data}const pool=buildPlayers(teamCode,true);discovered=(Array.isArray(d.squad)?d.squad:[]).filter(p=>p&&typeof p.name==='string'&&typeof p.slug==='string'&&safeSlug(p.slug)&&!/^(lionel messi|nicolas otamendi)$/i.test(norm(p.name))&&!pool.some(q=>norm(q.name)===norm(p.name)||(q.slug||slugify(q.name))===p.slug)).sort((a,b)=>(num(b.rating)||0)-(num(a.rating)||0)).slice(0,50).map(p=>({...p,club:d.name}));if(!$('#discovery-results'))return;$('#discovery-results').innerHTML='<h3>'+escape(d.name||slug)+'</h3><p class="note">Fuera de la base · rendimiento publicado por el proveedor. Puede incluir jugadores de plantillas anteriores o de otra nacionalidad; verificá cada ficha.</p>'+(discovered.length?'<div class="choose-list">'+discovered.map((p,i)=>'<div class="choose-row"><div><b>'+escape(p.name)+'</b><small>'+escape(p.position||'Posición por verificar')+' · PJ '+fmt(num(p.apps))+' · nota '+fmt(num(p.rating),2)+'</small></div>'+btn('Ver y añadir','inspectcandidate:'+i,'secondary')+'</div>').join('')+'</div>':'<p class="notice">No hay nuevas fichas con datos de plantilla disponibles. Probá otro club o agregá manualmente.</p>')}catch(e){if($('#discovery-results'))$('#discovery-results').textContent=String(e.message||e)}finally{discoverBusy=false}}
async function inspectCandidate(i){let p=discovered[Number(i)];if(!p||syncing||discoverBusy)return;discoverBusy=true;try{let d=await publicRequest(p.slug);if(!d)throw Error('Ficha no encontrada.');let pos=String(d.position||p.position||'').toLowerCase(),role=pos.includes('goal')?'POR':pos.includes('defen')?'DFC':pos.includes('mid')?'MC':pos.includes('attack')||pos.includes('forward')?'DC':'MC';let nat=d.nationality?.name||'no informada';addPlayerModal({name:d.name||p.name,year:Number(String(d.dob||'').slice(0,4))||'',role,club:d.club?.name||p.club,slug:p.slug,tag:'Seguimiento club'});notify('Nacionalidad publicada: '+nat+'. Verificá elegibilidad y posición antes de añadir.')}catch(e){notify('No se pudo consultar la ficha. Podés añadirla manualmente.')}finally{discoverBusy=false}}


const chatState=Object.create(null),chatBusy=new Set(),chatPosting=new Set();
const chatPath=code=>'/api/chat?team='+encodeURIComponent(code);
function chatRoom(code){
 return chatState[code]??=( {messages:[],status:'Sin consultar',author:state.manager==='Seleccionador'?'':state.manager,text:'',feedback:'',lastCheck:0} );
}
function mergeChat(code,incoming){const d=new Map(chatRoom(code).messages.map(m=>[m.id,m]));for(const m of incoming)if(m&&typeof m.id==='string'&&typeof m.text==='string'&&typeof m.author==='string'&&Number.isFinite(m.at))d.set(m.id,m);return [...d.values()].sort((a,b)=>a.at-b.at).slice(-200)}
function chatBubble(m){const mine=m.author===state.manager;return '<div class="chat-message '+(mine?'own':'')+'"><div class="chat-meta"><strong>'+escape(m.author)+'</strong><time>'+escape(new Date(m.at).toLocaleString('es-AR',{dateStyle:'short',timeStyle:'short'}))+'</time></div><div class="chat-text">'+escape(m.text)+'</div></div>'}
function chatMessages(code){const c=chatRoom(code);return c.messages.length?c.messages.map(chatBubble).join(''):'<p class="note chat-empty">'+(c.status==='Conectado'?'Todavía no hay comentarios.':'No hay mensajes cargados.')+'</p>'}
function chatPanel(code,rival=false){
 const c=chatRoom(code);
 return '<div id="chat-room" data-room="'+escape(code)+'" class="'+(rival?'rival-chat-content':'chat-shell')+'"><div class="chat-room-head"><span id="chat-status" class="note">'+escape(c.status)+'</span>'+btn('Actualizar','chatrefresh','secondary small')+'</div><p class="note chat-public-warning">Chat público. Cualquiera con el enlace puede leer y escribir; los nombres no se verifican. No compartas información confidencial del cuerpo técnico.</p><div id="chat-messages" class="chat-messages" role="log" aria-live="polite">'+chatMessages(code)+'</div><div class="chat-composer"><label>Tu nombre<input id="chat-author" maxlength="40" value="'+escape(c.author)+'" placeholder="Nombre"></label><label>Comentario<textarea id="chat-text" maxlength="500" rows="3" placeholder="'+(rival?'Escribí tu observación sobre el rival…':'Alexis tuvo un gran partido en su club…')+'">'+escape(c.text)+'</textarea></label>'+btn('Enviar','chatsend','primary',chatPosting.has(code)?'disabled':'')+'<p class="note" id="chat-feedback">'+escape(c.feedback)+'</p></div></div>';
}
function igluView(){return top('Iglu','Espacio de diálogo del cuerpo técnico','<div class="row-actions">'+btn('Propuestas','nav:share','secondary')+btn('Mi nombre','identify','secondary small')+'</div>')+'<div class="iglu-dialogue">'+block('Diálogo',chatPanel(teamCode))+'</div>'}
function squadShareView(){return top('Propuestas','Iglu',btn('Volver a Iglu','nav:iglu','secondary small'))+(peer?'<div id="squad-comparison" tabindex="-1" class="squad-comparison">'+comparisonHTML()+'</div>':'')+squadProposals()}
function focusSquadProposal(){const target=$('#squad-comparison')||$('#squad-propuestas');if(target){target.scrollIntoView?.({block:'start'});target.focus?.({preventScroll:true})}}
function rivalChatSection(op){
 return '<details class="card pad rival-fold" id="rival-chat-detail" data-op="'+escape(op)+'" '+(rivalChatOpen.has(op)?'open':'')+'><summary>Comentarios del rival · chat</summary><div class="rival-fold-content">'+chatPanel(op,true)+'</div></details>';
}
function activeChatRoom(){
 const room=$('#chat-room');if(!room||!['iglu','rival'].includes(page))return null;
 const detail=room.closest('details');return detail&&!detail.open?null:room.dataset.room;
}
document.addEventListener('input',e=>{if(!['chat-author','chat-text'].includes(e.target.id))return;const code=e.target.closest('#chat-room')?.dataset.room;if(!code)return;chatRoom(code)[e.target.id==='chat-author'?'author':'text']=e.target.value;});
document.addEventListener('toggle',e=>{if(e.target.id!=='rival-chat-detail')return;const code=e.target.dataset.op;if(e.target.open){rivalChatOpen.add(code);loadChat(false)}else rivalChatOpen.delete(code)},true);
function updateChat(code){
 if(activeChatRoom()!==code)return;const box=$('#chat-messages'),status=$('#chat-status');if(!box||!status)return;
 const c=chatRoom(code);status.textContent=c.status;const atEnd=box.scrollHeight-box.scrollTop-box.clientHeight<80;box.innerHTML=chatMessages(code);if(atEnd)box.scrollTop=box.scrollHeight;
 if($('#chat-feedback'))$('#chat-feedback').textContent=c.feedback;
 const send=$('#chat-room [data-action="chatsend"]');if(send)send.disabled=chatPosting.has(code);
}
async function loadChat(force=true){
 const code=activeChatRoom();if(!code||chatBusy.has(code))return;
 const c=chatRoom(code);if(!force&&Date.now()-c.lastCheck<9000)return;
 if(typeof location==='undefined'||!/^https?:$/.test(location.protocol)){c.status='Versión descargada · chat solo en la web';updateChat(code);return}
 if(!navigator.onLine){c.status='Sin conexión · volvé a conectarte para conversar';updateChat(code);return}
 chatBusy.add(code);c.lastCheck=Date.now();if(c.status!=='Conectado')c.status='Conectando…';updateChat(code);
 try{const since=c.messages.at(-1)?.at||0,r=await fetch(chatPath(code)+'&since='+Math.max(0,since-10000),{cache:'no-store',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error();const d=await r.json();if(!Array.isArray(d.messages))throw Error();c.messages=mergeChat(code,d.messages);c.status='Conectado'}catch{c.status='Servidor no disponible'}finally{chatBusy.delete(code);updateChat(code)}
}
async function sendChat(){
 const code=activeChatRoom();if(!code||chatPosting.has(code))return;
 const c=chatRoom(code),author=$('#chat-author').value.trim(),text=$('#chat-text').value.trim();
 if(!author||!text)return notify('Escribí tu nombre y un comentario.');
 if(typeof location==='undefined'||!/^https?:$/.test(location.protocol))return notify('Para usar el chat compartido, abrí la versión web de Argentina 2030.');
 if(!navigator.onLine)return notify('Sin conexión. Volvé a conectarte para enviar el comentario.');
 chatPosting.add(code);c.feedback='Enviando…';updateChat(code);
 try{const r=await fetch(chatPath(code),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({author,text}),signal:AbortSignal.timeout(12000)}),d=await r.json();if(!r.ok||!Array.isArray(d.messages))throw Error(d.error||'Servidor no disponible');
 c.messages=mergeChat(code,d.messages);c.status='Conectado';c.feedback='Comentario publicado.';
 if(c.text.trim()===text){c.text='';if(activeChatRoom()===code)$('#chat-text').value=''}
 }catch(e){c.feedback='No se envió. '+String(e.message||'Servidor no disponible').slice(0,120);notify(c.feedback)}finally{chatPosting.delete(code);updateChat(code)}
}
setInterval(()=>{if(!document.hidden&&activeChatRoom())loadChat(false)},20000);

/* Real-world workbench: common editorial data + local scenario and notes. */
function sourceLink(url,label='Fuente'){
 if(!url)return '';
 try{const u=new URL(url);if(!['https:','http:'].includes(u.protocol))return '';return '<a class="data-link" href="'+escape(u.href)+'" target="_blank" rel="noopener noreferrer">'+escape(label)+'</a>'}catch{return ''}
}
function displayClub(p){
 if(playerEdits[p.id]&&Object.hasOwn(playerEdits[p.id],'club'))return p.club||'—';
 let f=feedFor(p);if(reality.clubs[p.id])return reality.clubs[p.id]; // editorial verified club takes precedence over delayed provider club
 if(f?.club)return f.club;
 return p.club||f?.club||'—';
}
function compareCandidates(a,b,order='priority'){
 if(order==='name')return a.name.localeCompare(b.name,'es');
 if(order==='form')return (feedFor(b)?.recentAvg??-1)-(feedFor(a)?.recentAvg??-1)||compareCandidates(a,b,'priority');
 if(order==='rating')return attrs(b).rating-attrs(a).rating||a.name.localeCompare(b.name,'es');
 if(priority(a)!==priority(b))return priority(a)-priority(b);
 if(priority(a)===0)return reality.latest.ids.indexOf(a.id)-reality.latest.ids.indexOf(b.id);
 let wa=watchPlayer(a)?1:0,wb=watchPlayer(b)?1:0;
 return wb-wa||callsFor(b).length-callsFor(a).length||Number(reportedOut(a))-Number(reportedOut(b))||gameLevel(b)-gameLevel(a)||(feedFor(b)?.recentAvg??-1)-(feedFor(a)?.recentAvg??-1);
}
function candidateBadge(p){
 const labels=(latestIds.has(p.id)?'<span class="reality-pill current">Última convocatoria</span>':formerIds.has(p.id)?'<span class="reality-pill">Citado en 2026</span>':'')+(watchPlayer(p)?'<span class="reality-pill watch">En foco</span>':'')+(priority(p)===3?'<span class="reality-pill">Reserva</span>':'')+(priority(p)===1&&!watchPlayer(p)?'<span class="reality-pill current">Alternativa prioritaria</span>':'');
 return labels?'<div class="candidate-labels">'+labels+'</div>':'';
}
function newsFor(id){return reality.news.concat(personalNews).filter(n=>n.player===id).sort((a,b)=>b.date.localeCompare(a.date))}
function newsHTML(n,small=false){
 const who=n.player?player(n.player):null;
 const meta=escape(n.date.split('-').reverse().join('/'))+' · '+escape(n.type);
 return '<article class="news-item"><div class="news-kicker"><span>'+meta+'</span>'+(n.local?'<span class="reality-pill">Personal</span>':n.watch?'<span class="reality-pill watch">En foco</span>':'')+'</div><h3>'+escape(n.title)+'</h3>'+(who?'<button class="text-player news-player" data-action="profile:'+escape(who.id)+'">'+escape(who.name)+'</button>':'')+'<p>'+escape(n.body)+'</p><div class="row-actions">'+sourceLink(n.url,n.source||'Abrir fuente')+(n.local&&!small?btn('Quitar nota','removenote:'+n.id,'secondary small'):'')+'</div></article>';
}
function candidateDossier(p){
 let calls=callsFor(p),reports=newsFor(p.id);
 return '<div class="player-dossier"><div class="row-actions">'+candidateBadge(p)+'</div><div class="mini-row"><span>Club de referencia</span><b>'+escape(displayClub(p))+'</b></div>'+availabilityPanel(p)+activityForProfile(p)+(p.id==='prestianni'?'<div class="real-stat-grid"><div><b>27</b><small>Partidos</small></div><div><b>15</b><small>Goles</small></div><div><b>8</b><small>Asistencias</small></div></div><p class="note">Temporada 2026/27 al 23/12/2026 · '+sourceLink(reality.news.find(x=>x.id==='prestianni-20261223')?.url,'Benfica')+'. Datos oficiales del club, no nota simulada.</p>':'')+(calls.length?'<p class="note">Convocatorias verificadas: '+calls.map(c=>sourceLink(c.detail||c.source,c.label)).join(' · ')+'</p>':'<p class="note">Sin citación verificada en las listas incorporadas de 2026.</p>')+(reports.length?'<h3 style="margin-top:14px">Historial de novedades</h3>'+reports.map(n=>newsHTML(n,true)).join(''):'')+'</div>';
}
function latestListModal(){
 const n=reality.latest.ids.filter(id=>player(id)).length;
 modal('¿Cargar la lista anterior?','<p>Se reemplazará únicamente tu convocatoria actual por los '+n+' disponibles de los '+reality.latest.ids.length+' anunciados el '+escape(reality.latest.date)+'. Podés agregar o quitar jugadores después. No se cambia el historial ni los candidatos archivados.</p><div class="row-actions" style="margin-top:14px">'+btn('Cancelar','close')+btn('Cargar y editar','uselatest','primary')+'</div>',true);
}
function useLatest(){
 stashRoster();state.squadLinks=[];const ids=reality.latest.ids.filter(id=>player(id));state.squad=ids.slice(0,MAX_SQUAD);state.squadPositions=fillSquadPositions(state.squad,{},true);state.targetSize=Math.max(MIN_SQUAD,state.squad.length);state.lineup=state.lineup.map(id=>state.squad.includes(id)?id:null);resetSquadFilters();closeModal();go('squad');notify(state.squad.length+' citados cargados en tu lista editable.');
}
function noteModal(id=''){
 const p=player(id),today=new Date().toLocaleDateString('en-CA'); // fallback below uses ISO
 const d=/^\d{4}-\d{2}-\d{2}$/.test(today)?today:new Date().toISOString().slice(0,10);
 modal('Registrar novedad','<p class="note">Observación personal, guardada únicamente en este navegador. No se publica en el chat de Iglu. No es una confirmación oficial ni modifica automáticamente el club.</p><div class="settings-field"><label for="note-player">Jugador (opcional)</label><select id="note-player"><option value="">General / agenda</option>'+[...players].sort((a,b)=>a.name.localeCompare(b.name,'es')).map(q=>'<option value="'+escape(q.id)+'" '+(p?.id===q.id?'selected':'')+'>'+escape(q.name)+'</option>').join('')+'</select></div><div class="settings-field"><label for="note-date">Fecha</label><input id="note-date" type="date" value="'+d+'"></div><div class="settings-field"><label for="note-type">Tipo</label><select id="note-type">'+['Rendimiento','Mercado','Lesión / disponibilidad','Observación táctica','Convocatoria','Agenda','Otra'].map(t=>'<option>'+t+'</option>').join('')+'</select></div><div class="settings-field"><label for="note-title">Título breve</label><input id="note-title" maxlength="120" placeholder="Ej.: gran partido de Alexis"></div><div class="settings-field"><label for="note-body">Observación</label><textarea id="note-body" maxlength="1500" rows="5" placeholder="Detalle, contexto o tareas de seguimiento"></textarea></div><div class="settings-field"><label for="note-url">Fuente o enlace (opcional)</label><input id="note-url" placeholder="https://…"></div><label class="watch-toggle"><input id="note-watch" type="checkbox"> Destacar a este jugador en el seguimiento</label><div id="note-error" class="form-feedback" role="alert"></div><div style="margin-top:14px">'+btn('Guardar observación','savenote','primary block')+'</div>',true);
}
function saveNote(){
 let id=$('#note-player')?.value,title=$('#note-title')?.value.trim(),body=$('#note-body')?.value.trim(),date=$('#note-date')?.value,type=$('#note-type')?.value,url=$('#note-url')?.value.trim(),watch=$('#note-watch')?.checked;
 const fail=x=>{$('#note-error').textContent=x};
 if(!title||!body)return fail('Completá el título y la observación.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return fail('Elegí una fecha válida.');
 if(url&&!sourceLink(url))return fail('El enlace debe empezar por http:// o https://, o quedar vacío.');
 let n={id:'local-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),local:true,player:player(id)?id:null,title:title.slice(0,120),body:body.slice(0,1500),date,type:type+' · observación',url,source:'Enlace aportado',watch:!!watch};
 if(!put('argentina2030-notes-v1',personalNews.concat([n])))return fail('No fue posible guardar la nota en el navegador.');
 personalNews.push(n);closeModal();go('news');notify('Observación guardada en tu cuaderno personal.');
}
function removeNote(id){
 let n=personalNews.findIndex(x=>x.id===id);if(n<0)return;
 let next=personalNews.filter(x=>x.id!==id);if(!put('argentina2030-notes-v1',next))return notify('No se pudo guardar el cambio.');
 personalNews.splice(n,1);render();notify('Nota personal eliminada.');
}
function availabilityPanel(p){
 const n=availabilityOf(p);
 if(!n)return '<div class="availability-note"><b>Disponibilidad para la fecha FIFA</b><p class="note">Sin parte público verificado. No significa apto clínicamente.</p></div>';
 return '<div class="availability-note"><b>'+escape(availabilityLabel(p))+'</b><p>'+escape(n.title)+' · '+escape(n.date)+'</p><p class="note">'+escape(n.body)+(n.expectedReturn?' · Retorno estimado publicado: '+escape(n.expectedReturn):' · Sin fecha fiable de retorno')+'</p>'+sourceLink(n.url,n.source)+'</div>';
}
function activityCard(a){
 const p=player(a.player);if(!p)return '';
 let label=a.status==='jugado'?'Jugado':a.status==='sin minutos'?'Sin minutos':a.status==='pendiente'?'Pendiente de verificar':'Programado';
 if(a.status==='programado'&&a.date<new Date().toISOString().slice(0,10))label='Resultado por verificar';
 const metrics=[a.minutes!=null?a.minutes+' min':null,a.goals!=null?a.goals+' G':null,a.assists!=null?a.assists+' A':null,a.rating!=null?'Nota '+a.rating:null].filter(Boolean).join(' · ');
 return '<article class="activity-row"><div><div class="news-kicker">'+escape(a.date.split('-').reverse().join('/'))+(a.time?' · '+escape(a.time)+' ARG':'')+' · '+escape(a.competition)+'</div><button class="text-player" data-action="profile:'+escape(p.id)+'"><b>'+escape(p.name)+'</b></button><p class="note">'+escape(a.club||displayClub(p))+' vs. '+escape(a.opponent)+'</p><p>'+escape(metrics||a.body||'')+'</p>'+sourceLink(a.url,a.source)+'</div><span class="badge '+(a.status==='jugado'?'green':'yellow')+'">'+label+'</span></article>';
}
function activityForProfile(p){let a=activitiesFor(p.id).slice(0,5);return a.length?'<h3 style="margin-top:12px">Agenda y actuaciones verificadas</h3>'+a.map(activityCard).join(''):''}
const clubZone='America/Argentina/Cordoba';
function argentinaDate(now=Date.now()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:clubZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=k=>parts.find(v=>v.type===k)?.value;return get('year')+'-'+get('month')+'-'+get('day');
}
function safeClubAgenda(raw){
 return (Array.isArray(raw)?raw:[]).filter(m=>m&&typeof m.id==='string'&&typeof m.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(m.date)&&typeof m.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(m.time)&&Number.isFinite(Date.parse(m.date+'T'+m.time+':00-03:00'))&&typeof m.label==='string'&&Array.isArray(m.players)&&['scheduled','live','finished','postponed','cancelled'].includes(m.status)).slice(0,450).sort((a,b)=>(a.date+'T'+a.time).localeCompare(b.date+'T'+b.time));
}
function clubKickoff(m){return Date.parse(m.date+'T'+m.time+':00-03:00')}
let clubLive={checkedAt:0,online:false,matches:{},agenda:[]},clubLiveBusy=false,clubLiveSeen=new Map();
function clubPlayerTeam(m,id){
 const p=clubLive.matches?.[m.id]?.players?.find(p=>p.id===id);
 return p?.op||m.playerNames?.[id]?.op||(/^([A-Z]{3})\//.exec(id)?.[1])||'ARG';
}
// Match the scheduled fixture with the live provider record even when their IDs
// and official club names differ. Keep the live record's ID for player updates.
function clubTeamKey(name){
 return norm(name).replace(/\b(?:s\s*a\s*d|s\s*p\s*a|s\s*a|s\s*r\s*l|sad|spa|ltd|limited|plc)$/,'').replace(/\b(?:football|futbol|futebol|club|calcio|associazione|societa|sportiva|fc|cf|afc|ssc|ac|as|sc)\b/g,' ').replace(/\s+/g,' ').trim();
}
function clubFixtureTeams(m){
 const teams=Array.isArray(m.teams)&&m.teams.length===2&&m.teams.every(t=>typeof t==='string')?m.teams:String(m.label||'').split(/\s+vs\.?\s+/i);
 return teams.length===2?teams.map(clubTeamKey):[];
}
function clubTeamEqual(a,b){
 if(!a||!b)return false;
 if(a===b)return true;
 // Do not conflate first teams with women's or youth/reserve teams.
 const qualifiers=s=>(s.match(/\b(?:u\s?\d{2}|under\s?\d{2}|sub\s?\d{2}|women|femenino|femenina|femminile|reserves|reserve|ii|b)\b/g)||[]).join(' ');
 if(qualifiers(a)!==qualifiers(b))return false;
 const short=a.length<=b.length?a:b,long=short===a?b:a;
 return short.length>=5&&(' '+long+' ').includes(' '+short+' ');
}
function sameClubFixture(a,b){
 if(a.id===b.id)return true;
 if(a.date!==b.date)return false;
 if(a.providerMid&&b.providerMid)return String(a.providerMid)===String(b.providerMid);
 if(Math.abs(clubKickoff(a)-clubKickoff(b))>10*60000)return false;
 const x=clubFixtureTeams(a),y=clubFixtureTeams(b);
 return x.length===2&&y.length===2&&clubTeamEqual(x[0],y[0])&&clubTeamEqual(x[1],y[1]);
}
function mergeClubFixture(a,b,now){
 const rank=m=>{const d=liveSnapshot(m,now);return d?(d.status==='scheduled'?2:3):m.providerMid?1:0};
 const preferred=rank(b)>=rank(a)?b:a,other=preferred===a?b:a;
 const evidence=new Map([...(other.playerEvidence||[]),...(preferred.playerEvidence||[])].map(p=>[p.id,p]));
 const names={...other.playerNames,...preferred.playerNames};
 const ids=[...new Set([...preferred.players,...other.players])];
 const people=new Set(),players=ids.filter(id=>{
  const p=clubLive.matches?.[preferred.id]?.players?.find(p=>p.id===id);
  const name=p?.name||names[id]?.name||player(id)?.name;
  const key=name?(p?.op||names[id]?.op||(/^([A-Z]{3})\//.exec(id)?.[1])||'ARG')+':'+norm(name):'id:'+id;
  if(people.has(key))return false;people.add(key);return true;
 });
 const label=a.label.length<=b.label.length&&clubFixtureTeams(a).length===2?a.label:preferred.label;
 return {...other,...preferred,label,players,playerNames:names,playerEvidence:[...evidence.values()]};
}
function clubTrackedAgenda(op='ARG',now=Date.now()){
 const rows=[];
 for(const m of [...safeClubAgenda(reality.clubAgenda),...safeClubAgenda(clubLive.agenda)]){
  const i=rows.findIndex(r=>sameClubFixture(r,m));
  if(i===-1)rows.push(m);else rows[i]=mergeClubFixture(rows[i],m,now);
 }
 return safeClubAgenda(rows).map(m=>({...m,players:m.players.filter(id=>clubPlayerTeam(m,id)===op)})).filter(m=>m.players.length);
}
function clubLiveScope(){
 if(page==='rival')return planContext().op;
 if(page==='copa'&&copaTab==='rivals')return copaOp;
 return 'ARG';
}
function clubPerson(m,p){return p.name||m.playerNames?.[p.id]?.name||player(p.id)?.name||p.id}
function clubRoleLabel(p,d){
 const names={playing:'En cancha',on:'Ingresó',off:'Salió',starter:'Titular',bench:'Suplente',played:'Jugó',entered:'Ingresó',unused:'No ingresó',not_selected:'No convocado',unavailable:'No disponible',unknown:'Alineación pendiente'};
 if(p.state==='not_selected'||p.role==='not_selected')return 'No convocado · no figura en planilla';
 const role=p.role==='starter'?'Titular':p.role==='bench'?'Suplente':'';
 let status=names[p.state]||names.unknown;
 if(['playing','on'].includes(p.state)&&d.phase==='HT')status='Entretiempo';
 return role&&role!==status?role+' · '+status:status;
}
function liveSnapshot(m,now=Date.now()){
 const r=clubLive.matches?.[m.id];if(!r||typeof r.updatedAt!=='number'||r.updatedAt>now+60000)return null;
 if(m.teams&&r.home&&r.away&&m.providerMid&&r.mid!==m.providerMid)return null;
 const filtered={...r,players:(r.players||[]).filter(p=>m.players.includes(p.id))};
 if(r.status==='finished'||r.status==='cancelled'||r.status==='postponed')return filtered;
 return now-r.updatedAt<=5*60000?filtered:null;
}
function clubMatchState(m,now=Date.now()){
 const data=liveSnapshot(m,now),kick=clubKickoff(m),elapsed=now-kick,verified=typeof m.url==='string'&&m.url.startsWith('https://'),updated=Date.parse(m.updatedAt||'');
 if(data?.status==='live')return {key:'live',label:data.phase==='HT'?'Entretiempo':data.phase==='INT'||data.phase==='SUSP'?'Interrumpido':(data.minute?data.minute+'′ · ':'')+'En juego'};
 if(data?.status==='finished'||(verified&&m.status==='finished'))return {key:'finished',label:'Finalizado'};
 if(data?.status==='postponed'||(verified&&m.status==='postponed'))return {key:'postponed',label:'Postergado'};
 if(data?.status==='cancelled'||(verified&&m.status==='cancelled'))return {key:'cancelled',label:'Cancelado'};
 if(verified&&m.status==='live'&&Number.isFinite(updated)&&updated<=now&&now-updated<=30*60000&&elapsed>=-5*60000&&elapsed<=4*3600000)return {key:'live',label:'En juego · verificado'};
 if(elapsed>=0&&elapsed<125*60000)return {key:'window',label:'En horario de partido'};
 if(elapsed>=125*60000)return {key:'past',label:'Resultado por verificar'};
 return {key:'upcoming',label:'Programado'};
}
function clubPlayerStatus(p,d,m){
 const active=['playing','on'].includes(p.state)&&d.status==='live'&&!['HT','INT','SUSP','BT'].includes(d.phase);
 const label=clubRoleLabel(p,d),op=p.op||m.playerNames?.[p.id]?.op;
 const extra=[p.minute?p.minute+'′':null,p.goals?p.goals+' G':null,p.assists?p.assists+' A':null,Number.isFinite(p.minutes)&&p.minutes>=0&&p.state!=='not_selected'?p.minutes+' min jugados':null].filter(Boolean).join(' · ');
 return '<div class="club-player '+(active?'on-pitch':'')+'"><span class="club-player-dot"></span><b>'+escape(clubPerson(m,p)+(op&&op!=='ARG'?' · '+op:''))+'</b><small>'+escape(label)+(extra?' · '+escape(extra):'')+'</small></div>';
}
function clubMatchRow(m,now=Date.now()){
 const d=liveSnapshot(m,now),status=clubMatchState(m,now),active=['live','window'].includes(status.key),score=(status.key==='live'||status.key==='finished')&&(d?.score||m.score)?' · '+escape(d?.score||m.score):'';
 const source=d?.url||m.url||((m.id==='club-2026-12-26-2')?'https://www.premierleague.com/en/match/2645360/hull-city-vs-liverpool/lineups':'');
 const participant=m.players.map(id=>{const live=d?.players?.find(p=>p.id===id),manual=m.playerEvidence?.find(p=>p.id===id);return live&&live.state!=='unknown'?live:manual||live||{id,state:'unknown'}});
 const hasDetail=participant.some(p=>p.state!=='unknown');
 const showPlayers=hasDetail||m.date===argentinaDate(now)||status.key==='live'||status.key==='finished';
 const names=m.players.map(id=>clubPerson(m,{id})).filter(Boolean);
 return '<article class="club-match-row '+(active?'club-match-active':'')+'"><time>'+escape(m.time)+'</time><div class="club-match-detail"><b>'+escape(m.label)+'</b>'+
 (!showPlayers&&m.teams?'<div class="club-agenda-names">'+names.map(n=>'<span>'+escape(n)+'</span>').join('')+'</div>':'')+
 (status.key!=='upcoming'||showPlayers?'<small class="club-match-status '+status.key+'">'+(status.key==='live'?'<i></i>':'')+status.label+score+(source?' · '+sourceLink(source,'Ficha'):'')+'</small>':source?'<small>'+sourceLink(source,'Ficha')+'</small>':'')+
 (showPlayers?'<div class="club-players">'+participant.map(p=>clubPlayerStatus(p,d||{status:status.key},m)).join('')+'</div>':status.key==='window'?'<small class="club-match-notice">Participación pendiente de confirmación</small>':'')+'</div></article>';
}
function clubLiveSummary(now=Date.now()){
 const relevant=clubTrackedAgenda('ARG').map(m=>({m,d:liveSnapshot(m,now)})).filter(x=>x.d?.status==='live');
 const names=relevant.flatMap(({d,m})=>d.players.filter(p=>['playing','on'].includes(p.state)&&!m.playerEvidence?.some(q=>q.id===p.id&&['unavailable','not_selected'].includes(q.state))).map(p=>clubPerson(m,p)));
 const el=$('#club-live-banner');if(el){
  el.hidden=!relevant.length;
  if(relevant.length)el.innerHTML='<button class="live-banner-link" data-action="nav:follow"><i></i><b>'+escape(names.length?names.join(' · '):relevant.length+' partido'+(relevant.length>1?'s':''))+'</b><span>'+escape(names.length?'En juego / seguimiento':'En directo · ver participación')+'</span><span>›</span></button>';
 }
}
async function loadClubLive(){
 if(clubLiveBusy||typeof location==='undefined'||!/^https?:$/.test(location.protocol)||!navigator.onLine||document.hidden)return;
 const now=Date.now();
 clubLiveBusy=true;
 try{
  const res=await fetch('/api/club-live',{cache:'no-cache',signal:AbortSignal.timeout(25000)});if(!res.ok)throw Error();
  const data=await res.json();if(!data.matches||typeof data.checkedAt!=='number')throw Error();
  clubLive=data;
  const changes=[];
  for(const m of clubTrackedAgenda(clubLiveScope())){const d=liveSnapshot(m);if(!d||!['scheduled','live'].includes(d.status))continue;
   for(const p of d.players||[]){if(p.state==='unknown')continue;
    const key=m.id+':'+p.id,value=(p.role||'')+':'+p.state;if(clubLiveSeen.get(key)===value)continue;clubLiveSeen.set(key,value);
    changes.push(clubPerson(m,p)+' · '+clubRoleLabel(p,d));
   }
  }
  if(changes.length)notify(changes.slice(0,3).join(' | ')+(changes.length>3?' · +'+(changes.length-3)+' novedades en '+(clubLiveScope()==='ARG'?'Seguimiento':'Rival'):''));
  if(clubLiveSeen.size>2000)clubLiveSeen.clear();
 }catch{clubLive.online=false}finally{clubLiveBusy=false;refreshClubClock();clubLiveSummary()}
}
function clubFeedNote(){
 return 'En vivo: '+sourceLink('https://almanacstats.com','AlmanacStats')+' · '+(clubLive.checkedAt?(clubLive.online?'Consultado ':'Última consulta con datos incompletos ')+new Date(clubLive.checkedAt).toLocaleTimeString('es-AR',{timeZone:clubZone,hour:'2-digit',minute:'2-digit'}):'Esperando conexión')+'. Consulta cada minuto con la oficina abierta. Titular y suplente según alineación publicada; no convocado cuando no figura en once ni banco publicados. Si faltan datos: alineación pendiente.';
}
function clubDayTitle(date){
 const label=new Intl.DateTimeFormat('es-AR',{timeZone:clubZone,weekday:'long',day:'2-digit',month:'2-digit'}).format(new Date(date+'T12:00:00-03:00'));
 return label.charAt(0).toUpperCase()+label.slice(1);
}
function clubDayGroups(rows,now){
 const today=argentinaDate(now),days=[...new Set(rows.map(m=>m.date))];
 return '<div class="club-days">'+days.map(date=>'<section class="club-day"><h3>'+escape(clubDayTitle(date))+(date===today?'<span class="club-today">Hoy</span>':'')+'</h3>'+rows.filter(m=>m.date===date).map(m=>clubMatchRow(m,now)).join('')+'</section>').join('')+'</div>';
}
function clubAgendaContent(now=Date.now()){
 const rows=clubTrackedAgenda('ARG'),today=argentinaDate(now),future=rows.filter(m=>m.date>=today),past=rows.filter(m=>m.date<today);
 return '<section class="card club-agenda-card"><div class="club-agenda-head"><div><h2>Agenda de partidos</h2><small>Jugadores a seguir · Hora argentina</small></div>'+btn('Seguimiento','nav:follow','secondary small')+'</div><div class="club-agenda-scroll" data-agenda-date="'+today+'" role="region" aria-label="Partidos de hoy y próximos días" tabindex="0">'+
 (future.length?clubDayGroups(future,now):'<p class="note club-empty">No hay próximos encuentros incorporados. La agenda se actualiza con la revisión diaria.</p>')+
 (past.length?'<details class="club-past"><summary>Partidos anteriores ('+past.length+')</summary>'+clubDayGroups(past,now)+'</details>':'')+
 '</div><p class="club-source">'+clubFeedNote()+'</p></section>';
}
function clubFollowContent(now=Date.now(),op='ARG'){
 const today=argentinaDate(now),rows=clubTrackedAgenda(op),active=rows.filter(m=>['window','live'].includes(clubMatchState(m,now).key)),upcoming=rows.filter(m=>m.date===today&&clubMatchState(m,now).key==='upcoming'),other=rows.filter(m=>m.date===today&&!active.includes(m)&&!upcoming.includes(m)),next=rows.find(m=>m.date>today&&clubMatchState(m,now).key==='upcoming');
 const show=[...active,...upcoming,...other];
 return '<section class="card club-follow-card"><div class="club-agenda-head"><div><h2>'+(op==='ARG'?(active.length?'Partidos en seguimiento':'Partidos de hoy'):'Seguimiento de clubes · '+(active.length?'En vivo':'Hoy'))+'</h2><small>'+escape(clubDayTitle(today))+' · '+(op==='ARG'?'Jugadores argentinos':'Jugadores del rival')+' · Hora argentina</small></div>'+(op==='ARG'?btn('Agenda completa','nav:home','secondary small'):'')+'</div>'+
 (show.length?show.map(m=>clubMatchRow(m,now)).join(''):next?'<p class="note club-empty">Sin partidos programados hoy. Próximo: '+escape(clubDayTitle(next.date))+' · '+escape(next.time)+' · '+escape(next.label)+'</p>':'<p class="note club-empty">Sin partidos programados hoy.</p>')+
 '<p class="club-source">'+clubFeedNote()+'</p>'+'</section>';
}
function rivalLivePanel(op){return op&&op!=='ARG'&&op!=='TBD'?'<div id="rival-live-follow" data-team="'+escape(op)+'">'+clubFollowContent(Date.now(),op)+'</div>':''}
function refreshClubClock(){
 clubLiveSummary();
 if(page==='home'&&state.cycle===0){
  const el=$('#club-agenda-home');if(el){
   const before=el.querySelector('.club-agenda-scroll'),scroll=before?.scrollTop||0,day=before?.dataset.agendaDate,open=el.querySelector('details')?.open,focused=!!before&&document.activeElement===before;
   el.innerHTML=clubAgendaContent();
   const after=el.querySelector('.club-agenda-scroll');
   if(after&&day===after.dataset.agendaDate){
    if(open&&el.querySelector('details'))el.querySelector('details').open=true;
    after.scrollTop=scroll;if(focused)after.focus({preventScroll:true});
   }
  }
 }
 else if(page==='weekly'){const el=$('#club-agenda-follow');if(el)el.innerHTML=clubFollowContent()}
 else if(page==='rival'||page==='copa'){const el=$('#rival-live-follow');if(el?.dataset.team)el.innerHTML=clubFollowContent(Date.now(),el.dataset.team)}
}
function activityToday(limit=12){
 const bits=new Intl.DateTimeFormat('en-US',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=k=>bits.find(x=>x.type===k)?.value;const today=get('year')+'-'+get('month')+'-'+get('day');
 let rows=(reality.activity||[]).filter(a=>a.date>=today||a.status==='jugado'&&Date.parse(today)-Date.parse(a.date)<14*864e5).sort((a,b)=>Number(a.date<today)-Number(b.date<today)||(a.date>=today?a.date.localeCompare(b.date):b.date.localeCompare(a.date))||String(a.time||'').localeCompare(String(b.time||''))).slice(0,limit);
 const header='<p class="note">Horarios de Argentina. Partido del club ≠ participación confirmada. Las actuaciones se incorporan después del partido.</p>';
 return header+(rows.length?rows.map(activityCard).join(''):'<p class="note">No hay nuevos partidos verificados para mostrar.</p>');
}
function dailySummary(){
 const n=(dailyStatus.parts||[]).reduce((t,p)=>t+(p.ok||0),0),total=dailyStatus.total||54;
 const date=dailyStatus.lastAttempt?new Date(dailyStatus.lastAttempt).toLocaleString('es-AR',{timeZone:'America/Argentina/Buenos_Aires',dateStyle:'short',timeStyle:'short'}):'Primera consulta nocturna pendiente';
 return '<div class="daily-status"><div><strong>Actualización diaria</strong><small>Informe editorial: '+escape(reality.reviewed||reality.updated)+' · Estadísticas compartidas: '+escape(date)+'</small></div><span class="badge '+(n?'green':'yellow')+'">'+n+'/'+total+' fichas consultadas</span></div><p class="note">Consulta de partidos finalizados cada 10 minutos; revisión de fichas completa al cierre del día. Una ficha sin actualizar queda pendiente; no se inventan estadísticas, lesiones ni altas.</p>';
}
function dailyUpdates(){return dailySummary()+currentArgentinaPanel()+block('Agenda de clubes y actuaciones',activityToday(),btn('Ver seguimiento','nav:follow','secondary small'))+block('Disponibilidad y lesiones',[...new Set([...Object.keys(reality.availability||{}),...Object.keys(clubCurrent.arg||{}).filter(id=>clubCurrent.arg[id].availability)])].map(id=>[id,player(id)?availabilityOf(player(id)):null]).filter(([id,n])=>n&&player(id)&&isPriority(player(id))).map(([id])=>'<article class="activity-row"><div><button class="text-player" data-action="profile:'+escape(id)+'"><b>'+escape(player(id).name)+'</b></button>'+availabilityPanel(player(id))+'</div></article>').join('')||'<p class="note">No hay partes documentados incorporados en esta revisión. No equivale a que todos estén disponibles.</p>')}
function refreshVisibleData(){updateShell();if(page==='history'&&document.activeElement?.closest('#pass-value-analysis'))return;if(page==='rival'&&(spPlayback.running||Date.now()<rivalChoiceInteractionUntil||document.activeElement?.closest('#chat-room,.rival-analysis,.rival-switch,#board-rival-choice')||document.querySelector('#rival-abp-panel:not([hidden])')))return;if($('#modal').hidden&&(page==='home'||page==='news'||page==='competition'||page==='rival'||page==='minutes'||page==='history'))render();else if(page==='squad'&&$('#player-table')&&!squadDrag)refreshSquadCandidates();else if(page==='scouting'&&$('#scout-table'))$('#scout-table').innerHTML=scoutTable();}
function mergeEditorial(b){
 if(!b?.reviewed||b.reviewed<(reality.reviewed||reality.updated)||!Array.isArray(b.news)||!Array.isArray(b.activity))return;
 const merge=(a,x)=>Array.from(new Map([...a,...x].map(n=>[n.id,n])).values());
 if(Array.isArray(b.nationalMinutes))reality.nationalMinutes=merge(reality.nationalMinutes||[],b.nationalMinutes);if(Array.isArray(b.clubAgenda))reality.clubAgenda=safeClubAgenda(b.clubAgenda);reality.news=merge(reality.news,b.news.filter(n=>!marchAgendaRevision||n.id!=='japan-20261223'));if(Array.isArray(b.opponentUpdates))reality.opponentUpdates=b.opponentUpdates;if(b.shirtHistory&&typeof b.shirtHistory==='object')Object.assign(reality.shirtHistory||(reality.shirtHistory={}),b.shirtHistory);reality.activity=merge(reality.activity||[],b.activity);Object.assign(reality.availability||(reality.availability={}),b.availability||{});Object.assign(reality.clubs,b.clubs||{});for(const [slot,fixture] of Object.entries(b.matches||{})){
  // A cached or speculative report cannot revert a confirmed CT fixture.
  if(marchAgendaRevision&&marchSlots.includes(slot)&&(b.reviewed<=marchAgendaRevision.date||fixture.status!=='Confirmado'||!fixture.date))continue;
  reality.matches[slot]=fixture;
 }
 if(Array.isArray(b.editorialFocus))reality.editorialFocus=[...new Set(b.editorialFocus)].slice(0,5);
 if(b.priorityExtra?.length){reality.priorityExtra=b.priorityExtra;priorityExtra.clear();b.priorityExtra.forEach(x=>priorityExtra.add(x))}
 if(Array.isArray(b.reserve)){reality.reserve=b.reserve;reserveIds.clear();b.reserve.forEach(x=>reserveIds.add(x))}
 if(Array.isArray(b.candidates))for(const row of b.candidates){if(!Array.isArray(row)||row.length<7||!validateRow({id:row[0],name:row[1],y:row[2],group:row[3],roles:String(row[4]).split(','),rating:row[5]}))continue;const i=nationalData.ARG.findIndex(r=>r[0]===row[0]);if(i>=0)nationalData.ARG[i]=row;else nationalData.ARG.push(row)}
 if(b.latest?.ids?.every(id=>nationalData.ARG.some(r=>r[0]===id))&&b.latest.date>=reality.latest.date){reality.latest={...reality.latest,...b.latest};latestIds.clear();b.latest.ids.forEach(id=>latestIds.add(id))}
 reality.reviewed=b.reviewed;reality.updated=b.reviewed;reality.version='editorial-'+b.reviewed;players=buildPlayers(teamCode);for(const p of players)if(!state.playerData[p.id])state.playerData[p.id]={rating:p.rating,fitness:98,form:70,caps:0,goals:0};syncAgenda(state);editorialLoaded=true;
}
function mergeRadarData(d){
 if(!Array.isArray(d?.players))return;
 for(const r of d.players){
  if(!r||!/^radar-[a-z0-9-]{1,120}$|^[a-z0-9_áéíóúñ-]{1,80}$/i.test(r.id)||typeof r.name!=='string'||r.name.length>80||!Number.isInteger(r.y)||r.y<1980||r.y>2026||!['GK','D','M','F'].includes(r.group)||!['POR','PD'].includes(r.role)||!Array.isArray(r.matches))continue;
  let row=nationalData.ARG.find(x=>x[0]===r.id||plainName(x[1])===plainName(r.name)||r.slug&&x[7]===r.slug)||additions.ARG.find(x=>x[0]===r.id||plainName(x[1])===plainName(r.name));
  if(!row){row=[r.id,r.name,r.y,r.group,r.role,70,Math.max(70,r.y>=2003?82:73),r.slug,r.club,'Radar · Elegibilidad a confirmar'];const i=radarRows.findIndex(x=>x[0]===r.id);if(i>=0)radarRows[i]=row;else radarRows.push(row)}
  const id=row[0];
  const matches=r.matches.filter(m=>m&&typeof m.date==='string'&&m.clubMatch===true&&m.club&&m.opponent&&m.min>0&&/^https:\/\/almanacstats\.com\//.test(m.url||'')).slice(0,8);
  if(matches.length)radarEvidence[id]={matches,lastSeen:r.lastSeen};
  if(r.profile?.status==='ok'&&!feedLinks['ARG:'+id]&&r.profile.updated>(feedCache['ARG:'+id]?.updated||0))feedCache['ARG:'+id]=r.profile;
 }
 if(d.status)radarStatus=d.status;
 put('argentina2030-radar-rows-v1',radarRows);put('argentina2030-radar-evidence-v1',radarEvidence);put('argentina2030-radar-status-v1',radarStatus);put('argentina2030-public-feed-v1',feedCache);
 players=buildPlayers(teamCode);for(const p of players)if(!state.playerData[p.id])state.playerData[p.id]={rating:p.rating,fitness:98,form:70,caps:0,goals:0};
}
function currentArgentinaPanel(){
 const rows=Object.entries(clubCurrent.arg||{}).flatMap(([id,p])=>(p.matches||[]).map(m=>({id,m}))).filter(x=>player(x.id)&&isPriority(player(x.id))&&Date.parse(x.m.date)>=Date.now()-3*864e5).sort((a,b)=>b.m.date.localeCompare(a.m.date)||(b.m.mid||0)-(a.m.mid||0)).slice(0,12);
 return rows.length?block('Últimas actuaciones',rows.map(({id,m})=>'<article class="rival-current-row"><div><button class="text-player" data-action="profile:'+escape(id)+'"><b>'+escape(player(id).name)+'</b></button><small class="note">'+escape(m.club)+'</small></div><div>'+escape(currentMatchText(m))+'<small class="note">Nivel de juego '+gameLevel(player(id))+'</small></div></article>').join('')):'';
}
async function loadClubCurrent(){
 if(clubCurrentBusy||document.hidden||!navigator.onLine||!/^https?:$/.test(location.protocol))return;
 clubCurrentBusy=true;try{
  const r=await fetch('/api/club-current',{cache:'no-cache',signal:AbortSignal.timeout(12000)});if(!r.ok)return;const d=await r.json();
  if(!d.arg||!d.rivals)return;
  const changed=JSON.stringify(d)!==JSON.stringify(clubCurrent),newMatch=d.lastVerified>clubCurrent.lastVerified;if(changed){clubCurrent=d;put('argentina2030-club-current-v1',d);refreshVisibleData();if(newMatch&&page==='weekly')loadClubWeekly()}
 }catch{}finally{clubCurrentBusy=false}
}
async function loadDailyData(){
 if(dailyBusy||typeof location==='undefined'||!/^https?:$/.test(location.protocol)||!navigator.onLine)return;
 dailyBusy=true;let changed=false;
 try{
  const result=await Promise.allSettled([fetch('/api/daily-data',{cache:'no-cache',signal:AbortSignal.timeout(12000)}),fetch('/api/editorial',{cache:'no-cache',signal:AbortSignal.timeout(12000)}),fetch('/api/radar',{cache:'no-cache',signal:AbortSignal.timeout(12000)})]);
  if(result[0].status==='fulfilled'&&result[0].value.ok){const d=await result[0].value.json();if(d.profiles&&d.total){dailyStatus={lastAttempt:d.lastAttempt,total:d.total,parts:d.parts||[]};put('argentina2030-daily-status-v1',dailyStatus);for(const [id,f] of Object.entries(d.profiles)){let p=player(id);if(p&&f.status==='ok'&&Number.isFinite(f.updated)&&f.updated>(feedFor(p)?.updated||0)&&!feedLinks[feedKey(p)])feedCache[feedKey(p)]=f}put('argentina2030-public-feed-v1',feedCache);changed=true}}
  if(result[1].status==='fulfilled'&&result[1].value.ok){let b=await result[1].value.json();if(b.reviewed){mergeEditorial(b);put('argentina2030-editorial-cache-v1',b);changed=true}}
  if(result[2].status==='fulfilled'&&result[2].value.ok){mergeRadarData(await result[2].value.json());changed=true}
 }catch(e){console.warn('Actualización compartida no disponible',e?.message)}finally{dailyBusy=false;if(changed)refreshVisibleData()}
}
function newsView(){
 let shared=[...reality.news].sort((a,b)=>b.date.localeCompare(a.date)),mine=[...personalNews].sort((a,b)=>b.date.localeCompare(a.date));
 return top('Novedades','',btn('Registrar novedad','newnote','primary'))+
 '<div class="layout"><div class="stack">'+dailyUpdates()+block('Base común · '+reality.updated,shared.map(n=>newsHTML(n)).join(''),'<span class="badge green">Fuentes públicas</span>')+'</div><div class="stack">'+block('Mi cuaderno',mine.length?mine.map(n=>newsHTML(n)).join(''):'<p class="note">Todavía no registraste observaciones. Podés anotar interpretaciones, informes públicos, rumores o datos de seguimiento y marcar un jugador en foco.</p><div style="margin-top:12px">'+btn('Añadir una observación','newnote','primary')+'</div>','<span class="badge">Solo este navegador</span>')+block('Cómo se actualiza','<p class="note">La revisión diaria publica novedades verificadas y consulta las fichas prioritarias en el servidor, sin que tengas que abrir la plataforma. El navegador conserva la última información y puede consultar fichas adicionales. Los rumores de fichajes nunca sustituyen el club confirmado. Tus notas no se publican en el chat.</p>')+'</div></div>';
}
function agendaHero(f){
 const status=f.legacy?'Simulación previa':f.status||'Escenario';
 return '<section class="hero"><div class="hero-label"><span>PRÓXIMA VENTANA · '+escape(status.toUpperCase())+'</span><span class="badge dark">'+escape(nextLabel(f))+'</span></div><div class="versus"><div>'+teamIcon(teamCode)+'<div class="team-name">Argentina</div><div class="team-detail">Tu once · '+state.lineup.filter(Boolean).length+'/11</div></div><div class="vs-label">VS</div><div>'+teamIcon(f.op)+'<div class="team-name">'+escape(loc(teams[f.op].name))+'</div><div class="team-detail">'+escape(f.slot?f.status||'Por definir':'Simulación')+'</div></div></div><div class="hero-bottom"><small>'+escape(f.venue||'Sede por definir')+'<br>'+(f.date?'Fecha de agenda: '+escape(f.date):'Día y horario no confirmados')+'</small><div class="row-actions">'+(f.slot?btn('Editar escenario','editfixture:'+f.slot,'secondary',state.match?'disabled':''):'')+(f.op!=='TBD'?btn('Informe del rival','nav:rival','secondary'):'')+btn(state.match?'Continuar simulación':f.op==='TBD'?'Ver agenda':'Preparar simulación','nav:'+(state.match?'match':f.op==='TBD'?'competition':'tactics'),'primary')+'</div></div></section>';
}
function agendaDateText(date){return date?new Intl.DateTimeFormat('es-AR',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z')):''}
function agendaList(all=false){
 const start=all?0:state.records.length,end=all?state.fixtures.length:Math.min(state.fixtures.length,start+4);
 return '<div class="agenda-list">'+state.fixtures.slice(start,end).map((f,index)=>{
   const i=start+index,r=state.records[i],canEdit=f.slot&&i>=state.records.length+(state.match?1:0);
   const label=f.legacy?'Simulación anterior':f.status||'Escenario local';
   const klass=label==='Confirmado'?'green':label==='Probable'||label==='Posible'?'yellow':'';
   return '<div class="agenda-row"><div class="agenda-date">'+escape(f.date?agendaDateText(f.date):f.range||nextLabel(f))+'</div><div><b>'+escape(loc(teams[f.op].name))+'</b><p class="note">'+escape(f.venue||'Sede por definir')+'</p>'+sourceLink(f.source,'Fuente')+'</div><div><span class="badge '+klass+'">'+escape(label)+'</span>'+(r?'<p class="note">Simulado: '+r.gf+' – '+r.ga+'</p>':'')+'</div>'+(canEdit?btn('Editar','editfixture:'+f.slot,'secondary small'):'')+'</div>';
 }).join('')+'</div>';
}
function agendaView(){
 return top('Agenda de la Selección mayor','Calendario FIFA 2027 – 2028','<div class="row-actions">'+btn('Ver novedades','nav:news','secondary')+copaEntry('competition')+'</div>')+
 '<div class="notice" style="margin-bottom:16px"><b>Actualizado al '+reality.updated.split('-').reverse().join('/')+'</b><p>Gira de marzo: Corea del Sur en Seúl (jueves 25) y Japón en Tokio (martes 30), según la comunicación recibida por el cuerpo técnico. Horarios y estadios pendientes. Las simulaciones no son resultados reales.</p>'+sourceLink(reality.fifaSource,'Calendario FIFA')+' · '+sourceLink(reality.calendarSource,'Fechas 2027')+' · '+sourceLink(reality.news.find(n=>n.id==='gira-20261222')?.url,'Comunicado AFA')+'</div><div class="window-grid">'+reality.windows.map(w=>'<div class="card pad window-card"><span class="eyebrow">'+w.label+'</span><h3>'+w.range+'</h3><p class="note">Hasta '+w.max+' partidos · '+escape(w.detail)+'</p></div>').join('')+'</div>'+
 selectionsCalendar()+block('Partidos y escenarios de planificación',agendaList(true),'<span class="badge">Editable en tu navegador</span>')+'<p class="source-note">Cada plaza representa capacidad de la ventana FIFA, no compromiso programado. Los rivales pendientes no se pueden simular hasta que elijas uno. Las simulaciones ya disputadas se conservan. Las confirmaciones del cuerpo técnico actualizan la referencia de los próximos encuentros.</p>';
}
function fixtureModal(slot){
 const w=reality.windows.find(w=>slot.startsWith(w.id+'-')),f=state.fixtures.find(f=>f.slot===slot);if(!w||!f||state.fixtures.indexOf(f)<state.records.length+(state.match?1:0))return notify('No se puede modificar una simulación comenzada.');
 const official=reality.matches[slot]||{};
 const options=Object.keys(teams).filter(c=>!['ARG','CAT'].includes(c)).sort((a,b)=>a==='TBD'?-1:b==='TBD'?1:loc(teams[a].name).localeCompare(loc(teams[b].name),'es'));
 modal('Planificar '+w.label,'<p class="note">Ventana FIFA: '+escape(w.range)+'. La referencia común es '+escape(official.op?loc(teams[official.op].name)+' · '+official.status:'rival pendiente')+'. Tu cambio será un escenario personal, no un anuncio oficial.</p><div class="settings-field"><label for="fixture-op">Rival</label><select id="fixture-op">'+options.map(c=>'<option value="'+c+'" '+(c===f.op?'selected':'')+'>'+escape(loc(teams[c].name))+'</option>').join('')+'</select></div><div class="settings-field"><label for="fixture-date">Fecha tentativa o conocida (opcional)</label><input type="date" id="fixture-date" min="'+w.from+'" max="'+w.to+'" value="'+escape(f.date||'')+'"></div><div class="settings-field"><label for="fixture-venue">Sede (opcional)</label><input id="fixture-venue" maxlength="100" value="'+escape(f.venue==='Por definir'?'':f.venue||'')+'"></div><div id="fixture-error" class="form-feedback" role="alert"></div><div class="row-actions">'+btn('Guardar escenario','savefixture:'+slot,'primary')+btn('Restaurar referencia común','resetfixture:'+slot,'secondary')+'</div>',true);
}
function saveFixture(slot){
 const w=reality.windows.find(w=>slot.startsWith(w.id+'-')),f=state.fixtures.find(f=>f.slot===slot);if(!w||!f||state.fixtures.indexOf(f)<state.records.length+(state.match?1:0))return;
 const op=$('#fixture-op')?.value,date=$('#fixture-date')?.value||'',venue=$('#fixture-venue')?.value.trim()||'';
 if(!Object.hasOwn(teams,op)||op==='ARG'||op==='CAT'||date&&(date<w.from||date>w.to)){ $('#fixture-error').textContent='Elegí un rival y una fecha dentro de la ventana FIFA.';return; }
 const val={op,date,venue};if(!put('argentina2030-agenda-edits-v1',{...agendaEdits,[slot]:val})){$('#fixture-error').textContent='No se pudo guardar el escenario.';return}
 agendaEdits[slot]=val;syncAgenda(state);closeModal();go('competition');notify('Escenario guardado localmente.');
}
function resetFixture(slot){delete agendaEdits[slot];put('argentina2030-agenda-edits-v1',agendaEdits);syncAgenda(state);closeModal();go('competition');notify('Referencia común restaurada.')}
function identifyModal(){modal('Tu espacio personal','<p class="note">Ingresá con un nombre para identificar tus intervenciones. No necesitás una cuenta. El nombre y el rol son declarados, no verificados.</p><div class="settings-field"><label for="identity-name">Nombre</label><input id="identity-name" maxlength="40" value="'+escape(state.manager==='Seleccionador'?'':state.manager)+'" placeholder="Tu nombre"></div><div class="settings-field"><label for="identity-role">Participás como</label><select id="identity-role">'+['Integrante','Cuerpo técnico','Jugador','Analista','Otro'].map(x=>'<option '+(x===proposalRole?'selected':'')+'>'+x+'</option>').join('')+'</select></div><div class="form-feedback" id="identity-error" role="alert"></div>'+btn('Entrar a mi espacio','saveidentity','primary block'),true)}
function saveIdentity(){const n=$('#identity-name')?.value.trim();if(!n||/[<>]/.test(n)){$('#identity-error').textContent='Escribí un nombre válido.';return}state.manager=n;proposalRole=$('#identity-role').value;put('argentina2030-manager-name',n);put('argentina2030-proposer-role',proposalRole);closeModal();render();notify('Tu espacio está listo.');}
let weeklyReports=Array.isArray(reality.weeklySeed)?reality.weeklySeed:[],weeklyWeek='',weeklyWeekPinned=false,weeklyScope='priority',weeklyBusy=false;
let weeklyTeam='ARG',weeklyWindow='12',clubWeekly=null,clubWeeklySeq=0,clubWeeklyLoading=false;
const clubWeeklyTeamName=code=>loc(teams[code]?.name||code);
const weekDate=d=>String(d||'').split('-').reverse().join('/');
function weekRange(r){return weekDate(r.start)+' – '+weekDate(r.end)}
function weeklySelected(){if(clubWeekly?.team===weeklyTeam&&(!weeklyWeek||clubWeekly.report?.start===weeklyWeek))return clubWeekly.report;if(weeklyTeam==='ARG')return weeklyReports.find(r=>r.start===weeklyWeek)||(!weeklyWeek?weeklyReports[0]:null);return null}
function weekRows(r){return (r?.rows||[]).filter(p=>weeklyTeam!=='ARG'||weeklyScope==='all'||latestIds.has(p.id))}
function minutesOf(p){const m=(p.matches||[]).filter(x=>Number.isFinite(x.minutes));return m.length?m.reduce((a,x)=>a+x.minutes,0):null}
function weeklySum(p,k){const m=(p.matches||[]).filter(x=>Number.isFinite(x[k]));return m.length?m.reduce((a,x)=>a+x[k],0):null}
function weeklyLeague(s){
 const names={'uefa-champions-league':'Champions League','uefa-europa-league':'Europa League','uefa-europa-conference-league':'Conference League','premier-league':'Premier League','efl-cup':'Copa de la Liga inglesa','fa-cup':'FA Cup','la-liga':'LaLiga','serie-a':'Serie A','bundesliga':'Bundesliga','ligue-1':'Ligue 1','primeira-liga':'Liga Portugal','taca-de-portugal':'Copa de Portugal','jupiler-pro-league':'Liga belga','liga-profesional-argentina':'Liga Argentina'};
 return names[s]||String(s||'Clubes').replace(/-/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase())
}
function weeklyIcons(m){return [m.status==='bench'?'💺':m.status==='zero'?'0′':Number.isFinite(m.minutes)?m.minutes+'′':'—',m.goals>0?'⚽'+(m.goals>1?'×'+m.goals:''):'',m.assists>0?'🅰️'+(m.assists>1?'×'+m.assists:''):'',m.yellow>0?'🟨':'',m.red>0?'🟥':''].filter(Boolean).join(' ')}
function weeklyShort(p){const x=player(p.id);return x?mapName(x):p.name}
function weeklyDigest(report,asText=false){
 const groups=new Map(),rows=weekRows(report);
 for(const p of rows)for(const m of p.matches||[]){let k=weeklyLeague(m.competition);if(!groups.has(k))groups.set(k,[]);groups.get(k).push({p,m})}
 const lines=[...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0],'es')).map(([league,arr])=>{arr.sort((a,b)=>a.m.date.localeCompare(b.m.date)||a.p.name.localeCompare(b.p.name));return {league,items:arr.map(({p,m})=>({text:weeklyShort(p)+' '+weeklyIcons(m),url:m.url,opponent:m.opponent,date:m.date}))}});
 const missing=rows.filter(p=>!(p.matches||[]).length&&!(p.injuries||[]).length),injured=rows.filter(p=>p.injuries?.length);
 if(asText)return ['Seguimiento '+clubWeeklyTeamName(report.team||'ARG')+' · '+weekRange(report),...lines.map(g=>g.league+': '+g.items.map(i=>i.text).join(' · ')),...(injured.length?['🤕 Lesión informada: '+injured.map(p=>p.name).join(' · ')]:[]),...(missing.length?['Sin registro confirmado: '+missing.map(p=>p.name).join(' · ')]:[]),'Fuente: AlmanacStats y fuentes verificadas.'].join('\n');
 return lines.map(g=>'<div class="weekly-league"><b>'+escape(g.league)+'</b><div>'+g.items.map(i=>'<a href="'+escape(/^https:\/\//.test(i.url||'')?i.url:'https://almanacstats.com')+'" target="_blank" rel="noopener noreferrer" title="'+escape(weekDate(i.date)+' · '+i.opponent)+'">'+escape(i.text)+'</a>').join('')+'</div></div>').join('')+(injured.length?'<div class="weekly-league"><b>🤕 Lesiones publicadas</b><div>'+injured.map(p=>'<span>'+escape(p.name)+'</span>').join('')+'</div></div>':'')+(missing.length?'<p class="note">Sin registros confirmados: '+escape(missing.map(p=>weeklyShort(p)).join(' · '))+'. No significa que no jugaron.</p>':'')
}
function weeklySummaryRows(report){
 const rows=report?.rows||[];if(weeklyTeam!=='ARG'||weeklyScope==='all')return [...rows].sort((a,b)=>Number(latestIds.has(b.id))-Number(latestIds.has(a.id))||a.name.localeCompare(b.name,'es'));
 const map=new Map(rows.map(p=>[p.id,p]));return (reality.latest?.ids||[]).map(id=>map.get(id)||{id,name:player(id)?.name||id,club:reality.clubs?.[id]||'',matches:[],injuries:[],status:'unavailable',priority:true});
}
const weeklyPosTeam=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\b(fc|cf|ac|sc|ssc|afc|club|football|futbol|calcio)\b/g,' ').replace(/\s+/g,' ').trim();
function weeklyPositionZone(q){const depth=q.y<33.33?'tercio ofensivo':q.y>66.67?'tercio defensivo':'tercio medio',side=q.x<33.33?'izquierdo':q.x>66.67?'derecho':'central';return depth+' · carril '+side}
function weeklyPositions(p,report){
 if(weeklyTeam!=='ARG')return [];
 // Public observations only; private tactical references never appear in shareable summaries.
 const maps=[...(report?.positions?.[p.id]||[]),...(positionData.club?.[p.id]||[])],seen=new Set(),out=[];
 for(const m of p.matches||[]){if(!(m.minutes>0))continue;const q=maps.find(q=>validPos(q)&&q.date===m.date&&q.date>=report.start&&q.date<=report.end&&weeklyPosTeam(q.club)&&weeklyPosTeam(q.opponent)&&weeklyPosTeam(q.club)===weeklyPosTeam(m.club)&&weeklyPosTeam(q.opponent)===weeklyPosTeam(m.opponent));if(!q)continue;const k=m.date+'|'+weeklyPosTeam(m.club)+'|'+weeklyPosTeam(m.opponent);if(seen.has(k))continue;seen.add(k);out.push({...q,zone:weeklyPositionZone(q)})}
 return out;
}
function weeklySummaryItem(p,report){
 const matches=(p.matches||[]).filter(m=>Number.isFinite(m.minutes)),played=matches.filter(m=>m.minutes>0),min=matches.length?matches.reduce((a,m)=>a+m.minutes,0):null,stats=[];
 const goals=weeklySum(p,'goals'),assists=weeklySum(p,'assists'),yellow=weeklySum(p,'yellow'),red=weeklySum(p,'red');
 if(goals>0)stats.push(goals+' '+(goals===1?'gol':'goles'));if(assists>0)stats.push(assists+' '+(assists===1?'asistencia':'asistencias'));if(yellow>0)stats.push(yellow+' 🟨');if(red>0)stats.push(red+' 🟥');
 const ratings=played.filter(m=>Number.isFinite(m.rating)&&m.rating>0&&m.rating<=10);if(ratings.length)stats.push('Nota '+(ratings.reduce((a,m)=>a+m.rating,0)/ratings.length).toFixed(1).replace('.',',')+(ratings.length<played.length?' ('+ratings.length+' con nota)':''));
 const recordedClubs=[...new Set(matches.map(m=>m.club).filter(Boolean))],club=matches.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).find(m=>m.club)?.club||p.club||'';
 const parts=matches.map(m=>weekDate(m.date).slice(0,5)+' · '+(recordedClubs.length>1&&m.club?m.club+' ':'')+'vs. '+(m.opponent||'Rival')+' '+m.minutes+'′');
 const positions=weeklyPositions(p,report),zones=[...new Set(positions.map(q=>q.zone))];
 const activity=min===null?'Sin registro confirmado':min===0?'Sin ingresar · '+matches.length+' '+(matches.length===1?'partido registrado':'partidos registrados'):played.length+' '+(played.length===1?'partido con minutos':'partidos con minutos');
 return {name:p.name,id:p.id,club,min,activity,parts,stats,positions,zones,played:played.length,injured:(p.injuries||[]).length>0};
}
function weeklyPlayerSummary(report,asText=false){
 const items=weeklySummaryRows(report).map(p=>weeklySummaryItem(p,report));
 const mapped=items.filter(p=>p.positions.length).length;
 if(asText)return ['Argentina 2030 · '+clubWeeklyTeamName(report.team||weeklyTeam)+' · '+weekRange(report),...items.map(p=>[p.name,(p.min===null?'Sin registro confirmado':p.min+'′ registrados'),p.min===null?'':p.activity,...p.parts,...p.stats,p.injured?'🤕 Lesión informada':'',p.zones.length?'Pos. promedio: '+p.zones.join(' / ')+(p.positions.length<p.played?' (parcial)':''):mapped&&p.played>0?'Pos. promedio: sin registro':''].filter(Boolean).join(' · ')),...(weeklyTeam==='ARG'&&mapped===0?['Posiciones promedio: sin mapas verificados de esta semana.']:[]),'— Sin registro no significa que no haya jugado.'].join('\n');
 return '<section class="card pad weekly-player-summary"><div class="section-header"><div><h2>Resumen de la semana</h2><p class="note">'+escape(weekRange(report))+(weeklyTeam==='ARG'&&weeklyScope==='priority'?' · Últimos convocados':'')+'</p></div></div><div class="weekly-summary-list">'+items.map(p=>'<article class="weekly-summary-row"><div class="weekly-summary-name"><b>'+escape(p.name)+'</b><small>'+escape(p.club)+'</small></div><div class="weekly-summary-min '+(p.min===null?'unknown':'')+'"><strong>'+ (p.min===null?'—':p.min+'′')+'</strong><small>'+escape(p.activity)+'</small></div><div class="weekly-summary-observation">'+(p.parts.length?'<div>'+escape(p.parts.join(' · '))+'</div>':'')+(p.stats.length||p.injured?'<div class="weekly-summary-stats">'+escape([...p.stats,p.injured?'🤕 Lesión informada':''].filter(Boolean).join(' · '))+'</div>':'')+(p.positions.length?'<div class="weekly-summary-positions"><span class="weekly-position-mini" aria-label="Posiciones promedio observadas">'+p.positions.map(q=>'<i style="left:'+q.x+'%;top:'+q.y+'%"></i>').join('')+'</span><span>'+escape(p.zones.join(' / '))+(p.positions.length<p.played?' · parcial':'')+'</span></div>':mapped&&p.played>0?'<div class="note">Pos. promedio: sin registro</div>':'')+'</div></article>').join('')+'</div><p class="note weekly-summary-note">'+(weeklyTeam==='ARG'?mapped+'/'+items.length+' con posiciones promedio verificadas. ':'')+'Minutos registrados; — no equivale a 0. Las posiciones corresponden a los mapas de acciones disponibles, no al puesto nominal.</p></section>';
}
function weeklyRow(p){
 const min=minutesOf(p),played=(p.matches||[]).filter(m=>m.minutes>0).length,ga=weeklySum(p,'goals'),as=weeklySum(p,'assists'),y=weeklySum(p,'yellow'),r=weeklySum(p,'red');
 const matches=(p.matches||[]).map(m=>'<div class="weekly-match"><span>'+escape(weekDate(m.date).slice(0,5))+' · '+escape(m.opponent||'—')+'</span><b>'+escape(weeklyIcons(m))+'</b> '+sourceLink(m.url,'Ficha')+'</div>').join('');
 const injuries=(p.injuries||[]).map(i=>'<div class="weekly-match">🤕 '+escape(i.description||'Lesión informada')+' · '+sourceLink(i.url,'Fuente')+'</div>').join('');
 const label=p.status==='ok'?'Sin registro de partido':'Ficha sin confirmar',club=(p.matches||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).find(m=>m.club)?.club||p.club||'Club por confirmar';
 return '<tr><td><b>'+escape(p.name)+'</b><small class="weekly-club">'+escape(club)+'</small></td><td>'+ (min===null?'—':played)+'</td><td class="weekly-min"><strong>'+ (min===null?'—':min+'′')+'</strong></td><td>'+ (ga===null?'—':ga)+'</td><td>'+ (as===null?'—':as)+'</td><td>'+ (y===null?'—':y)+(r>0?' / 🟥'+r:'')+'</td><td>'+ (matches||'<span class="weekly-unconfirmed">'+label+'</span>')+injuries+'</td></tr>'
}
function weeklyHistoryRows(){
 if(clubWeekly?.team===weeklyTeam)return clubWeekly.history||[];
 if(weeklyTeam!=='ARG')return [];
 return weeklyReports.flatMap(r=>(r.rows||[]).map(p=>({week:r.start,player:p.id,name:p.name,club:p.club,priority:Number(p.priority),minutes:minutesOf(p),pj:(p.matches||[]).filter(m=>m.minutes>0).length,goals:weeklySum(p,'goals'),assists:weeklySum(p,'assists')})));
}
function weeklyArchive(){
 const source=weeklyHistoryRows().filter(p=>weeklyTeam!=='ARG'||weeklyScope==='all'||latestIds.has(p.player)),all=new Map();
 const weeks=[...new Set(source.map(x=>x.week))].sort().reverse(),selected=weeklySelected()?.start,index=Math.max(0,weeks.indexOf(selected)),visible=weeklyWindow==='all'?weeks:weeks.slice(Math.max(0,index-3),Math.max(0,index-3)+12);
 for(const p of source){if(!all.has(p.player))all.set(p.player,{name:p.name,priority:!!p.priority,values:new Map()});const q=all.get(p.player);q.values.set(p.week,p.minutes);q.priority=q.priority||!!p.priority}
 const ordered=[...all.values()].sort((a,b)=>Number(b.priority)-Number(a.priority)||a.name.localeCompare(b.name,'es'));
 return '<section class="card pad weekly-archive"><div class="section-header"><h2>Planilla semana a semana</h2><label class="weekly-window-label"><select id="weekly-window" aria-label="Semanas a mostrar"><option value="12" '+(weeklyWindow==='12'?'selected':'')+'>12 semanas</option><option value="all" '+(weeklyWindow==='all'?'selected':'')+'>Todas las semanas</option></select></label></div><div class="table-wrap weekly-matrix"><table><thead><tr><th>Jugador</th>'+visible.map(w=>'<th class="'+(w===selected?'weekly-selected':'')+'">'+escape(weekDate(w).slice(0,5))+'<small>'+escape(w.slice(0,4))+'</small></th>').join('')+'<th>Total registrado</th></tr></thead><tbody>'+ordered.map(p=>{const values=[...p.values.values()].filter(Number.isFinite);return '<tr><td><b>'+escape(p.name)+'</b></td>'+visible.map(w=>'<td class="'+(w===selected?'weekly-selected ':'')+(p.values.get(w)>0?'played-minute':p.values.get(w)===0?'bench-minute':'absent-minute')+'">'+(p.values.get(w)??'—')+'</td>').join('')+'<td><b>'+(values.length?values.reduce((a,b)=>a+b,0):'—')+'</b></td></tr>'}).join('')+'</tbody></table></div><p class="note">Minutos de club registrados. 0 = sin ingresar, comprobado. — = sin datos confirmados. Total de todas las semanas archivadas.</p></section>'
}
const followPages=['weekly'];
function followTabs(active){return active==='weekly'?'<div id="club-agenda-follow">'+clubFollowContent()+'</div>':''}
let nationalMinuteScope='played';
function nationalMinuteMatches(){return (Array.isArray(reality.nationalMinutes)?reality.nationalMinutes:[]).filter(m=>m&&typeof m.id==='string'&&typeof m.date==='string'&&typeof m.op==='string'&&Array.isArray(m.rows)).sort((a,b)=>a.date.localeCompare(b.date))}
function nationalMinuteRows(matches=nationalMinuteMatches(),scope=nationalMinuteScope){
 const found=new Map();
 for(const m of matches)for(const r of m.rows){if(typeof r?.name!=='string'||!Number.isInteger(r.minutes)||r.minutes<0||r.minutes>120)continue;const k=norm(r.name);if(!found.has(k))found.set(k,{name:r.name,minutes:0,played:0,starts:0,cells:{}});const v=found.get(k);if(Object.hasOwn(v.cells,m.id))continue;v.cells[m.id]=r.minutes;v.minutes+=r.minutes;v.played+=Number(r.minutes>0);v.starts+=Number(r.starter===true)}
 const latest=new Set((reality.latest?.ids||[]).map(id=>norm(player(id)?.name||'')));
 return [...found.values()].filter(r=>scope==='all'||scope==='latest'&&latest.has(norm(r.name))||scope==='played'&&r.minutes>0).sort((a,b)=>b.minutes-a.minutes||a.name.localeCompare(b.name,'es'));
}
function nationalMinutesCSV(){
 const ms=nationalMinuteMatches(),rs=nationalMinuteRows(ms);
 const csv=[['Jugador','Total','PJ','Titularidades',...ms.map(m=>m.date+' '+m.op)],...rs.map(r=>[r.name,r.minutes,r.played,r.starts,...ms.map(m=>r.cells[m.id]??'—')])].map(row=>row.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(';')).join('\n');
 saveFile('minutos-seleccion-post-mundial-2026.csv','\ufeff'+csv,'text/csv;charset=utf-8');
}
function minutesView(){
 const ms=nationalMinuteMatches(),rows=nationalMinuteRows(ms),max=ms.reduce((a,m)=>a+(m.duration||90),0);
 return top('Minutos en Selección','',btn('Descargar CSV','nationalminutecsv','secondary'))+
 '<section class="card pad national-minutes-panel"><div class="national-minutes-heading"><div><h2>Minutos · Selección mayor</h2><p class="note">Post Mundial 2026 · '+ms.length+' partidos · '+max+' minutos posibles</p></div><label class="national-minutes-filter"><span>Jugadores</span><select id="national-minute-scope"><option value="played" '+(nationalMinuteScope==='played'?'selected':'')+'>Con minutos</option><option value="latest" '+(nationalMinuteScope==='latest'?'selected':'')+'>Lista anterior</option><option value="all" '+(nationalMinuteScope==='all'?'selected':'')+'>Todos en acta</option></select></label></div>'+
 '<div class="table-wrap national-minutes-scroll"><table class="national-minutes-table"><thead><tr><th>Jugador</th><th>Total</th><th>PJ</th>'+ms.map(m=>'<th>'+sourceLink(m.source,m.op)+'<small>'+escape(m.date.slice(8,10)+'/'+m.date.slice(5,7))+'</small></th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr><td><b>'+escape(r.name)+'</b></td><td class="national-minutes-total"><b>'+r.minutes+'</b><i style="--minute-percent:'+Math.min(100,Math.round(r.minutes/Math.max(1,max)*100))+'%"></i></td><td>'+r.played+'</td>'+ms.map(m=>{const v=r.cells[m.id];return '<td class="'+(v>0?'played-minute':v===0?'bench-minute':'absent-minute')+'">'+(v??'—')+'</td>'}).join('')+'</tr>').join('')+'</tbody></table></div>'+
 '<p class="note national-minute-note">Minutos reglamentarios, sin descuento. 0 = suplente sin ingresar; — = no figura en esa acta. Cada encabezado abre la ficha del partido; los retirados figuran únicamente como registro histórico.</p></section>';
}
function weeklyMinutesView(){
 const report=weeklySelected(),rows=report?weeklySummaryRows(report):[],ok=rows.filter(p=>p.matches?.length).length,detailsOpen=!!$('#weekly-detail-collapse')?.open;
 const weeks=clubWeekly?.team===weeklyTeam?clubWeekly.weeks:weeklyTeam==='ARG'?weeklyReports.map(r=>r.start):[];
 const selectors='<section class="card pad weekly-toolbar"><label>Semana<select id="weekly-week">'+weeks.map(w=>'<option value="'+escape(w)+'" '+(w===report?.start?'selected':'')+'>'+escape(weekDate(w))+' – '+escape(weekDate(new Date(Date.parse(w+'T12:00:00Z')+6*864e5).toISOString().slice(0,10)))+'</option>').join('')+'</select></label>'+(weeklyTeam==='ARG'?'<label>Jugadores<select id="weekly-scope"><option value="priority" '+(weeklyScope==='priority'?'selected':'')+'>Última convocatoria</option><option value="all" '+(weeklyScope==='all'?'selected':'')+'>Todos los seguidos</option></select></label>':'')+'<div class="weekly-coverage"><b>'+ok+'/'+rows.length+' con partidos registrados</b><small>'+(report?.open?'Semana en curso · se actualiza tras los partidos':'Semana archivada · revisión los lunes')+'</small></div></section>';
 const head=top('Seguimiento','','<div class="row-actions">'+btn('Copiar resumen','weeklycopy','secondary',!report?'disabled':'')+btn('Descargar planilla CSV','weeklycsv','primary',!report?'disabled':'')+'</div>')+followTabs('weekly')+selectors;
 if(!report)return head+block('Minutos de club','<p class="note">'+(clubWeeklyLoading?'Consultando el archivo…':'Sin registros para esta semana. Se mantienen los datos históricos al cambiar de rival.')+'</p>');
 return head+weeklyPlayerSummary(report)+'<details class="card pad weekly-detail-collapse" id="weekly-detail-collapse" '+(detailsOpen?'open':'')+'><summary>Planilla histórica y detalle de partidos</summary>'+weeklyArchive()+
 '<section class="card pad weekly-sheet"><div class="section-header"><h2>Detalle · '+escape(clubWeeklyTeamName(weeklyTeam))+'</h2><span class="badge">'+escape(weekRange(report))+'</span></div><div class="table-wrap"><table><thead><tr><th>Jugador / club</th><th>PJ</th><th>Minutos</th><th>G</th><th>A</th><th>🟨</th><th>Partidos / situación</th></tr></thead><tbody>'+rows.map(weeklyRow).join('')+'</tbody></table></div><p class="note">Semana lunes–domingo, hora argentina. Los registros existentes se conservan aunque la fuente no responda.</p></section>'+
 '<details class="card pad weekly-archive"><summary>Resumen por competición</summary>'+weeklyDigest(report)+'<p class="note">⚽ gol · 🅰️ asistencia · 🟨 amarilla · 🟥 roja · 💺 suplente sin ingresar · 🤕 lesión documentada.</p></details></details>';
}
async function loadClubWeekly(){
 if(typeof location==='undefined'||!/^https?:$/.test(location.protocol)||!navigator.onLine)return;
 const seq=++clubWeeklySeq,team=weeklyTeam,week=weeklyWeekPinned?weeklyWeek:'';clubWeeklyLoading=true;
 try{const r=await fetch('/api/club-weekly?team='+encodeURIComponent(team)+(week?'&week='+encodeURIComponent(week):''),{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error();const d=await r.json();if(seq!==clubWeeklySeq||team!==weeklyTeam||!d.report||!Array.isArray(d.history))return;clubWeekly=d;weeklyWeek=d.report.start;if(page==='weekly'&&$('#modal').hidden)render()}
 catch(e){if(seq===clubWeeklySeq&&page==='weekly'&&$('#modal').hidden)render()}finally{if(seq===clubWeeklySeq)clubWeeklyLoading=false}
}
function weekTeaser(){const r=weeklyReports[0];return '<section class="card weekly-teaser"><div><h3>Actividad semanal</h3><small>'+ (r?escape(weekRange(r))+' · '+r.rows.filter(p=>p.priority&&p.matches?.length).length+' convocados con registros':'Cada lunes · 08:00 ARG')+'</small></div>'+btn('Ver actividad','nav:weekly','secondary small')+'</section>'}
async function loadWeekly(){
 if(weeklyBusy||typeof location==='undefined'||!/^https?:$/.test(location.protocol)||!navigator.onLine)return;
 weeklyBusy=true;try{const r=await fetch('/api/weekly-data',{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error();const d=await r.json();if(!Array.isArray(d.reports))throw Error();let map=new Map(weeklyReports.map(r=>[r.start,r]));for(const r of d.reports)if(typeof r.start==='string'&&Array.isArray(r.rows))map.set(r.start,r);weeklyReports=[...map.values()].sort((a,b)=>b.start.localeCompare(a.start));if(page==='weekly'||page==='home'||page==='news'||page==='scouting'){if($('#modal').hidden)render()}else if(page==='squad'&&!squadDrag)refreshSquadCandidates()}
 catch(e){console.warn('Weekly archive not available',e?.message)}finally{weeklyBusy=false}
}
function csvCell(v){let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
function weeklyCSV(){
 const header=['Selección','Semana desde','Semana hasta','Jugador','Club','Prioritario','Partidos con minutos','Minutos registrados','Goles','Asistencias','Estado de datos'];
 const lines=weeklyHistoryRows().filter(p=>weeklyTeam!=='ARG'||weeklyScope==='all'||latestIds.has(p.player)).sort((a,b)=>a.week.localeCompare(b.week)||a.name.localeCompare(b.name,'es')).map(p=>[clubWeeklyTeamName(weeklyTeam),p.week,new Date(Date.parse(p.week+'T12:00:00Z')+6*864e5).toISOString().slice(0,10),p.name,p.club,p.priority?'Sí':'No',p.minutes==null?'':p.pj,p.minutes,p.goals,p.assists,p.minutes==null?'Sin datos confirmados':'Registro disponible']);
 saveFile('Argentina-2030-Minutos-'+weeklyTeam+'.csv','\uFEFF'+[header,...lines].map(x=>x.map(csvCell).join(';')).join('\r\n'),'text/csv;charset=utf-8');
}
async function weeklyCopy(){const r=weeklySelected();if(!r)return;const text=weeklyPlayerSummary(r,true);try{await navigator.clipboard.writeText(text);notify('Resumen copiado.')}catch{modal('Resumen semanal','<textarea readonly rows="12" style="width:100%">'+escape(text)+'</textarea>',true)}}
function selectionsCalendar(){
 const afa='https://www.afa.com.ar/es/posts/conmebol-oficializo-el-calendario-de-torneos-sudamericanos-2027-y-2028',u20='https://www.afa.com.ar/es/posts/la-copa-mundial-sub-20-de-la-fifa-tiene-fecha-confirmada';
 const cats=[['Mayor',reality.windows.map(w=>({dates:w.range,competition:'Fecha FIFA',site:'Hasta '+w.max+' partidos',url:reality.fifaSource}))],['Sub-20',[{dates:'22 ene – 7 feb',competition:'Sudamericano Sub-20',site:'Colombia',url:afa},{dates:'17 sep – 9 oct',competition:'Mundial Sub-20',site:'Azerbaiyán / Uzbekistán · si clasifica',url:u20}]],['Sub-17',[{dates:'9–25 abril',competition:'Sudamericano Sub-17',site:'Paraguay',url:afa},{dates:'Nov – dic · a confirmar',competition:'Mundial Sub-17',site:'Qatar · si clasifica',url:'https://inside.fifa.com/es/organisation/president/news/copa-mundial-sub17-catar-2026-torneo-maravilloso-infantino'}]],['Sub-23',[{dates:'5–27 junio',competition:'Preolímpico',site:'Ecuador',url:afa}]]];
 return '<section class="card pad national-calendar"><div class="section-header"><h2>Calendario de selecciones 2027</h2></div>'+cats.map(([category,events])=>'<div class="national-calendar-row"><b>'+category+'</b><div class="national-events">'+events.map(e=>'<div class="national-event"><b>'+escape(e.dates.replace(' 2027',''))+'</b><strong>'+escape(e.competition)+'</strong><small>'+escape(e.site)+' · '+sourceLink(e.url,'Fuente')+'</small></div>').join('')+'</div></div>').join('')+'<p class="note">Calendario juvenil: AFA/CONMEBOL. Fechas del Mundial Sub-17 pendientes de confirmación.</p></section>';
}

function workspaceHome(){
 const f=upcoming(),rival=f?loc(teams[f.op]?.name||'Rival por definir'):'Rival por definir',n=state.squad.length;
 const cards=[['squad','Convocatoria',n+' / 30 convocados','squad'],['tactics','Plan de partido','Con balón · Sin balón','tactics'],['training','Entrenamiento','Microciclo · Tareas','training']];
 return top('Argentina 2030')+
 '<section class="card home-next"><div><span class="home-kicker">Próximo partido</span><h2>'+ (f?teamSmall(f.op):'')+' '+escape(rival)+'</h2><p class="note">'+escape(f?.range||'Fecha por definir')+' · '+escape(f?.status||'Por confirmar')+'</p></div><div class="row-actions">'+btn('Ver rival','nav:rival','secondary')+btn('Agenda FIFA','nav:competition','secondary')+((state.records.length||state.match)?btn('Reiniciar simulación','restartsimconfirm','secondary'):'')+'</div></section>'+
 '<div class="work-launchers">'+cards.map(([page,label,sub,style])=>'<button class="work-launcher '+style+'" data-action="nav:'+page+'"><div class="mini-board" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div><h2>'+label+'</h2><small>'+sub+'</small></div><span class="launch-arrow">›</span></button>').join('')+'</div>'+
 
 '<div id="club-agenda-home">'+clubAgendaContent()+'</div><section class="card weekly-teaser"><div><h3>Minutos en Selección</h3><small>Post Mundial 2026</small></div>'+btn('Ver planilla','nav:minutes','secondary small')+'</section><section class="card weekly-teaser"><div><h3>Minutos en clubes</h3><small>Argentina · semana a semana</small></div>'+btn('Ver planilla','nav:weekly','secondary small')+'</section><div class="home-links">'+btn('Novedades','nav:news','secondary')+btn('Iglu','nav:iglu','secondary')+'</div>'+
 '<p class="source-note">Guardado en este navegador. No compartas información confidencial en el chat abierto de Iglu.</p>';
}

/* Full application offline mode. Never caches or queues shared API writes. */
let offlinePrompt=null,offlineBusy=false;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();offlinePrompt=e;const b=$('#offline-install');if(b)b.hidden=false});
window.addEventListener('appinstalled',()=>{offlinePrompt=null;const b=$('#offline-install');if(b)b.hidden=true});
function offlineStatus(message){const el=$('#offline-status');if(el)el.textContent=message}
function offlineWorkHTML(){
 const f=planContext(),options=state.fixtures.filter(q=>q.op!=='TBD'&&q.slot),selected=state.trainingView?.active;
 const list=Array.isArray(state.trainings)?state.trainings.filter(d=>d?.id).map(d=>cleanDrill(d)).filter(Boolean):[];
 const planOptions=options.map(q=>'<option value="'+escape(q.slot)+'" '+(q.slot===f.slot?'selected':'')+'>'+escape(loc(teams[q.op]?.name||'Rival')+' · '+nextLabel(q))+'</option>').join('');
 const trainingOptions=list.map(d=>'<option value="'+escape(d.id)+'" '+(d.id===selected?'selected':'')+'>'+escape(d.title+' · '+drillDateText(d))+'</option>').join('');
 return '<details class="offline-work"><summary>Compartir mi trabajo</summary><p id="offline-share-note" class="note">'+offlineShareMessage()+'</p>'+
 '<div class="offline-work-row"><div><b>Convocatoria</b><small>'+state.squad.length+' jugadores</small></div>'+btn('Compartir','image-share:squad','whatsapp small',state.squad.length?'aria-label="Compartir convocatoria guardada"':'disabled aria-label="Compartir convocatoria guardada"')+'</div>'+
 '<div class="offline-work-row"><div><b>Plan de partido</b>'+(options.length?'<select aria-label="Rival del plan guardado" id="offline-plan-choice">'+planOptions+'</select>':'<small>'+escape(loc(teams[f.op]?.name||'Plan general'))+'</small>')+'</div>'+btn('Compartir','offlineplanshare','whatsapp small',state.lineup.some(Boolean)?'aria-label="Compartir plan guardado"':'disabled aria-label="Compartir plan guardado"')+'</div>'+
 '<div class="offline-work-row"><div><b>Entrenamiento</b>'+(list.length?'<select aria-label="Entrenamiento guardado" id="offline-training-choice">'+trainingOptions+'</select>':'<small>Sin ejercicios guardados</small>')+'</div>'+btn('Compartir','offlinetrainshare','whatsapp small',list.length?'aria-label="Compartir entrenamiento guardado"':'disabled aria-label="Compartir entrenamiento guardado"')+'</div></details>';
}
function offlineShareMessage(){
 return navigator.onLine===false?'Sin conexión: guardá la imagen ahora y enviala por WhatsApp al volver a conectarte.':'Elegí el trabajo y compartí la imagen por WhatsApp. Si tu navegador no permite compartir archivos, se descargará el JPG.';
}
function shareOfflinePlan(){
 const slot=$('#offline-plan-choice')?.value;
 // Select a rival for this export without modifying the editing context.
 const previous=planSlot;
 try{if(state.fixtures.some(q=>q.slot===slot&&q.op!=='TBD'))planSlot=slot;exportTacticalImage('plan',true)}
 finally{planSlot=previous}
}
function shareOfflineTraining(){
 const id=$('#offline-training-choice')?.value,d=cleanDrill(state.trainings?.find(q=>q.id===id));
 if(d)drillPNG('share',d);
}
function offlineModal(){
 const file=offlineFile();
 const already=storage(OFFLINE_KEY,null);
 const description=file?'Estás usando el juego completo sin conexión. Creá, modificá y guardá tus convocatorias, planes de partido, entrenamientos y jugadas de balón parado.':'El mismo juego, sin internet. Prepará la copia antes de viajar y trabajá igual que en la web: convocatoria, plan de partido, entrenamiento y balón parado. Todo lo que edites se guarda en este dispositivo.';
 modal('Modo avión','<div class="offline-panel"><p>'+description+'</p>'+
 (!file?'<div id="offline-status" class="offline-status" role="status">'+(already?'Verificando copia descargada…':'Todavía no se preparó la copia en este navegador.')+'</div>'+
 '<button class="btn primary" id="offline-prepare" data-action="offlineprepare">'+(already?'Actualizar copia sin conexión':'Preparar sin conexión')+'</button>'+
 '<button class="btn secondary" id="offline-install" data-action="offlineinstall" '+(offlinePrompt?'':'hidden')+'>Instalar aplicación</button>'+
 '<div class="offline-guide"><b>En iPhone o iPad</b><p>Abrí en Safari, tocá Compartir → Añadir a pantalla de inicio. Abrí el icono y prepará la copia también desde allí.</p><b>En Android o computadora</b><p>Usá Instalar aplicación o el menú del navegador. Antes de viajar, probá abrir el juego en modo avión.</p></div>'+
 '<a class="btn secondary web-download" href="/Argentina-2030.html" download>Descargar archivo HTML</a><p class="note">Alternativa para computadora: abrí el archivo en un navegador. Es una partida independiente de la web.</p>':'')+
 offlineWorkHTML()+'<p class="note">Las novedades y el diálogo compartido de Iglu requieren internet. Continuá en el mismo navegador o icono instalado: el trabajo se guarda en este dispositivo y no se sincroniza entre dispositivos.</p></div>',true);
 if(!file)checkOffline().then(d=>{offlineStatus(d?.ready?'Copia lista para usar sin conexión.':'Prepará la copia mientras tengas conexión.')});
}
function offlineTimeout(p,ms=20000){let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),ms)})]).finally(()=>clearTimeout(timer))}
async function checkOffline(reg){
 if(!navigator.serviceWorker)return null;
 try{
  reg=reg||await navigator.serviceWorker.getRegistration('/');
  if(!reg?.active)return null;
  return await offlineTimeout(new Promise((resolve,reject)=>{const port=new MessageChannel();port.port1.onmessage=e=>{port.port1.close();resolve(e.data)};reg.active.postMessage({type:'ARG_OFFLINE_STATUS'},[port.port2])}),4000);
 }catch{return null}
}
async function prepareOffline(){
 if(offlineBusy)return;
 if(!navigator.onLine){offlineStatus('Conectate a internet para preparar o actualizar la copia.');return}
 if(!navigator.serviceWorker){offlineStatus('Este navegador no permite instalar el juego. Probá Safari, Chrome o el archivo HTML.');return}
 offlineBusy=true;const button=$('#offline-prepare');if(button)button.disabled=true;offlineStatus('Descargando el juego y sus pizarras…');
 try{
  const reg=await navigator.serviceWorker.register('/offline-sw.js',{scope:'/'});
  await offlineTimeout(navigator.serviceWorker.ready,45000);
  // The active worker is only available after every required file is cached.
  const d=await checkOffline(reg);
  if(!d?.ready)throw Error('incomplete');
  if(!put(OFFLINE_KEY,{version:d.version,preparedAt:Date.now()}))throw Error('storage');
  // Ask the browser to retain this locally installed game when space is low.
  // Denial never prevents an otherwise complete offline download.
  navigator.storage?.persist?.().catch(()=>{});
  offlineStatus('✓ Listo para usar sin conexión. Probalo antes de viajar.');
  if(button)button.textContent='Actualizar copia sin conexión';
  notify('Copia sin conexión preparada.');
  // Browser may already have an older complete copy; check for a new release.
  reg.update().catch(()=>{});
 }catch{offlineStatus('No se pudo completar la descarga. Intentá nuevamente con buena conexión.')}
 finally{offlineBusy=false;if(button)button.disabled=false}
}
async function installOffline(){
 if(!offlinePrompt)return;
 const event=offlinePrompt;offlinePrompt=null;
 try{await event.prompt();await event.userChoice}catch{}
 const b=$('#offline-install');if(b)b.hidden=true
}
function offlineConnectionChanged(){
 updateShell();
 const note=$('#offline-share-note');if(note)note.textContent=offlineShareMessage();
 if(activeChatRoom())loadChat();
 if(!navigator.onLine)return
 loadDailyData();loadWeekly();
 if(storage(OFFLINE_KEY,null))navigator.serviceWorker?.getRegistration('/').then(r=>r?.update()).catch(()=>{})
}
window.addEventListener('online',offlineConnectionChanged);
window.addEventListener('offline',offlineConnectionChanged);
if(editorialCache)mergeEditorial(editorialCache);
if(typeof location==='undefined'||!/^#(?:lista|propuesta)=/.test(location.hash))beginRosterSession();
if(state.lineup.length!==11)state.lineup=Array.from({length:11},(_,i)=>state.lineup[i]||null);
if(typeof location!=='undefined'&&location.protocol==='file:')document.documentElement.classList.add('offline-game');
render();
receiveShareLink();
receiveDrillLink();
setTimeout(loadDailyData,300);
setTimeout(loadClubCurrent,450);
setInterval(loadClubCurrent,90*1000);
window.addEventListener('online',loadClubCurrent);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadClubCurrent()});
setTimeout(autoSyncCheck,2200);
setInterval(loadDailyData,10*60*1000);
setInterval(autoSyncCheck,60*1000);
setInterval(refreshClubClock,30*1000);
setTimeout(loadClubLive,800);
setInterval(loadClubLive,60*1000);
setTimeout(loadWeekly,1200);
setInterval(loadWeekly,15*60*1000);
setInterval(()=>{if(page==='weekly'&&!document.hidden)loadClubWeekly()},10*60*1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&page==='weekly')loadClubWeekly()});
window.addEventListener('online',loadClubLive);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)loadClubLive()});
window.addEventListener('online',autoSyncCheck);



/* BEGIN GENERATED GAME WORKFLOW EXTENSION */
// This source is compiled inside the game closure by build.mjs.
const ARG_LATEST_STARTING_XI={
 date:'2026-11-18',opponent:'Costa Rica',score:'7–0',formation:'4-3-3',
 ids:['dibu','vega','medina','licha','giay','alexis','perrone','enzo','prestianni','julian_alvarez','nico_paz']
};
function latestStartingXIPlan(squad,ids,max=30){
 const missing=ids.filter(id=>!squad.includes(id));
 return {missing,excess:Math.max(0,squad.length+missing.length-max),removable:squad.filter(id=>!ids.includes(id))};
}
function applyLatestStartingXI(remove=[]){
 const ref=ARG_LATEST_STARTING_XI,change=latestStartingXIPlan(state.squad,ref.ids,MAX_SQUAD);
 if(state.match)return notify('Cargá el último once antes de iniciar o al terminar la simulación.');
 if(ref.ids.some(id=>!player(id)))return notify('Falta un titular en la base de jugadores. Revisá los jugadores archivados.');
 const excluded=new Set(remove);
 if(excluded.size!==change.excess||[...excluded].some(id=>!change.removable.includes(id)))return false;
 const next=[...state.squad.filter(id=>!excluded.has(id)),...change.missing];
 if(next.length>MAX_SQUAD)return false;
 state.squad=next;state.squadPositions=fillSquadPositions(next,state.squadPositions);
 state.squadLinks=cleanLinks(state.squadLinks,next);
 state.formation=ref.formation;state.lineup=ref.ids.slice();lineupPending='';
 // Reposition only our player layer in this plan. Keep rival, ball, arrows and notes.
 const b=boardsFor();
 for(const phase of phases){
  b[phase]={};
  if(specialPhase(phase))b[phase]=specialBoardPositions(phase,state.lineup,player,b);
  else for(const [i,id] of state.lineup.entries())b[phase][id]=boardPoint(phase,i,id,b,state.formation);
 }
 save();render();
 notify('Último once cargado · Costa Rica · 4-3-3'+(change.missing.length?' · '+change.missing.length+' convocados añadidos':'')+'.');
 return true;
}
function requestLatestStartingXI(){
 const ref=ARG_LATEST_STARTING_XI;
 if(state.match)return notify('Cargá el último once antes de iniciar o al terminar la simulación.');
 if(ref.ids.some(id=>!player(id)))return notify('Falta un titular en tu base. Revisá los jugadores archivados.');
 const change=latestStartingXIPlan(state.squad,ref.ids,MAX_SQUAD);
 if(!change.excess)return applyLatestStartingXI();
 modal('Último once','<p>Argentina '+ref.score+' '+ref.opponent+' · 4-3-3</p><p>Faltan '+change.missing.length+' titulares en tu lista ('+change.missing.map(id=>escape(player(id).name)).join(', ')+'). Elegí '+change.excess+' para dejar lugar sin superar los 30 convocados.</p><div id="latest-xi-replacements" class="choose-list" style="max-height:45vh;overflow:auto">'+change.removable.map(id=>'<label class="choose-row"><input type="checkbox" value="'+escape(id)+'"> <b>'+escape(player(id)?.name||id)+'</b></label>').join('')+'</div><div class="row-actions">'+btn('Cancelar','close','secondary')+'<button type="button" class="btn primary" id="latest-xi-confirm" disabled>Cargar último once</button></div>',true);
 const root=document.getElementById('latest-xi-replacements'),ok=document.getElementById('latest-xi-confirm');
 if(!root||!ok)return;
 root.addEventListener('click',e=>e.stopPropagation());
 const picks=()=>Array.from(root.querySelectorAll('input:checked'),q=>q.value);
 root.addEventListener('change',()=>{ok.disabled=picks().length!==change.excess});
 ok.addEventListener('click',e=>{e.stopPropagation();const chosen=picks();if(chosen.length!==change.excess)return;closeModal();applyLatestStartingXI(chosen);});
}
function mountLatestStartingXI(){
 if(page!=='tactics')return;
 const head=document.querySelector('.lineup-starter-section .lineup-section-head');
 if(!head||head.querySelector('.latest-xi-button'))return;
 const dorsals=head.querySelector('[data-action="numbers"]');
 if(!dorsals)return;
 const actions=document.createElement('div');actions.className='latest-xi-actions';
 const button=document.createElement('button');button.type='button';button.className='btn secondary small latest-xi-button';
 button.textContent='Último once';button.title='Argentina 7–0 Costa Rica · informe 18/11/2026 · 4-3-3. Añade los titulares faltantes sin quitar convocados automáticamente.';
 button.addEventListener('click',e=>{e.stopPropagation();requestLatestStartingXI();});
 dorsals.before(actions);actions.append(button,dorsals);
}
function syncTrainingTokenIdentity(token,p){
 token.kind=p?'player':'vacant';token.player=p?.id||'';token.name=p?mapName(p):'';token.fullName=p?.name||'';
}
function syncTrainingRecordRoster(d,available,roster,added,starters,rosterChanged,lineupChanged,initialSync=false){
 if(!Array.isArray(d.tokens))return false;
 const current=new Map(available.map(p=>[p.id,p]));
 const called=new Set(roster);
 const oldUnavailable=Array.isArray(d.unavailable)?d.unavailable:[];
 const unavailable=new Set(oldUnavailable.filter(id=>called.has(id)));
 if(!initialSync)for(const id of added){const p=current.get(id);if(p&&reportedOut(p))unavailable.add(id);}
 d.unavailable=[...unavailable];
 const eligible=available.filter(p=>!unavailable.has(p.id)),byId=new Map(eligible.map(p=>[p.id,p]));
 const preset=drillPresetTypes.includes(d.type);
 const lost=[];
 for(const t of d.tokens){
  if(t.kind!=='player')continue;
  if(called.has(t.player)&&!unavailable.has(t.player)&&current.has(t.player))continue;
  const former=player(t.player);
  if(!t.slotRole)t.slotRole=former?.roles?.find(r=>drillPresetRoles.includes(r))||'COM';
  syncTrainingTokenIdentity(t,null);lost.push(t);
 }
 if(!rosterChanged&&!lineupChanged&&!lost.length)return false;
 // Keep colors, marks, coordinates and all existing valid players. For 11v0,
 // exchange identities rather than rebuilding the paired positions.
 if(d.type==='doble'&&(rosterChanged||lineupChanged)){
  const desired=starters.filter(id=>byId.has(id)),desiredSet=new Set(desired);
  const first=d.tokens.filter(t=>(t.kind==='player'||t.kind==='vacant')&&t.color==='celeste');
  const claimed=new Set(first.filter(t=>desiredSet.has(t.player)).map(t=>t.player));
  for(const t of first.filter(t=>!desiredSet.has(t.player))){
   const candidate=desired.filter(id=>!claimed.has(id)).map(id=>byId.get(id)).sort((a,b)=>drillFit(b,t.slotRole||'COM')-drillFit(a,t.slotRole||'COM'))[0];
   if(!candidate)continue;
   const other=d.tokens.find(q=>q!==t&&q.kind==='player'&&q.player===candidate.id);
   const prev=byId.get(t.player);
   if(other)syncTrainingTokenIdentity(other,prev);
   syncTrainingTokenIdentity(t,candidate);claimed.add(candidate.id);
  }
 }
 const used=new Set(d.tokens.filter(t=>t.kind==='player').map(t=>t.player));
 // A designed exercise never pulls extra people onto the pitch; incoming
 // players can occupy a vacated place. A preset fills its defined slots.
 const vacancies=d.tokens.filter(t=>t.kind==='vacant');
 const slots=vacancies.map(t=>({role:t.slotRole||'COM',starter:t.color==='celeste'}));
 const pool=eligible.filter(p=>!used.has(p.id)&&((d.type==='doble'||initialSync&&preset||!rosterChanged&&lost.length&&preset)||added.includes(p.id)));
 if(slots.length&&pool.length){
  const picks=drillSlotAssignment(slots,pool,starters,preset?d.type:'presion');
  for(const [i,p] of picks.entries())if(p){syncTrainingTokenIdentity(vacancies[i],p);used.add(p.id);}
 }
 // 11v0 includes every available called player, even when more than 22.
 if(d.type==='doble'&&d.presetKey){
  const anchors=d.tokens.filter(t=>(t.kind==='player'||t.kind==='vacant')&&t.color==='celeste');
  for(const p of eligible.filter(p=>!used.has(p.id))){
   if(d.tokens.length>=85||!anchors.length)break;
   const anchor=anchors.slice().sort((a,b)=>drillFit(p,b.slotRole||'COM')-drillFit(p,a.slotRole||'COM'))[0];
   const pos=drillPairPoint(anchor,d.tokens,true);
   d.tokens.push({id:drillId(),kind:'player',player:p.id,name:mapName(p),fullName:p.name,x:pos.x,y:pos.y,color:'blanco',slotRole:anchor.slotRole||'COM'});
  }
 }
 if(rosterChanged&&preset&&d.presetKey&&d.type!=='doble')d.presetKey=drillPresetRosterKey(eligible,[],[],d.type);
 return true;
}
let trainingSyncBusy=false,trainingSyncState=null;
function synchronizeTrainingRoster(){
 if(trainingSyncBusy||teamCode!=='ARG'||!Array.isArray(state.squad))return false;
 trainingSyncBusy=true;
 try{
  const roster=[...new Set(state.squad)],starters=state.lineup.filter(id=>id&&roster.includes(id));
  const previous=state.trainingRosterSyncV1;
  const changedState=trainingSyncState!==state;trainingSyncState=state;
  const rosterChanged=!previous||JSON.stringify(previous.roster)!==JSON.stringify(roster);
  const lineupChanged=!previous||JSON.stringify(previous.starters)!==JSON.stringify(starters);
  const added=roster.filter(id=>!previous?.roster?.includes(id));
  if(!Array.isArray(state.trainings))return false;
  const available=roster.map(player).filter(Boolean);
  let changed=false;
  for(const d of state.trainings){
   const stale=d.tokens?.some(t=>t.kind==='player'&&!roster.includes(t.player));
   if(rosterChanged||lineupChanged&&d.type==='doble'||changedState&&stale||stale){
    changed=syncTrainingRecordRoster(d,available,roster,added,starters,rosterChanged,lineupChanged,!previous)||changed;
   }
  }
  if(rosterChanged||lineupChanged)state.trainingRosterSyncV1={roster,starters};
  return changed||rosterChanged||lineupChanged;
 }finally{trainingSyncBusy=false;}
}
// Save hooks catch every roster mutation.
// Reconcile stored set-piece sheets even when the user is on another page.
let setPieceRosterSignature='';
function synchronizeSetPieceRoster(){
 if(teamCode!=='ARG'||!Array.isArray(state.squad)||!Array.isArray(state.lineup)||!window.ARG_SETPIECES?.syncStoredPlans)return;
 const roster=state.squad.map(player).filter(Boolean).map(p=>({id:p.id,name:displayShort(p),number:shirtNumber(p.id)??'',keeper:p.group==='GK'})),xi=state.lineup.slice();
 const signature=JSON.stringify([roster,xi]);
 if(signature===setPieceRosterSignature)return;
 setPieceRosterSignature=signature;
 window.ARG_SETPIECES.syncStoredPlans(roster,xi);
}
// The three imported match reports already contain the complete available
// Wyscout graphs and extracted data. Give them a direct entry in Partidos anteriores.
const previousArgentinaOverview=argentinaOverview;
argentinaOverview=function(){
 const content=previousArgentinaOverview.apply(this,arguments);
 if(page!=='history')return content;
 return content.replace('Argentina · análisis post Mundial','Informes post Mundial 2026').replace('Tres informes Wyscout · nueva etapa sin Messi ni Otamendi.','Argentina · Post Mundial 2026 · Informes Wyscout').replaceAll('Ver mapa, pases y datos ↗','Ver informe Wyscout ↗');
};
// Save hooks catch every route that changes the squad, including offline,
// restoring a list, adding a new player and applying the last XI.
const workflowSave=save,workflowRender=render;
save=function(){synchronizeTrainingRoster();synchronizeSetPieceRoster();return workflowSave.apply(this,arguments)};
render=function(){synchronizeTrainingRoster();synchronizeSetPieceRoster();const result=workflowRender.apply(this,arguments);mountLatestStartingXI();return result};
if(typeof document!=='undefined'){
 const style=document.createElement('style');
 style.textContent='.lineup-section-head{flex-wrap:wrap}.latest-xi-actions{display:flex;gap:7px;align-items:center;flex-wrap:wrap}.latest-xi-actions .btn{min-height:40px}@media(max-width:620px){.latest-xi-actions .btn{min-height:44px}}';
 document.head.append(style);
 if(synchronizeTrainingRoster())workflowSave();synchronizeSetPieceRoster();
 mountLatestStartingXI();
}

// BEGIN ARGENTINA REPORT VIEWS AND SOFASCORE SOURCE
// A verified link is not an API feed. Keep provider observations separate
// from the game parameters and existing Wyscout data.
const SOFA_TEAMS={
 ARG:['Argentina','argentina/4819'],KOR:['Corea del Sur','south-korea/4735'],JPN:['Japón','japan/4770'],
 BRA:['Brasil','brazil/4748'],URU:['Uruguay','uruguay/4725'],COL:['Colombia','colombia/4820'],ECU:['Ecuador','ecuador/4757'],
 PAR:['Paraguay','paraguay/4789'],VEN:['Venezuela','venezuela/4722'],CHI:['Chile','chile/4754'],PER:['Perú','peru/4790'],BOL:['Bolivia','bolivia/4746'],
 USA:['Estados Unidos','usa/4724'],MEX:['México','mexico/4781'],CAN:['Canadá','canada/4752'],PAN:['Panamá','panama/5164'],
 CRC:['Costa Rica','costa-rica/4756'],JAM:['Jamaica','jamaica/4769'],HON:['Honduras','honduras/4827'],HAI:['Haití','haiti/7229'],
 CUW:['Curazao','curacao/55827'],GUA:['Guatemala','guatemala/5163'],CUB:['Cuba','cuba/4824'],GUY:['Guyana','guyana/22113'],
 LCA:['Santa Lucía','saint-lucia/21820'],VIN:['San Vicente y las Granadinas','saint-vincent-and-the-grenadines/21821'],
 ARU:['Aruba','aruba/21806'],PUR:['Puerto Rico','puerto-rico/21818'],NCA:['Nicaragua','nicaragua/21817'],
 GUF:['Guayana Francesa','french-guiana/52906'],DOM:['República Dominicana','dominican-republic/21813'],
 SLV:['El Salvador','el-salvador/4825'],SUR:['Surinam','suriname/21822'],TRI:['Trinidad y Tobago','trinidad-and-tobago/5162'],
 SAU:['Arabia Saudita','saudi-arabia/4834'],BFA:['Burkina Faso','burkina-faso/4749']
};
const SOFA_BASE='https://www.sofascore.com/es/football/';
const SOFA_ARG_MATCHES={
 '2026-10-04':'argentina-burkina-faso/ZUbsuWb','2026-11-14':'argentina-uruguay/AUbsuWb','2026-11-18':'argentina-costa-rica/gVbsuWb'
};
const SOFA_RIVAL_MATCHES={
 KOR:{'2026-11-17':'qatar-south-korea/KUbsRVb','2026-11-13':'saudi-arabia-south-korea/KUbsJWb','2026-10-06':'south-korea-uzbekistan/yUbsKUb','2026-10-02':'south-korea-venezuela/xUbsKUb','2026-09-28':'south-korea-uruguay/AUbsKUb','2026-09-24':'ecuador-south-korea/KUbshVb'},
 JPN:{'2026-11-14':'japan-brazil/YUbsvVb','2026-11-17':'paraguay-japan/vVbsOVb','2026-10-05':'new-zealand-japan/vVbsJVb','2026-10-01':'japan-ecuador/hVbsvVb','2026-09-28':'japan-venezuela/xUbsvVb','2026-09-24':'japan-uruguay/AUbsvVb'},
 URU:{'2026-11-14':SOFA_ARG_MATCHES['2026-11-14']},CRC:{'2026-11-18':SOFA_ARG_MATCHES['2026-11-18']}
};
const SOFA_PLAYERS={nico_paz:'nico-paz/1171451',julian_alvarez:'julian-alvarez/944656',mastantuono:'franco-mastantuono/1403559',enzo:'enzo-fernandez/974505',perrone:'maximo-perrone/1086286'};
function sofaTeamUrl(id){return SOFA_TEAMS[id]?SOFA_BASE+'team/'+SOFA_TEAMS[id][1]:''}
function sofaMatchUrl(id,m){
 const exact=SOFA_RIVAL_MATCHES[id]?.[m?.date];if(exact)return SOFA_BASE+'match/'+exact;
 for(const url of [m?.positionUrl,m?.url,m?.lineupSource]){if(typeof url==='string'&&/^https:\/\/(?:www\.)?sofascore\.com\/(?:es(?:-la)?\/)?football\/match\//.test(url))return url}
 return '';
}
function sofaPill(url,label){return url?'<a class="sofa-source-pill" href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+escape(label)+' ↗</a>':''}
function sofaTeamStrip(id){const url=sofaTeamUrl(id);return url?'<div class="sofa-source-strip"><span><b>SofaScore · '+escape(SOFA_TEAMS[id][0])+'</b><small>Partidos, plantel, notas y estadísticas en la fuente.</small></span>'+sofaPill(url,'Abrir seguimiento')+'</div>':''}
const reportWithSofaRival=rivalView;
rivalView=function(){const id=planContext().op;return reportWithSofaRival().replace('<div class="row-actions rival-actions">','<div class="row-actions rival-actions">'+sofaPill(sofaTeamUrl(id),'SofaScore'))};
const reportWithSofaClub=rivalClubPanel;
rivalClubPanel=function(op,report={}){return sofaTeamStrip(op)+reportWithSofaClub(op,report)};
const reportWithSofaCopa=copaDossierView;
copaDossierView=function(s,id){
 return reportWithSofaCopa(s,id).replace('<div class="row-actions">','<div class="row-actions">'+sofaPill(sofaTeamUrl(id),'SofaScore'))
 .replace('Sin planilla inicial registrada.', 'Consultar las alineaciones de los últimos partidos. '+sofaPill(sofaTeamUrl(id),'Partidos en SofaScore'))
 .replace('Sin coordenadas de seguimiento registradas.', 'Consultar la ficha de cada partido: alineaciones, posiciones y rendimiento. '+sofaPill(sofaTeamUrl(id),'SofaScore'));
};
const reportWithSofaRivalMatch=rivalMatchPanel;
rivalMatchPanel=function(r,op,m,fed){
 const url=sofaMatchUrl(op,m),team=sofaTeamUrl(op),link=url||team;
 let html=reportWithSofaRivalMatch(r,op,m,fed);
 if(!link)return html;
 const action=sofaPill(link,url?'Ficha del partido · SofaScore':'Partidos · SofaScore');
 // Never replace missing measured coordinates with nominal formations.
 // Make the provider immediately actionable instead of showing empty warnings.
 const positions='<span>Posiciones, notas y rendimiento: consultar la ficha interactiva en SofaScore.</span>'+action;
 html=html.replace('Sin posiciones promedio comprobadas para este encuentro.',positions)
 .replace('Sin posiciones promedio registradas.',positions)
 .replace('Sin alineación comprobada.','Consultar el once inicial en la ficha del encuentro. '+action)
 .replace('Once documentado · disposición sin confirmar.','Once registrado · consultar disposición en SofaScore. '+action)
 .replace('<div class="rival-match-details">','<div class="rival-match-details"><div class="sofa-match-actions">'+action+'</div>');
 return html;
};
const reportWithSofaPlayer=profileModal;
profileModal=function(id){
 const result=reportWithSofaPlayer(id),path=SOFA_PLAYERS[id];
 if(path&&typeof document!=='undefined')document.querySelector('#modal .modal-box .row-actions')?.insertAdjacentHTML('beforeend',sofaPill(SOFA_BASE+'player/'+path,'SofaScore · rendimiento'));
 return result;
};
// Initial positions are the nominal formation in the Wyscout lineup page.
// The measured/observed map and the pass matrix remain separate.
const ARG_REPORT_FORMATIONS={
 '2026-10-04':{shape:'4-4-2',rows:[[92,[23]],[72,[25,6,13,4]],[47,[16,8,20,18]],[18,[9,22]]]},
 '2026-11-14':{shape:'4-3-3',rows:[[92,[12]],[72,[25,6,2,4]],[56,[14]],[43,[20,8]],[19,[11,9,18]]]},
 '2026-11-18':{shape:'4-3-3',rows:[[92,[23]],[72,[33,25,6,19]],[56,[16]],[43,[20,8]],[19,[17,9,18]]]}
};
function argStartingPoints(m){
 const form=ARG_REPORT_FORMATIONS[m.date],xs={1:[50],2:[33,67],3:[15,50,85],4:[12,37,63,88]};
 if(!form)return [];
 return form.rows.flatMap(([y,nums])=>nums.map((n,i)=>{const p=m.points.find(q=>q.number===n&&q.starter);return p?{...p,x:xs[nums.length][i],y}:null}).filter(Boolean));
}
function argReportShort(name){const aliases={'Lisandro Martínez':'Lisandro','Enzo Fernández':'Enzo','Alexis Mac Allister':'Mac Allister','Lautaro Martínez':'Lautaro','J. Álvarez':'Julián','E. Martínez':'Dibu'};return aliases[name]||name.replace(/^[A-Z]\. /,'')}
function argStartingPitch(m){
 const pts=argStartingPoints(m);
 return '<div class="pitch rival-pitch rival-study-pitch arg-starting-pitch" data-arg-starting="'+m.date+'">'+fieldLines()+pts.map(p=>'<div class="rival-match-token arg-network-node '+(p.keeper?'arg-starting-gk':'')+'" style="left:'+p.x+'%;top:'+p.y+'%" title="'+escape(p.name)+'"><i>'+p.number+'</i><b>'+escape(argReportShort(p.name))+'</b></div>').join('')+'</div><p class="note">'+ARG_REPORT_FORMATIONS[m.date].shape+' · Formación nominal del informe Wyscout, no posiciones medidas.</p><div class="rival-number-legend">'+pts.map(p=>'<span><b>'+p.number+'</b>'+escape(p.name)+'</span>').join('')+'</div>';
}
const SOFA_ARG_COSTA_RICA=[
 ['Nico Paz',9.4,'2 goles · 33/39 pases'],['Franco Mastantuono',9.1,'2 goles · 37/38 pases'],['Julián Álvarez',8.9,'2 goles · 4 pases clave'],['Alexis Mac Allister',8.2,'1 gol · 76/85 pases'],['Máximo Perrone',7.7,'2 asistencias · 101/105 pases']
];
function argSofaMatchPanel(m){
 const path=SOFA_ARG_MATCHES[m.date];if(!path)return '';
 const ratings=m.date==='2026-11-18'?'<div class="sofa-ratings"><h4>Puntuaciones publicadas · SofaScore</h4>'+SOFA_ARG_COSTA_RICA.map(([name,rating,detail])=>'<div><b>'+escape(name)+'</b><span>'+escape(detail)+'</span><strong>'+rating.toFixed(1)+'</strong></div>').join('')+'<p class="note">Selección de jugadores destacada por SofaScore, no lista completa. '+sourceLink('https://www.sofascore.com/news/argentina-7-0-costa-rica-youth-and-control-in-cordoba','Informe original')+'</p></div>':'';
 return '<section class="arg-sofa-match"><div class="sofa-source-strip"><span><b>SofaScore · ficha del encuentro</b><small>Consultar calificaciones, minutos, estadísticas y posiciones en la fuente.</small></span>'+sofaPill(SOFA_BASE+'match/'+path,'Ver partido')+'</div>'+ratings+'</section>';
}
const reportWithSofaHistory=argentinaReportBody;
argentinaReportBody=function(m,selection='all'){
 const old=reportWithSofaHistory(m,selection),start=old.indexOf('<h3>Posiciones y mapa de pases</h3>'),end=old.indexOf('<div class="report-pair-highlight">',start);
 if(!ARG_REPORT_FORMATIONS[m.date]||start<0||end<0)return old;
 const select='<label class="arg-report-switch"><span>Partido</span><select id="arg-report-match-selector" aria-label="Partido de Argentina">'+argentinaReports().slice().sort((a,b)=>b.date.localeCompare(a.date)).map(q=>'<option value="'+q.date+'" '+(q.date===m.date?'selected':'')+'>Argentina '+q.gf+'–'+q.ga+' '+escape(q.op)+'</option>').join('')+'</select></label>';
 const graphics='<h3>Once inicial y posiciones promedio</h3><div class="report-two-col report-pitches arg-match-pitches"><div><h4>Once inicial</h4>'+argStartingPitch(m)+'</div><div class="arg-average-pitch"><h4>Posiciones promedio</h4>'+argentinaReportPositionMap(m)+'</div></div><section class="arg-pass-section"><h3>Mapa de pases</h3><p class="note">Red de pases de Wyscout · seleccioná un futbolista para ver sus conexiones.</p><select id="arg-pass-selector" data-date="'+m.date+'" aria-label="Relaciones de pase"><option value="all">Titulares · principales conexiones</option>'+m.columns.map(p=>'<option value="'+p.number+'" '+(String(p.number)===String(selection)?'selected':'')+'>'+escape(p.name)+'</option>').join('')+'</select>'+argentinaNetwork(m,String(selection))+'</section>'+argSofaMatchPanel(m);
 return old.slice(0,start).replace('<div class="arg-report-modal">','<div class="arg-report-modal">'+select+'<p class="note arg-wyscout-label">Estadísticas del informe Wyscout</p>')+graphics+old.slice(end);
};
if(typeof document!=='undefined'){
 document.addEventListener('change',e=>{
  if(e.target.id==='arg-report-match-selector'){openArgentinaReport(e.target.value);return}
 });
 const style=document.createElement('style');
 style.textContent=`
.sofa-source-strip{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 14px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:#f4f8fb;margin:10px 0 14px;color:#17394f}.sofa-source-strip small{display:block;font-size:12px;color:#527181;margin-top:3px}.sofa-source-strip>span,.sofa-source-strip>div{flex:1;min-width:145px}.sofa-source-pill{display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:8px 12px;border:1px solid #bed7e8;border-radius:8px;color:#174e73;background:#e9f4fc;text-decoration:none;font-size:13px;font-weight:750;line-height:1.25;white-space:normal}.sofa-source-pill:hover,.sofa-source-pill:focus-visible{background:#cce7f8}.sofa-select-label{flex:0 1 240px;min-width:130px}.sofa-select-label select{width:100%;min-height:42px}.sofa-match-actions{margin:0 0 8px}.rival-map-empty .sofa-source-pill{margin-top:8px}.arg-report-switch{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 12px}.arg-report-switch span{font-weight:700}.arg-report-switch select{min-width:0;flex:1;min-height:42px}.arg-wyscout-label{margin:4px 0 7px}.arg-match-pitches{align-items:start}.arg-match-pitches h4{margin:0 0 9px}.arg-starting-pitch .arg-network-node b{max-width:90px;font-size:clamp(10px,1.2vw,13px)}.arg-starting-pitch .arg-starting-gk i{background:#f6ce62!important}.arg-pass-section{max-width:560px;margin:20px auto}.arg-pass-section select{width:100%;min-height:42px;margin-bottom:9px}.arg-pass-section .arg-network{max-width:440px;margin:0 auto}.arg-network button.arg-network-node{pointer-events:auto;cursor:pointer;z-index:4}.arg-network button.arg-network-node:focus-visible{outline:2px solid #fff;outline-offset:4px}.sofa-ratings{border:1px solid var(--line);border-radius:10px;padding:12px 14px}.sofa-ratings h4{margin:0 0 10px}.sofa-ratings>div{display:grid;grid-template-columns:minmax(100px,1.1fr) minmax(90px,1fr) 44px;align-items:center;gap:9px;padding:7px 0;border-bottom:1px solid var(--line);font-size:13px}.sofa-ratings strong{background:#d7ebf7;color:#163f57;border-radius:6px;text-align:center;padding:5px}.sofa-ratings>div span{font-size:12px;color:#536b78}.arg-sofa-match{margin:16px 0}.sofa-ratings .note{margin:10px 0 0}@media(max-width:680px){.sofa-source-strip{padding:10px}.sofa-source-pill{min-height:44px}.sofa-select-label{flex:1 1 130px}.arg-report-switch select{flex:1 1 180px}.arg-starting-pitch .arg-network-node b{font-size:10px}.sofa-ratings>div{grid-template-columns:minmax(95px,1fr) minmax(80px,1fr) 36px}.arg-pass-section .arg-network{max-width:340px}.sofa-follow-strip>div{flex-basis:100%}}
 `;
 document.head.append(style);
}
// END ARGENTINA REPORT VIEWS AND SOFASCORE SOURCE

/* END GENERATED GAME WORKFLOW EXTENSION */
})();

if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.hidden&&simTimer!==null)pauseSimulation(true)});

if(typeof document!=='undefined')document.addEventListener('change',e=>{if(e.target.id==='sim-speed'){const n=Number(e.target.value);if([850,400,180].includes(n))simDelay=n}});
