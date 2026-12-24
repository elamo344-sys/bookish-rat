
'use strict'
const deskDB=new Promise((ok,fail)=>{
 const req=indexedDB.open('InkReader'+(user?':'+user.id:''),1)
 req.onupgradeneeded=()=>req.result.createObjectStore('files',{keyPath:'id'})
 req.onerror=()=>fail(req.error)
 req.onsuccess=()=>ok(req.result)
})
async function disk(op,argument){
 const db=await deskDB
 return new Promise((ok,fail)=>{
 const tx=db.transaction('files',op==='getAll'||op==='get'?'readonly':'readwrite')
 const store=tx.objectStore('files'),req=argument===undefined?store[op]():store[op](argument)
 tx.oncomplete=()=>ok(req.result)
 tx.onabort=()=>fail(tx.error)
 })
}
const positionKey=id=>'bookmark-'+(user?user.id+':':'')+id
const loc=id=>JSON.parse(localStorage.getItem(positionKey(id))||'{"index":0,"offset":0,"percent":0,"marks":[],"notes":[]}')
const remember=(id,p)=>localStorage.setItem(positionKey(id),JSON.stringify(p))
const clock=t=>[Math.floor(t/3600),Math.floor(t/60)%60,Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
const allowed=['epub','pdf','txt','mp3','m4b','m4a','ogg','wav']
const isAudio=b=>!['pdf','epub','txt'].includes(b.kind)
let current=null,readingFont=Number(localStorage.getItem('iw-size'))||20
function bookplate(b){
 const t=b.id==='sample'
 return `<span class="plate ${t?'story':''}">${t?'<img src="assets/etching.png" alt="">':ico(isAudio(b)?5:1)}<small>${esc(b.kind)}</small></span>`
}
function deskRow(b){
 const lib=linked(b.id);if(lib)b={...b,title:lib.title,author:lib.author}
 let p=loc(b.id)
 return `<article class="localBook">${bookplate(b)}<div><button class="openTitle" onclick="openLocal('${b.id}')">${esc(b.title)}</button><div class="by">${esc(b.author||'Personal copy')}</div>${meter(p.percent,100)}<button class="link" onclick="openLocal('${b.id}')">${p.percent===100?'Finished':p.started?'Resume':isAudio(b)?'Listen':'Read'}${p.started?' · '+(isAudio(b)?clock(p.offset):p.percent+'%'):''}</button> <button class="link detailsLink" onclick="libraryFromFile('${b.id}')">${lib?'Library details':'Link to library'}</button></div><button class="icon" aria-label="Manage ${esc(b.title)}" onclick="manageLocal('${b.id}')">${ico(9)}</button></article>`
}
function refreshShelf(){if(tab==="Reader")renderDesk();else syncLocalUI()}
async function renderDesk(){
 const el=$('#readingDesk');if(!el)return
 el.innerHTML=`<div class="mast"><div><small>On this device</small><h1>The <i>reader</i></h1></div><img class="etch" src="assets/etching.png" alt=""></div>
 <button class="action import" onclick="document.getElementById('pickBook').click()">${ico(10)} Import a book or audiobook</button>
 <input hidden id="pickBook" type="file" accept="${allowed.map(x=>'.'+x).join(',')}" onchange="if(this.files[0])importLocal(this.files[0])">
 <p class="fine">EPUB, PDF, TXT, MP3, M4B, M4A, OGG or WAV · DRM-free</p><p id="fileStatus" role="status"></p><div id="deviceList"></div>`
 try{
 let items=await disk('getAll');items.sort((a,b)=>(loc(b.id).time||b.added)-(loc(a.id).time||a.added))
 const sample=items.some(b=>b.id==='sample')
 el.querySelector('#deviceList').innerHTML=`${items.length?`<section class="section"><h2>On my shelf</h2>${items.map(deskRow).join('')}</section>`:''}
 ${sample?'':`<section class="section"><small>Free short story · 3 chapters</small><div class="localBook">${bookplate({id:'sample',kind:'epub'})}<div><h2>Thursday, If Fine</h2><p class="by">Ink &amp; Whiskers</p><button class="link" id="sampleButton" onclick="downloadSample()">Download &amp; review</button></div></div><p>A book arrives at a button shop, sixty years after the library closed. The borrower is waiting under the floorboards.</p></section>`}
 <section class="section sources"><h2>Find more to read</h2><p class="fine">Download a permitted edition from a catalogue, then import it above.</p><a href="https://en.wikisource.org/wiki/Category:Ready_for_export" target="_blank" rel="noopener noreferrer">Wikisource ↗</a> · <a href="https://standardebooks.org/ebooks" target="_blank" rel="noopener noreferrer">Standard Ebooks ↗</a></section>
 <p class="fine">Files and reading positions stay in this browser on this device. Clearing site data removes them. Keep a separate copy of your originals.</p>`
 }catch{el.querySelector('#fileStatus').textContent='Local storage is unavailable. Try a regular browser window.'}
}
function reportIssue(e){const t=e.name==='QuotaExceededError'?'Storage is full. Free up some space first.':e.message||'Unable to open this file.';if($('#fileStatus'))$('#fileStatus').textContent=t;else notice(t)}
async function downloadSample(){
 const btn=$('#sampleButton');btn.disabled=true;btn.textContent='Saving…'
 try{const r=await fetch('./sample.epub');if(!r.ok)throw Error('Book unavailable. Please reconnect.');await importLocal(new File([await r.blob()],'Thursday.epub'),'sample')}
 catch(e){reportIssue(e)}finally{btn.disabled=false;btn.textContent='Download & review'}
}
async function importLocal(file,id=crypto.randomUUID()){
 const status=$('#fileStatus');status.textContent='Opening file…'
 try{
 const kind=file.name.split('.').pop().toLowerCase()
 if(!allowed.includes(kind)||!file.size)throw Error('Select a supported, non-empty book file.')
 if(['txt','pdf','epub'].includes(kind)&&file.size>100*1024*1024)throw Error('Please use a book under 100 MB in this preview.')
 const items=await disk('getAll')
 const existing=items.find(b=>b.id===id||b.file.name===file.name&&b.file.size===file.size&&b.file.lastModified===file.lastModified)
 if(existing){status.textContent='Already on your shelf.';return linked(existing.id)?openLocal(existing.id):reviewImport(existing,true)}
 const b={id,kind,file,title:file.name.replace(/\.[^.]+$/,''),author:'',added:Date.now()}
 if(kind==='epub'){let parsed=await parseEPUB(file);b.title=parsed.title||b.title;b.author=parsed.author||"";b.genre=parsed.genre;b.isbn=parsed.isbn;b.pages=parsed.pages}
 if(kind==='pdf'){let pdf=await loadPDF(b);b.pages=pdf.numPages;try{const info=(await pdf.getMetadata()).info;b.title=info.Title||b.title;b.author=info.Author||''}catch{}await pdf.destroy()}
 if(kind==='mp3')await audioTags(b)
 status.textContent=''
 reviewImport(b)
 }catch(e){reportIssue(e)}
 finally{if($('#pickBook'))$('#pickBook').value=''}
}
async function manageLocal(id){
 const b=await disk('get',id);if(!b)return
 modal('Book settings',`<p class="fine">${b.kind.toUpperCase()} · ${Math.max(.01,b.file.size/1048576).toFixed(2)} MB on this device</p><form><label>Title<input required name="title" value="${esc(b.title)}"></label><label>Author<input name="author" value="${esc(b.author)}"></label><button class="action">Save details</button></form><button class="danger" id="dropLocal">Remove downloaded copy</button>`)
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();Object.assign(b,Object.fromEntries(new FormData(e.target)));await disk('put',b);const lib=linked(id);if(lib&&!await save({...lib,title:b.title,author:b.author}))returnd.close();refreshShelf()}
 $('#dropLocal').onclick=()=>{modal('Remove local copy?',`<p>This removes ${esc(b.title)}, its position, bookmarks and saved passages in this preview. The original file stays untouched.</p><button class="danger" id="yesDrop">Remove from this device</button>`);$('#yesDrop').onclick=async()=>{await disk('delete',id);unlinkFile(id);localStorage.removeItem(positionKey(id));d.close();refreshShelf()}}
}
async function loadPDF(b){
 const lib=await import('./pdf.min.mjs')
 lib.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs'
 return lib.getDocument({data:new Uint8Array(await b.file.arrayBuffer()),isEvalSupported:false,enableXfa:false}).promise
}
function parseXML(s){
 if(/<!ENTITY/i.test(s))throw Error('Unsupported document markup.')
 const xml=new DOMParser().parseFromString(s,'application/xml')
 if(xml.querySelector('parsererror'))throw Error('Unable to parse this EPUB. Use an unprotected EPUB with valid XHTML.')
 return xml
}
async function parseEPUB(file){
 let total=0
 const files=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:x=>{
 if(!/\.(xml|opf|xhtml|html|htm)$/i.test(x.name))return false
 total+=x.originalSize;if(total>33554432||x.originalSize>8388608)throw Error('This edition is too large to unpack safely.')
 return true
 }})
 const get=p=>{if(!files[p])throw Error('Missing EPUB content. Try another edition.');return parseXML(new TextDecoder().decode(files[p]))}
 const root=get('META-INF/container.xml').querySelector('rootfile')?.getAttribute('full-path')
 const pkg=get(root),parts=new Map([...pkg.querySelectorAll('manifest item')].map(e=>[e.id,e.getAttribute('href')]))
 const title=pkg.getElementsByTagNameNS('*','title')[0]?.textContent,author=pkg.getElementsByTagNameNS('*','creator')[0]?.textContent
 const chapters=[]
 for(const ref of pkg.querySelectorAll('spine itemref')){
 const path=parts.get(ref.getAttribute('idref'));if(!path||ref.getAttribute('linear')==='no')continue
 const name=decodeURIComponent(new URL(path,'https://reader.invalid/'+root).pathname.slice(1))
 if(!files[name])continue
 const xml=get(name),body=xml.querySelector('body');if(!body)continue
 body.querySelectorAll('script,style,svg,iframe,object,nav,form').forEach(n=>n.remove())
 const head=body.querySelector('h1,h2,h3')
 let heading=head?.textContent.trim()||xml.querySelector('title')?.textContent.trim()||'Section '+(chapters.length+1)
 head?.remove()
 const paras=[...body.querySelectorAll('p,h1,h2,h3,h4,li,pre,figcaption,dt,dd')].filter(n=>!n.querySelector('p,li')).map(n=>n.textContent.trim()).filter(Boolean)
 if(!paras.length&&body.textContent.trim())paras.push(body.textContent.trim())
 if(paras.length)chapters.push({heading,paras})
 }
 if(!chapters.length)throw Error('No readable text found. Image-only or protected EPUBs are unsupported.')
 const genre=pkg.getElementsByTagNameNS('*','subject')[0]?.textContent||''
 const isbn=[...pkg.getElementsByTagNameNS('*','identifier')].map(e=>e.textContent.replace(/^urn:isbn:/i,'').replace(/[- ]/g,'')).find(s=>/^(?:97[89]\d{10}|\d{9}[0-9X])$/i.test(s))||''
 const declaredPages=[...pkg.querySelectorAll('metadata meta')].find(meta=>/(?:^|:)numberOfPages$/i.test(meta.getAttribute('property')||meta.getAttribute('name')||''))
 const pages=validPageCount(declaredPages?.getAttribute('content')||declaredPages?.textContent)
 return {title,author,chapters,genre,isbn,pages}
}


