const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key='iw-edition-2',d=$('#editor'),m=$('main'),nav=$('nav');
const alignMobileNav=(()=>{
 const viewport=window.visualViewport
 if(!viewport||!navigator.userAgent.includes('CriOS/'))return ()=>{}
 const mobile=matchMedia('(max-width:899px)')
 let frame,shift=0
 function schedule(){
  if(frame!==undefined)return
  frame=requestAnimationFrame(()=>{
   frame=undefined
   const editing=document.activeElement?.matches('input:not([type=hidden]),textarea,[contenteditable]:not([contenteditable=false])')
   let next=0
   if(mobile.matches&&Math.abs(viewport.scale-1)<.01&&!editing&&nav.getClientRects().length){
    // On iPhone Chrome, a fixed bar can keep the old layout viewport edge after the toolbar hides.
    const layoutBottom=nav.getBoundingClientRect().bottom-shift
    next=Math.max(0,Math.round(viewport.offsetTop+viewport.height-layoutBottom))
   }
   if(next===shift)return
   shift=next
   nav.style.transform=shift?`translateY(${shift}px)`:''
  })
 }
 viewport.addEventListener('resize',schedule)
 viewport.addEventListener('scroll',schedule)
 mobile.addEventListener('change',schedule)
 document.addEventListener('focusin',schedule)
 document.addEventListener('focusout',schedule)
 window.addEventListener('pageshow',schedule)
 new ResizeObserver(schedule).observe(nav)
 return schedule
})();
const catalogue=[
['Jane Eyre','Charlotte Brontë',320,'Gothic','Reading',128,'I am no bird; and no net ensnares me.'],
['Emma','Jane Austen',470,'Classics'],
['Dune','Frank Herbert',688,'Science fiction'],
['Dracula','Bram Stoker',418,'Gothic'],
['Persuasion','Jane Austen',272,'Classics','Read',272,'You pierce my soul. I am half agony, half hope.'],
['The Waves','Virginia Woolf',324,'Modernism','Read',324]
].map(([title,author,pages,genre,status='Want to read',progress=0,quotes=''],i)=>({id:crypto.randomUUID(),title,author,pages,genre,shelf:'',status,progress,quotes,rating:i===4?5:i===5?4.5:0,series:i===2?'Dune':'',number:i===2?1:''}));
let data=loadLibrary()||{books:[],tone:defaultTone,look:lookVersion,goal:12,faves:[],separateDemoGenres:true},books=data.books;
// Only migrate the original guest seed. The editor adds extra fields to manually created copies.
if(!user && data.separateDemoGenres && !data.retiredSamples){
 const unchanged=books.filter(book=>!data.faves?.some(k=>k.startsWith(book.id+':')) &&
  catalogue.some(sample=>JSON.stringify({...book,id:''})===JSON.stringify({...sample,id:''})))
 if(unchanged.length){
  data.retiredSamples=unchanged
  books=data.books=books.filter(book=>!unchanged.includes(book))
 }
}
persist();
let tab='Home',timer;
const routes=['Home','Library','Friends','Journal','Statistics','Profile','Reader'];
const symbols=['M3 10L12 3 21 10V21H15V14H9V21H3Z','M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21','M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0M15 15L22 22','M2 21Q2 14 9 14Q16 14 16 21M13 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M16 4Q22 8 16 11M17 14Q22 15 22 21','M4 3V21M9 3V21M14 4L20 20M2 21H22','M4 6H21M4 12H17M4 18H14','M3 6H10V13L5 19M14 6H21V13L16 19','M4 20V12M12 20V3M20 20V8','M4 21Q4 13 12 13Q20 13 20 21M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0','M4 12h1M12 12h1M20 12h1','M12 3V21M3 12H21','M21 13A9 9 0 1 1 11 3A7 7 0 0 0 21 13Z','M6 6L18 18M6 18L18 6','M9 5L16 12L9 19','M4 12L10 18L21 6','M3 4H21V20H3ZM3 12H21M12 4V20','M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z'];
const ico=i=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[i]}"/></svg>`;
const friendButton=document.createElement('button')
friendButton.id='friendButton'
friendButton.setAttribute('aria-label','Friends')
friendButton.innerHTML=ico(3)
friendButton.onclick=()=>go('Friends')
$('#profileButton').before(friendButton)
$('#profileButton').before(Object.assign(document.createElement('button'),{
 id:'notificationsButton',type:'button',hidden:true,
 innerHTML:'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10m-8 12a2 2 0 0 0 4 0"/></svg><span aria-hidden="true" hidden></span>'
}))
$('#profileButton').innerHTML=ico(8)+'<span class="wide">Profile</span>';$('#add').innerHTML=ico(10)+'<span class="wide">Add book</span>';
function notice(t){if($('#addSheet').open)$('#addSheet').append($('#toast'));$('#toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',1900)}
function persist(){persistLibrary(data)}
async function save(obj,deleted){
 if(!await writeCloud(obj?[obj]:[],deleted))return false
 const prior=obj&&lookup(obj.id)
 if(deleted)updateJournal(items=>items.filter(item=>item.book!==deleted))
 if(prior)recordProgressHistory(prior,obj)
 if(deleted){const i=books.findIndex(x=>x.id===deleted);if(i<0)return false;books.splice(i,1)}
 else{let b=books.find(x=>x.id===obj.id);if(b)Object.assign(b,obj);else books.unshift(obj)}
 persist();notice(deleted?'Book deleted':user?'Saved to your account':'Saved on this device');return true
}
function recordProgressHistory(prior,book,source){
 if((+prior.progress||0)===(+book.progress||0)&&prior.status===book.status)return
 const now=Date.now()
 updateJournal(items=>{
  const [last,...rest]=items
  const entry={id:crypto.randomUUID(),book:book.id,date:now,mode:'history',progress:+book.progress||0,status:book.status,source}
  return source==='reader'&&last?.source===source&&last.book===book.id&&now-last.date<600000?[entry,...rest]:[entry,...items]
 })
}
function go(name,push=true){
 const bookRoute=/^Book=([\w-]+)$/.exec(name)
 if(bookRoute){openBookPage(bookRoute[1],push);return}
 const leftBook=closeBookPage()
 closeAddBook()
 // Shelves and series used to be a screen of their own.
 if(['Series','Bookshelves'].includes(name)){window.IWLibrary.arrange(name==='Series'?'series':'shelf');name='Library'}
 if(name==='Quotes'){name='Journal';window.IWReactRoute.unmount()}
 if(name==='Discover'){addBook();return}if(!routes.includes(name))name='Home';if(push&&(name!==tab||leftBook||history.state?.circle))visit(null,'#'+name);d.close();tab=name;if(name==='Library')window.IWLibrary.clearSearch();render();window.scrollTo(0,0)}
