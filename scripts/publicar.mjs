import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
process.chdir(root);
const binary=path.join(root,'node_modules','.bin',process.platform==='win32'?'wrangler.cmd':'wrangler');
const options={cwd:root,env:{...process.env,WRANGLER_SEND_METRICS:'false'},encoding:'utf8'};
function run(args,{capture=false,input}={}){
 const result=spawnSync(binary,args,{...options,stdio:capture?['ignore','pipe','pipe']:input===undefined?'inherit':['pipe','inherit','inherit'],...(input===undefined?{}:{input}),shell:process.platform==='win32'});
 if(result.error)throw result.error;
 if(result.status!==0){if(result.stderr)console.error(result.stderr);throw new Error('Wrangler no completó: '+args.join(' '))}
 return result.stdout||'';
}
function readConfig(){return JSON.parse(fs.readFileSync('wrangler.json','utf8'))}
function writeConfig(j){fs.writeFileSync('wrangler.json',JSON.stringify(j,null,2)+'\n',{mode:0o600})}
function dbList(){
 const out=run(['d1','list','--json'],{capture:true});
 try{return JSON.parse(out)}catch{const start=out.indexOf('['),end=out.lastIndexOf(']');if(start<0||end<start)throw new Error('No pude interpretar la lista de bases. Ejecutá npx wrangler d1 list --json.');return JSON.parse(out.slice(start,end+1))}
}
async function main(){
 console.log('\nARGENTINA 2030 · INSTALACIÓN EN CLOUDFLARE\nNo se elimina ningún proyecto ni ninguna base de datos. Usá el plan Workers Free.\n');
 if(!fs.existsSync(binary))throw new Error('Falta Wrangler: ejecutá npm install antes de publicar.');
 if(!fs.existsSync('wrangler.json'))writeConfig(JSON.parse(fs.readFileSync('wrangler.template.json','utf8')));
 try{run(['whoami'],{capture:true});if(!fs.existsSync('.cloudflare-first-login')){console.log('Se abrirá Cloudflare para que autorices tu propia cuenta.');run(['login']);fs.writeFileSync('.cloudflare-first-login','ok\n',{mode:0o600})}}catch{run(['login']);fs.writeFileSync('.cloudflare-first-login','ok\n',{mode:0o600})}
 const name='argentina-2030-db';
 let cfg=readConfig();
 if(!cfg.d1_databases?.some(d=>d.binding==='DB'&&d.database_id)){
  let list=dbList(),db=list.find(d=>d.name===name||d.database_name===name);
  if(!db){console.log('Creando la base de datos gratuita D1…');run(['d1','create',name,'--binding','DB','--update-config=false']);list=dbList();db=list.find(d=>d.name===name||d.database_name===name)}
  const uuid=db?.uuid||db?.id||db?.database_id;
  if(!uuid||!/^[a-f\d-]{36}$/i.test(uuid))throw new Error('No pude determinar el ID de D1. No se publicó nada.');
  cfg=readConfig();cfg.d1_databases=[{binding:'DB',database_name:name,database_id:uuid,migrations_dir:'migrations'}];writeConfig(cfg);
 }
 console.log('Preparando la base de datos. Si pregunta, confirmá la migración inicial.');
 run(['d1','migrations','apply','DB','--remote']);
 console.log('Publicando la versión 19.5 en tu propia cuenta. Si Cloudflare pregunta por workers.dev, elegí tu subdominio. No aceptes un plan pago.');
 run(['deploy']);
 // Store an editor secret only in the user's local computer and Cloudflare. Never print or upload it.
 const secretPath='.argentina-editorial-token';
 if(!fs.existsSync(secretPath)){const token=randomBytes(32).toString('hex');fs.writeFileSync(secretPath,token+'\n',{mode:0o600});}
 if(!fs.existsSync('.editorial-secret-configured')){
   run(['secret','put','EDITORIAL_TOKEN'],{input:fs.readFileSync(secretPath,'utf8')});
   fs.writeFileSync('.editorial-secret-configured','ok\n',{mode:0o600});
 }
 console.log('\nPUBLICACIÓN TERMINADA. Copiá el enlace https://argentina-2030.…workers.dev que aparece arriba.\nVolvé al chat con ese enlace (no mandes ningún token ni contraseña). Conservar esta carpeta: contiene la copia de trabajo y configuración.\n');
}
main().catch(err=>{console.error('\nNo se completó: '+err.message+'\nPodés volver a ejecutar el instalador: reutiliza la base y el proyecto. Consultame si aparece un error.');process.exitCode=1});
