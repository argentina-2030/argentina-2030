import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
const src=read('rival-match-picker.js');

test('match picker renders all options, keeps disclosure open on refresh and sends the existing change event',()=>{
  class Element{
    constructor(){this.children=[];this.attrs={};this.events={};this.hidden=false;}
    append(...nodes){for(const n of nodes){n.parentElement=this;this.children.push(n);}}
    after(n){const p=this.parentElement;n.parentElement=p;p.children.splice(p.children.indexOf(this)+1,0,n);}
    setAttribute(k,v){this.attrs[k]=v;}
    addEventListener(k,fn){this.events[k]=fn;}
    dispatchEvent(e){this.events[e.type]?.(e);}
    focus(){}
    querySelector(s){if(s.includes('#rival-match'))return this.select;
      return this.children.find(c=>c.className?.split(' ').includes(s.slice(1)));}
  }
  const view=new Element();const head=new Element();let mount;let change;
  function render(selected=0){
    const section=new Element(),header=new Element(),select=new Element();
    view.children=[];view.append(section);section.append(header);header.append(select);view.select=select;
    select.options=['Catar','Arabia Saudita','Uzbekistán','Venezuela','Uruguay','Ecuador'].map((textContent,i)=>({value:String(i),textContent,selected:i===selected}));
    select.value=String(selected);
    select.addEventListener('change',e=>{change={value:select.value,bubbles:e.bubbles};render(Number(select.value));mount();});
    return {section,header,select};
  }
  const doc={getElementById:()=>view,head,createElement:()=>new Element()};
  let tree=render();
  vm.runInNewContext(src,{document:doc,MutationObserver:class{constructor(fn){mount=fn;}observe(){}},Event:class{constructor(type,opts){this.type=type;Object.assign(this,opts);}}});
  let toggle=tree.header.children[1],list=tree.section.children[1];
  assert.equal(tree.select.hidden,true);assert.equal(list.hidden,true);
  toggle.events.click();assert.equal(list.hidden,false);assert.equal(list.children.length,6);
  assert.equal(toggle.attrs['aria-expanded'],'true');
  tree=render();mount();list=tree.section.children[1];
  assert.equal(list.hidden,false,'refresh preserves expanded state');
  list.children[4].events.click();
  assert.deepEqual(change,{value:'4',bubbles:true});
  const newHeader=view.children[0].children[0],newList=view.children[0].children[1];
  assert.equal(newHeader.children[1].children[0].textContent,'Uruguay');
  assert.equal(newList.hidden,true);assert.equal(newList.children[4].attrs['aria-current'],'true');
});
test('same selector is included in web and standalone offline build',()=>{
  assert.match(read('index.html'),/rival-match-picker\.js\?v=1/);
  assert.match(read('Argentina-2030.html'),/const nextKey=JSON\.stringify\(options\.map/);
  assert.match(read('offline-sw.js'),/\/rival-match-picker\.js/);
});
