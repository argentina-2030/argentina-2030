/* Ma et al. (2026), Fig. 1, 16 x 12 xT grid (percentages as printed; frozen reference).
   Only positive xT increments of completed passes enter VPN. */
(function(root){
'use strict';
const GRID=[
[.21,.35,.31,.38,.42,.59,.76,.90,1.25,1.71,2.43,3.25,4.31,5.20,5.96,9.64],
[.22,.25,.32,.38,.46,.60,.88,1.07,1.49,1.88,2.59,3.49,4.69,5.83,7.38,7.87],
[.24,.29,.33,.39,.53,.66,.88,1.16,1.54,2.00,2.73,3.79,5.20,6.12,7.34,10.51],
[.25,.30,.35,.39,.52,.68,.95,1.24,1.66,2.17,3.02,3.99,5.16,6.22,7.59,9.77],
[.29,.32,.37,.44,.55,.69,.95,1.25,1.65,2.26,3.04,3.97,5.20,7.38,10.77,11.19],
[.49,.35,.42,.45,.53,.72,.93,1.21,1.56,2.23,3.00,3.93,5.17,8.03,13.77,27.79],
[.50,.35,.40,.46,.56,.69,.94,1.23,1.56,2.21,3.18,3.78,5.03,8.08,13.96,32.68],
[.27,.35,.36,.46,.56,.70,.95,1.28,1.63,2.18,3.04,4.01,5.07,7.13,10.89,9.91],
[.27,.33,.32,.39,.52,.68,.93,1.25,1.61,2.19,2.94,3.89,5.10,6.14,8.46,9.60],
[.23,.28,.31,.40,.49,.64,.85,1.13,1.54,2.09,2.85,3.84,5.02,6.29,7.91,9.40],
[.21,.25,.30,.35,.49,.58,.84,1.03,1.43,1.80,2.54,3.30,4.46,5.64,6.71,7.59],
[.25,.28,.35,.36,.43,.60,.73,1.00,1.32,1.71,2.40,3.22,4.06,4.90,5.99,10.16]];
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=m=>m.date+'|'+norm(m.op),sum=a=>a.reduce((t,v)=>t+v,0);
const fmt=n=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('es-AR',{maximumFractionDigits:3}):'—';
const fxt=n=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('es-AR',{minimumFractionDigits:3,maximumFractionDigits:3}):'—';
const zeros=n=>Array.from({length:n},()=>Array(n).fill(0));
function xt(x,y){if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>100||y<0||y>100)throw Error('Coordenadas fuera de 0–100');return GRID[Math.min(11,Math.floor(y*12/100))][Math.min(15,Math.floor(x*16/100))]/100}
function weightedMetrics(w){
 const n=w.length,out=w.map(sum),incoming=w.map((_,i)=>sum(w.map(r=>r[i]))),total=out.map((v,i)=>v+incoming[i]);
 let ec=Array(n).fill(n?1/Math.sqrt(n):0);
 if(sum(out)>0){for(let i=0;i<400;i++){let next=ec.map((v,j)=>v+sum(w.map((r,k)=>r[j]*ec[k]))),l=Math.hypot(...next)||1;next=next.map(v=>v/l);let diff=Math.max(...next.map((v,j)=>Math.abs(v-ec[j])));ec=next;if(diff<1e-10)break}}else ec=Array(n).fill(0);
 const sym=w.map((r,i)=>r.map((v,j)=>i===j?0:v+w[j][i])),max=Math.max(0,...sym.flat());
 const cc=sym.map((r,i)=>{const nb=r.map((v,j)=>v>0?j:-1).filter(j=>j>=0);let t=0;for(let a of nb)for(let b of nb)if(a!==b&&max)t+=Math.cbrt(sym[i][a]*sym[a][b]*sym[b][i])/max;return nb.length>1?t/(nb.length*(nb.length-1)):0});
 const bc=Array(n).fill(0),eps=1e-9;
 for(let s=0;s<n;s++){const dist=Array(n).fill(Infinity),sig=Array(n).fill(0),pred=Array.from({length:n},()=>[]),seen=Array(n).fill(false),stack=[];dist[s]=0;sig[s]=1;
 for(let k=0;k<n;k++){let u=-1;for(let i=0;i<n;i++)if(!seen[i]&&(u<0||dist[i]<dist[u]))u=i;if(u<0||!Number.isFinite(dist[u]))break;seen[u]=true;stack.push(u);for(let v=0;v<n;v++)if(w[u][v]>0&&u!==v){let d=dist[u]+1/w[u][v];if(d<dist[v]-eps){dist[v]=d;sig[v]=sig[u];pred[v]=[u]}else if(Math.abs(d-dist[v])<eps){sig[v]+=sig[u];pred[v].push(u)}}}
 const delta=Array(n).fill(0);while(stack.length){const v=stack.pop();for(const u of pred[v])if(sig[v])delta[u]+=sig[u]/sig[v]*(1+delta[v]);if(v!==s)bc[v]+=delta[v]}}
 const scale=n>2?(n-1)*(n-2):1;
 return w.map((_,i)=>({out:out[i],in:incoming[i],total:total[i],ec:ec[i],cc:cc[i],bc:bc[i]/scale}));
}
const edges=(w,names)=>w.flatMap((r,i)=>Array.isArray(r)?r.map((v,j)=>({i,j,n:v,from:names[i],to:names[j]})).filter(e=>e.n>0):[]).sort((a,b)=>b.n-a.n);
function fromReport(m){
 const names=m.columns.map(p=>p.name),known=m.matrix.map(Array.isArray),cpn=m.matrix.map(r=>Array.isArray(r)?r.slice():null),count=sum(cpn.flatMap(r=>r||[])),full=known.every(Boolean);
 const points=names.map((name,i)=>{const p=m.points.find(p=>p.number===m.columns[i].number);return p?{x:100-p.y,y:p.x,name}:null});
 const met=full?weightedMetrics(cpn):names.map((_,i)=>({out:known[i]?sum(cpn[i]):null,in:sum(cpn.map(r=>r?.[i]||0)),total:known[i]?sum(cpn[i])+sum(cpn.map(r=>r?.[i]||0)):null,ec:null,cc:null,bc:null}));
 return {date:m.date,op:m.op,names,points,cpn,met,full,known,count,accurate:m.accurate,source:'Matriz Wyscout, p. '+m.passPage,vpn:null};
}
function readCSV(raw){
 const lines=raw.replace(/^\uFEFF/,'').split(/\r?\n/).filter(l=>l.trim());if(lines.length<2)throw Error('El CSV está vacío.');
 const sep=lines[0].includes(';')?';':',';
 function fields(line){const a=[];let s='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(q&&line[i+1]==='"'){s+='"';i++}else q=!q}else if(c===sep&&!q){a.push(s.trim());s=''}else s+=c}if(q)throw Error('Comillas sin cerrar.');a.push(s.trim());return a}
 const header=fields(lines[0]).map(norm),required=['fecha','rival','minuto','pasador','receptor','x_inicio','y_inicio','x_fin','y_fin','completado'];
 if(required.some(k=>!header.includes(k)))throw Error('Faltan columnas: '+required.filter(k=>!header.includes(k)).join(', '));
 const num=v=>v===''||v==null?NaN:Number(sep===';'?v.replace(',','.'):v);
 return lines.slice(1).map((l,i)=>{const a=fields(l);if(a.length!==header.length)throw Error('Cantidad de columnas incorrecta en fila '+(i+2));const o=Object.fromEntries(header.map((k,j)=>[k,a[j]])),flag=norm(o.completado),complete=['1','true','si'].includes(flag);
 if(!complete&&!['0','false','no'].includes(flag))throw Error('Completado inválido en fila '+(i+2));
 const e={date:o.fecha,op:o.rival,minute:num(o.minuto),from:o.pasador,to:o.receptor,x1:num(o.x_inicio),y1:num(o.y_inicio),x2:num(o.x_fin),y2:num(o.y_fin),complete};
 if(!/^\d{4}-\d{2}-\d{2}$/.test(e.date)||!Number.isFinite(Date.parse(e.date))||!e.op||!e.from||!Number.isFinite(e.minute)||e.minute<0||e.minute>150||e.op.length>90||e.from.length>90||e.to.length>90)throw Error('Fecha, rival, minuto o jugador inválidos en fila '+(i+2));
 if(complete&&(!e.to||norm(e.from)===norm(e.to)||[e.x1,e.y1,e.x2,e.y2].some(v=>!Number.isFinite(v)||v<0||v>100)))throw Error('Pase completo sin receptor o coordenadas válidas en fila '+(i+2));
 return e;
 });
}
function fromEvents(list){
 if(!list.length)throw Error('Sin eventos');const first=list[0],labels=new Map();
 for(const e of list){if(key(e)!==key(first))throw Error('Partidos mezclados');if(e.complete){labels.set(norm(e.from),e.from);labels.set(norm(e.to),e.to)}}
 const names=[...labels.values()],ids=[...labels.keys()],n=names.length;
 if(n<2||n>40)throw Error('El partido debe tener entre 2 y 40 jugadores con pases completos.');
 const cpn=zeros(n),vpn=zeros(n),coords=Array.from({length:n},()=>[0,0,0]),bins=new Map();let count=0;
 for(const e of list){if(!e.complete)continue;const i=ids.indexOf(norm(e.from)),j=ids.indexOf(norm(e.to)),v=Math.max(0,xt(e.x2,e.y2)-xt(e.x1,e.y1));cpn[i][j]++;vpn[i][j]+=v;count++;for(const [k,x,y] of [[i,e.x1,e.y1],[j,e.x2,e.y2]]){coords[k][0]+=x;coords[k][1]+=y;coords[k][2]++}const t=Math.floor(e.minute/5)*5,b=bins.get(t)||{time:t,count:0,xt:0};b.count++;b.xt+=v;bins.set(t,b)}
 return {date:first.date,op:first.op,names,cpn,vpn,count,accurate:count,full:true,known:names.map(()=>true),met:weightedMetrics(cpn),vmet:weightedMetrics(vpn),totalXT:sum(vpn.map(sum)),points:coords.map((a,i)=>a[2]?{x:a[0]/a[2],y:a[1]/a[2],name:names[i]}:null),bins:[...bins.values()].sort((a,b)=>a.time-b.time),source:'Eventos CSV · referencia xT de Ma et al. (2026)'};
}
const storeKey='arg2030-pass-value-events-v1';let imports={},currentReports=[],selected='',status='';
try{imports=JSON.parse(root.localStorage?.getItem(storeKey)||'{}')||{}}catch{}
function models(){const base=new Map(currentReports.map(m=>[key(m),fromReport(m)]));for(const list of Object.values(imports)){try{const m=fromEvents(list),prior=base.get(key(m));if(prior){m.expectedAccurate=prior.accurate;m.accurate=prior.accurate}base.set(key(m),m)}catch{}}return [...base.values()].sort((a,b)=>a.date.localeCompare(b.date))}
function table(head,rows){return '<div class="table-wrap"><table class="table-tight"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function network(m,valued){
 const w=valued?m.vpn:m.cpn;if(!w)return '<div class="card pad"><b>VPN pendiente</b><p class="note">Necesita coordenadas de cada pase. No se estiman desde las posiciones promedio.</p></div>';
 const pts=m.points,links=edges(w,m.names).filter(e=>pts[e.i]&&pts[e.j]).slice(0,16),largest=links[0]?.n||1,maxXT=Math.max(0,...(m.vpn||[]).flat());
 const line=links.map(e=>{const a=pts[e.i],b=pts[e.j],x1=12+a.x*7.6,y1=12+a.y*4.56,x2=12+b.x*7.6,y2=12+b.y*4.56,dx=x2-x1,dy=y2-y1,l=Math.hypot(dx,dy)||1,off=3;const val=m.vpn?.[e.i]?.[e.j]||0,c=valued?'#ffcb54':m.vpn&&maxXT?'hsl('+Math.round(190-150*val/maxXT)+' 85% 71%)':'#e1eff3';return '<line x1="'+(x1-dy/l*off+dx/l*11)+'" y1="'+(y1+dx/l*off+dy/l*11)+'" x2="'+(x2-dy/l*off-dx/l*12)+'" y2="'+(y2+dx/l*off-dy/l*12)+'" stroke="'+c+'" stroke-width="'+(1+5*e.n/largest).toFixed(2)+'" opacity=".86" marker-end="url(#'+(valued?'pn-v':'pn-c')+')"><title>'+esc(e.from+' → '+e.to+': '+(valued?fxt(e.n)+' xT+':e.n+' pases'))+'</title></line>'}).join('');
 const nodes=pts.map((p,i)=>p?'<g><title>'+esc(p.name)+'</title><circle cx="'+(12+p.x*7.6)+'" cy="'+(12+p.y*4.56)+'" r="10" fill="#a8d7ec" stroke="#fff"/><text x="'+(12+p.x*7.6)+'" y="'+(12+p.y*4.56+4)+'" font-size="9" font-weight="700" text-anchor="middle" fill="#12354a">'+(i+1)+'</text></g>':'').join('');
 const legend=pts.map((p,i)=>p?'<span><b>'+(i+1)+'</b>'+esc(p.name)+'</span>':'').join('');
 return '<svg viewBox="0 0 784 480" role="img" aria-label="'+(valued?'Red de amenaza positiva':'Red de frecuencia')+'" style="display:block;width:100%;height:auto;border-radius:10px;background:#28754c"><defs><marker id="'+(valued?'pn-v':'pn-c')+'" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#fff"/></marker></defs><rect x="12" y="12" width="760" height="456" rx="2" fill="none" stroke="#c6dfbf" stroke-width="2"/><path d="M392 12V468 M12 145H126V335H12 M772 145H658V335H772 M12 198H48V282H12 M772 198H736V282H772" fill="none" stroke="#c6dfbf" stroke-width="2"/><circle cx="392" cy="240" r="61" fill="none" stroke="#c6dfbf" stroke-width="2"/>'+line+nodes+'</svg><div class="rival-number-legend">'+legend+'</div><p class="note">Hasta 16 vínculos principales · ataque hacia la derecha. '+(m.vpn?'Ubicaciones promedio de los contactos de pase; no tracking.':'Ubicaciones promedio Wyscout.')+'</p>';
}
function render(){
 const rows=models();let match=rows.find(m=>key(m)===selected)||rows[rows.length-1];if(!match)return '<p class="note">Sin partidos disponibles.</p>';selected=key(match);
 const overview=table(['Partido','Pases de matriz / precisos','CPN · más pases enviados','VPN · xT+'],rows.map(m=>{const r=m.met.map((p,i)=>({...p,name:m.names[i]})).filter(p=>p.out!==null).sort((a,b)=>b.out-a.out)[0];return [m.date+' · '+m.op,m.count+' / '+m.accurate+(m.full?'':' · parcial'),r?r.name+' · '+r.out:'—',m.vpn?fxt(m.totalXT):'Pendiente de eventos']}));
 const pair=rows.map(m=>{const a=m.names.findIndex(n=>norm(n)==='enzo fernandez'),b=m.names.findIndex(n=>norm(n)==='alexis mac allister');return [m.date+' · '+m.op,a<0||b<0?'—':fmt(m.cpn[a]?.[b]),a<0||b<0?'—':fmt(m.cpn[b]?.[a]),m.vpn&&a>=0&&b>=0?fxt(m.vpn[a][b]+m.vpn[b][a]):'—']});
 const m=match,links=edges(m.vpn||m.cpn,m.names).slice(0,10),linkRows=links.map(e=>{const f=m.cpn[e.i]?.[e.j],v=m.vpn?.[e.i]?.[e.j];return [e.from+' → '+e.to,fmt(f),fxt(v),typeof v==='number'&&f>0?fxt(v/f):'—']});
 const players=m.names.map((name,i)=>({name,c:m.met[i],v:m.vmet?.[i]})).sort((a,b)=>(m.vpn?(b.v?.out||0)-(a.v?.out||0):(b.c.out??-1)-(a.c.out??-1)));
 const stats=table(['Jugador','CPN enviados','CPN recibidos'+(m.full?'':' (mín.)'),'CPN total'+(m.full?'':' (mín.)'),'VPN xT+ creado','VPN xT+ recibido','VPN xT+ total'],players.map(p=>[p.name,fmt(p.c.out),fmt(p.c.in),fmt(p.c.total),fxt(p.v?.out),fxt(p.v?.in),fxt(p.v?.total)]));
 const structure=table(['Jugador','EC CPN','CC CPN','BC CPN','EC VPN','CC VPN','BC VPN'],players.map(p=>[p.name,fmt(p.c.ec),fmt(p.c.cc),fmt(p.c.bc),fmt(p.v?.ec),fmt(p.v?.cc),fmt(p.v?.bc)]));
 return '<h3>Comparación post Mundial</h3>'+overview+'<h3>Relación Enzo – Alexis</h3>'+table(['Partido','Enzo → Alexis','Alexis → Enzo','xT+ conjunto'],pair)+'<label class="report-select">Partido <select id="pn-match" aria-label="Partido de análisis de red">'+rows.map(q=>'<option value="'+esc(key(q))+'" '+(key(q)===selected?'selected':'')+'>'+esc(q.date+' · '+q.op)+'</option>').join('')+'</select></label><p class="note">'+esc(m.source)+' · '+m.count+' pases observados'+(m.full?'':' · faltan '+m.known.filter(x=>!x).length+' filas de origen; las recepciones son mínimos, no se calculan métricas estructurales incompletas')+(m.accurate!==m.count?' · resumen Wyscout: '+m.accurate+' pases precisos; cobertura no equivalente':'')+(m.vpn&&m.expectedAccurate==null?' · cobertura del archivo sin verificación independiente':'')+(m.names.some(n=>/\bmessi\b/.test(norm(n)))?' · Messi figura en los eventos; no pertenece a la muestra sin Messi':'')+'.</p><div class="report-two-col report-pitches"><div><h3>CPN · cantidad</h3>'+network(m,false)+'</div><div><h3>VPN · valor xT+</h3>'+network(m,true)+'</div></div><h3>Vínculos principales</h3>'+table(['Relación dirigida','Pases','xT+ acumulado','xT+ / pase'],linkRows)+'<h3>Participación de jugadores</h3>'+stats+'<details class="club-position-detail"><summary>Centralidad, agrupación y puentes</summary><p class="note">EC: eigenvector entrante (norma L2); CC: Onnela ponderado sobre red simetrizada; BC: intermediación dirigida normalizada, distancia 1/peso. Convenciones explícitas de implementación, no copia exacta del software del paper.</p>'+structure+'</details>'+(m.vpn?'<h3>Dinámica · intervalos de 5 minutos</h3>'+table(['Minutos','Pases completos','xT+ acumulado'],m.bins.map(b=>[b.time+'–'+(b.time+5),b.count,fxt(b.xt)])):'')+'<p class="note">xT+ suma solamente incrementos positivos: no es xG ni probabilidad de gol del partido. Un pase hacia atrás puede ser tácticamente valioso. Las métricas no miden la fase defensiva ni las acciones sin balón.</p>';
}
function panel(reports){
 currentReports=reports;return '<section class="card pad" id="pass-value-analysis"><div class="section-header"><h2>Red de pases · volumen y amenaza (xT)</h2></div><p>Comparación CPN / VPN inspirada en Ma et al. (2026), <a href="https://doi.org/10.1007/s11135-026-02765-3" target="_blank" rel="noopener">artículo original</a>. Referencia fija: Mundial 2022, cuadrícula 16 × 12 de la figura 1, valores publicados redondeados. Caso de referencia: Messi organizaba múltiples conexiones de alto valor en la final de 2022.</p><p class="note">Objetivo del CT: estudiar si la generación de amenaza de Argentina sin Messi se distribuye entre nuevas relaciones, no buscar únicamente quién lo sustituye. Los partidos con solo matriz se analizan en CPN; no se inventa VPN.</p><div id="pn-body">'+render()+'</div><h3>Incorporar próximos partidos o completar los anteriores</h3><p class="note">Importá un CSV de eventos de pases de Argentina (un partido completo por fecha/rival; la importación de la misma fecha y rival reemplaza la anterior). Coordenadas 0–100, x crece hacia el arco rival en ambos tiempos; y de banda izquierda a derecha. Minuto acumulado desde el inicio. Completado: 1/0, sí/no o true/false. Los eventos quedan guardados en este navegador, no se suben al servidor. Se pueden importar varios partidos en un archivo.</p><div class="row-actions"><button class="btn secondary" type="button" id="pn-template">Descargar plantilla CSV</button><label class="btn secondary" style="cursor:pointer">Importar CSV <input type="file" id="pn-import" accept=".csv,text/csv" style="max-width:180px"></label></div><p id="pn-status" role="status" class="note">'+esc(status)+'</p></section>';
}
function refresh(){const body=root.document?.getElementById('pn-body');if(body)body.innerHTML=render();const line=root.document?.getElementById('pn-status');if(line)line.textContent=status}
function importText(raw){const events=readCSV(raw);if(events.length>100000)throw Error('Archivo demasiado grande.');const groups={};for(const e of events)(groups[key(e)]??=[]).push(e);for(const list of Object.values(groups))fromEvents(list);const next={...imports,...groups};root.localStorage?.setItem(storeKey,JSON.stringify(next));imports=next;selected=Object.keys(groups).at(-1);status=Object.keys(groups).length+' partido(s) importado(s). VPN calculada con los eventos facilitados.';refresh()}
if(root.document){root.document.addEventListener('change',async e=>{if(e.target.id==='pn-match'){selected=e.target.value;refresh()}if(e.target.id==='pn-import'){const f=e.target.files?.[0];if(!f)return;try{if(f.size>10*1024*1024)throw Error('Archivo superior a 10 MB.');importText(await f.text())}catch(err){status='No se importó: '+err.message;refresh()}e.target.value=''}});root.document.addEventListener('click',e=>{if(e.target.closest?.('#pn-template')){const url=URL.createObjectURL(new Blob(['fecha,rival,minuto,pasador,receptor,x_inicio,y_inicio,x_fin,y_fin,completado\n'],{type:'text/csv;charset=utf-8'}));const a=root.document.createElement('a');a.href=url;a.download='argentina-eventos-pases.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}})}
root.ARG_NETWORK_ANALYSIS={panel,xt,readCSV,fromEvents,fromReport,weightedMetrics};
})(typeof window!=='undefined'?window:globalThis);
