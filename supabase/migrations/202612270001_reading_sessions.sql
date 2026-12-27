begin;

create table public.reading_sessions (
  owner uuid not null references public.profiles (id) on delete cascade,
  id uuid not null,
  book_id uuid not null references public.books (id) on delete cascade,
  source text not null check (source in ('timer', 'manual')),
  duration_seconds integer not null check (duration_seconds > 0),
  end_page integer not null check (end_page >= 0),
  logged_at timestamptz not null default now(),
  primary key (owner, id)
);

create index reading_sessions_history_idx on public.reading_sessions (owner, book_id, logged_at desc, id desc);
create index reading_sessions_book_id_idx on public.reading_sessions (book_id);

alter table public.reading_sessions enable row level security;
revoke all on public.reading_sessions from public, anon, authenticated;
grant select on public.reading_sessions to authenticated;

create policy reading_sessions_read_own on public.reading_sessions
  for select to authenticated using (owner = (select auth.uid()));

create function public.iw_log_reading_session(
  p_session_id uuid,
  p_book_id uuid,
  p_source text,
  p_duration_seconds integer,
  p_end_page integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
  saved_session public.reading_sessions%rowtype;
  book_data jsonb;
  page_text text;
  page_total numeric;
  reading_status text;
begin
  if account_id is null then
    raise exception 'Sign in to save a reading session.' using errcode = '42501';
  end if;

  if p_session_id is null or p_book_id is null
      or p_source is null or p_source not in ('timer', 'manual')
      or p_duration_seconds is null or p_duration_seconds <= 0
      or p_end_page is null or p_end_page < 0 then
    raise exception 'Invalid reading session.' using errcode = '22023';
  end if;

  select b.data into book_data
  from public.books as b
  where b.id = p_book_id and b.owner = account_id
  for update;

  if not found then
    raise exception 'Book not found in your library.' using errcode = 'P0002';
  end if;

  insert into public.reading_sessions (owner, id, book_id, source, duration_seconds, end_page)
  values (account_id, p_session_id, p_book_id, p_source, p_duration_seconds, p_end_page)
  on conflict (owner, id) do nothing
  returning * into saved_session;

  if found then
    -- Older book records can store their page total as text or leave it empty.
    page_text := nullif(btrim(book_data ->> 'pages'), '');
    if page_text ~ '^[+]?[0-9]+([.][0-9]+)?([eE][+-]?[0-9]+)?$' then
      begin
        page_total := page_text::numeric;
      exception when numeric_value_out_of_range then
        page_total := null;
      end;
    end if;

    if page_total > 0 and p_end_page > page_total then
      raise exception 'Pages read exceeds the book length.' using errcode = '22023';
    end if;

    reading_status := case when p_end_page > 0 and p_end_page = page_total then 'Read' else 'Reading' end;
    update public.books as b
    set data = b.data || jsonb_build_object('progress', p_end_page, 'status', reading_status)
    where b.id = p_book_id and b.owner = account_id
    returning b.data into book_data;
  else
    -- A retry returns the saved session and leaves the book at its current progress.
    select s.* into strict saved_session
    from public.reading_sessions as s
    where s.owner = account_id and s.id = p_session_id;

    if saved_session.book_id <> p_book_id or saved_session.source <> p_source
        or saved_session.duration_seconds <> p_duration_seconds or saved_session.end_page <> p_end_page then
      raise exception 'This reading session was already saved with different details.' using errcode = '22023';
    end if;
  end if;

  return jsonb_build_object(
    'session', to_jsonb(saved_session),
    'book', jsonb_build_object('id', p_book_id, 'data', book_data)
  );
end;
$$;

revoke all on function public.iw_log_reading_session(uuid, uuid, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.iw_log_reading_session(uuid, uuid, text, integer, integer)
  to authenticated;

commit;
