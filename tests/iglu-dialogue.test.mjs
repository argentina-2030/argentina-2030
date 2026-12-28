import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const line=name=>source.match(new RegExp('^function '+name+'\\(.*$','m'))[0];
const ctx=vm.createContext({page:'squad',peer:null,state:{squad:[],savedRosterDrafts:[]},teamCode:'ARG',top:(title,subtitle,actions)=>title+' '+subtitle+' '+actions,btn:(title,action)=>title+' '+action,block:(title,inside)=>title+' '+inside,chatPanel:code=>'CHAT-'+code,squadProposals:()=>'PROPOSALS',comparisonHTML:()=>'COMPARISON',spStop(){},drillExpanded:false,lineupPending:'',phaseState:x=>x,arrowMode:null,arrowStart:null,render(){},loadChat(){},window:{scrollTo(){}},focusSquadProposal(){}});
vm.runInContext(['squadActions','igluView','squadShareView','go'].map(line).join('\n'),ctx);
test('Iglu shows the dialogue and proposal shortcut even when a received proposal is open',()=>{
 ctx.peer={kind:'list'};const html=ctx.igluView();assert.match(html,/CHAT-ARG/);assert.match(html,/Propuestas nav:share/);assert.doesNotMatch(html,/PROPOSALS|COMPARISON|iglu-layout/);
});
test('proposals are accessible from Iglu and keep received comparison; roster actions are simplified',()=>{
 ctx.state.savedRosterDrafts=[{}];assert.doesNotMatch(ctx.squadActions(),/Propuestas|Recuperar borrador|nav:share|drafts/);assert.match(ctx.squadActions(),/Lista anterior/);assert.match(ctx.squadActions(),/Nueva/);
 ctx.go('share');assert.equal(ctx.page,'share');assert.match(ctx.squadShareView(),/COMPARISON/);assert.match(ctx.squadShareView(),/PROPOSALS/);assert.match(ctx.squadShareView(),/Volver a Iglu nav:iglu/);
 ctx.go('iglu');assert.equal(ctx.page,'iglu');assert.doesNotMatch(ctx.igluView(),/COMPARISON/);
 assert.match(source,/b\.dataset\.page==='iglu'&&page==='share'/);
 assert.match(source,/share:squadShareView/);
});
