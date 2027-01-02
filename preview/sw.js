const cacheName='ink-reader-react-v5'
const files=['./','./index.html','./phone.html','./reader.css','./style.css','./shelf.css','./cloud.js','./config.js','./language.js','./preview.js','./react-views.js','./library-services.js','./reader-view.js','./reader.js','./sessions.js','./book-requests.js','./book-covers.js','./notifications.js','./fflate.js','./pdf.min.mjs','./pdf.worker.min.mjs','./assets/etching.png','./assets/seal.png','./assets/rat-ampersand.png','./assets/covers.png']
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const keys=await caches.keys()
 await Promise.all(keys.filter(key=>key.startsWith('ink-reader-')&&key!==cacheName).map(key=>caches.delete(key)))
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&files.some(f=>new URL(f,self.location.href).href===e.request.url))e.respondWith(fetch(e.request).then(async response=>{if(response.ok){const cache=await caches.open(cacheName);await cache.put(e.request,response.clone())}return response}).catch(()=>caches.match(e.request)))
})
