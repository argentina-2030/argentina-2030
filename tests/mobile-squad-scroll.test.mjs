import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const game=fs.readFileSync('public/game.js','utf8'),css=fs.readFileSync('public/style.css','utf8');
test('mobile convocatoria keeps the list and pitch together, with a bounded independently scrollable list',()=>{
 const view=game.slice(game.indexOf('function squadView()'),game.indexOf('function isHabitual'));
 assert.match(view,/class="card squad-map-card"/);
 assert.match(view,/class="card squad-candidates"/);
 assert.match(view,/id="player-table" class="candidate-scroll" role="region"/);
 assert.match(view,/data-action="squadmobile:map">Ver cancha/);
 assert.match(view,/data-action="squadmobile:list">↑ Jugadores/);
 assert.doesNotMatch(view,/data-mobile-mode/);
 const mobile=css.slice(css.indexOf('/* Convocatoria móvil: lista'));
 assert.match(mobile,/\.squad-candidates\{order:0/);
 assert.match(mobile,/\.squad-map-card\{order:1/);
 assert.match(mobile,/\.candidate-scroll\{max-height:clamp\([^}]+overflow-y:auto[^}]+touch-action:pan-y/);
 assert.doesNotMatch(css,/data-mobile-mode="(?:map|list)"/);
 const offline=fs.readFileSync('public/Argentina-2030.html','utf8');
 assert.ok(offline.includes('Ver cancha ↓'));
 assert.ok(offline.includes('32svh,320px'));
});
test('jump controls scroll to their respective cards instead of replacing either card',()=>{
 const calls=[];
 const context=vm.createContext({$:selector=>({scrollIntoView:opts=>calls.push([selector,opts.block])})});
 vm.runInContext(game.slice(game.indexOf('function jumpSquadSection'),game.indexOf('function squadSummary')),context);
 context.jumpSquadSection('map');
 context.jumpSquadSection('list');
 context.jumpSquadSection('other');
 assert.deepEqual(calls,[['.squad-map-card','start'],['.squad-candidates','start']]);
 assert.match(game,/case 'squadmobile':jumpSquadSection\(b\);break/);
 assert.match(game,/const scroll=el.scrollTop\|\|0;el.innerHTML=playerTable\(\);el.scrollTop=scroll/);
 assert.match(game,/\$\('#player-table'\)\.scrollTop=squadScroll/);
});
test('restart uses a stable label without a fixed fixture date',()=>{
 assert.doesNotMatch(game,/Volver al 22 de marzo/);
 assert.match(game,/btn\('Reiniciar','restartsimconfirm'/);
});
