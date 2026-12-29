// Shared catalogue, editor and reader operations used by the React Library.
function libraryActions() {
 const translations={
  'Searching catalogue…':'Buscando en el catálogo…',
  'Catalogue unavailable. Try again.':'El catálogo no está disponible. Vuelve a intentarlo.',
  'Available to download':'Disponibles para descargar',
  'Download & add':'Descargar y añadir',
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
  signIn:()=>go('Profile'),manual:()=>edit(),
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

async function searchLibraryApple(term, signal) {
 const compact=term.replace(/[-\s]/g,'').toUpperCase()
 const isbn=/^(?:\d{9}[\dX]|97[89]\d{10})$/.test(compact)?compact:''
 const params=new URLSearchParams({term:isbn||term,entity:'ebook',country:language==='es'?'ES':'US',limit:'12'})
 const controller=AbortSignal.any([signal,AbortSignal.timeout(12000)])
 const response=await fetch('https://itunes.apple.com/search?'+params,{signal:controller,credentials:'omit'})
 if(!response.ok)throw Error('Apple Books search failed')
 const {results}=await response.json()
 const matches=results.filter(item=>item?.kind==='ebook'&&typeof item.trackName==='string'&&item.trackName.trim())
 if(!matches.length)return []
 const candidates=matches.map(item=>{
  const genres=Array.isArray(item.genres)?item.genres:[]
  const genre=genres.find(value=>typeof value==='string'&&value.trim()&&!['books','libros'].includes(fold(value)))
  return {title:item.trackName.trim(),author:typeof item.artistName==='string'?item.artistName.trim():'',genre:genre?.trim()||''}
 })
 const works=findOpenLibraryWorks(candidates,isbn,controller).catch(()=>null)
 return matches.map((item,index)=>{
  const book=candidates[index]
  return {
   key:index,book,isbn,year:String(item.releaseDate??'').match(/^\d{4}/)?.[0],
   work:works.then(found=>found===null?undefined:found.get(book)??null),
  }
 })
}

async function searchLibraryCatalogue(term) {
 if(!user)return []
 let result=await client.rpc('search_catalogue_v2',{term})
 if(result.error?.code==='PGRST202')result=await client.rpc('search_catalogue',{term})
 return check(result).filter(catalogueFileKind)
}
