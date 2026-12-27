import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {normalizeFootballPosition,parseProfile} from '../src/lib/live.mjs';
import {playersForMatch,currentView} from '../src/lib/club-current.mjs';
import editorial from '../src/seed/editorial.json' with {type:'json'};
const js=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8'),reality=fs.readFileSync(new URL('../public/reality.js',import.meta.url),'utf8');
const part=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)+a.length));
const ctx=vm.createContext({window:{},escape:s=>String(s??''),block:(title,body)=>title+body,clubCurrent:{rivals:{}},rivalClubExpanded:false});
vm.runInContext(reality,ctx);
vm.runInContext(part('function currentMatchText','let rivalClubExpanded='),ctx);
const reports=ctx.window.ARG_REALITY.opponents;
test('reference XI prioritizes repeated verified starts, resolves Korea IDs and Japan shirt numbers, never guesses',()=>{
 for(const r of Object.values(reports)){
  const q=ctx.rivalStarterReference(r);
  assert.equal(q.sample,2);assert.equal(q.players.length,11);assert.equal(new Set(q.players.map(x=>x.p.name)).size,11);
  assert(q.players.every((x,i)=>!i||q.players[i-1].starts>=x.starts));
 }
 const q=ctx.rivalStarterReference(reports.KOR);
 const repeat=q.players.filter(x=>x.starts===2).map(x=>x.p.name);
 assert.deepEqual(new Set(repeat),new Set(['Kim Min-jae','Hwang In-beom','Lee Kang-in','Son Heung-min']));
 assert.equal(ctx.rivalStarterReference({roster:reports.KOR.roster,matches:[{date:'2026-12-27',lineup:['no-id']}]}).sample,0);
 const view=ctx.rivalClubPanel('KOR',reports.KOR);assert.match(view,/Titulares de referencia/);assert(view.indexOf('Kim Min-jae')<view.indexOf('Ver seguimiento de todos los jugadores'));assert.match(view,/Titular 2\/2/);assert.match(view,/Sin partido registrado/);assert.match(view,/Kim Seung-gyu/);
 assert(js.indexOf('rivalClubPanel(f.op,r)+')<js.indexOf('rivalRosterSection(r,f.op,fed)+'));
});
test('position group and actual club match role are separate; no role invented for missing or zero-minute appearances',()=>{
 assert.equal(ctx.rivalFollowGroup({name:'Kim Min-jae'},reports.KOR.roster),'Defensor');
 assert.equal(ctx.rivalFollowGroup({name:'Son Heung-min'},reports.KOR.roster),'Delantero');
 assert.equal(ctx.rivalFollowGroup({name:'Future opponent',position:'Lateral derecho'},[]),'Defensor');
 assert.equal(ctx.rivalFollowGroup({name:'Future opponent',position:'Arquero'},[]),'Arquero');
 assert.equal(ctx.rivalFollowGroup({name:'Future opponent',position:'Mediocampista central'},[]),'Mediocampista');
 assert.equal(ctx.rivalFollowGroup({name:'Unknown'},[]),'No registrado');
 assert.match(ctx.rivalFollowMatch({min:89,position:'Lateral izquierdo'}),/Puesto: Lateral izquierdo/);
 assert.match(ctx.rivalFollowMatch({min:90}),/Puesto no registrado/);
 assert.match(ctx.rivalFollowMatch({min:0,position:'Defensor'}),/Sin ingresar/);
 assert.doesNotMatch(ctx.rivalFollowMatch({min:0,position:'Defensor'}),/Puesto: Defensor/);
});
test('public profile and match parser preserve explicit roles but do not infer from a profile',()=>{
 assert.equal(normalizeFootballPosition('center-back'),'Defensor central');
 assert.equal(normalizeFootballPosition({name:'Right Back'}),'Lateral derecho');
 assert.equal(normalizeFootballPosition('DC'),null);
 assert.equal(normalizeFootballPosition('unknown'),null);
 const now=Date.parse('2026-12-27T12:00:00Z');
 const p=parseProfile({name:'Test',position:'Defender',form:[{date:'2026-12-26',min:90,position:'CB'},{date:'2026-12-24',min:45}]},'test',now);
 assert.equal(p.position,'Defensor');assert.equal(p.matches[0].position,'Defensor central');assert.equal(p.matches[1].position,null);
 const fixture={mid:1,start_at:'2026-12-26 17:30:00+00',status:'FT',home:{name:'A',slug:'a',national:false},away:{name:'B',slug:'b',national:false},lineup_home:[{name:'Test',minutes:90,position:'RB'},{name:'Reserve',minutes:0,position:'GK'}]};
 const rows=playersForMatch(fixture,[{name:'Test',id:'test',key:'test',club:'A'},{name:'Reserve',id:'reserve',key:'reserve',club:'A'}]);
 assert.equal(rows[0].match.position,'Lateral derecho');assert.equal(rows[1].match.position,null);
});
test('official group becomes part of the same generic rival API and cached match role is kept',async()=>{
 const now=Date.parse('2026-12-27T12:00:00Z');
 const store={get:async key=>key==='profiles'?{players:{'KOR/kim-min-jae':{position:'Defensor',matches:[{date:'2026-12-19',clubMatch:true,min:90,position:'Defensor central'}]}},checks:{}}:null};
 const view=await currentView(store,editorial,{},now),p=view.rivals.KOR.find(p=>p.id==='kim-min-jae');
 assert.equal(p.group,'DEF');assert.equal(p.position,'Defensor');assert.equal(p.matches[0].position,'Defensor central');
});