let bookDialogBaseline=null, pointerOnBackdrop=false, detailsLookupRequest;
function dialogFormValues(){
 return JSON.stringify([...d.querySelectorAll('form')].map(form=>[...new FormData(form)]))
}
function bookDialogHasChanges(){
 return bookDialogBaseline!==null&&(dialogFormValues()!==bookDialogBaseline||
  [...d.querySelectorAll('input')].some(input=>input.validity.badInput))
}
function closeEditor(){
 if(bookDialogBaseline!==null&&loadingCloud)return;
 if(!bookDialogHasChanges()){d.close();return}
 const openPrompt=d.querySelector('[data-discard-prompt]');
 if(openPrompt){openPrompt.querySelector('button').focus();return}
 const previousFocus=document.activeElement;
 const prompt=document.createElement('section');
 prompt.dataset.discardPrompt='';
 prompt.innerHTML='<p role="status">Discard unsaved changes?</p><div class="row"><button type="button">Keep editing</button><button type="button" class="danger">Discard changes</button></div>';
 const [keep,discard]=prompt.querySelectorAll('button');
 keep.onclick=()=>{prompt.remove();previousFocus?.focus()};
 discard.onclick=()=>d.close();
 d.querySelector('.modalHead').after(prompt);
 keep.focus()
}
function bookModal(title,body){modal(title,body,true,true)}
function modal(title,body,isBook=false,dismissOnExit=false){
 detailsLookupRequest?.abort()
 const wasOpen=d.open;
 delete d.dataset.sourceLabel;
 d.innerHTML=`<div class="line modalHead"><h2${isBook?' translate="no"':''}>${esc(title)}</h2><button class="icon" aria-label="Close" onclick="closeEditor()">${ico(12)}</button></div>`+body;
 bookDialogBaseline=dismissOnExit?dialogFormValues():null;
 pointerOnBackdrop=false;
 d.showModal();d.scrollTop=0;
 d.setAttribute('aria-label',isBook?title:tr(title));
 d.dataset.mode=d.querySelector('#bookform')?'edit':d.querySelector('.findBook')?'search':'other';
 if(wasOpen&&dismissOnExit)d.querySelector('.modalHead button').focus()
}
function isDialogBackdrop(event,dialog=d){
 if(event.target!==dialog)return false;
 const {left,right,top,bottom}=dialog.getBoundingClientRect();
 return event.clientX<left||event.clientX>=right||event.clientY<top||event.clientY>=bottom
}
d.addEventListener('pointerdown',event=>{pointerOnBackdrop=isDialogBackdrop(event)});
d.addEventListener('click',event=>{
 if(bookDialogBaseline!==null&&pointerOnBackdrop&&isDialogBackdrop(event)&&!bookDialogHasChanges()&&!loadingCloud)d.close();
 pointerOnBackdrop=false;
});
d.addEventListener('keydown',event=>{
 if(bookDialogBaseline===null||event.key!=='Tab'||event.altKey||event.ctrlKey||event.metaKey)return;
 const stops=[...d.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]')]
  .filter(element=>element.tabIndex>=0&&!element.matches(':disabled')&&element.getClientRects().length&&getComputedStyle(element).visibility==='visible');
 const edge=event.shiftKey?stops[0]:stops.at(-1);
 if(document.activeElement!==edge)return;
 event.preventDefault();
 if(!bookDialogHasChanges()&&!loadingCloud)d.close();
 else (event.shiftKey?stops.at(-1):stops[0])?.focus()
});
d.addEventListener('cancel',event=>{
 if(bookDialogBaseline===null)return;
 event.preventDefault();
 closeEditor()
});
d.addEventListener('close',()=>{if(!d.open)detailsLookupRequest?.abort()});
const row=(i,label,fn)=>`<button class="menu" onclick="${fn}">${ico(i)}<span>${esc(label)}</span>${ico(13)}</button>`;
function appearance(){
 const tones={Forest:'#1c3b34',Garnet:'#321f31',Parchment:'#f5efdf',Walnut:'#30201a',Midnight:'#121f34',Burgundy:'#571c2a',Lavender:'#473659',Black:'#000'};
 modal('Reading room colours',Object.entries(tones).map(([v,c])=>`<button class="menu" onclick="setTone('${v}')"><span class="swatch" style="background:${c}"></span><span>${v}</span>${data.tone===v?ico(14):''}</button>`).join('')+'<button class="menu" onclick="switchLanguage()">English / Español</button><p class="fine">Saved in this browser.</p>')
}
function setTone(v){data.tone=v;persist();document.documentElement.dataset.tone=v;d.close()}
function cover(b){
 const i=catalogue.findIndex(x=>sameBook(x,b));
 if(!b.cover&&b.files?.some(f=>f.id==="sample"))return '<span class="cover localStory" aria-hidden="true"><img alt="" src="assets/etching.png"><span>Thursday,<br>If Fine</span></span>'
 if(!b.cover&&i>=0)return `<span class="cover print" style="background-position:${[.5,50,99.5][i%3]}% ${i<3?1:99}%"></span>`
 const attributes=Object.entries(bookCoverAttributes(b)).map(([key,value])=>`${key}="${esc(value)}"`).join(' ')
 return `<iw-book-cover class="cover coverJacket" ${attributes}></iw-book-cover>`
}
const tile=b=>`<button class="tile" onclick="details('${b.id}')">${cover(b)}<strong>${esc(b.title)}</strong><em>${esc(b.author)}</em>${fileBadge(b)}</button>`;
const grid=arr=>`<div class="grid">${arr.map(tile).join('')}</div>`;
const lookup=id=>books.find(b=>b.id===id);
function fileBadge(b){return b.files?.length?'<small class="deviceLabel">'+b.files.map(f=>esc(f.kind)).join(' · ')+' · On device</small>':''}
function openReadingSessions(id){
 const book=lookup(id)
 if(user&&book)window.IWReadingSessions.open(book)
}
const sessionButton=(id,label='Reading sessions')=>user?`<button class="link" aria-label="Reading sessions" onclick="openReadingSessions('${id}')">${label}</button>`:'';
function details(id){go('Book='+id)}
// The book page covers the current screen, which stays loaded underneath with its search, filters and scroll position.
const bookPage=$('#bookPage')
let bookPageId=null,bookPageReturn=null
function openBookPage(id,push){
 const from=!push&&!bookPageId&&history.state?.from
 if(from&&from!==tab&&routes.includes(from)){tab=from;render()}
 if(!lookup(id)){
  closeBookPage()
  history.replaceState(null,'','#'+tab)
  notice('Book not found')
  return
 }
 if(push&&bookPageId!==id)visit({from:tab},'#Book='+id)
 if(!bookPageId)bookPageReturn={scroll:window.scrollY,focus:document.activeElement}
 d.close()
 closeAddBook()
 bookPageId=id
 document.body.classList.add('inBook')
 bookPage.hidden=false
 renderBookPage()
 window.scrollTo(0,0)
 bookPage.querySelector('h1').focus({preventScroll:true})
}
function closeBookPage(restore=false){
 if(!bookPageId)return false
 const {scroll,focus}=bookPageReturn
 bookPageId=bookPageReturn=null
 window.IWBookPage.close()
 bookPage.hidden=true
 document.body.classList.remove('inBook')
 if(restore){
  document.title=screenTitle()
  if(focus?.isConnected)focus.focus({preventScroll:true})
  window.scrollTo(0,scroll)
 }
 return true
}
function renderBookPage(){
 if(!bookPageId)return
 const id=bookPageId,book=lookup(id)
 if(!book){closeBookPage(true);history.replaceState(null,'','#'+tab);return}
 document.title='Ink & Whiskers · '+book.title
 window.IWBookPage.render(bookPage,book,{
  ...viewActions(),copies:window.bookCopies?.(book)||[],
  notes:journalItems().filter(item=>item.mode==='notes'&&item.book===id),
  closeBook:()=>{
   if(history.state?.from){history.back();return}
   history.replaceState(null,'','#'+tab)
   closeBookPage(true)
  },
  bookMenu,setStatus,addQuote:note,
  loadBookSessions:bookId=>window.IWSessionCloud.list(bookId,1000),
  findCopies:searchLibraryCatalogue,
  downloadCopy:item=>getEdition(item,{preview:false,current:()=>bookPageId===id,readNow:true}),
  requestCopy:item=>openCatalogueBookRequest({title:item.title,author:item.author}),
 })
}
function bookMenu(id){
 const book=lookup(id)
 bookModal(book.title,row(6,'Edit book',`edit('${id}')`)+(book.files||[]).map(file=>row(9,'Manage '+file.kind.toUpperCase(),`manageLocal('${esc(file.id)}')`)).join('')+
  `<div class="bookDeleteRow"><button class="bookDelete" onclick="confirmDelete('${id}')">Delete book</button></div>`)
}
async function setStatus(id,status){
 const book=lookup(id)
 const progress=status==='Read'&&+book.pages?+book.pages:book.progress
 await save({...book,status,progress})
 render()
}
function quick(id){let b=lookup(id);
bookModal(b.title,`<form><label>Current page${+b.pages?' of '+Number(b.pages):''}<input name="page" type="number" min="0" required ${+b.pages?'max="'+Number(b.pages)+'"':''} value="${+b.progress||0}"></label><button class="action">Save progress</button></form>`);
d.querySelector('input').select();d.querySelector('form').onsubmit=async e=>{e.preventDefault();const progress=+e.target.page.value;if(!await save({...b,progress,status:progress>0&&progress===+b.pages?'Read':'Reading'}))return;d.close();render()}
}
const statuses=['Want to read','Reading','Read','Abandoned'];
function choices(arr,v){return arr.map(t=>`<option value="${esc(t)}" ${t===v?'selected':''}>${esc(t)}</option>`).join('')}
function openMainTab(route){
 go(route)
 const heading=m.querySelector('h1')
 if(heading){
  heading.tabIndex=-1
  heading.focus({preventScroll:true})
 }else{
  nav.querySelector('[aria-current=page]')?.focus()
 }
}
const navSections={Reader:'Library',Statistics:'Journal'}
const readerIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 7h8M8 11h8M10 18h4"/></svg>'
function mainNavigation(){
 const items=[['Home',1,'Now'],['Library',4],null,['Journal',readerIcon],['Friends',3,'Circle']]
 const section=navSections[tab]||tab
 return items.map(item=>{
  if(!item)return `<button class="addTab" onclick="addBook()" aria-label="Add book">${ico(10)}<span class="wide">Add book</span></button>`
  const [route,icon,label]=item
  return `<button class="${section===route?'active':''}" ${section===route?`aria-current="${tab===route?'page':'true'}"`:''} onclick="openMainTab('${route}')">${typeof icon==='string'?icon:ico(icon)}<span>${label||route}</span></button>`
 }).join('')
}
function profileFace(){
 const button=$('#profileButton'),name=user&&accountProfile?.username
 const face=document.createElement('span')
 face.className='profileFace'
 if(accountProfile?.avatar_url&&user)face.append(Object.assign(new Image(),{src:accountProfile.avatar_url,alt:''}))
 else if(name){face.textContent=name.slice(0,1).toUpperCase();face.translate=false}
 else face.innerHTML=ico(8)
 button.querySelector('.profileFace')?.remove()
 button.querySelector('svg')?.remove()
 button.prepend(face)
}
let sheetStepBack=false
const addSheet=$('#addSheet')
addSheet.addEventListener('close',()=>{
 if(addSheet.open)return
 window.IWAddBook.closed()
 document.body.append($('#toast'))
 // Closed without going anywhere: drop the sheet's own history step.
 if(history.state?.adding){sheetStepBack=true;history.back()}
})
addSheet.addEventListener('click',event=>{if(isDialogBackdrop(event,addSheet))addSheet.close()})
// Opens over the current screen. "Back to search" finds it still open behind the form.
function addBook(back=false,title=''){
 if(d.open)d.close()
 if(back&&addSheet.open)return
 window.IWAddBook.open(addSheet,libraryActions(),title)
 if(!history.state?.adding)history.pushState({...history.state,adding:true},'')
}
// Going somewhere from the Add sheet takes the place of the sheet's own history step.
function visit(state,hash){history[history.state?.adding?'replaceState':'pushState'](state,'',hash)}
function closeAddBook(){if(addSheet.open)addSheet.close()}
function note(id){
 if(!books.length){addBook();return}
 modal('Save a passage',`<form><label>Book<select name="book" translate="no">${books.map(b=>`<option value="${b.id}" ${id===b.id?'selected':''}>${esc(b.title)}</option>`).join('')}</select></label><label>Quotation<textarea name="passage" required></textarea></label><label>Page (optional)<input name="page" type="number" min="1"></label><button class="action">Save privately</button></form>`,false,Boolean(id));
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const {book,passage,page}=Object.fromEntries(new FormData(e.target));if(!passage.trim())return;const b={...lookup(book)};b.quotes=[b.quotes,passage.trim().replace(/\s+/g,' ')+(page?' — p. '+page:'')].filter(Boolean).join('\n');if(!await save(b))return;d.close();render()}
}
function journalItems(){
 return JSON.parse(localStorage.getItem('iw-journal:'+(user?.id||'guest'))||'[]')
}
function updateJournal(change){
 try{localStorage.setItem('iw-journal:'+(user?.id||'guest'),JSON.stringify(change(journalItems())));return true}
 catch{notice('Could not save');return false}
}
function removeNote(id){
 modal('Delete note?',`<p>This removes the note from this device.</p><div class="line"><button onclick="editor.close()">Cancel</button><button class="danger" id="removeNote">Delete note</button></div>`)
 $('#removeNote').onclick=()=>{if(updateJournal(items=>items.filter(x=>x.id!==id))){d.close();renderReactRoute();renderBookPage()}}
}
function writeNote(id,bookId){
 if(!books.length){addBook();return}
 const existing=journalItems().find(item=>item.id===id)
 modal(existing?'Edit note':'New note',`<form><label>Book<select translate="no" name="book">${books.map(b=>`<option value="${b.id}" ${(existing?.book||bookId)===b.id?'selected':''}>${esc(b.title)}</option>`).join('')}</select></label><label>Note<textarea name="body" rows="6" required>${esc(existing?.body)}</textarea></label><p class="fine">Only on this device</p><button class="action">Save note</button></form>`)
 d.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const v=Object.fromEntries(new FormData(e.target))
  if(!v.body.trim())return
  const item={...v,id:id||crypto.randomUUID(),mode:'notes',date:Date.now()}
  if(updateJournal(items=>[item,...items.filter(x=>x.id!==item.id)])){d.close();render()}
 }
}
function star(id,index){
 const key=id+':'+index
 const favorites=data.faves||[]
 data.faves=favorites.includes(key)?favorites.filter(item=>item!==key):[...favorites,key]
 persist()
 renderReactRoute()
 renderBookPage()
}
function renderReactRoute(previous){
 const root=m.querySelector('[data-react-route]')
 if(!root)return
 window.IWReactRoute.render(root,tab,viewActions(),previous)
}
function viewActions(){
 return {
  books,fold,details,edit,removeNote,star,symbols,statuses,items:tab==='Journal'?journalItems():[],
  favorites:data.faves||[],signedIn:Boolean(user),locale:language==='es'?'es-ES':'en-GB',t:tr,
  sampleIndex:book=>catalogue.findIndex(sample=>sameBook(sample,book)),
  editShelf:shelfEditor,library:()=>go('Library'),statistics:()=>go('Statistics'),
  quotes:()=>go('Quotes'),signIn:()=>go('Profile'),addBook:()=>addBook(),findBook:title=>addBook(false,title),
  progress:quick,sessions:openReadingSessions,goal:data.goal,editGoal:goal,openStatus:jumpToStatus,
  activeBookId:user&&lookup(window.IWReadingSessions.activeBookId())?.id,
  loadResume:()=>window.homeReaderEntries?.()||Promise.resolve([]),
  openLocal:id=>openLocal(id),manageLocal:id=>manageLocal(id),fileDetails:id=>libraryFromFile(id),
  addQuote:()=>note(),note:writeNote,
  loadPassages:()=>window.readerJournalPassages?.()||Promise.resolve([]),
  loadSessions:()=>window.IWSessionCloud.listAll(),
  secondsSince:date=>window.IWSessionCloud.secondsSince(date),spineColours:bookSpineColours,jacketColours,switchLanguage,
  openPassage:item=>openPassage(item.id,item.index,item.offset),
  configured:Boolean(client),accountId:user?.id,profile:accountProfile,inviteCode:inviteCode(),
  authenticate,signOut:signOutAccount,saveProfile:saveAccountProfile,checkInvite,profileAccess,loadProfileAccess,
  appearance,manageInvites,requestInbox:openBookRequestInbox,
  loadFriends,onFriendsChanged,friend:changeFriend,recommend:recommendBook,publicLibrary,
  openProfile:()=>go('Profile'),
 }
}

