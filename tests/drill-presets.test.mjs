import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
let serial=0;
const context=vm.createContext({clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),mapName:p=>p.name,drillId:()=>`t${++serial}`});
vm.runInContext(source.match(/^function roleScore\(.*$/m)[0]+'\n'+source.slice(source.indexOf('const drillPresetTypes='),source.indexOf('function drillMakeRecord(')),context);
const preset=(type,players,starters=[],plan=[])=>JSON.parse(JSON.stringify(vm.runInContext('drillPresetTokens',context)(type,players,starters,plan)));
const roles=['POR','LE','DFC','DFC','LD','MD','MD','EI','MP','ED','DC'];
const group=r=>r==='POR'?'GK':['LE','LD','DFC'].includes(r)?'DEF':['MD','MC','MP'].includes(r)?'MID':'ATT';
const roster=Array.from({length:2},(_,i)=>roles.map((r,j)=>({id:'p'+i+'_'+j,name:r+' '+i+' '+j,roles:[r],group:group(r)}))).flat();
const counts=(tokens,color)=>tokens.filter(t=>t.color===color).length;
const unique=tokens=>new Set(tokens.filter(t=>t.kind==='player').map(t=>t.player)).size;
test('9v9+4 creates 9 celeste, 9 red, 4 yellow, no repeat players',()=>{
 const t=preset('nineplus4',roster);
 assert.equal(t.length,22);assert.equal(counts(t,'celeste'),9);assert.equal(counts(t,'rojo'),9);assert.equal(counts(t,'amarillo'),4);assert.equal(unique(t),22);assert.equal(t.filter(p=>p.kind==='vacant').length,0);
});
test('Pressing against build-up uses two opposed role-balanced 4-2-3-1 teams within one half',()=>{
 const t=preset('presion',roster);
 assert.equal(unique(t),22);assert.ok(t.every(p=>p.x>=3&&p.x<50));assert.equal(new Set(t.map(p=>p.x+','+p.y)).size,22);
 for(const color of ['celeste','rojo']) {const team=t.filter(t=>t.color===color);assert.equal(team.length,11);assert.deepEqual(team.map(t=>t.slotRole),roles);const keeper=team.find(t=>t.slotRole==='POR');assert.ok(color==='celeste'?keeper.x<10:keeper.x>40&&keeper.x<50);assert.equal(roster.find(p=>p.id===keeper.player).group,'GK');}
});
test('11v0 includes 28 players, prioritizes the actual XI and both pairs attack to the right',()=>{
 const extras=roles.slice(0,6).map((r,i)=>({id:'extra'+i,name:'Extra '+i,roles:[r],group:group(r)}));
 const t=preset('doble',[...roster,...extras],roster.slice(0,11).map(p=>p.id));
 assert.equal(t.length,28);assert.equal(unique(t),28);assert.equal(counts(t,'celeste'),11);assert.equal(counts(t,'blanco'),17);
 assert.deepEqual(new Set(t.filter(p=>p.color==='celeste').map(t=>t.player)),new Set(roster.slice(0,11).map(p=>p.id)));
 for(const color of ['celeste','blanco']){const players=t.filter(p=>p.color===color);assert.ok(players.filter(t=>t.slotRole==='POR').every(t=>t.x<25));assert.ok(players.filter(t=>t.slotRole==='DC').every(t=>t.x>75));}
});
test('incomplete selections keep vacant roles instead of inventing players',()=>{
 const limited=roster.filter(p=>p.group!=='GK').slice(0,12);
 for(const type of ['nineplus4','presion','doble']){const t=preset(type,limited);assert.equal(t.length,22);assert.equal(unique(t),12);assert.equal(t.filter(t=>t.kind==='vacant').length,10);assert.ok(t.filter(t=>t.slotRole==='POR').every(t=>t.kind==='vacant'));}
});
test('empty selection provides 22 editable vacancies',()=>{
 for(const type of ['nineplus4','presion','doble']){const t=preset(type,[]);assert.equal(t.length,22);assert.ok(t.every(t=>t.kind==='vacant'));}
});

test('11v0 copies every chosen starter to the exact custom plan position, even in unconventional roles',()=>{
 const lineup=roster.slice(0,11);
 const rotated=lineup.map((p,i)=>({role:roles[i],id:lineup[(i+3)%11].id,x:[11,25,30,28,30,50,54,74,77,79,91][i],y:[50,14,37,63,86,35,65,14,50,86,50][i]}));
 const t=preset('doble',roster,lineup.map(p=>p.id),rotated);
 for(const anchor of rotated){
  const starter=t.find(p=>p.player===anchor.id);
  assert.equal(starter.color,'celeste');assert.equal(starter.x,anchor.x);assert.equal(starter.y,anchor.y);
 }
 assert.equal(unique(t),22);
 // One placeholder or real reserve is paired with each anchor, and it stays visibly nearby.
 const backups=t.filter(p=>p.color==='blanco');
 for(const [i,p] of backups.entries()){
  assert.ok(Math.hypot(p.x-rotated[i].x,p.y-rotated[i].y)<=6.01);
  assert.ok(Math.hypot(p.x-rotated[i].x,p.y-rotated[i].y)>=3.5);
 }
});
test('plan snapshot rotates the actual with-ball board, preserves IDs and recognizes natural role',()=>{
 context.state={formation:'custom',lineup:roster.slice(0,11).map(p=>p.id)};
 context.formations={custom:roles.map((r,i)=>[r,15+i*6,72-i*4])};
 context.player=id=>roster.find(p=>p.id===id);
 context.boardsFor=()=>({attack:{}});
 context.boardPoint=(phase,i,id,board,formation)=>{
  assert.equal(phase,'attack');assert.equal(id,context.state.lineup[i]);assert.equal(formation,'custom');
  return {x:i===0?50:15+i*6,y:i===0?89:72-i*4};
 };
 const snapshot=JSON.parse(JSON.stringify(vm.runInContext('drillPlanSnapshot()',context)));
 assert.equal(snapshot[0].x,11);assert.equal(snapshot[0].y,50);assert.equal(snapshot[0].id,roster[0].id);
 assert.equal(snapshot[1].x,32);assert.equal(snapshot[1].y,21);
 const key=vm.runInContext('drillPresetRosterKey',context);
 const original=key(roster,context.state.lineup,snapshot);
 snapshot[1].x+=1;assert.notEqual(key(roster,context.state.lineup,snapshot),original);
});

test('pressing fills all 22 places even with a shortage of natural profiles, without putting outfield players in goal',()=>{
 const uneven=roster.map(p=>p.group==='GK'?p:{...p,group:'F',roles:['DC']});
 const t=preset('presion',uneven);
 assert.equal(unique(t),22);assert.ok(t.every(p=>p.x<50));assert.equal(t.filter(p=>p.kind==='vacant').length,0);
 for(const k of t.filter(p=>p.slotRole==='POR'))assert.equal(uneven.find(p=>p.id===k.player).group,'GK');
 const key=vm.runInContext('drillPresetRosterKey',context);
 assert.notEqual(key(roster,[],[],'presion'),key(roster,[],[]));
});

test('8v8+3 and 10v10+3 use the current roster with distinct players, positions and three colors',()=>{
 const players=[...roster,{id:'extra',name:'Extra',roles:['MC'],group:'MID'}];
 for(const [type,n] of [['eightplus3',8],['tenplus3',10]]){
  const t=preset(type,players);
  assert.equal(t.length,n*2+3);assert.equal(unique(t),n*2+3);
  assert.equal(counts(t,'celeste'),n);assert.equal(counts(t,'rojo'),n);assert.equal(counts(t,'amarillo'),3);
  assert.equal(new Set(t.map(p=>p.x+','+p.y)).size,t.length);
  for(const color of ['celeste','rojo']){const keepers=t.filter(p=>p.color===color&&p.slotRole==='POR');assert.equal(keepers.length,1);assert.equal(players.find(p=>p.id===keepers[0].player).group,'GK');}
  const incomplete=preset(type,players.filter(p=>p.group!=='GK').slice(0,12));
  assert.equal(incomplete.length,n*2+3);assert.equal(unique(incomplete),12);assert.ok(incomplete.filter(p=>p.slotRole==='POR').every(p=>p.kind==='vacant'));
 }
});
test('training shortcuts put design first and 11v0 second, with exactly one button for every preset',()=>{
 const nav=vm.createContext({escape:String,btn:(label,action)=>'<button data-action="'+action+'">'+label+'</button>'});
 vm.runInContext(source.slice(source.indexOf('const drillTypes='),source.indexOf('const drillShapes='))+'\n'+source.match(/^const drillPresetTypes=.*$/m)[0]+'\n'+source.slice(source.indexOf('function drillVersionLabel('),source.indexOf('function trainingView(')),nav);
 const render=vm.runInContext('drillExerciseNav',nav);
 const list=[{id:'a',type:'eightplus3',title:'8v8+3'},{id:'b',type:'eightplus3',title:'8v8+3'},{id:'c',type:'libre',title:'Entrenamiento'}];
 const html=render(list,list[0]),labels=[...html.matchAll(/<button[^>]*>([^<]+)<\/button>/g)].map(m=>m[1]);
 assert.deepEqual(labels.slice(0,6),['Diseñar entrenamiento','11v0 (doble posición)','8v8+3','9v9+4','10v10+3','Presión vs Salida']);
 assert.equal(labels.filter(l=>l==='8v8+3').length,1);
});
