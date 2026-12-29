/* Original tactical worksheet editor; no external assets or runtime dependencies. */
(function installSetPieces(global){
'use strict';
const W=1400,H=1000, KEY='arg2030-setpieces-v1:', SEED='arg2030-bench-seed-v1';
const copy=o=>JSON.parse(JSON.stringify(o)), clamp=(n,a,b)=>Math.min(b,Math.max(a,n)), str=(s,n=100)=>String(s??'').slice(0,n), safe=s=>str(s,10000).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const point=p=>({x:clamp(Number(p?.x)||0,3,97),y:clamp(Number(p?.y)||0,9,94)});
const hex=(v,f='#be343d')=>/^#[0-9a-f]{6}$/i.test(v||'')?v:f;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const rosterClean=a=>Array.isArray(a)?a.slice(0,60).map(p=>({id:str(p?.id,100),name:str(p?.name,40),number:str(p?.number,3).replace(/[^0-9]/g,''),keeper:!!p?.keeper})).filter(p=>p.id&&p.name):[];
const playerToken=(x,y,side='arg',keeper=false)=>({id:uid(),kind:'shirt',side,keeper,x,y,name:'',number:'',playerId:''});
const ballToken=(x,y)=>({id:uid(),kind:'ball',x,y});
const templateNames=['Primer córner','Córner directo','Córner jugado','Cajón a favor','Frontal','Tiro libre a favor','Córner contra','Cajón contra','Tiro libre contra','Barrera'];
const types={
 'Primer córner':['attack','corner'], 'Córner directo':['attack','corner'], 'Córner jugado':['attack','short'],
 'Cajón a favor':['attack','side'], 'Frontal':['attack','front'], 'Tiro libre a favor':['attack','side'],
 'Córner contra':['defense','corner'], 'Cajón contra':['defense','side'], 'Tiro libre contra':['defense','side'], 'Barrera':['defense','front']
};
function template(title,blank=false){
 const [side,type]=types[title]||['attack','front'],attack=side==='attack';
 const a=attack?[[50,19],[32,37],[68,37],[20,54],[40,57],[57,57],[72,57],[34,69],[50,69],[66,69]]:type==='front'?[[22,55],[34,56],[43,56],[52,56],[61,56],[71,56],[81,56],[25,39],[73,39],[51,30],[50,86]]:[[25,45],[42,45],[59,45],[76,45],[34,66],[48,66],[62,66],[76,66],[28,82],[65,82],[50,89]];
 if(attack){a[3]=type==='corner'?[7,87]:type==='short'?[93,87]:type==='side'?[16,51]:[46,40];if(type==='short')a[1]=[87,69]}
 const t=a.map(([x,y],i)=>playerToken(x,y,'arg',!attack&&i===10));
 if(attack){t.push(playerToken(50,88,'rival',true));t.push(playerToken(40,78,'rival'),playerToken(60,78,'rival'))}
 else{t.push(playerToken(type==='corner'?7:22,type==='corner'?87:36,'rival'),playerToken(35,57,'rival'),playerToken(66,58,'rival'))}
 const b=attack?a[3]:type==='corner'?[7,89]:[22,38];t.push(ballToken(b[0],Math.min(94,b[1]+2)));
 const marks=[];
 if(attack){
  const target=type==='short'?{x:86,y:70}:{x:50,y:77};
  marks.push({kind:'pass',from:{x:b[0],y:Math.min(94,b[1]+2)},to:target});
  if(type==='short')marks.push({kind:'pass',from:target,to:{x:58,y:75}});
  for(const [x,y] of a.slice(5,8))marks.push({kind:'run',from:{x,y},to:{x:x-4,y:y+13}});
  if(title==='Cajón a favor'||title==='Córner directo')marks.unshift({kind:'zone',from:{x:42,y:71},to:{x:59,y:82}});
 }else{
  for(const [x,y] of a.slice(4,7))marks.push({kind:'run',from:{x,y},to:{x,y:y+10}});
 }
 return {id:uid(),title,category:side,note:'',tokens:t,marks,blank:!!blank};
}
function collection(blank=false){return templateNames.map(t=>template(t,blank))}
function cleanBoard(b){
 if(!b||typeof b!=='object')return null;
 return {id:/^[a-z0-9_-]{1,80}$/i.test(b.id||'')?b.id:uid(),title:str(b.title||'Nueva jugada',65),category:b.category==='defense'?'defense':'attack',note:str(b.note,150),blank:!!b.blank,
 tokens:(Array.isArray(b.tokens)?b.tokens:[]).slice(0,45).map(t=>({id:str(t.id,80)||uid(),kind:t.kind==='ball'?'ball':'shirt',side:t.side==='rival'?'rival':'arg',keeper:!!t.keeper,playerId:str(t.playerId,100),name:str(t.name,40),number:str(t.number,3).replace(/[^0-9]/g,''),...(Number.isInteger(t.xiSlot)&&t.xiSlot>=0&&t.xiSlot<11?{xiSlot:t.xiSlot}:{}),...point(t)})),
 marks:(Array.isArray(b.marks)?b.marks:[]).slice(0,100).filter(m=>['pass','run','zone','line'].includes(m.kind)).map(m=>({kind:m.kind,from:point(m.from),to:point(m.to)}))};
}
function cleanCollection(v){return (Array.isArray(v)?v:[]).slice(0,40).map(cleanBoard).filter(Boolean)}
function blankCopy(boards){return cleanCollection(boards).map(b=>({...b,blank:true,note:b.note,tokens:b.tokens.map(t=>({...t,name:'',number:'',playerId:''}))}))}
function assign(t,p){if(t?.kind!=='shirt'||t.side!=='arg')return; t.playerId=p?.id||'';t.name=p?.name||'';t.number=p?.number||'';if(p)t.keeper=!!p.keeper}
function useXI(b,roster,xi){
 const starters=xi.map(id=>roster.find(p=>p.id===id)).filter(Boolean), used=new Set();
 for(const t of b.tokens.filter(t=>t.kind==='shirt'&&t.side==='arg')){
  const p=starters.find(p=>!used.has(p.id)&&p.keeper===t.keeper);
  assign(t,p);if(p)used.add(p.id)
 }
 b.blank=false;
}
function substitute(boards,outId,p){for(const b of boards)for(const t of b.tokens)if(t.playerId===outId&&t.side==='arg'){const prevKeeper=t.keeper;assign(t,p);t.keeper=p?!!p.keeper:prevKeeper}}
// Plan sheets follow the current XI. Only identity fields are changed: coordinates,
 // tokens, ball, drawings, notes, active sheet and white-shirt preference stay intact.
function normalizedXI(xi,roster){
 const allowed=new Set(roster.map(p=>p.id)),used=new Set();
 return Array.from({length:11},(_,i)=>{const id=xi?.[i];if(!allowed.has(id)||used.has(id))return null;used.add(id);return id});
}
function reconcilePlanBoard(b,oldXI,roster,xi,refreshLineup){
 const byId=new Map(roster.map(p=>[p.id,p])),starters=xi.map(id=>byId.get(id)).filter(Boolean);
 const shirts=(b.tokens||[]).filter(t=>t.kind==='shirt'&&t.side==='arg'),used=new Set(),vacant=[];
 for(const t of shirts){
  const id=t.playerId,oldIndex=oldXI.indexOf(id),currentIndex=xi.indexOf(id),p=byId.get(id);
  if(id&&p&&(!refreshLineup||currentIndex>=0)&&!used.has(id)){
   assign(t,p);if(currentIndex>=0)t.xiSlot=currentIndex;else delete t.xiSlot;used.add(id);continue;
  }
  // A free-text label is an intentional coach annotation, not a linked player.
  if(!id&&t.name&&!Number.isInteger(t.xiSlot))continue;
  if(!refreshLineup&&!id&&!Number.isInteger(t.xiSlot))continue;
  const slot=id&&oldIndex>=0?oldIndex:Number.isInteger(t.xiSlot)?t.xiSlot:-1;
  assign(t,null);if(slot>=0)t.xiSlot=slot;else delete t.xiSlot;
  vacant.push(t);
 }
 // Match direct replacements first, even if other vacant shirts precede them.
 for(const t of vacant){
  const p=byId.get(xi[t.xiSlot]);if(!p||used.has(p.id)||p.keeper!==!!t.keeper)continue;
  assign(t,p);used.add(p.id);
 }
 for(const t of vacant){
  if(t.playerId||Number.isInteger(t.xiSlot)&&!xi[t.xiSlot])continue;
  const p=starters.find(p=>!used.has(p.id)&&p.keeper===!!t.keeper);
  if(p){assign(t,p);t.xiSlot=xi.indexOf(p.id);used.add(p.id)}
 }
}
function syncPlanData(data,inputRoster,inputXI,force=false){
 if(!data||!Array.isArray(data.boards))return false;
 const roster=rosterClean(inputRoster),xi=normalizedXI(inputXI,roster),previous=Array.isArray(data.xi)?data.xi.slice(0,11):[];
 const migrate=data.xiSyncVersion!==2,rosterChanged=JSON.stringify(data.roster)!==JSON.stringify(roster),xiChanged=JSON.stringify(previous)!==JSON.stringify(xi);
 if(!migrate&&!rosterChanged&&!xiChanged&&!force)return false;
 // A change of order alone never resets tactical assignments.
 const refreshLineup=migrate||force||previous.some(id=>id&&!xi.includes(id))||xi.some(id=>id&&!previous.includes(id));
 for(const b of data.boards)reconcilePlanBoard(b,previous,roster,xi,refreshLineup);
 data.roster=roster;data.xi=xi;data.xiSyncVersion=2;
 return true;
}
function syncStoredPlans(roster,xi){
 // Process each previously saved match plan, not just the open worksheet.
 // The independent offline bank intentionally retains its own roster.
 try{
  const keys=Array.from({length:global.localStorage.length},(_,i)=>global.localStorage.key(i)).filter(k=>k?.startsWith(KEY)&&k.endsWith(':plan'));
  let count=0;for(const key of keys){const data=storageGet(key);if(syncPlanData(data,roster,xi)&&storagePut(key,data))count++}return count;
 }catch{return 0}
}
function storageGet(k){try{return JSON.parse(global.localStorage.getItem(k)||'null')}catch{return null}}
function storagePut(k,v){try{global.localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
const CSS=`
.abp{color:#193246;font-family:system-ui,sans-serif}.abp *{box-sizing:border-box}.abp button,.abp select,.abp input{font:inherit}.abp button,.abp select,.abp input:not([type=file]){min-height:42px;border:1px solid #dae1e5;border-radius:8px;background:white;color:#193246;padding:8px 12px}.abp button{font-weight:650;cursor:pointer;white-space:nowrap}.abp button:hover{background:#eef5f9}.abp button:disabled{opacity:.45;cursor:default}.abp button.abp-main{background:#176c8c;color:white;border-color:#176c8c}.abp button[aria-pressed=true]{background:#daedf7;border-color:#7fb5d0}.abp button.abp-warn{color:#a23135}.abp-summary{font-size:20px;font-weight:750;cursor:pointer;padding:5px 0}.abp-header,.abp-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.abp-header{justify-content:space-between;margin:14px 0}.abp-header h2{margin:0;font-size:20px}.abp-switch{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:6px;margin:0 0 12px}.abp-switch button{text-align:left;white-space:normal;min-height:48px}.abp-switch button small{display:block;font-size:11px;color:#70838d}.abp-field{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:8px;margin:12px 0}.abp-field label,.abp-label{display:grid;gap:5px;font-size:12px;font-weight:700;color:#5c717c}.abp-field input{width:100%;font-size:15px;font-weight:500}.abp-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(200px,255px);align-items:start;gap:12px}.abp-board{border:1px solid #dbe2e3;border-radius:10px;overflow:hidden;background:white}.abp-canvas{display:block;width:100%;height:auto;touch-action:none;user-select:none;cursor:grab;aspect-ratio:7/5}.abp-canvas[data-mode]:not([data-mode="select"]):not([data-mode="edit-mark"]){cursor:crosshair}.abp-canvas:focus-visible{outline:3px solid #176caa;outline-offset:-3px}.abp-tools button[data-abp="mode:pass"]{color:#c72531}.abp-tools button[data-abp="mode:run"]{color:#222a31}.abp-tools button[data-abp="mode:edit-mark"]{color:#176c8c}.abp-tools,.abp-inspector{border:1px solid #dbe2e5;border-radius:10px;padding:10px;background:#fafbfc}.abp-tools{display:grid;gap:8px;margin-bottom:8px}.abp-tools h3,.abp-inspector h3{font-size:14px;margin:0 0 8px}.abp-tools .abp-row button{flex:1;padding:8px}.abp-inspector{display:grid;gap:8px}.abp-inspector select,.abp-inspector input{width:100%;min-width:0}.abp-help,.abp-status{font-size:12px;color:#657b86;line-height:1.4;margin:7px 0}.abp-status{min-height:18px}.abp-more{padding:8px 0}.abp-more summary{font-weight:700;cursor:pointer}.abp-file{display:inline-flex;align-items:center;justify-content:center;cursor:pointer;position:relative;border:1px solid #dae1e5;border-radius:8px;padding:9px 12px;min-height:42px;background:white;font-weight:650}.abp-file input{position:absolute;inset:0;opacity:0;width:100%;cursor:pointer}.abp-print{display:none}.abp-standalone{margin:0;background:#f4f6f6}.abp-standalone main{width:min(1400px,100%);margin:auto;padding:clamp(10px,2vw,24px)}.abp-standalone h1{font:750 clamp(24px,4vw,36px)/1.2 system-ui;color:#193246;margin:0}.abp-standalone .abp-layout{grid-template-columns:minmax(0,1fr) minmax(200px,270px)}.abp-full{position:fixed!important;inset:0!important;z-index:9999!important;overflow:auto;background:#f7fafb;padding:16px!important}.abp-full .abp-layout{max-width:1400px;margin:auto}.abp-full .abp-canvas{max-height:none;width:100%;height:auto}.abp-full .abp-board{display:grid;place-items:center}.abp-full .abp-header{margin-top:0}.abp-standalone .abp-switch button{min-height:45px}.abp input:focus-visible,.abp button:focus-visible,.abp select:focus-visible{outline:3px solid #e3b42e;outline-offset:2px}
@media(max-width:750px){.abp-layout,.abp-standalone .abp-layout{grid-template-columns:1fr}.abp-field{grid-template-columns:1fr}.abp-switch{display:flex;overflow:auto;scroll-snap-type:x proximity;gap:6px;padding:2px 1px 8px}.abp-switch button{flex:0 0 auto;min-width:120px;scroll-snap-align:start}.abp-tools .abp-row button{flex:1 0 auto}.abp-inspector{grid-template-columns:repeat(2,minmax(0,1fr))}.abp-inspector h3,.abp-inspector .abp-row,.abp-inspector .abp-help{grid-column:1/-1}.abp-full .abp-canvas{max-height:none}.abp-header button{font-size:13px}}
.abp-touch-tools{display:none}.abp-canvas{touch-action:none;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none}
@media(max-width:760px),(pointer:coarse){.abp-touch-tools{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin:6px 0}.abp-touch-tools button{flex:1;min-height:44px;font-size:13px}.abp-touch-tools span{flex-basis:100%;font-size:11px;color:#526b7a}.abp button,.abp select,.abp input:not([type=file]){min-height:44px}.abp-board{overscroll-behavior:contain}.abp-canvas{width:100%;height:auto}}
@media print{@page{size:A4 landscape;margin:8mm}body.abp-printing>*{display:none!important}body.abp-printing>#abp-print-pages{display:block!important;background:white!important}#abp-print-pages img{display:block;width:100%;max-height:190mm;object-fit:contain;break-after:page;page-break-after:always}#abp-print-pages img:last-child{break-after:auto;page-break-after:auto}}
`;
function addStyle(){if(!document.querySelector('#abp-style')){const s=document.createElement('style');s.id='abp-style';s.textContent=CSS;document.head.append(s)}}
const X=x=>x*W/100,Y=y=>y*H/100;
function line(c,x1,y1,x2,y2){c.beginPath();c.moveTo(X(x1),Y(y1));c.lineTo(X(x2),Y(y2));c.stroke()}
function rect(c,x,y,w,h){c.strokeRect(X(x),Y(y),X(w),Y(h))}
function pitch(c,board){
 c.fillStyle='#fff';c.fillRect(0,0,W,H);c.strokeStyle='#151e25';c.lineWidth=4;c.setLineDash([]);
 rect(c,4,14,92,77);rect(c,19,65.8,62,25.2);rect(c,36.3,82.5,27.4,8.5);rect(c,44.5,91,11,4.5);
 // Centre and penalty arcs: circular in the drawing's native proportions.
 c.beginPath();c.arc(X(50),Y(14),X(12.5),0,Math.PI);c.stroke();
 c.beginPath();c.arc(X(50),Y(74),X(12.5),Math.PI*1.17,Math.PI*1.83);c.stroke();
 c.lineWidth=2.5;c.beginPath();c.arc(X(4),Y(91),18,-Math.PI/2,0);c.stroke();c.beginPath();c.arc(X(96),Y(91),18,Math.PI,Math.PI*1.5);c.stroke();
 c.fillStyle='#151e25';for(const [x,y] of [[50,14],[50,74]]){c.beginPath();c.arc(X(x),Y(y),6,0,Math.PI*2);c.fill()}
 c.fillStyle='#102f44';c.font='800 49px system-ui';c.textBaseline='middle';c.textAlign='left';c.fillText(board.title.toUpperCase(),X(4),Y(4.8),X(92));
 c.font='650 30px system-ui';c.fillText(board.note,X(4),Y(9.7),X(92));c.font='600 18px system-ui';c.textAlign='right';c.fillStyle='#56636b';c.fillText(board.category==='defense'?'ARCO PROPIO':'ARCO RIVAL',X(96),Y(96.3));
}
const markNames={pass:'Pase',run:'Movimiento',zone:'Zona',line:'Línea'};
function segmentDistance(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy,t=den?clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/den,0,1):0;
 return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
}
function markHit(m,p,w,h,tolerance=10,endsOnly=false){
 const px=q=>({x:q.x*w/100,y:q.y*h/100}),a=px(m.from),b=px(m.to),q=px(p),d1=Math.hypot(q.x-a.x,q.y-a.y),d2=Math.hypot(q.x-b.x,q.y-b.y);
 if(Math.min(d1,d2)<=tolerance)return {part:d1<=d2?'from':'to',distance:Math.min(d1,d2)};
 if(endsOnly)return null;
 let distance;
 if(m.kind==='zone'){
  const corners=[{x:a.x,y:a.y},{x:b.x,y:a.y},{x:b.x,y:b.y},{x:a.x,y:b.y}];
  distance=Math.min(...corners.map((v,i)=>segmentDistance(q,v,corners[(i+1)%4])));
 }else distance=segmentDistance(q,a,b);
 return distance<=tolerance?{part:'body',distance}:null;
}
function findMark(marks,p,w,h,tolerance=10,selected=-1,endsOnly=false){
 if(selected>=0&&marks[selected]){const handle=markHit(marks[selected],p,w,h,tolerance,true);if(handle)return {index:selected,...handle}}
 if(endsOnly)return null;
 let best=null;
 for(let i=marks.length-1;i>=0;i--){const hit=markHit(marks[i],p,w,h,tolerance);if(hit&&(!best||hit.distance<best.distance))best={index:i,...hit}}
 return best;
}
function movedMark(m,part,dx,dy){
 if(part==='from'||part==='to')return {...m,[part]:point({x:m[part].x+dx,y:m[part].y+dy})};
 // Translate the entire mark without changing its length or angle at the boundary.
 dx=clamp(dx,3-Math.min(m.from.x,m.to.x),97-Math.max(m.from.x,m.to.x));
 dy=clamp(dy,9-Math.min(m.from.y,m.to.y),94-Math.max(m.from.y,m.to.y));
 return {...m,from:{x:m.from.x+dx,y:m.from.y+dy},to:{x:m.to.x+dx,y:m.to.y+dy}};
}
function drawMark(c,m){
 const x=X(m.from.x),y=Y(m.from.y),u=X(m.to.x),v=Y(m.to.y),a=Math.atan2(v-y,u-x);
 c.save();c.lineWidth=5;c.strokeStyle=m.kind==='pass'?'#d92e36':m.kind==='run'?'#222a31':'#193f68';c.fillStyle=c.strokeStyle;
 if(m.kind==='zone'){c.globalAlpha=.16;c.fillRect(Math.min(x,u),Math.min(y,v),Math.abs(u-x),Math.abs(v-y));c.globalAlpha=1;c.strokeRect(Math.min(x,u),Math.min(y,v),Math.abs(u-x),Math.abs(v-y));c.restore();return}
 c.setLineDash(m.kind==='run'?[15,10]:[]);c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();c.setLineDash([]);
 if(m.kind!=='line'){c.beginPath();c.moveTo(u-20*Math.cos(a-.48),v-20*Math.sin(a-.48));c.lineTo(u,v);c.lineTo(u-20*Math.cos(a+.48),v-20*Math.sin(a+.48));c.stroke()}c.restore();
}
function shirtPath(c){c.beginPath();c.moveTo(-23,-35);c.lineTo(-42,-27);c.lineTo(-55,-3);c.lineTo(-37,8);c.lineTo(-28,-3);c.lineTo(-28,39);c.lineTo(28,39);c.lineTo(28,-3);c.lineTo(37,8);c.lineTo(55,-3);c.lineTo(42,-27);c.lineTo(23,-35);c.quadraticCurveTo(0,-15,-23,-35);c.closePath()}
// Screen-space hit testing, including the visible name under each shirt.
function hitToken(tokens,p,width,height,touch=false){
 const ranked=[...tokens].reverse().map(t=>{
  const dx=(t.x-p.x)*width/100,dy=(t.y-p.y)*height/100,d=Math.hypot(dx,dy);
  const ball=t.kind==='ball',rx=Math.max((ball?24:60)*width/W,touch?(ball?13:22):0),ry=Math.max((ball?24:53)*height/H,touch?(ball?13:22):0);
  const label=!ball&&t.name&&Math.abs(dx)<=Math.max(90*width/W,touch?22:0)&&dy<=0&&dy>=-Math.max(71*height/H,touch?24:0);
  return {t,d,hit:(Math.abs(dx)<=rx&&Math.abs(dy)<=ry)||label,exact:ball&&d<=Math.max(24*width/W,touch?9:0)}
 }).filter(q=>q.hit);
 return ranked.find(q=>q.exact)?.t||ranked.sort((a,b)=>a.d-b.d)[0]?.t
}
function drawToken(c,t,b,color,selected){
 c.save();c.translate(X(t.x),Y(t.y));
 if(t.kind==='ball'){c.strokeStyle='#172d3d';c.lineWidth=2.7;c.fillStyle='white';c.beginPath();c.arc(0,0,18,0,Math.PI*2);c.fill();c.stroke();c.fillStyle='#152a3a';c.beginPath();for(let i=0;i<5;i++){const a=-Math.PI/2+i*Math.PI*2/5;c.lineTo(8.5*Math.cos(a),8.5*Math.sin(a))}c.closePath();c.fill()}
 else{
  shirtPath(c);c.save();c.clip();c.fillStyle=t.side==='rival'?hex(color):b.blank?'#fff':t.keeper?'#0c9dab':'#fff';c.fillRect(-60,-40,120,88);
  if(t.side==='arg'&&!b.blank&&!t.keeper){c.fillStyle='#76c9e8';for(let x of [-30,-8,14])c.fillRect(x,-40,13,85)}
  if(t.side==='rival'&&t.keeper){c.fillStyle='#e3ba47';c.fillRect(-60,-40,120,88)}c.restore();shirtPath(c);c.strokeStyle='#485c68';c.lineWidth=2;c.stroke();
  if(t.side==='arg'&&t.number&&!b.blank){c.fillStyle='#102b3a';c.textAlign='center';c.font='800 35px system-ui';c.fillText(t.number,0,13)}
  if(t.side==='arg'&&t.name){const label=(b.blank&&t.number?t.number+' · ':'')+t.name;c.font='800 25px system-ui';const w=Math.min(180,Math.max(60,c.measureText(label).width+12));c.fillStyle='#fff';c.fillRect(-w/2,40,w,31);c.strokeStyle='#b0ced9';c.lineWidth=1.5;c.strokeRect(-w/2,40,w,31);c.fillStyle='#102b3a';c.textAlign='center';c.textBaseline='middle';c.fillText(label,0,55,w-8)}else if(t.side==='arg'&&b.blank&&t.number){c.font='bold 27px system-ui';c.textAlign='center';c.fillStyle='#102b3a';c.fillText(t.number,0,10)}
 }
 if(selected){c.strokeStyle='#187db3';c.lineWidth=4;c.setLineDash([7,5]);c.strokeRect(t.kind==='ball'?-21:-58,t.kind==='ball'?-21:-39,t.kind==='ball'?42:116,t.kind==='ball'?42:81)}c.restore();
}
function markHandles(c,m,canvas){
 const scale=W/Math.max(1,canvas.clientWidth||W),r=clamp(8*scale,11,34);
 c.save();c.strokeStyle='#176caa';c.fillStyle='#ffffff';c.lineWidth=Math.max(3,2*scale);c.setLineDash([]);
 // Endpoints stay above shirts so they can be grabbed even where a player overlaps them.
 for(const q of [m.from,m.to]){c.beginPath();c.arc(X(q.x),Y(q.y),r,0,Math.PI*2);c.fill();c.stroke()}
 c.restore();
}
function paint(canvas,b,color,selection='',preview=null,selectedMark=-1){const c=canvas.getContext('2d');pitch(c,b);for(const m of b.marks)drawMark(c,m);if(preview)drawMark(c,preview);for(const t of b.tokens.filter(t=>t.kind!=='ball'))drawToken(c,t,b,color,t.id===selection);for(const t of b.tokens.filter(t=>t.kind==='ball'))drawToken(c,t,b,color,t.id===selection);if(b.marks[selectedMark])markHandles(c,b.marks[selectedMark],canvas)}
function download(name,value,type){const u=URL.createObjectURL(value instanceof Blob?value:new Blob([value],{type})),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
function exportCanvas(b,color){const cv=document.createElement('canvas');cv.width=W;cv.height=H;paint(cv,b,color);return cv}
const filename=b=>'argentina-'+b.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'.jpg';
async function printBoards(boards,color){const old=document.getElementById('abp-print-pages');old?.remove();const div=document.createElement('div');div.id='abp-print-pages';div.className='abp-print';for(const b of boards){const i=document.createElement('img');i.src=exportCanvas(b,color).toDataURL('image/png');i.alt=b.title;div.append(i)}document.body.append(div);document.body.classList.add('abp-printing');const cleanup=()=>{document.body.classList.remove('abp-printing');div.remove()};global.addEventListener('afterprint',cleanup,{once:true});await Promise.all([...div.querySelectorAll('img')].map(i=>i.decode?.().catch(()=>{})||Promise.resolve()));global.print()}
function offlineHTML(payload={}, hosted=false){
 const data=JSON.stringify(payload).replace(/</g,'\\u003c');
 const code='('+installSetPieces.toString()+')(globalThis);';
 return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#142e43"><title>Argentina 2030 · Banco</title><meta name="robots" content="noindex,nofollow">'+(hosted?'<link rel="manifest" href="/banco-manifest.json">':'')+'</head><body class="abp-standalone"><main><h1>Banco · Balón parado</h1>'+ (hosted?'<p><a href="/">← Volver a Argentina 2030</a></p>':'')+'<div id="abp-bench"></div></main><script type="application/json" id="abp-data">'+data+'</script><script>'+code.replace(/<\/script/gi,'<\\/script')+'\nARG_SETPIECES.startBench('+JSON.stringify(hosted)+');</script></body></html>';
}
function mount(host,opts={}){
 addStyle();host.classList.add('abp');
 const key=KEY+str(opts.key||'general',100)+(opts.bench?':bench':':plan'),persisted=storageGet(key);
 const managed=!opts.bench&&Array.isArray(opts.roster)&&Array.isArray(opts.xi);
 let boards=cleanCollection(persisted?.boards?.length?persisted.boards:opts.boards?.length?opts.boards:collection(!!opts.bench)),roster=rosterClean(managed?opts.roster:[...(opts.roster||[]),...(persisted?.roster||[]).filter(p=>!(opts.roster||[]).some(q=>q.id===p.id))]),xi=managed?normalizedXI(opts.xi,roster):Array.isArray(opts.xi)?opts.xi.slice(0,11):persisted?.xi||[];
 if(managed)syncPlanData({...(persisted||{}),boards},roster,xi);
 else if(!persisted?.boards?.length&&!opts.boards?.length&&!opts.bench&&xi.length)for(const b of boards)useXI(b,roster,xi);
 let active=boards.find(b=>b.id===persisted?.active)?.id||boards[0].id,selected='',selectedMark=-1,mode='select',gesture=null,undo=[],full=false,color=hex(opts.color||persisted?.color),status='';
 const board=()=>boards.find(b=>b.id===active)||boards[0],token=()=>board().tokens.find(t=>t.id===selected),get=sel=>host.querySelector(sel);
 function stash(){undo.push(copy(boards));if(undo.length>40)undo.shift()}
 function save(){const ok=storagePut(key,{boards,roster,xi,active,color,...(managed?{xiSyncVersion:2}:{})});status=ok?'Guardado en este dispositivo':'Guardá una copia: el navegador no permite guardar automáticamente.';const s=get('.abp-status');if(s)s.textContent=status}
 function say(s){status=s;const e=get('.abp-status');if(e)e.textContent=s}
 function pick(id){active=id;selected='';selectedMark=-1;mode='select';gesture=null;save();render()}
 function buttons(label,action,cls='',attrs=''){return '<button type="button" data-abp="'+action+'" class="'+cls+'" '+attrs+'>'+safe(label)+'</button>'}
 function selectionOptions(t){return '<option value="">Sin asignar</option>'+roster.map(p=>'<option value="'+safe(p.id)+'" '+(p.id===t?.playerId?'selected':'')+'>'+safe((p.number?p.number+' · ':'')+p.name)+'</option>').join('')}
 function inspector(){
  const t=token(),m=board().marks[selectedMark],list=board().marks.length?'<label class="abp-label">Elegir trazo<select data-abp-mark><option value="">Seleccionar…</option>'+board().marks.map((q,i)=>'<option value="'+i+'" '+(selectedMark===i?'selected':'')+'>'+safe(markNames[q.kind]+' '+(i+1))+'</option>').join('')+'</select></label>':'';
  if(m||mode==='edit-mark'){
   get('.abp-inspector').innerHTML='<h3>'+(m?markNames[m.kind]+' · editar':'Editar flechas')+'</h3>'+list+
    '<p class="abp-help">'+(m?'Arrastrá el trazo completo o uno de los círculos para cambiar su inicio y destino.':'Tocá una flecha o elegila en la lista.')+'</p>'+
    (m?'<div class="abp-row">'+(m.kind==='pass'||m.kind==='run'?buttons('Invertir sentido','reverse-mark'):'')+buttons('Quitar trazo','remove-mark','abp-warn')+'</div>':'');
   return;
  }
get('.abp-inspector').innerHTML='<h3>'+(t?t.kind==='ball'?'Pelota':t.side==='arg'?'Jugador seleccionado':'Rival seleccionado':'Editar jugador')+'</h3>'+
  (t?.kind==='shirt'&&t.side==='arg'?'<label class="abp-label">Asignar convocado<select data-abp-field="player">'+selectionOptions(t)+'</select></label><label class="abp-label">Nombre<input data-abp-field="name" maxlength="40" value="'+safe(t.name)+'" placeholder="Sin nombre"></label><label class="abp-label">Dorsal<input data-abp-field="number" inputmode="numeric" maxlength="3" value="'+safe(t.number)+'" placeholder="—"></label><label class="abp-label">Tipo<select data-abp-field="keeper"><option value="0">Jugador</option><option value="1" '+(t.keeper?'selected':'')+'>Arquero</option></select></label>':'<p class="abp-help">'+(t?'Arrastrá la ficha para moverla.':'Tocá una camiseta o una flecha para editarla.')+'</p>')+
  (t?'<div class="abp-row">'+buttons('Quitar ficha','remove','abp-warn')+'</div>':list);
 }
 function refresh(preview){const cv=get('.abp-canvas');cv.dataset.mode=mode;paint(cv,board(),color,selected,preview,selectedMark);get('[data-abp="undo"]').disabled=!undo.length}
 function payload(blank=false){return {format:'arg2030-setpieces-v1',key:str(opts.key||'general',100),boards:blank?blankCopy(boards):copy(boards),roster,xi,color}}
 function render(){
  host.innerHTML='<div class="abp-header" style="justify-content:'+(full?'space-between':'flex-end')+'">'+(full?'<h2>Balón parado</h2>':'')+'<div class="abp-row">'+buttons(full?'Salir pantalla completa':'Pantalla completa','full')+(!opts.bench?buttons('Banco sin conexión','open-bench','abp-main'):'')+buttons('↓ Banco HTML','offline')+'</div></div>'+
  '<div class="abp-switch" aria-label="Jugadas">'+boards.map(b=>buttons(b.title,'choose:'+b.id,'','aria-pressed="'+(b.id===board().id)+'"')).join('')+buttons('+ Nueva jugada','new')+'</div>'+
  '<div class="abp-field"><label>Título de la lámina<input data-abp-field="title" maxlength="65" value="'+safe(board().title)+'"></label><label>Consigna / señal (opcional)<input data-abp-field="note" maxlength="150" value="'+safe(board().note)+'" placeholder="Escribí una indicación breve"></label></div>'+
  '<div class="abp-layout"><div><div class="abp-row" style="margin-bottom:8px">'+buttons(board().tokens.some(t=>t.kind==='ball')?'⚽ Pelota':'⚽ + Pelota','ball-tool','abp-main','title="Seleccionar o agregar pelota"')+'</div><div class="abp-touch-tools">'+buttons('Mover fichas','mode:select','','aria-pressed="'+(mode==='select')+'"')+buttons('Editar flechas','mode:edit-mark','','aria-pressed="'+(mode==='edit-mark')+'"')+'<span>Arrastrá con el dedo</span></div><div class="abp-board"><canvas class="abp-canvas" width="'+W+'" height="'+H+'" tabindex="0" aria-label="Pizarra de balón parado editable"></canvas></div><div class="abp-row" style="margin-top:9px">'+buttons('Imprimir lámina','print','abp-main')+buttons('Imprimir todas','print-all')+buttons('↓ JPG','jpg')+buttons('Compartir imagen','share')+'</div></div>'+
  '<div><div class="abp-tools"><h3>Pizarra</h3><div class="abp-row">'+[['select','Mover'],['edit-mark','Editar flechas'],['pass','Pase →'],['run','Movimiento ⇢'],['zone','Zona ▧'],['line','Línea']].map(([k,l])=>buttons(l,'mode:'+k,'','aria-pressed="'+(mode===k)+'"')).join('')+'</div><div class="abp-row">'+buttons('+ Argentina','add:arg')+buttons('+ Rival','add:rival')+'</div><div class="abp-row">'+buttons('Deshacer','undo')+buttons('Quitar trazos','clear-marks')+'</div><div class="abp-row">'+buttons(board().blank?'Camisetas blancas':'Camisetas Argentina','blank','','aria-pressed="'+board().blank+'"')+buttons('Cargar XI','xi','',xi.length?'':'disabled')+(opts.bench?buttons('Sin nombres','unnamed'):'')+'</div></div><div class="abp-inspector"></div></div></div>'+
  '<details class="abp-more"><summary>Más opciones · colección y cambios</summary><div class="abp-row" style="margin-top:8px">'+buttons('Duplicar jugada','duplicate')+buttons('Invertir lado','flip')+buttons('Cambiar arco','category')+buttons('Vaciar cancha','empty')+buttons('Quitar jugada','delete','abp-warn')+buttons('↓ Colección JSON','json')+'<label class="abp-file">Importar colección<input type="file" accept=".json,application/json" data-abp-import aria-label="Importar colección"></label></div></details>'+
  '<div class="abp-row" style="margin-top:9px"><label class="abp-label">Sale<select data-abp-sub-out>'+selectionOptions(null)+'</select></label><label class="abp-label">Entra<select data-abp-sub-in>'+selectionOptions(null)+'</select></label>'+buttons('Cambiar en todas','sub')+'</div>'+(opts.bench?'<details class="abp-more"><summary>Añadir jugador al banco</summary><div class="abp-row" style="margin-top:8px"><input maxlength="40" placeholder="Nombre" aria-label="Nombre del jugador nuevo" data-abp-roster-name><input maxlength="3" inputmode="numeric" placeholder="Dorsal" aria-label="Dorsal del jugador nuevo" data-abp-roster-number>'+buttons('Añadir','roster-add')+'</div></details>':'')+
  '<p class="abp-help">Arrastrá fichas y flechas. Ajustá los extremos de cada flecha con sus círculos. Los cambios quedan en este dispositivo.</p>'+
  (opts.bench&&opts.hosted?'<div class="abp-row">'+buttons('Preparar sin conexión','cache','abp-main')+(opts.boards?.length?buttons('Traer plan en blanco','from-plan'):'')+'</div>':'')+'<p class="abp-status" role="status">'+safe(status)+'</p>';
  inspector();refresh();bindCanvas();
 }
 function getPoint(e,cv){const r=cv.getBoundingClientRect();return point({x:(e.clientX-r.left)/r.width*100,y:(e.clientY-r.top)/r.height*100})}
 function hit(p,r,touch){return hitToken(board().tokens,p,r.width,r.height,touch)}
 function bindCanvas(){
  const cv=get('.abp-canvas');
  cv.addEventListener('pointerdown',e=>{
   if(gesture||e.isPrimary===false||e.pointerType==='mouse'&&e.button!==0)return;
   const p=getPoint(e,cv),r=cv.getBoundingClientRect(),tol=e.pointerType==='touch'?18:10;
   e.preventDefault();cv.focus?.({preventScroll:true});cv.setPointerCapture?.(e.pointerId);
   if(mode==='select'||mode==='edit-mark'){
    const t=mode==='select'?hit(p,r,e.pointerType==='touch'):null;
    let hitTrace=t?null:findMark(board().marks,p,r.width,r.height,tol,selectedMark,true);
    if(!hitTrace&&!t)hitTrace=findMark(board().marks,p,r.width,r.height,tol,selectedMark);
    if(hitTrace){selected='';selectedMark=hitTrace.index;gesture={pointer:e.pointerId,type:'mark',index:hitTrace.index,part:hitTrace.part,p,orig:copy(board().marks[hitTrace.index]),before:copy(boards),moved:false}}
    else{selected=t?.id||'';selectedMark=-1;if(t)gesture={pointer:e.pointerId,type:'drag',id:t.id,p,orig:{x:t.x,y:t.y},before:copy(boards),moved:false}}
    inspector();refresh();
   }else{
    if(board().marks.length>=100){say('Máximo 100 trazos por lámina.');return}
    selected='';selectedMark=-1;gesture={pointer:e.pointerId,type:'draw',from:p,to:p,kind:mode};
   }
  });
  cv.addEventListener('pointermove',e=>{
   const g=gesture;if(!g||g.pointer!==e.pointerId)return;const p=getPoint(e,cv);
   if(g.type==='drag'||g.type==='mark'){
    const dx=p.x-g.p.x,dy=p.y-g.p.y;
    const r=cv.getBoundingClientRect();if(Math.hypot(dx*r.width/100,dy*r.height/100)>(e.pointerType==='touch'?3:2))g.moved=true;
    if(!g.moved)return;
    if(g.type==='mark')board().marks[g.index]=movedMark(g.orig,g.part,dx,dy);
    else{const t=token();if(t)Object.assign(t,point({x:g.orig.x+dx,y:g.orig.y+dy}))}
    refresh();
   }else{g.to=p;refresh(g)}
  });
  const end=(e,cancel=false)=>{
   const g=gesture;if(!g||g.pointer!==e.pointerId)return;gesture=null;
   if(g.type==='drag'||g.type==='mark'){
    if(cancel)boards=g.before;
    else if(g.moved){undo.push(g.before);if(undo.length>40)undo.shift();save()}
   }else if(!cancel&&Math.hypot(g.to.x-g.from.x,g.to.y-g.from.y)>1){
    stash();board().marks.push({kind:g.kind,from:g.from,to:g.to});selectedMark=board().marks.length-1;mode='edit-mark';save();render();return;
   }
   refresh();
  };
  cv.addEventListener('pointerup',e=>end(e));cv.addEventListener('pointercancel',e=>end(e,true));cv.addEventListener('lostpointercapture',e=>end(e,true));
 }
 function chooseNew(title){boards.push({id:uid(),title,category:'attack',note:'',blank:!!opts.bench,tokens:[ballToken(50,45)],marks:[]});pick(boards.at(-1).id)}
 host.onclick=async e=>{
  const el=e.target.closest('[data-abp]');if(!el||!host.contains(el))return;const [action,arg]=el.dataset.abp.split(':');const b=board(),t=token();
  if(action==='choose'){pick(arg);return}if(action==='mode'){mode=arg;selected='';selectedMark=-1;render();return}
  if(action==='full'){full=!full;host.classList.toggle('abp-full',full);render();return}
  if(action==='print'||action==='print-all'){printBoards(action==='print'?[b]:boards,color);return}
  if(action==='jpg'||action==='share'){const cv=exportCanvas(b,color),fileName=filename(b);cv.toBlob(async blob=>{if(!blob)return say('No se pudo crear la imagen.');const f=new File([blob],fileName,{type:'image/jpeg'});if(action==='share'&&global.navigator.canShare?.({files:[f]})){try{await global.navigator.share({files:[f],title:b.title});return}catch(err){if(err.name==='AbortError')return}}download(fileName,blob,'image/jpeg');say('Imagen descargada. Compartila por WhatsApp.');},'image/jpeg',.88);return}
  if(action==='json'){download('Argentina-balón-parado.json',JSON.stringify(payload(),null,2),'application/json');return}
  if(action==='offline'){download('Argentina-Banco.html',offlineHTML({...payload(!opts.bench),key:'archivo-'+uid()},false),'text/html');say('Archivo descargado. Abrilo en un navegador antes del partido.');return}
  if(action==='open-bench'){if(!/^https?:$/.test(global.location.protocol)){download('Argentina-Banco.html',offlineHTML({...payload(true),key:'archivo-'+uid()}),'text/html');return}if(!storagePut(SEED,payload(true))){say('No se puede preparar el banco en este navegador. Descargá el HTML.');return}if(navigator.onLine===false||navigator.standalone||global.matchMedia?.('(display-mode: standalone)').matches)global.location.assign('/banco');else global.open('/banco','_blank','noopener');return}
  if(action==='from-plan'){if(!opts.boards?.length)return;stash();boards=blankCopy(opts.boards);active=boards[0].id;selected='';selectedMark=-1;save();render();say('Jugada del plan cargada en blanco.');return}
  if(action==='cache'){try{if(!navigator.serviceWorker)throw Error('unsupported');const reg=await navigator.serviceWorker.register('/banco-sw.js',{scope:'/banco'});await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),12000))]);if(!reg.active)throw Error('not active');say('Banco preparado sin conexión. Agregá esta página a Inicio y probala en modo avión.')}catch{say('No se pudo habilitar el acceso offline. Descargá Banco HTML.')}return}
  if(action==='undo'){if(!undo.length)return;boards=undo.pop();active=boards.some(b=>b.id===active)?active:boards[0].id;selected='';selectedMark=-1;save();render();return}
  if(action==='roster-add'){const name=get('[data-abp-roster-name]').value.trim(),number=get('[data-abp-roster-number]').value.replace(/[^0-9]/g,'').slice(0,3);if(!name)return say('Escribí el nombre del jugador.');if(roster.length>=60)return say('Máximo 60 jugadores.');if(roster.some(p=>p.name.toLowerCase()===name.toLowerCase()))return say('Ese nombre ya está en el banco.');roster.push({id:'manual-'+uid(),name,number,keeper:false});save();render();say('Jugador añadido. Ya podés asignarlo o sustituirlo.');return}
  if(action==='sub'){const out=get('[data-abp-sub-out]').value,inc=get('[data-abp-sub-in]').value,p=roster.find(p=>p.id===inc);if(!out||!p||out===inc)return say('Elegí dos jugadores distintos.');if(!boards.some(b=>b.tokens.some(t=>t.playerId===out)))return say('El jugador que sale no está asignado a ninguna lámina.');stash();substitute(boards,out,p);save();render();say('Cambio aplicado en todas las láminas.');return}
  if(action==='ball-tool'){const q=b.tokens.find(t=>t.kind==='ball');if(q){selected=q.id;selectedMark=-1;mode='select';render();return}if(b.tokens.length>=45)return say('Máximo 45 fichas.');stash();const next=ballToken(50,45);b.tokens.push(next);selected=next.id;selectedMark=-1;mode='select';save();render();return}
  if(action==='new'&&boards.length>=40)return say('Máximo 40 láminas.');if(action==='duplicate'&&boards.length>=40)return say('Máximo 40 láminas.');
  if(action==='delete'&&boards.length===1)return say('Conservá al menos una lámina.');
  stash();
  if(action==='new'){chooseNew('Nueva jugada');return}
  if(action==='duplicate'){let q=copy(b);q.id=uid();q.title=str(b.title+' · copia',65);boards.push(q);pick(q.id);return}
  if(action==='delete'){boards=boards.filter(x=>x.id!==active);pick(boards[0].id);return}
  if(action==='add'){if(b.tokens.length>=45)return say('Máximo 45 fichas.');const q=arg==='ball'?ballToken(50,45):playerToken(50,40,arg);b.tokens.push(q);selected=q.id;selectedMark=-1;mode='select'}
  if(action==='remove'&&t){b.tokens=b.tokens.filter(x=>x.id!==t.id);selected=''}
  if(action==='empty'){b.tokens=[];b.marks=[];selected='';selectedMark=-1}
  if(action==='clear-marks'){b.marks=[];selectedMark=-1}
  if(action==='remove-mark'&&b.marks[selectedMark]){b.marks.splice(selectedMark,1);selectedMark=-1}
  if(action==='reverse-mark'&&b.marks[selectedMark]){const m=b.marks[selectedMark];[m.from,m.to]=[m.to,m.from]}
  if(action==='blank')b.blank=!b.blank;
  if(action==='unnamed'){b.blank=true;for(const q of b.tokens)if(q.side==='arg')assign(q,null)}
  if(action==='xi'){useXI(b,roster,xi)}
  if(action==='category')b.category=b.category==='attack'?'defense':'attack';
  if(action==='flip'){for(const q of b.tokens)q.x=100-q.x;for(const m of b.marks){m.from.x=100-m.from.x;m.to.x=100-m.to.x}}
  save();render();
 };
 host.onchange=async e=>{
  if(e.target.matches('[data-abp-mark]')){const i=e.target.value===''?-1:Number(e.target.value);selectedMark=board().marks[i]?i:-1;selected='';mode='edit-mark';render();return}
  if(e.target.matches('[data-abp-import]')){try{const file=e.target.files[0];if(!file||file.size>1000000)throw Error();const data=JSON.parse(await file.text());if(data.format!=='arg2030-setpieces-v1')throw Error();const next=cleanCollection(data.boards);if(!next.length)throw Error();stash();boards=next;if(managed)syncPlanData({boards,roster:data.roster,xi:data.xi},roster,xi,true);else if(data.roster?.length)roster=rosterClean([...roster,...data.roster.filter(p=>!roster.some(q=>q.id===p.id))]);active=boards[0].id;selected='';selectedMark=-1;save();render();say('Colección importada en este dispositivo.')}catch{say('No se pudo importar la colección. Revisá el archivo JSON.')}return}
  const k=e.target.dataset.abpField;if(!k||['title','note','name','number'].includes(k))return;const b=board(),t=token();stash();
  if(k==='title'||k==='note')b[k]=str(e.target.value,k==='title'?65:150);
  else if(t){if(k==='player'){assign(t,roster.find(p=>p.id===e.target.value));delete t.xiSlot;}else if(k==='keeper')t.keeper=e.target.value==='1';else if(k==='name'||k==='number'){t[k]=k==='number'?str(e.target.value,3).replace(/[^0-9]/g,''):str(e.target.value,40);if(k==='name'){t.playerId='';delete t.xiSlot}}}
  save();render()
 };

 host.oninput=e=>{
  const k=e.target.dataset.abpField;if(!['title','note','name','number'].includes(k))return;
  const t=token(),b=board();if(!e.target.dataset.editing){stash();e.target.dataset.editing='1'}
  if(k==='title'||k==='note'){b[k]=str(e.target.value,k==='title'?65:150);if(k==='title'){const tab=get('[data-abp="choose:'+b.id+'"]');if(tab)tab.textContent=b.title||'Sin título'}}
  else if(t){t[k]=k==='number'?str(e.target.value,3).replace(/[^0-9]/g,''):str(e.target.value,40);if(k==='name'){t.playerId='';delete t.xiSlot}}
  save();refresh();
 };
 host.onkeydown=e=>{
  if(e.key==='Escape'){if(full){full=false;host.classList.remove('abp-full');render()}else if(selectedMark>=0){selectedMark=-1;mode='select';render()}return}
  if(!e.target.matches('.abp-canvas')||!board().marks[selectedMark])return;
  if(['Delete','Backspace'].includes(e.key)){e.preventDefault();stash();board().marks.splice(selectedMark,1);selectedMark=-1;save();render();return}
  const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},d=directions[e.key];
  if(d){e.preventDefault();stash();const step=e.shiftKey?5:1;board().marks[selectedMark]=movedMark(board().marks[selectedMark],'body',d[0]*step,d[1]*step);save();refresh()}
 };
 save();render();return {snapshot:()=>payload(),destroy:()=>host.replaceChildren()};
}
function startBench(hosted){
 const el=document.getElementById('abp-data'),data=JSON.parse(el?.textContent||'{}'),seed=hosted?storageGet(SEED):null;
 const p=seed||data;mount(document.querySelector('#abp-bench'),{...p,bench:true,hosted,key:p.key||'banco-general'});
}
global.ARG_SETPIECES={syncPlanData,syncStoredPlans,mount,offlineHTML,startBench,template,collection,cleanBoard,cleanCollection,blankCopy,useXI,substitute,rosterClean,markHit,findMark,movedMark,hitToken};
})(globalThis);
