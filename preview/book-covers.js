function bookCoverAttributes(book) {
 const local=book.files?.find(file=>['epub','mp3','m4b','m4a','pdf'].includes(file.kind)&&file.id!=='sample')
 return {
  'cover-title':book.title||'',
  'cover-author':book.author||'',
  'cover-isbn':book.isbn||'',
  'cover-url':book.cover||'',
  'cover-file':local?.id||'',
 }
}

// Cloth colours for books without a usable cover. The same book always gets the same one.
const jacketPalette=[
 ['#24386b','#f1e6c8'],['#e9c452','#2a2f52'],['#a3202d','#fbe6cb'],['#1b7074','#ffffff'],['#eab4ac','#5f2536'],
 ['#6a4378','#f6e2ff'],['#d9d2bd','#2b2b22'],['#2f4f86','#ffffff'],['#93a65e','#14180a'],['#e58a3c','#3d120b'],
]
function jacketColours(title,author){
 let hash=0
 for(const letter of (title||'')+(author||''))hash=(hash*31+letter.codePointAt(0))>>>0
 return jacketPalette[hash%jacketPalette.length]
}

const coverLookups=new Map()
const embeddedCovers=new Map()
let coverSearchQueue=Promise.resolve()
let coverFileQueue=Promise.resolve()

function sharedCoverRequest(requests,key,work) {
 if(requests.has(key))return requests.get(key)
 if(requests.size>=80)requests.delete(requests.keys().next().value)
 const pending=work()
 requests.set(key,pending)
 pending.catch(()=>{if(requests.get(key)===pending)requests.delete(key)})
 return pending
}

function openLibraryCoverRequest(path) {
 // One search starts each second. A slow answer does not hold back the next one.
 const turn=coverSearchQueue
 coverSearchQueue=turn.then(()=>new Promise(resolve=>setTimeout(resolve,1100)))
 return turn.then(()=>openLibraryJson(path,AbortSignal.timeout(7000)))
}

function storedCoverEntries() {
 try{return JSON.parse(localStorage.getItem('iw-cover-matches-v2:'+(user?.id||'guest'))||'{}')}
 catch{return {}}
}

function storeCoverMatch(key,url) {
 const entries=storedCoverEntries()
 entries[key]={url,until:Date.now()+(url?30:3)*86400000}
 const recent=Object.entries(entries).sort((a,b)=>b[1].until-a[1].until).slice(0,600)
 try{localStorage.setItem('iw-cover-matches-v2:'+(user?.id||'guest'),JSON.stringify(Object.fromEntries(recent)))}catch{}
}

const coverNames=author=>metadataWords(matchAuthor(author||'')).split(' ').filter(Boolean)

// "Miguel de Cervantes" and "Miguel de Cervantes Saavedra", or "J. Austen" and "Jane Austen", are the same writer.
function sameWriter(one,other){
 const a=coverNames(one),b=coverNames(other)
 if(!a.length||!b.length)return false
 const [short,long]=a.length<=b.length?[a,b]:[b,a]
 if(short.length>1&&short.every(word=>long.includes(word)))return true
 return short.length>1&&short.at(-1)===long.at(-1)&&short[0][0]===long[0][0]&&(short[0].length===1||long[0].length===1)
}

const differentWork=/\b(graphic novel|comic|manga|abridged|adaptation|adaptacion|novela grafica|resumen|summary|study guide|sparknotes|cliffsnotes|analysis|analisis|companion|collection|omnibus|pack|guia de lectura)\b/

