import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const ctx=vm.createContext({drillPresetTypes:['nineplus4','presion','doble'],drillTypes:{nineplus4:{label:'9v9+4'},presion:{label:'Presión vs Salida'},doble:{label:'11v0 (doble posición)'},libre:{label:'Diseñar entrenamiento'}},escape:x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),btn:(label,action,cls,extra='')=>'<button class="'+cls+'" data-action="'+action+'" '+extra+'>'+label+'</button>'});
vm.runInContext(source.slice(source.indexOf('function drillVersionLabel('),source.indexOf('function trainingView(')),ctx);
const item=(id,type,title)=>({id,type,title});
const render=(list,d)=>ctx.drillExerciseNav(list,d);
const count=(html,label)=>html.split('>'+label+'</button>').length-1;
test('empty day has one button for each preset and one distinct green create button',()=>{
 const html=render([],null);
 for(const name of ['9v9+4','Presión vs Salida','11v0 (doble posición)','Diseñar entrenamiento'])assert.equal(count(html,name),1);
 assert.match(html,/drill-design.*data-action="trainnew:libre"/);
 assert.match(html,/data-action="trainnew:nineplus4"/);
});
test('saved presets replace creation controls instead of being duplicated; custom exercises remain',()=>{
 const saved=[item('one','doble','11v0 (doble posición)'),item('two','nineplus4','9v9+4'),item('three','presion','Presión vs Salida'),item('four','libre','Entrenamiento')];
 const html=render(saved,saved[3]);
 for(const name of ['9v9+4','Presión vs Salida','11v0 (doble posición)','Diseñar entrenamiento'])assert.equal(count(html,name),1);
 for(const id of ['one','two','three','four'])assert.match(html,new RegExp('data-action="trainselect:'+id+'"'));
 assert.doesNotMatch(html,/trainnew:nineplus4|trainnew:presion|trainnew:doble/);
 assert.match(html,/Entrenamiento<\/span>/);
 assert.equal(saved.length,4);
});
test('multiple variants remain accessible in a single selector without repeating preset label',()=>{
 const saved=[item('first','nineplus4','9v9+4'),item('second','nineplus4','9v9+4'),item('third','nineplus4','Presionar tras pérdida'),item('free1','libre','Rondo'),item('free2','libre','Finalización')];
 const html=render(saved,saved[0]);
 assert.equal(count(html,'9v9+4'),1);
 assert.match(html,/id="drill-version-select"/);
 assert.match(html,/value="first" selected/);
 assert.match(html,/value="second".*Versión 2/);
 assert.match(html,/value="third".*Versión 3 · Presionar tras pérdida/);
 assert.match(html,/id="drill-custom-select"/);
 assert.match(html,/value="free1".*Rondo/);
 assert.match(html,/value="free2".*Finalización/);
 assert.equal(saved.length,5);
});
