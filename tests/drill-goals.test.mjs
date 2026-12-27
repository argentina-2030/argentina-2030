import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
const d={id:'a',fixture:'mar-1-KOR',rival:'Corea',day:-3,title:'Ejercicio',type:'libre',shape:'full',length:105,width:68,tokens:[],marks:[],unavailable:[]};
let i=0,saves=0;
const context=vm.createContext({storage:(_k,d)=>d,state:{squad:[]},activeDrill:()=>d,drillId:()=> 'a'+(++i),save:()=>saves++,drillRefresh(){},notify(){},clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),cleanDrillMarks:()=>[],escape:s=>String(s),drillPresetRoles:[],drillSelection:'',drillColor:'celeste',drillMarkSelection:'',drillDrawTool:'select',drillDrawPending:null});
vm.runInContext([
 slice('const drillTypes=','let drillSanitizedState='),
 slice('let drillPitchVertical=','const drawPoint='),
 slice('function drillPosition(','function drillAddAll('),
 slice('function drillRotateGoal(','function drillLines('),
 slice('function drillTokenHTML(','function drillBoard('),
 slice('function cleanDrill(','function drillPayload('),
 slice('function drawDrillGoalPNG(','function drillPNG(')
].join('\n'),context);
const plain=o=>JSON.parse(JSON.stringify(o));
test('add a large goal and a mini-goal at separate points, move and rotate independently',()=>{
 assert.equal(context.drillAdd('goal'),true);assert.equal(context.drillAdd('miniGoal'),true);
 const [big,small]=d.tokens;
 assert.equal(big.kind,'goal');assert.equal(small.kind,'miniGoal');assert.equal(big.color,'blanco');assert.equal(small.color,'blanco');
 assert.notDeepEqual([big.x,big.y],[small.x,small.y]);
 assert.ok(context.drillMove(small.id,30,70));
 assert.ok(context.drillRotateGoal());assert.equal(small.angle,45);assert.equal(big.angle,0);
 context.drillSelection=big.id;for(let n=0;n<8;n++)assert.ok(context.drillRotateGoal());
 assert.equal(big.angle,0);assert.ok(saves>=10);
 const s=context.drillTokenHTML(small);assert.match(s,/Mini-arco/);assert.match(s,/--goal-angle:45deg/);assert.match(s,/drill-porteria/);assert.match(s,/left:30%;top:70%/);
});
test('goal size, orientation and coordinates survive shared exercise sanitization',()=>{
 const input={...d,tokens:[{id:'g1',kind:'goal',x:25,y:37,color:'blanco',angle:135},{id:'g2',kind:'miniGoal',x:76,y:70,color:'rojo',angle:-45}]};
 const result=plain(context.cleanDrill(input));
 assert.equal(result.tokens.length,2);
 assert.deepEqual(result.tokens.map(({kind,x,y,color,angle})=>({kind,x,y,color,angle})),[{kind:'goal',x:25,y:37,color:'blanco',angle:135},{kind:'miniGoal',x:76,y:70,color:'rojo',angle:315}]);
});
test('JPG renderer draws real net rectangles at two sizes and rotates them',()=>{
 const rects=[],angles=[],positions=[];
 const g={save(){},restore(){},translate:(x,y)=>positions.push([x,y]),rotate:a=>angles.push(a),fillRect(){},strokeRect:(...r)=>rects.push(r),beginPath(){},moveTo(){},lineTo(){},stroke(){}};
 context.drawDrillGoalPNG(g,{kind:'goal',color:'blanco',angle:90},350,300,750,68);
 context.drawDrillGoalPNG(g,{kind:'miniGoal',color:'blanco',angle:45},500,400,750,68);
 assert.deepEqual(positions,[[350,300],[500,400]]);assert.equal(angles[0],Math.PI/2);assert.equal(angles[1],Math.PI/4);assert.ok(rects[0][3]>rects[1][3]*2);
});
