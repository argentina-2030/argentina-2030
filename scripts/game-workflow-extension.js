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
