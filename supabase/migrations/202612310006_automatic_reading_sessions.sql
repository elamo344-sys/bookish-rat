begin;

alter table public.reading_sessions
  drop constraint if exists reading_sessions_source_check;
alter table public.reading_sessions
  add constraint reading_sessions_source_check
  check (source in ('timer', 'manual', 'auto'));

create or replace function public.iw_checkpoint_reading_session(
  p_session_id uuid,
  p_book_id uuid,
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
  progress_text text;
  page_total numeric;
  current_progress numeric := 0;
  next_progress integer;
  next_status text;
begin
  if account_id is null then
    raise exception 'Sign in to save a reading session.' using errcode = '42501';
  end if;
  if p_session_id is null or p_book_id is null or p_duration_seconds is null
      or p_duration_seconds <= 0 or p_end_page is null or p_end_page < 0 then
    raise exception 'Invalid reading session.' using errcode = '22023';
  end if;

  select b.data into book_data from public.books as b
  where b.id = p_book_id and b.owner = account_id for update;
  if not found then
    raise exception 'Book not found in your library.' using errcode = 'P0002';
  end if;

  page_text := nullif(btrim(book_data ->> 'pages'), '');
  if page_text ~ '^[+]?[0-9]+([.][0-9]+)?([eE][+-]?[0-9]+)?$' then
    begin page_total := page_text::numeric;
    exception when numeric_value_out_of_range then page_total := null;
    end;
  end if;
  if page_total > 0 and p_end_page > page_total then
    raise exception 'Pages read exceeds the book length.' using errcode = '22023';
  end if;

  insert into public.reading_sessions (owner, id, book_id, source, duration_seconds, end_page)
  values (account_id, p_session_id, p_book_id, 'auto', p_duration_seconds, p_end_page)
  on conflict (owner, id) do update set
    duration_seconds = greatest(public.reading_sessions.duration_seconds, excluded.duration_seconds),
    end_page = greatest(public.reading_sessions.end_page, excluded.end_page)
  where public.reading_sessions.book_id = excluded.book_id
    and public.reading_sessions.source = 'auto'
  returning * into saved_session;
  if not found then
    raise exception 'Session ID belongs to another reading session.' using errcode = '22023';
  end if;

  progress_text := nullif(btrim(book_data ->> 'progress'), '');
  if progress_text ~ '^[+]?[0-9]+([.][0-9]+)?$' then
    begin current_progress := progress_text::numeric;
    exception when numeric_value_out_of_range then current_progress := 0;
    end;
  end if;
  next_progress := greatest(0, least(2147483647, current_progress), saved_session.end_page)::integer;
  next_status := case when book_data ->> 'status' = 'Read'
      or page_total > 0 and next_progress >= page_total then 'Read' else 'Reading' end;
  update public.books as b
  set data = b.data || jsonb_build_object('progress', next_progress, 'status', next_status)
  where b.id = p_book_id and b.owner = account_id
  returning b.data into book_data;

  return jsonb_build_object(
    'session', to_jsonb(saved_session),
    'book', jsonb_build_object('id', p_book_id, 'data', book_data)
  );
end;
$$;

revoke all on function public.iw_checkpoint_reading_session(uuid, uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.iw_checkpoint_reading_session(uuid, uuid, integer, integer)
  to authenticated;

commit;
