// Only the Bell mobile folder is controlled. Cache includes the original audio and digits.
const prefix='nextgen-bell-mobile-';
const cacheId=prefix+'703c5cd33b25';
const local=rel=>new URL(rel,self.registration.scope).href;
const entry=local('./');
const resources=['./','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'].map(local);
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheId);
  await cache.addAll(resources.map(url=>new Request(url,{cache:'reload'})));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheId)await caches.delete(k);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const url=new URL(req.url);
 url.hash='';url.search='';
 const key=url.href===local('index.html')?entry:url.href;
 if(!resources.includes(key))return;
 event.respondWith((async()=>{
  const cache=await caches.open(cacheId);
  const stored=await cache.match(key);
  if(stored)return stored;
  const response=await fetch(req);
  if(response.ok)await cache.put(key,response.clone()).catch(()=>{});
  return response;
 })());
});
self.addEventListener('message',event=>{
 if(event.data!=='bell-cache-check'||!event.ports[0])return;
 event.waitUntil((async()=>{
  const cache=await caches.open(cacheId);
  const ready=!!(await cache.match(entry));
  event.ports[0].postMessage({ready});
 })());
});
