begin;

alter table public.catalogue_book_requests
  drop constraint catalogue_book_requests_status_check,
  add constraint catalogue_book_requests_status_check
    check (status in ('pending', 'reviewed', 'fulfilled'));

-- This table is writable only through the server-side or operator workflow.
-- Existing reader and administrator policies are unchanged.
create table iw_catalogue_requests.fulfillments (
  request_id uuid primary key references public.catalogue_book_requests (id) on delete cascade,
  edition_id uuid not null references public.catalogue_editions (id) on delete restrict,
  sha256 bytea not null check (octet_length(sha256) = 32),
  verified_at timestamptz not null default now()
);
alter table iw_catalogue_requests.fulfillments enable row level security;
revoke all on iw_catalogue_requests.fulfillments from public, anon, authenticated;

commit;
