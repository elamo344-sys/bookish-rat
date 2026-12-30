begin;

create function public.iw_desktop_catalogue_languages(
  p_digest text, p_action text, p_after uuid, p_edition uuid, p_language text
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  changed uuid;
begin
  if not exists (
    select 1 from iw_catalogue_requests.direct_publishers
    where digest = p_digest and expires_at > now()
  ) then
    raise exception 'Desktop publisher forbidden' using errcode = '42501';
  end if;

  if p_action = 'list' and p_edition is null and p_language is null then
    return (
      select coalesce(jsonb_agg(to_jsonb(edition) order by edition.id), '[]'::jsonb)
      from (
        select id, title, author, format, language_code, size_bytes, added_at,
               audio_file_format, duration_seconds, narrator,
               lower(coalesce(language_code,'')) ~ '^(und|mul|mis|zxx)(-|$)|^$' as can_edit
        from public.catalogue_editions
        where published and (p_after is null or id > p_after)
        order by id limit 100
      ) as edition
    );
  end if;

  if p_action is distinct from 'set_language' or p_edition is null or p_after is not null
    or p_language is null or p_language not in ('en','es') then
    raise exception 'Invalid language update' using errcode = '22023';
  end if;

  update public.catalogue_editions
  set language_code = p_language
  where id = p_edition and published
    and lower(coalesce(language_code,'')) ~ '^(und|mul|mis|zxx)(-|$)|^$'
  returning id into changed;
  if changed is null then
    raise exception 'Edition is unavailable or has a known language' using errcode = '23505';
  end if;
  return jsonb_build_object('id', changed, 'language_code', p_language);
end;
$$;

revoke all on function public.iw_desktop_catalogue_languages(text,text,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.iw_desktop_catalogue_languages(text,text,uuid,uuid,text) to service_role;

commit;
