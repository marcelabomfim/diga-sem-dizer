const CACHE='diga-sem-dizer-v2';
const ASSETS=['/','/index.html','/classic.html','/group.css','/group.js','/icon.svg','/manifest.webmanifest'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)));self.skipWaiting()});
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.origin!==location.origin||url.pathname.startsWith('/api/'))return;
  e.respondWith(fetch(e.request).catch(async()=>{const cached=await caches.match(e.request,{ignoreSearch:true});if(cached)return cached;return new Response('Offline',{status:503});}));
});
self.addEventListener('activate',e=>e.waitUntil(Promise.all([self.clients.claim(),caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('diga-sem-dizer-')&&k!==CACHE).map(k=>caches.delete(k))))])));
