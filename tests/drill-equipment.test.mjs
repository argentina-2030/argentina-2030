import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
const fixture=()=>({id:'eq',fixture:'mar-1-KOR',rival:'Corea',day:-3,title:'Ejercicio',type:'libre',shape:'full',length:105,width:68,tokens:[],marks:[],unavailable:[]});
const plain=x=>JSON.parse(JSON.stringify(x));
function setup(){
 let serial=0;const d=fixture(),ctx=vm.createContext({storage:(_k,d)=>d,state:{squad:[]},activeDrill:()=>d,drillId:()=> 'eq'+(++serial),save(){},drillRefresh(){},notify(){},clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),escape:s=>String(s),drillPresetRoles:[],drillSelection:'',drillColor:'celeste'});
 vm.runInContext([
  slice('const drillTypes=','let drillSanitizedState='),
  slice('const drillMarkKinds=','function drillDrawPoint('),
  slice('function drillPosition(','function drillAddAll('),
  slice('function drillSetColor(','function drillLines('),
  slice('function drillTokenHTML(','function drillBoard('),
  slice('function cleanDrill(','function drillPayload('),
  slice('function drawDrillEquipmentPNG(','function drawDrillGoalPNG('),
  slice('function drawDrillMarksPNG(','function drillState(')
 ].join('\n'),ctx);
 return {d,ctx};
}
test('cones and poles can be separately added, moved and recolored; new equipment repeats its color',()=>{
 const {d,ctx}=setup();
 assert.ok(ctx.drillAdd('cone'));ctx.drillSetColor('verde');
 assert.ok(ctx.drillAdd('pica'));ctx.drillSetColor('azul');
 assert.ok(ctx.drillAdd('pica'));assert.equal(d.tokens[2].color,'azul');
 const [cone,pole]=d.tokens;
 assert.equal(cone.color,'verde');assert.equal(pole.color,'azul');
 assert.notDeepEqual([cone.x,cone.y],[pole.x,pole.y]);
 ctx.drillMove(pole.id,62,33);assert.deepEqual([pole.x,pole.y],[62,33]);
 assert.match(ctx.drillTokenHTML(cone),/Cono · Verde/);assert.match(ctx.drillTokenHTML(pole),/Pica · Azul/);
 assert.match(ctx.drillTokenHTML(pole),/left:62%;top:33%/);
 const restored=plain(ctx.cleanDrill(d));assert.deepEqual(restored.tokens.map(t=>[t.kind,t.color,t.x,t.y]),plain(d.tokens.map(t=>[t.kind,t.color,t.x,t.y])));
});
test('quick lines are separate, freely movable, resizable and recolorable, preserving shared geometry',()=>{
 const {d,ctx}=setup();
 assert.ok(ctx.drillQuickLine());const first=d.marks[0];assert.equal(first.a.y,first.b.y);
 assert.ok(ctx.drillLineColor('rojo'));assert.equal(first.stroke,'#e6403b');
 assert.ok(ctx.drillQuickLine());const second=d.marks[1];assert.notEqual(first.a.y,second.a.y);assert.equal(second.stroke,first.stroke);
 const moved=ctx.moveMarkValue(second,8,-7);assert.equal(moved.a.x,second.a.x+8);assert.equal(moved.a.y,second.a.y-7);
 const resized=ctx.changeMarkGeometry(moved,'b',{x:79,y:64},1.5);assert.equal(resized.b.x,79);assert.equal(resized.b.y,64);
 d.marks[1]=resized;
 assert.equal(ctx.cleanDrill(d).marks[1].stroke,'#e6403b');assert.deepEqual(plain(ctx.cleanDrill(d).marks[1].b),{x:79,y:64});
 assert.match(ctx.markSVGGeometry(resized,1.5,true),/stroke="#e6403b"/);
});
test('image export draws equipment as distinct geometric icons, not player circles',()=>{
 const {ctx}=setup(),coords=[],commands=[];
 const g={save(){},restore(){},translate:(x,y)=>coords.push([x,y]),beginPath(){},moveTo:(x,y)=>commands.push(['M',x,y]),lineTo:(x,y)=>commands.push(['L',x,y]),closePath(){},fill(){},stroke(){},fillRect(){},ellipse:(...a)=>commands.push(['ellipse',...a])};
 ctx.drawDrillEquipmentPNG(g,{kind:'cone',color:'verde'},10,20);
 ctx.drawDrillEquipmentPNG(g,{kind:'pica',color:'azul'},30,40);
 assert.deepEqual(coords,[[10,20],[30,40]]);
 assert.ok(commands.some(c=>c[0]==='L'&&c[1]===10&&c[2]===9));
 assert.ok(commands.some(c=>c[0]==='ellipse'));
 assert.ok(commands.some(c=>c[0]==='L'&&c[1]===0&&c[2]===-15));
 assert.equal(g.strokeStyle,'#375bca');
});
