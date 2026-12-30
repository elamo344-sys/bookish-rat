begin;

create table public.reader_notifications (
  id bigint generated always as identity primary key,
  recipient uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('friend_request', 'friend_accepted', 'book_available')),
  actor uuid references public.profiles(id) on delete cascade,
  actor_name text,
  book_request uuid unique references public.catalogue_book_requests(id) on delete cascade,
  book_title text,
  book_author text,
  book_format text check (book_format in ('epub', 'audiobook')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index reader_notifications_inbox on public.reader_notifications (recipient, id desc);
create index reader_notifications_unread on public.reader_notifications (recipient, id desc) where read_at is null;

alter table public.reader_notifications enable row level security;
revoke all on public.reader_notifications from public, anon, authenticated;
grant select, update (read_at) on public.reader_notifications to authenticated;

create policy reader_notifications_read on public.reader_notifications for select to authenticated
  using (recipient = (select auth.uid()));
create policy reader_notifications_mark_read on public.reader_notifications for update to authenticated
  using (recipient = (select auth.uid()) and read_at is null)
  with check (recipient = (select auth.uid()) and read_at is not null);

create function iw_catalogue_requests.notify_friendship() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  notification_kind text;
  recipient_id uuid;
  actor_id uuid;
begin
  if tg_op = 'INSERT' and not new.accepted then
    notification_kind := 'friend_request';
    recipient_id := new.recipient;
    actor_id := new.sender;
  elsif tg_op = 'UPDATE' then
    if old.accepted or not new.accepted then return new; end if;
    notification_kind := 'friend_accepted';
    recipient_id := new.sender;
    actor_id := new.recipient;
  else
    return new;
  end if;

  insert into public.reader_notifications (recipient, kind, actor, actor_name)
  select recipient_id, notification_kind, actor_id, username
    from public.profiles where id = actor_id;
  return new;
end;
$$;
revoke all on function iw_catalogue_requests.notify_friendship() from public, anon, authenticated;

create trigger reader_notifications_friendship
  after insert or update of accepted on public.friendships
  for each row execute function iw_catalogue_requests.notify_friendship();

create index catalogue_book_requests_notification_match
  on public.catalogue_book_requests (title_key, author_key, format)
  where status in ('pending', 'reviewed');

create function iw_catalogue_requests.notify_catalogue_availability() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not new.published or new.format not in ('epub', 'audiobook') then return new; end if;
  if tg_op = 'UPDATE' then
    if old.published then return new; end if;
  end if;

  insert into public.reader_notifications
    (recipient, kind, book_request, book_title, book_author, book_format)
  select requester, 'book_available', id, new.title, new.author, new.format
    from public.catalogue_book_requests
    where status in ('pending', 'reviewed')
      and title_key = iw_catalogue_requests.book_key(new.title)
      and author_key = iw_catalogue_requests.book_key(split_part(new.author, ' & ', 1))
      and format = new.format
  on conflict (book_request) do nothing;
  return new;
end;
$$;
revoke all on function iw_catalogue_requests.notify_catalogue_availability() from public, anon, authenticated;

create trigger reader_notifications_catalogue
  after insert or update of published on public.catalogue_editions
  for each row execute function iw_catalogue_requests.notify_catalogue_availability();

alter publication supabase_realtime add table public.reader_notifications;

commit;
