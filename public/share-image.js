// Exportaciones locales, sin capturas de pantalla ni servicios externos.
window.ARG_IMAGE_EXPORT=(()=>{
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const TAU=Math.PI*2;
 const circle=(g,x,y,r,fill,stroke,line=2)=>{g.beginPath();g.arc(x,y,r,0,TAU);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=line;g.stroke()}};
 const path=(g,pts,color,width)=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.strokeStyle=color;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';g.stroke()};
 function pitch(g,b,horizontal){
  const {x,y,w,h}=b;
  g.fillStyle='#386b45';g.fillRect(x,y,w,h);
  for(let i=0;i<10;i++){g.fillStyle=i%2?'#42774c':'#3a6d45';horizontal?g.fillRect(x+w*i/10,y,w/10,h):g.fillRect(x,y+h*i/10,w,h/10)}
  const point=(u,v)=>horizontal?[x+u*w,y+v*h]:[x+v*w,y+u*h];
  const col='#e6efdbb8',line=(u,v,U,V)=>path(g,[point(u,v),point(U,V)],col,2.3);
  const rect=(u,v,U,V)=>{const a=point(u,v),c=point(U,V);g.strokeStyle=col;g.lineWidth=2.3;g.strokeRect(a[0],a[1],c[0]-a[0],c[1]-a[1])};
  rect(.012,.012,.988,.988);line(.5,.012,.5,.988);
  const center=point(.5,.5);circle(g,...center,Math.min(w,h)*.135,null,col,2.3);circle(g,...center,2.5,col);
  for(const flip of [false,true]){
   const at=n=>flip?1-n:n;
   const box=(extent,span)=>{const a=Math.min(at(.012),at(extent)),z=Math.max(at(.012),at(extent));rect(a,(1-span)/2,z,(1+span)/2)};
   box(.165,.59);box(.064,.27);circle(g,...point(at(.115),.5),2.5,col);
  }
 }
 const pixel=(p,b)=>({x:b.x+b.w*p.x/100,y:b.y+b.h*p.y/100});
 const overlaps=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
 // Priorizar la ubicación encima de la ficha, con alternativas cercanas si se pisan nombres.
 // No se modifican las coordenadas de ningún futbolista.
 function labelLayout(items,bounds,obstacles=[]){
  const placed=[],{x,y,w,h}=bounds;
  for(const item of items){
   const {cx,cy,tw,th,r}=item;
   const gap=5,positions=[
    [cx-tw/2,cy-r-th-gap],[cx-tw/2,cy+r+gap],
    [cx+r+gap,cy-th/2],[cx-r-tw-gap,cy-th/2],
    [cx-tw/2,cy-r-th*2-gap*2],[cx-tw/2,cy+r+th+gap*2],
    [cx+r+gap,cy-r-th],[cx-r-tw-gap,cy-r-th],
    [cx+r+gap,cy+r],[cx-r-tw-gap,cy+r]
   ];
   const options=positions.map(([px,py],i)=>{
    const rect={x:clamp(px,x+3,Math.max(x+3,x+w-tw-3)),y:clamp(py,y+3,Math.max(y+3,y+h-th-3)),w:tw,h:th};
    const collision=[...placed,...obstacles].reduce((n,q)=>n+overlaps(rect,q),0);
    return {rect,score:collision*10+Math.abs(rect.x-px)+Math.abs(rect.y-py)+i*6};
   }).sort((a,b)=>a.score-b.score);
   placed.push({...options[0].rect,id:item.id,cx,cy,r});
  }
  return placed;
 }
 function arrow(g,a,b){
  const col='#fff7d1',theta=Math.atan2(b.y-a.y,b.x-a.x),len=Math.min(18,Math.hypot(b.x-a.x,b.y-a.y)*.45);
  path(g,[[a.x,a.y],[b.x,b.y]],col,4);
  g.beginPath();g.moveTo(b.x,b.y);g.lineTo(b.x-len*Math.cos(theta-.52),b.y-len*Math.sin(theta-.52));g.lineTo(b.x-len*Math.cos(theta+.52),b.y-len*Math.sin(theta+.52));g.closePath();g.fillStyle=col;g.fill();
 }
 function drawBoard(g,board,b,combined=false){
  pitch(g,b,board.horizontal);
  const squad=board.horizontal&&!board.players.some(p=>p.number!=null)&&!board.rivalKit;
  const radius=squad?12:combined?16:19,font=squad?22:combined?19:23;
  const pts=new Map(board.players.map(p=>[p.id,{...pixel(p,b),...{p}}]));
  for(const [a,z] of board.links||[]){const p=pts.get(a),q=pts.get(z);if(p&&q)path(g,[[p.x,p.y],[q.x,q.y]],'#9ddaf1c0',3)}
  for(const a of board.arrows||[])arrow(g,pixel(a.from,b),pixel(a.to,b));
  const rivals=(board.rivals||[]).map(p=>({...pixel(p,b),p}));
  const kitColor=(key,fallback)=>typeof board.rivalKit?.[key]==='string'&&/^#[0-9a-f]{6}$/i.test(board.rivalKit[key])?board.rivalKit[key]:fallback;
  for(const q of rivals)circle(g,q.x,q.y,radius*.9,q.p.keeper?kitColor('keeper','#f5c64b'):kitColor('field','#8e97a7'),'#ffffffd0',2);
  for(const q of pts.values()){
   const color=q.p.keeper?'#e0448d':'#21b7ec';
   circle(g,q.x,q.y,radius,color,'#e9faff',2);
   if(q.p.number!=null){g.font='bold '+Math.round(radius*1.05)+'px Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#122f43';g.fillText(String(q.p.number),q.x,q.y)}
  }
  const ball=board.ball?pixel(board.ball,b):null;
  if(ball){circle(g,ball.x,ball.y,9,'#fff','#253b32',2);circle(g,ball.x,ball.y,3,'#263e32')}
  g.font='bold '+font+'px Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';
  const maxWidth=squad?220:Math.min(205,b.w*.32),items=[...pts.values()].map(q=>({id:q.p.id,cx:q.x,cy:q.y,tw:Math.min(maxWidth,g.measureText(q.p.name).width)+6,th:font+4,r:radius}));
  const obstacles=[...pts.values(),...rivals,...(ball?[ball]:[])].map(q=>({x:q.x-radius,y:q.y-radius,w:radius*2,h:radius*2}));
  const labels=labelLayout(items,b,obstacles);
  for(const l of labels){const q=pts.get(l.id),tx=l.x+l.w/2,ty=l.y+l.h/2,d=Math.hypot(tx-l.cx,ty-l.cy);
   if(d>radius+font*1.25){const edge=radius/d;path(g,[[l.cx+(tx-l.cx)*edge,l.cy+(ty-l.cy)*edge],[tx,ty]],'#ffffff9c',1.5)}
   g.lineWidth=4;g.strokeStyle='#23412bd9';g.lineJoin='round';g.strokeText(q.p.name,tx,ty,l.w-4);g.fillStyle='#fff';g.fillText(q.p.name,tx,ty,l.w-4);
  }
  g.textAlign='left';g.textBaseline='alphabetic';
 }
 function layout(spec){
  if(spec.kind==='squad')return {width:1280,height:860,boards:[{x:24,y:108,w:1232,h:728}]};
  if(spec.boards.every(b=>b.horizontal)){
   const count=spec.boards.length,columns=count===1?1:2,rows=Math.ceil(count/columns),width=count===1?1280:1760,w=(width-24*(columns+1))/columns,h=w*68/105;
   const top=count===1?108:145,step=h+68;
   return {width,height:Math.ceil(top+(rows-1)*step+h+24),boards:spec.boards.map((_,i)=>({x:24+i%columns*(w+24),y:top+Math.floor(i/columns)*step,w,h}))};
  }
  if(spec.boards.length===4)return {width:1280,height:1950,boards:[{x:24,y:145,w:604,h:860},{x:652,y:145,w:604,h:860},{x:24,y:1066,w:604,h:860},{x:652,y:1066,w:604,h:860}]};
  if(spec.boards.length===2)return {width:1280,height:1050,boards:[{x:24,y:160,w:604,h:866},{x:652,y:160,w:604,h:866}]};
  return {width:820,height:1190,boards:[{x:24,y:108,w:772,h:1058}]};
 }
 function render(spec){
  const c=document.createElement('canvas'),l=layout(spec);c.width=l.width;c.height=l.height;const g=c.getContext('2d');if(!g)throw Error('Canvas no disponible');
  g.fillStyle='#142e43';g.fillRect(0,0,c.width,c.height);
  g.fillStyle='#69c4f1';g.fillRect(24,19,9,62);
  g.font='bold 35px Arial,sans-serif';g.fillStyle='#fff';g.fillText(spec.title,48,48,c.width-80);
  g.font='20px Arial,sans-serif';g.fillStyle='#dcecf5';g.fillText(spec.subtitle||'',48,77,c.width-80);
  spec.boards.forEach((b,i)=>{const rect=l.boards[i];if(spec.boards.length>1){g.font='bold 24px Arial,sans-serif';g.fillStyle='#fff';g.fillText(b.label,rect.x,rect.y-19,rect.w)}drawBoard(g,b,rect,spec.boards.length>1)});
  return c;
 }
 // Codificación sin esperar: conserva el gesto del usuario para compartir archivos en iOS y Android.
 function jpegFile(canvas,filename){
  let url=canvas.toDataURL('image/jpeg',.86);
  if(url.length>850000)url=canvas.toDataURL('image/jpeg',.76);
  if(!url.startsWith('data:image/jpeg;base64,'))throw Error('JPEG no disponible');
  const binary=atob(url.slice(url.indexOf(',')+1)),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return new File([bytes],filename,{type:'image/jpeg'});
 }
 function download(file){
  const url=URL.createObjectURL(file),a=document.createElement('a');
  a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 async function deliver(canvas,filename,share,notify=()=>{}){
  const file=jpegFile(canvas,filename);
  if(share&&navigator.onLine!==false&&typeof navigator.share==='function'){
   try{
    if(typeof navigator.canShare==='function'&&navigator.canShare({files:[file]})){await navigator.share({files:[file]});return 'shared'}
   }catch(err){if(err?.name==='AbortError')return 'cancelled'}
  }
  download(file);
  notify(share?(navigator.onLine===false?'Imagen guardada. Adjuntala en WhatsApp cuando recuperes la conexión.':'Imagen descargada. Adjuntala en WhatsApp.'):'Imagen descargada.');
  return 'downloaded';
 }
 return {render,deliver,labelLayout,layout,jpegFile};
})();
