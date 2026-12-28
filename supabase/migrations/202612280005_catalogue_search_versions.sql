-- Deploy the RPCs before the audio-aware Add book client.
begin;

create function iw_catalogue_requests.search_editions(term text, formats text[])
returns setof public.catalogue_editions
language sql stable security invoker set search_path = ''
as $$
  select e.*
  from public.catalogue_editions e
  where e.published
    and e.format = any(formats)
    and length(trim(term)) between 1 and 160
    and not exists (
      select 1
      from regexp_split_to_table(lower(trim(term)), '[[:space:]]+') as t(word)
      where strpos(lower(concat_ws(' ', e.title, e.author, e.isbn, replace(e.isbn, '-', ''))), t.word) = 0
    )
  order by e.title, e.id
  limit 25
$$;
revoke all on function iw_catalogue_requests.search_editions(text, text[]) from public, anon, authenticated;
grant execute on function iw_catalogue_requests.search_editions(text, text[]) to authenticated;

create or replace function public.search_catalogue(term text)
returns setof public.catalogue_editions
language sql stable security invoker set search_path = ''
as $$
  select * from iw_catalogue_requests.search_editions(term, array['epub', 'pdf'])
$$;
revoke all on function public.search_catalogue(text) from public, anon, authenticated;
grant execute on function public.search_catalogue(text) to authenticated;

create function public.search_catalogue_v2(term text)
returns setof public.catalogue_editions
language sql stable security invoker set search_path = ''
as $$
  select * from iw_catalogue_requests.search_editions(term, array['epub', 'pdf', 'audiobook'])
$$;
revoke all on function public.search_catalogue_v2(text) from public, anon, authenticated;
grant execute on function public.search_catalogue_v2(text) to authenticated;

commit;