const pane=document.createElement('section')
pane.id='readerPane';pane.hidden=true;document.body.append(pane)
function record(){
 const x=current;if(!x||!x.ready)return
 const p=x.p,view=$('#leaf')
 if(x.audio){
 if(!isFinite(x.audio.duration))return
 p.offset=x.audio.currentTime;p.percent=Math.floor(100*p.offset/x.audio.duration)
 }else{
 const fraction=view.scrollTop/Math.max(1,view.scrollHeight-view.clientHeight)
 p.offset=fraction
 p.percent=Math.floor(100*(p.index+fraction)/x.count)
 if(p.index===x.count-1&&fraction>.997)p.percent=100
 }
 p.time=Date.now();p.started=true;remember(x.b.id,p)
 $('#readPercent').textContent=p.percent+'%'
}
async function closeLocal(){
 const x=current;if(!x)return
 record();current=null;syncProgress(x.b.id)
 if(x.audio){x.audio.pause();URL.revokeObjectURL(x.url)}
 if(x.pdf)x.pdf.destroy()
 d.close();pane.classList.remove('hasRail');pane.replaceChildren();pane.hidden=true;document.body.classList.remove('inReader')
 if(tab==='Reader')await renderDesk();else render()
}
async function openLocal(id){
 try{
 const b=await disk('get',id);if(!b){notice('Copy unavailable on this device');return}
 const lib=linked(id);if(lib){b.title=lib.title;b.author=lib.author}
 const x={b,p:loc(id),ready:false,turn:0};current=x
 document.body.classList.add('inReader');pane.hidden=false
 pane.innerHTML=`<div class="readHead"><button aria-label="Close reader" onclick="closeLocal()">‹ Shelf</button><span>${esc(b.title)}</span><button aria-label="Bookmarks and passages" onclick="marks()">${ico(16)}</button></div><div id="leaf" tabindex="0">Loading…</div><div id="readFoot"></div>`
 const body=$('#leaf'),foot=$('#readFoot')
 if(isAudio(b)){
 body.innerHTML=`<div class="listen">${bookplate(b)}<h2>${esc(b.title)}</h2><p>${esc(b.author)}</p><audio controls preload="metadata"></audio><div class="line"><button onclick="skip(-15)">−15 sec</button><select aria-label="Speed" onchange="current.audio.playbackRate=Number(this.value)">${[.75,1,1.25,1.5,1.75,2].map(n=>`<option value="${n}" ${n===1?'selected':''}>${n}×</option>`).join('')}</select><button onclick="skip(15)">+15 sec</button></div></div>`
 foot.innerHTML='<div class="line">Listening progress <span id="readPercent">—</span></div>'
 const a=x.audio=body.querySelector('audio')
 a.onloadedmetadata=()=>{if(current!==x)return;a.currentTime=x.p.offset;x.ready=true;record()}
 a.ontimeupdate=()=>{if(current===x)record()}
 a.onerror=()=>{if(current===x)foot.textContent='Audio unsupported by this browser. Try a DRM-free MP3.'}
 x.url=URL.createObjectURL(b.file.slice(0,b.file.size,({mp3:'audio/mpeg',m4b:'audio/mp4',m4a:'audio/mp4',ogg:'audio/ogg',wav:'audio/wav'})[b.kind]));a.src=x.url
 return
 }
 if(b.kind==='pdf'){x.pdf=await loadPDF(b);x.count=x.pdf.numPages}
 else{
 if(b.kind==='epub')x.chapters=(await parseEPUB(b.file)).chapters
 else{
 const text=await b.file.text()
 x.chapters=(text.match(/[\s\S]{1,14000}(?:\s|$)/g)||[text]).map((v,i)=>({heading:'Part '+(i+1),paras:v.split(/\n\s*\n/)}))
 }
 x.count=x.chapters.length
 }
 if(current!==x)return
 foot.innerHTML=`<div class="line"><button id="prev" onclick="turnPage(-1)">‹ Prev</button><button onclick="contents()" id="chapterNo"></button><span id="readPercent"></span><button id="next" onclick="turnPage(1)">Next ›</button></div><div class="line controls"><button onclick="adjust(-1)" aria-label="Smaller">A−</button><button onclick="adjust(1)" aria-label="Larger">A+</button>${x.pdf?'':'<button onclick="readingStyle()">Font</button><button onmousedown="event.preventDefault()" onclick="passage()">Quote</button>'}<button onclick="markHere()">Bookmark</button></div>`
 body.onscroll=()=>{if(current===x)record()}
 if(x.chapters)chapterRail(x);await displayPage(x.p.index,x.p.offset)
 }catch(e){await closeLocal();reportIssue(e)}
}
function skip(s){const a=current.audio;if(isFinite(a.duration))a.currentTime=Math.max(0,Math.min(a.duration,a.currentTime+s))}
async function displayPage(index,offset=0){
 const x=current;if(!x)return
 if(x.audio){x.audio.currentTime=offset;return}
 const turn=++x.turn;x.ready=false
 const el=$('#leaf');x.p.index=Math.max(0,Math.min(x.count-1,index))
 const i=x.p.index;selectChapter(i)
 $('#chapterNo').textContent=(x.pdf?'Page ':'§ ')+(i+1)+' / '+x.count
 $('#prev').disabled=i===0;$('#next').disabled=i===x.count-1
 if(x.pdf){
 const page=await x.pdf.getPage(i+1);if(x!==current||turn!==x.turn)return
 const canvas=document.createElement('canvas'),w=(el.clientWidth-18)*readingFont/20
 const vp=page.getViewport({scale:Math.min(3,w*2/page.getViewport({scale:1}).width)})
 canvas.width=vp.width;canvas.height=vp.height;canvas.style.width=w+'px'
 await page.render({canvasContext:canvas.getContext('2d'),viewport:vp}).promise
 if(x!==current||turn!==x.turn)return
 el.replaceChildren(canvas)
 }else{
 const c=x.chapters[i]
 el.innerHTML=`<article class="prose" style="font-size:${readingFont}px"><small>${esc(x.b.title)} · ${i+1}</small><h2>${esc(c.heading)}</h2>${c.paras.map(t=>`<p>${esc(t)}</p>`).join('')}<div class="endMark">❦</div>${i===x.count-1?'<button class="link" onclick="finishBook()">Mark finished</button>':''}</article>`
 }
 if(!x.pdf){const t=el.querySelector('.prose');t.style.fontFamily=({'Sans serif':'system-ui',Monospace:'monospace'})[localStorage.getItem('iw-face')]||'var(--serif)';t.style.paddingInline=({Narrow:'4%',Wide:'12%'})[localStorage.getItem('iw-margin')]||'7%'}el.scrollTop=offset*Math.max(0,el.scrollHeight-el.clientHeight);el.scrollLeft=0;x.ready=true;record()
}
function finishBook(){const x=current;closeLocal();x.p.percent=100;remember(x.b.id,x.p);syncProgress(x.b.id);refreshShelf()}
function turnPage(dir){if(current.ready)displayPage(current.p.index+dir)}
function adjust(dir){readingFont=Math.max(15,Math.min(32,readingFont+dir*2));localStorage.setItem('iw-size',readingFont);displayPage(current.p.index,current.p.offset)}
function contents(){
 const x=current
 modal(x.pdf?'Go to page':'Contents',x.pdf?`<form><label>Page<input type="number" min="1" max="${x.count}" value="${x.p.index+1}" required></label><button class="action">Go</button></form>`:x.chapters.map((c,i)=>`<button class="menu" onclick="editor.close();displayPage(${i})">${i+1}. ${esc(c.heading)}</button>`).join(''))
 if(x.pdf)d.querySelector('form').onsubmit=e=>{e.preventDefault();d.close();displayPage(+d.querySelector('input').value-1)}
}
function markHere(text){
 if(!current?.ready)return
 record();const {p,b,audio,chapters}=current
 const title=audio?clock(p.offset):chapters?chapters[p.index].heading:'Page '+(p.index+1)
 const label=typeof text==='string'?text:title
 if(!p.marks.some(v=>v.label===label&&v.index===p.index&&Math.abs(v.offset-p.offset)<.001))p.marks.push({index:p.index,offset:p.offset,label,passage:typeof text==='string'})
 remember(b.id,p);notice(typeof text==='string'?'Passage saved':'Bookmark saved')
}
function marks(){
 const arr=current.p.marks
 modal('Bookmarks & passages',`<button class="link" onclick="editor.close();markHere()">Bookmark this position</button>`+arr.map((v,i)=>`<div class="entry"><button style="flex:1" onclick="editor.close();displayPage(${v.index},${v.offset})">${esc(v.label)}</button><button class="icon" aria-label="Remove bookmark" onclick="eraseMark(${i})">${ico(12)}</button></div>`).join(''))
}
function eraseMark(i){current.p.marks.splice(i,1);remember(current.b.id,current.p);marks()}
function passage(){
 const s=getSelection()
 if(!s.toString().trim()||!$('#leaf').contains(s.anchorNode)||!$('#leaf').contains(s.focusNode)){notice('Select some text in the book first.');return}
 if(s.toString().length>1500){notice('Select a shorter passage.');return}
 markHere(s.toString().trim());s.removeAllRanges()
}
window.addEventListener('pagehide',record)
document.addEventListener('visibilitychange',()=>{if(document.hidden)record()})
window.addEventListener('popstate',()=>{if(current)closeLocal()})
document.addEventListener('keydown',e=>{if(!current||d.open)return;if(e.key==='Escape')closeLocal();else if(!current.audio&&['ArrowLeft','ArrowRight'].includes(e.key))turnPage(e.key==='ArrowRight'?1:-1)})
if(tab==='Reader')renderDesk()
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})


