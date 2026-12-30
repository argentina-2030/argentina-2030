import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync('public/game.js','utf8'),html=fs.readFileSync('public/index.html','utf8'),css=fs.readFileSync('public/style.css','utf8');
const part=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)+a.length));
test('mobile navigation contains four core destinations and a menu without replacing the desktop sidebar',()=>{
 for(const dest of ['home','squad','tactics','training']){
  assert.match(html,new RegExp('data-mobile-page="'+dest+'" data-action="nav:'+dest+'"'));
  assert.match(html,new RegExp('data-page="'+dest+'"'));
 }
 assert.match(html,/data-mobile-page="more" data-action="mobilemore"/);
 assert.match(html,/viewport-fit=cover/);
 assert.match(css,/\.mobile-tabbar,\.mobile-plan-tabs[^\n]*display:none/);
 assert.match(css,/@media\(max-width:760px\)/);
 assert.match(css,/--phone-safe:env\(safe-area-inset-bottom,0px\)/);
});
test('mobile navigation tracks the active page and preserves every secondary destination',()=>{
 const buttons=['home','squad','tactics','training','more'].map(key=>({dataset:{mobilePage:key},classList:{toggle(k,v){this[k]=v}},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}}));
 let menu;
 const context=vm.createContext({page:'share',document:{body:{dataset:{}},querySelectorAll:()=>buttons},modal:(title,content)=>{menu=content}});
 vm.runInContext(part('function mobileMore()','function tacticsView()'),context);
 context.updateMobileNavigation();
 assert.equal(buttons[4]['aria-current'],'page');assert.equal(buttons[1]['aria-current'],undefined);
 context.page='weekly';context.updateMobileNavigation();
 assert.equal(buttons[4]['aria-current'],'page');
 assert.equal(buttons[1]['aria-current'],undefined);
 context.mobileMore();
 for(const dest of ['rival','competition','follow','history','iglu','match','news','offline','settings'])assert.match(menu,new RegExp('mobilego:'+dest));
});
test('mobile tactical sections expose lineup, ABP and each of the four actual board phases',()=>{
 const context=vm.createContext({state:{lineup:['a','b'],squad:['a','b']}});
 vm.runInContext(part("let mobilePlanSection=","function mobileMore()"),context);
 let tabs=context.mobilePlanControls(),phases=context.mobilePhaseControls();
 assert.match(tabs,/Once · 2\/11/);
 for(const v of ['board','lineup','abp'])assert.match(tabs,new RegExp('mobileplan:'+v));
 for(const v of ['attack','defense','press','build'])assert.match(phases,new RegExp('mobilephase:'+v));
 assert.match(phases,/compareboards" aria-pressed="true">Ver una/);
 assert.match(phases,/mobilephase:attack" aria-pressed="false"/);
 vm.runInContext("compareBoards=false",context);
 phases=context.mobilePhaseControls();
 assert.match(phases,/compareboards" aria-pressed="false">Ver todas/);
 assert.match(phases,/mobilephase:attack" aria-pressed="true"/);
 assert.match(source,/if\(p==='tactics'\)\{compareBoards=true;mobilePlanSection='board'\}/);
 assert.doesNotMatch(css,/\.two-boards\[data-mobile-phase=/);
 assert.match(source,/data-board-phase="\\?['"]\+phase/);
 assert.match(source,/abpOpen\.add\(planKey\(planContext\(\)\)\)/);
});
test('training calendar and presets retain existing controls; bottom navigation reserves safe area and does not cover squad summary',()=>{
 assert.match(source,/mobilecalendar/);
 assert.match(source,/mobiletrainroster/);
 assert.match(source,/trainnew:libre/);
 assert.match(css,/\.training-calendar-wrap\[data-mobile-calendar="false"\]/);
 assert.match(css,/\.drill-presets\.drill-unified-presets\{[^}]*overflow-x:auto/);
 assert.match(css,/\.squad-page \.squad-summary\{position:sticky/);
 assert.match(css,/padding:14px 12px calc\(var\(--phone-nav\) \+ var\(--phone-safe\) \+ 22px\)/);
});
test('same mobile layout and actions are included in the offline build',()=>{
 const offline=fs.readFileSync('public/Argentina-2030.html','utf8');
 for(const fragment of ['data-mobile-page="training"','function mobilePhaseControls()','mobile-calendar-toggle','mobile-plan-body','--phone-nav:66px'])assert(offline.includes(fragment));
});
