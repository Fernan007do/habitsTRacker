-- =============================================================
-- 0001 · Esquema
-- Pegar en Supabase → SQL Editor → Run. Correr una sola vez.
-- =============================================================

-- Perfil (1 a 1 con auth.users)
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text,
  theme         text not null default 'dark' check (theme in ('dark', 'light')),
  timezone      text not null default 'America/Argentina/Buenos_Aires',
  created_at    timestamptz not null default now()
);

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null,
  color       text not null,                 -- hex, p. ej. '#3F51B5'
  icon        text,                          -- nombre de ícono (lucide)
  sort_order  int  not null default 0,
  seed_key    text,                          -- identifica filas creadas por seed_user()
  created_at  timestamptz not null default now(),
  unique (user_id, seed_key)
);

create table public.habits (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id         uuid not null references public.categories (id) on delete restrict,
  name                text not null,
  icon                text,
  sort_order          int  not null default 0,
  active              boolean not null default true,
  archived_at         timestamptz,
  kind                text not null default 'positive' check (kind in ('positive', 'negative')),
  measure             text not null default 'boolean'  check (measure in ('boolean', 'quantity')),
  unit                text,                  -- 'h', 'min', 'veces'; nulo si es sí/no
  target_value        numeric check (target_value is null or target_value >= 0),
  target_period       text not null default 'daily' check (target_period in ('daily', 'weekly', 'monthly')),
  scheduled_weekdays  smallint[],            -- 0 = domingo … 6 = sábado; nulo = todos los días
  minimum_value       numeric check (minimum_value is null or minimum_value >= 0),
  streak_mode         text not null default 'strict' check (streak_mode in ('strict', 'never_miss_twice')),
  calendar_keywords   text[] not null default '{}',
  auto_source         text check (auto_source in ('screen_time')),  -- se calcula solo (fase 3)
  seed_key            text,
  created_at          timestamptz not null default now(),
  unique (user_id, seed_key),
  check (scheduled_weekdays is null or scheduled_weekdays <@ array[0,1,2,3,4,5,6]::smallint[])
);
create index habits_user_idx on public.habits (user_id, sort_order);

create table public.habit_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id    uuid not null references public.habits (id) on delete cascade,
  date        date not null,                 -- fecha LOCAL según profiles.timezone
  value       numeric,
  note        text,
  status      text not null check (status in ('done', 'minimum', 'missed', 'skipped', 'occurred')),
  source      text not null default 'manual' check (source in ('manual', 'calendar')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (habit_id, date)
);
create index habit_logs_user_date_idx on public.habit_logs (user_id, date);

create table public.slip_notes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_log_id  uuid not null references public.habit_logs (id) on delete cascade,
  occurred_at   timestamptz not null default now(),   -- para analizar franja horaria
  trigger       text,
  situation     text,
  emotion       text,
  intensity     smallint check (intensity between 1 and 5),
  plan          text,
  created_at    timestamptz not null default now()
);

create table public.platforms (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name                 text not null,
  daily_limit_minutes  int check (daily_limit_minutes is null or daily_limit_minutes >= 0),
  sort_order           int not null default 0,
  seed_key             text,
  created_at           timestamptz not null default now(),
  unique (user_id, seed_key)
);

create table public.screen_time (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date         date not null,
  platform_id  uuid not null references public.platforms (id) on delete cascade,
  minutes      int not null check (minutes >= 0),
  created_at   timestamptz not null default now(),
  unique (user_id, date, platform_id)
);

create table public.projects (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null,
  description   text,
  start_date    date not null default current_date,
  deadline      date,
  total_units   numeric check (total_units is null or total_units > 0),
  unit_label    text,
  status        text not null default 'active' check (status in ('active', 'done', 'archived')),
  completed_at  timestamptz,                -- para el logro "Proyecto cumplido"
  seed_key      text,
  created_at    timestamptz not null default now(),
  unique (user_id, seed_key)
);

create table public.project_progress (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id  uuid not null references public.projects (id) on delete cascade,
  date        date not null,
  units_done  numeric not null,
  note        text,
  created_at  timestamptz not null default now()
);
create index project_progress_project_idx on public.project_progress (project_id, date);

create table public.daily_checkins (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date         date not null,
  energy       smallint check (energy between 1 and 5),
  mood         smallint check (mood between 1 and 5),
  sleep_hours  numeric(4, 2) check (sleep_hours between 0 and 24),
  note         text,
  created_at   timestamptz not null default now(),
  unique (user_id, date)
);

create table public.pauses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id    uuid references public.habits (id) on delete cascade,  -- nulo = todos
  start_date  date not null,
  end_date    date not null,
  reason      text,
  created_at  timestamptz not null default now(),
  check (end_date >= start_date)
);

create table public.achievements_unlocked (
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  achievement_key  text not null,
  unlocked_at      timestamptz not null default now(),
  primary key (user_id, achievement_key)
);

-- updated_at automático en habit_logs
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger habit_logs_touch
before update on public.habit_logs
for each row execute function public.touch_updated_at();
