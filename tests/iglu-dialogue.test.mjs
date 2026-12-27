import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/game.js',import.meta.url),'utf8');
const line=name=>source.match(new RegExp('^function '+name+'\\(.*$','m'))[0];
const ctx=vm.createContext({page:'squad',peer:null,state:{squad:[],savedRosterDrafts:[]},teamCode:'ARG',top:(title,subtitle,actions)=>title+' '+subtitle+' '+actions,btn:(title,action)=>title+' '+action,block:(title,inside)=>title+' '+inside,chatPanel:code=>'CHAT-'+code,squadProposals:()=>'PROPOSALS',comparisonHTML:()=>'COMPARISON',spStop(){},drillExpanded:false,lineupPending:'',phaseState:x=>x,arrowMode:null,arrowStart:null,render(){},loadChat(){},window:{scrollTo(){}},focusSquadProposal(){}});
vm.runInContext(['squadActions','igluView','squadShareView','go'].map(line).join('\n'),ctx);
test('Iglu shows just the dialogue even when a received proposal is open',()=>{
 ctx.peer={kind:'list'};const html=ctx.igluView();assert.match(html,/CHAT-ARG/);assert.doesNotMatch(html,/PROPOSALS|COMPARISON|nav:share|iglu-layout/);
});
test('proposals are accessible from convocatoria and keep received comparison',()=>{
 assert.match(ctx.squadActions(),/Propuestas nav:share/);
 ctx.go('share');assert.equal(ctx.page,'share');assert.match(ctx.squadShareView(),/COMPARISON/);assert.match(ctx.squadShareView(),/PROPOSALS/);assert.match(ctx.squadShareView(),/nav:squad/);
 ctx.go('iglu');assert.equal(ctx.page,'iglu');assert.doesNotMatch(ctx.igluView(),/COMPARISON/);
 assert.match(source,/b\.dataset\.page==='squad'&&page==='share'/);
 assert.match(source,/share:squadShareView/);
});
