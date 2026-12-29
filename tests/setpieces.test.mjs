import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import '../public/setpieces.js';
const sp=globalThis.ARG_SETPIECES;
test('ten editable set-piece templates, separately attack and defense; no actual tactical signals by default',()=>{
 const boards=sp.collection();assert.equal(boards.length,10);assert.equal(new Set(boards.map(b=>b.title)).size,10);
 assert(boards.some(b=>b.title==='Barrera'));assert(boards.some(b=>b.title==='Cajón contra'));
 for(const b of boards){assert.equal(b.note,'');assert(b.tokens.some(t=>t.kind==='ball'));assert(b.marks.length>0);assert(b.tokens.every(t=>!t.name&&!t.number));}
});
test('XI assignment respects goalkeeper and does not repeat ids; blank bench copy drops names and preserves positions and marks',()=>{
 const roster=Array.from({length:11},(_,i)=>({id:'p'+i,name:'Player '+i,number:String(i+1),keeper:i===0})),xi=roster.map(p=>p.id);
 const board=sp.template('Barrera');sp.useXI(board,roster,xi);
 const arg=board.tokens.filter(t=>t.side==='arg');assert.equal(new Set(arg.map(t=>t.playerId)).size,11);assert.equal(arg.find(t=>t.keeper).playerId,'p0');
 const [white]=sp.blankCopy([board]);assert(white.blank);assert(white.tokens.every(t=>!t.name&&!t.number&&!t.playerId));assert.deepEqual(white.marks,board.marks);assert.deepEqual(white.tokens.map(t=>[t.x,t.y]),board.tokens.map(t=>[t.x,t.y]));
 sp.substitute([board],'p0',{id:'other',name:'Other',number:'22',keeper:true});assert.equal(board.tokens.find(t=>t.keeper&&t.side==='arg').playerId,'other');
});
test('offline app includes its entire editor with no external script references and embeds data safely',()=>{
 const boards=sp.collection(true);boards[0].note='</script><script>alert(1)</script>';
 const html=sp.offlineHTML({boards});
 assert.doesNotMatch(html,/<script\s+src=/);assert.match(html,/Argentina 2030 · Banco/);
 const match=html.match(/<script type="application\/json" id="abp-data">([\s\S]*?)<\/script><script>([\s\S]*?)<\/script><\/body>/);
 assert(match);assert.equal(JSON.parse(match[1]).boards[0].note,boards[0].note);assert.doesNotThrow(()=>new vm.Script(match[2]));
 assert.match(html,/@page\{size:A4 landscape/);
});
test('standalone hosted route, explicit offline cache, and plan disclosure integration',()=>{
 const game=fs.readFileSync('public/game.js','utf8'),index=fs.readFileSync('public/index.html','utf8'),sw=fs.readFileSync('public/banco-sw.js','utf8');
 assert.match(game,/id="arg-setpieces-detail"/);assert.match(game,/ARG_SETPIECES\.mount/);assert.match(index,/src="setpieces.js"/);assert.match(sw,/c\.match\(PAGE\)/);assert.match(sw,/u\.pathname!==PAGE/);assert.match(sw,/PAGE='\/banco'/);
 assert.match(fs.readFileSync('public/setpieces.js','utf8'),/scope:'\/banco'/);
});
test('downloadable full app embeds scripts without replacement-string corruption',()=>{
 if(!fs.existsSync('public/Argentina-2030.html'))execFileSync(process.execPath,['scripts/build.mjs']);
 const h=fs.readFileSync('public/Argentina-2030.html','utf8'),scripts=[...h.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g)];
 const index=fs.readFileSync('public/index.html','utf8'),expected=[...index.matchAll(/<script src="[^"]+"><\/script>/g)].length;
 assert.equal(scripts.length,expected);assert.doesNotMatch(h,/<script src=/);assert.match(h,/ARG_ABP_STATIC/);assert.match(h,/Patrones de córner · Corea del Sur/);assert.match(h,/ARG_POSITION_DATA\.argentinaReportPages/);for(const m of scripts)assert.doesNotThrow(()=>new vm.Script(m[1]));
});
test('all marks can be selected and translated without changing their shape, even at the pitch edge',()=>{
 for(const b of sp.collection()){
  for(const m of b.marks){
   const mid={x:(m.from.x+m.to.x)/2,y:(m.from.y+m.to.y)/2};
   const p=m.kind==='zone'?{x:mid.x,y:m.from.y}:mid;
   assert.equal(sp.markHit(m,p,700,500,4)?.part,'body');
   assert.equal(sp.markHit(m,m.from,350,250,18)?.part,'from');
   const q=sp.movedMark(m,'body',500,-500);
   assert.ok(q.from.x<=97&&q.to.x<=97&&q.from.y>=9&&q.to.y>=9);
   assert.ok(Math.abs((q.to.x-q.from.x)-(m.to.x-m.from.x))<1e-8);
   assert.ok(Math.abs((q.to.y-q.from.y)-(m.to.y-m.from.y))<1e-8);
  }
 }
});
test('arrow endpoints can be moved independently and selected handles have priority over overlapping marks',()=>{
 const pass={kind:'pass',from:{x:10,y:80},to:{x:60,y:55}};
 const run={kind:'run',from:{x:60,y:55},to:{x:80,y:35}};
 const q=sp.movedMark(pass,'to',7,-12);
 assert.deepEqual(q.from,pass.from);assert.deepEqual(q.to,{x:67,y:43});
 assert.deepEqual(pass.to,{x:60,y:55});
 assert.equal(sp.findMark([pass,run],pass.to,350,250,16,0,true).index,0);
 assert.equal(sp.findMark([pass,run],pass.to,350,250,16,0,true).part,'to');
 assert.equal(sp.findMark([pass,run],{x:35,y:67.5},700,500,8).index,0);
 assert.equal(sp.markHit(pass,{x:15,y:20},700,500,10),null);
});
test('offline and online editors provide arrow editing, individual removal and reversal',()=>{
 const html=sp.offlineHTML({boards:sp.collection(true)});
 assert.match(html,/Editar flechas/);assert.match(html,/Quitar trazo/);
 assert.match(html,/Invertir sentido/);assert.match(html,/movedMark\(g\.orig,g\.part/);
});
test('ball tool is visible above every pitch, including the offline bench and a new worksheet',()=>{
 const html=sp.offlineHTML({boards:sp.collection(true)});
 assert.match(html,/Seleccionar o agregar pelota/);
 assert.match(html,/action==='ball-tool'/);
 assert.match(html,/tokens:\[ballToken\(50,45\)\]/);
 assert.match(html,/tokens\.filter\(t=>t\.kind==='ball'\)/);
});
