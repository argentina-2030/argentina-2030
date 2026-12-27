import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const template=fs.readFileSync('scripts/offline-sw.template.js','utf8');
const files=['/','/style.css','/game.js','/Argentina-2030.html','/banco','/banco-manifest.json'];
function worker(fail=false,online=false){
 const handlers={},stores=new Map([['argentina-2030-shell-old',new Map()],['argentina-banco-v4',new Map()]]);
 const scope='https://example.test';
 const path=p=>new URL(typeof p==='string'?p:p.url,scope).pathname;
 let claimed=false,skipped=false,network=0;
 const caches={keys:async()=>[...stores.keys()],delete:async k=>stores.delete(k),open:async k=>{
  if(!stores.has(k))stores.set(k,new Map());const m=stores.get(k);
  return {addAll:async requests=>{if(fail)throw Error('missing asset');for(const r of requests)m.set(path(r),'cached:'+path(r))},match:async p=>m.get(path(p))};
 }};
 const self={location:{origin:scope},skipWaiting:async()=>{skipped=true},clients:{claim:async()=>{claimed=true}},addEventListener:(n,h)=>handlers[n]=h};
 vm.runInNewContext(template.replace('__OFFLINE_VERSION__','test').replace('__OFFLINE_FILES__',JSON.stringify(files)),{self,caches,URL,Request,fetch:async()=>{network++;if(!online)throw Error('offline');return {ok:true,text:'online'}}});
 function run(n,event={}){let promise;handlers[n]({...event,waitUntil:p=>{promise=p},respondWith:p=>{promise=p}});return promise}
 return {run,stores,stats:()=>({claimed,skipped,network})};
}
test('offline installation caches the complete shell atomically and preserves the bench cache',async()=>{
 const w=worker();await w.run('install');await w.run('activate');
 assert(w.stats().claimed&&w.stats().skipped);
 assert(w.stores.has('argentina-banco-v4'));assert(!w.stores.has('argentina-2030-shell-old'));
 for(const p of files)assert.equal(await w.run('fetch',{request:new Request('https://example.test'+p)}),'cached:'+p);
 assert.equal(await w.run('fetch',{request:new Request('https://example.test/index.html')}),'cached:/');
 assert.equal(await w.run('fetch',{request:new Request('https://example.test/banco.html')}),'cached:/banco');
 assert.equal(w.stats().network,files.length+2);
 for(const p of ['/api/health','/api/chat','/banco-sw.js'])assert.equal(w.run('fetch',{request:new Request('https://example.test'+p)}),undefined);
 assert.equal(w.run('fetch',{request:new Request('https://example.test/',{method:'POST'})}),undefined);
 let status;await w.run('message',{data:{type:'ARG_OFFLINE_STATUS'},ports:[{postMessage:d=>{status=d}}]});
 assert.equal(status.ready,true);
 w.stores.get('argentina-2030-shell-test').delete('/banco');
 await w.run('message',{data:{type:'ARG_OFFLINE_STATUS'},ports:[{postMessage:d=>{status=d}}]});
 assert.equal(status.ready,false);
});
test('online requests prefer the live version even when a complete older copy is cached',async()=>{const w=worker(false,true);await w.run('install');await w.run('activate');for(const p of files)assert.equal((await w.run('fetch',{request:new Request('https://example.test'+p)})).text,'online');assert.equal(w.stats().network,files.length);});
test('a failed download cannot activate an incomplete shell',async()=>{
 const w=worker(true);await assert.rejects(w.run('install'));assert.equal(w.stats().skipped,false);
 assert(!w.stores.has('argentina-2030-shell-test'));assert(w.stores.has('argentina-2030-shell-old'));
});
test('reopening the game preserves the existing squad in BOTH ordinary online and offline sessions',()=>{
 const js=fs.readFileSync('public/game.js','utf8');
 const source=js.slice(js.indexOf("const OFFLINE_KEY="),js.indexOf('function restoreRoster'));
 for(const opts of [{file:true},{online:false},{standalone:true},{prepared:true},{display:true},{}]){
  let clears=0;const navigator={onLine:opts.online??true,standalone:!!opts.standalone};
  vm.runInNewContext(source+'\nbeginRosterSession()',{
   location:{protocol:opts.file?'file:':'https:'},navigator,window:{matchMedia:()=>({matches:!!opts.display})},
   storage:()=>opts.prepared?{}:null,state:{squad:['p'],match:null},clearSquad:()=>{clears++}
  });
  assert.equal(clears,0);
 }
});
test('build makes a complete standalone download and fingerprints the installable web shell',()=>{
 const index=fs.readFileSync('public/index.html','utf8'),manifest=JSON.parse(fs.readFileSync('public/manifest.webmanifest','utf8'));
 assert.match(index,/data-action="offlinemodal">Modo avión/);assert.equal(manifest.display,'standalone');
 for(const i of manifest.icons)assert(fs.existsSync('public'+i.src));
 if(!fs.existsSync('public/offline-sw.js'))execFileSync(process.execPath,['scripts/build.mjs']);
 const sw=fs.readFileSync('public/offline-sw.js','utf8');
 assert.match(sw,/VERSION='[a-f0-9]{16}'/);
 for(const name of ['players','reality','rival-scout','position-data','share-image','setpieces','game'])assert(sw.includes('/'+name+'.js'));
 assert(sw.includes('"/banco"'));assert(sw.includes('"/banco-manifest.json"'));assert.match(fs.readFileSync('public/banco.html','utf8'),/href="\/">← Volver a Argentina 2030/);
 const html=fs.readFileSync('public/Argentina-2030.html','utf8');assert(!html.split('</head>')[0].includes('<link rel="manifest"'));assert.match(html,/Modo avión/);
});
test('the airplane panel shares the exact selected plan and saved drill, without navigating, replacing the roster or changing the working fixture',()=>{
 const js=fs.readFileSync('public/game.js','utf8');
 const code=js.slice(js.indexOf('function shareOfflinePlan(){'),js.indexOf('function offlineModal(){'));
 const vals={'#offline-plan-choice':{value:'mar-2'},'#offline-training-choice':{value:'two'}};
 const state={squad:['a','b'],fixtures:[{slot:'mar-1',op:'KOR'},{slot:'mar-2',op:'JPN'}],trainings:[{id:'one',tokens:[]},{id:'two',tokens:[{kind:'ball',x:55,y:40}]}]};
 const calls=[];
 const context=vm.createContext({state,cleanDrill:d=>d,planSlot:'mar-1',$:s=>vals[s],exportTacticalImage:(...args)=>calls.push([...args,context.planSlot]),drillPNG:(...args)=>calls.push(args)});
 vm.runInContext(code+'\nshareOfflinePlan();shareOfflineTraining()',context);
 assert.equal(calls[0][0],'plan');assert.equal(calls[0][1],true);assert.equal(calls[0][2],'mar-2');
 assert.equal(context.planSlot,'mar-1');assert.equal(calls[1][0],'share');assert.equal(calls[1][1],state.trainings[1]);assert.deepEqual(state.squad,['a','b']);
 assert.match(js,/planSlot=storage\('argentina2030-plan-slot',''\)/);
});
test('reconnection preserves the editing state without prompting the user to share or navigating',()=>{
 const js=fs.readFileSync('public/game.js','utf8'),code=js.slice(js.indexOf('function offlineConnectionChanged(){'),js.indexOf("window.addEventListener('online',offlineConnectionChanged)"));
 const notices=[],note={},nav={onLine:true},ctx=vm.createContext({navigator:nav,updateShell(){},$:()=>note,offlineShareMessage:()=>nav.onLine?'conectado':'sin conexión',activeChatRoom:()=>false,loadDailyData(){},loadWeekly(){},storage:()=>null,OFFLINE_KEY:"offline",notify:s=>notices.push(s)});
 vm.runInContext(code,ctx);nav.onLine=false;ctx.offlineConnectionChanged();assert.equal(note.textContent,'sin conexión');nav.onLine=true;ctx.offlineConnectionChanged();assert.equal(note.textContent,'conectado');assert.equal(notices.length,0);ctx.offlineConnectionChanged();assert.equal(notices.length,0);
});
