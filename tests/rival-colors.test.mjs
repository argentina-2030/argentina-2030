import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const exporter=readFileSync(new URL('../public/share-image.js',import.meta.url),'utf8');
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
const points=[{x:50,y:10,keeper:true},{x:25,y:20,keeper:false}];
function setup(){
 const ctx=vm.createContext({storage:(_k,d)=>d,planContext:()=>({op:'KOR'}),cleanRivals:v=>v,selectedRival:{attack:-1},rivalsFor:()=>({attack:points}),btn:()=>'',escape:s=>String(s),shortName:s=>s,fieldLines:()=>'',boardRelations:()=>'',boardMarksHTML:()=>'',state:{lineup:[],formation:'4-3-3'},boardsFor:()=>({rivals:{attack:points}}),player:()=>null,phaseName:{attack:'Con balón'},page:'tactics',arrowMode:{attack:false}});
 vm.runInContext([slice('const teams=','const catalanStages='),slice('let planPitchHorizontal=','function boardMarksHTML('),slice('function rivalTokens(','function boardPoint('),slice('function validPos(','function rivalMapControls('),slice('function boardHTML(','function duplicateNumbers(')].join('\n'),ctx);
 return ctx;
}
test('every selectable team has a representative palette and a contrasting goalkeeper',()=>{
 const ctx=setup(),ids=vm.runInContext('Object.keys(teams)',ctx);
 for(const code of ids){const colors=ctx.rivalKit(code);assert.match(colors.field,/^#[0-9a-f]{6}$/);assert.notEqual(colors.field,colors.keeper);}
 assert.equal(ctx.rivalKit('KOR').field,'#dc344b');
 assert.equal(ctx.rivalKit('JPN').field,'#2456c5');
 assert.equal(ctx.rivalKit('BRA').keeper,'#703e9e');
 assert.equal(ctx.rivalKit('UNKNOWN').field,ctx.rivalKit('TBD').field);
});
test('rival palette follows opponent without changing marker coordinates; shared proposal uses its original rival',()=>{
 const ctx=setup(),raw={attack:points};
 let html=ctx.rivalTokens('attack',raw);
 assert.match(html,/left:50%;top:10%;--rival-color:#f5c64b/);
 assert.match(html,/left:25%;top:20%;--rival-color:#dc344b/);
 assert.match(ctx.rivalBoardControls('attack'),/--rival-color:#dc344b/);
 ctx.planContext=()=>({op:'JPN'});
 html=ctx.rivalTokens('attack',raw);
 assert.match(html,/left:25%;top:20%;--rival-color:#2456c5/);
 assert.match(ctx.rivalBoardControls('attack'),/--rival-color:#2456c5/);
 const received={formation:'4-3-3',lineup:[],squad:[],proposal:{plan:{op:'KOR'},rivals:raw,boards:{}}};
 assert.match(ctx.boardHTML('attack',received),/--rival-color:#dc344b/);
 assert.doesNotMatch(ctx.boardHTML('attack',received),/--rival-color:#2456c5/);
});
test('rival analysis shirts take the kit colors without changing the club-position maps',()=>{
 const ctx=setup(),report={roster:[{id:'a',name:'Arquero'},{id:'b',name:'Defensor'}]},ref={points:[{...points[0],id:'a',number:1},{...points[1],id:'b',number:4}]};
 assert.match(ctx.rivalPitch(report,{},ref,'KOR'),/--rival-color:#dc344b/);
 assert.match(ctx.rivalPitch(report,{},ref,'JPN'),/--rival-color:#2456c5/);
 assert.match(ctx.rivalPitch(report,{},ref,'JPN'),/--rival-color:#f5c64b/);
 assert.doesNotMatch(ctx.positionToken(points[1],'Jugador',null,false),/--rival-color/);
});
test('exported JPG canvas uses the same colors for rival keeper and field players',()=>{
 const fills=[];let lastArc=null;
 const g={beginPath(){lastArc=null},arc:(...p)=>lastArc=p,fill(){if(lastArc)fills.push(this.fillStyle)},stroke(){},fillRect(){},strokeRect(){},moveTo(){},lineTo(){},fillText(){},strokeText(){},closePath(){},measureText:()=>({width:30})};
 const c={getContext:()=>g},ctx=vm.createContext({window:{},document:{createElement:()=>c}});
 vm.runInContext(exporter,ctx);
 const spec={kind:'attack',title:'Plan',boards:[{label:'Con balón',players:[],horizontal:false,rivals:points,rivalKit:{field:'#2456c5',keeper:'#f5c64b'}}]};
 ctx.window.ARG_IMAGE_EXPORT.render(spec);
 assert.ok(fills.includes('#2456c5'));assert.ok(fills.includes('#f5c64b'));assert.ok(!fills.includes('#f46a55'));
});
