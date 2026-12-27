import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const roster=Array.from({length:25},(_,i)=>({id:'p'+i,name:'Jugador '+(i+1),group:i===0?'GK':'DEF'}));
const ids=roster.map(p=>p.id);
function setup(lineup=ids.slice(0,11),match=null){
 const state={squad:ids,lineup:Array.from({length:11},(_,i)=>lineup[i]||null),match};
 const phases=['attack','defense','press','build'];
 const boards=Object.fromEntries(phases.map((p,i)=>[p,{p0:{x:12+i,y:50},p1:{x:32+i,y:22}}]));
 const ctx=vm.createContext({state,phases,boardsFor:()=>boards,boardPoint:(k,i,id)=>boards[k][id]||{x:30+i,y:40},validPoint:p=>!!p,specialPhase:p=>["press","build"].includes(p),squadPositions:()=>({}),clamp:(v,a,b)=>Math.max(a,Math.min(v,b)),roundedBoardPoint:p=>p,player:id=>roster.find(p=>p.id===id),duplicateNumbers:()=>[],escape:s=>String(s),btn:(label,action,cls,extra='')=>'<button class="'+cls+'" data-action="'+action+'" '+extra+'>'+label+'</button>',save(){},render(){}});
 vm.runInContext(source.slice(source.indexOf("let lineupPending=''"),source.indexOf("document.addEventListener('pointerdown',e=>{",source.indexOf('function lineupPicker()'))),ctx);
 return {ctx,state,boards};
}
test('starting XI and bench have distinct headings, exact counts and readable names, no duplicate players',()=>{
 const {ctx}=setup();
 const html=ctx.lineupPicker(),start=html.indexOf('Titulares'),bench=html.indexOf('Suplentes');
 assert.ok(start>=0&&bench>start);
 assert.match(html,/Titulares <span class="lineup-section-count">11\/11/);
 assert.match(html,/Suplentes <span class="lineup-section-count">14/);
 assert.equal((html.match(/data-action="lineuptoggle:/g)||[]).length,25);
 assert.match(html,/Jugador 1<\/span>/);
 assert.match(html,/Jugador 25<\/span>/);
 assert.match(html,/↑ Suplente y después ↓ titular/);
});
test('selecting a bench player identifies the next action; swapping preserves all four board positions',()=>{
 const {ctx,state,boards}=setup();
 const previous=Object.fromEntries(Object.keys(boards).map(k=>[k,{...boards[k].p1}]));
 assert.equal(ctx.lineupToggle('p11'),false);
 let html=ctx.lineupPicker();
 assert.match(html,/Jugador 12<\/b> seleccionado. Tocá al titular que sale/);
 assert.match(html,/aria-label="Reemplazar a Jugador 2"/);
 assert.match(html,/aria-label="Cancelar selección de Jugador 12"/);
 assert.equal(ctx.lineupToggle('p1'),true);
 assert.equal(state.lineup[1],'p11');
 for(const [k,v] of Object.entries(previous))assert.deepEqual({...boards[k].p11},v);
 html=ctx.lineupPicker();
 assert.match(html,/data-action="lineuptoggle:p11" aria-pressed="true"/);
 assert.match(html,/data-action="lineuptoggle:p1" aria-pressed="false"/);
});
test('incomplete XI can be filled even during simulation without changing live XI',()=>{
 const {ctx,state}=setup(ids.slice(0,8));
 let html=ctx.lineupPicker();
 assert.match(html,/8\/11/);
 assert.match(html,/Añadir al once a Jugador 9/);
 assert.equal(ctx.lineupToggle('p8'),true);
 assert.equal(state.lineup.filter(Boolean).length,9);
 state.match={minute:23};
 html=ctx.lineupPicker();
 assert.match(html,/Plan editable/);
 assert.match(html,/data-lineup-drag/);
 assert.match(html,/↓/);assert.match(html,/↑/);
 assert.equal(ctx.lineupToggle('p12'),true);
 assert.equal(state.lineup.filter(Boolean).length,10);
 assert.equal(state.match.lineup.filter(Boolean).length,9);
 assert(!state.match.lineup.includes('p12'));
});
