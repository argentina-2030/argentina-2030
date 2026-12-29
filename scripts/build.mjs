import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import '../public/setpieces.js';
// Compile the small workflow extension into the existing game's private closure.
const gamePath='public/game.js',workflowStart='/* BEGIN GENERATED GAME WORKFLOW EXTENSION */',workflowEnd='/* END GENERATED GAME WORKFLOW EXTENSION */';
let game=fs.readFileSync(gamePath,'utf8');
const marker='\n})();\n\nif(typeof document';
const start=game.indexOf(workflowStart);
if(start!==-1){const end=game.indexOf(workflowEnd,start);if(end<0)throw Error('Incomplete workflow extension');game=game.slice(0,start-(game[start-1]==='\n'?1:0))+game.slice(end+workflowEnd.length);}
if(!game.includes(marker))throw Error('Game closure marker missing');
game=game.replace(marker,()=> '\n'+workflowStart+'\n'+fs.readFileSync('scripts/game-workflow-extension.js','utf8')+'\n'+workflowEnd+marker);
fs.writeFileSync(gamePath,game);
let html=fs.readFileSync('public/index.html','utf8');
// Normalize online versioned asset URLs before embedding the same code offline.
html=html.replace(/(\.(?:css|js))\?v=[\w.-]+(?=")/g,'$1');
html=html.replace(/<!-- INSTALLABLE -->.*?<!-- \/INSTALLABLE -->/s,'');
html=html.replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+fs.readFileSync('public/style.css','utf8')+'</style>');
for(const name of ['players','reality','rival-scout','position-data','argentina-reports','share-image','setpieces','copa-2028','rival-abp','game','rival-abp-static','rival-match-picker']){
  const code=fs.readFileSync(path.join('public',name+'.js'),'utf8');
  html=html.replace('<script src="'+name+'.js"></script>',()=>'<script>'+code.replace(/<\/script/gi,'<\\/script')+'</script>');
}
fs.writeFileSync('public/Argentina-2030.html',html);
console.log('Versión descargable construida.');

fs.writeFileSync('public/banco.html',globalThis.ARG_SETPIECES.offlineHTML({},true));

const shellFiles=['/','/style.css','/players.js','/reality.js','/rival-scout.js','/position-data.js','/argentina-reports.js','/share-image.js','/setpieces.js','/copa-2028.js','/rival-abp.js','/game.js','/rival-abp-static.js','/rival-match-picker.js','/manifest.webmanifest','/icon-192.png','/icon-512.png','/Argentina-2030.html','/banco','/banco-manifest.json'];
const template=fs.readFileSync('scripts/offline-sw.template.js','utf8');
const digest=createHash('sha256').update(template);
for(const file of shellFiles)digest.update(file).update(fs.readFileSync('public'+(file==='/'?'/index.html':file==='/banco'?'/banco.html':file)));
const version=digest.digest('hex').slice(0,16);
fs.writeFileSync('public/offline-sw.js',template.replace('__OFFLINE_VERSION__',version).replace('__OFFLINE_FILES__',JSON.stringify(shellFiles)));
console.log('Copia offline preparada:',version);
