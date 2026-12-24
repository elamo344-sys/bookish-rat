-- Run once in a new Supabase project.
create table public.profiles(id uuid primary key references auth.users on delete cascade, username text unique not null check(username ~ '^[A-Za-z0-9_]{3,30}$'), bio text not null default '');
create table public.books(id uuid primary key, owner uuid not null default auth.uid() references public.profiles on delete cascade, data jsonb not null, quotes text not null default '', check(not (data ? 'quotes')));
create table public.friendships(sender uuid references public.profiles on delete cascade default auth.uid(), recipient uuid references public.profiles on delete cascade, accepted boolean not null default false, primary key(sender,recipient), check(sender<>recipient));
create table public.recommendations(id bigint generated always as identity primary key, sender uuid not null default auth.uid() references public.profiles on delete cascade, recipient uuid not null references public.profiles on delete cascade, title text not null, message text not null default '');
alter table public.profiles enable row level security;
alter table public.books enable row level security;
alter table public.friendships enable row level security;
alter table public.recommendations enable row level security;
create policy profiles_read on public.profiles for select using(true);
create policy profiles_insert on public.profiles for insert to authenticated with check(id=auth.uid());
create policy profiles_update on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy books_own on public.books for all to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
create policy friends_read on public.friendships for select to authenticated using(auth.uid() in(sender,recipient));
create policy friends_insert on public.friendships for insert to authenticated with check(sender=auth.uid() and not accepted);
create policy friends_delete on public.friendships for delete to authenticated using(auth.uid() in(sender,recipient));
create policy friends_accept on public.friendships for update to authenticated using(recipient=auth.uid()) with check(recipient=auth.uid() and accepted);
revoke update on public.friendships from authenticated;
grant update(accepted) on public.friendships to authenticated;
create policy rec_read on public.recommendations for select to authenticated using(auth.uid() in(sender,recipient));
create policy rec_insert on public.recommendations for insert to authenticated with check(sender=auth.uid() and exists(select 1 from public.friendships f where f.accepted and ((f.sender=auth.uid() and f.recipient=recommendations.recipient) or (f.recipient=auth.uid() and f.sender=recommendations.recipient))));
-- Expose only explicitly selected public fields, never private quotes.
create function public.public_library(person uuid) returns table(id uuid,data jsonb) language sql stable security definer set search_path='' as $$ select b.id, jsonb_build_object('title',b.data->'title','author',b.data->'author','cover',b.data->'cover','status',b.data->'status','rating',b.data->'rating','review',b.data->'review') from public.books b where b.owner=person $$;
grant execute on function public.public_library(uuid) to anon,authenticated;
