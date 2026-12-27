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
let user=null,people=[],cloudBooks=[],accountProfile=null,loadingCloud=false,cloudTimer,revision=0
const check=result=>{if(result.error)throw result.error;return result.data}
const localKey='iw-edition-2'
const defaultTone='Garnet'
const storageKey=()=>user?localKey+':'+user.id:localKey
function loadLibrary(){
 const saved=JSON.parse(localStorage.getItem(storageKey())||'null')
 if(!user)return saved
 return {tone:defaultTone,goal:12,faves:[],...saved,name:accountProfile?.username||'',bio:accountProfile?.bio||'',books:cloudBooks,separateDemoGenres:true}
}
function persistLibrary(state){
 if(!user){localStorage.setItem(localKey,JSON.stringify(state));return}
 const links=Object.fromEntries(state.books.filter(b=>b.files?.length).map(b=>[b.id,b.files]))
 const {goal,tone,faves}=state
 localStorage.setItem(storageKey(),JSON.stringify({links,goal,tone,faves}))
}
async function fetchLibrary(){
 const id=user.id
 const rows=check(await client.from('books').select('id,data,quotes').eq('owner',id))
 const links=JSON.parse(localStorage.getItem(storageKey())||'{}').links||{}
 return rows.map(({id,data,quotes})=>({...data,id,quotes:quotes||'',files:links[id]||[]}))
}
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
  const fresh=await fetchLibrary()
  if(before!==revision||d.open||loadingCloud||document.querySelector('main :focus:is(input,textarea,select)'))return scheduleCloud()
  books=data.books=fresh
  if(!['Reader','Friends'].includes(tab)&&!document.body.classList.contains('inReader'))render()
 }catch{notice(tr('Sync unavailable'))}
}
async function writeCloud(entries,deleted){
 if(!user)return true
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
 async list(bookId){
  if(!user)throw Error(tr('Sign in to sync your library'))
  return check(await client.from('reading_sessions').select('id,source,duration_seconds,end_page,logged_at')
   .eq('owner',user.id).eq('book_id',bookId).order('logged_at',{ascending:false}).order('id',{ascending:false}).limit(50))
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
 }
}
async function sessionStart(){
 if(client){
  user=check(await client.auth.getSession()).session?.user||null
  client.auth.onAuthStateChange((event,session)=>{
   if((session?.user?.id||null)!==(user?.id||null)&&event!=='INITIAL_SESSION'){
    document.body.replaceChildren();location.reload()
   }
  })
  if(user){
   sessionStorage.removeItem("iw-invite")
   accountProfile=check(await client.from('profiles').select('username,bio').eq('id',user.id).maybeSingle())
   if(accountProfile)loadFriends().catch(()=>{})
   cloudBooks=await fetchLibrary()
  }
 }
 for(const src of ['sessions.js','book-requests.js','preview.js','reader.js']){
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
  channel.subscribe(status=>{if(status==='SUBSCRIBED')scheduleCloud()})
  window.addEventListener('online',()=>{scheduleCloud();invalidateFriends()})
  if(!accountProfile)go('Profile')
 }
}
async function auth(e){
 e.preventDefault()
 const form=e.target,credentials=Object.fromEntries(new FormData(form))
 const signup=e.submitter.value==='signup'
 e.submitter.disabled=true
 try{
  if(signup){
   const code=inviteCode()
   if(!code||!check(await client.rpc('iw_invite_valid',{code})))throw Error(inviteText('This invitation is no longer available. Ask for a new link.','Esta invitación ya no está disponible. Pide otro enlace.'))
   credentials.options={data:{iw_invitation:code},emailRedirectTo:location.origin+'/'}
  }
  const result=check(await (signup?client.auth.signUp(credentials):client.auth.signInWithPassword(credentials)))
  if(signup){sessionStorage.removeItem("iw-invite");render()}
  if(!result.session)alert(tr('Check your email to confirm your account, then sign in.'))
 }catch(err){alert(tr(err.message))}
 finally{e.submitter.disabled=false}
}
async function logout(){
 try{check(await client.auth.signOut({scope:'local'}))}catch(err){alert(err.message)}
}
async function profileSave(e){
 e.preventDefault()
 const values=Object.fromEntries(new FormData(e.target))
 await act(async()=>{
  check(await client.from('profiles').upsert({id:user.id,...values}))
  accountProfile=values;data.name=values.username;data.bio=values.bio;tab='Friends'
 })
}
function showAccount(){
 const area=document.createElement('section')
 area.className='account dashboardPanel'
 m.append(area)
 socialPage(area)
 if(user&&tab==="Profile")inviteAdmin(area)
}
sessionStart().catch(err=>{
 const main=document.querySelector('main')
 main.textContent=tr('Sync unavailable')+' · '+(err.message||'')
 const retry=document.createElement('button');retry.textContent=tr('Retry');retry.onclick=()=>location.reload();main.append(retry)
 if(user){const exit=document.createElement('button');exit.textContent=tr('Sign out');exit.onclick=logout;main.append(exit)}
})
async function loadFriends(){
 const id=user.id
 if(friendRequest)return friendRequest
 const request=Promise.all([
  client.from('profiles').select('id,username,bio').neq('id',id),
  client.from('friendships').select('sender,recipient,accepted'),
  client.from('recommendations').select('sender,title,message').eq('recipient',id)
 ]).then(results=>{
  if(friendRequest!==request||user?.id!==id)return null
  const [listed,friends,recs]=results.map(check)
  return friendCache={id,listed,friends,recs,time:Date.now()}
 }).finally(()=>{if(friendRequest===request)friendRequest=null})
 friendRequest=request
 return request
}
function invalidateFriends(){
 if(friendCache)friendCache.time=0
 friendRequest=null
 clearTimeout(friendTimer)
 friendTimer=setTimeout(()=>{
  const area=document.querySelector('main .account')
  if(tab==='Friends'&&area)socialPage(area)
 },100)
}
async function socialPage(m){if(!client){m.innerHTML='<h2>Reading society</h2><p>Cloud mode is not configured. See the setup guide. Local library mode remains available.</p>';return}if(!user){m.innerHTML=`<h2>Sign in to sync your library</h2><p class="fine">Guest books stay on this device. Signing in opens your existing library.</p><form onsubmit="auth(event)"><input name="email" type="email" placeholder="Email" required><input name="password" type="password" minlength="8" placeholder="Password" required><button class="action" name="mode" value="login">Sign in</button><button class="action" name="mode" value="signup" hidden disabled>Create account</button></form><p class="fine" role="status"></p>`;await checkInvitation(m);return}try{
 const showFriends=tab==='Friends'
 const profile=showFriends?accountProfile:check(await client.from('profiles').select('username,bio').eq('id',user.id).maybeSingle())
 if(!m.isConnected || tab!==(showFriends?'Friends':'Profile'))return
 accountProfile=profile
if(!profile||tab==='Profile'){m.innerHTML=`<h2>Your public profile</h2><p class="fine">Your username, bio, books and reviews are public. Quotes are private.</p><form onsubmit="profileSave(event)"><input name="username" required pattern="[A-Za-z0-9_]{3,30}" placeholder="Username" value="${esc(profile?.username)}"><textarea name="bio" placeholder="Bio">${esc(profile?.bio)}</textarea><button class="action">Save profile</button></form><button onclick="logout()">Sign out</button>`;return}
 const cached=friendCache?.id===user.id?friendCache:null
 if(cached){
  if(!m.querySelector('.grid'))drawFriends(m,cached)
  if(Date.now()-cached.time<15000)return
 }else m.innerHTML='<h2>The reading society</h2><p class="fine" role="status">Loading…</p>'
 const result=await loadFriends()
 if(result&&m.isConnected&&tab==='Friends')drawFriends(m,result)
}catch(e){
 if(!m.isConnected)return
 if(m.querySelector('.grid'))notice(tr('Sync unavailable'))
 else m.textContent=e.message
}}
function drawFriends(m,{listed,friends,recs}){
 const openLibrary=m.querySelector('#publicBooks')
people=listed;m.innerHTML='<h2>The reading society</h2><div class="grid">'+people.map((p,i)=>{let f=friends.find(f=>f.sender===p.id||f.recipient===p.id);return `<article class="book"><h3>${esc(p.username)}</h3><p>${esc(p.bio)}</p><button onclick="viewPerson(${i})">Library & reviews</button> ${!f?`<button onclick="friend(${i},'send')">Add friend</button>`:f.accepted?`<button onclick="recommend(${i})">Recommend book</button>`:f.recipient===user.id?`<button onclick="friend(${i},'accept')">Accept request</button>`:'Request pending'} ${f?`<button onclick="friend(${i},'delete')">Remove / cancel</button>`:''}</article>`}).join('')+'</div><h2>Recommendations received</h2>'+recs.map(r=>`<article class="book"><h3>${esc(r.title)}</h3><p>${esc(r.message)}</p><small>From ${esc(people.find(p=>p.id===r.sender)?.username||'Reader')}</small></article>`).join('')+'<div id="publicBooks"></div>'
 if(openLibrary)m.querySelector('#publicBooks').replaceWith(openLibrary)
}
async function act(fn){try{await fn();invalidateFriends();render()}catch(e){alert(e.message)}}
function friend(i,mode){act(async()=>{let p=people[i].id;if(mode==='send')check(await client.from('friendships').insert({recipient:p}));else if(mode==='accept')check(await client.from('friendships').update({accepted:true}).eq('sender',p).eq('recipient',user.id));else check(await client.from('friendships').delete().or(`and(sender.eq.${p},recipient.eq.${user.id}),and(sender.eq.${user.id},recipient.eq.${p})`))})}
function recommend(i){let title=prompt(tr('Book title'));if(!title)return;let message=prompt(tr('Why do you recommend it?'))||'';act(async()=>check(await client.from('recommendations').insert({recipient:people[i].id,title,message})))}async function viewPerson(i){try{let p=people[i],rows=check(await client.rpc('public_library',{person:p.id}));$('#publicBooks').innerHTML=`<h2>${esc(p.username)}’s library</h2>`+rows.map(({data:b})=>`<article class="book"><h3>${esc(b.title)}</h3><p>${esc(b.author)} · ${esc(b.rating||'Unrated')}</p><p>${esc(b.review)}</p></article>`).join('')}catch(e){alert(e.message)}}


