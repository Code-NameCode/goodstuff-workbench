const prefix='workbench-standalone-'+self.registration.scope+'-';
const cacheName=prefix+'__CACHE_VERSION__';
const shellFiles=__SHELL_FILES__;
const shellUrl=new URL('index.html',self.registration.scope).href;

self.addEventListener('install',event=>{
 event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shellFiles)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(prefix)&&key!==cacheName).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||!request.url.startsWith(self.registration.scope))return;
 if(request.mode==='navigate'){
  event.respondWith(fetch(request).catch(async()=> (await caches.open(cacheName)).match(shellUrl)));
 }else{
  event.respondWith(caches.open(cacheName).then(cache=>cache.match(request)).then(response=>response||fetch(request)));
 }
});
