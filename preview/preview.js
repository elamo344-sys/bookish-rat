const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key='iw-edition-2',d=$('dialog'),m=$('main'),nav=$('nav');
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
let data=loadLibrary()||{books:[],tone:defaultTone,goal:12,faves:[],separateDemoGenres:true},books=data.books;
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
let tab='Home',statusFilter='',sort='Recent',list=false,query='',onlyStars=false,timer;
let shelfMode='shelf',journalMode='quotes'
const routes=['Home','Library','Friends','Bookshelves','Journal','Statistics','Profile','Reader'];
const symbols=['M3 10L12 3 21 10V21H15V14H9V21H3Z','M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21','M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0M15 15L22 22','M2 21Q2 14 9 14Q16 14 16 21M13 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M16 4Q22 8 16 11M17 14Q22 15 22 21','M4 3V21M9 3V21M14 4L20 20M2 21H22','M4 6H21M4 12H17M4 18H14','M3 6H10V13L5 19M14 6H21V13L16 19','M4 20V12M12 20V3M20 20V8','M4 21Q4 13 12 13Q20 13 20 21M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0','M4 12h1M12 12h1M20 12h1','M12 3V21M3 12H21','M21 13A9 9 0 1 1 11 3A7 7 0 0 0 21 13Z','M6 6L18 18M6 18L18 6','M9 5L16 12L9 19','M4 12L10 18L21 6','M3 4H21V20H3ZM3 12H21M12 4V20','M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z'];
const ico=i=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="${symbols[i]}"/></svg>`;
const friendButton=document.createElement('button')
friendButton.id='friendButton'
friendButton.setAttribute('aria-label','Friends')
friendButton.innerHTML=ico(3)
friendButton.onclick=()=>go('Friends')
$('#profileButton').before(friendButton)
$('#profileButton').innerHTML=ico(8)+'<span class="wide">Profile</span>';$('#add').innerHTML=ico(10)+'<span class="wide">Add book</span>';
function notice(t){$('#toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',1900)}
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
 if(name==='Series'){shelfMode='series';name='Bookshelves'}
 else if(name==='Bookshelves')shelfMode='shelf'
 if(name==='Quotes'){name='Journal';journalMode='quotes'}
 if(name==='Journal'&&tab!=='Journal')journalMode='quotes';if(name==='Discover'){addBook();return}if(!routes.includes(name))name='Home';if(push&&name!==tab)history.pushState(null,'','#'+name);d.close();tab=name;query='';statusFilter='';onlyStars=false;render();window.scrollTo(0,0)}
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
function isDialogBackdrop(event){
 if(event.target!==d)return false;
 const {left,right,top,bottom}=d.getBoundingClientRect();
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
 const tones={Garnet:'#321f31',Forest:'#102a24',Parchment:'#f5efdf',Walnut:'#30201a',Midnight:'#121f34',Burgundy:'#571c2a',Lavender:'#473659',Black:'#000'};
 modal('Reading room colours',Object.entries(tones).map(([v,c])=>`<button class="menu" onclick="setTone('${v}')"><span class="swatch" style="background:${c}"></span><span>${v}</span>${data.tone===v?ico(14):''}</button>`).join('')+'<button class="menu" onclick="switchLanguage()">English / Español</button><p class="fine">Saved in this browser.</p>')
}
function setTone(v){data.tone=v;persist();document.documentElement.dataset.tone=v;d.close()}
function cover(b){
 const i=catalogue.findIndex(x=>sameBook(x,b));
 if(!b.cover&&b.files?.some(f=>f.id==="sample"))return '<span class="cover localStory" aria-hidden="true"><img alt="" src="assets/etching.png"><span>Thursday,<br>If Fine</span></span>';if(b.cover)return `<img class="cover" alt="" src="${esc(b.cover)}">`;
 return i<0?`<span class="cover plain">${esc(b.title)}</span>`:`<span class="cover print" style="background-position:${[.5,50,99.5][i%3]}% ${i<3?1:99}%"></span>`
}
const entry=b=>`<button class="entry" onclick="details('${b.id}')">${cover(b)}<span><span class="display" style="font-size:20px">${esc(b.title)}</span><br><span class="fine">${b.author?esc(b.author)+' · ':''}<span>${esc(b.status)}</span></span>${fileBadge(b)}</span>${ico(13)}</button>`;
const tile=b=>`<button class="tile" onclick="details('${b.id}')">${cover(b)}<strong>${esc(b.title)}</strong><em>${esc(b.author)}</em>${fileBadge(b)}</button>`;
const grid=arr=>`<div class="grid">${arr.map(tile).join('')}</div>`;
const meter=(v,max)=>`<div class="meter"><b style="width:${Math.min(100,max?100*v/max:0)}%"></b></div>`;
const lookup=id=>books.find(b=>b.id===id);
function fileBadge(b){return b.files?.length?'<small class="deviceLabel">'+b.files.map(f=>esc(f.kind)).join(' · ')+' · On device</small>':''}
function openReadingSessions(id){
 const book=lookup(id)
 if(user&&book)window.IWReadingSessions.open(book)
}
const sessionButton=(id,label='Reading sessions')=>user?`<button class="link" onclick="openReadingSessions('${id}')">${label}</button>`:'';
function details(id){
 let b=lookup(id);bookModal(b.title,`<div class="reading">${cover(b)}<div><small>${esc(b.status)}</small><p class="by">${esc(b.author)}</p><p>${b.genre?`<span translate="no">${esc(b.genre)}</span>`:''}${b.shelf?`${b.genre?' · ':''}<span>Shelf:</span> <span translate="no">${esc(b.shelf)}</span>`:''} ${b.rating>0?' · ★ '+Number(b.rating):''}</p>${b.files?.length&&!+b.pages?'':`<p>Page ${+b.progress||0}${+b.pages?' of '+Number(b.pages):''}</p><button class="action" onclick="quick('${id}')">Log a page</button>`}</div></div>${fileButtons(b)}<div class="bookActions">${sessionButton(id)}<button class="link" onclick="completeBookDetails('${id}')">Complete details</button><button class="link" onclick="edit('${id}')">Edit book</button><button class="link danger" onclick="confirmDelete('${id}')">Delete book</button></div>${b.review?`<h3>Review</h3><p translate="no">${esc(b.review)}</p>`:''}${b.quotes?`<small>Private notes</small><blockquote>${esc(b.quotes)}</blockquote>`:''}`+row(6,'Add a quote',`note('${id}')`))
}
function quick(id){let b=lookup(id);
bookModal(b.title,`<form><label>Current page${+b.pages?' of '+Number(b.pages):''}<input name="page" type="number" min="0" required ${+b.pages?'max="'+Number(b.pages)+'"':''} value="${+b.progress||0}"></label><button class="action">Save progress</button></form>`);
d.querySelector('input').select();d.querySelector('form').onsubmit=async e=>{e.preventDefault();const progress=+e.target.page.value;if(!await save({...b,progress,status:progress>0&&progress===+b.pages?'Read':'Reading'}))return;d.close();render()}
}
function emptyLibrary(){
 const heading=tab==='Home'?'h2':'h3'
 return `<section class="emptyLibrary"><${heading}>Your library is empty.</${heading}><p>Add a book to track what you read.</p><div class="row">
 ${tab==='Home'?'<button class="action" onclick="addBook()">Add book</button>':''}
 ${!user?`<button class="link" onclick="go('Profile')">Sign in to sync your library</button>`:''}</div></section>`
}
function progressButton(book){
 return `<button class="link" onclick="quick('${book.id}')">Update progress</button>`
}
function trackedPage(book){
 return `Page ${+book.progress||0}${+book.pages?' of '+Number(book.pages):''}`
}
function trackingCard(book){
 const page=+book.progress||0,total=+book.pages||0
 return `<article class="reading trackingCard" data-reading-book="${esc(book.id)}">${cover(book)}<div>
 <button class="display" translate="no" onclick="details('${book.id}')">${esc(book.title)}</button>
 <div class="by">${esc(book.author)}</div>
 <div class="line nums"><span>${trackedPage(book)}</span><span>${total?Math.round(100*page/total)+'%':''}</span></div>
 ${total?meter(page,total):''}
 <div class="readingProgressActions">${progressButton(book)}${sessionButton(book.id)}</div></div></article>`
}
function home(){
 const reading=books.filter(b=>b.status==='Reading')
 const next=books.filter(b=>b.status==='Want to read').sort((a,b)=>(b.downloadedAt||0)-(a.downloadedAt||0))
 const q=books.find(b=>b.quotes)
 const activeBook=user&&lookup(window.IWReadingSessions.activeBookId())
 return `${activeBook?row(7,'Continue reading session',`openReadingSessions('${activeBook.id}')`):''}
 <div id="homeResume"></div>
 ${!books.length?emptyLibrary():`<div class="readingDashboard">
 ${reading.length?`<section id="homeTracking" class="dashboardPanel"><h2>In progress</h2>${reading.map(trackingCard).join('')}</section>`:''}
 <section class="dashboardPanel nextPanel"><div class="line"><h2>Up next</h2><button class="link" onclick="go('Library')">View library${ico(13)}</button></div>
 ${next.length?grid(next.slice(0,3)):'<p>Books marked Want to read will appear here.</p>'}</section>
 ${q?`<section class="quote"><h2>Saved quote</h2><blockquote>“${esc(q.quotes.split('\n')[0])}”</blockquote><button class="link" onclick="go('Quotes')">${esc(q.title)} · ${esc(q.author)}</button></section>`:''}
 </div>`}`
}

const statuses=['Want to read','Reading','Read','Abandoned'];
function choices(arr,v){return arr.map(t=>`<option value="${esc(t)}" ${t===v?'selected':''}>${esc(t)}</option>`).join('')}
function library(){return `<details class="libraryAdd"><summary>${ico(10)}<strong>Add book</strong></summary>
<form class="findBook" onsubmit="searchAppleBooks(event)"><label for="query">${user?'Search Apple Books and downloads':'Search Apple Books'}</label><input id="query" type="search" required placeholder="Title, author or ISBN" enterkeyhint="search"><button class="action">Search</button></form>
<div class="row"><button class="link manual" onclick="edit()">Add manually</button>${user?'<button class="link manual" onclick="openCatalogueBookRequest()">Request a book</button>':''}</div><div id="editionResults" aria-live="polite"></div><div id="found"></div></details>
<section class="dashboardPanel libraryCollection" aria-labelledby="libraryCollectionTitle"><div class="line"><h2 id="libraryCollectionTitle">Your books</h2><span class="fine">${books.length} ${books.length===1?'book':'books'}</span></div>
${books.length?`<div class="libraryTools"><input type="search" aria-label="Search your library" placeholder="Search your library" value="${esc(query)}" oninput="query=this.value;results()"><div class="bar"><select aria-label="Reading status" onchange="statusFilter=this.selectedIndex?this.value:'';results()">${choices(['All books',...statuses],statusFilter)}</select><select aria-label="Sort library" onchange="sort=this.value;results()">${choices(['Recent','Title','Author','Rating'],sort)}</select><button class="icon" aria-label="${list?'Grid':'List'} view" onclick="list=!list;render()">${ico(list?15:5)}</button></div></div>`:''}<div id="results"></div></section>`}
function results(){
 if(!books.length){$('#results').innerHTML=emptyLibrary();return}
 const arr=books.filter(b=>(!statusFilter||b.status===statusFilter)&&fold([b.title,b.author,b.genre].join(' ')).includes(fold(query)));
 if(sort!=='Recent')arr.sort((a,b)=>sort==='Rating'?(+b.rating||0)-(+a.rating||0):String(a[sort.toLowerCase()]||'').localeCompare(String(b[sort.toLowerCase()]||'')));
 $('#results').innerHTML=arr.length?(list?arr.map(entry).join(''):grid(arr)):`<p>No matching books.</p><button class="link" onclick="go('Library')">Clear filters</button>`
}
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
const readerIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 7h8M8 11h8M10 18h4"/></svg>'
function mainNavigation(){
 const items=[
  ['Home',0],['Library',1],['Reader',null],['Bookshelves',4,'Shelves'],
  ['Journal',6],['Statistics',7,null,'extra'],['Friends',3,null,'desktopFriends']
 ]
 return items.map(([route,icon,label,layout])=>`<button class="${layout||''} ${tab===route?'active':''}" ${tab===route?'aria-current="page"':''} onclick="openMainTab('${route}')">${icon===null?readerIcon:ico(icon)}${label||route}</button>`).join('')
}
function addBook(back=false){
 if(tab!=='Library')go('Library')
 if(d.open)d.close()
 const panel=$('.libraryAdd')
 panel.open=true
 if(!back){panel.scrollIntoView({block:'start'});$('#query').focus({preventScroll:true})}
}
function seriesGroups(){
 const names=[...new Set(books.map(b=>b.series).filter(Boolean))].sort((a,b)=>a.localeCompare(b))
 return names.map(n=>{
  const arr=books.filter(b=>b.series===n).sort((a,b)=>(+a.number||Infinity)-(+b.number||Infinity))
  const read=arr.filter(b=>b.status==='Read').length
  return `<section class="dashboardPanel"><div class="line"><h2 translate="no">${esc(n)}</h2><span class="fine">${read} of ${arr.length} read</span></div>${meter(read,arr.length)}${arr.map(b=>`<div class="line"><small style="margin-right:16px">${esc(b.number)||'—'}</small>${entry(b)}</div>`).join('')}</section>`
 }).join('') || `<section class="dashboardPanel"><p>Set the series and reading order when editing a book.</p><button class="link" onclick="go('Library')">Browse library</button></section>`
}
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
function switchJournal(mode){journalMode=mode;query='';onlyStars=false;render()}
function journal(){
 const notes=journalMode==='notes',quotes=journalMode==='quotes'
 return `<div class="shelfViews" role="group" aria-label="Journal">
 ${Object.entries({quotes:'Quotes',notes:'Notes',reviews:'Reviews',history:'Progress history'}).map(([key,title])=>`<button type="button" aria-pressed="${journalMode===key}" onclick="switchJournal('${key}')">${title}</button>`).join('')}</div>
 <div class="dashboardPanel journalContents"><div class="row"><input type="search" aria-label="Search journal" placeholder="Search journal" value="${esc(query)}" oninput="query=this.value;journalResults()"></div>
 <div class="line journalTools">${quotes?'<button class="link" onclick="note()">Add quote</button><button class="link" onclick="onlyStars=!onlyStars;render()">'+(onlyStars?'Show all':'Starred only')+'</button>':notes?'<button class="link" onclick="writeNote()">New note</button>':''}</div>
 <small>${quotes?(user?'Private':'Private · On this device'):journalMode==='reviews'?(user?'Public reviews':'On this device'):'Only on this device'}</small><div id="quotes"></div></div>
 <div class="journalStatistics">${row(7,'Reading statistics',"go('Statistics')")}</div>`
}
function removeNote(id){
 modal('Delete note?',`<p>This removes the note from this device.</p><div class="line"><button onclick="editor.close()">Cancel</button><button class="danger" id="removeNote">Delete note</button></div>`)
 $('#removeNote').onclick=()=>{if(updateJournal(items=>items.filter(x=>x.id!==id))){d.close();journalResults()}}
}
function writeNote(id){
 if(!books.length){addBook();return}
 const existing=journalItems().find(item=>item.id===id)
 modal(existing?'Edit note':'New note',`<form><label>Book<select translate="no" name="book">${books.map(b=>`<option value="${b.id}" ${existing?.book===b.id?'selected':''}>${esc(b.title)}</option>`).join('')}</select></label><label>Note<textarea name="body" rows="6" required>${esc(existing?.body)}</textarea></label><p class="fine">Only on this device</p><button class="action">Save note</button></form>`)
 d.querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const v=Object.fromEntries(new FormData(e.target))
  if(!v.body.trim())return
  const item={...v,id:id||crypto.randomUUID(),mode:'notes',date:Date.now()}
  if(updateJournal(items=>[item,...items.filter(x=>x.id!==item.id)])){d.close();query='';render()}
 }
}
function journalResults(){
 if(journalMode==='quotes')return quoteList()
 const reviews=journalMode==='reviews'
 const items=reviews?books.filter(b=>b.review?.trim()).map(b=>({book:b.id,body:b.review})):journalItems().filter(x=>x.mode===journalMode)
 const empty=reviews?'Your book reviews will appear here.':journalMode==='notes'?'Write a note about a book.':'Future progress updates will appear here.'
 $('#quotes').innerHTML=items.map(item=>{
  const b=lookup(item.book)
  if(!b||!fold([b.title,b.author,item.body].join(' ')).includes(fold(query)))return ''
  const date=item.date?new Date(item.date).toLocaleString(language==='es'?'es-ES':'en-GB',{dateStyle:'medium',timeStyle:'short'}):''
  return `<article class="journalEntry"><small>${date}</small><button class="display" translate="no" onclick="details('${b.id}')">${esc(b.title)}</button>
  ${item.body?`<p translate="no">${esc(item.body)}</p>`:`<p><span>${esc(item.status)}</span>${item.progress?' · <span>Page '+Number(item.progress)+'</span>':''}</p>`}
  ${reviews?`<button class="link" onclick="edit('${b.id}')">Edit book</button>`:item.mode==='notes'&&/^[a-f0-9-]+$/.test(item.id)?`<button class="link" onclick="writeNote('${item.id}')">Edit note</button> <button class="link danger" onclick="removeNote('${item.id}')">Delete note</button>`:''}</article>`
 }).join('')||`<p>${empty}</p>`
}
function star(id,i){let k=id+':'+i;data.faves=data.faves.includes(k)?data.faves.filter(x=>x!==k):[...data.faves,k];persist();quoteList()}
function quoteList(){window.syncLocalUI?.();
 $('#quotes').innerHTML=books.map(b=>(b.quotes||'').split('\n').map((q,i)=>{
 const marked=data.faves.includes(b.id+':'+i);
 if(!q.trim()||onlyStars&&!marked||!fold([q,b.title,b.author].join(' ')).includes(fold(query)))return '';
 return `<article class="quote"><blockquote>${esc(q)}</blockquote><div class="line"><button class="link" onclick="details('${b.id}')">${esc(b.title)}</button><button aria-pressed="${marked}" class="icon active" aria-label="Star passage" onclick="star('${b.id}',${i})">${marked?'★':ico(16)}</button></div></article>`}).join('')).join('')||'<p>No passages to show.</p>'
}


function stats(){
 const read=books.filter(b=>b.status==='Read').length,rated=books.filter(b=>+b.rating>0);
 return `<section class="dashboardPanel statsGoal"><div class="line"><h2>Reading goal</h2><button class="link" onclick="goal()">Edit goal</button></div><p>${read} of ${data.goal} books finished</p>${meter(read,data.goal)}<div class="figures">${Object.entries({'Books owned':books.length,'Books finished':read,'Pages logged':books.reduce((a,b)=>a+(+b.progress||0),0).toLocaleString(),'Average rating':rated.length?(rated.reduce((a,b)=>a+ +b.rating,0)/rated.length).toFixed(1):'—'}).map(([k,v])=>`<div><b>${v}</b><span class="fine">${k}</span></div>`).join('')}</div></section><section class="dashboardPanel statsStatus"><h2>By status</h2>${statuses.map(s=>{let n=books.filter(b=>b.status===s).length;return `<button class="line" style="width:100%" onclick="statusFilter='${s}';jumpToStatus(statusFilter)">${s}<span>${n} ${ico(13)}</span></button>${meter(n,books.length)}`}).join('')}</section>`
}
function goal(){modal('Reading goal',`<form><label>Books to finish<input name="goal" type="number" min="1" required value="${data.goal}"></label><button class="action">Set goal</button></form>`);d.querySelector('form').onsubmit=async e=>{e.preventDefault();data.goal=+e.target.goal.value;persist();render();d.close()}}
function society(){
return `<h1>The <i>society</i></h1><p>Sample members · No requests or messages leave this preview.</p>${data.requests.length?`<section class="section"><h2>Requests</h2>${data.requests.map(n=>`<div class="entry"><div>${esc(n)}</div><button class="link" onclick="answer(true)">Accept</button><button class="link" onclick="answer(false)">Decline</button></div>`).join('')}</section>`:''}<section class="section"><h2>Friends</h2>${data.friends.map(n=>row(8,n,`friendView('${n}')`)).join('')}</section><section class="section"><small>Recommended by Ada</small><h2 style="margin:10px 0">The Time Machine</h2><p>H. G. Wells</p><blockquote>For the train ride home. You can finish it before your stop.</blockquote>${books.some(b=>b.title==='The Time Machine')?'In your library':`<button class="action" onclick="edit(null,{title:'The Time Machine',author:'H. G. Wells',genre:'Science fiction'})">Add to library</button>`}</section>`
}
function answer(yes){let n=data.requests.shift();if(yes)data.friends.push(n);persist();render();notice('Sample request updated')}
function friendView(n){modal(n+'’s library',`<small>Sample review</small><div class="reading">${cover(catalogue[n==='Ada'?1:2])}<div><h3>${n==='Ada'?'Emma':'Dune'}</h3><p>${n==='Ada'?'Every reread makes me more fond of Miss Bates.':'I kept turning back to the map.'}</p>★★★★☆</div></div><button class="action" onclick="recommendation('${n}')">Recommend a book</button>`)}
function profile(){return `<h1>${esc(data.name)}’s <i>profile</i></h1><small>Local preview</small><p>${esc(data.bio)}</p>${row(8,'Edit profile','editProfile()')}${row(7,'Reading statistics',"go('Statistics')")}<section style="margin:25px 0"><h2>Highest rated</h2>${grid(books.filter(b=>+b.rating>0).sort((a,b)=>b.rating-a.rating).slice(0,3))}</section><p class="fine">Preview changes stay in this browser. Sign-in and cloud sync are disabled here.</p>`}
function editProfile(){modal('Edit profile',`<form><label>Display name<input name="display" maxlength="30" required value="${esc(data.name)}"></label><label>About me<textarea name="bio">${esc(data.bio)}</textarea></label><button class="action">Save in preview</button></form>`);d.querySelector('form').onsubmit=async e=>{e.preventDefault();data.name=e.target.display.value;data.bio=e.target.bio.value;persist();d.close();render()}}
function jumpToStatus(value){go('Library');statusFilter=value;render()}
function pageHeading(){
 const titles={Home:'Reading <i>room</i>',Reader:'Reader',Bookshelves:'Shelves',Statistics:'Reading <i>statistics</i>'}
 return `<div class="mast"><h1>${titles[tab]||tab}</h1></div>`
}
function render(){
 const openSearch=tab==='Library'&&!d.open&&m.querySelector('.libraryAdd[open]')
 m.dataset.view=tab;
 if(tab==='Friends')friendButton.setAttribute('aria-current','page')
 else friendButton.removeAttribute('aria-current')
 const profileButton=$('#profileButton')
 if(tab==='Profile')profileButton.setAttribute('aria-current','page')
 else profileButton.removeAttribute('aria-current')
 document.title='Ink & Whiskers · '+tr(tab==='Home'?'Reading room':tab);
 document.documentElement.dataset.tone=data.tone||defaultTone;
 nav.innerHTML=mainNavigation();
 alignMobileNav()
 m.innerHTML=pageHeading()+({Reader:()=>'<div id="readingDesk"></div>',Home:home,Library:library,Bookshelves:browseShelves,Journal:journal,Statistics:stats,Friends:()=>'',Profile:()=>`<section class="dashboardPanel profileSettings">${row(11,'Appearance','appearance()')}</section>`})[tab]();
 if(['Profile','Friends'].includes(tab))showAccount();
 if(tab==='Profile'&&user)showPublisher(m)
 if(tab==='Profile'&&user)void showBookRequestAdmin(m.querySelector('.profileSettings'))
 if(tab==='Reader')window.renderDesk?.()
 if(tab==='Home')window.syncLocalUI?.()
 if(tab==='Library'){
  if(openSearch)m.querySelector('.libraryAdd').replaceWith(openSearch)
  results()
 }
 if(tab==='Journal')journalResults()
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
 <details><summary>Cover &amp; series</summary>${input('cover','Cover image URL','type="url" pattern="https?://.+" placeholder="https://"')}${input('series','Series')}${input('number','Series number',numeric+' step="any"')}</details>
 <details ${b.status==='Read'?'open':''}><summary>Rating &amp; review</summary><label>Rating<select name="rating"><option value="">Unrated</option>${Array.from({length:10},(_,i)=>(i+1)/2).map(n=>`<option value="${n}" ${Number(b.rating)===n?'selected':''}>${n} / 5</option>`).join('')}</select></label>${text('review','Review')}</details>
 <details><summary>Private quotes</summary>${text('quotes','One passage per line')}</details>
 <div class="sticky"><div class="danger" role="alert"></div><button type="submit">Save book</button></div>
 </form>`,false,Boolean(id));
 const f=$('#bookform'),err=f.querySelector('[role=alert]');
 configurePageLookup(f,b);
 f.onsubmit=async e=>{
  e.preventDefault();let v=Object.fromEntries(new FormData(f));
  for(let k in v)v[k]=v[k].trim();
  if(!v.title){err.textContent='Give the book a title.';return}
  if(v.status==='Read'&&+v.pages)v.progress=v.pages;
  if(+v.pages&&+v.progress>+v.pages){err.textContent='Pages read exceeds the book length.';return}
  if(!id&&books.some(x=>sameBook(x,v))&&!f.querySelector('[name=duplicate]:checked')){
    err.innerHTML='<label class="duplicate"><input type="checkbox" name="duplicate"> Already in your library. Add another copy?</label>';return
  }
  delete v.duplicate;if(!await save({...b,...v,id:id||crypto.randomUUID()}))return;if(!id&&m.querySelector('.libraryAdd')){m.querySelector('.libraryAdd').open=false;query='';statusFilter=''}d.close();render()
 };
 return f;
 }
