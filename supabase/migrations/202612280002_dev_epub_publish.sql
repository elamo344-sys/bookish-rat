begin;

create table iw_catalogue_requests.epub_publishers (
  digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null
);
create table iw_catalogue_requests.epub_objects (
  sha256 text primary key check (sha256 ~ '^[0-9a-f]{64}$'),
  edition_id uuid not null unique default gen_random_uuid(),
  size_bytes integer not null check (size_bytes between 1 and 12582912),
  title_key text not null,
  author_key text not null,
  language_code text not null,
  unique (title_key, author_key)
);
create table iw_catalogue_requests.epub_publish_jobs (
  request_id uuid primary key references public.catalogue_book_requests (id) on delete cascade,
  sha256 text not null references iw_catalogue_requests.epub_objects (sha256)
);
alter table iw_catalogue_requests.epub_publishers enable row level security;
alter table iw_catalogue_requests.epub_objects enable row level security;
alter table iw_catalogue_requests.epub_publish_jobs enable row level security;
revoke all on iw_catalogue_requests.epub_publishers, iw_catalogue_requests.epub_objects,
  iw_catalogue_requests.epub_publish_jobs from public, anon, authenticated;

create function public.iw_dev_can_publish_epub(p_digest text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from iw_catalogue_requests.epub_publishers
    where digest = p_digest and expires_at > now()
  )
$$;
revoke all on function public.iw_dev_can_publish_epub(text) from public, anon, authenticated;
grant execute on function public.iw_dev_can_publish_epub(text) to service_role;

-- Only the development Edge Function can call this RPC. A finalize call follows
-- a successful full GET and digest comparison by that server.
create function public.iw_dev_epub_publish(
  p_digest text, p_request_id uuid, p_sha256 text, p_size integer,
  p_title text, p_author text, p_language text, p_finalize boolean
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  req public.catalogue_book_requests%rowtype;
  obj iw_catalogue_requests.epub_objects%rowtype;
  prior iw_catalogue_requests.fulfillments%rowtype;
  bound_sha text;
  title_normalized text := iw_catalogue_requests.book_key(p_title);
  author_normalized text := iw_catalogue_requests.book_key(p_author);
begin
  if not public.iw_dev_can_publish_epub(p_digest) then
    raise exception 'Publisher forbidden' using errcode = '42501';
  end if;
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$'
     or p_size is null or p_size not between 1 and 12582912
     or p_language is null or p_language !~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$'
     or p_finalize is null or coalesce(title_normalized, '') = ''
     or coalesce(author_normalized, '') = '' then
    raise exception 'Invalid EPUB metadata' using errcode = '22023';
  end if;
  select * into req from public.catalogue_book_requests where id = p_request_id for update;
  if not found or req.format <> 'epub' or req.title_key is distinct from title_normalized
     or iw_catalogue_requests.book_key(req.author) is distinct from author_normalized then
    raise exception 'EPUB does not match the request' using errcode = '22023';
  end if;
  if req.status = 'fulfilled' then
    select * into prior from iw_catalogue_requests.fulfillments where request_id = req.id;
    if found and prior.sha256 = decode(p_sha256, 'hex') and exists (
      select 1 from public.catalogue_editions where id = prior.edition_id and published
        and format = 'epub' and size_bytes = p_size
    ) then
      return jsonb_build_object('edition_id', prior.edition_id, 'fulfilled', true);
    end if;
    raise exception 'Request already fulfilled with another edition' using errcode = '23505';
  end if;
  if req.status <> 'pending' then
    raise exception 'Request no longer pending' using errcode = '23505';
  end if;

  select sha256 into bound_sha from iw_catalogue_requests.epub_publish_jobs where request_id = req.id;
  if bound_sha is not null and bound_sha <> p_sha256 then
    raise exception 'Request is already bound to another file' using errcode = '23505';
  end if;
  if not p_finalize then
    insert into iw_catalogue_requests.epub_objects (sha256, size_bytes, title_key, author_key, language_code)
    values (p_sha256, p_size, title_normalized, author_normalized, p_language)
    on conflict (sha256) do nothing;
  end if;
  select * into obj from iw_catalogue_requests.epub_objects where sha256 = p_sha256 for update;
  if not found or obj.size_bytes <> p_size or obj.title_key <> title_normalized
     or obj.author_key <> author_normalized or obj.language_code <> p_language then
    raise exception 'EPUB object conflicts with an existing edition' using errcode = '23505';
  end if;
  if exists (
    select 1 from public.catalogue_editions as edition
    where edition.id <> obj.edition_id and edition.published and edition.format = 'epub'
      and iw_catalogue_requests.book_key(edition.title) = title_normalized
      and iw_catalogue_requests.book_key(edition.author) = author_normalized
  ) then
    raise exception 'A different edition is already published' using errcode = '23505';
  end if;

  if not p_finalize then
    insert into iw_catalogue_requests.epub_publish_jobs (request_id, sha256)
    values (req.id, p_sha256) on conflict (request_id) do nothing;
    return jsonb_build_object('edition_id', obj.edition_id, 'fulfilled', false);
  end if;
  if bound_sha is distinct from p_sha256 then
    raise exception 'Request was not reserved for this file' using errcode = '23505';
  end if;
  insert into public.catalogue_editions (id, title, author, language_code, format, size_bytes, published)
  values (obj.edition_id, req.title, req.author, obj.language_code, 'epub', obj.size_bytes, true)
  on conflict (id) do nothing;
  if not exists (
    select 1 from public.catalogue_editions as edition
    where edition.id = obj.edition_id and edition.published and edition.format = 'epub'
      and edition.size_bytes = obj.size_bytes and edition.language_code = obj.language_code
      and iw_catalogue_requests.book_key(edition.title) = title_normalized
      and iw_catalogue_requests.book_key(edition.author) = author_normalized
  ) then
    raise exception 'Catalogue metadata differs from verified object' using errcode = '23505';
  end if;
  insert into iw_catalogue_requests.fulfillments (request_id, edition_id, sha256)
  values (req.id, obj.edition_id, decode(p_sha256, 'hex'));
  update public.catalogue_book_requests set status = 'fulfilled' where id = req.id;
  return jsonb_build_object('edition_id', obj.edition_id, 'fulfilled', true);
end;
$$;
revoke all on function public.iw_dev_epub_publish(text, uuid, text, integer, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.iw_dev_epub_publish(text, uuid, text, integer, text, text, text, boolean) to service_role;

commit;
