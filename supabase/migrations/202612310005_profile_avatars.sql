alter table public.profiles
  add column if not exists avatar_path text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_avatar_path_owner_check' and conrelid = 'public.profiles'::regclass) then
    alter table public.profiles add constraint profiles_avatar_path_owner_check
      check (avatar_path is null or avatar_path like id::text || '/%.webp');
  end if;
end $$;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Members can read profile photos') then
    create policy "Members can read profile photos" on storage.objects for select to authenticated
      using (bucket_id = 'profile-avatars');
  end if;
end $$;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Members can upload their own profile photo') then
    create policy "Members can upload their own profile photo" on storage.objects for insert to authenticated
      with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text and storage.extension(name) = 'webp');
  end if;
end $$;

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Members can remove their own profile photo') then
    create policy "Members can remove their own profile photo" on storage.objects for delete to authenticated
      using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;
