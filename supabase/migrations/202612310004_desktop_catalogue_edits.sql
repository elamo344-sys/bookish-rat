begin;

create function public.iw_desktop_catalogue_edit(
  p_digest text, p_action text, p_targets jsonb, p_title text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  target_count integer;
  changed jsonb;
begin
  if not exists (
    select 1 from iw_catalogue_requests.direct_publishers
    where digest = p_digest and expires_at > now()
  ) then
    raise exception 'Desktop publisher forbidden' using errcode = '42501';
  end if;

  if p_action is null or p_action not in ('rename','remove')
    or jsonb_typeof(p_targets) is distinct from 'array' then
    raise exception 'Invalid catalogue action' using errcode = '22023';
  end if;
  target_count := jsonb_array_length(p_targets);
  if target_count not between 1 and 100
    or (p_action = 'rename' and (target_count <> 1 or p_title is null or length(btrim(p_title)) not between 1 and 250
      or iw_catalogue_requests.book_key(p_title) = ''))
    or (p_action = 'remove' and p_title is not null) then
    raise exception 'Invalid edition selection or title' using errcode = '22023';
  end if;

  with updated as (
    update public.catalogue_editions e
    set title = case when p_action = 'rename' then btrim(p_title) else e.title end,
        published = (p_action <> 'remove')
    from jsonb_to_recordset(p_targets) as target(id uuid, expected_title text)
    where e.id = target.id and e.title = target.expected_title and e.published
    returning e.id, e.title
  )
  select coalesce(jsonb_agg(to_jsonb(updated)), '[]'::jsonb) into changed from updated;

  if jsonb_array_length(changed) <> target_count then
    raise exception 'Catalogue selection changed. Refresh and retry.' using errcode = '23505';
  end if;
  return jsonb_build_object('action', p_action, 'editions', changed);
end;
$$;

revoke all on function public.iw_desktop_catalogue_edit(text,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.iw_desktop_catalogue_edit(text,text,jsonb,text) to service_role;

commit;
