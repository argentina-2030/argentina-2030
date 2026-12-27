import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {weeklyPublicPositions} from '../src/lib/club-archive.mjs';
const source=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
const p={id:'alexis',name:'Alexis Mac Allister',club:'Liverpool',matches:[{date:'2026-12-21',club:'Liverpool',opponent:'Hull City',minutes:60,goals:1,assists:0,rating:7.8},{date:'2026-12-26',club:'Liverpool',opponent:'Arsenal',minutes:90,goals:0,assists:1}],injuries:[]};
const zero={id:'enzo',name:'Enzo Fernández',club:'Chelsea',matches:[{date:'2026-12-26',club:'Chelsea',opponent:'Arsenal',minutes:0}],injuries:[]};
const map={date:'2026-12-21',club:'Liverpool FC',opponent:'Hull City',x:25,y:50,source:'Test público',url:'https://example.com'};
const report={start:'2026-12-21',end:'2026-12-27',team:'ARG',rows:[p,zero,{id:'extra',name:'Extranjero',priority:true,matches:[]}],positions:{alexis:[map,{...map,date:'2026-12-26',opponent:'Incorrecto'}]}};
const ctx=vm.createContext({weeklyTeam:'ARG',weeklyScope:'priority',latestIds:new Set(['alexis','enzo','dibu']),reality:{latest:{ids:['alexis','enzo','dibu']},clubs:{dibu:'Club'}},player:id=>({name:id==='dibu'?'Dibu Martínez':id}),escape:s=>String(s),positionData:{club:{}},privatePositions:{club:{alexis:[{...map,x:99}]}},validPos:q=>q&&q.x>=0&&q.x<=100&&q.y>=0&&q.y<=100,weekDate:d=>d.split('-').reverse().join('/'),weekRange:()=> '21/12–27/12',clubWeeklyTeamName:()=> 'Argentina'});
vm.runInContext([part('function weeklySum(','function weeklyLeague('),part('function weeklySummaryRows(','function weeklyRow(')].join('\n'),ctx);
test('weekly note lists all latest call-ups, not unrelated historical priorities; missing is not zero',()=>{
 const rows=ctx.weeklySummaryRows(report);assert.deepEqual(Array.from(rows,p=>p.id),['alexis','enzo','dibu']);
 const a=ctx.weeklySummaryItem(rows[0],report);assert.equal(a.min,150);assert.equal(a.played,2);assert.ok(a.stats.includes('1 gol'));assert.ok(a.stats.includes('1 asistencia'));assert.equal(a.positions.length,1);assert.equal(a.zones[0],'tercio medio · carril izquierdo');
 assert.equal(ctx.weeklySummaryItem(rows[1],report).min,0);assert.equal(ctx.weeklySummaryItem(rows[2],report).min,null);
 const text=ctx.weeklyPlayerSummary(report,true);assert.match(text,/Alexis Mac Allister · 150′ registrados/);assert.match(text,/tercio medio · carril izquierdo \(parcial\)/);assert.match(text,/Enzo Fernández · 0′ registrados/);assert.match(text,/Dibu Martínez · Sin registro confirmado/);assert.doesNotMatch(text,/Extranjero|Incorrecto|carril derecho/);
 assert.match(ctx.weeklyPlayerSummary(report),/weekly-position-mini/);
});
test('club in the weekly summary comes from the most recent recorded appearance, even when the roster club is older',()=>{
 const item=ctx.weeklySummaryItem({...p,club:'Club anterior',matches:[...p.matches,{date:'2026-12-27',club:'Club nuevo',opponent:'Rival',minutes:12}]},report);
 assert.equal(item.club,'Club nuevo');assert.ok(item.parts.some(x=>x.includes('Club nuevo vs. Rival')));
});
test('current summary does not use a private reference or a starting position as a substitute',()=>{
 const empty={...report,positions:{}};const a=ctx.weeklySummaryItem(p,empty);assert.equal(a.positions.length,0);assert.match(ctx.weeklyPlayerSummary(empty,true),/sin mapas verificados/);
});
test('position cache is read in one query; only a matched public map from the selected week and positive minutes can be shown',async()=>{
 const sql=new DatabaseSync(':memory:');sql.exec(fs.readFileSync(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8'));const stmt=sql.prepare("INSERT INTO kv(namespace,key,value,updated_ms) VALUES(?,?,?,?)");
 stmt.run('positions','player/alexis',JSON.stringify([map,{...map,date:'2026-12-14'},{...map,opponent:'Wrong fixture'},{...map,x:150},{...map,date:'2026-12-26',opponent:'Arsenal'}]),1);
 stmt.run('positions','player/enzo',JSON.stringify([{...map,date:'2026-12-26',club:'Chelsea',opponent:'Arsenal'}]),1);
 stmt.run('private','player/alexis',JSON.stringify([{...map,x:99}]),1);
 let queries=0;const db={prepare(q){queries++;return {bind:(...v)=>({all:async()=>({results:sql.prepare(q).all(...v)})})}}};
 const out=await weeklyPublicPositions(db,report);assert.equal(queries,1);assert.equal(out.alexis.length,2);assert.equal(out.alexis[0].x,25);assert.equal(out.enzo,undefined);
});
