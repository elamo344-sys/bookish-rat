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
 const request=coverSearchQueue.then(()=>openLibraryJson(path,AbortSignal.timeout(7000)))
 coverSearchQueue=request.catch(()=>{}).then(()=>new Promise(resolve=>setTimeout(resolve,1100)))
 return request
}

function storedCoverEntries() {
 try{return JSON.parse(localStorage.getItem('iw-cover-matches-v1:'+(user?.id||'guest'))||'{}')}
 catch{return {}}
}

function storeCoverMatch(key,url) {
 const entries=storedCoverEntries()
 entries[key]={url,until:Date.now()+(url?30:3)*86400000}
 const recent=Object.entries(entries).sort((a,b)=>b[1].until-a[1].until).slice(0,200)
 try{localStorage.setItem('iw-cover-matches-v1:'+(user?.id||'guest'),JSON.stringify(Object.fromEntries(recent)))}catch{}
}

function automaticCoverMatch({title,author,isbn}) {
 const full=matchTitle(title.trim())
 const [main,...subtitle]=full.split(':')
 const differentWork=/\b(graphic novel|abridged|adaptation|adaptacion|novela grafica|resumen|summary|collection|omnibus)\b/
 const name=(differentWork.test(metadataWords(subtitle.join(':')))?full:main).trim()
 const canonical=metadataWords(name)
 const writer=metadataWords(matchAuthor(author))
 const edition=isbn.replace(/[-\s]/g,'').toUpperCase()
 const identifier=/^(?:97[89]\d{10}|\d{9}[0-9X])$/.test(edition)?edition:''
 if(!canonical&&!identifier)return Promise.resolve('')
 const key=JSON.stringify([canonical,writer,identifier])
 const saved=storedCoverEntries()[key]
 if(saved?.until>Date.now())return Promise.resolve(saved.url)
 return sharedCoverRequest(coverLookups,key,async()=>{
  const checkCover=async id=>{
   if(!Number.isSafeInteger(id)||id<=0)return ''
   const url=`https://covers.openlibrary.org/b/id/${id}-M.jpg?default=false`
   return await loadsCover(url,AbortSignal.timeout(5000))?url:''
  }
  if(identifier){
   // ISBN resolves a specific edition, including its language and jacket.
   const response=await openLibraryCoverRequest('/isbn/'+identifier+'.json').catch(()=>null)
   const cover=await checkCover(response?.covers?.find(id=>Number.isSafeInteger(id)&&id>0))
   if(cover){storeCoverMatch(key,cover);return cover}
  }
  if(!canonical)return ''
  const query=new URLSearchParams({title:name,fields:'title,author_name,key,cover_i,edition_count',limit:'12'})
  const {docs=[]}=await openLibraryCoverRequest('/search.json?'+query)
  const candidates=docs.filter(work=>typeof work.title==='string'&&metadataWords(matchTitle(work.title))===canonical)
  const matches=writer?candidates.filter(work=>work.author_name?.some(name=>metadataWords(name)===writer)):candidates
  const match=writer?selectOpenLibraryWork(matches,''):matches.length===1?matches[0]:null
  const cover=await checkCover(match?.cover_i)
  storeCoverMatch(key,cover)
  return cover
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

const visibleBookCovers=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){
  if(!isIntersecting)continue
  visibleBookCovers.unobserve(target)
  void target.loadCover()
 }
},{rootMargin:'48px'})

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
