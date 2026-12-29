/* Standalone public-source role board. Does not read or transform any report data. */
(function(root){
'use strict';
const escape=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const sourceLink=(url,label)=>typeof url==='string'&&url.startsWith('https://')?'<a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+escape(label)+'</a>':'';
function rivalAbpMapView(op){
 const model=root.ARG_RIVAL_ABP?.get(op);if(!model)return '';
 const {corner,free,penalty,against}=model.tabs;
 const combine=rows=>{const m=new Map();for(const r of rows){const key=r.name+'|'+r.kind,prev=m.get(key);if(prev){prev.n+=r.n;prev.details=[...new Set([...prev.details,...r.details])]}else m.set(key,{...r,details:[...r.details]})}return [...m.values()].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name))};
 const head=combine([...corner.targets,...free.targets].filter(r=>r.kind==='head'));
 const rest=combine([...corner.targets,...free.targets].filter(r=>r.kind!=='head'));
 const kick=combine([...free.left,...free.right,...free.unknown]);
 const marker=(r)=>'<div class="abp-static-marker '+escape(r.kind)+'"><span class="abp-static-icon" aria-hidden="true">'+(r.kind==='kick'?'⚽':r.kind==='head'?'↑':'•')+'</span><b>'+escape(r.name)+'</b><small>'+escape(r.kind==='head'?(r.n===1?'1 cabezazo registrado':r.n+' cabezazos registrados'):r.kind==='kick'?(r.n===1?'1 ejecución registrada':r.n+' ejecuciones registradas'):r.details.join(' / '))+'</small></div>';
 const zone=(title,rows,cls,missing='Sin dato por lado')=>'<div class="abp-static-zone '+cls+'"><h4>'+escape(title)+'</h4><div class="abp-static-markers">'+(rows.length?rows.map(marker).join(''):'<span class="abp-static-empty">'+escape(missing)+'</span>')+'</div></div>';
 const all=[...corner.cases,...free.cases,...penalty.cases,...against.cases];
 const cases=all.map(e=>'<li><b>'+escape(e.date+' · '+e.opponent)+'</b> · '+escape([e.type==='against'?'En contra':({corner:'Córner',free:'Tiro libre',penalty:'Penal'}[e.type]),e.side==='left'?'Izquierda':e.side==='right'?'Derecha':'',e.kicker,e.target,e.outcome,e.note].filter(Boolean).join(' · '))+' '+sourceLink(e.url,'Fuente')+'</li>').join('');
 const extras=(title,rows,cls='')=>rows.length?'<div class="abp-static-extra '+cls+'">'+zone(title,rows,'')+'</div>':'';
 return '<section class="abp-atlas abp-static" id="rival-abp-visual" data-static-abp="true"><h3>Balón parado a favor</h3>'+
 '<div class="abp-static-field" role="group" aria-label="Cancha: córner izquierdo, córner derecho, cabeceadores y tiros libres"><div class="abp-static-lines" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="abp-static-goal">ARCO RIVAL</span>'+
 zone('Córner izquierdo',corner.left,'abp-static-left')+zone('Córner derecho',corner.right,'abp-static-right')+
 zone('Cabeceadores identificados',head,'abp-static-head','Sin cabezazos documentados')+
 zone('Tiros libres',kick,'abp-static-free','Sin ejecutante documentado')+
 '</div><div class="abp-atlas-legend"><span><i class="kick">⚽</i> Pateador</span><span><i class="head">↑</i> Cabezazo confirmado</span></div>'+
 extras('Córners · lado no identificado',corner.unknown)+extras('Otros rematadores e intervenciones',rest)+extras('Penales',combine([...penalty.left,...penalty.right,...penalty.unknown]))+
 '<p class="note">Mapa de roles, no de posiciones reales. Los recuentos corresponden únicamente a acciones públicas identificadas; no representan todas las jugadas ni una clasificación completa de peligrosidad.</p>'+
 (!model.hasEvidence?'<p class="note">Todavía no hay acciones documentadas para este rival.</p>':'')+
 (against.cases.length?'<details class="abp-atlas-evidence"><summary>Balón parado en contra</summary>'+extras('Rematadores del adversario',against.targets)+extras('Lanzadores del adversario',combine([...against.left,...against.right,...against.unknown]))+'</details>':'')+
 (cases?'<details class="abp-atlas-evidence"><summary>Acciones y fuentes · '+all.length+'</summary><ul>'+cases+'</ul></details>':'')+'</section>';
}

