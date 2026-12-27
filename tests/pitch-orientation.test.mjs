import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
const plain=v=>JSON.parse(JSON.stringify(v));
const ctx=vm.createContext({storage:(_k,d)=>d,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),roundedBoardPoint:p=>p,btn:(label,action,cls,extra)=>'<button data-action="'+action+'" '+extra+'>'+label+'</button>'});
vm.runInContext([part('let planPitchHorizontal=','function boardMarksHTML('),part('function arrowPoint(','function startBoardArrow('),part('function boardViewControls(','function tacticsView(')].join('\n'),ctx);
test('horizontal view maps both goals, every point and marker metadata; inverse preserves canonical positions',()=>{
 const p={x:50,y:91,keeper:true};assert.deepEqual(plain(ctx.boardViewPoint(p,true)),{x:9,y:50,keeper:true});
 assert.deepEqual(plain(ctx.boardViewPoint({x:50,y:9},true)),{x:91,y:50});
 assert.deepEqual(plain(ctx.boardCanonicalPoint(ctx.boardViewPoint(p,true),true)),p);
 assert.deepEqual(plain(ctx.boardViewPoint(p,false)),p);
 assert.deepEqual(plain(p),{x:50,y:91,keeper:true});
 assert.equal(ctx.boardViewPoint(null,true),null);
});
test('mouse/touch coordinates and keyboard directions use the visible axes on both views',()=>{
 const event={clientX:800,clientY:100},rect={left:0,top:0,width:1000,height:500};
 assert.deepEqual(plain(ctx.arrowPoint(event,rect,true)),{x:20,y:20});
 assert.deepEqual(plain(ctx.arrowPoint(event,rect,false)),{x:80,y:20});
 const p={x:25,y:65};
 const next=ctx.boardKeyMove(p,'ArrowRight',5,true);
 assert.deepEqual(plain(next),{x:40,y:25});assert.deepEqual(plain(ctx.boardCanonicalPoint(next,true)),{x:25,y:60});
 const down=ctx.boardKeyMove(p,'ArrowDown',5,true);assert.deepEqual(plain(ctx.boardCanonicalPoint(down,true)),{x:30,y:65});
});
test('both view buttons remain available and the selected one is accessible',()=>{
 let html=ctx.boardViewControls();
 assert.match(html,/boardview:horizontal" aria-pressed="false">Cancha horizontal/);
 assert.match(html,/boardview:vertical" aria-pressed="true">Cancha vertical/);
 vm.runInContext('planPitchHorizontal=true',ctx);
 html=ctx.boardViewControls();assert.match(html,/boardview:horizontal" aria-pressed="true">Cancha horizontal/);
 assert.match(html,/boardview:vertical" aria-pressed="false">Cancha vertical/);
});