async function syncLocalUI(){
 const active=tab
 if(!['Home','Quotes','Library'].includes(active))return
 const items=await disk('getAll')
 if(active!==tab)return
 document.querySelectorAll('.linkedReader').forEach(el=>el.remove())
 const recent=items.filter(b=>loc(b.id).started&&loc(b.id).percent<100).sort((a,b)=>loc(b.id).time-loc(a.id).time)
 const box=document.createElement('section');box.className='linkedReader'
 if(active==='Home'||active==='Library'){
 const b=recent[0];if(!b)return
 box.innerHTML=`<div class="line"><small>Continue ${isAudio(b)?'listening':'reading'}</small><button class="link" onclick="go('Reader')">Device shelf</button></div>`+deskRow(b)
 const anchor=m.querySelector(active==='Home'?'.mast':'.readerLink');anchor?.after(box)
 }else{
 let texts=[]
 for(const b of items)loc(b.id).marks.forEach(v=>{
 if(v.passage&&fold(v.label+' '+b.title+' '+b.author).includes(fold(query)))texts.push(`<article class="quote"><small>From the reader</small><blockquote>${esc(v.label)}</blockquote><button class="link" onclick="openPassage('${b.id}',${v.index},${v.offset})">${esc(b.title)}</button></article>`)
 })
 if(texts.length&&!onlyStars){box.innerHTML=texts.join('');$('#quotes').before(box);if(!$('#quotes').querySelector('.quote'))$('#quotes').innerHTML=''}
 }
}
async function openPassage(id,index,offset){await openLocal(id);if(current)displayPage(index,offset)}
function readingStyle(){
 modal('Typesetting',`<label>Typeface<select id="typeface">${choices(['Serif','Sans serif','Monospace'],localStorage.getItem('iw-face')||'Serif')}</select></label><label>Margins<select id="space">${choices(['Narrow','Standard','Wide'],localStorage.getItem('iw-margin')||'Standard')}</select></label><button class="action" id="setType">Apply</button>`)
 $('#setType').onclick=()=>{localStorage.setItem('iw-face',$('#typeface').value);localStorage.setItem('iw-margin',$('#space').value);d.close();displayPage(current.p.index,current.p.offset)}
}
syncLocalUI()




