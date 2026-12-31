import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const start=source.indexOf('let oiwaAnalysisExpanded='), end=source.indexOf('function rivalView()',start);
const ctx=vm.createContext({escape:String,sourceLink:(url,label)=>'<a href="'+url+'">'+label+'</a>'});
vm.runInContext(source.slice(start,end),ctx);
test('Oiwa dossier appears only under Japan and separates evidence from hypotheses',()=>{
 assert.equal(ctx.oiwaAnalysisPanel('KOR'),'');
 assert.equal(ctx.oiwaAnalysisPanel('ARG'),'');
 const html=ctx.oiwaAnalysisPanel('JPN');
 for(const target of ['Analisis de Go Oiwa (nuevo entrenador)','4-4-2','67%','84,3%','65,1%','Corea del Sur','14,23','Wyscout','Sin balón','Presión nuestra vs. salida','Hipótesis','Informe técnico AFC','25/03'])assert.ok(html.includes(target),target);
 assert.match(source,/oiwaAnalysisPanel\(f\.op\)\+dossierCoachPanel\(f\.op\)/);
 assert.match(html,/id="oiwa-analysis-detail"/);
 assert.match(html,/no una alineación confirmada/);
});

test('the analysis is initially visible and the explicit button hides and restores it',()=>{
 const panel={hidden:false},button={setAttribute(k,v){this[k]=v}};
 ctx.document={getElementById:()=>panel,querySelector:()=>button};
 assert.doesNotMatch(ctx.oiwaAnalysisPanel('JPN'),/id="oiwa-analysis-detail" class="club-position-detail" hidden/);
 ctx.toggleOiwaAnalysis();assert.equal(panel.hidden,true);assert.equal(button['aria-expanded'],'false');
 assert.match(ctx.oiwaAnalysisPanel('JPN'),/id="oiwa-analysis-detail" class="club-position-detail" hidden/);
 ctx.toggleOiwaAnalysis();assert.equal(panel.hidden,false);assert.equal(button['aria-expanded'],'true');
 assert.match(source,/case 'oiwa-analysis-toggle':toggleOiwaAnalysis\(\);break/);
});

test('Spain U21 contrast includes match-specific evidence and uncertainty',()=>{const html=ctx.oiwaAnalysisPanel('JPN');for(const target of ['Contraste ante España U21','1,46','15,0','61 de 78 (78%)','29 pases Ichihara','8 / 4','no certezas'])assert.ok(html.includes(target),target);assert.equal(ctx.oiwaAnalysisPanel('KOR'),'');});

test('Spain U21 dossier excludes the mistakenly uploaded playlist',()=>{const html=ctx.oiwaAnalysisPanel('JPN');assert.doesNotMatch(html,/Vídeo aportado|Playlist de 2:40|Playlist Wyscout aportada|74:18|81:04|82:01|91:42/);assert.match(html,/25 páginas/);});