// 3: same title, 2: one of them only adds a subtitle, 1: a fuller name such as "Don Quijote de la Mancha", 0: another book.
function coverTitleMatch(wanted,found){
 const title=metadataWords(matchTitle(wanted)),other=metadataWords(matchTitle(found))
 if(!title||!other||differentWork.test(metadataWords(found))!==differentWork.test(metadataWords(wanted)))return 0
 if(title===other)return 3
 const main=text=>metadataWords(matchTitle(text).split(/[:;(]| [-–—] /)[0])
 // Two different subtitles are two different books, often from one series.
 if(main(wanted)===main(found)&&(title===main(wanted)||other===main(found)))return 2
 return title.length>5&&other.startsWith(title+' ')&&/^(?:de|del|of|or|o) /.test(other.slice(title.length+1))?1:0
}

// Apple allows about 20 searches a minute, so a whole shelf can ask at once and only the rest waits.
const appleSearchKey='iw-apple-searches',appleSearchLimit=16
let appleCoverQueue=Promise.resolve(),appleSearchesWaiting=0
function recentAppleSearches(){
 let times=[]
 try{times=JSON.parse(localStorage.getItem(appleSearchKey))||[]}catch{}
 const now=Date.now()
 return times.filter(time=>time<=now&&now-time<60000)
}
const appleSearchReady=()=>recentAppleSearches().length+appleSearchesWaiting<appleSearchLimit
function appleCoverSearch(term,country){
 appleSearchesWaiting++
 const turn=appleCoverQueue.then(async()=>{
  for(let times=recentAppleSearches();times.length>=appleSearchLimit;times=recentAppleSearches())
   await new Promise(resolve=>setTimeout(resolve,60050-(Date.now()-times[0])))
  try{localStorage.setItem(appleSearchKey,JSON.stringify([...recentAppleSearches(),Date.now()]))}
  catch{await new Promise(resolve=>setTimeout(resolve,3100))}
  appleSearchesWaiting--
 })
 appleCoverQueue=turn
 return turn.then(()=>searchAppleBookStore(term,country,AbortSignal.timeout(8000)))
}

function automaticCoverMatch({title,author,isbn}) {
 const name=matchTitle(title.trim())
 const canonical=metadataWords(name)
 const writer=coverNames(author).join(' ')
 const edition=isbn.replace(/[-\s]/g,'').toUpperCase()
 const identifier=/^(?:97[89]\d{10}|\d{9}[0-9X])$/.test(edition)?edition:''
 if(!canonical&&!identifier)return Promise.resolve('')
 const key=JSON.stringify([canonical,writer,identifier])
 const saved=storedCoverEntries()[key]
 if(saved?.until>Date.now())return Promise.resolve(saved.url)
 return sharedCoverRequest(coverLookups,key,async()=>{
  let failed=false
  const attempt=work=>work.catch(()=>{failed=true;return null})
  const keep=async url=>{
   if(!url||!await loadsCover(url,AbortSignal.timeout(6000)))return ''
   storeCoverMatch(key,url)
   return url
  }
  const openLibraryImage=id=>Number.isSafeInteger(id)&&id>0?`https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`:''
  if(identifier){
   // ISBN resolves a specific edition, including its language and jacket.
   const response=await attempt(openLibraryCoverRequest('/isbn/'+identifier+'.json'))
   const cover=await keep(openLibraryImage(response?.covers?.find(id=>Number.isSafeInteger(id)&&id>0)))
   if(cover)return cover
  }
  const main=name.split(/[:;(]/)[0].trim()||name
  const answers={}
  const appleCoverMatch=async(countries,lowest)=>{
   for(const country of countries){
    const found=await (answers[country]??=attempt(appleCoverSearch(main+' '+matchAuthor(author),country)))
    const best=(found||[]).map(({item,cover})=>({cover,score:sameWriter(author,item.artistName)?coverTitleMatch(title,item.trackName):0}))
     .filter(({score})=>score>=lowest).sort((a,b)=>b.score-a.score)[0]
    const cover=await keep(best?.cover.replace(/\/\d+x\d+bb\./,'/600x600bb.'))
    if(cover)return cover
   }
   return ''
  }
  // Open Library shows one cover per work in any language, so a Spanish title asks the Spanish store first.
  const spanish=/[áéíóúñ¿¡]/i.test(title)||/\b(?:el|la|los|las|del|una|y)\b/i.test(title)
  const stores=spanish?['es','us']:['us','es']
  // Apple answers faster, so it goes first while it still takes searches. Open Library takes the rest meanwhile.
  if(canonical&&writer&&(spanish||appleSearchReady())){
   const cover=await appleCoverMatch([stores[0]],3)
   if(cover)return cover
  }
  if(canonical){
   const query=new URLSearchParams({title:main,fields:'title,author_name,cover_i,edition_count',limit:'20'})
   if(writer)query.set('author',matchAuthor(author))
   const docs=(await attempt(openLibraryCoverRequest('/search.json?'+query)))?.docs||[]
   const ranked=docs.filter(work=>typeof work.title==='string').map(work=>({work,score:coverTitleMatch(title,work.title)}))
    .filter(({work,score})=>score&&(writer?work.author_name?.some(other=>sameWriter(author,other)):score===3))
    .sort((a,b)=>b.score-a.score||(b.work.edition_count||0)-(a.work.edition_count||0))
   // Without an author, only a title that one writer uses is safe to match.
   const known=writer||new Set(ranked.map(({work})=>work.author_name?.[0])).size===1
   for(const {work} of known?ranked.filter(({work,score})=>score===ranked[0].score&&work.cover_i>0).slice(0,3):[]){
    const cover=await keep(openLibraryImage(work.cover_i))
    if(cover)return cover
   }
   if(writer){
    const cover=await appleCoverMatch(stores,1)
    if(cover)return cover
   }
  }
  // A failed search is not an answer, so only a complete one is remembered.
  if(failed){coverLookups.delete(key);return saved?.url||''}
  storeCoverMatch(key,'')
  return ''
 })
}

function deviceBookCover(id) {
 if(!id)return Promise.resolve('')
 return sharedCoverRequest(embeddedCovers,id,()=>{
  const pending=coverFileQueue.then(async()=>{
   const file=await disk('get',id)
   if(file?.kind==='epub')return epubJacket(file.file)
   if(file?.kind==='pdf')return pdfJacket(file)
   return ['mp3','m4b','m4a'].includes(file?.kind)?window.IWReader.audioArtwork(file.file):''
  })
  coverFileQueue=pending.catch(()=>{})
  return pending
 })
}

async function pdfJacket(book){
 const pdf=await loadPDF(book)
 try{
  const page=await pdf.getPage(1),scale=400/page.getViewport({scale:1}).width
  const viewport=page.getViewport({scale}),canvas=document.createElement('canvas')
  canvas.width=viewport.width;canvas.height=viewport.height
  await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
  return canvas.toDataURL('image/jpeg',.85)
 }finally{await pdf.destroy()}
}

// A spine takes its colours from the same cover the book shows, when the browser may read it.
const spineColours=new Map()
function bookSpineColours(book){
 const key=JSON.stringify(bookCoverAttributes(book))
 return sharedCoverRequest(spineColours,key,async()=>{
  const local=bookCoverAttributes(book)['cover-file']
  const sources=[()=>book.cover,()=>deviceBookCover(local),
   ()=>automaticCoverMatch({title:book.title||'',author:book.author||'',isbn:book.isbn||''})]
  for(const source of sources){
   const url=await Promise.resolve(source()).catch(()=>'')
   if(!url)continue
   const img=new Image()
   img.crossOrigin='anonymous'
   img.referrerPolicy='no-referrer'
   img.src=url
   try{
    await img.decode()
    if(img.naturalWidth>1)return window.IWReader.coverColour(img)
   }catch{}
  }
  return null
 })
}

const visibleBookCovers=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){
  if(!isIntersecting)continue
  visibleBookCovers.unobserve(target)
  void target.loadCover()
 }
},{rootMargin:'200px',scrollMargin:'200px'})

