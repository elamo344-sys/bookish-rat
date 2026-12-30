begin;

alter table public.catalogue_editions
  add column cover_url text
  check (cover_url ~ '^https://covers\.openlibrary\.org/b/id/[1-9][0-9]*-M\.jpg[?]default=false$');

commit;
