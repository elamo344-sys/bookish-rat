const cacheName='ink-reader-react-v6'
const files=['./','./phone.html','./reader.css','./style.css','./shelf.css','./cloud.js','./config.js','./language.js','./preview.js','./react-views.js','./library-services.js','./reader-view.js','./reader.js','./sessions.js','./book-requests.js','./book-covers.js','./notifications.js','./fflate.js','./pdf.min.mjs','./pdf.worker.min.mjs','./assets/etching.png','./assets/seal.png','./assets/rat-ampersand.png','./assets/covers.png']
const library='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'
// These two outlive a release, so a new version does not download every font and cover again.
const fontCache='ink-fonts-v1',coverCache='ink-covers-v1',coverLimit=300
const address=path=>new URL(path,self.location.href).href
const paths=new Map(files.map(file=>[address(file),file]))
paths.set(address('./index.html'),'./')

self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(async cache=>{
 await cache.addAll(files)
 // Another site serves this one, so its outage must not stop the update.
 await cache.add(new Request(library,{mode:'cors',credentials:'omit'})).catch(()=>{})
}).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const keys=await caches.keys()
 await Promise.all(keys.filter(key=>key.startsWith('ink-reader-')&&key!==cacheName).map(key=>caches.delete(key)))
 await self.clients.claim()
})()))

const open=request=>new Request(request.url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer'})

// Saving is a bonus: a full disk must never cost the reader the answer itself.
function keep(event,name,key,response,after){
 const copy=response.clone()
 event.waitUntil(caches.open(name).then(async cache=>{await cache.put(key,copy);await after?.(cache)}).catch(()=>{}))
 return response
}

// When one file gets no answer, the rest of the page comes from the saved copy too.
const patience=4000
let savedUntil=0
async function newest(event,request,key,name=cacheName){
 const network=fetch(request).then(response=>response.ok&&!response.redirected?keep(event,name,key,response):response)
 event.waitUntil(network.catch(()=>{}))
 const saved=()=>caches.open(name).then(cache=>cache.match(key)).catch(()=>undefined)
 let timer
 const slow=new Promise(resolve=>{timer=setTimeout(resolve,Date.now()<savedUntil?0:patience)})
 try{
  const response=await Promise.race([network,slow])
  if(response)return response
  const copy=await saved()
  if(!copy)return await network
  savedUntil=Date.now()+15000
  return copy
 }catch(error){
  const copy=await saved()
  if(copy)return copy
  throw error
 }finally{clearTimeout(timer)}
}

async function savedFirst(event,name,after){
 const url=event.request.url
 const saved=await caches.open(name).then(cache=>cache.match(url)).catch(()=>undefined)
 if(saved)return saved
 let response
 try{response=await fetch(open(event.request))}
 catch{return fetch(event.request)}
 return response.ok?keep(event,name,url,response,after):response
}

// The oldest covers make room for new ones.
async function trimCovers(cache){
 const saved=await cache.keys()
 await Promise.all(saved.slice(0,Math.max(0,saved.length-coverLimit)).map(key=>cache.delete(key)))
}

self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return
 const url=new URL(e.request.url)
 if(url.origin===self.location.origin){
  // A version tag such as ?v=2 asks for the same file.
  const key=paths.get(url.origin+url.pathname)
  if(key)e.respondWith(newest(e,e.request,key))
 }else if(url.href===library)e.respondWith(newest(e,open(e.request),library))
 else if(url.hostname==='fonts.googleapis.com')e.respondWith(newest(e,open(e.request),url.href,fontCache))
 else if(url.hostname==='fonts.gstatic.com')e.respondWith(savedFirst(e,fontCache))
 else if(url.hostname==='covers.openlibrary.org'||url.hostname.endsWith('.mzstatic.com'))e.respondWith(savedFirst(e,coverCache,trimCovers))
})
