import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
const roles=['POR','LE','DFC','DFC','LD','MD','MD','EI','MP','ED','DC'];
const group=r=>r==='POR'?'GK':['LE','LD','DFC'].includes(r)?'D':['MC','MD','MP'].includes(r)?'M':'F';
const roster=roles.map((r,i)=>({id:'p'+i,group:group(r),roles:[r],name:r+i}));
const ids=roster.map(p=>p.id).reverse();
const player=id=>roster.find(p=>p.id===id);
const ctx=vm.createContext({clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),state:{lineup:ids,formation:'4-2-3-1',boards:{}},formations:{'4-2-3-1':roles.map((r,i)=>[r,15+i*5,80-i*5])},player,planContext:()=>({op:'KOR'}),planKey:f=>f.op,save(){},render(){},notify(){}});
vm.runInContext([
 source.match(/^function roleScore\(.*$/m)[0],
 slice('const phases=','const shirtHistory='),
 slice('function boardKey()','let selectedRival='),
 'const roundedBoardPoint=p=>({x:Math.round(clamp(p.x,5,95)*10)/10,y:Math.round(clamp(p.y,5,95)*10)/10});',
 slice('function cleanBoardAnnotations(','function annotationsFor('),
 slice('function cleanRivals(','function rivalsFor('),
 slice('function boardPoint(','function fieldLines('),
 slice('function drillFit(','// El plan de ataque usa una cancha vertical'),
 slice('function drillSlotAssignment(','function drillPresetTokens(')
].join('\n'),ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
test('pressure and build-up initialize 11 editable rival tokens; original boards remain empty',()=>{
 const r=plain(ctx.cleanRivals({}));
 assert.equal(r.attack.length,0);assert.equal(r.defense.length,0);
 assert.equal(r.press.length,11);assert.equal(r.build.length,11);
 assert.equal(r.press.filter(p=>p.keeper).length,1);assert.equal(r.build.filter(p=>p.keeper).length,1);
 assert.ok(r.press.every(p=>p.y<50));
 assert.ok(r.build.some(p=>p.y>70));
 assert.equal(ctx.cleanRivals({press:[]}).press.length,0,'manual clear survives reload');
 const altered=plain(r);altered.press[0].x=33;assert.equal(ctx.cleanRivals(altered).press[0].x,33);
 const a=plain(ctx.cleanBoardAnnotations({}));assert.deepEqual(a.attack.ball,{x:55,y:47});assert.deepEqual(a.defense.ball,{x:55,y:39});assert.equal(a.press.ball.y,12);assert.equal(a.build.ball.y,86);
 assert.equal(ctx.cleanBoardAnnotations({press:{ball:null,arrows:[]}}).press.ball,null);
 assert.deepEqual(plain(ctx.cleanBoardAnnotations({attack:{ball:null,arrows:[]}}).attack.ball),a.attack.ball);
 assert.equal(ctx.cleanBoardAnnotations({attack:{ball:null,ballHidden:true,arrows:[]}}).attack.ball,null);
 assert.deepEqual(plain(ctx.cleanBoardAnnotations({defense:{ball:{x:21,y:62}}}).defense.ball),{x:21,y:62});
});
test('build-up uses the selected XI by natural role without depending on selection order',()=>{
 const b=plain(ctx.specialBoardPositions('build',ids,player));
 assert.equal(Object.keys(b).length,11);
 assert.deepEqual(b.p0,{x:50,y:90});
 assert.equal(b.p2.y,81);assert.equal(b.p3.y,81);
 assert.ok(Math.abs(b.p2.x-b.p3.x)<=17);
 const left=Object.values(b).filter(p=>p.x<50&&p.y<75).length;
 const right=Object.values(b).filter(p=>p.x>50&&p.y<75).length;
 assert.ok(left>right);
 const variant=plain(ctx.specialBoardPositions('build',ids,player,{buildShape:'4-3-1-2'}));
 assert.equal(Object.keys(variant).length,11);assert.notDeepEqual(variant,b);
 assert.deepEqual(variant.p0,b.p0);
});
test('moving on one board leaves others unchanged and switching shape resets only build-up',()=>{
 const b=ctx.boardsFor();b.attack.p0={x:45,y:91};b.defense.p0={x:49,y:92};
 const p90=plain(ctx.boardPoint('press',10,'p0'));assert.equal(p90.y,90);
 assert.equal(ctx.moveBoard('build','p0',25,83),true);
 assert.deepEqual(plain(ctx.boardPoint('build',10,'p0')),{x:25,y:83});
 assert.deepEqual(plain(ctx.boardPoint('press',10,'p0')),p90);
 assert.deepEqual(plain(b.attack.p0),{x:45,y:91});assert.deepEqual(plain(b.defense.p0),{x:49,y:92});
 ctx.resetBoard('build','4-3-1-2');assert.equal(b.buildShape,'4-3-1-2');
 assert.deepEqual(plain(b.build.p0),{x:50,y:90});assert.deepEqual(plain(b.attack.p0),{x:45,y:91});
 ctx.planContext=()=>({op:'JPN'});
 assert.equal(ctx.boardsFor().attack.p0,undefined,'opponent-specific board state');
 assert.deepEqual(plain(ctx.boardPoint('build',10,'p0')),{x:50,y:90});
});
test('partial and unusual lineups show each selected player once',()=>{
 const partial=plain(ctx.specialBoardPositions('press',['p0','p4','p9',null],player));
 assert.equal(Object.keys(partial).length,3);
 const unusual=Array.from({length:11},(_,i)=>({id:'u'+i,group:'F',roles:['DC']}));
 const all=plain(ctx.specialBoardPositions('build',unusual.map(p=>p.id),id=>unusual.find(p=>p.id===id)));
 assert.equal(Object.keys(all).length,11);
 assert.equal(new Set(Object.values(all).map(p=>p.x+','+p.y)).size,11);
});
test('all four boards allow removal and restoration independently, with saved positions',()=>{
 vm.runInContext('let arrowMode=phaseState(false),arrowStart=phaseState(null);'+
  source.slice(source.indexOf('function annotationsFor()'),source.indexOf('function addBoardArrow(')),ctx);
 for(const phase of ['attack','defense','press','build']){
  const before=plain(ctx.annotationsFor()[phase].ball);
  assert.ok(before);
  assert.equal(ctx.moveBoardBall(phase,22,61),true);
  assert.deepEqual(plain(ctx.annotationsFor()[phase].ball),{x:22,y:61});
  assert.equal(ctx.toggleBoardBall(phase),true);
  assert.equal(ctx.annotationsFor()[phase].ball,null);
  assert.equal(ctx.annotationsFor()[phase].ballHidden,true);
  assert.equal(ctx.toggleBoardBall(phase),true);
  assert.deepEqual(plain(ctx.annotationsFor()[phase].ball),before);
 }
});
test('training ball insertion is available in the drawing toolbar only once',()=>{
 assert.match(source,/draw-toolset.*trainmarker:ball:1/);
 assert.equal(source.match(/trainmarker:ball:1/g).length,1);
});
