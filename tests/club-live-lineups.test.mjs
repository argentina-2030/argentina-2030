import test from 'node:test';
import assert from 'node:assert/strict';
import {participation,snapshot,liveAgenda} from '../src/lib/club-live.mjs';
const tracked={alexis:{key:'alexis',id:'alexis',name:'Alexis Mac Allister',club:'Liverpool',op:'ARG'},'KOR/test':{key:'KOR/test',id:'test',name:'Example Korean',club:'Liverpool',op:'KOR'},'JPN/test':{key:'JPN/test',name:'Example Japanese',club:'Liverpool',op:'JPN'},other:{key:'other',name:'Absent Person',club:'Other',op:'ARG'}};
const start=Array.from({length:10},(_,i)=>({name:'Player '+i})).concat({name:'Alexis Mac Allister'});
const subs=[{name:'Example Korean'},...Array.from({length:5},(_,i)=>({name:'Reserve '+i}))];
const d={mid:101,start_at:'2026-12-30 20:00:00+00',status:'NS',home:{name:'Liverpool',slug:'liverpool',national:false},away:{name:'Everton',slug:'everton',national:false},lineups:{home:{start,subs}},events:[]};
test('published lineups preserve starter and bench roles before kickoff and exclude only from a complete sheet',()=>{
 assert.equal(participation(d,'alexis',{},tracked).role,'starter');
 assert.equal(participation(d,'KOR/test',{},tracked).state,'bench');
 const absent={...tracked,'JPN/test':{...tracked['JPN/test'],name:'Missing Japanese'}};
 assert.equal(participation(d,'JPN/test',{},absent).state,'not_selected');
 assert.equal(participation({...d,lineups:{home:{start,subs:[]}}},'JPN/test',{},absent).state,'unknown');
 assert.equal(participation(d,'other',{},tracked).state,'unknown');
 const on={...d,status:'2H',events:[{side:'home',type:'subst',player:'Alexis Mac Allister',assist:'Example Korean',minute:65}]};
 assert.deepEqual([participation(on,'alexis',{},tracked).role,participation(on,'alexis',{},tracked).state],['starter','off']);
 assert.deepEqual([participation(on,'KOR/test',{},tracked).role,participation(on,'KOR/test',{},tracked).state],['bench','on']);
});
test('discovered club matches combine own and rival players without duplicating the manually listed fixture',()=>{
 const now=Date.parse('2026-12-30T19:00:00Z'),manual=[{id:'manual',date:'2026-12-30',time:'17:00',label:'Liverpool vs Everton',teams:['Liverpool','Everton'],players:['alexis'],status:'scheduled'}];
 const rows=liveAgenda([d],tracked,manual,now);
 assert.equal(rows.length,1);assert.equal(rows[0].id,'manual');
 assert.deepEqual(rows[0].players,['alexis','KOR/test','JPN/test']);
 assert.equal(rows[0].playerNames['KOR/test'].op,'KOR');
 assert.equal(snapshot(rows[0],d,{},now,tracked).players[1].role,'bench');
});