root.ARG_ABP_STATIC={render:rivalAbpMapView};
if(typeof document==='undefined')return;
const style=document.createElement('style');
style.textContent="/* Static role board: all roles at once, responsive, no playback. */\n.abp-static-field{position:relative;isolation:isolate;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:\"goal goal\" \"left right\" \"heads heads\" \"free free\";align-items:start;gap:12px;padding:12px 14px 18px;border:2px solid #a4c9aa;border-radius:12px;color:#fff;background:repeating-linear-gradient(0deg,#286645 0,#286645 14%,#2e7049 14%,#2e7049 28%);overflow:hidden}\n.abp-static-lines{position:absolute;inset:18px 9px 9px;border:1.5px solid #d6ead68c;z-index:-1;pointer-events:none}\n.abp-static-lines i{position:absolute;left:50%;transform:translateX(-50%);border:1.5px solid #d6ead68c;border-top:0}\n.abp-static-lines i:nth-child(1){width:72%;height:57%;top:0}.abp-static-lines i:nth-child(2){width:32%;height:18%;top:0}.abp-static-lines i:nth-child(3){width:15%;height:8px;top:-9px;border-top:1.5px solid #d6ead68c}.abp-static-lines i:nth-child(4){top:57%;border-radius:0 0 50% 50%;width:27%;height:16%;border-top:0}\n.abp-static-goal{grid-area:goal;text-align:center;color:#e9f4e9;font-size:10px;font-weight:800;letter-spacing:1px;margin-bottom:4px}\n.abp-static-zone{min-width:0;text-align:center}.abp-static-zone h4{font-size:14px;line-height:1.2;margin:0 0 9px;color:inherit;font-weight:800;text-shadow:0 1px 3px #143822}\n.abp-static-left{grid-area:left;justify-self:start}.abp-static-right{grid-area:right;justify-self:end}.abp-static-head{grid-area:heads;width:min(100%,600px);justify-self:center;padding:10px 0}.abp-static-free{grid-area:free;width:min(100%,560px);justify-self:center;padding-top:8px}\n.abp-static-head h4{color:#fff0c6}.abp-static-markers{display:flex;justify-content:center;align-items:flex-start;flex-wrap:wrap;gap:8px}.abp-static-marker{display:grid;justify-items:center;gap:3px;min-width:0;max-width:200px;padding:6px 8px;border-radius:8px;background:#153a2dea;border:1px solid #f6fff55c;color:white;text-align:center;line-height:1.2}\n.abp-static-left,.abp-static-right{max-width:100%}.abp-static-marker b{font-size:14px;overflow-wrap:anywhere}.abp-static-marker small{font-size:11px;color:#e4f0e9;overflow-wrap:anywhere}.abp-static-icon{width:31px;height:31px;display:grid;place-items:center;border-radius:50%;font-weight:900;font-size:18px;background:#edf2ef;color:#24483a;border:2px solid #ffffff}\n.abp-static-marker.kick .abp-static-icon{background:#ffe188;color:#513b16}.abp-static-marker.head .abp-static-icon{background:#f99978;color:#472113}.abp-static-empty{font-size:12px;font-weight:600;color:#e6f2e9;background:#163a2cc7;border-radius:6px;padding:7px 9px;max-width:100%}\n.abp-static-extra{margin:9px 0;padding:9px 10px;border:1px solid #dfe8e9;border-radius:8px;background:#f7faf9}.abp-static-extra .abp-static-zone h4{text-shadow:none;color:#234458;text-align:left;font-size:13px}.abp-static-extra .abp-static-markers{justify-content:flex-start}.abp-static-extra .abp-static-marker{display:grid;grid-template-columns:30px minmax(0,1fr);justify-items:start;text-align:left;background:white;color:#16364a;border-color:#dce6e9;max-width:none}.abp-static-extra .abp-static-icon{grid-row:1/3;align-self:center;width:26px;height:26px}.abp-static-extra .abp-static-marker small{color:#526c79;grid-column:2}\n@media(max-width:580px){.abp-static-field{padding:10px 7px 14px;gap:10px}.abp-static-zone h4{font-size:13px;line-height:1.15}.abp-static-marker{padding:6px 5px;max-width:140px}.abp-static-marker b{font-size:13px}.abp-static-icon{width:27px;height:27px}.abp-static-empty{font-size:11px;padding:6px}.abp-static-head{padding:9px 0}.abp-static-extra .abp-static-marker{max-width:100%}}\n\n.rival-setpieces .abp-play-grid,.rival-setpieces .sp-clip{display:none!important}\n";
document.head.append(style);
function mount(){
 for(const section of document.querySelectorAll('.rival-analysis[data-op]')){
  const box=section.querySelector('.rival-setpieces');if(!box)continue;
  const old=box.querySelector('#rival-abp-visual');
  if(!old||old.dataset.staticAbp==='true')continue;
  const html=rivalAbpMapView(section.dataset.op);if(!html)continue;
  old.outerHTML=html;
  // Retain the already existing static reports and remove replay UI only.
  for(const el of box.querySelectorAll('.abp-play-grid,.sp-clip'))el.remove();
  for(const el of box.children){
   if(el.tagName==='H3'&&el.textContent.trim()==='Jugadas documentadas'){el.hidden=true}
   if(el.tagName==='P'&&/secuencias animadas|secuencias de jugadas documentadas/i.test(el.textContent)){el.hidden=true}
  }
 }
}
let queued=false;
const observer=new MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;mount()})});
observer.observe(document.getElementById('view')||document.body,{childList:true,subtree:true});
mount();
})(typeof window!=='undefined'?window:globalThis);
