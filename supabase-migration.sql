-- =====================================================================
-- Planner App v2 — Supabase Migration (Idempotent & Backward-Compatible)
-- Run this in Supabase SQL Editor. Safe to run on existing planner_docs.
-- =====================================================================

-- 1. Core table (keeps existing planner_docs schema 100% compatible)
create table if not exists public.planner_docs (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- 2. Composite index for incremental sync (user_id + updated_at cursor)
create index if not exists idx_planner_docs_user_updated
  on public.planner_docs (user_id, updated_at desc);

-- 3. Guard against oversized JSONB payloads (512 KB cap per doc)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_planner_docs_data_size'
      and conrelid = 'public.planner_docs'::regclass
  ) then
    alter table public.planner_docs
      add constraint chk_planner_docs_data_size
      check (octet_length(data::text) <= 524288);
  end if;
end $$;

-- 4. Enable REPLICA IDENTITY FULL so Realtime DELETE payloads include old.key
alter table public.planner_docs replica identity full;

-- 5. Server-side updated_at trigger (prevents client clock skew)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_planner_docs_updated_at on public.planner_docs;
create trigger trg_planner_docs_updated_at
  before insert or update on public.planner_docs
  for each row execute function public.set_updated_at();

-- 6. Strict Row Level Security (RLS)
alter table public.planner_docs enable row level security;

drop policy if exists "planner_docs_select_own" on public.planner_docs;
create policy "planner_docs_select_own"
  on public.planner_docs for select
  using (auth.uid() = user_id);

drop policy if exists "planner_docs_insert_own" on public.planner_docs;
create policy "planner_docs_insert_own"
  on public.planner_docs for insert
  with check (auth.uid() = user_id);

drop policy if exists "planner_docs_update_own" on public.planner_docs;
create policy "planner_docs_update_own"
  on public.planner_docs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "planner_docs_delete_own" on public.planner_docs;
create policy "planner_docs_delete_own"
  on public.planner_docs for delete
  using (auth.uid() = user_id);

-- 7. Ensure Realtime publication includes planner_docs
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'planner_docs'
  ) then
    alter publication supabase_realtime add table public.planner_docs;
  end if;
end $$;

-- =====================================================================
-- Optional: Tables for future Server-Side Web Push Notifications
-- (Ready whenever you want background push alerts via Edge Functions)
-- =====================================================================

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions_own" on public.push_subscriptions;
create policy "push_subscriptions_own"
  on public.push_subscriptions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.scheduled_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  fire_at timestamptz not null,
  sent boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_scheduled_reminders_pending
  on public.scheduled_reminders (fire_at)
  where sent = false;

alter table public.scheduled_reminders enable row level security;

drop policy if exists "scheduled_reminders_own" on public.scheduled_reminders;
create policy "scheduled_reminders_own"
  on public.scheduled_reminders for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