function goal(){modal('Reading goal',`<form><label>Books to finish<input name="goal" type="number" min="1" required value="${data.goal}"></label><button class="action">Set goal</button></form>`);d.querySelector('form').onsubmit=async e=>{e.preventDefault();data.goal=+e.target.goal.value;persist();render();d.close()}}
function society(){
return `<h1>The <i>society</i></h1><p>Sample members · No requests or messages leave this preview.</p>${data.requests.length?`<section class="section"><h2>Requests</h2>${data.requests.map(n=>`<div class="entry"><div>${esc(n)}</div><button class="link" onclick="answer(true)">Accept</button><button class="link" onclick="answer(false)">Decline</button></div>`).join('')}</section>`:''}<section class="section"><h2>Friends</h2>${data.friends.map(n=>row(8,n,`friendView('${n}')`)).join('')}</section><section class="section"><small>Recommended by Ada</small><h2 style="margin:10px 0">The Time Machine</h2><p>H. G. Wells</p><blockquote>For the train ride home. You can finish it before your stop.</blockquote>${books.some(b=>b.title==='The Time Machine')?'In your library':`<button class="action" onclick="edit(null,{title:'The Time Machine',author:'H. G. Wells',genre:'Science fiction'})">Add to library</button>`}</section>`
}
function answer(yes){let n=data.requests.shift();if(yes)data.friends.push(n);persist();render();notice('Sample request updated')}
function friendView(n){modal(n+'’s library',`<small>Sample review</small><div class="reading">${cover(catalogue[n==='Ada'?1:2])}<div><h3>${n==='Ada'?'Emma':'Dune'}</h3><p>${n==='Ada'?'Every reread makes me more fond of Miss Bates.':'I kept turning back to the map.'}</p>★★★★☆</div></div><button class="action" onclick="recommendation('${n}')">Recommend a book</button>`)}
function profile(){return `<h1>${esc(data.name)}’s <i>profile</i></h1><small>Local preview</small><p>${esc(data.bio)}</p>${row(8,'Edit profile','editProfile()')}${row(7,'Reading statistics',"go('Statistics')")}<section style="margin:25px 0"><h2>Highest rated</h2>${grid(books.filter(b=>+b.rating>0).sort((a,b)=>b.rating-a.rating).slice(0,3))}</section><p class="fine">Preview changes stay in this browser. Sign-in and cloud sync are disabled here.</p>`}
function editProfile(){modal('Edit profile',`<form><label>Display name<input name="display" maxlength="30" required value="${esc(data.name)}"></label><label>About me<textarea name="bio">${esc(data.bio)}</textarea></label><button class="action">Save in preview</button></form>`);d.querySelector('form').onsubmit=async e=>{e.preventDefault();data.name=e.target.display.value;data.bio=e.target.bio.value;persist();d.close();render()}}
function jumpToStatus(value){window.IWLibrary.arrange('status');go('Library');window.IWLibrary.showGroup(value)}
function pageHeading(){
 if(tab==='Home')return '<h1 class="srOnly">Now</h1>'
 // These two draw their own heading, with a search button in it.
 if(['Journal','Friends'].includes(tab))return ''
 const titles={Reader:'On this device',Statistics:'Reading <i>statistics</i>'}
 return (tab==='Reader'?'<button type="button" class="link backToLibrary" onclick="go(\'Library\')">‹ Library</button>':tab==='Statistics'?'<button type="button" class="link backToLibrary" onclick="go(\'Journal\')">‹ Journal</button>':'')+`<div class="mast"><h1>${titles[tab]||tab}</h1></div>`
}
const screenTitle=()=>'Ink & Whiskers · '+tr({Home:'Now',Friends:'Circle',Reader:'On this device'}[tab]||tab)
function render(){
 const previousLibrary=tab==='Library'?window.IWLibrary.detach():null
 const reactRoute=['Home','Journal','Statistics','Profile','Friends'].includes(tab)
 const previousRoute=reactRoute?window.IWReactRoute.detach(tab):null
 if(!reactRoute)window.IWReactRoute.unmount()
 if(tab!=='Library')window.IWLibrary.unmount()
 if(tab!=='Reader')window.IWReader.unmountShelf()
 m.dataset.view=tab;
 if(tab==='Friends')friendButton.setAttribute('aria-current','page')
 else friendButton.removeAttribute('aria-current')
 const profileButton=$('#profileButton')
 if(tab==='Profile')profileButton.setAttribute('aria-current','page')
 else profileButton.removeAttribute('aria-current')
 document.title=screenTitle();
 document.documentElement.dataset.tone=data.tone||defaultTone;
 nav.innerHTML=mainNavigation();
 profileFace();
 alignMobileNav()
 m.innerHTML=pageHeading()+({Reader:()=>'<div id="readingDesk" data-react-reader></div>',Home:()=>'<div data-react-route data-react-dashboard></div>',Library:()=>'<div data-react-library></div>',Journal:()=>'<div data-react-route data-react-organize></div>',Statistics:()=>'<div data-react-route data-react-dashboard></div>',Friends:()=>'<div data-react-route data-react-account></div>',Profile:()=>'<div data-react-route data-react-account></div>'})[tab]();
 if(tab==='Reader')window.renderDesk?.()
 if(tab==='Library')window.IWLibrary.render(m.querySelector('[data-react-library]'),libraryActions(),previousLibrary)
 if(reactRoute)renderReactRoute(previousRoute)
 renderBookPage()
 if(window.IWAddBook.isOpen)window.IWAddBook.update(libraryActions())
}
render()




