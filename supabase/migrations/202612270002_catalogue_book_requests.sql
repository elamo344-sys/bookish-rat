begin;

create schema iw_catalogue_requests;
revoke all on schema iw_catalogue_requests from public, anon, authenticated;
grant usage on schema iw_catalogue_requests to authenticated;

-- Populate this table with the existing catalogue administrators in each environment.
create table iw_catalogue_requests.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table iw_catalogue_requests.admins enable row level security;
revoke all on iw_catalogue_requests.admins from public, anon, authenticated;

create function iw_catalogue_requests.book_key(value text) returns text
language sql immutable strict set search_path = ''
as $$
  select btrim(regexp_replace(regexp_replace(lower(normalize(value, NFD)), U&'[\0300-\036f]', '', 'g'), '[^[:alnum:]]+', ' ', 'g'));
$$;
revoke all on function iw_catalogue_requests.book_key(text) from public, anon, authenticated;
grant execute on function iw_catalogue_requests.book_key(text) to authenticated;

create function public.iw_can_review_book_requests() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    and exists (select 1 from iw_catalogue_requests.admins where user_id = auth.uid());
$$;
revoke all on function public.iw_can_review_book_requests() from public, anon, authenticated;
grant execute on function public.iw_can_review_book_requests() to authenticated;

create function public.iw_catalogue_request_available_formats(p_title text, p_author text) returns text[]
language sql stable security invoker set search_path = ''
as $$
  select array(
    select distinct e.format
    from public.catalogue_editions as e
    where e.published and e.format in ('epub', 'audiobook')
      and iw_catalogue_requests.book_key(e.title) = iw_catalogue_requests.book_key(p_title)
      and iw_catalogue_requests.book_key(split_part(e.author, ' & ', 1))
        = iw_catalogue_requests.book_key(split_part(p_author, ' & ', 1))
  );
$$;
revoke all on function public.iw_catalogue_request_available_formats(text, text) from public, anon, authenticated;
grant execute on function public.iw_catalogue_request_available_formats(text, text) to authenticated;

create table public.catalogue_book_requests (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 250),
  author text not null check (length(btrim(author)) between 1 and 250),
  format text not null check (format in ('epub', 'audiobook')),
  status text not null default 'pending' check (status in ('pending', 'reviewed')),
  title_key text generated always as (iw_catalogue_requests.book_key(title)) stored check (title_key <> ''),
  author_key text generated always as (iw_catalogue_requests.book_key(split_part(author, ' & ', 1))) stored check (author_key <> ''),
  created_at timestamptz not null default now()
);

create unique index catalogue_book_requests_pending_unique
  on public.catalogue_book_requests (requester, title_key, author_key, format) where status = 'pending';
create index catalogue_book_requests_owner_idx on public.catalogue_book_requests (requester);
create index catalogue_book_requests_queue_idx on public.catalogue_book_requests (created_at desc) where status = 'pending';

alter table public.catalogue_book_requests enable row level security;
revoke all on public.catalogue_book_requests from public, anon, authenticated;
grant select on public.catalogue_book_requests to authenticated;
grant insert (title, author, format), update (status) on public.catalogue_book_requests to authenticated;

create policy catalogue_book_requests_read on public.catalogue_book_requests for select to authenticated
  using (
    (requester = (select auth.uid()) and coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true')
    or (select public.iw_can_review_book_requests())
  );

create policy catalogue_book_requests_create on public.catalogue_book_requests for insert to authenticated
  with check (
    requester = (select auth.uid()) and coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    and status = 'pending'
    and format <> all(public.iw_catalogue_request_available_formats(title, author))
  );

create policy catalogue_book_requests_review on public.catalogue_book_requests for update to authenticated
  using (status = 'pending' and (select public.iw_can_review_book_requests()))
  with check (status = 'reviewed' and (select public.iw_can_review_book_requests()));

create function public.iw_request_catalogue_book(p_title text, p_author text, p_format text) returns text
language plpgsql security invoker set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' then
    raise exception 'Sign in to request a book.' using errcode = '42501';
  end if;
  if p_title is null or length(btrim(p_title)) not between 1 and 250
      or iw_catalogue_requests.book_key(p_title) = ''
      or p_author is null or length(btrim(p_author)) not between 1 and 250
      or iw_catalogue_requests.book_key(split_part(p_author, ' & ', 1)) = ''
      or p_format is null or p_format not in ('epub', 'audiobook') then
    raise exception 'Invalid book request.' using errcode = '22023';
  end if;
  if p_format = any(public.iw_catalogue_request_available_formats(p_title, p_author)) then
    return 'available';
  end if;

  insert into public.catalogue_book_requests (title, author, format)
  values (btrim(p_title), btrim(p_author), p_format)
  on conflict (requester, title_key, author_key, format) where status = 'pending' do nothing;

  if found then return 'submitted'; end if;
  return 'pending';
end;
$$;
revoke all on function public.iw_request_catalogue_book(text, text, text) from public, anon, authenticated;
grant execute on function public.iw_request_catalogue_book(text, text, text) to authenticated;

commit;
