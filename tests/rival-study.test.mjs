import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../public/'+p,import.meta.url),'utf8');
const js=read('game.js'),data=read('rival-scout.js');
const part=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)+a.length));
const escape=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ctx=vm.createContext({window:{},document:{addEventListener(){}},escape,rivalKit:op=>({field:op==='KOR'?'#dc344b':'#2456c5'}),sourceLink:(url,label)=>'<a href="'+escape(url)+'">'+escape(label)+'</a>',cancelAnimationFrame(){}});
vm.runInContext(read('reality.js'),ctx);
vm.runInContext(data,ctx);
vm.runInContext(read('position-data.js'),ctx);
vm.runInContext('const positionData=window.ARG_POSITION_DATA;',ctx);
vm.runInContext(part('function rivalDossier(op)',"if(typeof document!=='undefined')document.addEventListener('change',e=>{if(e.target.id==='rival-passer')"),ctx);
vm.runInContext(part('// Compact public scouting;',"document.addEventListener('change',e=>{if(e.target.id==='rival-match')"),ctx);
test('rival scouting folds by default and is concise with sourced set pieces before other observations',()=>{
 for(const [op,r] of Object.entries(ctx.window.ARG_RIVAL_SCOUT)){
  assert(r.brief.length>=3&&r.brief.length<=4);
  assert(r.brief.every(a=>a.url.startsWith('https://')&&a.text.length<240&&!a.idea));
  assert(r.setpiece.plays.every(a=>(a.url?.startsWith('https://')||a.label.startsWith('Moriyasu · muestra Wyscout p.19'))&&a.steps.length===3));
  const html=ctx.rivalAnalysisSection(op);assert.match(html,/^<details[^>]+><summary>Balón parado<\/summary>/);assert.doesNotMatch(html,/ open>/);assert(html.indexOf('Balón parado')<html.indexOf('Claves de juego'));assert.doesNotMatch(html,/Propuesta Argentina|Añadir idea a mi plan/);
 }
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