function edit(id,seed={}){

 const b=lookup(id)||seed;
 const input=(key,label,attrs='')=>`<label>${label}<input name="${key}" ${attrs} value="${esc(b[key])}"></label>`;
 const text=(key,label)=>`<label>${label}<textarea name="${key}">${esc(b[key])}</textarea></label>`;
 const numeric='type="number" min="0" inputmode="numeric"';
 const shelves=[...new Set(books.map(b=>b.shelf).filter(Boolean))];
 modal(id?'Edit book':'Add book',`${id?'':'<button class="link" onclick="addBook(true)">‹ Back to search</button>'}<form id="bookform">
 ${input('title','Title','required maxlength="250"')}${input('author','Author')}
 <label>Status<select name="status">${choices(statuses,b.status)}</select></label>
 <div class="pair pageFields"><div>${input('pages','Total pages',numeric+' placeholder="Unknown"')}${input('isbn','Edition ISBN','placeholder="Optional · ISBN-10 or ISBN-13"')}<div class="pageTools"><button type="button" class="link" data-page-clear>Clear</button><button type="button" class="link" data-page-find>Find page count</button></div></div>${input('progress','Pages read',numeric)}<div class="pageMatches" aria-live="polite"></div></div>
 ${input('shelf','Bookshelf','list="shelfNames" placeholder="Choose or create a shelf"')}<datalist id="shelfNames">${choices(shelves)}</datalist>
 ${input('genre','Genre','list="bookGenres" placeholder="e.g. Science fiction"')}<datalist id="bookGenres">${choices(genreNames())}</datalist>
 ${id?`<details class="completionPanel"><summary>Complete details</summary>
 <p class="fine">Find missing book details and review them before saving.</p>
 <button type="button" class="link" data-completion-find>Find missing details</button>
 <p role="status" class="fine" data-completion-status hidden></p>
 <div class="completionChoices"></div>
 <button type="button" class="action" data-completion-apply hidden>Use selected details</button></details>`:''}
 <details><summary>Cover &amp; series</summary>${input('cover','Cover image URL','type="url" pattern="https?://.+" placeholder="https://"')}${input('series','Series')}${input('number','Series number',numeric+' step="any"')}</details>
 <details ${b.status==='Read'?'open':''}><summary>Rating &amp; review</summary><label>Rating<select name="rating"><option value="">Unrated</option>${Array.from({length:10},(_,i)=>(i+1)/2).map(n=>`<option value="${n}" ${Number(b.rating)===n?'selected':''}>${n} / 5</option>`).join('')}</select></label>${text('review','Review')}</details>
 <details><summary>Private quotes</summary>${text('quotes','One passage per line')}</details>
 <div class="sticky"><div class="danger" role="alert"></div><button type="submit">Save book</button></div>
 </form>`,false,Boolean(id));
 const f=$('#bookform'),err=f.querySelector('[role=alert]');
 configurePageLookup(f,b);
 if(id)f.querySelector('[data-completion-find]').onclick=()=>completeBookDetails(f);
 f.onsubmit=async e=>{
  e.preventDefault();let v=Object.fromEntries(new FormData(f));
  for(let k in v)v[k]=v[k].trim();
  if(!v.title){err.textContent='Give the book a title.';return}
  if(v.status==='Read'&&+v.pages)v.progress=v.pages;
  if(+v.pages&&+v.progress>+v.pages){err.textContent='Pages read exceeds the book length.';return}
  if(!id&&books.some(x=>sameBook(x,v))&&!f.querySelector('[name=duplicate]:checked')){
    err.innerHTML='<label class="duplicate"><input type="checkbox" name="duplicate"> Already in your library. Add another copy?</label>';return
  }
  delete v.duplicate;const bookId=id||crypto.randomUUID();if(!await save({...b,...v,id:bookId}))return;d.close();render();if(!id)details(bookId)
 };
 return f;
 }
