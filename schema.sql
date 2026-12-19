-- Run this once in Supabase: SQL Editor > New query > paste > Run

create table if not exists public.lists (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null check (char_length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id         uuid primary key default gen_random_uuid(),
  list_id    uuid not null references public.lists(id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  text       text not null check (char_length(trim(text)) > 0),
  done       boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists items_list_id_idx on public.items(list_id);

-- Row Level Security: each user can only touch their own rows
alter table public.lists enable row level security;
alter table public.items enable row level security;

drop policy if exists "own lists" on public.lists;
create policy "own lists" on public.lists
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "own items" on public.items;
create policy "own items" on public.items
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.lists l where l.id = list_id and l.user_id = auth.uid())
  );
