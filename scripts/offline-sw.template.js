// Generated from all versioned shell bytes by scripts/build.mjs.
const VERSION='__OFFLINE_VERSION__';
const PREFIX='argentina-2030-shell-';
const CACHE=PREFIX+VERSION;
const FILES=__OFFLINE_FILES__;
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 try{await c.addAll(FILES.map(p=>new Request(new URL(p,self.location.origin),{cache:'reload'})))}
 catch(error){await caches.delete(CACHE);throw error}
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 // Only the complete local game and bench; never the API, chat or external videos.
 const p=u.pathname==='/index.html'?'/':u.pathname==='/banco.html'?'/banco':u.pathname;
 if(!FILES.includes(p))return;
 // In connected sessions serve the current published game; a prepared cache is the fallback only.
 e.respondWith((async()=>{try{const r=await fetch(e.request,{cache:'no-cache'});if(r.ok)return r;const c=await caches.open(CACHE);return await c.match(p)||r}catch(error){const c=await caches.open(CACHE);const r=await c.match(p);if(r)return r;throw error}})());
});
self.addEventListener('message',e=>{
 if(e.data?.type!=='ARG_OFFLINE_STATUS'||!e.ports[0])return;
 e.waitUntil((async()=>{const c=await caches.open(CACHE);const files=await Promise.all(FILES.map(p=>c.match(p)));e.ports[0].postMessage({ready:files.every(Boolean),version:VERSION})})());
});
