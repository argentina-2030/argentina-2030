import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
const js=read('game.js'),part=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)+a.length));
const ctx=vm.createContext({window:{},escape:s=>String(s??''),shortName:s=>s,fieldLines:()=>'',rivalKitStyle:()=> '--rival-color:red',btn:()=>'',sourceLink:()=>'',rivalMatch:0});
vm.runInContext(read('reality.js'),ctx);vm.runInContext(read('position-data.js'),ctx);
vm.runInContext('const positionData=window.ARG_POSITION_DATA;'+part('const formations=','const tacticsConfig=')+part('function positionRef(','function loadOpponentReference(')+part('function rivalMatchPanel(','function rivalSamplePanel('),ctx);
test('all five recorded Korea matches have both maps, unique historic numbers and no private-reference action',()=>{
 const r=ctx.window.ARG_REALITY.opponents.KOR;
 for(const m of r.matches.slice(0,5)){
  const html=ctx.rivalMatchPanel(r,'KOR',m,'KFA');
  assert.match(html,/Once inicial/);assert.match(html,/Posiciones promedio/);
  assert.equal((html.match(/class="rival-match-token/g)||[]).length,22);
  assert.doesNotMatch(html,/privad|Cargar referencia/i);
 }
 const html=ctx.rivalMatchPanel(r,'KOR',r.matches[5],'KFA');
 assert.equal((html.match(/class="rival-match-token/g)||[]).length,11);
 assert.match(html,/Sin posiciones promedio comprobadas/);
});