function confirmDelete(id){
 const b=lookup(id);if(!b)return;
  modal('Delete book?',`<p>Remove ${esc(b.title)} and its notes from the library? ${b.files?.length?'The downloaded copy will remain on the device shelf.':''}</p><div class="line"><button id="keep">Keep book</button><button class="danger" id="confirmRemove">Delete book</button></div>`);
  $('#keep').onclick=()=>details(id);
  $('#confirmRemove').onclick=async()=>{if(!await save(null,id))return;d.close();render()}
}
let searchRequest;
async function searchAppleBooks(e){
 e.preventDefault();
 const field=e.currentTarget.querySelector('input'),out=$('#found'),term=field.value.trim();
 if(!term)return;
 field.blur();
 void findEditions(term);
 searchRequest?.abort();
 const req=searchRequest=new AbortController();
 const compact=term.replace(/[-\s]/g,'').toUpperCase();
 const isbn=/^(?:\d{9}[\dX]|97[89]\d{10})$/.test(compact)?compact:'';
 const params=new URLSearchParams({term:isbn||term,entity:'ebook',country:language==='es'?'ES':'US',limit:'12'});
 out.innerHTML='<p role="status">Searching Apple Books…</p>';
 const timeout=setTimeout(()=>req.abort(),12000);
 try{
  const response=await fetch('https://itunes.apple.com/search?'+params,{signal:req.signal,credentials:'omit'});
  if(!response.ok)throw Error('Apple Books search failed');
  const {results}=await response.json();
  if(searchRequest!==req||!out.isConnected)return;
  const matches=results.filter(item=>item?.kind==='ebook'&&typeof item.trackName==='string'&&item.trackName.trim());
  out.innerHTML=matches.length?'<small>Apple Books results</small>':'<p>No matches found. Try the author’s name or ISBN.</p>';
  if(!matches.length)return;
  const booksForSearch=matches.map(item=>{
   const genres=Array.isArray(item.genres)?item.genres:[];
   const genre=genres.find(value=>typeof value==='string'&&value.trim()&&!['books','libros'].includes(fold(value)));
   return {title:item.trackName.trim(),author:typeof item.artistName==='string'?item.artistName.trim():'',genre:genre?.trim()||''}
  });
 const libraryWorks=findOpenLibraryWorks(booksForSearch,isbn,req.signal).catch(()=>null);
  const resultsWithCovers=matches.map(async(item,index)=>{
   const book=booksForSearch[index];
   const year=String(item.releaseDate??'').match(/^\d{4}/)?.[0];
   const own=books.find(existing=>sameBook(existing,book));
   const result=document.createElement('button');
   result.type='button';result.className='entry';
   const work=libraryWorks.then(works=>works===null?undefined:works.get(book)??null);
   const renderResult=metadata=>{
    result.innerHTML=cover({...book,cover:metadata.cover})+`<span><span class="display" style="font-size:20px">${esc(book.title)}</span><br><span class="fine" translate="no">${esc([book.author,book.genre||metadata.genre,year].filter(Boolean).join(' · '))}</span></span><small>${own?'In library':'Add'}</small>`;
   };
   renderResult({});
   result.onclick=()=>own?details(own.id):fillAppleBook(edit(null,book),book,work,isbn);
   if(user){
    const actions=document.createElement('article');
    actions.className='bookSearchResult';
    const request=document.createElement('button');
    request.type='button';request.className='link';request.textContent='Ask an admin';
    request.onclick=()=>openCatalogueBookRequest({title:matchTitle(book.title),author:matchAuthor(book.author)});
    actions.append(result,request);
    out.append(actions);
   }else out.append(result);
   const found=await work;
   if(found&&searchRequest===req&&result.isConnected)renderResult(openLibraryBookDetails(found));
  });
  await Promise.all(resultsWithCovers);
 }catch{
  if(searchRequest===req&&out.isConnected)out.innerHTML='<p>Apple Books is unavailable. Try again or add the book by hand.</p>';
 }
 finally{clearTimeout(timeout)}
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

async function completeBookDetails(id){
 const book=lookup(id)
 if(!book)return
 bookModal(book.title,`<section class="completionPanel"><h3>Complete details</h3>
 <p role="status">Looking for missing book details…</p><div class="completionChoices"></div>
 <div class="row"><button id="completionSave" class="action" hidden>Save selected details</button>
 <button class="link" id="completionRetry" hidden>Try again</button>
 <button class="link" onclick="details('${id}')">Back to book</button></div></section>`)
 const panel=d.querySelector('.completionPanel'),message=panel.querySelector('[role=status]')
 const choices=panel.querySelector('.completionChoices'),saveButton=panel.querySelector('#completionSave')
 const retry=panel.querySelector('#completionRetry')
 retry.onclick=()=>completeBookDetails(id)
 const wanted=Object.keys(completionFields).filter(field=>blankDetail(book,field))
 if(!wanted.length){message.textContent='This book already has details for every field.';return}
 const isbn=String(book.isbn??'').replace(/[-\s]/g,'').toUpperCase()
 const exact=/^(?:97[89]\d{10}|\d{9}[0-9X])$/.test(isbn)?isbn:''
 if(!exact&&!book.author?.trim()){
  message.textContent='Add an author or ISBN in Edit book to look up this title.'
  return
 }
 const controller=detailsLookupRequest=new AbortController()
 const active=()=>d.open&&panel.isConnected&&!controller.signal.aborted
 const cacheKey=JSON.stringify([metadataWords(book.title),metadataWords(book.author),exact,wanted,language])
 let found=completionCache.get(cacheKey)
 if(!found||Date.now()-found.time>600000){
  try{
   found=await lookupMissingDetails(book,wanted,exact,AbortSignal.any([controller.signal,AbortSignal.timeout(8500)]))
  }catch{
   if(active()){message.textContent='Book details are temporarily unavailable.';retry.hidden=false}
   return
  }
  if(!active())return
  if(Object.keys(found.values).length){
   if(completionCache.size>=24&&!completionCache.has(cacheKey))completionCache.delete(completionCache.keys().next().value)
   completionCache.set(cacheKey,{...found,time:Date.now()})
  }
 }
 if(!active())return
 const suggestions=Object.entries(found.values).filter(([field,value])=>
  wanted.includes(field)&&(field!=='pages'||Number(value)>=(+book.progress||0))&&
  (field!=='number'||blankDetail(book,'series')||metadataWords(book.series)===metadataWords(found.series))
 )
 if(!suggestions.length){
  message.textContent=found.matched?'The catalogues have no additional details for this book.':'No reliable match found. Check the title, author or ISBN.'
  return
 }
 message.textContent='Choose which missing details to save.'
 choices.innerHTML=suggestions.map(([field,value])=>`<label class="completionChoice">
  <input type="checkbox" value="${field}" ${field==='series'||field==='number'||field==='pages'&&found.estimated?'':'checked'}>
  <span><strong>${completionFields[field]}</strong>
  ${field==='cover'?`<img class="cover" src="${esc(value)}" alt="">`:`<span translate="no">${esc(value)}</span>`}
  <small>${field==='pages'&&found.estimated?'Open Library estimate':field==='genre'&&found.appleGenre?'Apple Books':'Open Library'}</small></span></label>`).join('')
 saveButton.hidden=false
 const selected=()=>[...choices.querySelectorAll('input:checked')].map(input=>input.value)
 choices.onchange=()=>{saveButton.disabled=!selected().length}
 choices.onchange()
 saveButton.onclick=async()=>{
  const latest=lookup(id)
  if(!latest)return
  const changes=Object.fromEntries(suggestions.filter(([field,value])=>selected().includes(field)&&blankDetail(latest,field)&&
   (field!=='pages'||Number(value)>=(+latest.progress||0))))
  if(changes.number&&metadataWords(changes.series||latest.series)!==metadataWords(found.series))delete changes.number
  if(!Object.keys(changes).length){message.textContent='Choose a detail that is still missing.';return}
  saveButton.disabled=true
  if(!await save({...latest,...changes})){if(active())saveButton.disabled=false;return}
  if(active()){render();details(id)}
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
window.addEventListener('popstate',()=>go(location.hash.slice(1),false))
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
function browseShelves(){
 return `<div class="shelfViews" role="group" aria-label="Browse books by">
  ${[['shelf','My shelves'],['genre','By genre'],['series','Series']].map(([key,label])=>`<button type="button" data-shelf-view="${key}" aria-pressed="${shelfMode===key}" onclick="showShelfView('${key}')">${label}</button>`).join('')}
 </div>
 <div id="shelfView">${shelfView(shelfMode)}</div>`
}
function showShelfView(field){shelfMode=field;
 document.querySelectorAll('[data-shelf-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.shelfView===field)))
 $('#shelfView').innerHTML=shelfView(field)
}
function shelfView(field){if(field==='series')return seriesGroups()
 const isGenre=field==='genre'
 const groups=new Map()
 for(const book of books){
  const name=book[field]?.trim()
  if(!name)continue
  const key=fold(name)
  if(!groups.has(key))groups.set(key,{name,items:[]})
  groups.get(key).items.push(book)
 }
 const sections=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name)).map(({name,items})=>
  `<section class="dashboardPanel"><div class="line"><h2 translate="no">${esc(name)}</h2><span class="fine">${items.length} ${items.length===1?'book':'books'}</span></div>${grid(items)}</section>`
 )
 const action=isGenre?'':row(10,'Create or update a shelf','shelfEditor()')
 const missing=books.filter(book=>!book.genre?.trim())
 if(isGenre&&missing.length)sections.push(`<section class="dashboardPanel"><h2>No genre assigned</h2>${grid(missing)}</section>`)
 const empty=isGenre?'Add a genre from a book’s details.':'Your custom shelves will appear here.'
 return action+(sections.join('')||`<section class="dashboardPanel"><p>${empty}</p></section>`)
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
 const fields=[languageCode==='UND'?'':languageCode,format,Math.ceil(item.size_bytes/1024)+' KB']
 if(item.format==='audiobook'){
  if(Number.isInteger(item.duration_seconds)&&item.duration_seconds>0)fields.push(clock(item.duration_seconds))
  if(item.narrator)fields.push(editionText('Narrated by','Narrado por')+' '+item.narrator)
 }
 return fields.filter(Boolean).join(' · ')
}
let editionBusy=false
async function findEditions(term){
 const box=$('#editionResults')
 if(!box||!user)return
 const body=document.createElement('section')
 box.replaceChildren(body)
 body.textContent=editionText('Searching catalogue…','Buscando en el catálogo…')
 try{
  let result=await client.rpc('search_catalogue_v2',{term})
  if(result.error?.code==='PGRST202')result=await client.rpc('search_catalogue',{term})
  const rows=check(result).filter(catalogueFileKind)
  body.replaceChildren()
  if(!rows.length)return
  const label=document.createElement('h2')
  label.textContent=editionText('Available to download','Disponibles para descargar')
  body.append(label)
  for(const item of rows){
   const kind=catalogueFileKind(item)
   const el=document.createElement('article')
   el.style.cssText='padding:14px 0;border-bottom:1px solid var(--rule)'
   el.innerHTML='<strong translate="no">'+esc(item.title)+'</strong><div class="by" translate="no">'+esc(item.author)+'</div><p class="fine">'+esc(catalogueEditionLabel(item,kind))+'</p>'
   const own=books.find(b=>b.editionId===item.id||b.files?.some(f=>f.id===item.id))
   const btn=document.createElement('button')
   btn.className='action'
   const openLabel=item.format==='audiobook'?editionText('Listen','Escuchar'):editionText('Read','Leer')
   btn.textContent=own?.files?.some(f=>f.id===item.id)?openLabel:own?editionText('Download again','Volver a descargar'):editionText('Download & add','Descargar y añadir')
   btn.onclick=()=>getEdition(item,btn,false)
   el.append(btn)
   if(item.format==='epub'){
    const sample=document.createElement('button')
    sample.className='link'
    sample.style.marginLeft='12px'
    sample.textContent=editionText('Preview','Vista previa')
    sample.onclick=()=>getEdition(item,sample,true)
    el.append(sample)
   }
   body.append(el)
  }
 }catch{body.textContent=editionText('Catalogue unavailable. Try again.','El catálogo no está disponible. Vuelve a intentarlo.')}
}
async function getEdition(item,btn,preview){
 if(editionBusy||!user)return
 const kind=catalogueFileKind(item)
 if(!kind||(preview&&kind!=='epub'))return
 const owner=user.id,old=btn.textContent,id=item.id
 editionBusy=true
 btn.disabled=true
 btn.textContent=editionText('Opening…','Abriendo…')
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
    if(!btn.isConnected)return
    const p=document.createElement('p')
    p.textContent=parsed.chapters[0].paras.join(' ').slice(0,420)+'…'
    btn.replaceWith(p)
    return
   }
  }else if(kind==='pdf'){
   const pdf=await loadPDF(local)
   local.pages=pdf.numPages
   await pdf.destroy()
  }
  if(user?.id!==owner||!btn.isConnected)return
  const own=books.find(b=>b.editionId===id||b.files?.some(f=>f.id===id))||books.find(b=>
   !b.editionId&&(item.isbn&&b.isbn?String(b.isbn).replace(/[- ]/g,'')===item.isbn.replace(/[- ]/g,''):sameBook(b,item)))
  if(own?.files?.some(f=>f.id===id)&&await disk('get',id))return openLocal(id)
  if(!await disk('get',id)){await disk('put',local);created=true}
  const entry=own?{...own}:{id:crypto.randomUUID(),title:item.title,author:item.author,status:'Want to read',rating:0,progress:0,quotes:'',review:''}
  entry.editionId=id;entry.downloadedAt=Date.now()
  entry.pages ||= local.pages
  entry.isbn ||= local.isbn
  entry.files=[...(entry.files||[]).filter(f=>f.id!==id),{id,kind}]
  if(user?.id!==owner||!await save(entry)){if(created)await disk('delete',id);return}
  render()
  details(entry.id)
 }catch{notice(editionText('Could not open this edition. Try again.','No se ha podido abrir esta edición. Inténtalo de nuevo.'))}
 finally{editionBusy=false;btn.disabled=false;btn.textContent=old}
}
async function showPublisher(main){
 const owner=user.id
 try{
  const {data:access}=await client.functions.invoke('catalogue-upload',{body:{check:true}})
  const panel=main.querySelector('.profileSettings')
  if(!access?.admin||owner!==user?.id||!panel||panel.querySelector('.publisher'))return
  const holder=document.createElement('div')
  holder.className='publisher'
  holder.innerHTML=row(10,editionText('Upload to catalogue','Subir al catálogo'),'')
  holder.firstChild.onclick=()=>publisherForm(access.ready)
  holder.insertAdjacentHTML('beforeend',row(1,editionText('Bulk upload','Subir varios libros'),''))
  holder.lastElementChild.onclick=()=>bulkPublisher(access.ready)
  panel.append(holder)
 }catch{}
}
function publisherForm(ready){
 const t=editionText
 modal(t('Catalogue upload','Subir al catálogo'),`
 <form id="publishEdition" style="display:grid;gap:14px;min-width:0">
 <label style="padding:18px;border:1px dashed var(--rule);border-radius:12px;min-width:0">
 <strong>${t('Choose an ebook','Elige un libro electrónico')}</strong>
 <p class="fine">EPUB · PDF · ${t('Up to 12 MB','Hasta 12 MB')}</p>
 <input style="width:100%;min-width:0" type="file" name="file" accept=".epub,.pdf" required></label>
 <div role="status" class="fine" id="fileCheck"></div>
 <label>${t('Title','Título')}<input name="title" maxlength="250" required></label>
 <label>${t('Author','Autoría')}<input name="author" maxlength="250" required></label>
 <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
 <label>${t('Language','Idioma')}<select name="language"><option value="en">English</option><option value="es">Español</option><option value="fr">Français</option><option value="pt">Português</option><option value="it">Italiano</option><option value="de">Deutsch</option></select></label>
 <label>${t('Pages','Páginas')}<input name="pages" type="number" min="1" max="100000" placeholder="${t('Optional','Opcional')}"></label></div>
 <label>ISBN<input name="isbn" maxlength="20" placeholder="${t('Optional','Opcional')}"></label>
 <label style="display:flex;align-items:center;gap:10px"><input style="width:18px;height:18px;flex:none" name="rights" type="checkbox" value="yes" required>${t('I have permission to share this edition with all registered readers.','Tengo permiso para compartir esta edición con todos los usuarios registrados.')}</label>
 <div role="status" id="publishState">${ready?'':t('Publishing is paused until the upload key is connected.','Falta configurar la clave de subida para poder publicar.')}</div>
 <button class="action" disabled>${t('Publish to catalogue','Publicar en el catálogo')}</button></form>`)
 const form=d.querySelector('#publishEdition'),fields=form.elements,button=form.querySelector('button'),state=form.querySelector('#publishState'),info=form.querySelector('#fileCheck')
 let valid=null,busy=false
 const update=()=>button.disabled=busy||!ready||!valid||!fields.rights.checked
 fields.rights.onchange=update
 fields.file.onchange=async()=>{
  valid=null;update()
  const file=fields.file.files[0]
  for(const name of ['title','author','pages','isbn'])fields[name].value=''
  fields.rights.checked=false
  if(!file){info.textContent='';return}
  info.textContent=t('Checking file…','Comprobando archivo…')
  try{
   if(!file.size||file.size>12*1024*1024)throw Error()
   let meta={}
   if(/\.epub$/i.test(file.name))meta=await parseEPUB(file)
   else if(/\.pdf$/i.test(file.name)){
    const pdf=await loadPDF({file})
    try{meta.pages=pdf.numPages;const m=(await pdf.getMetadata()).info;meta.title=m.Title;meta.author=m.Author}finally{await pdf.destroy()}
   }else throw Error()
   if(fields.file.files[0]!==file)return
   fields.title.value=meta.title||file.name.replace(/\.[^.]+$/,'')
   fields.author.value=meta.author||''
   fields.pages.value=meta.pages||''
   fields.isbn.value=meta.isbn||''
   fields.language.value=language==='es'?'es':'en'
   if(meta.language&&[...fields.language.options].some(o=>o.value===meta.language))fields.language.value=meta.language
   valid=file
   info.textContent=t('File checked. Review the details below.','Archivo comprobado. Revisa los datos antes de publicar.')
  }catch{if(fields.file.files[0]===file)info.textContent=t('Choose a readable EPUB or PDF up to 12 MB.','Elige un EPUB o PDF válido de hasta 12 MB.')}
  update()
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(busy||!ready||!valid||valid!==fields.file.files[0]||!fields.rights.checked)return
  const body=new FormData(form)
  busy=true;update();fields.file.disabled=true
  state.textContent=t('Publishing…','Publicando…')
  try{
   const result=await client.functions.invoke('catalogue-upload',{body})
   if(result.error||!result.data?.id){
    const status=result.error?.context?.status
    state.textContent=status===409?t('Already in the catalogue.','Esta edición ya está en el catálogo.'):status===400?t('Check the title, author, ISBN and page count.','Revisa el título, la autoría, el ISBN y las páginas.'):t('Could not publish. Check the file and upload permissions.','No se ha podido publicar. Revisa el archivo y los permisos de subida.')
    return
   }
   valid=null;form.reset();info.textContent=''
   state.textContent=t('Published: ','Publicado: ')+result.data.title
  }catch{state.textContent=t('Connection failed. Check the catalogue before retrying.','Error de conexión. Comprueba el catálogo antes de volver a intentarlo.')}
  finally{busy=false;fields.file.disabled=false;update()}
 }
}
let batchFlight=Promise.resolve()
function bulkPublisher(ready){
 const t=editionText,owner=user.id
 modal(t('Bulk upload','Subir varios libros'),`
 <section id="batch">
 <style>
 #batch{display:grid;gap:14px;min-width:0}
 #batch>*{min-width:0}
 #batch .pick{padding:16px;border:1px dashed var(--rule);border-radius:12px}
 #batch input,#batch select{width:100%;min-width:0}
 #batch details{border-top:1px solid var(--rule);padding:12px 0}
 #batch summary{cursor:pointer;overflow-wrap:anywhere;line-height:1.45}
 #batch summary strong{font-size:17px}
 #batch .editFields{display:grid;gap:10px;padding:12px 0}
 #batch .pair{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}
 #batch .rights{display:flex;align-items:center;gap:10px}
 #batch input[type=checkbox]{width:19px;height:19px;flex:none}
 #batch [hidden]{display:none!important}
 #batch progress{width:100%;accent-color:currentColor;height:7px}
 #batch .note{font-size:14px;margin:6px 0;overflow-wrap:anywhere}
 #batch button:disabled{opacity:.55}
 </style>
 <label class="pick">${t('Choose up to 50 books','Elige hasta 50 libros')}
 <p class="fine">${t('EPUB or PDF · 12 MB per file','EPUB o PDF · 12 MB por archivo')}</p>
 <input type="file" accept=".epub,.pdf" multiple></label>
 <div role="status"></div><div class="draft fine" aria-live="polite"></div><progress hidden></progress>
 <div class="queue"></div>
 <label class="rights"><input type="checkbox">${t('I have permission to share all selected editions with registered readers.','Tengo permiso para compartir todas las ediciones seleccionadas con los usuarios registrados.')}</label>
 <button class="action" disabled></button>
 <button class="link stop" hidden>${t('Pause after this book','Pausar después de este libro')}</button>
 <div class="fine">${ready?t('Closing this panel pauses uploads. Reopen Bulk upload in this browser to continue.','Al cerrar este panel se pausa la subida. Vuelve a abrirlo en este navegador para continuar.'):t('Upload credentials missing.','Faltan las credenciales de subida.')}</div>
 </section>`)
 const root=d.querySelector('#batch'),get=s=>root.querySelector(s)
 const pick=get('[type=file]'),rights=get('[type=checkbox]'),queue=get('.queue'),state=get('[role=status]'),bar=get('progress'),send=get('.action'),stop=get('.stop')
 let rows=[],busy=false,pause=false,resuming=false,db,storageError=false,pendingWrites=0
 const draft=get('.draft'),names=['title','author','pages','isbn','language']
 const active=()=>root.isConnected&&d.open&&owner===user?.id
 const unfinished=r=>!['sent','duplicate','repeat','invalid'].includes(r.status)
 function draftNote(){
  draft.textContent=storageError?t('Could not save this batch. Keep this panel open.','No se pudo guardar el lote. Mantén abierto el panel.'):
   pendingWrites?t('Saving on this device…','Guardando en este dispositivo…'):
   rows.some(unfinished)?t('Pending files saved in this browser.','Archivos pendientes guardados en este navegador.'):''
 }
 function storeRow(r){
  if(!db||owner!==user?.id)return
  pendingWrites++;draftNote()
  const finish=failed=>{pendingWrites--;if(failed)storageError=true;draftNote()}
  try{
   const tx=db.transaction('pending','readwrite'),store=tx.objectStore('pending')
   tx.oncomplete=()=>finish(false)
   tx.onabort=()=>finish(true)
   if(!rows.includes(r)||!unfinished(r))store.delete(r.key)
   else{
    const values=Object.fromEntries(names.map(k=>[k,r.form.elements[k].value]))
    store.put({file:r.file,values,status:r.status,hash:r.hash},r.key)
   }
  }catch{finish(true)}
 }
 async function restoreBatch(){
  busy=true;update()
  draft.textContent=t('Checking saved files…','Buscando archivos guardados…')
  try{
   await batchFlight
   db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('InkUploads:'+owner,1)
    req.onupgradeneeded=()=>req.result.createObjectStore('pending')
    req.onsuccess=()=>ok(req.result)
    req.onerror=()=>fail(req.error)
   })
   const list=await new Promise((ok,fail)=>{
    const store=db.transaction('pending').objectStore('pending')
    const keys=store.getAllKeys(),vals=store.getAll()
    store.transaction.oncomplete=()=>ok(vals.result.map((v,i)=>({...v,key:keys.result[i]})))
    store.transaction.onabort=()=>fail(store.transaction.error)
   })
   if(!active()||!list.length)return
   resuming=true
   const seen=new Set(),unchecked=[]
   for(const item of list){
    const r=add(item.file);r.key=item.key
    if(item.status==='checking'){unchecked.push(r);continue}
    r.hash=item.hash;seen.add(r.hash)
    for(const k of names)r.form.elements[k].value=item.values[k]
    r.check()
   }
   if(unchecked.length)await processBatch(unchecked,r=>inspect(r,seen),false)
  }catch{storageError=true}
  finally{busy=false;update();draftNote()}
 }
 d.addEventListener('close',()=>{pause=true;batchFlight.finally(()=>db?.close())},{once:true})
 const labels={checking:t('Checking…','Comprobando…'),invalid:t('Unreadable or over 12 MB','Archivo no válido o de más de 12 MB'),ready:t('Ready','Listo'),review:t('Review details','Revisar datos'),duplicate:t('Already in catalogue','Ya está en el catálogo'),repeat:t('Repeated in this batch','Repetido en este lote'),sent:t('Published','Publicado'),failed:t('Failed · retry','Error · reintentar'),sending:t('Publishing…','Publicando…')}
 const eligible=r=>['ready','failed'].includes(r.status)
 function mark(r,status){
  r.status=status
  r.note.textContent=labels[status]
  r.name.textContent=r.form.elements.title.value.trim()||r.file.name
 }
 function update(){
  const count=s=>rows.filter(r=>s.includes(r.status)).length
  const n=rows.filter(eligible).length,review=count(['review'])
  state.textContent=rows.length?[
   n+' '+t('ready to upload','para subir'),count(['sent'])+' '+t('published','publicados'),
   count(['duplicate','repeat'])+' '+t('duplicates','duplicados'),
   count(['invalid','failed','review'])+' '+t('need attention','por revisar')
  ].join(' · '):t('Select files to begin.','Selecciona archivos para empezar.')
  send.textContent=busy?t('Working…','Procesando…'):(resuming&&n?t('Resume uploads','Reanudar subidas'):t('Publish selected','Publicar selección'))+' ('+n+')'
  send.disabled=busy||!ready||!n||!rights.checked||review>0
  pick.disabled=rights.disabled=busy
  queue.querySelectorAll('fieldset').forEach(el=>el.disabled=busy)
 }
 function add(file){
  const card=document.createElement('details')
  card.innerHTML=`<summary><strong translate="no"></strong><div class="note"></div></summary>
   <div class="fine" style="overflow-wrap:anywhere" translate="no"></div>
   <form><fieldset style="border:0;padding:0;margin:0;min-width:0">
   <div class="editFields">
   <label>${t('Title','Título')}<input name="title" maxlength="250" required></label>
   <label>${t('Author','Autoría')}<input name="author" maxlength="250" required></label>
   <div class="pair"><label>${t('Language code','Código de idioma')}<input name="language" required pattern="[a-zA-Z]{2,3}" placeholder="en / es"></label>
   <label>${t('Pages','Páginas')}<input type="number" name="pages" min="1" max="100000"></label></div>
   <label>ISBN<input name="isbn" maxlength="20"></label></div>
   <button type="button" class="link">${t('Remove from batch','Quitar del lote')}</button>
   </fieldset></form>`
  const form=card.querySelector('form'),fields=form.elements
  const r={key:Date.now()+'-'+String(rows.length).padStart(3,'0')+'-'+crypto.randomUUID(),file,card,form,note:card.querySelector('.note'),name:card.querySelector('strong')}
  card.querySelector('.fine').textContent=file.name+' · '+Math.ceil(file.size/1024)+' KB'
  form.onsubmit=e=>e.preventDefault()
  r.check=()=>{
   const isbn=fields.isbn.value.replace(/[- ]/g,'')
   const valid=form.checkValidity()&&fields.title.value.trim()&&fields.author.value.trim()&&(!isbn||/^(?:[0-9]{9}[0-9X]|[0-9]{13})$/.test(isbn))
   mark(r,valid?'ready':'review')
  }
  form.oninput=()=>{r.check();rights.checked=false;storeRow(r);update()}
  card.querySelector('button').onclick=()=>{if(!busy){card.remove();rows=rows.filter(x=>x!==r);storeRow(r);if(!rows.some(unfinished))resuming=false;update()}}
  mark(r,'checking');queue.append(card);rows.push(r)
  return r
 }
 async function inspect(r,seen){
  const file=r.file,f=r.form.elements
  try{
   if(!file.size||file.size>12*1024*1024)throw Error()
   const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
   const key=Array.from(new Uint8Array(hash)).join('.')
   if(seen.has(key)){mark(r,'repeat');r.form.querySelector('.editFields').remove();return}
   let meta={}
   if(/\.epub$/i.test(file.name))meta=await parseEPUB(file)
   else if(/\.pdf$/i.test(file.name)){
    const pdf=await loadPDF({file})
    try{const info=(await pdf.getMetadata()).info;meta={title:info.Title,author:info.Author,pages:pdf.numPages}}finally{await pdf.destroy()}
   }else throw Error()
   f.title.value=meta.title||file.name.replace(/\.[^.]+$/,'')
   f.author.value=meta.author||''
   f.pages.value=meta.pages||''
   f.isbn.value=meta.isbn||''
   f.language.value=meta.language||language
   r.hash=key;seen.add(key);r.check()
  }catch{mark(r,'invalid');r.form.querySelector('.editFields').remove()}
 }
 async function processBatch(list,fn,upload){
  busy=true;pause=false;bar.hidden=false;bar.max=list.length;bar.value=0;stop.hidden=!upload;stop.disabled=false;update()
  try{
   for(const r of list){
    if(pause||!root.isConnected||!d.open||owner!==user?.id)break
    await fn(r);storeRow(r);bar.value++;update()
   }
  }finally{busy=false;stop.hidden=true;if(upload)resuming=rows.some(unfinished);update();draftNote()}
 }
 pick.onchange=async()=>{
  const files=Array.from(pick.files);pick.value=''
  if(!files.length)return
  if(rows.length+files.length>50){state.textContent=t('Choose fewer files. Maximum 50 per batch.','Elige menos archivos. Máximo 50 por lote.');return}
  rights.checked=false
  const pending=files.map(add),seen=new Set(rows.map(r=>r.hash).filter(Boolean))
  for(const r of pending)if(r.file.size<=12*1024*1024)storeRow(r)
  await (batchFlight=processBatch(pending,r=>inspect(r,seen),false))
 }
 rights.onchange=update
 stop.onclick=()=>{pause=true;stop.disabled=true}
 send.onclick=async()=>{
  if(send.disabled||busy)return
  await (batchFlight=processBatch(rows.filter(eligible),async r=>{
   mark(r,'sending')
   const body=new FormData()
   for(const name of ['title','author','pages','isbn','language'])body.set(name,r.form.elements[name].value)
   body.set('file',r.file);body.set('rights','yes')
   try{
    const {data,error}=await client.functions.invoke('catalogue-upload',{body})
    if(!error&&data?.id)mark(r,'sent')
    else if(error?.context?.status===409)mark(r,'duplicate')
    else{mark(r,'failed');if([401,403,429,502,503].includes(error?.context?.status))pause=true}
   }catch{mark(r,'failed');pause=true}
   if(['duplicate','sent'].includes(r.status))r.form.querySelector('.editFields').remove()
  },true))
  if(d.open&&root.isConnected)d.scrollTop=0
 }
 restoreBatch()
}
