-- Development only. Requires 202612280003_dev_catalogue_audiobooks.sql.
begin;

create table iw_catalogue_requests.audio_publishers (
  digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null
);
create table iw_catalogue_requests.audio_objects (
  sha256 text primary key check (sha256 ~ '^[0-9a-f]{64}$'),
  edition_id uuid not null unique default gen_random_uuid(),
  size_bytes integer not null check (size_bytes between 1 and 104857600),
  file_format text not null check (file_format in ('mp3', 'm4b')),
  title_key text not null,
  author_key text not null,
  unique (title_key, author_key)
);
create table iw_catalogue_requests.audio_jobs (
  request_id uuid primary key references public.catalogue_book_requests (id) on delete cascade,
  sha256 text not null references iw_catalogue_requests.audio_objects (sha256)
);
alter table iw_catalogue_requests.audio_publishers enable row level security;
alter table iw_catalogue_requests.audio_objects enable row level security;
alter table iw_catalogue_requests.audio_jobs enable row level security;
revoke all on iw_catalogue_requests.audio_publishers, iw_catalogue_requests.audio_objects,
  iw_catalogue_requests.audio_jobs from public, anon, authenticated;

create function public.iw_dev_audiobook_publish(
  p_digest text, p_request_id uuid, p_sha256 text, p_size integer,
  p_format text, p_duration integer, p_narrator text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  req public.catalogue_book_requests%rowtype;
  obj iw_catalogue_requests.audio_objects%rowtype;
  bound_sha text;
  author_normalized text;
begin
  if not exists (
    select 1 from iw_catalogue_requests.audio_publishers where digest = p_digest and expires_at > now()
  ) then
    raise exception 'Publisher forbidden' using errcode = '42501';
  end if;
  if p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$'
     or p_size is null or p_size not between 1 and 104857600
     or p_format is null or p_format not in ('mp3', 'm4b')
     or (p_duration is not null and p_duration not between 1 and 604800)
     or (p_narrator is not null and length(btrim(p_narrator)) not between 1 and 250) then
    raise exception 'Invalid audiobook metadata' using errcode = '22023';
  end if;

  select * into req from public.catalogue_book_requests where id = p_request_id for update;
  if not found or req.format <> 'audiobook' or req.status not in ('pending', 'fulfilled') then
    raise exception 'Audiobook request is not active' using errcode = '22023';
  end if;
  author_normalized := iw_catalogue_requests.book_key(req.author);
  select sha256 into bound_sha from iw_catalogue_requests.audio_jobs where request_id = req.id;
  if (bound_sha is not null and bound_sha <> p_sha256) or
     (bound_sha is null and (p_duration is not null or req.status = 'fulfilled')) then
    raise exception 'Audiobook request conflicts with its reservation' using errcode = '23505';
  end if;
  if bound_sha is null then
    insert into iw_catalogue_requests.audio_objects (sha256, size_bytes, file_format, title_key, author_key)
    values (p_sha256, p_size, p_format, req.title_key, author_normalized)
    on conflict (sha256) do nothing;
  end if;
  select * into obj from iw_catalogue_requests.audio_objects where sha256 = p_sha256 for update;
  if not found or obj.size_bytes <> p_size or obj.file_format <> p_format
     or obj.title_key <> req.title_key or obj.author_key <> author_normalized then
    raise exception 'Audiobook reservation differs from this file' using errcode = '23505';
  end if;
  if req.status = 'fulfilled' then
    if not exists (
      select 1 from iw_catalogue_requests.fulfillments f
      join public.catalogue_editions e on e.id = f.edition_id
      where f.request_id = req.id and f.sha256 = decode(p_sha256, 'hex')
        and e.id = obj.edition_id and e.published and e.format = 'audiobook'
        and e.audio_file_format = p_format and e.size_bytes = p_size
    ) then
      raise exception 'Audiobook receipt no longer matches the catalogue' using errcode = '23505';
    end if;
    return jsonb_build_object('edition_id', obj.edition_id, 'fulfilled', true);
  end if;
  if exists (
    select 1 from public.catalogue_editions e where e.id <> obj.edition_id and e.published
      and e.format = 'audiobook' and iw_catalogue_requests.book_key(e.title) = req.title_key
      and iw_catalogue_requests.book_key(e.author) = author_normalized
  ) then
    raise exception 'A different audiobook is published for this request' using errcode = '23505';
  end if;
  if p_duration is null then
    insert into iw_catalogue_requests.audio_jobs values (req.id, p_sha256) on conflict (request_id) do nothing;
    return jsonb_build_object('edition_id', obj.edition_id, 'fulfilled', false,
      'title', req.title, 'author', req.author);
  end if;

  insert into public.catalogue_editions
    (id, title, author, language_code, format, size_bytes, published, audio_file_format, duration_seconds, narrator)
  values (obj.edition_id, req.title, req.author, 'und', 'audiobook', p_size, true, p_format, p_duration, p_narrator)
  on conflict (id) do nothing;
  if not exists (
    select 1 from public.catalogue_editions e where e.id = obj.edition_id and e.published
      and e.format = 'audiobook' and e.audio_file_format = p_format and e.size_bytes = p_size
      and e.duration_seconds = p_duration and e.narrator is not distinct from p_narrator
      and iw_catalogue_requests.book_key(e.title) = req.title_key
      and iw_catalogue_requests.book_key(e.author) = author_normalized
  ) then
    raise exception 'Catalogue metadata differs from verified audiobook' using errcode = '23505';
  end if;
  insert into iw_catalogue_requests.fulfillments (request_id, edition_id, sha256)
  values (req.id, obj.edition_id, decode(p_sha256, 'hex'));
  update public.catalogue_book_requests set status = 'fulfilled' where id = req.id;
  return jsonb_build_object('edition_id', obj.edition_id, 'fulfilled', true);
end;
$$;
revoke all on function public.iw_dev_audiobook_publish(text, uuid, text, integer, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.iw_dev_audiobook_publish(text, uuid, text, integer, text, integer, text)
  to service_role;

commit;
