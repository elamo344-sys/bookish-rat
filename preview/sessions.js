(() => {
 const MAX_SECONDS=2147483647
 const MAX_MINUTES=Math.floor(MAX_SECONDS/60)
 const storageKey=account=>`iw-reading-session:${account}`
 const autoKey=account=>`iw-auto-sessions:${account}`
 const readDraft=account=>JSON.parse(localStorage.getItem(storageKey(account)))||{}
 const cloud=()=>window.IWSessionCloud
 let activePanel
 let activeAuto=null,autoTicker,autoFlushing=false
 const tabId=(()=>{try{const id=sessionStorage.getItem('iw-auto-session-tab')||crypto.randomUUID();sessionStorage.setItem('iw-auto-session-tab',id);return id}catch{return crypto.randomUUID()}})()

 function readAuto(account){
  try{const rows=JSON.parse(localStorage.getItem(autoKey(account))||'[]');return Array.isArray(rows)?rows:[]}
  catch{return []}
 }
 function updateAuto(account,change){
  const update=()=>{
   const rows=readAuto(account)
   const result=change(rows)
   if(rows.length)localStorage.setItem(autoKey(account),JSON.stringify(rows))
   else localStorage.removeItem(autoKey(account))
   return result
  }
  return navigator.locks?.request(autoKey(account),update)??Promise.resolve().then(update)
 }

 async function flushAuto(account){
  if(autoFlushing||!account||cloud()?.accountId()!==account||!navigator.onLine)return
  autoFlushing=true
  try{
   for(;;){
    const row=readAuto(account).find(item=>{
     const seconds=Math.floor(item.elapsedMs/1000)
     return item.closed&&(seconds<15||seconds<=item.savedSeconds)||
      seconds>=(item.savedSeconds||0)+(item.closed?1:60)
    })
    if(!row)break
    const seconds=Math.floor(row.elapsedMs/1000)
    if(seconds<15){await updateAuto(account,rows=>{const index=rows.findIndex(item=>item.id===row.id);if(index>=0&&rows[index].closed&&rows[index].elapsedMs<15000)rows.splice(index,1)});continue}
    try{
     const saved=await cloud().checkpoint({id:row.id,bookId:row.bookId,durationSeconds:seconds,endPage:row.endPage})
     await updateAuto(account,rows=>{
      const current=rows.find(item=>item.id===row.id)
      if(!current)return
      current.savedSeconds=Math.max(current.savedSeconds||0,saved.duration_seconds||seconds)
      if(current.closed&&Math.floor(current.elapsedMs/1000)<=current.savedSeconds)rows.splice(rows.indexOf(current),1)
     })
    }catch{break}
   }
  }finally{autoFlushing=false}
 }

 function autoCounting(state){return !document.hidden&&!document.querySelector('dialog[open]')&&state.isActive()}
 async function autoPulse(force=false){
  const state=activeAuto
  if(!state)return
  const now=performance.now()
  if(!force&&now-state.lastTick<1000)return
  if(state.counting)state.elapsedMs+=Math.min(10000,Math.max(0,now-state.lastTick))
  state.lastTick=now
  state.counting=autoCounting(state)
  state.endPage=Math.max(state.endPage,Math.floor(Number(state.getPage())||0))
  if(!force&&state.elapsedMs-state.lastPersist<15000&&state.elapsedMs-state.lastCheckpoint<60000)return
  const elapsedMs=Math.floor(state.elapsedMs),endPage=state.endPage
  state.lastPersist=elapsedMs
  await updateAuto(state.account,rows=>{
   let row=rows.find(item=>item.id===state.id)
   if(!row){row={id:state.id,bookId:state.bookId,elapsedMs:0,endPage:0,savedSeconds:0,tabId,closed:false};rows.push(row)}
   row.elapsedMs=Math.max(row.elapsedMs,elapsedMs)
   row.endPage=Math.max(row.endPage,endPage)
   row.updated=Date.now()
  })
  if(elapsedMs-state.lastCheckpoint>=60000){state.lastCheckpoint=elapsedMs;void flushAuto(state.account)}
 }
 function startAuto(bookId,getPage,isActive){
  const account=cloud()?.accountId()
  if(!account||!bookId)return
  if(activeAuto)void stopAuto()
  activeAuto={id:crypto.randomUUID(),account,bookId,getPage,isActive,elapsedMs:0,endPage:0,lastTick:performance.now(),lastPersist:0,lastCheckpoint:0,counting:false}
  clearInterval(autoTicker)
  autoTicker=setInterval(()=>{void autoPulse()},5000)
  void autoPulse(true)
 }
 async function stopAuto(){
  const state=activeAuto
  if(!state)return
  await autoPulse(true)
  if(activeAuto!==state)return
  activeAuto=null
  clearInterval(autoTicker)
  await updateAuto(state.account,rows=>{const row=rows.find(item=>item.id===state.id);if(row){row.closed=true;row.updated=Date.now()}})
  void flushAuto(state.account)
 }

 function updateDraft(account,change){
  const update=()=>{
   const draft=readDraft(account)
   const result=change(draft)
   if(draft.timer||draft.pending)localStorage.setItem(storageKey(account),JSON.stringify(draft))
   else localStorage.removeItem(storageKey(account))
   return result
  }
  return navigator.locks?.request(storageKey(account),update)??Promise.resolve().then(update)
 }

 function elapsed(timer){
  return timer.elapsedMs+(timer.runningSince===null?0:Math.max(0,Date.now()-timer.runningSince))
 }

 function clock(seconds){
  const parts=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60]
  return parts.map(part=>String(part).padStart(2,'0')).join(':')
 }

 function activeBookId(){
  const account=cloud()?.accountId()
  if(!account)return null
  try{
   const {pending,timer}=readDraft(account)
   return pending?.bookId??timer?.bookId??null
  }catch{return null}
 }

 function open(book){
  const account=cloud()?.accountId()
  if(!account||!book?.id)return
  activePanel?.close()
  modal('Reading sessions',`<div data-session-panel>
   <h3 translate="no">${esc(book.title)}</h3>
   <div data-session-controls></div>
   <p role="status" class="fine" data-session-status></p>
   <section class="section"><h3>Session history</h3><div data-session-history aria-live="polite"></div></section>
  </div>`)
  const dialog=document.getElementById('editor')
  const panel=dialog.querySelector('[data-session-panel]')
  const controls=panel.querySelector('[data-session-controls]')
  const message=panel.querySelector('[data-session-status]')
  const history=panel.querySelector('[data-session-history]')
  const knownPages=Number(book.pages)
  const pageLimit=Number.isFinite(knownPages)&&knownPages>0?Math.min(2147483647,Math.floor(knownPages)):2147483647
  const normalizePage=value=>Math.max(0,Math.min(pageLimit,Math.floor(Number(value)||0)))
  let currentPage=normalizePage(book.progress)
  let busy=false, historyRequest=0

  function isOpen(){return dialog.open&&panel.isConnected&&cloud()?.accountId()===account}

  function pageInput(value){
   return `<label>Ending page<input name="endPage" type="number" min="0" max="${pageLimit}" step="1" value="${value}" required></label>`
  }

  function drawControls(){
   if(!isOpen())return
   const focusedInput=document.activeElement
   const focusedSource=controls.contains(focusedInput)&&focusedInput.closest('form')?.dataset.source
   const previousPages=Object.fromEntries([...controls.querySelectorAll('form')].map(form=>[form.dataset.source,form.elements.endPage.value]))
   const minutes=controls.querySelector('[name=minutes]')?.value??''
   let draft
   try{draft=readDraft(account)}catch{
    controls.replaceChildren()
    message.textContent=tr('Could not access the session draft on this device.')
    return
   }
   const {timer,pending}=draft
   if(pending){
    controls.innerHTML=`<p>An unsaved session needs your attention.</p>
     <p class="fine"><span translate="no">${esc(pending.title)}</span> · ${clock(pending.durationSeconds)} · ${esc(tr(`Page ${pending.endPage}`))}</p>
     <div class="row"><button type="button" class="action" data-session-action="retry">Retry</button>
     <button type="button" data-session-action="discard-pending">Discard unsaved session</button></div>`
   }else{
    const timerControls=!timer?'<button type="button" class="action" data-session-action="start">Start timer</button>'
     :timer.bookId!==book.id?`<p>A timer is already active for another book.</p><p class="fine" translate="no">${esc(timer.title)}</p><button type="button" data-session-action="discard-timer">Discard timer</button>`
     :`<p class="nums" role="timer" data-session-clock>${clock(Math.floor(elapsed(timer)/1000))}</p>
     <div class="row"><button type="button" data-session-action="toggle">${timer.runningSince===null?'Resume timer':'Pause timer'}</button>
     <button type="button" data-session-action="discard-timer">Discard timer</button></div>
     <form data-source="timer">${pageInput(esc(previousPages.timer??currentPage))}<button class="action">Finish session</button></form>`
    controls.innerHTML=`${timerControls}<section class="section"><h3>Log a session manually</h3><form data-source="manual">
     <label>Duration in minutes<input name="minutes" type="number" min="1" max="${MAX_MINUTES}" step="1" value="${esc(minutes)}" required></label>
     ${pageInput(esc(previousPages.manual??currentPage))}<button class="action">Save session</button></form></section>`
   }
   for(const input of controls.querySelectorAll('button,input'))input.disabled=busy
   if(focusedSource)controls.querySelector(`form[data-source="${focusedSource}"]`)?.elements.namedItem(focusedInput.name)?.focus()
  }

  async function loadHistory(){
   const request=++historyRequest
   history.textContent=tr('Loading…')
   try{
    const rows=await cloud().list(book.id)
    if(!isOpen()||request!==historyRequest)return
    if(!rows.length){history.textContent=tr('No reading sessions yet.');return}
    const dateFormat=new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium',timeStyle:'short'})
    const list=document.createElement('ul')
    for(const row of rows){
     const item=document.createElement('li')
     const date=dateFormat.format(new Date(row.logged_at))
     const source=tr(row.source==='manual'?'Manual session':row.source==='auto'?'Automatic session':'Timed session')
     item.textContent=[date,source,clock(row.duration_seconds),tr(`Page ${row.end_page}`)].join(' · ')
     list.append(item)
    }
    history.replaceChildren(list)
   }catch{
    if(isOpen()&&request===historyRequest)history.innerHTML='<p>Could not load session history.</p><button type="button" data-retry-history>Retry</button>'
   }
  }

  async function sendPending(pending){
   if(!pending||!isOpen())return
   const {id,bookId,source,durationSeconds,endPage}=pending
   message.textContent=tr('Saving…')
   try{await cloud().log({id,bookId,source,durationSeconds,endPage})}
   catch{
    message.textContent=tr('Could not save the session. Retry to use the same details.')
    return
   }
   await updateDraft(account,draft=>{if(draft.pending?.id===id)delete draft.pending})
   if(!isOpen())return
   if(bookId===book.id){
    currentPage=normalizePage(lookup(book.id)?.progress??endPage)
    controls.replaceChildren()
    void loadHistory()
   }
   message.textContent=tr('Session saved.')
  }

  async function run(action,focusTarget){
   if(busy||!isOpen())return
   busy=true
   message.textContent=''
   for(const input of controls.querySelectorAll('button,input'))input.disabled=true
   try{await action()}
   catch{message.textContent=tr('Could not access the session draft on this device.')}
   finally{
    busy=false
    drawControls()
    if(isOpen())(controls.querySelector(focusTarget)||controls.querySelector('button'))?.focus()
   }
  }

  controls.addEventListener('click',event=>{
   const action=event.target.closest('button')?.dataset.sessionAction
   if(!action)return
   const focus=action==='start'||action==='toggle'?'[data-session-action="toggle"]':'[data-session-action="start"]'
   void run(async()=>{
    if(action==='retry'){
     await sendPending(readDraft(account).pending)
     return
    }
    await updateDraft(account,draft=>{
     if(action==='discard-pending'){delete draft.pending;return}
     if(draft.pending)return
     if(action==='discard-timer'){delete draft.timer;return}
     if(action==='start'&&!draft.timer){
      draft.timer={id:crypto.randomUUID(),bookId:book.id,title:book.title,elapsedMs:0,runningSince:Date.now()}
     }
     if(action==='toggle'&&draft.timer?.bookId===book.id){
      const timer=draft.timer
      timer.elapsedMs=elapsed(timer)
      timer.runningSince=timer.runningSince===null?Date.now():null
     }
    })
   },focus)
  })

  controls.addEventListener('submit',event=>{
   event.preventDefault()
   const form=event.target
   const source=form.dataset.source
   const endPage=form.elements.endPage.valueAsNumber
   const minutes=form.elements.minutes?.valueAsNumber
   void run(async()=>{
    const pending=await updateDraft(account,draft=>{
     if(draft.pending)return null
     if(source==='timer'&&draft.timer?.bookId!==book.id)return null
     const timer=source==='timer'?draft.timer:null
     const durationSeconds=timer?Math.min(MAX_SECONDS,Math.max(1,Math.floor(elapsed(timer)/1000))):minutes*60
     draft.pending={id:timer?.id??crypto.randomUUID(),bookId:book.id,title:book.title,source,durationSeconds,endPage}
     if(timer)delete draft.timer
     return draft.pending
    })
    await sendPending(pending)
   },'[data-session-action="retry"]')
  })

  history.addEventListener('click',event=>{if(event.target.closest('[data-retry-history]'))void loadHistory()})
  function syncControls(event){
   if(event.key===storageKey(account)&&!busy)drawControls()
  }
  function close(){
   clearInterval(ticker)
   dialog.removeEventListener('close',dialogClosed)
   window.removeEventListener('storage',syncControls)
   if(activePanel?.close===close)activePanel=null
  }
  function dialogClosed(){
   if(dialog.open)return
   const wasSession=panel.isConnected
   close()
   if(wasSession&&(tab==='Home'||bookPageId))render()
  }
  const ticker=setInterval(()=>{
   if(!isOpen()){close();return}
   const output=controls.querySelector('[data-session-clock]')
   if(!output)return
   try{
    const {timer}=readDraft(account)
    if(timer?.bookId===book.id)output.textContent=clock(Math.floor(elapsed(timer)/1000))
   }catch{drawControls()}
  },1000)
  activePanel={close}
  dialog.addEventListener('close',dialogClosed)
  window.addEventListener('storage',syncControls)
  drawControls()
  void loadHistory()
 }

 const account=cloud()?.accountId()
 if(account){
  void updateAuto(account,rows=>{
   const now=Date.now()
   for(const row of rows)if(row.tabId===tabId||now-(row.updated||0)>300000)row.closed=true
  }).then(()=>flushAuto(account)).catch(()=>{})
  setInterval(()=>{void flushAuto(account)},30000)
  window.addEventListener('online',()=>{void flushAuto(account)})
 }
 document.addEventListener('visibilitychange',()=>{void autoPulse(true)})
 window.IWReadingSessions={open,activeBookId,startAuto,stopAuto,autoPulse}
})()
