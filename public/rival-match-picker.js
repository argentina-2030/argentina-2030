// Shared by the Korea, Japan and Copa América match cards. Keep the existing
// change handler; prevent the global page-navigation handler from seeing clicks.
(function(){
  'use strict';
  const view=document.getElementById('view');
  if(!view)return;
  const css=document.createElement('style');
  css.textContent=`
    .rival-match-card{overflow:visible}
    .rival-match-card #rival-match[hidden],.rival-match-options[hidden]{display:none!important}
    .rival-match-picker{position:relative;flex:0 1 390px;min-width:0;max-width:100%;width:100%}
    .rival-match-card .rival-match-toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;min-height:44px;width:100%;min-width:0;white-space:normal}
    .rival-match-toggle span:first-child{overflow-wrap:anywhere}
    .rival-match-chevron{flex:none;font-size:16px}
    .rival-match-toggle[aria-expanded="true"] .rival-match-chevron{transform:rotate(180deg)}
    .rival-match-options{position:absolute;z-index:45;top:calc(100% + 5px);left:0;right:0;display:grid;gap:4px;max-height:var(--match-menu-height,320px);overflow-y:auto;overscroll-behavior:contain;padding:6px;background:#f4f8fa;border:1px solid #b9ced9;border-radius:10px;box-shadow:0 7px 24px #142e4329}
    .rival-match-picker.opens-up .rival-match-options{top:auto;bottom:calc(100% + 5px)}
    .rival-match-options .rival-match-option{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:44px;width:100%;padding:9px 12px;text-align:left;font-weight:650;color:#18374b;background:white;border:1px solid #dce5e9;border-radius:7px;white-space:normal}
    .rival-match-options .rival-match-option[aria-current="true"]{background:#d9edf9;border-color:#91c3dc;color:#12314a}
    .rival-match-option:hover,.rival-match-option:focus-visible{outline:2px solid #5295bd;outline-offset:-2px}
    @media(max-width:600px){.rival-match-picker{flex:1 1 100%}.rival-match-options{max-height:var(--match-menu-height,260px)}}
  `;
  document.head.append(css);
  let open=false,key='',anchorTop=null,restoreFocus=false,scrollTop=0,active=null;
  function mount(){
    const select=view.querySelector('.rival-match-card #rival-match');
    if(!select){open=false;key='';scrollTop=0;restoreFocus=false;anchorTop=null;active=null;return;}
    const header=select.parentElement;
    if(header.querySelector('.rival-match-picker'))return;
    const options=Array.from(select.options);
    if(!options.length)return;
    const nextKey=JSON.stringify(options.map(o=>[o.value,o.textContent]));
    if(key!==nextKey){open=false;scrollTop=0;restoreFocus=false;anchorTop=null;key=nextKey;}
    const selected=options.find(o=>o.selected)||options[0];
    const wrapper=document.createElement('div');
    wrapper.className='rival-match-picker';
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.className='btn secondary rival-match-toggle';
    toggle.setAttribute('aria-controls','rival-match-options');
    toggle.setAttribute('aria-label','Cambiar partido: '+selected.textContent);
    const label=document.createElement('span');label.textContent=selected.textContent;
    const chevron=document.createElement('span');chevron.className='rival-match-chevron';chevron.textContent='▾';chevron.setAttribute('aria-hidden','true');
    toggle.append(label,chevron);
    const list=document.createElement('div');
    list.id='rival-match-options';list.className='rival-match-options';
    list.setAttribute('role','group');list.setAttribute('aria-label','Partidos disponibles');
    function positionList(){
      const rect=toggle.getBoundingClientRect();
      const phone=window.innerWidth<=600;
      const limit=phone?260:320;
      const viewport=window.visualViewport;
      const top=viewport?.offsetTop||0;
      const bottom=top+(viewport?.height||window.innerHeight)-(phone?76:12);
      const availableBelow=bottom-rect.bottom-8,availableAbove=rect.top-top-12;
      const up=availableBelow<Math.min(limit,options.length*52+12)&&availableAbove>availableBelow;
      wrapper.classList.toggle('opens-up',up);
      list.style.setProperty('--match-menu-height',Math.max(60,Math.min(limit,up?availableAbove:availableBelow))+'px');
    }
    function setOpen(value){
      open=value;toggle.setAttribute('aria-expanded',String(value));list.hidden=!value;
      if(value){positionList();list.scrollTop=scrollTop;}
    }
    list.addEventListener('scroll',()=>{if(open)scrollTop=list.scrollTop;},{passive:true});
    for(const option of options){
      const item=document.createElement('button');
      item.type='button';item.className='rival-match-option';
      const isCurrent=option.value===selected.value;
      if(isCurrent)item.setAttribute('aria-current','true');
      const name=document.createElement('span');name.textContent=option.textContent;item.append(name);
      if(isCurrent){const mark=document.createElement('span');mark.textContent='✓';mark.setAttribute('aria-hidden','true');item.append(mark);}
      item.disabled=option.disabled;
      item.addEventListener('click',e=>{
        e.stopPropagation(); // Do not let body[data-page] be interpreted as a navigation link.
        setOpen(false);scrollTop=0;
        if(select.value===option.value){toggle.focus({preventScroll:true});return;}
        anchorTop=toggle.getBoundingClientRect().top;
        select.value=option.value;restoreFocus=true;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      });
      list.append(item);
    }
    toggle.addEventListener('click',e=>{e.stopPropagation();setOpen(!open);});
    wrapper.addEventListener('click',e=>e.stopPropagation());
    const escapeMenu=e=>{
      if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);toggle.focus({preventScroll:true});}
    };
    wrapper.addEventListener('keydown',escapeMenu);
    wrapper.append(toggle,list);select.after(wrapper);select.hidden=true;
    active={wrapper,close:()=>setOpen(false),reposition:positionList};
    setOpen(open);
    if(restoreFocus){
      restoreFocus=false;toggle.focus({preventScroll:true});
      if(anchorTop!==null){
        const delta=toggle.getBoundingClientRect().top-anchorTop;
        if(Math.abs(delta)>1)window.scrollBy({top:delta,left:0,behavior:'instant'});
        anchorTop=null;
      }
    }
  }
  document.addEventListener('click',e=>{if(open&&active&&!active.wrapper.contains(e.target))active.close();},true);
  window.addEventListener('resize',()=>{if(open&&active)active.reposition();},{passive:true});
  new MutationObserver(mount).observe(view,{childList:true,subtree:true});
  mount();
})();