function chapterRail(x){
 const aside=document.createElement('aside')
 aside.className='chapterRail'
 aside.setAttribute('aria-label','Book contents')
 aside.innerHTML='<small>Contents</small><h3>'+esc(x.b.title)+'</h3>'
 x.chapters.forEach((c,i)=>{
  const button=document.createElement('button')
  button.textContent=(i+1)+'. '+c.heading
  button.onclick=()=>displayPage(i)
  aside.append(button)
 })
 pane.classList.add('hasRail')
 pane.append(aside)
}
function selectChapter(i){
 const rail=pane.querySelector('.chapterRail')
 if(!rail)return
 rail.querySelector('[aria-current]')?.removeAttribute('aria-current')
 const active=rail.querySelectorAll('button')[i]
 active.setAttribute('aria-current','location')
 if(active.offsetTop<rail.scrollTop||active.offsetTop+active.offsetHeight>rail.scrollTop+rail.clientHeight)rail.scrollTop=active.offsetTop-70
}
let shelfTimer
window.addEventListener('storage',e=>{
 if(!e.key?.startsWith('bookmark-'))return
 clearTimeout(shelfTimer)
 shelfTimer=setTimeout(()=>{
   if(current||d.open)return
   if(tab==='Reader'){
     const list=$('#deviceList')
     if(list)disk('getAll').then(items=>{
       if(current||d.open||!list.isConnected)return
       const shelf=list.querySelector('.localBook')?.parentElement
       if(shelf?.querySelector('.openTitle')&&items.length){
         shelf.querySelectorAll('.localBook').forEach(node=>node.remove())
         shelf.insertAdjacentHTML('beforeend',items.map(deskRow).join(''))
       }else if(!$('#fileStatus')?.textContent)renderDesk()
     })
   }else syncLocalUI()
 },500)
})


