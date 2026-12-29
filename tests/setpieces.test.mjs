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
 assert.match(game,/id="arg-setpieces-detail"/);assert.match(game,/ARG_SETPIECES\.mount/);assert.match(index,/src="setpieces.js(?:\?v=cf68)?"/);assert.match(sw,/c\.match\(PAGE\)/);assert.match(sw,/u\.pathname!==PAGE/);assert.match(sw,/PAGE='\/banco'/);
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

test('all ten sheets and every saved fixture follow XI substitutions without moving any drawing or ficha',()=>{
 const roster=Array.from({length:14},(_,i)=>({id:'p'+i,name:'Jugador '+i,number:String(i+1),keeper:i===0||i===13}));
 const original=roster.slice(0,11).map(p=>p.id);
 const data={boards:sp.collection(),roster,xi:original,active:'test',color:'#aa1111'};
 for(const b of data.boards){sp.useXI(b,roster,original);b.note='Consigna';b.tokens[0].x=25.5;b.marks[0].to.x=31.7}
 const shape=d=>d.boards.map(b=>({id:b.id,note:b.note,title:b.title,category:b.category,blank:b.blank,marks:b.marks,tokens:b.tokens.map(t=>({id:t.id,x:t.x,y:t.y,kind:t.kind,side:t.side,keeper:t.keeper}))}));
 const geometry=JSON.stringify(shape(data));
 const positions=data.boards.map(b=>b.tokens.find(t=>t.playerId==='p7')?.id);
 assert(sp.syncPlanData(data,roster,original));
 const xi=original.slice();xi[7]='p11';
 assert(sp.syncPlanData(data,roster,xi));
 data.boards.forEach((b,i)=>{assert(!b.tokens.some(t=>t.playerId==='p7'));assert.equal(b.tokens.find(t=>t.id===positions[i]).playerId,'p11');});
 assert.equal(JSON.stringify(shape(data)),geometry);
 // Remove from the squad, leave an empty shirt, then fill the same tactical place.
 xi[7]=null;const reduced=roster.filter(p=>p.id!=='p11');
 sp.syncPlanData(data,reduced,xi);assert(data.boards.every(b=>!b.tokens.some(t=>t.playerId==='p11')));
 xi[7]='p12';sp.syncPlanData(data,reduced,xi);
 data.boards.forEach((b,i)=>{assert.equal(b.tokens.find(t=>t.id===positions[i]).playerId,'p12');assert.equal(new Set(b.tokens.filter(t=>t.side==='arg'&&t.playerId).map(t=>t.playerId)).size,b.tokens.filter(t=>t.side==='arg'&&t.playerId).length)});
 // Reordering an unchanged XI does not move the aerial or delivery responsibilities.
 [xi[5],xi[7]]=[xi[7],xi[5]];
 sp.syncPlanData(data,reduced,xi);data.boards.forEach((b,i)=>assert.equal(b.tokens.find(t=>t.id===positions[i]).playerId,'p12'));
 const renamed=reduced.map(p=>p.id==='p12'?{...p,name:'Nuevo nombre',number:'77'}:p);
 sp.syncPlanData(data,renamed,xi);data.boards.forEach((b,i)=>assert.equal(b.tokens.find(t=>t.id===positions[i]).number,'77'));
 assert.equal(JSON.stringify(shape(data)),geometry);
 assert.equal(data.active,'test');assert.equal(data.color,'#aa1111');
 assert(!sp.syncPlanData(data,renamed,xi));
});
test('stored plan migration updates every fixture but independent offline bank is not altered',()=>{
 const r=Array.from({length:12},(_,i)=>({id:'p'+i,name:'Jugador '+i,number:String(i+1),keeper:i===0}));
 const old=r.slice(0,11).map(p=>p.id),next=old.slice();next[1]='p11';
 const boards=sp.collection();boards.forEach(b=>sp.useXI(b,r,old));
 const data=JSON.stringify({boards,roster:r,xi:old});
 const prefix='arg2030-setpieces-v1:',values=new Map([[prefix+'korea:plan',data],[prefix+'japan:plan',data],[prefix+'bench:bench',data],['unrelated',data]]);
 const context=vm.createContext({localStorage:{get length(){return values.size},key:i=>Array.from(values.keys())[i],getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}});
 vm.runInContext(fs.readFileSync('public/setpieces.js','utf8'),context);
 assert.equal(context.ARG_SETPIECES.syncStoredPlans(r,next),2);
 for(const k of ['korea:plan','japan:plan']){const d=JSON.parse(values.get(prefix+k));assert.equal(d.xi[1],'p11');assert(!d.boards.some(b=>b.tokens.some(t=>t.playerId==='p1')))}
 assert.equal(values.get(prefix+'bench:bench'),data);assert.equal(values.get('unrelated'),data);
});
test('a short custom play keeps its vacated tactical role for the eventual starting replacement',()=>{
 const roster=Array.from({length:12},(_,i)=>({id:'p'+i,name:'Jugador '+i,number:String(i+1),keeper:i===0}));
 const xi=roster.slice(0,11).map(p=>p.id);
 const b=sp.template('Frontal');sp.useXI(b,roster,xi);b.tokens=b.tokens.filter(t=>t.side!=='arg'||t.playerId==='p6');
 const data={boards:[b],roster,xi:xi.slice()};sp.syncPlanData(data,roster,xi);
 xi[6]=null;sp.syncPlanData(data,roster,xi);
 const t=b.tokens.find(t=>t.side==='arg');assert.equal(t.playerId,'');assert.equal(t.xiSlot,6);
 xi[6]='p11';sp.syncPlanData(data,roster,xi);assert.equal(t.playerId,'p11');
});
