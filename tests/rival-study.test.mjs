import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../public/'+p,import.meta.url),'utf8');
const js=read('game.js'),data=read('rival-scout.js');
const part=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)+a.length));
const escape=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ctx=vm.createContext({window:{},document:{addEventListener(){}},escape,loc:s=>s,teams:{KOR:{name:'Corea del Sur'},JPN:{name:'Japón'}},rivalKit:op=>({field:op==='KOR'?'#dc344b':'#2456c5'}),sourceLink:(url,label)=>'<a href="'+escape(url)+'">'+escape(label)+'</a>',cancelAnimationFrame(){}});
vm.runInContext(read('reality.js'),ctx);
vm.runInContext(data,ctx);
vm.runInContext(read('position-data.js'),ctx);
vm.runInContext(read('rival-abp.js'),ctx);
vm.runInContext('const positionData=window.ARG_POSITION_DATA;',ctx);
vm.runInContext(part('function rivalDossier(op)',"if(typeof document!=='undefined')document.addEventListener('change',e=>{if(e.target.id==='rival-passer')"),ctx);
vm.runInContext(part('// Compact public scouting;',"document.addEventListener('change',e=>{if(e.target.id==='rival-match')"),ctx);
test('rival scouting folds by default and is concise with sourced set pieces before other observations',()=>{
 for(const [op,r] of Object.entries(ctx.window.ARG_RIVAL_SCOUT)){
  assert(r.brief.length>=3&&r.brief.length<=4);
  assert(r.brief.every(a=>a.url.startsWith('https://')&&a.text.length<240&&!a.idea));
  assert(r.setpiece.plays.every(a=>(a.url?.startsWith('https://')||a.label.startsWith('Moriyasu · muestra Wyscout p.19'))&&a.steps.length===3));
  const html=ctx.rivalAnalysisSection(op);assert.match(html,/^<section[^>]+><button[^>]+data-action="rivalabp:/);assert.match(html,/aria-expanded="false"/);assert.match(html,/data-rival-abp-panel hidden/);assert(html.indexOf('Balón parado')<html.indexOf('Claves de juego'));assert.doesNotMatch(html,/Propuesta Argentina|Añadir idea a mi plan/);
 }
 const kor=ctx.rivalAnalysisSection('KOR');assert.match(kor,/Lanzadores · córners y tiros libres/);assert.match(kor,/Rematadores y cabeceadores documentados/);assert.match(kor,/Al Amri/);assert.match(kor,/data-action="rivalabpplay:KOR:kor-sau-corner"/);
 assert.match(ctx.rivalAnalysisSection('JPN'),/Córners · 13/);
 assert.match(ctx.rivalAnalysisSection('NEW'),/Todavía no hay acciones documentadas/);
});
test('playbacks have an honest sequence even when coordinates are not available',()=>{
 const kor=ctx.window.ARG_RIVAL_SCOUT.KOR.setpiece, japan=ctx.window.ARG_RIVAL_SCOUT.JPN.setpiece;
 assert.equal(kor.plays.filter(p=>p.title.includes('Son')&&p.outcome==='Gol').length,2);
 assert(kor.plays.some(p=>p.scene==='sequence'&&p.outcome==='Anulado'));
 for(const [op,plays] of [['KOR',kor.plays],['JPN',japan.plays]])for(const p of plays){
  const html=ctx.rivalPlayStage(op,p);
  assert.match(html,/Reproducir/);assert.match(html,/Reiniciar/);
  assert.equal((html.match(/class="sp-step(?: |")/g)||[]).length,3);
  const g=ctx.rivalPlayGeometry(p);
  if(p.scene==='sequence'){assert.equal(g,null);assert.match(html,/Sin datos suficientes/);assert.doesNotMatch(html,/class="sp-pitch"/)}
  else {assert.match(html,/sin coordenadas/);assert(g.ball.every(x=>x.every(v=>v>=0&&v<=100)));assert.deepEqual(Array.from(ctx.spPosition(g.ball,0)),Array.from(g.ball[0]));assert.deepEqual(Array.from(ctx.spPosition(g.ball,1)),Array.from(g.ball.at(-1)))}
 }
});
test('public chat is collapsed, keeps room specific draft and escapes public messages',()=>{
 const c=vm.createContext({state:{manager:'Seleccionador'},window:{},document:{addEventListener(){}},escape,btn:(label,action)=>'<button data-action="'+action+'">'+label+'</button>',rivalChatOpen:new Set(),setInterval(){}});
 vm.runInContext(part('const chatState=','/* Real-world workbench:'),c);
 const kor=c.chatRoom('KOR'),jpn=c.chatRoom('JPN');kor.text='Comentario <privado>';assert.equal(jpn.text,'');
 const html=c.rivalChatSection('KOR');assert.match(html,/data-room="KOR"/);assert.match(html,/Chat público/);assert.match(html,/Comentario &lt;privado&gt;/);assert.doesNotMatch(html,/ open>/);
 const a={id:'1',text:'<script>alert(1)</script>',author:'<b>',at:1};assert.match(c.chatBubble(a),/&lt;script&gt;/);assert.doesNotMatch(c.chatBubble(a),/<script>/);
});

test('explicit set-piece disclosure opens, persists in render, closes, and handles a top shortcut',()=>{
 const panel={hidden:true},symbol={textContent:'+'};
 const button={value:'false',setAttribute(k,v){this.value=v},querySelector(){return symbol}};
 let scrolls=0;
 const root={dataset:{op:'KOR'},querySelector(q){return q.includes('data-rival-abp-panel')?panel:button},scrollIntoView(){scrolls++}};
 ctx.document.getElementById=()=>root;
 ctx.toggleRivalAbp('KOR');assert.equal(panel.hidden,false);assert.equal(button.value,'true');assert.equal(symbol.textContent,'−');assert.equal(scrolls,1);assert.match(ctx.rivalAnalysisSection('KOR'),/aria-expanded="true"/);assert.doesNotMatch(ctx.rivalAnalysisSection('KOR'),/data-rival-abp-panel hidden/);
 ctx.toggleRivalAbp('KOR');assert.equal(panel.hidden,true);assert.equal(button.value,'false');
 ctx.toggleRivalAbp('KOR',true);ctx.toggleRivalAbp('KOR',true);assert.equal(panel.hidden,false);assert.equal(scrolls,3);
 ctx.toggleRivalAbp('JPN');assert.equal(panel.hidden,false);
 ctx.toggleRivalAbp('KOR');assert.equal(panel.hidden,true);
 assert.match(js,/case 'rivalabp':toggleRivalAbp\(b\)/);assert.match(js,/case 'rivalabpplay':selectRivalAbpPlay\(b,c\)/);
});

test('The same tactical map renders and changes tabs for every rival',()=>{
 const h=ctx.rivalAbpMapView('KOR');assert.match(h,/abp-atlas-field/);assert.match(h,/Son Heung-min/);assert.match(h,/Desde la derecha/);assert.match(h,/Kim Min-jae/);assert.match(h,/data-action="rivalabpmap:KOR:free"/);
 const j=ctx.rivalAbpMapView('JPN');assert.match(j,/Junya Ito/);assert.match(j,/Koki Ogawa/);assert.match(j,/abp-atlas-player head/);
 const box={outerHTML:''};ctx.document.getElementById=()=>({dataset:{op:'JPN'},querySelector:()=>box});ctx.selectRivalAbpMap('JPN','free');assert.match(box.outerHTML,/Shio Fukuda/);assert.match(box.outerHTML,/rivalabpmap:JPN:free" aria-pressed="true"/);
});
