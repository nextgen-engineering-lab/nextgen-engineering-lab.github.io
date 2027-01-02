'use strict';
const build='fbcce3214e86',prefix='nextgen-bell-mobile-',cacheId=prefix+build;
const here=path=>new URL(path,self.registration.scope).href;
const root=here('./');
const assets={"skins":["./black-e118a4717.webp","./blue-eaca62da3.webp","./orange-a472bc44c.webp","./red-5568953dd.webp"],"audio":["./cue1-2b1142d23.flac","./cue2-4689b4ab4.flac","./cue3-11de155e7.flac"]};
const essential=[...assets.audio,assets.skins[0],...assets.skins.slice(1)].map(here);
const optional=['manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'].map(here);
const all=new Set([root,...essential,...optional]);
async function seed(cache,key){
 const resp=await fetch(key,{cache:'force-cache'});
 if(!resp.ok||resp.status===206)throw Error('Bell resource incomplete');
 await cache.put(key,resp);
}
async function shell(cache){
 const valid=async r=>r.ok&&(await r.clone().text()).includes('name="bell-version" content="'+build+'"');
 let page=await fetch(root,{cache:'force-cache'});
 if(!await valid(page)){
  page=await fetch(root+'?release='+build,{cache:'reload'});
  if(!await valid(page))throw Error('Inconsistent Bell release');
 }
 await cache.put(root,page);
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheId);
 await shell(cache);
 for(const key of essential)await seed(cache,key);
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheId);
 await self.clients.claim();
 const prior=(await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==cacheId);
 await Promise.all(prior.map(k=>caches.delete(k)));
 await Promise.allSettled(optional.map(key=>seed(cache,key)));
})()));
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||req.headers.has('range'))return;
 const u=new URL(req.url);u.search='';u.hash='';
 const key=u.href===here('index.html')?root:u.href;
 if(!all.has(key))return;
 e.respondWith((async()=>{
  const cache=await caches.open(cacheId);
  const stored=await cache.match(key);
  if(stored)return stored;
  const res=await fetch(req);
  if(res.ok&&res.status===200)await cache.put(key,res.clone()).catch(()=>{});
  return res;
 })());
});
self.addEventListener('message',e=>{
 if(e.data!=='bell-cache-check'||!e.ports[0])return;
 e.waitUntil((async()=>{
  const cache=await caches.open(cacheId);
  const urls=new Set((await cache.keys()).map(r=>r.url));
  const ready=[root,...essential].every(key=>urls.has(key));
  e.ports[0].postMessage({version:build,ready});
 })());
});