class InkBookCover extends HTMLElement {
 static observedAttributes=['cover-title','cover-author','cover-isbn','cover-url','cover-file']
 connectedCallback(){this.setup()}
 disconnectedCallback(){
  visibleBookCovers.unobserve(this)
  if(this.dataset.coverSource==='generated')this.revision=(this.revision||0)+1
 }
 attributeChangedCallback(name,previous,value){
  if(previous===value||!this.isConnected||this.setupQueued)return
  this.setupQueued=true
  queueMicrotask(()=>{
   this.setupQueued=false
   if(this.isConnected)this.setup()
  })
 }
 setup(){
  const signature=JSON.stringify(InkBookCover.observedAttributes.map(name=>this.getAttribute(name)))
  if(signature===this.signature){
   if(this.dataset.coverSource==='generated')visibleBookCovers.observe(this)
   return
  }
  this.signature=signature
  this.revision=(this.revision||0)+1
  this.dataset.coverSource='generated'
  const [cloth,ink]=jacketColours(this.getAttribute('cover-title'),this.getAttribute('cover-author'))
  this.style.setProperty('--jacket',cloth)
  this.style.setProperty('--jacket-ink',ink)
  this.setAttribute('aria-hidden','true')
  const title=document.createElement('span')
  title.textContent=this.getAttribute('cover-title')
  const author=document.createElement('span')
  author.textContent=this.getAttribute('cover-author')
  author.className='coverByline'
  this.replaceChildren(title,author)
  this.translate=false
  visibleBookCovers.observe(this)
 }
 async loadCover(){
  const before=this.revision
  if(this.attempted===before)return
  this.attempted=before
  const read=name=>this.getAttribute('cover-'+name)||''
  const display=async(url,source)=>{
   if(!url||before!==this.revision)return false
   const img=new Image()
   img.alt=''
   img.decoding='async'
   img.referrerPolicy='no-referrer'
   img.src=url
   try{await img.decode()}catch{return false}
   if(!this.isConnected||before!==this.revision||img.naturalWidth<=1||img.naturalHeight<=1)return false
   this.replaceChildren(img)
   this.dataset.coverSource=source
   return true
  }
  if(await display(read('url'),'saved'))return
  if(before!==this.revision)return
  const embedded=await deviceBookCover(read('file')).catch(()=>'')
  if(await display(embedded,'embedded')||before!==this.revision)return
  const match=await automaticCoverMatch({title:read('title'),author:read('author'),isbn:read('isbn')}).catch(()=>'')
  await display(match,'matched')
 }
}
customElements.define('iw-book-cover',InkBookCover)
