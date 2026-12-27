function openCatalogueBookRequest(book={}){
 if(!user)return;
 if(!accountProfile){notice(tr('Save your profile first'));return}
 modal('Request a book',`<form id="catalogueBookRequest">
  <label>Title<input name="title" required maxlength="250" value="${esc(book.title)}"></label>
  <label>Author<input name="author" required maxlength="250" value="${esc(book.author)}"></label>
  <label>Format<select name="format"><option value="epub">EPUB</option><option value="audiobook">Audiobook</option></select></label>
  <button class="action">Send request</button><p role="status" class="fine"></p>
 </form>`);
 const form=d.querySelector('#catalogueBookRequest');
 const title=form.elements.namedItem('title'),author=form.elements.namedItem('author'),format=form.elements.namedItem('format');
 const send=form.querySelector('button'),status=form.querySelector('[role=status]');
 const active=()=>d.open&&form.isConnected;
 let editingRevision=0;
 let sending=false;

 function showFormats(available){
  for(const option of format.options)option.disabled=available.includes(option.value);
  if(!format.value||format.selectedOptions[0]?.disabled)format.value=[...format.options].find(option=>!option.disabled)?.value??'';
  send.disabled=sending||!format.value;
  if(available.length)status.textContent=tr(!format.value?'Both formats are already in the catalogue.':
   available.includes('epub')?'EPUB is already in the catalogue.':'Audiobook is already in the catalogue.');
 }

 async function checkFormats(){
  const p_title=title.value.trim(),p_author=author.value.trim();
  if(!p_title||!p_author)return;
  const revision=++editingRevision;
  try{
   const formats=check(await client.rpc('iw_catalogue_request_available_formats',{p_title,p_author}));
   if(active()&&!sending&&revision===editingRevision)showFormats(formats);
  }catch{}
 }

 for(const field of [title,author]){
  field.addEventListener('input',()=>{editingRevision++;status.textContent='';showFormats([])});
  field.addEventListener('change',checkFormats);
 }

 form.onsubmit=async event=>{
  event.preventDefault();
  if(sending)return;
  const p_title=title.value.trim(),p_author=author.value.trim(),p_format=format.value;
  if(!p_title||!p_author){status.textContent=tr('Enter a title and author.');return}
  sending=true;editingRevision++;
  for(const field of [title,author,format,send])field.disabled=true;
  status.textContent=tr('Sending request…');
  try{
   const outcome=check(await client.rpc('iw_request_catalogue_book',{p_title,p_author,p_format}));
   if(!active())return;
   if(outcome==='available'){
    status.textContent=tr('That format is already in the catalogue.');
    void checkFormats();
    return
   }
   if(outcome!=='submitted'&&outcome!=='pending')throw Error('Unknown request result');
   d.close();
   notice(tr(outcome==='submitted'?'Request sent to the admins.':'You already requested this format.'));
  }catch{
   if(active())status.textContent=tr('Could not send the request. Try again.');
  }finally{
   sending=false;
   for(const field of [title,author,format,send])field.disabled=false;
   send.disabled=!format.value;
  }
 };
 void checkFormats()
}

async function showBookRequestAdmin(panel){
 try{
  const allowed=check(await client.rpc('iw_can_review_book_requests'));
  if(!allowed||!panel.isConnected||panel.querySelector('[data-request-inbox]'))return;
  panel.insertAdjacentHTML('beforeend',row(11,'Book requests','openBookRequestInbox()'));
  panel.lastElementChild.dataset.requestInbox='';
 }catch{}
}

function openBookRequestInbox(){
 modal('Book requests','<p role="status" data-request-status></p><div data-request-list></div>');
 const status=d.querySelector('[data-request-status]'),list=d.querySelector('[data-request-list]');
 const active=()=>d.open&&list.isConnected;

 async function load(){
  status.textContent=tr('Loading…');
  try{
   const requests=check(await client.from('catalogue_book_requests')
    .select('id,title,author,format,profiles(username)').eq('status','pending').order('created_at').order('id').limit(50));
   if(!active())return;
   status.textContent=tr(requests.length?'':'No pending book requests.');
   list.innerHTML=requests.map(request=>`<article class="entry"><div><strong translate="no">${esc(request.title)}</strong><p class="fine"><span translate="no">${esc(request.author)}</span> · <span>${request.format==='epub'?'EPUB':'Audiobook'}</span>${request.profiles?.username?' · <span translate="no">'+esc(request.profiles.username)+'</span>':''}</p></div><button type="button" class="link" data-review="${esc(request.id)}">Mark reviewed</button></article>`).join('');
  }catch{
   if(!active())return;
   status.textContent=tr('Could not load book requests.');
   list.innerHTML='<button type="button" data-retry-requests>Retry</button>';
  }
 }

 list.addEventListener('click',async event=>{
  const button=event.target.closest('button');
  if(!button)return;
  if(button.hasAttribute('data-retry-requests')){void load();return}
  if(button.disabled||!button.dataset.review)return;
  button.disabled=true;
  try{
   check(await client.from('catalogue_book_requests').update({status:'reviewed'}).eq('id',button.dataset.review));
   if(active())await load();
  }catch{
   if(active())status.textContent=tr('Could not update the request. Try again.');
  }finally{button.disabled=false}
 });
 void load()
}
