-- =============================================================
-- 0005 · Fase 5: Google Calendar y recordatorio
-- Correla una sola vez en Supabase → SQL Editor, después de 0004.
-- =============================================================

-- Hábitos planificados para un día según el calendario.
-- Van aparte de habit_logs: planificado NO es hecho; lo confirmás vos.
create table if not exists public.calendar_plans (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id     uuid not null references public.habits (id) on delete cascade,
  date         date not null,
  event_title  text not null,
  start_time   time,              -- null = evento de todo el día
  created_at   timestamptz not null default now(),
  unique (habit_id, date)
);
create index if not exists calendar_plans_user_date on public.calendar_plans (user_id, date);

-- Historial de sincronizaciones (para "Última sincronización: hoy 04:07").
create table if not exists public.calendar_syncs (
  id        bigint generated always as identity primary key,
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date      date not null,                       -- día (en tu zona) que se sincronizó
  ran_at    timestamptz not null default now(),
  trigger   text not null check (trigger in ('cron', 'open', 'manual')),
  ok        boolean not null,
  events    integer not null default 0,          -- eventos del día en el calendario
  matched   integer not null default 0,          -- hábitos planificados
  error     text
);
create index if not exists calendar_syncs_user_ran on public.calendar_syncs (user_id, ran_at desc);

-- Suscripciones a notificaciones push (una por dispositivo).
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);

-- RLS: las mismas 4 políticas que el resto de las tablas.
do $$
declare
  t text;
begin
  foreach t in array array['calendar_plans', 'calendar_syncs', 'push_subscriptions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()))',
      t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      t || '_delete_own', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;
