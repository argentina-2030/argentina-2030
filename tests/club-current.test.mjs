import test from 'node:test';
import assert from 'node:assert/strict';
import {playersForMatch,mergeObservation,refreshClubCurrent,currentView,rivalIdentity,rivalRoster,refreshRivalProfile} from '../src/lib/club-current.mjs';
import {injuryEvidence} from '../src/lib/live.mjs';
import seed from '../src/seed/editorial.json' with {type:'json'};
const now=Date.parse('2026-12-26T20:05:00Z');
const store=()=>{const map=new Map();return {get:async k=>structuredClone(map.get(k)),setJSON:async(k,v)=>map.set(k,structuredClone(v))}};
const arg={id:'alexis',key:'alexis',name:'Alexis Mac Allister',club:'Liverpool',slug:'alexis-mac-allister',verifiedSlug:'alexis-mac-allister'};
const kor={key:'KOR/kim-min-jae',id:'kim-min-jae',op:'KOR',name:'Kim Min-jae',club:'Bayern',clubSlug:'bayern',verifiedSlug:'kim-min-jae'};
const final={mid:99,start_at:'2026-12-26 17:30:00+00',status:'FT',home:{name:'Liverpool',slug:'liverpool',national:false,score:2},away:{name:'Bayern',slug:'bayern',national:false,score:1},lineup_home:[{name:'Alexis Mac Allister',slug:'alexis-mac-allister',minutes:90,rating:7.4,goals:1,assists:0}],lineup_away:[{name:'Kim Min-jae',slug:'kim-min-jae',minutes:0,rating:0}],injuries:[]};
test('verified club final only; minutes, rating, goals, zero minutes; reject false identity and national team',()=>{
 const r=playersForMatch(final,[arg,kor,{...arg,id:'other',key:'other',name:'Other Mac Allister',verifiedSlug:'other'}]);
 assert.equal(r.length,2);assert.equal(r[0].match.min,90);assert.equal(r[0].match.goals,1);assert.equal(r[1].match.min,0);assert.equal(r[1].match.rating,null);
 assert.equal(playersForMatch({...final,status:'2H'},[arg]).length,0);
 assert.equal(playersForMatch({...final,away:{...final.away,national:true}},[arg]).length,0);
 const twice=mergeObservation(mergeObservation({},r[0],now),r[0],now+1000);assert.equal(twice.matches.length,1);
 const delayed=mergeObservation(twice,{...r[0],match:{...r[0].match,rating:null}},now+1200);assert.equal(delayed.matches[0].rating,7.4);
});
test('public dated injury is an observation, not a prognosis; later participation clears the dated alert',()=>{
 const p={sidelined:[{type:'Injury',start:'2026-12-20',end:'2027-01-12'}],form:[]};
 assert.equal(injuryEvidence(p,'p',now).status,'duda');
 assert.equal(injuryEvidence({...p,form:[{date:'2026-12-24',min:20}]},'p',now),null);
 const r=playersForMatch({...final,injuries:[{side:'away',player:'Kim Min-jae',reason:'Injury'}]},[kor])[0];assert.equal(r.availability.status,'duda');
 assert.equal(mergeObservation(mergeObservation({},r,now),{...r,availability:null,match:{...r.match,date:'2026-12-27',min:90}},now+864e5).availability,undefined);
});
test('poll discovers finals in background, preserves cached match on source failure and exposes initial rivals',async()=>{
 const db=store(),editorial={...seed,clubs:{alexis:'Liverpool'}},daily={profiles:{alexis:{club:'Liverpool',clubSlug:'liverpool',slug:arg.slug}}};
 const fetcher=async u=>Response.json({data:u.includes('/matches?')?[final]:final});
 await refreshClubCurrent(db,editorial,daily,[arg],{now,fetcher,pause:async()=>{}});
 const v=await currentView(db,editorial,daily,now);assert.equal(v.arg.alexis.matches[0].min,90);assert(v.rivals.KOR.some(p=>p.id==='lee-kang-in'&&p.matches.length));assert(v.rivals.JPN.some(p=>p.id==='kaoru-mitoma'&&p.availability));
 await refreshClubCurrent(db,editorial,daily,[arg],{now:now+600000,fetcher:async()=>new Response('',{status:503}),pause:async()=>{}});
 const after=await currentView(db,editorial,daily,now+600000);assert.equal(after.online,false);assert.equal(after.arg.alexis.matches[0].goals,1);
 assert(rivalRoster(editorial,now).length>=54);
});
test('rival identity requires name and nationality; opponent profile cadence keeps old proof',async()=>{
 assert(rivalIdentity(kor,{name:'Min-jae Kim',nationality:{name:'South Korea'}}));assert(!rivalIdentity(kor,{name:'Kim Min-jae',nationality:{name:'Japan'}}));
 const db=store(),p=rivalRoster(seed,now)[0];
 await refreshRivalProfile(db,seed,{now,fetcher:async()=>Response.json({data:{name:p.name,nationality:{name:'South Korea'},club:{name:p.club},form:[]}})});
 assert.equal((await db.get('profiles')).players[p.key].name,p.name);
});
