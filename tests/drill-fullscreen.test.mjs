import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
function setup({native=true,reject=false}={}){
 const element=()=>({flags:new Set(),attrs:{},classList:{toggle:null},hidden:false,setAttribute(k,v){this.attrs[k]=v}});
 const nodes=Object.fromEntries(['#training-focus','#train-fullscreen-toggle','#train-fullscreen-roster','body'].map(id=>[id,element()]));
 for(const e of Object.values(nodes))e.classList.toggle=(k,on)=>on?e.flags.add(k):e.flags.delete(k);
 let requests=0,exits=0;
 const doc={body:nodes.body,fullscreenElement:null,documentElement:{},exitFullscreen(){exits++;this.fullscreenElement=null;return Promise.resolve()}};
 if(native)doc.documentElement.requestFullscreen=()=>{requests++;if(reject)return Promise.reject(Error('blocked'));doc.fullscreenElement=doc.documentElement;return Promise.resolve()};
 const ctx=vm.createContext({storage:(_k,d)=>d,document:doc,$:id=>nodes[id],btn:(label,action,cls,extra)=>'<button data-action="'+action+'" '+extra+'>'+label+'</button>'});
 vm.runInContext(part('let drillPitchVertical=','const drawPoint='),ctx);
 return {ctx,doc,nodes,requests:()=>requests,exits:()=>exits};
}
test('fullscreen uses the same editable region, requests native mode and provides a clear exit',async()=>{
 const s=setup(),{ctx,nodes,doc}=s;
 assert.match(ctx.drillViewControls(true),/trainfullscreen"[^>]*>Pantalla completa/);
 ctx.toggleDrillFullscreen();await Promise.resolve();
 assert.equal(s.requests(),1);assert.equal(doc.fullscreenElement,doc.documentElement);assert.ok(nodes['#training-focus'].flags.has('expanded'));
 assert.ok(nodes.body.flags.has('training-focus-active'));assert.equal(nodes['#train-fullscreen-toggle'].attrs['aria-pressed'],'true');
 assert.match(ctx.drillViewControls(true),/Salir de pantalla completa/);
 assert.equal(nodes['#train-fullscreen-roster'].hidden,false);
 ctx.toggleDrillFullscreenRoster();assert.ok(nodes['#training-focus'].flags.has('roster-open'));assert.equal(nodes['#train-fullscreen-roster'].attrs['aria-expanded'],'true');
 ctx.toggleDrillFullscreen();assert.equal(s.exits(),1);assert.ok(!nodes['#training-focus'].flags.has('expanded'));assert.ok(!nodes.body.flags.has('training-focus-active'));assert.equal(nodes['#train-fullscreen-roster'].hidden,true);
});
test('native fullscreen exit via Escape closes the editor presentation without changing orientation',async()=>{
 const {ctx,doc,nodes}=setup();vm.runInContext('drillPitchVertical=true',ctx);ctx.toggleDrillFullscreen();await Promise.resolve();doc.fullscreenElement=null;ctx.drillFullscreenChanged();
 assert.ok(!nodes['#training-focus'].flags.has('expanded'));assert.equal(vm.runInContext('drillPitchVertical',ctx),true);
});
test('fullscreen remains usable when the browser blocks or lacks the native API',async()=>{
 for(const options of [{native:false},{reject:true}]){
  const s=setup(options);s.ctx.toggleDrillFullscreen();await Promise.resolve();await Promise.resolve();
  assert.ok(s.nodes['#training-focus'].flags.has('expanded'));
  assert.equal(s.doc.fullscreenElement,null);
  s.ctx.closeDrillFullscreen();assert.ok(!s.nodes['#training-focus'].flags.has('expanded'));assert.equal(s.exits(),0);
 }
});
test('the editor region contains the actual exercise, controls and roster rather than an independent canvas',()=>{
 const view=part('function trainingView(','function drillRefresh(');
 assert.match(view,/id="training-focus"/);assert.match(view,/drillViewControls\(!!d\)/);assert.match(view,/id="drill-drawing-tools"/);assert.match(view,/id="drill-board-host"/);assert.match(view,/id="drill-roster"/);
 assert.match(view,/drillBoard\(d\)/);
 assert.match(source,/document\.addEventListener\('fullscreenchange',drillFullscreenChanged\)/);
});
