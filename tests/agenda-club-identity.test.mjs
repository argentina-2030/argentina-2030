import test from 'node:test';
import assert from 'node:assert/strict';
import {fromFixtures,mergeAgenda} from '../src/lib/agenda-refresh.mjs';
import {sameClub,currentClub} from '../src/lib/club-identity.mjs';
import {matchFor,participation} from '../src/lib/club-live.mjs';
import seed from '../src/seed/editorial.json' with {type:'json'};
import {dailyRoster} from '../src/lib/weekly.mjs';
const now=Date.parse('2026-12-27T18:00:00Z'),tracked=dailyRoster(seed);
const profile=club=>({status:'ok',updated:now,club,clubSlug:club.toLowerCase().replaceAll(' ','-')});
const stale={cuti:profile('Tottenham Hotspur'),rulli:profile('Olympique de Marseille'),balerdi:profile('Olympique de Marseille'),medina:profile('Olympique de Marseille'),enzo:profile('Chelsea Football Club'),dibu:profile('Aston Villa'),senesi:profile('Bournemouth')};
const fixture=(mid,date,home,away)=>({mid,start_at:date,home:{name:home,slug:home.toLowerCase().replaceAll(' ','-'),national:false},away:{name:away,slug:away.toLowerCase().replaceAll(' ','-'),national:false},status:'NS'});
test('current editorial clubs override stale provider registrations and aliases are exact',()=>{
 assert.equal(currentClub('rulli',seed.clubs,stale,now),'Manchester City');
 assert(sameClub('Atlético de Madrid','Club Atlético de Madrid S.A.D.'));
 assert(sameClub('Roma','Associazione Sportiva Roma'));
 assert(sameClub('Benfica','Sport Lisboa e Benfica'));
 assert(!sameClub('Manchester City','Manchester United'));
 assert(!sameClub('Chelsea','Chelsea U21'));
 assert(!sameClub('Bayer Leverkusen','Bayern Munich'));
 const rows=fromFixtures([fixture(1,'2026-12-29T19:30:00Z','Tottenham Hotspur Football Club','Brighton and Hove Albion Football Club'),fixture(2,'2027-01-02T16:00:00Z','Brest','Olympique de Marseille'),fixture(3,'2026-12-29T20:15:00Z','Everton','Manchester City Football Club')],stale,now,tracked,seed.clubs);
 assert.deepEqual(rows.find(m=>m.providerMid===1).players,['senesi']);
 assert(!rows.some(m=>m.providerMid===2));
 assert.deepEqual(new Set(rows.find(m=>m.providerMid===3).players),new Set(['rulli','enzo']));
});
test('existing wrong agenda rows are cleaned immediately, no player attached to old club and no duplicate',()=>{
 const bad= [
  {id:'old-tot',date:'2026-12-29',time:'16:30',teams:['Tottenham Hotspur Football Club','Brighton and Hove Albion Football Club'],players:['cuti'],label:'Tottenham · Cristian Romero',status:'scheduled',providerMid:1},
  {id:'old-om',date:'2027-01-02',time:'13:00',teams:['Stade Brestois','Olympique de Marseille'],players:['rulli','balerdi','medina'],label:'Marsella · Rulli, Balerdi',status:'scheduled',providerMid:2},
  {id:'old-che',date:'2026-12-27',time:'11:00',teams:['Coventry','Chelsea Football Club'],players:['enzo'],label:'Chelsea · Enzo',status:'finished',providerMid:3,score:'1 – 3'},
  {id:'wrong-mu',date:'2026-12-30',time:'16:30',teams:['Manchester United','Brentford'],players:['licha'],label:'United vs Brentford',status:'scheduled',providerMid:4},
  {id:'old-av',date:'2027-01-02',time:'14:30',teams:['Association Football Club Bournemouth','Aston Villa Football Club'],players:['dibu','senesi'],label:'Bournemouth vs Villa',status:'scheduled',providerMid:5}
 ];
 const rows=mergeAgenda(seed.clubAgenda,{days:{cache:bad}},now,{clubs:seed.clubs,profiles:stale,tracked});
 assert(!rows.some(m=>m.id==='old-om'||m.id==='wrong-mu'||m.label.includes('Marsella')));
 const tot=rows.filter(m=>m.date==='2026-12-29'&&m.teams?.some(t=>sameClub(t,'Tottenham')));
 assert.equal(tot.length,1);assert.deepEqual(tot[0].players,['senesi']);
 const che=rows.filter(m=>m.date==='2026-12-27'&&m.teams?.some(t=>sameClub(t,'Chelsea')));
 assert.equal(che.length,1);assert.deepEqual(new Set(che[0].players),new Set(['dibu','anselmino','valentin']));
 assert.equal(che[0].status,'finished');assert.equal(che[0].providerMid,3);
 const av=rows.find(m=>m.date==='2027-01-02'&&m.teams?.some(t=>sameClub(t,'Aston Villa')));
 assert.deepEqual(new Set(av.players),new Set(['soler','garnacho']));
 assert(rows.some(m=>m.date==='2026-12-30'&&m.teams?.includes('Sunderland')&&m.players.includes('licha')));
});
test('explicit fixture identity rejects the wrong opponent and live lineup does not credit an old club',()=>{
 const m=seed.clubAgenda.find(m=>m.id==='club-2026-12-30-united');
 assert.equal(matchFor(m,[fixture(8,'2026-12-30T19:30:00Z','Manchester United Football Club','Brentford')],seed.clubs),null);
 assert.equal(matchFor(m,[fixture(9,'2026-12-30T19:30:00Z','Manchester United Football Club','Sunderland')],seed.clubs).mid,9);
 const old={status:'LIVE',home:{name:'Tottenham Hotspur'},away:{name:'Brighton'},lineups:{home:{start:[{name:'Cristian Romero'}],subs:[]}}};
 assert.equal(participation(old,'cuti',seed.clubs).state,'unknown');
});