function linked(id){return books.find(b=>b.files?.some(f=>f.id===id))}
function unlinkFile(id){
 const b=linked(id)
 if(!b)return
 b.files=b.files.filter(f=>f.id!==id)
 persist()
}
async function syncProgress(id){
 const link=linked(id),p=loc(id)
 if(!link||!p.started)return
 const b={...link}
 if(p.percent===100)b.status='Read'
 else if(b.status!=='Read')b.status='Reading'
 if(+b.pages&&b.status!=='Read')b.progress=Math.floor(b.pages*p.percent/100)
 else if(+b.pages)b.progress=+b.pages
 if(await save(b)&&!current&&!d.open)render()
}
function fileButtons(b){
 return (b.files||[]).map(f=>{
 const audio=isAudio(f),p=loc(f.id)
 return `<button class="action linkedAction" onclick="editor.close();openLocal('${f.id}')">${audio?'Listen':'Read'} ${esc(f.kind.toUpperCase())} ${p.started?'· '+p.percent+'%':''}</button>`
 }).join('')
}
async function libraryFromFile(id){
 const b=linked(id)
 if(b)details(b.id)
 else{const file=await disk('get',id);if(file)reviewImport(file,true)}
}
async function audioTags(b){
 const a=new Uint8Array(await b.file.slice(0,1048576).arrayBuffer())
 if(String.fromCharCode(...a.slice(0,3))!=='ID3'||![3,4].includes(a[3]))return
 for(let i=10;i+10<a.length;){
 const tag=String.fromCharCode(...a.slice(i,i+4)),length=a.slice(i+4,i+8).reduce((v,n)=>v*(a[3]===4?128:256)+n,0)
 if(!length||i+10+length>a.length)break
 const k={TIT2:'title',TPE1:'author',TCON:'genre'}[tag]
 if(k){
 const enc=['windows-1252','utf-16le','utf-16be','utf-8'][a[i+10]]
 if(enc){const val=new TextDecoder(enc).decode(a.slice(i+11,i+10+length)).replace(/\0/g,'').trim();if(val)b[k]=val}
 }
 i+=10+length
 }
}
function reviewImport(b,already=false){
 const audio=isAudio(b)
 const field=(k,label,attrs='')=>`<label>${label}<input name="${k}" value="${esc(b[k]||'')}" ${attrs}></label>`
 modal('Review book details',`<form id="reviewFile">
 <small>${esc(b.kind)} · ${formatFileSize(b.file.size)} · Local copy</small>
 ${field('title','Title','required maxlength="250"')}
 ${field('author','Author','placeholder="Unknown author"')}
 ${field('isbn','ISBN','placeholder="Optional"')}
 <div class="line"><button type="button" class="link" id="lookUp">Find missing details</button><a id="googleBooks" target="_blank" rel="noopener noreferrer">Google Books ↗</a></div>
 <p class="fine">Look up the ISBN or title and author on Open Library. Only the search terms are shared.</p>
 <div id="bookMatches" role="status"></div>
 <div class="pair">${field('genre','Genre','placeholder="Optional" list="importGenres"')}${audio?'':field('pages','Pages','type="number" min="1" placeholder="Optional"')}</div>
 ${field('shelf','Bookshelf','placeholder="Optional" list="availableShelves"')}
 <datalist id="importGenres">${choices(genreNames())}</datalist><datalist id="availableShelves">${choices([...new Set(books.map(x=>x.shelf).filter(Boolean))])}</datalist>
 ${field('cover','Cover URL','type="url" pattern="https://.+" placeholder="https://…"')}
 <div class="sticky"><div id="linkInfo" class="fine"></div><button type="submit">Add to library</button></div></form>`)
 const form=$('#reviewFile'),button=form.querySelector('button[type=submit]'),fields=form.elements
 const values=()=>Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]))
 const find=v=>books.find(t=>v.isbn&&t.isbn&&v.isbn.replace(/[- ]/g,'')===t.isbn.replace(/[- ]/g,'')||sameBook(t,v))
 const update=()=>{
 const v=values(),same=find(v)
 $('#googleBooks').href='https://www.google.com/search?tbm=bks&q='+encodeURIComponent(v.isbn||[v.title,v.author].join(' '))
 $('#linkInfo').textContent=same?'Link to “'+same.title+'” and keep its existing notes and ratings.':''
 button.textContent=same?'Link to existing book':'Add to library'
 }
 form.oninput=update;update()
 $('#lookUp').onclick=()=>lookupEdition(form,values(),update)
 form.onsubmit=async e=>{
 e.preventDefault()
 const v=values()
 if(!v.title){fields.namedItem('title').focus();return}
 button.disabled=true
 const same=find(v),entry=same?{...same}:{id:crypto.randomUUID(),status:'Want to read',rating:0,progress:0,quotes:'',review:''}
 for(const [k,val] of Object.entries(v))if(val&&!entry[k])entry[k]=val
 entry.files=[...(entry.files||[]).filter(f=>f.id!==b.id),{id:b.id,kind:b.kind}]
 try{
 await disk('put',{...b,...v,title:entry.title,author:entry.author||''})
 if(!await save(entry)){if(!already)await disk("delete",b.id);button.disabled=false;return}
 if(loc(b.id).started)syncProgress(b.id)
 if(form.isConnected&&d.open){d.close();render();details(entry.id)}
 else render()
 }catch(err){
 if(!already)await disk('delete',b.id).catch(()=>{})
 form.querySelector('#linkInfo').textContent='Could not save this copy. Check device storage.'
 button.disabled=false
 }
 }
}
async function lookupEdition(form,v,update){
 const out=form.querySelector('#bookMatches'),btn=form.querySelector('#lookUp')
 const term=v.isbn||[v.title,v.author].join(' ').trim()
 if(!term){out.textContent='Enter a title or ISBN first.';return}
 btn.disabled=true;out.textContent='Checking Open Library…'
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000)
 try{
 const r=await fetch('https://openlibrary.org/search.json?limit=5&fields=title,author_name,cover_i,number_of_pages_median,subject,first_publish_year&q='+encodeURIComponent(term),{signal:controller.signal})
 if(!r.ok)throw Error()
 const matches=(await r.json()).docs
 out.textContent=matches.length?'Select a match to fill blank fields. Page counts are estimates.':'No matches. Try a shorter title or add details manually.'
 for(const x of matches){
 const choice=document.createElement('button');choice.type='button';choice.className='entry'
 const author=x.author_name?.join(', ')||'',cover=Number(x.cover_i)?'https://covers.openlibrary.org/b/id/'+Number(x.cover_i)+'-M.jpg':''
 choice.innerHTML=(cover?`<img class="cover" src="${cover}" alt="">`:'')+`<span>${esc(x.title)}<br><span class="fine">${esc(author)} · ${esc(x.first_publish_year||'')}</span></span>${ico(10)}`
 choice.onclick=()=>{
 const metadata={title:x.title,author,cover,pages:x.number_of_pages_median,genre:x.subject?.find(t=>/^(fiction|romance|fantasy|science fiction|poetry|history|biography|mystery|horror|classics|adventure|nonfiction|gothic fiction)$/i.test(t))||x.subject?.[0]}
 const filled=[]
 for(const [k,val] of Object.entries(metadata)){const input=form.elements.namedItem(k);if(input&&!input.value.trim()&&val){input.value=val;filled.push(k)}}
 out.textContent=filled.length?'Filled '+filled.join(', ')+'. Review before saving.':'The matching fields already have values.'
 update()
 }
 out.append(choice)
 }
 }catch{out.textContent='Lookup unavailable. You can still add the book manually.'}
 finally{clearTimeout(timer);btn.disabled=false}
}


