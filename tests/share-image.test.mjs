import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../public/share-image.js',import.meta.url),'utf8');
function setup(navigator={}){
 let clicks=0;const notices=[];
 const anchor={click(){clicks++},remove(){}};
 const ctx=vm.createContext({window:{},navigator,File,atob,Uint8Array,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},document:{createElement:()=>anchor,body:{appendChild(){}}},setTimeout:()=>{}});
 vm.runInContext(source,ctx);
 const canvas={toDataURL:(type,q)=>'data:image/jpeg;base64,/9j/2Q=='};
 return {api:ctx.window.ARG_IMAGE_EXPORT,canvas,notices,clicks:()=>clicks,notify:s=>notices.push(s)};
}
test('image sharing sends a real JPG file in the native share sheet, not a link or message',async()=>{
 let shared;
 const s=setup({canShare:({files})=>files[0] instanceof File,share:async data=>{shared=data}});
 assert.equal(await s.api.deliver(s.canvas,'convocatoria.jpg',true,s.notify),'shared');
 assert.equal(shared.files[0].name,'convocatoria.jpg');
 assert.equal(shared.files[0].type,'image/jpeg');
 assert.equal(shared.text,undefined);
 assert.equal(s.clicks(),0);
});
test('desktop fallback downloads in one click and share cancellation does not download',async()=>{
 const s=setup();assert.equal(await s.api.deliver(s.canvas,'plan.jpg',true,s.notify),'downloaded');
 assert.equal(s.clicks(),1);assert.match(s.notices[0],/WhatsApp/);
 assert.equal(await s.api.deliver(s.canvas,'plan.jpg',false,s.notify),'downloaded');
 assert.equal(s.clicks(),2);
 const cancelled=setup({canShare:()=>true,share:async()=>{throw Object.assign(new Error(),{name:'AbortError'})}});
 assert.equal(await cancelled.api.deliver(cancelled.canvas,'plan.jpg',true,cancelled.notify),'cancelled');
 assert.equal(cancelled.clicks(),0);
 const rejected=setup({canShare:()=>true,share:async()=>{throw Error('permission')}});
 assert.equal(await rejected.api.deliver(rejected.canvas,'plan.jpg',true,rejected.notify),'downloaded');
 assert.equal(rejected.clicks(),1);
});
test('export layout distinguishes entire squad and one or two vertical tactical boards; labels stay inside the field',()=>{
 const {api}=setup(),b={x:24,y:108,w:400,h:400};
 const labels=api.labelLayout([{id:'a',cx:30,cy:110,tw:110,th:25,r:12},{id:'b',cx:30,cy:110,tw:110,th:25,r:12}],b,[{x:20,y:100,w:24,h:24}]);
 assert.equal(labels.length,2);assert.notDeepEqual([labels[0].x,labels[0].y],[labels[1].x,labels[1].y]);
 for(const q of labels){assert(q.x>=b.x&&q.y>=b.y&&q.x+q.w<=b.x+b.w&&q.y+q.h<=b.y+b.h)}
 assert.equal(api.layout({kind:'squad',boards:[{}]}).boards.length,1);
 assert.equal(api.layout({kind:'attack',boards:[{}]}).boards.length,1);
 assert.equal(api.layout({kind:'plan',boards:[{},{}]}).boards.length,2);
 const quad=api.layout({kind:'plan',boards:[{},{},{},{}]});assert.equal(quad.boards.length,4);assert.ok(quad.boards.every(b=>b.x+b.w<=quad.width&&b.y+b.h<=quad.height));assert.ok(quad.boards[2].y>quad.boards[0].y+quad.boards[0].h);
});
test('export snapshot keeps exact player coordinates, rival markers, ball, arrows and numbers without internal notes',()=>{
 const game=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
 const code=game.slice(game.indexOf('const rivalKitPrimary='),game.indexOf('const catalanStages='))+'\n'+game.slice(game.indexOf('let planPitchHorizontal='),game.indexOf('function boardMarksHTML('))+'\n'+game.slice(game.indexOf('function imageSnapshot('),game.indexOf('function exportTacticalImage('));
 const people={p:{id:'p',name:'Jugador',group:'M'},q:{id:'q',name:'Arquero',group:'GK'}};
 const points={p:{x:31,y:42},q:{x:8,y:48}};
 const attack={p:{x:70,y:20},q:{x:50,y:90}},defense={p:{x:35,y:60},q:{x:50,y:90}};
 const marks={attack:{arrows:[{from:{x:30,y:20},to:{x:65,y:32}}],ball:{x:68,y:28}},defense:{arrows:[],ball:null}};
 const press={p:{x:50,y:41},q:{x:50,y:90}},build={p:{x:25,y:64},q:{x:50,y:90}};marks.press={arrows:[],ball:{x:50,y:12}};marks.build={arrows:[],ball:{x:50,y:86}};const rivals={attack:[{x:50,y:10,keeper:true}],defense:[],press:[{x:50,y:8,keeper:true}],build:[{x:49,y:76}]};
 const ctx=vm.createContext({storage:(_k,d)=>d,state:{manager:'Seleccionador',squad:['p','q'],squadLinks:[['p','q']],lineup:['p','q',null],notes:['no exportar']},player:id=>people[id],squadPositions:()=>points,mapName:p=>p.name,displayShort:p=>p.name,cleanLinks:x=>x,planContext:()=>({op:'KOR'}),teams:{KOR:{name:'Corea del Sur'}},loc:x=>x,boardsFor:()=>({attack,defense,press,build,annotations:marks,rivals}),cleanBoardAnnotations:x=>x,cleanRivals:x=>x,phases:['attack','defense','press','build'],phaseName:{attack:'Con balón',defense:'Sin balón',press:'Presión vs Salida rival',build:'Salida nuestra vs Presión'},boardPoint:(phase,i,id,board)=>board[phase][id],shirtNumber:id=>id==='p'?8:23,nextLabel:()=> '25/03/2027'});
 vm.runInContext(code,ctx);
 const roster=ctx.imageSnapshot('squad');assert.equal(roster.boards[0].players[0].x,31);
 assert.equal(roster.boards[0].players[1].keeper,true);assert(!JSON.stringify(roster).includes('no exportar'));
 const plan=ctx.imageSnapshot('plan');
 assert.equal(plan.boards.length,4);assert.ok(plan.boards.every(b=>b.rivalKit.field==='#dc344b'&&b.rivalKit.keeper==='#f5c64b'));assert.equal(plan.boards[0].players[0].x,70);assert.equal(plan.boards[1].players[0].x,35);
 assert.equal(plan.boards[0].players[0].number,8);assert.equal(plan.boards[0].rivals[0].keeper,true);
 assert.equal(plan.boards[0].ball.x,68);assert.equal(plan.boards[0].arrows[0].to.y,32);
 assert.equal(ctx.imageSnapshot('defense').boards.length,1);assert.equal(ctx.imageSnapshot('press').boards[0].ball.y,12);assert.equal(ctx.imageSnapshot('build').boards[0].players[0].x,25);assert(!JSON.stringify(plan).includes('no exportar'));
 vm.runInContext('planPitchHorizontal=true',ctx);
 const rotated=ctx.imageSnapshot('plan'),board=rotated.boards[0];
 assert.ok(rotated.boards.every(b=>b.horizontal));
 assert.deepEqual([board.players[0].x,board.players[0].y,board.players[0].number],[80,70,8]);
 assert.deepEqual([board.rivals[0].x,board.rivals[0].y,board.rivals[0].keeper],[90,50,true]);
 assert.deepEqual([board.ball.x,board.ball.y],[72,68]);assert.deepEqual([board.arrows[0].to.x,board.arrows[0].to.y],[68,65]);
 assert.deepEqual([attack.p.x,attack.p.y],[70,20]);assert.equal(ctx.imageSnapshot('squad').boards[0].players[0].x,31);
 const {api}=setup();const grid=api.layout(rotated);assert.equal(grid.boards.length,4);
 for(const b of grid.boards){assert.ok(Math.abs(b.w/b.h-105/68)<.001);assert.ok(b.y+b.h<=grid.height);}
 const single=api.layout(ctx.imageSnapshot('attack'));assert.equal(single.boards.length,1);assert.ok(Math.abs(single.boards[0].w/single.boards[0].h-105/68)<.001);
 vm.runInContext('planPitchHorizontal=false',ctx);assert.deepEqual([ctx.imageSnapshot('attack').boards[0].players[0].x,ctx.imageSnapshot('attack').boards[0].players[0].y],[70,20]);
});
test('offline sharing saves a real image without invoking the native share sheet; reconnect shares the same JPEG',async()=>{
 let shares=0;const nav={onLine:false,canShare:()=>true,share:async()=>{shares++}};
 const s=setup(nav);
 for(const name of ['convocatoria.jpg','plan.jpg','entrenamiento.jpg']){
  assert.equal(await s.api.deliver(s.canvas,name,true,s.notify),'downloaded');
 }
 assert.equal(shares,0);assert.equal(s.clicks(),3);assert.match(s.notices[0],/recuperes la conexión/);
 nav.onLine=true;
 for(const name of ['convocatoria.jpg','plan.jpg','entrenamiento.jpg'])assert.equal(await s.api.deliver(s.canvas,name,true,s.notify),'shared');
 assert.equal(shares,3);assert.equal(s.clicks(),3);
});
