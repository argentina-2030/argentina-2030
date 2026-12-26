// Cloudflare Workers Builds: resolve the named D1 exactly once, apply idempotent
// migrations, and publish to the same named Worker on every invocation.
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
const bin=process.platform==='win32'?'npx.cmd':'npx';
function exec(args,{capture=false}={}){
 const result=spawnSync(bin,['wrangler',...args],{encoding:'utf8',stdio:capture?['ignore','pipe','pipe']:'inherit',env:{...process.env,CI:'true',WRANGLER_SEND_METRICS:'false'}});
 if(result.error||result.status!==0){if(capture&&result.stderr)console.error(result.stderr);throw new Error('Cloudflare: '+args.join(' ')+' no completado. Revisá que el token de Builds tenga permiso sobre Workers y D1.')}
 return result.stdout||'';
}
const config=JSON.parse(fs.readFileSync('wrangler.json','utf8'));
const binding=config.d1_databases.find(x=>x.binding==='DB');
if(!binding)throw Error('Falta la configuración de DB.');
if(!binding.database_id){
 const name=binding.database_name;
 const list=()=>JSON.parse(exec(['d1','list','--json'],{capture:true}));
 let db=list().find(x=>x.name===name||x.database_name===name);
 if(!db){
  exec(['d1','create',name,'--binding','DB','--update-config=false']);
  db=list().find(x=>x.name===name||x.database_name===name);
 }
 const id=db?.uuid||db?.id||db?.database_id;
 if(!id||!/^[0-9a-f-]{36}$/i.test(id))throw Error('D1 no disponible; no se modificó la publicación.');
 binding.database_id=id;
 fs.writeFileSync('wrangler.json',JSON.stringify(config,null,2)+'\n');
}
exec(['d1','migrations','apply','DB','--remote']);
exec(['deploy']);
