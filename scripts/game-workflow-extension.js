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
// Wyscout graphs and extracted data. Give them a direct entry in Trayectoria.
const previousArgentinaOverview=argentinaOverview;
argentinaOverview=function(){
 const content=previousArgentinaOverview.apply(this,arguments);
 if(page!=='history')return content;
 return content.replace('Argentina · análisis post Mundial','Partidos anteriores').replace('Tres informes Wyscout · nueva etapa sin Messi ni Otamendi.','Argentina · Post Mundial 2026 · Informes Wyscout').replaceAll('Ver mapa, pases y datos ↗','Ver informe Wyscout ↗');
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
let sofaFollowTeam='';
function sofaFollowSelector(active){
 const selected=sofaFollowTeam||((active==='weekly'&&SOFA_TEAMS[weeklyTeam])?weeklyTeam:'ARG');
 return '<div class="sofa-source-strip sofa-follow-strip"><div><strong>SofaScore</strong><small>Actualidad y rendimiento · consulta en línea</small></div><label class="sofa-select-label"><select id="sofa-follow-team" aria-label="Selección en SofaScore">'+Object.entries(SOFA_TEAMS).sort((a,b)=>a[0]==='ARG'?-1:b[0]==='ARG'?1:a[1][0].localeCompare(b[1][0],'es')).map(([id,p])=>'<option value="'+id+'" '+(id===selected?'selected':'')+'>'+escape(p[0])+'</option>').join('')+'</select></label><a id="sofa-follow-open" class="sofa-source-pill" href="'+escape(sofaTeamUrl(selected))+'" target="_blank" rel="noopener noreferrer">Abrir seguimiento ↗</a></div>';
}
const reportWithSofaFollow=followTabs;
followTabs=function(active){return reportWithSofaFollow(active)+sofaFollowSelector(active)};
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
  if(e.target.id==='sofa-follow-team'&&SOFA_TEAMS[e.target.value]){sofaFollowTeam=e.target.value;const link=document.getElementById('sofa-follow-open');if(link)link.href=sofaTeamUrl(sofaFollowTeam)}
 });
 const style=document.createElement('style');
 style.textContent=`
.sofa-source-strip{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 14px;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:#f4f8fb;margin:10px 0 14px;color:#17394f}.sofa-source-strip small{display:block;font-size:12px;color:#527181;margin-top:3px}.sofa-source-strip>span,.sofa-source-strip>div{flex:1;min-width:145px}.sofa-source-pill{display:inline-flex;align-items:center;justify-content:center;min-height:38px;padding:8px 12px;border:1px solid #bed7e8;border-radius:8px;color:#174e73;background:#e9f4fc;text-decoration:none;font-size:13px;font-weight:750;line-height:1.25;white-space:normal}.sofa-source-pill:hover,.sofa-source-pill:focus-visible{background:#cce7f8}.sofa-select-label{flex:0 1 240px;min-width:130px}.sofa-select-label select{width:100%;min-height:42px}.sofa-match-actions{margin:0 0 8px}.rival-map-empty .sofa-source-pill{margin-top:8px}.arg-report-switch{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 12px}.arg-report-switch span{font-weight:700}.arg-report-switch select{min-width:0;flex:1;min-height:42px}.arg-wyscout-label{margin:4px 0 7px}.arg-match-pitches{align-items:start}.arg-match-pitches h4{margin:0 0 9px}.arg-starting-pitch .arg-network-node b{max-width:90px;font-size:clamp(10px,1.2vw,13px)}.arg-starting-pitch .arg-starting-gk i{background:#f6ce62!important}.arg-pass-section{max-width:560px;margin:20px auto}.arg-pass-section select{width:100%;min-height:42px;margin-bottom:9px}.arg-pass-section .arg-network{max-width:440px;margin:0 auto}.arg-network button.arg-network-node{pointer-events:auto;cursor:pointer;z-index:4}.arg-network button.arg-network-node:focus-visible{outline:2px solid #fff;outline-offset:4px}.sofa-ratings{border:1px solid var(--line);border-radius:10px;padding:12px 14px}.sofa-ratings h4{margin:0 0 10px}.sofa-ratings>div{display:grid;grid-template-columns:minmax(100px,1.1fr) minmax(90px,1fr) 44px;align-items:center;gap:9px;padding:7px 0;border-bottom:1px solid var(--line);font-size:13px}.sofa-ratings strong{background:#d7ebf7;color:#163f57;border-radius:6px;text-align:center;padding:5px}.sofa-ratings>div span{font-size:12px;color:#536b78}.arg-sofa-match{margin:16px 0}.sofa-ratings .note{margin:10px 0 0}@media(max-width:680px){.sofa-source-strip{padding:10px}.sofa-source-pill{min-height:44px}.sofa-select-label{flex:1 1 130px}.arg-report-switch select{flex:1 1 180px}.arg-starting-pitch .arg-network-node b{font-size:10px}.sofa-ratings>div{grid-template-columns:minmax(95px,1fr) minmax(80px,1fr) 36px}.arg-pass-section .arg-network{max-width:340px}.sofa-follow-strip>div{flex-basis:100%}}
 `;
 document.head.append(style);
}
// END ARGENTINA REPORT VIEWS AND SOFASCORE SOURCE
