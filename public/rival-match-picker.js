// Keep the existing selection handler and maps; render the match list in the page
// rather than relying on a browser/OS-native select popup.
(function(){
  'use strict';
  const view=document.getElementById('view');
  if(!view)return;
  const css=document.createElement('style');
  css.textContent=`
    .rival-match-card #rival-match[hidden],.rival-match-options[hidden]{display:none!important}
    .rival-match-card .rival-match-toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;text-align:left;min-height:44px;max-width:100%;min-width:0;flex:0 1 390px;white-space:normal}
    .rival-match-toggle span:first-child{overflow-wrap:anywhere}
    .rival-match-chevron{flex:none;font-size:16px}
    .rival-match-toggle[aria-expanded="true"] .rival-match-chevron{transform:rotate(180deg)}
    .rival-match-options{display:grid;gap:4px;max-height:320px;overflow-y:auto;overscroll-behavior:contain;padding:6px;margin:0 0 14px;background:#f4f8fa;border:1px solid #d3e1e8;border-radius:10px}
    .rival-match-options .rival-match-option{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:44px;width:100%;padding:9px 12px;text-align:left;font-weight:650;color:#18374b;background:white;border:1px solid #dce5e9;border-radius:7px;white-space:normal}
    .rival-match-options .rival-match-option[aria-current="true"]{background:#d9edf9;border-color:#91c3dc;color:#12314a}
    .rival-match-option:hover,.rival-match-option:focus-visible{outline:2px solid #5295bd;outline-offset:-2px}
    @media(max-width:600px){.rival-match-card .rival-match-toggle{flex:1 1 100%;width:100%}.rival-match-options{max-height:260px}}
  `;
  document.head.append(css);
  let open=false,key='',restoreFocus=false,scrollTop=0;
  function mount(){
    const select=view.querySelector('.rival-match-card #rival-match');
    if(!select){open=false;key='';scrollTop=0;restoreFocus=false;return;}
    const header=select.parentElement;
    if(header.querySelector('.rival-match-toggle'))return;
    const options=Array.from(select.options);
    if(!options.length)return;
    const nextKey=JSON.stringify(options.map(o=>[o.value,o.textContent]));
    if(key!==nextKey){open=false;scrollTop=0;restoreFocus=false;key=nextKey;}
    const selected=options.find(o=>o.selected)||options[0];
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.className='btn secondary rival-match-toggle';
    toggle.setAttribute('aria-controls','rival-match-options');
    toggle.setAttribute('aria-label','Cambiar partido: '+selected.textContent);
    const label=document.createElement('span');
    label.textContent=selected.textContent;
    const chevron=document.createElement('span');
    chevron.className='rival-match-chevron';
    chevron.textContent='▾';
    chevron.setAttribute('aria-hidden','true');
    toggle.append(label,chevron);
    const list=document.createElement('div');
    list.id='rival-match-options';list.className='rival-match-options';
    list.setAttribute('role','group');list.setAttribute('aria-label','Partidos disponibles');
    function setOpen(value){
      open=value;toggle.setAttribute('aria-expanded',String(value));list.hidden=!value;
      if(value)list.scrollTop=scrollTop;
    }
    list.addEventListener('scroll',()=>{if(open)scrollTop=list.scrollTop;},{passive:true});
    for(const option of options){
      const item=document.createElement('button');
      item.type='button';item.className='rival-match-option';
      const isCurrent=option.value===selected.value;
      if(isCurrent)item.setAttribute('aria-current','true');
      const name=document.createElement('span');name.textContent=option.textContent;
      item.append(name);
      if(isCurrent){
        const mark=document.createElement('span');mark.textContent='✓';mark.setAttribute('aria-hidden','true');item.append(mark);
      }
      item.disabled=option.disabled;
      item.addEventListener('click',()=>{
        setOpen(false);scrollTop=0;
        if(select.value===option.value){toggle.focus({preventScroll:true});return;}
        select.value=option.value;restoreFocus=true;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      });
      list.append(item);
    }
    toggle.addEventListener('click',()=>setOpen(!open));
    const escapeMenu=e=>{
      if(e.key==='Escape'&&open){e.preventDefault();setOpen(false);toggle.focus({preventScroll:true});}
    };
    toggle.addEventListener('keydown',escapeMenu);
    list.addEventListener('keydown',escapeMenu);
    select.after(toggle);header.after(list);select.hidden=true;
    setOpen(open);
    if(restoreFocus){restoreFocus=false;toggle.focus({preventScroll:true});}
  }
  new MutationObserver(mount).observe(view,{childList:true,subtree:true});
  mount();
})();
