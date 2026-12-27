import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
const plain=v=>JSON.parse(JSON.stringify(v));
const d={id:'training',title:'Ejercicio',rival:'Corea del Sur',day:-3,type:'doble',shape:'full',length:105,width:68,tokens:[{kind:'player',id:'dibu',name:'Dibu',fullName:'Emiliano Martínez',color:'celeste',x:8,y:50},{kind:'goal',id:'goal',color:'blanco',angle:45,x:22,y:30}],marks:[]};
const ctx=vm.createContext({storage:(_k,v)=>v,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),escape:s=>String(s),btn:(label,action,cls,extra)=>'<button data-action="'+action+'" '+extra+'>'+label+'</button>',drillSelection:'',drillId:()=> 'test'});
vm.runInContext([part('const drillTypes=','let drillSanitizedState='),part('const drillMarkKinds=','function drillDrawingToolbar('),part('function drillDrawPoint(','function refreshDrawPreview('),part('function drillLines(','function drillPalette(')].join('\n'),ctx);
test('same 105 x 68 dimensions and identical exercise; vertical rotates attack to the top',()=>{
 const old=JSON.stringify(d);
 assert.equal(ctx.drillViewRatio(d),105/68);assert.ok(Math.abs(ctx.drillViewRatio(d,true)-68/105)<1e-12);
 assert.deepEqual(plain(ctx.drillViewPoint({x:8,y:50},true)),{x:50,y:92});
 assert.deepEqual(plain(ctx.drillCanonicalPoint(ctx.drillViewPoint({x:27,y:38},true),true)),{x:27,y:38});
 const h=ctx.drillBoard(d);
 assert.match(h,/data-orientation="horizontal"/);assert.match(h,/left:8%;top:50%/);assert.match(h,/Ataque →/);
 vm.runInContext('drillPitchVertical=true',ctx);
 const v=ctx.drillBoard(d);
 assert.match(v,/data-orientation="vertical"/);assert.match(v,/left:50%;top:92%/);assert.match(v,/↑ Ataque/);assert.match(v,/--goal-angle:-45deg/);assert.match(v,/105 × 68 metros/);assert.match(v,/drill-lines-vertical/);
 assert.equal(JSON.stringify(d),old);vm.runInContext('drillPitchVertical=false',ctx);assert.equal(ctx.drillBoard(d),h);
});
test('touch, drag and keyboard map screen movement to canonical horizontal coordinates',()=>{
 assert.deepEqual(plain(ctx.drillViewDelta(10,0,true)),{x:0,y:10});
 assert.deepEqual(plain(ctx.drillViewDelta(0,-10,true)),{x:10,y:0});
 assert.deepEqual(plain(ctx.drillDrawPoint({clientX:125,clientY:300},{left:0,top:0,width:500,height:750},true)),{x:60,y:25});
 assert.deepEqual(plain(ctx.drillDrawPoint({clientX:125,clientY:300},{left:0,top:0,width:500,height:750})),{x:25,y:40});
});
test('drawing layer rotates geometry and editing handles but text remains upright',()=>{
 const marks=[ctx.newDrillMark('arrow',{x:10,y:40},{x:70,y:55},null,undefined,'arrow'),ctx.newDrillMark('square',{x:25,y:25},{x:40,y:48.2},null,undefined,'square'),ctx.newDrillMark('text',{x:30,y:30},{x:60,y:40},null,undefined,'text')];
 const exercise={...d,marks};const old=JSON.stringify(exercise);
 const h=ctx.drillDrawingSVG(exercise,false,false),v=ctx.drillDrawingSVG(exercise,false,true);
 assert.doesNotMatch(h,/matrix\(/);assert.match(v,/matrix\(0 -0\.647619/);assert.match(v,/rotate\(90 [^"]+\)" class="drill-edit-mark" data-drill-mark="text"/);assert.match(v,/data-drill-mark="square"/);assert.equal(JSON.stringify(exercise),old);
});
test('both orientation buttons remain present and preference can change independently of exercise',()=>{
 let html=ctx.drillViewControls();assert.match(html,/trainview:horizontal" aria-pressed="true">Cancha horizontal/);assert.match(html,/trainview:vertical" aria-pressed="false">Cancha vertical/);
 vm.runInContext('drillPitchVertical=true',ctx);html=ctx.drillViewControls();assert.match(html,/trainview:vertical" aria-pressed="true">Cancha vertical/);vm.runInContext('drillPitchVertical=false',ctx);
});
test('JPG follows the visible orientation and rotates the pitch and goals without changing the exercise',()=>{
 const arcs=[],angles=[],images=[],positions=[];
 const canvas={width:0,height:0,getContext:()=>g};
 const g={save(){},restore(){},translate:(...a)=>positions.push(a),rotate:a=>angles.push(a),scale(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},arc:(...a)=>arcs.push(a),fill(){},fillText(){},strokeText(){},setLineDash(){},ellipse(){},closePath(){},rect(){}};
 const exp=vm.createContext({storage:(_k,v)=>v,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),activeDrill:()=>d,drillPresetColorNames:{doble:{celeste:'Titulares',blanco:'Suplentes'}},drillDateText:()=> '22/03/2027',drillDayText:()=> 'MD−3',slugify:()=> 'ejercicio',document:{createElement:()=>canvas},window:{ARG_IMAGE_EXPORT:{deliver(c){images.push([c.width,c.height]);return Promise.resolve()}}},notify:m=>assert.fail(m)});
 vm.runInContext([part('const drillTypes=','let drillSanitizedState='),part('const drillMarkKinds=','function drillDrawingToolbar('),part('function drawDrillMarksPNG(','function drillState('),part('function drawDrillEquipmentPNG(','// Selección, arrastre y teclado.').replace("catch{notify('No se pudo exportar la imagen.')}","catch(error){throw error}")].join('\n'),exp);
 const old=JSON.stringify(d);exp.drillPNG('jpg');vm.runInContext('drillPitchVertical=true',exp);exp.drillPNG('jpg');
 assert.equal(images.length,2);assert.ok(images[0][0]>images[0][1]);assert.ok(images[1][0]<images[1][1]);
 assert.equal(images[0][0]-50,images[1][1]-145);assert.equal(images[0][1]-145,images[1][0]-50);assert.ok(angles.includes(-Math.PI/2));assert.ok(angles.some(a=>Math.abs(a-7*Math.PI/4)<1e-10));assert.equal(JSON.stringify(d),old);
});
