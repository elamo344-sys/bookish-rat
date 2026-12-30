function startNotifications(channel) {
 const recipient = user.id;
 const bell = document.querySelector('#notificationsButton');
 const badge = bell.querySelector('span');
 let inbox = null, panel = null;
 let loading = false, reload = false, marking = false;

 function labelBell() {
  const count = inbox?.count ?? 0;
  badge.hidden = !count;
  badge.textContent = count > 99 ? '99+' : String(count);
  delete bell.dataset.sourceLabel;
  bell.setAttribute('aria-label', count ? tr('Notifications') + ', ' + count + ' ' + tr('unread') : tr('Notifications'));
 }

 function renderInbox() {
  if (!panel?.isConnected || !d.open || !inbox) return;
  const list = panel.querySelector('ul');
  const markAll = panel.querySelector('[data-mark-all]');
  const focusedId = document.activeElement?.dataset.notification;
  markAll.disabled = !inbox.count || marking;
  panel.querySelector('[role=status]').textContent = inbox.rows.length ? '' : tr('No notifications yet.');
  list.replaceChildren(...inbox.rows.map(notification => {
   const { id, kind, actor_name, book_title, book_author, book_format, read_at, created_at } = notification;
   const row = document.createElement('li');
   const button = document.createElement('button');
   button.type = 'button';
   button.className = 'menu';
   button.dataset.notification = id;
   button.disabled = marking;
   if (!read_at) button.classList.add('unreadNotification');
   const message = document.createElement('strong');
   const context = document.createElement('span');
   const date = document.createElement('time');
   if (kind === 'book_available') {
    message.textContent = tr('Your requested book is available');
    context.textContent = [book_title, book_author, book_format === 'epub' ? 'EPUB' : tr('Audiobook')].join(' · ');
   } else {
    message.textContent = tr(kind === 'friend_request' ? 'New friend request' : 'Friend request accepted');
    context.textContent = actor_name;
   }
   context.translate = false;
   date.dateTime = created_at;
   const locale = document.documentElement.lang === 'es' ? 'es-ES' : 'en';
   date.textContent = new Date(created_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
   button.append(message, context, date);
   if (!read_at) {
    const unread = document.createElement('small');
    unread.textContent = tr('Unread');
    button.append(unread);
   }
   button.onclick = () => markRead(notification);
   row.append(button);
   return row;
  }));
  if (focusedId) list.querySelector('[data-notification="' + focusedId + '"]')?.focus({ preventScroll: true });
 }

 async function refresh() {
  if (loading) { reload = true; return; }
  loading = true;
  try {
   const [rows, count] = await Promise.all([
    client.from('reader_notifications').select('id,kind,actor_name,book_title,book_author,book_format,created_at,read_at')
     .eq('recipient', recipient).order('id', { ascending: false }).limit(50),
    client.from('reader_notifications').select('id', { count: 'exact', head: true })
     .eq('recipient', recipient).is('read_at', null),
   ]);
   check(count);
   inbox = { rows: check(rows), count: count.count };
   labelBell();
   renderInbox();
  } catch {
   if (panel?.isConnected && d.open) panel.querySelector('[role=status]').textContent = tr('Could not load notifications.');
  } finally {
   loading = false;
   if (reload) { reload = false; void refresh(); }
  }
 }

 async function markRead(notification) {
  if (marking) return;
  const activePanel = panel;
  marking = true;
  try {
   if (!notification || !notification.read_at) {
    const unread = client.from('reader_notifications').update({ read_at: new Date().toISOString() })
     .eq('recipient', recipient).is('read_at', null);
    check(await (notification ? unread.eq('id', notification.id) : unread.lte('id', inbox.rows[0].id)));
   }
   if (notification && panel === activePanel && panel.isConnected && d.open) {
    d.close();
    if (notification.kind === 'book_available') addBook(false, notification.book_title);
    else openMainTab('Friends');
   }
  } catch {
   if (activePanel.isConnected && d.open) activePanel.querySelector('[role=status]').textContent = tr('Could not mark notifications as read.');
   return;
  } finally { marking = false; }
  void refresh();
 }

 labelBell();
 bell.hidden = false;
 bell.onclick = () => {
  modal('Notifications', '<section class="notificationInbox"><button type="button" class="link" data-mark-all disabled>Mark all as read</button><p class="fine" role="status">Loading…</p><ul></ul></section>');
  panel = d.querySelector('.notificationInbox');
  panel.querySelector('[data-mark-all]').onclick = () => { if (inbox?.count) void markRead(); };
  renderInbox();
  void refresh();
 };
 channel.on('postgres_changes', { event: '*', schema: 'public', table: 'reader_notifications', filter: 'recipient=eq.' + recipient }, refresh);
 window.addEventListener('online', refresh);
 document.addEventListener('iw-language-change', labelBell);
 document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
 void refresh();
 return refresh;
}
