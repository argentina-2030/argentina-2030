// Cache only the self-contained bench, never the general data APIs or private content.
const CACHE='argentina-banco-v5';
const PAGE='/banco';
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.add(new Request(PAGE,{cache:'reload'}));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('argentina-banco-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname!==PAGE)return;
 e.respondWith((async()=>{const c=await caches.open(CACHE);try{const r=await fetch(e.request);if(r.ok){await c.put(PAGE,r.clone());return r}throw Error()}catch{return await c.match(PAGE)||await caches.match(PAGE)||new Response('Banco no preparado. Abrilo una vez con conexión.',{status:503})}})());
});
