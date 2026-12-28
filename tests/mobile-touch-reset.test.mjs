import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import '../public/setpieces.js';
const src=fs.readFileSync('public/game.js','utf8');
const slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
test('touch hit assistance selects the nearest token without grabbing from a distance or changing mouse input',()=>{
 const ctx=vm.createContext({});vm.runInContext(slice('function nearestTouchToken(', 'function fieldPoint('),ctx);
 const item=(x,y)=>({getBoundingClientRect:()=>({left:x-8,top:y-8,width:16,height:16})});
 const a=item(50,50),b=item(85,50),field={querySelectorAll:()=>[a,b]};
 assert.equal(ctx.nearestTouchToken({pointerType:'touch',clientX:67,clientY:50},field,'button'),a);
 assert.equal(ctx.nearestTouchToken({pointerType:'touch',clientX:78,clientY:50},field,'button'),b);
 assert.equal(ctx.nearestTouchToken({pointerType:'touch',clientX:120,clientY:60},field,'button'),null);
 assert.equal(ctx.nearestTouchToken({pointerType:'mouse',clientX:50,clientY:50},field,'button'),null);
});
test('ABP phone hit testing distinguishes shirts, a nearby ball, and blank space',()=>{
 const {hitToken}=globalThis.ARG_SETPIECES;
 const a={id:'a',kind:'shirt',name:'A',x:35,y:50},b={id:'b',kind:'shirt',name:'B',x:48,y:50},ball={kind:'ball',x:41,y:55};
 assert.equal(hitToken([a,b,ball],{x:33,y:55},350,250,true),a);
 assert.equal(hitToken([a,b,ball],{x:41,y:55},350,250,true),ball);
 assert.equal(hitToken([a,b,ball],{x:49,y:52},350,250,true),b);
 assert.equal(hitToken([a,b,ball],{x:90,y:90},350,250,true),undefined);
});
test('touch selection fills the exact empty slot, swaps starters and leaves live simulation alone',()=>{
 const phases=['attack','defense','press','build'],state={squad:['a','b','c','d'],lineup:['a','b',null,...Array(8).fill(null)],match:{lineup:['a','b']}};
 const boards=Object.fromEntries(phases.map((k,i)=>[k,{a:{x:10+i,y:21},b:{x:40+i,y:32}}]));
 let saves=0;
 const ctx=vm.createContext({state,phases,boardsFor:()=>boards,boardPoint:(k,i,id,b)=>b[k][id]||{x:60+i,y:50},player:id=>state.squad.includes(id),keepSimulationXI(){},lineupPending:'',save(){saves++},closeModal(){},render(){}});
 vm.runInContext(slice('function setPitchSlot(', 'function duplicateNumbers('),ctx);
 assert(ctx.setPitchSlot(4,'c'));assert.equal(state.lineup[4],'c');assert.equal(state.lineup[2],null);
 assert(ctx.setPitchSlot(1,'a'));assert.equal(state.lineup[1],'a');assert.equal(state.lineup[0],'b');
 for(const [i,k] of phases.entries()){assert.deepEqual({...boards[k].a},{x:40+i,y:32});assert.deepEqual({...boards[k].b},{x:10+i,y:21})}
 assert(ctx.setPitchSlot(1,'d'));assert.equal(state.lineup[1],'d');assert.equal(new Set(state.lineup.filter(Boolean)).size,3);
 assert.deepEqual(state.match.lineup,['a','b']);assert.equal(saves,3);
});
test('restart returns to first match and preserves tactical data, roster and training',()=>{
 const old={cycle:0,fixtures:[{op:'KOR'},{op:'JPN'}],records:[{op:'KOR',gf:2}],history:[],squad:['a'],lineup:['a'],squadPositions:{a:{x:20,y:30}},boards:{k:1},trainings:[{id:'x'}],match:{minute:90},playerData:{a:{caps:3}},morale:91,stageDone:true,done:true};
 const initial={fixtures:[{op:'KOR'}],morale:82,playerData:{a:{caps:0}}};
 const ctx=vm.createContext({});vm.runInContext(slice('function restartSimulationState(', 'function resetSimulationModal('),ctx);
 const next=ctx.restartSimulationState(old,initial);
 assert.equal(next.match,null);assert.equal(next.records.length,0);assert.equal(next.fixtures[0].op,'KOR');assert.equal(next.cycle,0);assert.equal(next.morale,82);assert.equal(next.playerData.a.caps,0);
 for(const k of ['squad','lineup','boards','trainings','squadPositions','fixtures'])assert.equal(next[k],old[k]);
 assert.equal(ctx.restartSimulationState({...old,cycle:2},initial).fixtures,initial.fixtures);
 assert.match(src,/case 'restartsimconfirm':resetSimulationModal/);assert.match(src,/btn\('Volver al inicio','restartsimconfirm'/);
});
