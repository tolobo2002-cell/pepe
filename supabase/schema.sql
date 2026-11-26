-- Planing Me · base de datos (pegar entero en Supabase → SQL Editor → Run)
-- Cada persona solo puede ver y cambiar sus propios datos (Row Level Security).

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists categories_user_idx on public.categories(user_id);

create table if not exists public.items (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists items_user_idx on public.items(user_id);

create table if not exists public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create table if not exists public.notification_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  item_id uuid,
  fire_at timestamptz not null,
  title text not null,
  body text,
  url text,
  tag text,
  sent_at timestamptz,
  unique (user_id, key)
);
create index if not exists queue_due_idx on public.notification_queue(fire_at) where sent_at is null;

-- uso diario del asistente (para el límite de mensajes por persona)
create table if not exists public.assistant_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);
alter table public.assistant_usage enable row level security;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_queue enable row level security;

do $$
declare t text;
begin
  foreach t in array array['profiles','categories','items','push_subscriptions','notification_queue'] loop
    execute format('drop policy if exists "propios datos" on public.%I', t);
    execute format('create policy "propios datos" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- sincronización en tiempo real entre dispositivos
do $$ begin
  alter publication supabase_realtime add table public.items, public.categories;
exception when others then null; end $$;

-- limpieza: avisos enviados hace más de 30 días
create or replace function public.pm_cleanup() returns void language sql as $$
  delete from public.notification_queue where sent_at < now() - interval '30 days';
$$;
