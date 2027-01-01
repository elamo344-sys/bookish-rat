// React receives snapshots from the existing device file and progress engine.
let shelfRevision=0
let shelfItems=[]
let shelfStatus=''
let shelfBusy=false

function updateReaderShelf(status=shelfStatus) {
 const node=$('#readingDesk')
 if(!node||tab!=='Reader')return
 shelfStatus=status
 window.IWReader.shelf(node,{
  items:shelfItems, reading:books.filter(book=>book.status==='Reading'),
  signedIn:Boolean(user), status:shelfStatus, busy:shelfBusy, allowed, symbols, t:readerText,
  open:openLocal, manage:manageLocal, details:libraryFromFile, importFile:importLocal,
  request:book=>openCatalogueBookRequest({title:book.title,author:book.author}),
  find:searchLibraryCatalogue,
  download:item=>getEdition(item,{preview:false,current:()=>tab==='Reader',readNow:true}),
  signIn:()=>go('Profile'),
  library:()=>go('Library'),
 })
}

function readerText(message) {
 if(language!=='es')return message
 if(message==='Read')return 'Leer'
 if(message==='Listen')return 'Escuchar'
 return tr(message)
}

function readerShelfItem(file) {
 const book=linked(file.id)
 const position=loc(file.id)
 const audio=isAudio(file)
 const format=audio?'Audiobook':file.kind.toUpperCase()
 const name=position.percent===100?'Finished':position.started?'Resume':audio?'Listen':'Read'
 const page=position.pagePosition?.filePage
 let progress=''
 if(position.started) {
  progress=' · '+(audio?clock(position.offset):page?tr(`Page ${page} of ${position.pagePosition.filePages}`):position.percent+'%')
 }
 return {
  id:file.id,title:book?.title||file.title,author:book?.author||file.author,
  cover:book?.cover||file.cover,isbn:book?.isbn||file.isbn,files:[{id:file.id,kind:file.kind}],
  kind:file.kind,format,audio,linked:Boolean(book),
  percent:position.percent,resume:readerText(name)+progress,
 }
}

const readerActions={
 t:readerText,
 close:()=>void closeLocal(),
 bookmarks:()=>marks(),
 bookmark:()=>markHere(),
 audioReady:event=>{
  const x=current
  if(!x||event.currentTarget!==x.audio)return
  x.audio.currentTime=Math.min(x.p.offset, x.audio.duration)
  x.ready=true
  record()
 },
 audioError:event=>{
  if(!current||event.currentTarget!==current.audio)return
  current.audioError=true
  renderReaderView(current)
 },
 record:event=>{
  if(current&&(!event.currentTarget.matches('audio')||event.currentTarget===current.audio))record()
 },
 toggleAudio:()=>{const audio=current?.audio;if(audio){if(audio.paused)void audio.play().catch(()=>notice('Could not play audio'));else audio.pause()}},
 pauseAudio:()=>current?.audio?.pause(),
 seek:seconds=>{const audio=current?.audio;if(audio&&Number.isFinite(audio.duration)){audio.currentTime=Math.max(0,Math.min(audio.duration,seconds));record()}},
 skip:seconds=>skip(seconds),speed:rate=>{if(current?.audio){current.audio.playbackRate=rate;localStorage.setItem('iw-audio-rate',String(rate))}},
 page:index=>void displayPage(index).catch(readerIssue),
 turn:direction=>turnPage(direction),contents:()=>contents(),adjust:direction=>adjust(direction),
 style:()=>readingStyle(),passage:()=>passage(),finish:()=>finishBook(),
}

async function readerIssue(error) {
 await closeLocal()
 reportIssue(error)
}

function renderReaderView(x,immediate=false) {
 if(current!==x)return
 const pdf=Boolean(x.pdf)
 const audio=isAudio(x.b)
 const index=Math.max(0,Math.min(x.count-1,x.p.index))||0
 const cover=linked(x.b.id)?.cover||x.b.cover
 window.IWReader.show(pane,x.b.id,{
  book:{...x.b,cover},
  view:{
   audio,pdf,index,count:x.count||0,chapter:x.chapters?.[index],chapters:x.chapters,
   media:x.url,audioError:x.audioError,turn:x.turn,percent:x.ready?x.p.percent:null,
   currentTime:x.audio?.currentTime??x.p.offset??0,duration:x.audio?.duration||0,paused:x.audio?.paused??true,
   audioChapters:x.audioChapters||[],
   pageLabel:x.pageLabel||'',saveStatus:x.saveStatus||'',fontSize:readingFont,
   fontFamily:({'Sans serif':'system-ui',Monospace:'monospace'})[localStorage.getItem('iw-face')]||'var(--serif)',
   margin:({Narrow:'4%',Wide:'12%'})[localStorage.getItem('iw-margin')]||'7%',
  },
  actions:{...readerActions,symbols},
 },immediate)
}