function confirmDelete(id){
 const b=lookup(id);if(!b)return;
  modal('Delete book?',`<p>Remove ${esc(b.title)} and its notes from the library? ${b.files?.length?'The downloaded copy will remain on the device shelf.':''}</p><div class="line"><button id="keep">Keep book</button><button class="danger" id="confirmRemove">Delete book</button></div>`);
  $('#keep').onclick=()=>bookPageId===id?d.close():details(id);
  $('#confirmRemove').onclick=async()=>{if(!await save(null,id))return;d.close();render()}
}
function matchTitle(title){
 return title.replace(/\s+\((?:[^(),]+,\s*)?(?:book|volume|vol\.?|libro|tomo)\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\)$/i,suffix=>
  /graphic novel|abridged|adaptation/i.test(suffix)?suffix:'')
}
const matchAuthor=author=>author.split(/\s+&\s+/)[0];
const metadataWords=value=>fold(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();

async function openLibraryJson(path,signal){
 const response=await fetch('https://openlibrary.org'+path,{signal,credentials:'omit'});
 if(!response.ok)throw Error('Open Library lookup failed');
 return response.json()
}

async function findOpenLibraryWorks(candidates,isbn,signal,{includePageEstimate=false,limit=36}={}){
 const phrase=value=>'"'+value.replace(/[\\"]/g,'\\$&')+'"';
 const parts=candidates.filter(book=>book.author).map(book=>
  `(title:${phrase(matchTitle(book.title))} AND author:${phrase(matchAuthor(book.author))})`);
 if(!parts.length&&!isbn)return new Map();
 const query=isbn?'isbn:'+isbn:[...new Set(parts)].join(' OR ');
 const fields='key,title,author_name,cover_i,edition_count,subject'+(includePageEstimate?',number_of_pages_median':'')
 const params=new URLSearchParams({q:query,fields,limit});
 const {docs}=await openLibraryJson('/search.json?'+params,signal);
 const matches=new Map();
 for(const book of candidates){
  const author=metadataWords(matchAuthor(book.author));
  const title=metadataWords(matchTitle(book.title));
  const matching=docs.filter(work=>/^\/works\/OL\d+W$/.test(work.key)&&metadataWords(work.title)===title&&
   (author?work.author_name?.some(name=>metadataWords(name)===author):Boolean(isbn)));
  if(matching.length)matches.set(book,selectOpenLibraryWork(matching,isbn));
 }
 return matches
}

function selectOpenLibraryWork(matches,isbn){
 if(matches.length===1)return matches[0];
 if(isbn)return false;
 const editions=work=>Number.isSafeInteger(work.edition_count)&&work.edition_count>0?work.edition_count:1;
 const total=matches.reduce((count,work)=>count+editions(work),0);
 // Open Library can split one work across duplicate records. Use a cover only when
 // one exact title/author match has at least three times the edition evidence of the rest.
 return matches.find(work=>Number.isSafeInteger(work.cover_i)&&work.cover_i>0&&editions(work)>=3*(total-editions(work)))??false
}

function openLibraryBookDetails(work){
 const coverId=Number(work.cover_i);
 const cover=Number.isSafeInteger(coverId)&&coverId>0?`https://covers.openlibrary.org/b/id/${coverId}-M.jpg`:'';
 const genre=work.subject?.find(subject=>/^(?:fantasy|science fiction|romance|mystery|historical fiction|horror|young adult fiction|poetry|biography|memoir|graphic novels|fantasía|ciencia ficción|terror|poesía|biografía)$/i.test(subject))||'';
 return {cover,genre}
}

function openLibrarySeries(editions,work,isbn){
 const name=metadataWords(work.title);
 const sameTitle=editions.filter(edition=>metadataWords(edition.title)===name);
 const exact=isbn?sameTitle.filter(edition=>edition.isbn_13?.includes(isbn)||edition.isbn_10?.includes(isbn)):[];
 const entries=(exact.length?exact:sameTitle).flatMap(edition=>Array.isArray(edition.series)?edition.series:[]);
 const seriesByName=new Map();
 for(const entry of entries){
  if(typeof entry!=='string')continue;
  const raw=entry.trim();
  const numbered=raw.match(/^(.+?)(?:\s*[,;#]\s*|\s+--\s+|\s+(?:book|vol(?:ume)?\.?|libro|tomo)\s+)(?:(?:book|vol(?:ume)?\.?|libro|tomo)\s+)?(\d+(?:\.\d+)?)$/i);
  const series=numbered?numbered[1].trim():raw;
  if(!series||/^\d+$/.test(series))continue;
  const key=metadataWords(series).replace(/^(?:the|el|la|los|las)\s+/,'').replace(/\s+(?:series|serie)$/,'');
  if(!seriesByName.has(key))seriesByName.set(key,{series,numbers:new Set()});
  const group=seriesByName.get(key);
  if(numbered&&Number(numbered[2])>0){
   if(!group.numbers.size)group.series=series;
   group.numbers.add(Number(numbered[2]));
  }
 }
 if(seriesByName.size!==1)return {};
 const {series,numbers}=[...seriesByName.values()][0];
 return {series,number:numbers.size===1?[...numbers][0]:''}
}

const completionFields={author:'Author',genre:'Genre',pages:'Page count',cover:'Cover',series:'Series',number:'Series number'}
const completionCache=new Map()
const blankDetail=(book,field)=>field==='pages'||field==='number'?!(Number(book[field])>0):!String(book[field]??'').trim()

async function completeBookDetails(form){
 const panel=form.querySelector('.completionPanel'),message=panel.querySelector('[role=status]')
 const choices=panel.querySelector('.completionChoices'),applyButton=panel.querySelector('[data-completion-apply]')
 const findButton=panel.querySelector('[data-completion-find]')
 const book={...Object.fromEntries(new FormData(form)),progress:form.elements.progress.value}
 message.hidden=false
 choices.replaceChildren()
 applyButton.hidden=true
 const wanted=Object.keys(completionFields).filter(field=>blankDetail(book,field))
 if(!wanted.length){message.textContent='This book already has details for every field.';return}
 const isbn=String(book.isbn??'').replace(/[-\s]/g,'').toUpperCase()
 const exact=/^(?:97[89]\d{10}|\d{9}[0-9X])$/.test(isbn)?isbn:''
 if(!exact&&!book.author?.trim()){
  message.textContent='Add an author or ISBN above to look up this title.'
  return
 }
 detailsLookupRequest?.abort()
 const controller=detailsLookupRequest=new AbortController()
 const source=JSON.stringify([book.title,book.author,book.isbn])
 const active=()=>d.open&&panel.isConnected&&panel.open&&!controller.signal.aborted&&
  JSON.stringify([form.elements.title.value,form.elements.author.value,form.elements.isbn.value])===source
 const cacheKey=JSON.stringify([metadataWords(book.title),metadataWords(book.author),exact,wanted,language])
 let found=completionCache.get(cacheKey)
 findButton.disabled=true
 message.textContent='Looking for missing book details…'
 if(!found||Date.now()-found.time>600000){
  try{
   found=await lookupMissingDetails(book,wanted,exact,AbortSignal.any([controller.signal,AbortSignal.timeout(8500)]))
  }catch{
   if(active())message.textContent='Book details are temporarily unavailable.'
   findButton.disabled=false
   return
  }
  if(!active()){findButton.disabled=false;return}
  if(Object.keys(found.values).length){
   if(completionCache.size>=24&&!completionCache.has(cacheKey))completionCache.delete(completionCache.keys().next().value)
   completionCache.set(cacheKey,{...found,time:Date.now()})
  }
 }
 findButton.disabled=false
 if(!active())return
 const suggestions=Object.entries(found.values).filter(([field,value])=>
  wanted.includes(field)&&(field!=='pages'||Number(value)>=(+book.progress||0))&&
  (field!=='number'||blankDetail(book,'series')||metadataWords(book.series)===metadataWords(found.series))
 )
 if(!suggestions.length){
  message.textContent=found.matched?'The catalogues have no additional details for this book.':'No reliable match found. Check the title, author or ISBN.'
  return
 }
 message.textContent='Choose which details to add to this form.'
 choices.innerHTML=suggestions.map(([field,value])=>`<label class="completionChoice">
  <input type="checkbox" value="${field}" ${field==='series'||field==='number'||field==='pages'&&found.estimated?'':'checked'}>
  <span><strong>${completionFields[field]}</strong>
  ${field==='cover'?`<img class="cover" src="${esc(value)}" alt="">`:`<span translate="no">${esc(value)}</span>`}
  <small>${field==='pages'&&found.estimated?'Open Library estimate':field==='genre'&&found.appleGenre?'Apple Books':'Open Library'}</small></span></label>`).join('')
 applyButton.hidden=false
 const selected=()=>[...choices.querySelectorAll('input:checked')].map(input=>input.value)
 choices.onchange=()=>{applyButton.disabled=!selected().length}
 choices.onchange()
 applyButton.onclick=()=>{
  if(!active()){message.textContent='Book details changed. Search again.';return}
  const latest=Object.fromEntries(new FormData(form))
  const changes=Object.fromEntries(suggestions.filter(([field,value])=>selected().includes(field)&&blankDetail(latest,field)&&
   (field!=='pages'||Number(value)>=(+latest.progress||0))))
  if(changes.number&&metadataWords(changes.series||latest.series)!==metadataWords(found.series))delete changes.number
  if(!Object.keys(changes).length){message.textContent='Choose a detail that is still missing.';return}
  for(const [field,value] of Object.entries(changes)){
   const input=form.elements.namedItem(field)
   input.value=value
   input.closest('details')?.setAttribute('open','')
   input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  choices.replaceChildren()
  applyButton.hidden=true
  message.textContent='Details added. Review the form, then save the book.'
 }
}

async function lookupMissingDetails(book,wanted,isbn,signal){
 const values={}
 let work,edition,appleGenre=false,estimated=false,providerError=false
 const attempt=request=>request.catch(()=>{providerError=true;return null})
 work=(await attempt(findOpenLibraryWorks([book],isbn,signal,{includePageEstimate:!isbn&&wanted.includes('pages'),limit:12})))?.get(book)||null
 if(isbn&&wanted.some(field=>['pages','cover','series','number'].includes(field))){
  edition=await attempt(openLibraryJson('/isbn/'+isbn+'.json',signal))
  if(edition&&!work&&metadataWords(matchTitle(edition.title||''))!==metadataWords(matchTitle(book.title)))edition=null
 }
 const matched=Boolean(work||edition)
 if(work){
  const {cover,genre}=openLibraryBookDetails(work)
  if(cover)values.cover=cover
  if(genre)values.genre=genre
  if(work.author_name?.length)values.author=work.author_name.join(' & ')
 }
 if(edition?.covers?.some(id=>Number.isSafeInteger(id)&&id>0)){
  values.cover=`https://covers.openlibrary.org/b/id/${edition.covers.find(id=>Number.isSafeInteger(id)&&id>0)}-M.jpg`
 }
 const pages=validPageCount(edition?.number_of_pages)||(!isbn&&validPageCount(work?.number_of_pages_median))
 if(pages){values.pages=pages;estimated=!isbn}
 const wantsSeries=wanted.includes('series')||wanted.includes('number')
 const editionsRequest=wantsSeries&&!isbn&&work&&!signal.aborted
  ?attempt(openLibraryJson(work.key+'/editions.json?limit=16',signal)):null
 const author=book.author||values.author
 if(wanted.includes('genre')&&!values.genre&&author&&!signal.aborted){
  const params=new URLSearchParams({term:matchTitle(book.title)+' '+matchAuthor(author),entity:'ebook',country:language==='es'?'ES':'US',limit:'8'})
  const response=await attempt(fetch('https://itunes.apple.com/search?'+params,{signal,credentials:'omit'}).then(response=>{
   if(!response.ok)throw Error('Apple Books search failed')
   return response.json()
  }))
  const match=response?.results?.find(item=>item.kind==='ebook'&&metadataWords(matchTitle(item.trackName||''))===metadataWords(matchTitle(book.title))&&
   metadataWords(matchAuthor(item.artistName||''))===metadataWords(matchAuthor(author)))
  const genre=match?.genres?.find(value=>typeof value==='string'&&value.trim()&&!['books','libros'].includes(fold(value)))
  if(genre){values.genre=genre.trim();appleGenre=true}
 }
 let series={}
 if(wantsSeries&&edition)series=openLibrarySeries([edition],edition,isbn)
 if(editionsRequest){
  const entries=(await editionsRequest)?.entries||[]
  const candidate=openLibrarySeries(entries,work,'')
  const agrees=entries.filter(item=>metadataWords(openLibrarySeries([item],work,'').series)===metadataWords(candidate.series))
  if(candidate.series&&agrees.length>=2)series=candidate
 }
 if(series.series)values.series=series.series
 if(series.number)values.number=series.number
 if(!matched&&!appleGenre&&providerError)throw Error('Book details unavailable')
 return {values,matched:matched||appleGenre,estimated,appleGenre,series:series.series}
}

async function fillAppleBook(form,book,workPromise,isbn){
 const details=form.elements.namedItem('cover').closest('details');
 const state=document.createElement('p');
 state.className='fine';state.setAttribute('role','status');
 state.textContent='Checking Open Library for cover and series…';
 details.before(state);
 const touched=new Set();
 const remember=event=>touched.add(event.target.name);
 form.addEventListener('input',remember);
 const stillEditing=()=>d.open&&form.isConnected;
 const stillMatching=()=>stillEditing()&&form.elements.namedItem('title').value===book.title&&form.elements.namedItem('author').value===book.author;
 let filled=false;
 const fill=(field,value)=>{
  const input=form.elements.namedItem(field);
  if(!value||input.value||touched.has(field))return;
  input.value=value;
  if(details.contains(input))details.open=true;
  filled=true;
 };
 try{
  const work=await workPromise;
  if(!stillMatching()){state.remove();return}
  if(work===false){
   state.textContent='Multiple Open Library records matched. You can enter a cover URL.';
   return
  }
  if(!work){
   state.textContent=work===undefined?'Open Library details are unavailable.':'No exact match found in Open Library.';
   return
  }
  const metadata=openLibraryBookDetails(work);
  fill('cover',metadata.cover);fill('genre',metadata.genre);
  const source=await openLibraryJson(work.key+'/editions.json?limit=24',AbortSignal.timeout(7000));
  if(!stillMatching()){state.remove();return}
  const series=openLibrarySeries(source.entries||[],work,isbn);
  if(!touched.has('series')&&(!form.elements.namedItem('series').value||metadataWords(form.elements.namedItem('series').value)===metadataWords(series.series))){
   fill('series',series.series);fill('number',series.number);
  }
  state.textContent=filled?'Open Library filled in available details.':'Open Library has no cover or series to add for this match.';
 }catch{
  if(stillEditing())state.textContent=filled?'Open Library filled in available details.':'Open Library details are unavailable.';
 }finally{form.removeEventListener('input',remember)}
}

function fold(value){return String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ')}
function sameBook(a,b){return fold(a.title)===fold(b.title)&&fold(a.author)===fold(b.author)}

function recommendation(n){
 if(!books.length){notice('Add a book first');return}
 modal('Recommend to '+n,`<p class="fine">This example stays on your device.</p><form><label>Choose a book<select name="title">${books.map(b=>`<option value="${esc(b.title)}">${esc(b.title)}</option>`).join('')}</select></label><label>Why this book?<textarea name="note" maxlength="500" placeholder="I thought of you when…"></textarea></label><button class="action">Save sample recommendation</button></form>`);
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();data.recs=[{...Object.fromEntries(new FormData(e.target)),n},...(data.recs||[])];persist();d.close();render();notice('Saved locally · Nothing sent')}
}
function recList(){
 return (data.recs||[]).length?`<section class="section"><h2>My recommendations</h2>${data.recs.map(r=>`<article class="entry"><div><small>For ${esc(r.n)} · Sample</small><h3>${esc(r.title)}</h3><p>${esc(r.note)}</p></div></article>`).join('')}</section>`:''
}
function shelfEditor(){
 if(!books.length){addBook();return}
 modal('Plan a shelf',`<p class="fine">Selected books will move to this shelf.</p><form><label>Shelf name<input name="shelf" required maxlength="70"></label>${books.map(b=>`<label class="check"><input type="checkbox" name="picks" value="${b.id}">${esc(b.title)} <span class="fine">${esc(b.shelf)}</span></label>`).join('')}<div class="sticky"><p class="danger" role="alert"></p><button class="action" style="width:100%">Save shelf</button></div></form>`);
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),picks=f.getAll('picks'),s=f.get('shelf').trim();if(!picks.length||!s){d.querySelector('[role=alert]').textContent='Name your shelf and choose a book.';return}if(!await writeCloud(picks.map(id=>({...lookup(id),shelf:s}))))return;picks.forEach(id=>lookup(id).shelf=s);persist();d.close();render();notice('Shelf saved')}
}
window.addEventListener('popstate',event=>{
 // The reader also listens, and must not take this step as its own.
 if(sheetStepBack){sheetStepBack=false;event.stopImmediatePropagation();return}
 if(addSheet.open&&!history.state?.adding){
  // Back closes the form on top of the Add sheet first, then the sheet.
  if(d.open){history.pushState({...history.state,adding:true},'');closeEditor()}
  else addSheet.close()
  return
 }
 const name=location.hash.slice(1)||'Home'
 if(bookPageId&&current){
  // Back from an open book file returns to its book page. The reader closes itself.
  history.pushState({from:tab},'','#Book='+bookPageId)
  return
 }
 if(bookPageId&&name===tab){closeBookPage(true);return}
 go(name,false)
})
if(location.hash)go(location.hash.slice(1),false)
window.addEventListener('storage',e=>{
 if(user||e.key!==key||!e.newValue)return
 const incoming=JSON.parse(e.newValue)
 if(d.open){notice('Updated in another tab. Close to refresh.');d.addEventListener('close',()=>{data=JSON.parse(localStorage.getItem(key));books=data.books;render()},{once:true});return}
 data=incoming;books=data.books;render()
})









function genreNames(){
 return [...new Set(books.map(book=>book.genre?.trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b))
}
const editionText=(en,es)=>language==='es'?es:en
function catalogueFileKind(item){
 if(item.format==='epub'||item.format==='pdf')return item.format
 if(item.format==='audiobook'&&['mp3','m4b'].includes(item.audio_file_format))return item.audio_file_format
 return null
}
function catalogueEditionLabel(item,kind){
 const format=item.format==='audiobook'
  ? `${editionText('Audiobook','Audiolibro')} · ${kind.toUpperCase()}`
  : kind.toUpperCase()
 const languageCode=item.language_code?.toUpperCase()
 const megabytes=item.size_bytes/1_000_000
 const size=new Intl.NumberFormat(language,megabytes<0.01?{maximumSignificantDigits:2}:{maximumFractionDigits:2}).format(megabytes)
 const fields=[languageCode==='UND'?'':languageCode,format,size+' MB']
 if(item.format==='audiobook'){
  if(Number.isInteger(item.duration_seconds)&&item.duration_seconds>0)fields.push(clock(item.duration_seconds))
  if(item.narrator)fields.push(editionText('Narrated by','Narrado por')+' '+item.narrator)
 }
 return fields.filter(Boolean).join(' · ')
}
let editionBusy=false
async function getEdition(item,{preview,current,readNow=false}){
 if(editionBusy||!user)return
 const kind=catalogueFileKind(item)
 if(!kind||(preview&&kind!=='epub'))return
 const owner=user.id,id=item.id
 editionBusy=true
 let created=false
 try{
  let local=await disk('get',id)
  if(!local){
   const signed=check(await client.functions.invoke('catalogue-download',{body:{id}}))
   const response=await fetch(signed.url,{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(120000)})
   if(!response.ok)throw Error()
   const blob=await response.blob()
   const file=new File([blob],id+'.'+kind,{type:blob.type})
   if(file.size!==item.size_bytes)throw Error()
   local={id,kind,file,title:item.title,author:item.author,isbn:item.isbn||'',pages:item.pages||'',added:Date.now()}
   if(item.format==='audiobook'){
    local.durationSeconds=item.duration_seconds
    local.narrator=item.narrator||''
   }
  }
  if(kind==='epub'){
   const parsed=await parseEPUB(local.file)
   if(preview){
    if(current()&&user?.id===owner)return parsed.chapters[0].paras.join(' ').slice(0,420)+'…'
    return
   }
  }else if(kind==='pdf'){
   const pdf=await loadPDF(local)
   local.pages=pdf.numPages
   await pdf.destroy()
  }
  if(user?.id!==owner||!current())return
  const own=books.find(b=>b.editionId===id||b.files?.some(f=>f.id===id))||books.find(b=>
   !b.editionId&&(item.isbn&&b.isbn?String(b.isbn).replace(/[- ]/g,'')===item.isbn.replace(/[- ]/g,''):sameBook(b,item)))
  if(own?.files?.some(f=>f.id===id)&&await disk('get',id))return openLocal(id)
  if(!await disk('get',id)){await disk('put',local);created=true}
  const entry=own?{...own}:{id:crypto.randomUUID(),title:item.title,author:item.author,status:'Want to read',rating:0,progress:0,quotes:'',review:''}
  entry.editionId=id;entry.downloadedAt=Date.now()
  if(item.cover_url&&!entry.cover)entry.cover=item.cover_url
  entry.pages ||= local.pages
  entry.isbn ||= local.isbn
  entry.files=[...(entry.files||[]).filter(f=>f.id!==id),{id,kind}]
  if(user?.id!==owner||!await save(entry)){if(created)await disk('delete',id);return}
  render()
  if(readNow)await openLocal(id)
  else details(entry.id)
 }catch{notice(editionText('Could not open this edition. Try again.','No se ha podido abrir esta edición. Inténtalo de nuevo.'))}
 finally{editionBusy=false}
}
