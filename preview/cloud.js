const friendListeners=new Set()
let friendCache=null,friendRequest=null,friendTimer
'use strict'
const inviteFragment=/^#invite=([a-f0-9-]{36})$/i.exec(location.hash)
if(inviteFragment){
 sessionStorage.setItem('iw-invite',inviteFragment[1])
 history.replaceState(null,'','#Profile')
}
const inviteCode=()=>sessionStorage.getItem('iw-invite')
const inviteText=(en,es)=>language==='es'?es:en
const cfg=window.RAT_CONFIG
const client=window.supabase&&cfg?.url&&cfg?.key?window.supabase.createClient(cfg.url,cfg.key):null
let user=null,cloudBooks=[],accountProfile=null,loadingCloud=false,cloudTimer,revision=0
const check=result=>{if(result.error)throw result.error;return result.data}
const localKey='iw-edition-2'
const defaultTone='Forest'
const lookVersion=2
const storageKey=()=>user?localKey+':'+user.id:localKey
function loadLibrary(){
 const saved=JSON.parse(localStorage.getItem(storageKey())||'null')
 // Garnet was the automatic colour before the bookshelf design, so it moves to the new one once.
 if(saved&&saved.look!==lookVersion){
  if(saved.tone==='Garnet')saved.tone=defaultTone
  saved.look=lookVersion
 }
 if(!user)return saved
 return {tone:defaultTone,look:lookVersion,goal:12,faves:[],...saved,name:accountProfile?.username||'',bio:accountProfile?.bio||'',books:cloudBooks,separateDemoGenres:true}
}
function persistLibrary(state){
 if(!user){localStorage.setItem(localKey,JSON.stringify(state));return}
 const links=Object.fromEntries(state.books.filter(b=>b.files?.length).map(b=>[b.id,b.files]))
 const {goal,tone,faves,look}=state
 localStorage.setItem(storageKey(),JSON.stringify({links,goal,tone,faves,look}))
}
let libraryAsked=0,librarySaved=0
async function fetchLibrary(){
 const id=user.id,asked=++libraryAsked
 // Without a valid session the server answers with no books instead of an error.
 if(check(await client.auth.getSession()).session?.user.id!==id)throw Error('Sync unavailable')
 const rows=check(await client.from('books').select('id,data,quotes').eq('owner',id))
 // A late answer must not replace a newer saved copy.
 if(user?.id===id&&asked>librarySaved){librarySaved=asked;saveOfflineLibrary(rows)}
 return withFiles(rows)
}
function withFiles(rows){
 const links=JSON.parse(localStorage.getItem(storageKey())||'{}').links||{}
 return rows.map(({id,data,quotes})=>({...data,id,quotes:quotes||'',files:links[id]||[]}))
}

// The last synced library stays on the device, so a signed-in reader can open it without a connection.
let offline=false
const offlineKey=id=>'iw-offline-library:'+id
const sessionKey=()=>'sb-'+new URL(cfg.url).hostname.split('.')[0]+'-auth-token'
function saveOfflineLibrary(rows){
 if(!accountProfile)return
 const {username,bio,avatar_path}=accountProfile
 try{localStorage.setItem(offlineKey(user.id),JSON.stringify({profile:{username,bio,avatar_path},rows}))}
 catch{} // A full device keeps the previous copy.
}
function forgetOfflineLibraries(){
 for(const key of Object.keys(localStorage))if(key.startsWith(offlineKey('')))localStorage.removeItem(key)
}
function offlineAccount(){
 try{
  const owner=JSON.parse(localStorage.getItem(sessionKey()))?.user
  const saved=owner?.id&&JSON.parse(localStorage.getItem(offlineKey(owner.id)))
  return saved?.profile&&Array.isArray(saved.rows)?{owner,...saved}:null
 }catch{return null}
}
const connectionFailed=error=>!navigator.onLine||error?.name==='AuthRetryableFetchError'||
 /failed to fetch|load failed|networkerror|network request failed|fetch failed/i.test(error?.message||'')
