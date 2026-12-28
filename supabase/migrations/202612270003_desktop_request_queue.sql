begin;

-- This migration provisions no credentials. Enroll a worker only in its target environment.
create table iw_catalogue_requests.worker_queue_keys (
  label text primary key,
  token_digest bytea unique not null check (octet_length(token_digest) = 32),
  expires_at timestamptz not null
);
alter table iw_catalogue_requests.worker_queue_keys enable row level security;
revoke all on iw_catalogue_requests.worker_queue_keys from public, anon, authenticated;

create function public.iw_list_pending_worker_requests(
  p_after_created_at timestamptz default null,
  p_after_id uuid default null
) returns table (id uuid, title text, author text, format text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare
  token text := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-iw-worker-token';
begin
  if token is null or length(token) <> 64 or token !~ '^[0-9a-f]+$' or not exists (
    select 1 from iw_catalogue_requests.worker_queue_keys as key
    where key.token_digest = sha256(convert_to(token, 'UTF8'))
      and key.expires_at > now()
  ) then
    raise exception 'Worker credential is missing, invalid or expired.' using errcode = '42501';
  end if;
  if (p_after_created_at is null) <> (p_after_id is null) then
    raise exception 'Supply both cursor fields.' using errcode = '22023';
  end if;
  return query
    select request.id, request.title, request.author, request.format, request.status, request.created_at
    from public.catalogue_book_requests as request
    where request.status = 'pending'
      and (p_after_created_at is null or (request.created_at, request.id) > (p_after_created_at, p_after_id))
    order by request.created_at, request.id
    limit 50;
end;
$$;
revoke all on function public.iw_list_pending_worker_requests(timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.iw_list_pending_worker_requests(timestamptz, uuid) to anon, authenticated;

commit;
