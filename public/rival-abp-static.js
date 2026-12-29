/* Static role board with public match facts and original observations of televised match action. */
(function(root){
'use strict';
const escape=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const sourceLink=(url,label)=>typeof url==='string'&&url.startsWith('https://')?'<a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+escape(label)+'</a>':'';

// Original visual observations from the user-supplied Wyscout compilation of public international match broadcasts.
// No video, frames, account URLs, reports, or internal Argentina tactical instructions are included.
const koreaKickers={
 left:[{name:'Son Heung-min · 7',kind:'kick',video:true,details:['Qatar 27′ · Uzbekistán']}],
 right:[{name:'Lee Kang-in · 19',kind:'kick',video:true,details:['Qatar 15′ y 64′ · Uruguay 12′']},{name:'Lee Dong-gyeong · 14',kind:'kick',video:true,details:['Qatar 70′']}]
};
function koreaPattern(defending){
 const dot=(x,y,label,kind='kor')=>'<span class="kor-dot '+kind+'" style="left:'+x+'%;top:'+y+'%">'+escape(label)+'</span>';
 const field='<div class="kor-pitch" role="img" aria-label="'+(defending?'Esquema de defensa mixta: línea zonal en área chica y marcas próximas a los rivales':'Esquema de ataque: dos jugadores cerca del arco, tres objetivos centrales y Son en la frontal')+'"><div class="kor-pitch-goal"></div><div class="kor-pitch-box"></div><div class="kor-pitch-six"></div><div class="kor-pitch-spot"></div>'+
 (defending?[
   dot(50,10,'ARQ','gk'),dot(28,26,'Z'),dot(42,26,'Z'),dot(56,26,'Z'),dot(70,26,'Z'),dot(76,36,'Z'),
   dot(37,45,'M'),dot(51,49,'M'),dot(65,46,'M'),dot(33,53,'','opp'),dot(47,57,'','opp'),dot(61,54,'','opp'),
   dot(22,69,'S'),dot(81,66,'S'),dot(6,9,'⚽','ball')
 ].join(''):[
   dot(50,10,'ARQ','gk'),dot(38,19,'','opp'),dot(62,19,'','opp'),
   dot(33,28,'A'),dot(63,29,'A'),dot(39,53,'5'),dot(52,54,'9'),dot(64,51,'A'),
   dot(53,79,'7','rebound'),dot(94,9,'⚽','ball'),dot(84,31,'C','rebound')
 ].join(''))+'</div>';
 return '<article class="kor-pattern"><h4>'+(defending?'En contra · defensa mixta':'A favor · ocupación del área')+'</h4>'+field+
 '<div class="kor-pattern-caption">'+(defending?'Z: zona · M: marca individual · S: salida al corto / frontal. Azul: rival.':'A: atacante · 5: Kim Ji-soo · 9: Oh Se-hun (Qatar) · 7: Son (frontal) · C: opción de córner corto.')+'</div></article>';
}
function koreaObservations(){
 return '<div class="kor-video-report"><h3>Patrones de córner · Corea del Sur</h3><p class="note">Muestra de video (Wyscout) · Qatar, Arabia Saudita, Uzbekistán, Uruguay y Ecuador · ciclo 2026. Esquemas orientativos, no coordenadas de seguimiento.</p>'+
 '<div class="kor-patterns">'+koreaPattern(false)+koreaPattern(true)+'</div>'+
 '<ul class="kor-synthesis"><li><b>Directo:</b> concentra 4–6 atacantes en el área; dos cerca del arquero y un grupo que parte desde la zona del penal. Se observa frente a Qatar, Uruguay y Ecuador.</li>'+
 '<li><b>Corto:</b> apoyo próximo y devolución a un tercer jugador para cambiar el ángulo del centro (Qatar 25′ y 64′; Ecuador 46′). Son suele ocupar la frontal si no ejecuta.</li>'+
 '<li><b>Juego aéreo:</b> Kim Min-jae es el cabeceador documentado en las fuentes públicas; Kim Ji-soo (5) y Oh Se-hun (9) aparecen en la zona de remate frente a Qatar. Presencia en el área no equivale a cabezazo. No hay base suficiente para ordenar a los demás por frecuencia o peligrosidad.</li>'+
 '<li><b>Defensa:</b> bloque mixto. Cuatro/cinco jugadores zonales en el área chica y marcas cercanas a rivales por delante; uno o dos salen al corto. Arabia Saudita: gol de Al Amri al 59′ tras córner. Uzbekistán: repite corto y segundo centro; Uruguay 66′: acumulación en área chica.</li></ul>'+
 '<details class="abp-atlas-evidence"><summary>Referencias para contrastar</summary><ul><li>Qatar · 15′, 25′, 27′, 64′, 70′. '+sourceLink('https://www.skysports.com/football/qatar-vs-korea-republic/teams/578955','Alineaciones y dorsales')+'</li><li>Uruguay · 12′, 17′, 48′, 66′, 72′; Ecuador · 46′; Uzbekistán · 57′ y 67′ (córners cortos en contra).</li><li>Arabia Saudita · 59′: '+sourceLink('https://www.skysports.com/football/saudi-arabia-vs-korea-republic/stats/9087366235685623232','Ficha del partido')+'</li></ul></details></div>';
}

function rivalAbpMapView(op){
 const model=root.ARG_RIVAL_ABP?.get(op);if(!model)return '';
 const {corner,free,penalty,against}=model.tabs;
 const combine=rows=>{const m=new Map();for(const r of rows){const key=r.name+'|'+r.kind,prev=m.get(key);if(prev){prev.n+=r.n;prev.details=[...new Set([...prev.details,...r.details])]}else m.set(key,{...r,details:[...r.details]})}return [...m.values()].sort((a,b)=>b.n-a.n||a.name.localeCompare(b.name))};
 const head=combine([...corner.targets,...free.targets].filter(r=>r.kind==='head'));
 const rest=combine([...corner.targets,...free.targets].filter(r=>r.kind!=='head'));
 const kick=combine([...free.left,...free.right,...free.unknown]);
 const marker=(r)=>'<div class="abp-static-marker '+escape(r.kind)+'"><span class="abp-static-icon" aria-hidden="true">'+(r.kind==='kick'?'⚽':r.kind==='head'?'↑':'•')+'</span><b>'+escape(r.name)+'</b><small>'+escape(r.kind==='head'?(r.n===1?'1 cabezazo registrado':r.n+' cabezazos registrados'):r.kind==='kick'?(r.video?r.details.join(' / '):(r.n===1?'1 ejecución registrada':r.n+' ejecuciones registradas')):r.details.join(' / '))+'</small></div>';
 const zone=(title,rows,cls,missing='Sin dato por lado')=>'<div class="abp-static-zone '+cls+'"><h4>'+escape(title)+'</h4><div class="abp-static-markers">'+(rows.length?rows.map(marker).join(''):'<span class="abp-static-empty">'+escape(missing)+'</span>')+'</div></div>';
 const all=[...corner.cases,...free.cases,...penalty.cases,...against.cases];
 const cases=all.map(e=>'<li><b>'+escape(e.date+' · '+e.opponent)+'</b> · '+escape([e.type==='against'?'En contra':({corner:'Córner',free:'Tiro libre',penalty:'Penal'}[e.type]),e.side==='left'?'Izquierda':e.side==='right'?'Derecha':'',e.kicker,e.target,e.outcome,e.note].filter(Boolean).join(' · '))+' '+sourceLink(e.url,'Fuente')+'</li>').join('');
 const extras=(title,rows,cls='')=>rows.length?'<div class="abp-static-extra '+cls+'">'+zone(title,rows,'')+'</div>':'';
 return '<section class="abp-atlas abp-static" id="rival-abp-visual" data-static-abp="true"><h3>Balón parado a favor</h3>'+
 '<div class="abp-static-field" role="group" aria-label="Cancha: córner izquierdo, córner derecho, cabeceadores y tiros libres"><div class="abp-static-lines" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="abp-static-goal">ARCO RIVAL</span>'+
 zone('Córner izquierdo',op==='KOR'?[...koreaKickers.left,...corner.left]:corner.left,'abp-static-left')+zone('Córner derecho',op==='KOR'?[...koreaKickers.right,...corner.right]:corner.right,'abp-static-right')+
 zone('Cabeceadores identificados',head,'abp-static-head','Sin cabezazos documentados')+
 zone('Tiros libres',kick,'abp-static-free','Sin ejecutante documentado')+
 '</div><div class="abp-atlas-legend"><span><i class="kick">⚽</i> Pateador</span><span><i class="head">↑</i> Cabezazo confirmado</span></div>'+
 extras('Córners · lado no identificado',corner.unknown)+extras('Otros rematadores e intervenciones',rest)+extras('Penales',combine([...penalty.left,...penalty.right,...penalty.unknown]))+
 '<p class="note">Mapa de roles, no de posiciones reales. Los recuentos corresponden únicamente a acciones públicas identificadas; no representan todas las jugadas ni una clasificación completa de peligrosidad.</p>'+(op==='KOR'?koreaObservations():'')+
 (!model.hasEvidence?'<p class="note">Todavía no hay acciones documentadas para este rival.</p>':'')+
 (against.cases.length?'<details class="abp-atlas-evidence"><summary>Balón parado en contra</summary>'+extras('Rematadores del adversario',against.targets)+extras('Lanzadores del adversario',combine([...against.left,...against.right,...against.unknown]))+'</details>':'')+
 (cases?'<details class="abp-atlas-evidence"><summary>Acciones y fuentes · '+all.length+'</summary><ul>'+cases+'</ul></details>':'')+'</section>';
}

root.ARG_ABP_STATIC={render:rivalAbpMapView};
if(typeof document==='undefined')return;
const style=document.createElement('style');
style.textContent="/* Static role board: all roles at once, responsive, no playback. */\n.abp-static-field{position:relative;isolation:isolate;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-areas:\"goal goal\" \"left right\" \"heads heads\" \"free free\";align-items:start;gap:12px;padding:12px 14px 18px;border:2px solid #a4c9aa;border-radius:12px;color:#fff;background:repeating-linear-gradient(0deg,#286645 0,#286645 14%,#2e7049 14%,#2e7049 28%);overflow:hidden}\n.abp-static-lines{position:absolute;inset:18px 9px 9px;border:1.5px solid #d6ead68c;z-index:-1;pointer-events:none}\n.abp-static-lines i{position:absolute;left:50%;transform:translateX(-50%);border:1.5px solid #d6ead68c;border-top:0}\n.abp-static-lines i:nth-child(1){width:72%;height:57%;top:0}.abp-static-lines i:nth-child(2){width:32%;height:18%;top:0}.abp-static-lines i:nth-child(3){width:15%;height:8px;top:-9px;border-top:1.5px solid #d6ead68c}.abp-static-lines i:nth-child(4){top:57%;border-radius:0 0 50% 50%;width:27%;height:16%;border-top:0}\n.abp-static-goal{grid-area:goal;text-align:center;color:#e9f4e9;font-size:10px;font-weight:800;letter-spacing:1px;margin-bottom:4px}\n.abp-static-zone{min-width:0;text-align:center}.abp-static-zone h4{font-size:14px;line-height:1.2;margin:0 0 9px;color:inherit;font-weight:800;text-shadow:0 1px 3px #143822}\n.abp-static-left{grid-area:left;justify-self:start}.abp-static-right{grid-area:right;justify-self:end}.abp-static-head{grid-area:heads;width:min(100%,600px);justify-self:center;padding:10px 0}.abp-static-free{grid-area:free;width:min(100%,560px);justify-self:center;padding-top:8px}\n.abp-static-head h4{color:#fff0c6}.abp-static-markers{display:flex;justify-content:center;align-items:flex-start;flex-wrap:wrap;gap:8px}.abp-static-marker{display:grid;justify-items:center;gap:3px;min-width:0;max-width:200px;padding:6px 8px;border-radius:8px;background:#153a2dea;border:1px solid #f6fff55c;color:white;text-align:center;line-height:1.2}\n.abp-static-left,.abp-static-right{max-width:100%}.abp-static-marker b{font-size:14px;overflow-wrap:anywhere}.abp-static-marker small{font-size:11px;color:#e4f0e9;overflow-wrap:anywhere}.abp-static-icon{width:31px;height:31px;display:grid;place-items:center;border-radius:50%;font-weight:900;font-size:18px;background:#edf2ef;color:#24483a;border:2px solid #ffffff}\n.abp-static-marker.kick .abp-static-icon{background:#ffe188;color:#513b16}.abp-static-marker.head .abp-static-icon{background:#f99978;color:#472113}.abp-static-empty{font-size:12px;font-weight:600;color:#e6f2e9;background:#163a2cc7;border-radius:6px;padding:7px 9px;max-width:100%}\n.abp-static-extra{margin:9px 0;padding:9px 10px;border:1px solid #dfe8e9;border-radius:8px;background:#f7faf9}.abp-static-extra .abp-static-zone h4{text-shadow:none;color:#234458;text-align:left;font-size:13px}.abp-static-extra .abp-static-markers{justify-content:flex-start}.abp-static-extra .abp-static-marker{display:grid;grid-template-columns:30px minmax(0,1fr);justify-items:start;text-align:left;background:white;color:#16364a;border-color:#dce6e9;max-width:none}.abp-static-extra .abp-static-icon{grid-row:1/3;align-self:center;width:26px;height:26px}.abp-static-extra .abp-static-marker small{color:#526c79;grid-column:2}\n@media(max-width:580px){.abp-static-field{padding:10px 7px 14px;gap:10px}.abp-static-zone h4{font-size:13px;line-height:1.15}.abp-static-marker{padding:6px 5px;max-width:140px}.abp-static-marker b{font-size:13px}.abp-static-icon{width:27px;height:27px}.abp-static-empty{font-size:11px;padding:6px}.abp-static-head{padding:9px 0}.abp-static-extra .abp-static-marker{max-width:100%}}\n\n.rival-setpieces .abp-play-grid,.rival-setpieces .sp-clip{display:none!important}\n";
style.textContent += ".kor-video-report{margin:16px 0}.kor-video-report h3{margin:0 0 8px}.kor-patterns{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.kor-pattern{border:1px solid #c8d8db;padding:10px;border-radius:10px;min-width:0;background:#fff}.kor-pattern h4{margin:0 0 9px;color:#153d50;font-size:15px}.kor-pitch{position:relative;aspect-ratio:1.48;background:#f5f9f5;border:2px solid #557b63;margin:7px 0;overflow:hidden}.kor-pitch-goal,.kor-pitch-box,.kor-pitch-six{position:absolute;border:1.5px solid #789a82;top:-1px;left:50%;transform:translateX(-50%);background:transparent}.kor-pitch-goal{width:16%;height:6%}.kor-pitch-box{width:64%;height:60%}.kor-pitch-six{width:29%;height:23%}.kor-pitch-spot{position:absolute;width:4px;height:4px;background:#789a82;border-radius:50%;left:50%;top:43%}.kor-dot{position:absolute;transform:translate(-50%,-50%);width:clamp(20px,3vw,28px);height:clamp(20px,3vw,28px);border-radius:50%;border:1px solid #fff;display:grid;place-items:center;font-size:12px;line-height:1;font-weight:800;background:#cf2f47;color:#fff;box-shadow:0 0 0 1px #921a32}.kor-dot.opp{background:#2d668d;box-shadow:0 0 0 1px #24445d;width:18px;height:18px}.kor-dot.gk{background:#dfba42;color:#33290e;font-size:9px;box-shadow:0 0 0 1px #8a6c1b}.kor-dot.rebound{background:#fce3e9;color:#95213a}.kor-dot.ball{background:white;color:black;box-shadow:0 0 0 1px #58665c}.kor-pattern-caption{color:#355564;font-size:12px;line-height:1.4}.kor-synthesis{padding-left:20px;line-height:1.5;font-size:14px}.kor-synthesis li{margin:8px 0}@media(max-width:600px){.kor-patterns{grid-template-columns:1fr}.kor-dot{width:23px;height:23px}}";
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
