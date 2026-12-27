import fs from 'node:fs';
import path from 'node:path';
import '../public/setpieces.js';
let html=fs.readFileSync('public/index.html','utf8');
html=html.replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+fs.readFileSync('public/style.css','utf8')+'</style>');
for(const name of ['players','reality','rival-scout','position-data','share-image','setpieces','game']){
  const code=fs.readFileSync(path.join('public',name+'.js'),'utf8');
  html=html.replace('<script src="'+name+'.js"></script>',()=>'<script>'+code.replace(/<\/script/gi,'<\\/script')+'</script>');
}
fs.writeFileSync('public/Argentina-2030.html',html);
console.log('Versión descargable construida.');

fs.writeFileSync('public/banco.html',globalThis.ARG_SETPIECES.offlineHTML({},true));
