let friendCache=null,friendRequest=null,friendTimer
'use strict'
const cfg=window.RAT_CONFIG
const client=window.supabase&&cfg?.url&&cfg?.key?window.supabase.createClient(cfg.url,cfg.key):null
let user=null,people=[],cloudBooks=[],accountProfile=null,loadingCloud=false,cloudTimer,revision=0
const check=result=>{if(result.error)throw result.error;return result.data}
const localKey='iw-edition-2'
const storageKey=()=>user?localKey+':'+user.id:localKey
function loadLibrary(){
 const saved=JSON.parse(localStorage.getItem(storageKey())||'null')
 if(!user)return saved
 return {tone:'Forest',goal:12,faves:[],...saved,name:accountProfile?.username||'',bio:accountProfile?.bio||'',books:cloudBooks,separateDemoGenres:true}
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
 if(loadingCloud||d.open||document.body.classList.contains('inReader')||document.querySelector('main form:focus-within')||document.querySelector('main input:focus')){scheduleCloud();return}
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
async function sessionStart(){
 if(client){
  user=check(await client.auth.getSession()).session?.user||null
  client.auth.onAuthStateChange((event,session)=>{
   if((session?.user?.id||null)!==(user?.id||null)&&event!=='INITIAL_SESSION'){
    document.body.replaceChildren();location.reload()
   }
  })
  if(user){
   accountProfile=check(await client.from('profiles').select('username,bio').eq('id',user.id).maybeSingle())
   if(accountProfile)loadFriends().catch(()=>{})
   cloudBooks=await fetchLibrary()
  }
 }
 for(const src of ['preview.js','reader.js']){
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
  const result=check(await (signup?client.auth.signUp(credentials):client.auth.signInWithPassword(credentials)))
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
 area.className='account'
 m.prepend(area)
 socialPage(area)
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
async function socialPage(m){if(!client){m.innerHTML='<h2>Reading society</h2><p>Cloud mode is not configured. See the setup guide. Local library mode remains available.</p>';return}if(!user){m.innerHTML=`<h2>Sign in to sync your library</h2><p class="fine">Guest books stay on this device. Signing in opens your existing library.</p><form onsubmit="auth(event)"><input name="email" type="email" placeholder="Email" required><input name="password" type="password" minlength="8" placeholder="Password" required><button class="action" name="mode" value="login">Sign in</button><button class="action" name="mode" value="signup">Create account</button></form>`;return}try{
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

