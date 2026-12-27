import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const js=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const section=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)+a.length));
const players=[{id:'pos',name:'Jugador Positivo',group:'M',roles:['MC'],y:2000},{id:'neg',name:'Jugador Negativo',group:'M',roles:['MC'],y:2001},{id:'none',name:'Sin datos',group:'M',roles:['MC']}];
const forms={pos:{bonus:2.8,latest:{date:'2026-12-26',rating:8.4,minutes:88,goals:1}},neg:{bonus:-1.2,latest:{date:'2026-12-26',rating:5.2,minutes:78}},none:{bonus:0,latest:null}};
const ctx=vm.createContext({players,candidateScope:'selected',candidatePosition:'all',search:'',state:{squad:['pos'],match:null},youthIds:new Set(),latestIds:new Set(),radarEvidence:{},candidateList:()=>players,clubFormSignal:p=>forms[p.id],availabilityOf:()=>null,displayClub:()=> 'Club',escape:String,scoutSearch:'',scoutOrder:'form',norm:s=>String(s).toLowerCase(),feedFor:()=>({status:'ok',recentAvg:7.66,recentMinutes:90,recentGoals:1,recentAssists:0}),dateLabel:()=> '26/12',fmt:String,candidateBadge:()=>''});
vm.runInContext([section('function formDirection(','const plainName'),section('const candidatePositionGroups=','function radarStatusText('),section('function scoutTable(','function profileModal(')].join('\n'),ctx);
test('positive and negative form render only a qualitative sign; missing or neutral data renders nothing',()=>{
 assert.match(ctx.formIndicatorHTML(forms.pos),/positive[^>]*>\+<\/span>/);
 assert.match(ctx.formIndicatorHTML(forms.neg),/negative[^>]*>−<\/span>/);
 assert.equal(ctx.formIndicatorHTML(forms.none),'');
 assert.equal(ctx.formIndicatorHTML({bonus:1,latest:null}),'');
 assert.equal(ctx.formIndicatorHTML({bonus:0,latest:{date:'2026-12-26'}}),'');
});
test('call-up and scouting lists retain minutes, goals, controls and never render numeric ratings',()=>{
 const roster=ctx.playerTable();
 assert.match(roster,/Jugador Positivo<\/span><span class="form-indicator positive"/);
 assert.match(roster,/Jugador Negativo<\/span><span class="form-indicator negative"/);
 assert.match(roster,/88 min · 1 G/);
 assert.match(roster,/candidate-toggle selected/);
 assert.doesNotMatch(roster,/Nota|8\.4|5\.2|Nivel de simulación|candidate-level-delta/);
 const scout=ctx.scoutTable();assert.match(scout,/<th>Momento<\/th>/);
 assert.doesNotMatch(scout,/7\.66|Valor juego|Últimos 5: nota/);
 assert.match(scout,/form-indicator positive/);assert.match(scout,/form-indicator negative/);
});