function scheduleCloud(){
 clearTimeout(cloudTimer)
 cloudTimer=setTimeout(refreshCloud,450)
}
async function refreshCloud(){
 if(!user)return
 if(document.body.classList.contains('inReader'))return
 if(loadingCloud||d.open||document.querySelector('main form:focus-within')||document.querySelector('main input:focus')){scheduleCloud();return}
 const before=revision
 try{
  const [fresh,profile]=await Promise.all([
   fetchLibrary(),
   tab==='Profile'||offline?client.from('profiles').select('username,bio,avatar_path').eq('id',user.id).maybeSingle().then(check):undefined,
  ])
  if(before!==revision||d.open||loadingCloud||document.querySelector('main :focus:is(input,textarea,select)'))return scheduleCloud()
  if(profile!==undefined)accountProfile=profile?await withAvatar(profile):null
  books=data.books=fresh
  if(!['Reader','Friends'].includes(tab)&&!document.body.classList.contains('inReader'))render()
  else renderBookPage()
  if(offline){offline=false;invalidateFriends()}
 }catch{
  if(offline)setTimeout(scheduleCloud,30000)
  else notice(tr('Sync unavailable'))
 }
}
async function writeCloud(entries,deleted){
 if(!user)return true
 if(offline||!navigator.onLine){notice(tr('You’re offline. Connect to save changes.'));scheduleCloud();return false}
 if(!accountProfile){notice(tr('Save your profile first'));return false}
 if(loadingCloud){notice(tr('Saving…'));return false}
 loadingCloud=true;revision++
 try{
  const owner=user.id
  const rows=entries.map(({id,quotes,files,...data})=>({id,owner,data,quotes:quotes||''}))
  const result=deleted?await client.from('books').delete().eq('owner',owner).eq('id',deleted).select('id'):await client.from('books').upsert(rows).select('id')
  if(check(result).length!==(deleted?1:rows.length))throw Error('Sync unavailable')
  return true
 }catch(err){alert(tr('Could not save')+' · '+err.message);return false}
 finally{revision++;loadingCloud=false;scheduleCloud()}
}
async function writeReaderProgress(bookId,position){
 if(!user||!accountProfile)return true
 if(loadingCloud)return false
 const owner=user.id
 const table=()=>client.from('books')
 loadingCloud=true;revision++
 try{
  const row=check(await table().select('data').eq('id',bookId).eq('owner',owner).maybeSingle())
  if(!row)return true
  const changes=readerProgressUpdate(row.data,position)
  if(changes){
   // Compare the version we read so concurrent edits and session logs keep their fields.
   const saved=check(await table().update({data:{...row.data,...changes}})
    .eq('id',bookId).eq('owner',owner).eq('data',JSON.stringify(row.data)).select('id'))
   if(!saved.length)return false
  }
  const book=lookup(bookId)
  if(book){
   const progress={pages:row.data.pages,progress:row.data.progress,status:row.data.status,...changes}
   recordProgressHistory(book,{...book,...progress},'reader')
   Object.assign(book,progress)
  }
  return true
 }catch{return false}
 finally{revision++;loadingCloud=false;scheduleCloud()}
}
window.IWSessionCloud={
 accountId:()=>user?.id||null,
 async listAll(){
  if(!user)throw Error(tr('Sign in to sync your library'))
  const owner=user.id,rows=[],pageSize=200
  for(let offset=0;;offset+=pageSize){
   const page=check(await client.from('reading_sessions').select('id,book_id,source,duration_seconds,end_page,logged_at')
    .eq('owner',owner).order('logged_at',{ascending:false}).order('id',{ascending:false})
    .range(offset,offset+pageSize-1))
   rows.push(...page)
   if(page.length<pageSize)return rows
  }
 },
 async secondsSince(date){
  if(!user)return 0
  const rows=check(await client.from('reading_sessions').select('duration_seconds')
   .eq('owner',user.id).gte('logged_at',date.toISOString()))
  return rows.reduce((total,row)=>total+(Number(row.duration_seconds)||0),0)
 },
 async list(bookId,limit=50){
  if(!user)throw Error(tr('Sign in to sync your library'))
  return check(await client.from('reading_sessions').select('id,source,duration_seconds,end_page,logged_at')
   .eq('owner',user.id).eq('book_id',bookId).order('logged_at',{ascending:false}).order('id',{ascending:false}).limit(limit))
 },
 async log({id,bookId,source,durationSeconds,endPage}){
  if(!user||!accountProfile)throw Error(tr('Save your profile first'))
  if(loadingCloud)throw Error(tr('Saving…'))
  loadingCloud=true;revision++
  try{
   const result=check(await client.rpc('iw_log_reading_session',{
    p_session_id:id,p_book_id:bookId,p_source:source,p_duration_seconds:durationSeconds,p_end_page:endPage
   }))
   const book=lookup(bookId)
   if(book&&result.book?.id===bookId){
    book.progress=result.book.data.progress
    book.status=result.book.data.status
   }
   return result.session
  }finally{revision++;loadingCloud=false;scheduleCloud()}
 },
 async checkpoint({id,bookId,durationSeconds,endPage}){
  if(!user||!accountProfile)throw Error(tr('Save your profile first'))
  if(loadingCloud)throw Error(tr('Saving…'))
  loadingCloud=true;revision++
  try{
   const result=check(await client.rpc('iw_checkpoint_reading_session',{
    p_session_id:id,p_book_id:bookId,p_duration_seconds:durationSeconds,p_end_page:endPage
   }))
   const book=lookup(bookId)
   if(book&&result.book?.id===bookId){
    book.progress=result.book.data.progress
    book.status=result.book.data.status
   }
   return result.session
  }finally{revision++;loadingCloud=false;scheduleCloud()}
 }
}
async function startAccount(){
 const found=check(await client.auth.getSession()).session?.user||null
 // A late answer must not replace the saved library that is already open.
 if(offline)return
 user=found
 if(!user)return
 sessionStorage.removeItem("iw-invite")
 void loadProfileAccess('invites')
 void loadProfileAccess('requests')
 const profile=check(await client.from('profiles').select('username,bio,avatar_path').eq('id',user.id).maybeSingle())
 const shown=profile?await withAvatar(profile):null
 if(offline)return
 accountProfile=shown
 if(accountProfile)loadFriends().catch(()=>{})
 const fresh=await fetchLibrary()
 if(!offline)cloudBooks=fresh
}
async function sessionStart(){
 if(client){
  const saved=offlineAccount()
  try{
   if(saved&&!navigator.onLine)throw Error('Failed to fetch')
   // A phone can say it is online while nothing gets through, so the saved library opens after a short wait.
   await (saved?Promise.race([startAccount(),new Promise((ok,fail)=>setTimeout(()=>fail(Error('Failed to fetch')),6000))]):startAccount())
  }catch(error){
   if(!saved||!connectionFailed(error))throw error
   offline=true
   user=saved.owner
   accountProfile={...saved.profile,avatar_url:''}
   cloudBooks=withFiles(saved.rows)
  }
  client.auth.onAuthStateChange((event,session)=>{
   if(event==='SIGNED_OUT')forgetOfflineLibraries()
   if((session?.user?.id||null)!==(user?.id||null)&&event!=='INITIAL_SESSION'){
    document.body.replaceChildren();location.reload()
   }
  })
 }else if(cfg?.url&&localStorage.getItem(sessionKey()))throw Error('Failed to fetch')
 for(const src of ['sessions.js','book-requests.js','notifications.js','book-covers.js','preview.js','reader-view.js','reader.js']){
  await new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=fail;document.body.append(s)})
 }
 if(user){
  const channel=client.channel('library-'+user.id)
  for(const table of ['books','profiles','friendships','recommendations']){
   channel.on('postgres_changes',{event:'*',schema:'public',table,...(table==='books'?{filter:'owner=eq.'+user.id}:{})},()=>{
    if(table==='books')scheduleCloud()
    else{
     invalidateFriends()
     if(tab==='Profile'&&table==='profiles')scheduleCloud()
    }
   })
  }
  // DELETE events lack the owner field. Refresh only the signed-in user's rows.
  channel.on('postgres_changes',{event:'DELETE',schema:'public',table:'books'},scheduleCloud)
  const refreshNotifications=startNotifications(channel)
  channel.subscribe(status=>{
   if(status==='SUBSCRIBED'){scheduleCloud();void refreshNotifications()}
  })
  window.addEventListener('online',()=>{scheduleCloud();invalidateFriends()})
  if(!accountProfile)go('Profile')
  if(offline){notice(tr('You’re offline. Showing your last saved library.'));setTimeout(scheduleCloud,3000)}
 }
}
async function authenticate(credentials, signup) {
 if(signup){
  const code=inviteCode()
  if(!code||!await checkInvite(code))throw Error(inviteText('This invitation is no longer available. Ask for a new link.','Esta invitación ya no está disponible. Pide otro enlace.'))
  credentials.options={data:{iw_invitation:code},emailRedirectTo:location.origin+'/'}
 }
 const result=check(await (signup?client.auth.signUp(credentials):client.auth.signInWithPassword(credentials)))
 if(signup)sessionStorage.removeItem('iw-invite')
 return result.session
}
async function signOutAccount(){
 check(await client.auth.signOut({scope:'local'}))
 forgetOfflineLibraries()
}
async function logout(){
 try{await signOutAccount()}catch(error){alert(error.message)}
}
async function saveAccountProfile(values){
 const firstProfile=!accountProfile
 const profile={username:values.username.trim(),bio:values.bio,avatar_path:accountProfile?.avatar_path||null}
 const previous=profile.avatar_path
 let uploaded=''
 if(values.avatarFile){
  uploaded=`${user.id}/${crypto.randomUUID()}.webp`
  check(await client.storage.from('profile-avatars').upload(uploaded,values.avatarFile,{contentType:'image/webp',upsert:false}))
  profile.avatar_path=uploaded
 }else if(values.removeAvatar)profile.avatar_path=null
 try{check(await client.from('profiles').upsert({id:user.id,...profile}))}
 catch(error){if(uploaded)await client.storage.from('profile-avatars').remove([uploaded]);throw error}
 if(previous&&previous!==profile.avatar_path)void client.storage.from('profile-avatars').remove([previous])
 revision++
 accountProfile=await withAvatar(profile)
 data.name=profile.username;data.bio=profile.bio
 invalidateFriends()
 if(firstProfile)go('Friends')
 else if(tab==='Profile')renderReactRoute()
}
async function withAvatar(profile){
 if(!profile?.avatar_path)return {...profile,avatar_url:''}
 const {data,error}=await client.storage.from('profile-avatars').createSignedUrl(profile.avatar_path,3600)
 return {...profile,avatar_url:error?'':data.signedUrl}
}
async function checkInvite(code){
 return check(await client.rpc('iw_invite_valid',{code}))
}
sessionStart().catch(err=>{
 const main=document.querySelector('main')
 main.textContent=tr('Sync unavailable')+' · '+(err.message||'')
 const retry=document.createElement('button');retry.textContent=tr('Retry');retry.onclick=()=>location.reload();main.append(retry)
 if(user){const exit=document.createElement('button');exit.textContent=tr('Sign out');exit.onclick=logout;main.append(exit)}
})
async function loadFriends(){
 const id=user.id
 if(friendCache?.id===id&&Date.now()-friendCache.time<15000)return friendCache
 if(offline||!navigator.onLine)throw Error('You’re offline. Connect to see your Circle.')
 if(friendRequest)return friendRequest
 const request=Promise.all([
  client.from('profiles').select('id,username,bio,avatar_path').neq('id',id),
  client.from('friendships').select('sender,recipient,accepted'),
  client.from('recommendations').select('sender,title,message').eq('recipient',id)
 ]).then(async results=>{
  if(friendRequest!==request||user?.id!==id)return null
  const [listed,friends,recs]=results.map(check)
  const profiles=await Promise.all(listed.map(withAvatar))
  return friendCache={id,listed:profiles,friends,recs,time:Date.now()}
 }).finally(()=>{if(friendRequest===request)friendRequest=null})
 friendRequest=request
 return request
}
function invalidateFriends(){
 if(friendCache)friendCache.time=0
 friendRequest=null
 clearTimeout(friendTimer)
 friendTimer=setTimeout(()=>{for(const update of friendListeners)update()},100)
}
function onFriendsChanged(update){
 friendListeners.add(update)
 return ()=>friendListeners.delete(update)
}
async function changeFriend(person, mode, relation){
 const owner=user.id
 if(mode==='send'){
  check(await client.from('friendships').insert({recipient:person}))
 }else if(mode==='accept'){
  check(await client.from('friendships').update({accepted:true}).eq('sender',person).eq('recipient',owner))
 }else if(mode==='delete'){
  if(!relation||!(relation.sender===owner&&relation.recipient===person||relation.recipient===owner&&relation.sender===person))return
  check(await client.from('friendships').delete().eq('sender',relation.sender).eq('recipient',relation.recipient))
 }
 invalidateFriends()
}
async function recommendBook(person,title,message){
 check(await client.from('recommendations').insert({recipient:person,title,message}))
 invalidateFriends()
}
async function publicLibrary(person){
 return check(await client.rpc('public_library',{person}))
}
const profileAccess={}
const profileAccessPending={}
function loadProfileAccess(name){
 if(name in profileAccess)return Promise.resolve(profileAccess[name])
 const invitations=name==='invites'
 const rpc=invitations?'iw_invitations':'iw_can_review_book_requests'
 return profileAccessPending[name]??=Promise.resolve(client.rpc(rpc)).then(({data,error})=>{
  if(error?.code==='42501')return profileAccess[name]=false
  if(error)throw error
  return profileAccess[name]=invitations?Array.isArray(data):data===true
 }).catch(()=>false).finally(()=>{delete profileAccessPending[name]})
}
function manageInvites(){
 const t=inviteText,heading=t('Invitation links','Enlaces de invitación')
 modal(heading,`<form id="newLink">
 <label>${t('Group name','Nombre del grupo')}<input name="label" required maxlength="60" placeholder="${t('Reading club','Club de lectura')}"></label>
 <p class="fine">${t('30 registrations · 7 days · Email verification required','30 registros · 7 días · Confirmación por correo obligatoria')}</p>
 <label style="display:flex;align-items:center;gap:10px"><input type="checkbox" name="manual" style="width:18px;height:18px">${t('Require my approval','Requerir mi aprobación')}</label>
 <button class="action">${t('Create link','Crear enlace')}</button></form>
 <div id="inviteOutput" style="overflow-wrap:anywhere"></div><p role="status" id="inviteStatus"></p><div id="inviteList"></div>`)
 const form=d.querySelector('#newLink'),out=d.querySelector('#inviteOutput'),list=d.querySelector('#inviteList'),status=d.querySelector('#inviteStatus')
 let busy=false,current=''
 const date=value=>new Date(value).toLocaleString(language==='es'?'es-ES':'en-GB',{dateStyle:'medium',timeStyle:'short'})
 const labels={active:t('Active','Activo'),expired:t('Expired','Caducado'),revoked:t('Revoked','Revocado'),full:t('Full','Agotado')}
 async function action(name='list',args={}){
  if(busy)return
  busy=true;status.textContent=t('Loading…','Cargando…')
  form.querySelector('button').disabled=true
  try{
   let result=check(await client.rpc('iw_invitations',{action_name:name,...args}))
   if(name==='create'){
    current=form.elements.label.value.trim()
    const url=location.origin+'/#invite='+result.token
    out.innerHTML=`<p>${t('Copy this link now. It is shown only once.','Copia el enlace ahora. Solo se muestra una vez.')}</p><input aria-label="URL" readonly><button class="link">${t('Copy link','Copiar enlace')}</button>`
    out.querySelector('input').value=url
    const copy=out.querySelector('button')
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(url);copy.textContent=t('Copied','Copiado')}catch{out.querySelector('input').select()}}
    form.reset()
    result=check(await client.rpc('iw_invitations'))
   }
   if(name==='revoke'&&result.some(l=>l.id===args.target&&l.label===current))out.replaceChildren()
   list.replaceChildren()
   status.textContent=result.length?'':t('No invitations yet.','Aún no hay invitaciones.')
   for(const link of result){
    const part=document.createElement('section')
    part.style.cssText='padding:16px 0;border-top:1px solid var(--rule);overflow-wrap:anywhere'
    part.innerHTML=`<div class="line"><strong translate="no">${esc(link.label)}</strong><small>${labels[link.status]}</small></div>
    <p class="fine">${link.used}/${link.limit} · ${t('Expires','Caduca')} ${date(link.expires)} · ${link.manual?t('Manual approval','Aprobación manual'):t('Automatic','Automático')}</p>
    <details><summary style="cursor:pointer">${t('Registrations','Registros')} (${link.members.length})</summary></details>`
    const details=part.querySelector('details')
    for(const member of link.members){
     const item=document.createElement('p')
     item.textContent=[member.username,member.email,date(member.joined),member.verified?t('Verified','Verificado'):t('Email pending','Correo pendiente')].filter(Boolean).join(' · ')
     if(member.pending){
      const approve=document.createElement('button')
      approve.className='action';approve.textContent=t('Approve','Aprobar')
      approve.onclick=()=>action('approve',{target:member.id})
      item.append(approve)
     }
     details.append(item)
    }
    if(link.status==='active'){
     const revoke=document.createElement('button')
     revoke.className='link danger';revoke.textContent=t('Revoke link','Revocar enlace')
     revoke.onclick=()=>{if(confirm(link.label+' — '+t('Stop new registrations? Existing members keep access.','¿Cerrar el registro? Los miembros actuales conservarán el acceso.')))action('revoke',{target:link.id})}
     part.append(revoke)
    }
    list.append(part)
   }
  }catch{status.textContent=t('Could not complete the request. Reopen invitations to check.','No se pudo completar la solicitud. Vuelve a abrir las invitaciones.')}
  finally{busy=false;form.querySelector('button').disabled=false}
 }
 form.onsubmit=e=>{e.preventDefault();const label_text=form.elements.label.value.trim();if(label_text)action('create',{label_text,manual_review:form.elements.manual.checked})}
 action()
}
