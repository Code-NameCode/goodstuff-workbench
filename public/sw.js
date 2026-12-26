const CACHE='workbench-shell-v6';
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/','/manifest.webmanifest','/icon.svg','/icon-32.png','/icon-192.png','/icon-512.png','/session-glow.svg','/startup.svg'])));self.skipWaiting();});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/')||u.pathname==='/ws'||u.pathname==='/standalone'||u.pathname.startsWith('/standalone/'))return;
 if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put('/',copy));}return r;}).catch(()=>caches.match('/')));return;}
 if(u.pathname.startsWith('/assets/')||u.pathname.startsWith('/icon-')||['/icon.svg','/session-glow.svg','/startup.svg'].includes(u.pathname))e.respondWith(caches.open(CACHE).then(c=>c.match(e.request).then(r=>r||fetch(e.request).then(v=>{if(v.ok)c.put(e.request,v.clone());return v;}))));
});
