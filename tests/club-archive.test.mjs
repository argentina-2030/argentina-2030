import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {appearance,writeArchive,archiveProfile,archiveMatchRows,archiveCached,archiveView,monday} from '../src/lib/club-archive.mjs';
import seed from '../src/seed/editorial.json' with {type:'json'};
function makeDB(){const sql=new DatabaseSync(':memory:');sql.exec(fs.readFileSync(new URL('../migrations/0002_club_minutes.sql',import.meta.url),'utf8'));const wrap=(q,a=[])=>({bind:(...v)=>wrap(q,v),run:async()=>sql.prepare(q).run(...a),all:async()=>({results:sql.prepare(q).all(...a)}),first:async()=>sql.prepare(q).get(...a)||null});return {prepare:wrap}}
const t=Date.parse('2026-12-26T20:00:00Z'),p={id:'alexis',name:'Alexis Mac Allister',priority:true},k={id:'lee-kang-in',name:'Lee Kang-in',op:'KOR',club:'Atlético'};
const m={date:'2026-12-26',club:'Liverpool',opponent:'Hull',minutes:90,goals:1,source:'Test público',url:'https://example.com/match'};
test('archive keys by team/player/day; retains multiple weeks and reconciles the same fixture; distinguishes confirmed zero from missing',async()=>{
 const db=makeDB();assert.equal(monday('2026-12-26'),'2026-12-21');
 await writeArchive(db,[appearance(p,m,{rank:3,now:t}),appearance(p,{...m,date:'2026-12-19',minutes:45},{now:t}),appearance(k,{...m,club:'Atlético',minutes:0},{now:t})]);
 await writeArchive(db,[appearance(p,{...m,minutes:80},{rank:1,now:t+1000}),appearance(p,m,{rank:3,now:t+1000}),appearance(p,{...m,date:'2026-12-24',minutes:null},{now:t})]);
 const a=await archiveView(db,seed,'ARG','2026-12-21',t);assert.equal(a.report.rows.find(x=>x.id==='alexis').matches.filter(x=>x.date==='2026-12-26').length,1);assert(a.history.some(h=>h.player==='alexis'&&h.week==='2026-12-14'&&h.minutes===45));
 const b=await archiveView(db,seed,'KOR','2026-12-21',t);assert.equal(b.report.rows.find(x=>x.id==='lee-kang-in').matches[0].minutes,0);assert(b.history.some(h=>h.player==='son-heung-min'&&h.minutes===null));
});
test('profile includes verified club participation and explicit zero; excludes national matches; another team remains archived after opponent changes',async()=>{
 const db=makeDB(),own={name:'Atlético',slug:'atletico',national:false},other={name:'Club',slug:'club',national:false};
 await archiveProfile(db,k,{club:own,form:[{mid:2,date:'2026-12-24T17:00:00Z',side:'home',home:own,away:other,min:0,hs:1,as:0},{mid:3,date:'2026-12-23T17:00:00Z',side:'home',home:{name:'Korea',slug:'korea',national:true},away:{name:'Japan',slug:'japan',national:true},min:90,hs:2,as:0}]},'lee-kang-in',t);
 const later={...seed,matches:{'mar-1':{op:'BRA',status:'Confirmado',date:'2027-06-07'}},rivalRoster:{BRA:[{id:'b',name:'Brazil player',slug:'b',club:'Club',nationality:'Brazil'}]},rivalClubEvidence:[]};
 const q=await archiveView(db,later,'KOR','2026-12-21',Date.parse('2027-05-01T17:00:00Z'));assert(q.teams.includes('KOR'));assert.equal(q.report.rows[0].matches.length,1);assert.equal(q.report.rows[0].matches[0].minutes,0);
});
test('backfill retains editorial and match observations from the automatic poll, independent of the current cache',async()=>{
 const db=makeDB();
 await archiveCached(db,seed,{profiles:{}},{rivals:{JPN:{'daizen-maeda':{updatedAt:t,club:'Ipswich Town',matches:[{...m,mid:8,club:'Ipswich Town',opponent:'Brentford',min:24,minutes:24,clubMatch:true}]}}}},{players:{}},t);
 await archiveMatchRows(db,[{id:'kuryu-matsuki',name:'Kuryu Matsuki',op:'JPN',club:'Southampton',match:{...m,club:'Southampton',opponent:'Charlton',min:9,minutes:9}}],t);
 const q=await archiveView(db,{...seed,rivalClubEvidence:[],activity:[]},'JPN','2026-12-21',t);
 assert.equal(q.report.rows.find(x=>x.id==='daizen-maeda').matches[0].minutes,24);assert.equal(q.report.rows.find(x=>x.id==='kuryu-matsuki').matches[0].minutes,9);
 assert(q.history.some(x=>x.player==='takefusa-kubo'&&x.week==='2026-12-14'&&x.minutes===43+31)); // 18 + 56 = 74
 assert(q.lastArchived>0);
});
test('migration copies existing automatic observations and published seed; applying it again does not duplicate minutes',()=>{
 const db=new DatabaseSync(':memory:');
 for(const name of ['0001_initial','0002_club_minutes'])db.exec(fs.readFileSync(new URL('../migrations/'+name+'.sql',import.meta.url),'utf8'));
 db.prepare("INSERT INTO kv(namespace,key,value,updated_ms) VALUES('club-current','current',?,?)").run(JSON.stringify({arg:{},rivals:{JPN:{'daizen-maeda':{updatedAt:t,matches:[{...m,mid:502548,club:'Ipswich Town',opponent:'Brentford',clubMatch:true,min:24,minutes:undefined}]}}}}),t);
 const migration=fs.readFileSync(new URL('../migrations/0003_club_minutes_seed.sql',import.meta.url),'utf8');db.exec(migration);db.exec(migration);
 assert.equal(db.prepare("SELECT SUM(minutes) n FROM club_minutes WHERE team='JPN' AND player='daizen-maeda' AND day='2026-12-26'").get().n,24);
 assert.equal(db.prepare("SELECT SUM(minutes) n FROM club_minutes WHERE team='KOR' AND player='lee-kang-in' AND week='2026-12-14'").get().n,146);
});