async function checkInvitation(area){
 const t=inviteText,signup=area.querySelector('[value=signup]'),note=area.querySelector('[role=status]')
 signup.style.display='none'
 note.textContent=t('New members need an invitation link.','Para registrarte necesitas un enlace de invitación.')
 const code=inviteCode()
 if(!code)return
 try{
  if(!check(await client.rpc('iw_invite_valid',{code}))){
   note.textContent=t('Invitation expired, revoked or full. Ask for a new link.','La invitación ha caducado, se ha revocado o se ha agotado. Pide otro enlace.')
   return
  }
  signup.hidden=signup.disabled=false;signup.style.display=''
  signup.textContent=t('Create account','Crear cuenta')
  area.querySelector('h2').textContent=t('Join Ink & Whiskers','Únete a Ink & Whiskers')
  note.textContent=t('Verify your email after registering. Some invitations also require admin approval.','Confirma tu correo al registrarte. Algunas invitaciones también requieren aprobación.')
 }catch{note.textContent=t('Could not check the invitation. Refresh to retry.','No se pudo comprobar la invitación. Recarga la página.')}
}
async function inviteAdmin(area){
 try{
  const {data:allowed}=await client.functions.invoke('catalogue-upload',{body:{check:true}})
  if(!allowed?.admin||!area.isConnected||tab!=='Profile')return
  const panel=document.querySelector('.profileSettings')
  if(!panel||panel.querySelector('.invites'))return
  const box=document.createElement('div')
  box.className='invites'
  box.innerHTML=row(3,inviteText('Invitation links','Enlaces de invitación'),'')
  box.firstChild.onclick=manageInvites
  panel.append(box)
 }catch{}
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
