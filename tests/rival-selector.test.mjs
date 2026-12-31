import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const start=source.indexOf('function rivalChooser(f)'),end=source.indexOf('let rivalChoiceInteractionUntil=',start);
const fixtures=[{op:'KOR',slot:'mar-1',date:'25/03/2027'},{op:'JPN',slot:'mar-2',date:'30/03/2027'}];
const saves=[];let renders=0;
const ctx=vm.createContext({escape:String,loc:String,teamSmall:id=>id==='KOR'?'🇰🇷':'🇯🇵',nextLabel:q=>q.date,teams:{KOR:{name:'Corea del Sur'},JPN:{name:'Japón'}},copaPlanFixtures:()=>fixtures,planSlot:'mar-1',spStop:()=>{},phaseState:v=>v,put:(k,v)=>saves.push([k,v]),render:()=>renders++});
vm.runInContext(source.slice(start,end),ctx);
test('both fixtures have direct accessible buttons and the active one is identified',()=>{
 const html=ctx.rivalChooser(fixtures[0]); assert.match(html,/data-action="rival-choice:mar-1" aria-pressed="true"/);assert.match(html,/data-action="rival-choice:mar-2" aria-pressed="false"/);assert.match(html,/Corea del Sur/);assert.match(html,/Japón/);assert.doesNotMatch(html,/<select/);
});
test('selecting Japan and Korea persists each fixture and renders once; unknown slots are ignored',()=>{
 assert.equal(ctx.switchRivalSlot('mar-2'),true);assert.equal(ctx.planSlot,'mar-2');assert.equal(renders,1);
 assert.equal(ctx.switchRivalSlot('mar-1'),true);assert.equal(ctx.planSlot,'mar-1');assert.equal(renders,2);
 assert.equal(ctx.switchRivalSlot('invalid'),false);assert.equal(ctx.planSlot,'mar-1');assert.equal(renders,2);
 assert.deepEqual(saves,[['argentina2030-plan-slot','mar-2'],['argentina2030-plan-slot','mar-1']]);
 assert.match(source,/case 'rival-choice':switchRivalSlot\(b\)/);
 assert.match(source,/Date.now\(\)<rivalChoiceInteractionUntil/);
});
test('more than two confirmed fixtures retain the standard dropdown',()=>{
 fixtures.push({op:'KOR',slot:'mar-3',date:'01/04/2027'});
 assert.match(ctx.rivalChooser(fixtures[1]),/<select id="board-rival-choice"/);
 assert.match(ctx.rivalChooser(fixtures[1]),/value="mar-2" selected/);
});
