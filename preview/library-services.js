// Shared catalogue, editor and reader operations used by the React Library.
function libraryActions() {
 const translations={
  'Catalogue unavailable. Try again.':'El catálogo no está disponible. Vuelve a intentarlo.',
  'Download again':'Volver a descargar',
  'Preview':'Vista previa',
  'Listen':'Escuchar',
  'Read':'Leer',
  'Opening…':'Abriendo…',
  'On device':'En este dispositivo',
 }
 return {
  books,statuses,symbols,fold,sameBook,details,catalogue:searchLibraryCatalogue,
  signedIn:Boolean(user),accountId:user?.id,
  signIn:()=>go('Profile'),manual:title=>edit(null,title?{title}:{}),
  addBook:()=>addBook(),editShelf:shelfEditor,deviceFiles:()=>go('Reader'),
  importFile:file=>importLocal(file),importTypes:()=>allowed.map(type=>'.'+type).join(','),
  spineColours:bookSpineColours,jacketColours,
  sampleIndex:book=>catalogue.findIndex(sample=>sameBook(sample,book)),
  translate:(message,format=false)=>language==='es'&&format&&translations[message]||tr(message),
  openLibraryDetails:openLibraryBookDetails,
  addApple:(book,work,isbn)=>fillAppleBook(edit(null,book),book,work,isbn),
  request:book=>openCatalogueBookRequest(book&&{title:matchTitle(book.title),author:matchAuthor(book.author)}),
  apple:searchLibraryApple,
  editionLabel:item=>catalogueEditionLabel(item,catalogueFileKind(item)),
  getEdition,
 }
}

const addBookLanguages={en:'English',es:'Spanish'}
function addBookLanguage(code) {
 const base=String(code??'').trim().toLowerCase().split(/[-_]/,1)[0]
 const languageCode={eng:'en',spa:'es'}[base]??base
 return Object.hasOwn(addBookLanguages,languageCode)?languageCode:''
}

function appleCover(url) {
 try{
  const image=new URL(url)
  return image.protocol==='https:'&&/^is\d+-ssl\.mzstatic\.com$/.test(image.hostname)?image.href:''
 }catch{return ''}
}

function loadsCover(url,signal) {
 if(signal.aborted)return Promise.resolve(false)
 return new Promise(resolve=>{
  const image=new Image()
  const finish=valid=>{
   image.onload=image.onerror=null
   signal.removeEventListener('abort',cancel)
   resolve(valid)
  }
  const cancel=()=>{finish(false);image.removeAttribute('src')}
  image.referrerPolicy='no-referrer'
  image.onload=()=>finish(image.naturalWidth>1&&image.naturalHeight>1)
  image.onerror=()=>finish(false)
  signal.addEventListener('abort',cancel,{once:true})
  image.src=url
 })
}

async function searchAppleBookStore(term,country,signal) {
 const params=new URLSearchParams({term,entity:'ebook',country,limit:'6'})
 const response=await fetch('https://itunes.apple.com/search?'+params,{signal,credentials:'omit'})
 if(!response.ok)throw Error('Apple Books search failed')
 const {results}=await response.json()
 return results.slice(0,6).flatMap(item=>{
  if(item?.kind!=='ebook'||typeof item.trackName!=='string'||!item.trackName.trim()||!Number.isSafeInteger(item.trackId)||item.trackId<=0)return []
  const cover=appleCover(item.artworkUrl100)
  if(!cover)return []
  return [{item,cover,edition:country+'/'+item.trackId}]
 })
}

async function searchLibraryApple(term, signal) {
 const compact=term.replace(/[-\s]/g,'').toUpperCase()
 const isbn=/^(?:\d{9}[\dX]|97[89]\d{10})$/.test(compact)?compact:''
 const controller=AbortSignal.any([signal,AbortSignal.timeout(14000)])
 const countries=language==='es'?['es','us']:['us','es']
 const stores=await Promise.allSettled(countries.map(country=>searchAppleBookStore(isbn||term,country,controller)))
 if(stores.every(store=>store.status==='rejected'))throw Error('Apple Books search failed')
 const matches=stores.flatMap(store=>store.status==='fulfilled'?store.value:[])
 if(!matches.length)return []
 const params=new URLSearchParams()
 for(const {edition} of matches)params.append('edition',edition)
 const response=await fetch('/api/book-editions?'+params,{signal:controller,credentials:'omit'})
 if(!response.ok)throw Error('Could not verify edition languages')
 const details=await response.json()
 const imageSignal=AbortSignal.any([controller,AbortSignal.timeout(4500)])
 const eligible=matches.filter(({edition})=>addBookLanguage(details[edition]?.language))
 const images=await Promise.all(eligible.map(({cover})=>loadsCover(cover,imageSignal)))
 const seen=new Set()
 const candidates=eligible.flatMap(({item,cover,edition},index)=>{
  if(!images[index]||seen.has(item.trackId))return []
  seen.add(item.trackId)
  const genres=Array.isArray(item.genres)?item.genres:[]
  const genre=genres.find(value=>typeof value==='string'&&value.trim()&&!['books','libros'].includes(fold(value)))
  const [country,id]=edition.split('/')
  const editionIsbn=details[edition].isbn||isbn
  const book={
   title:item.trackName.trim(),author:typeof item.artistName==='string'?item.artistName.trim():'',
   genre:genre?.trim()||'',cover,isbn:editionIsbn,appleEdition:id,
  }
  return [{
   key:item.trackId,book,isbn:editionIsbn,
   year:String(item.releaseDate??'').match(/^\d{4}/)?.[0],
   version:addBookLanguages[addBookLanguage(details[edition].language)],
   source:'https://books.apple.com/'+country+'/book/id'+id,
  }]
 })
 if(!candidates.length)return []
 const works=findOpenLibraryWorks(candidates.map(({book})=>book),isbn,controller).catch(()=>null)
 return candidates.map(row=>({...row,work:works.then(found=>found===null?undefined:found.get(row.book)??null)}))
}

async function searchLibraryCatalogue(term) {
 if(!user)return []
 let result=await client.rpc('search_catalogue_v2',{term})
 if(result.error?.code==='PGRST202')result=await client.rpc('search_catalogue',{term})
 return check(result).filter(item=>catalogueFileKind(item)&&addBookLanguage(item.language_code))
}