function formatFileSize(bytes){
 return bytes<1048576?Math.max(1,Math.round(bytes/1024))+' KB':(bytes/1048576).toFixed(1)+' MB'
}


function validPageCount(value){
 const pages=Number(value)
 return Number.isSafeInteger(pages)&&pages>0?pages:null
}
function configurePageLookup(form,book){
 const clear=form.querySelector('[data-page-clear]')
 const find=form.querySelector('[data-page-find]')
 const output=form.querySelector('.pageMatches')
 const pages=form.elements.namedItem('pages')
 let request
 clear.onclick=()=>{
  request?.abort()
  request=null
  find.disabled=false
  pages.value=''
  output.textContent='Total pages is blank. Save to keep the count unknown.'
 }
 find.onclick=async()=>{
  request?.abort()
  const controller=request=new AbortController()
  find.disabled=true
  output.textContent='Looking for a page count…'
  const timeout=setTimeout(()=>controller.abort(),12000)
  const active=()=>form.isConnected&&request===controller
  let publisherEditions=[]
  const get=async path=>{
   const response=await fetch('https://openlibrary.org'+path,{signal:controller.signal})
   if(!response.ok)throw Error('Catalogue unavailable')
   return response.json()
  }
  const offer=({count,label,isbn})=>{
   const choice=document.createElement('button')
   choice.type='button'
   choice.className='pageChoice'
   choice.textContent=count+' pages · '+label
   choice.onclick=()=>{
    pages.value=count
    if(isbn)form.elements.namedItem('isbn').value=isbn
    output.textContent=count+' pages selected. Save to apply.'
    const progress=form.elements.namedItem('progress')
    if(+progress.value>count&&form.elements.namedItem('status').value!=='Read'){
     output.textContent+=' Pages read is higher than this count.'
    }
   }
   output.append(choice)
  }
  try{
   for(const file of book.files||[]){
    if(!['pdf','epub'].includes(file.kind))continue
    try{
     const copy=await disk('get',file.id)
     if(!copy)continue
     let count=validPageCount(copy.pages)
     if(!count&&file.kind==='pdf'){
      const pdf=await loadPDF(copy)
      try{count=validPageCount(pdf.numPages)}finally{await pdf.destroy()}
     }
     if(!count&&file.kind==='epub')count=(await parseEPUB(copy.file)).pages
     if(!active())return
     if(count){
      output.replaceChildren()
      offer({count,label:file.kind.toUpperCase()+' on this device'})
      return
     }
    }catch{if(!active())return}
   }
   const title=form.elements.namedItem('title').value.trim()
   const author=form.elements.namedItem('author').value.trim()
   if(!title||!author){
    output.textContent='Enter both the title and author to search Open Library.'
    form.elements.namedItem(title?'author':'title').focus()
    return
   }
   output.textContent='Searching Open Library for “'+title+'” by '+author+'…'
   const isbn=form.elements.namedItem('isbn').value.toUpperCase().replace(/[-\s]/g,'')
   publisherEditions=fold(title)==='dune'&&fold(author)==='frank herbert'?DUNE_PUBLISHER_EDITIONS:[]
   const verified=publisherEditions.find(edition=>edition.isbn===isbn||edition.isbn10===isbn)
   if(verified){
    output.replaceChildren()
    offer(verified)
    return
   }
   if(/^(?:97[89]\d{10}|\d{9}[0-9X])$/i.test(isbn)){
    const edition=await get('/isbn/'+isbn+'.json').catch(()=>null)
    const count=validPageCount(edition?.number_of_pages)
    if(!active())return
    if(count){
     output.replaceChildren()
     offer({count,label:'ISBN '+isbn})
     return
    }
   }
   const params=new URLSearchParams({title,author,limit:'12',fields:'key,title,author_name,number_of_pages_median'})
   const {docs}=await get('/search.json?'+params)
   if(!active())return
   const normalizeAuthor=name=>fold(name).replace(/[^\p{L}\p{N}\s]/gu,'').split(/\s+/).sort().join(' ')
   const work=docs.find(doc=>fold(doc.title)===fold(title)&&doc.author_name?.some(name=>normalizeAuthor(name)===normalizeAuthor(author)))
   if(!work){
    output.textContent=publisherEditions.length?'Match the ISBN on your copy.':'No exact title and author match. Check the spelling or enter the count manually.'
    publisherEditions.forEach(offer)
    return
   }
   const options=[...publisherEditions]
   if(/^\/works\/OL\d+W$/.test(work.key)){
    const editions=await get(work.key+'/editions.json?limit=50').catch(()=>null)
    if(!active())return
    for(const edition of editions?.entries||[]){
     const count=validPageCount(edition.number_of_pages)
     if(!count||fold(edition.title)!==fold(work.title))continue
     const languages=edition.languages||[]
     if(languages.length&&!languages.some(lang=>lang.key==='/languages/eng')&&publisherEditions.length)continue
     if(publisherEditions.some(verified=>edition.isbn_13?.includes(verified.isbn)||edition.isbn_10?.includes(verified.isbn10)))continue
     const label=[edition.title||work.title,edition.publishers?.[0],edition.publish_date,edition.isbn_13?.[0]?'ISBN '+edition.isbn_13[0]:''].filter(Boolean).join(' · ')
     if(!options.some(option=>option.count===count&&option.label===label))options.push({count,label})
     if(options.length===5)break
    }
   }
   const estimate=validPageCount(work.number_of_pages_median)
   if(!options.length&&estimate)options.push({count:estimate,label:(work.title||title)+' · estimated across editions'})
   output.textContent=options.length?'“'+work.title+'” by '+author+'. Match the ISBN on your copy.':'Open Library has no page count for this match. You can leave it blank.'
   options.forEach(offer)
  }catch{
   if(active()){
    output.textContent=publisherEditions.length?'Online lookup is unavailable. These counts come from the publisher.':'Page lookup is unavailable. Try again or enter a count manually.'
    publisherEditions.forEach(offer)
   }
  }finally{
   clearTimeout(timeout)
   if(active())find.disabled=false
  }
 }
}



const DUNE_PUBLISHER_EDITIONS=[
 {isbn:'9780441013593',isbn10:'0441013597',count:704,label:'Ace trade paperback · 2005 · ISBN 9780441013593 · Publisher listing'},
 {isbn:'9780441172719',isbn10:'0441172717',count:896,label:'Ace mass market paperback · 1990 · ISBN 9780441172719 · Publisher listing'}
]


