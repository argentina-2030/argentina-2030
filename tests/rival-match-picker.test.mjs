import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
const src=read('rival-match-picker.js');

function setup(titles,viewport=1000){
  let top=160;let scrolled=0;let change,navigations=0,mount;
  class Element{
    constructor(){this.children=[];this.attrs={};this.events={};this.hidden=false;this.classList={toggle:(name,value)=>{this[name]=value}};this.style={setProperty:(k,v)=>{this[k]=v}};}
    append(...nodes){for(const n of nodes){n.parentElement=this;this.children.push(n);}}
    after(n){const p=this.parentElement;n.parentElement=p;p.children.splice(p.children.indexOf(this)+1,0,n);}
    setAttribute(k,v){this.attrs[k]=v;}
    addEventListener(k,fn){this.events[k]=fn;}
    dispatchEvent(e){this.events[e.type]?.(e);}
    focus(){}
    contains(n){return n===this||this.children.some(c=>c.contains(n));}
    getBoundingClientRect(){return {top,bottom:top+44};}
    querySelector(s){if(s.includes('#rival-match'))return this.select;
      return this.children.find(c=>c.className?.split(' ').includes(s.slice(1)));}
  }
  const view=new Element(),head=new Element();
  function render(selected=0){
    const section=new Element(),header=new Element(),select=new Element();
    view.children=[];view.append(section);section.append(header);header.append(select);view.select=select;
    select.options=titles.map((textContent,i)=>({value:String(i),textContent,selected:i===selected}));
    select.value=String(selected);
    select.addEventListener('change',e=>{change={value:select.value,bubbles:e.bubbles};top=195;render(Number(select.value));mount();});
  }
  const doc={getElementById:()=>view,head,createElement:()=>new Element(),addEventListener(){}};
  const win={innerWidth:viewport,innerHeight:750,addEventListener(){},scrollBy({top:delta}){scrolled+=delta;top-=delta;}};
  render();
  vm.runInNewContext(src,{document:doc,window:win,MutationObserver:class{constructor(fn){mount=fn;}observe(){}},Event:class{constructor(type,opts){this.type=type;Object.assign(this,opts);}}});
  function controls(){const wrapper=view.children[0].children[0].children[1];return {wrapper,toggle:wrapper.children[0],list:wrapper.children[1]};}
  function click(item){let stopped=false;const e={stopPropagation(){stopped=true;}};for(let x=item;x&&!stopped;x=x.parentElement)x.events.click?.(e);if(!stopped)navigations++;}
  return {controls,click,refresh:()=>{render();mount()},get result(){return {change,navigations,scrolled,top}}};
}
test('desktop and phone match menus never trigger navigation, retain screen position on change, and stay open through a refresh',()=>{
  for(const width of [1200,390]){
    const pick=setup(['Catar','Arabia Saudita','Uzbekistán','Venezuela','Uruguay','Ecuador'],width);
    let {toggle,list}=pick.controls();assert.equal(list.hidden,true);
    pick.click(toggle);assert.equal(list.hidden,false);assert.equal(list.children.length,6);
    assert.equal(toggle.attrs['aria-expanded'],'true');assert.equal(pick.result.navigations,0);
    pick.refresh();
    ({list}=pick.controls());assert.equal(list.hidden,false);
    pick.click(list.children[4]);
    assert.deepEqual(pick.result.change,{value:'4',bubbles:true});
    ({toggle,list}=pick.controls());assert.equal(toggle.children[0].textContent,'Uruguay');
    assert.equal(list.hidden,true);assert.equal(list.children[4].attrs['aria-current'],'true');
    assert.equal(pick.result.navigations,0);assert.equal(pick.result.scrolled,35);assert.equal(pick.result.top,160);
  }
});
test('all populated Asian and Copa dossiers use the same picker with their actual stored matches',()=>{
  const ctx=vm.createContext({window:{}});
  for(const file of ['reality.js','position-data.js','copa-2028.js'])vm.runInContext(read(file),ctx);
  const reports={...ctx.ARG_COPA.scout,...ctx.window.ARG_REALITY.opponents};
  for(const [id,report] of Object.entries(reports)){
    const titles=Array.from(report.matches||[],m=>m.title);if(!titles.length)continue;
    const pick=setup(titles,390);const {toggle,list}=pick.controls();pick.click(toggle);
    assert.equal(list.children.length,titles.length,id);
    assert.equal(list.children[0].children[0].textContent,titles[0],id);
    pick.click(list.children.at(-1));assert.equal(pick.controls().toggle.children[0].textContent,titles.at(-1),id);
    assert.equal(pick.result.navigations,0,id);
  }
});
test('same anchored selector is included in web and standalone offline build',()=>{
  assert.match(read('index.html'),/rival-match-picker\.js\?v=2/);
  assert.match(read('Argentina-2030.html'),/const nextKey=JSON\.stringify\(options\.map/);
  assert.match(read('offline-sw.js'),/\/rival-match-picker\.js/);
  assert.match(src,/\.rival-match-options\{position:absolute/);
});
