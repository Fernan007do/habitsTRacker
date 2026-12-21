-- =============================================================
-- 0006 · Fase 6: modo sin conexión y meta por sesión
-- Correla una sola vez en Supabase → SQL Editor, después de 0005.
-- Se puede volver a correr sin problema.
-- =============================================================

-- -------------------------------------------------------------
-- Meta por sesión (Estudio personal: 40 min cada vez, mínimo 20)
-- -------------------------------------------------------------
alter table public.habits add column if not exists daily_target numeric check (daily_target > 0);

-- "partial": sesión cargada que no llegó a la meta ni al mínimo. No cuenta como hecha.
alter table public.habit_logs drop constraint if exists habit_logs_status_check;
alter table public.habit_logs add constraint habit_logs_status_check
  check (status in ('done', 'minimum', 'missed', 'skipped', 'occurred', 'partial'));

update public.habits
   set daily_target = 40, minimum_value = 20
 where seed_key = 'estudio_personal' and daily_target is null;

-- -------------------------------------------------------------
-- Sin conexión: "gana el cambio más reciente"
-- changed_at = cuándo hiciste el cambio en el dispositivo (no cuándo llegó).
-- -------------------------------------------------------------
alter table public.habit_logs     add column if not exists changed_at timestamptz;
alter table public.screen_time    add column if not exists changed_at timestamptz;
alter table public.daily_checkins add column if not exists changed_at timestamptz;

update public.habit_logs     set changed_at = updated_at where changed_at is null;
update public.screen_time    set changed_at = created_at where changed_at is null;
update public.daily_checkins set changed_at = created_at where changed_at is null;

alter table public.habit_logs     alter column changed_at set default now(), alter column changed_at set not null;
alter table public.screen_time    alter column changed_at set default now(), alter column changed_at set not null;
alter table public.daily_checkins alter column changed_at set default now(), alter column changed_at set not null;

-- Marcas de borrado: si destildaste algo a las 10:00, un tilde de las 9:00
-- que llega tarde desde otro dispositivo no lo "revive".
create table if not exists public.sync_tombstones (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('habit_log')),
  key         text not null,
  changed_at  timestamptz not null,
  primary key (user_id, kind, key)
);

alter table public.sync_tombstones enable row level security;
drop policy if exists sync_tombstones_select_own on public.sync_tombstones;
drop policy if exists sync_tombstones_insert_own on public.sync_tombstones;
drop policy if exists sync_tombstones_update_own on public.sync_tombstones;
drop policy if exists sync_tombstones_delete_own on public.sync_tombstones;
create policy sync_tombstones_select_own on public.sync_tombstones
  for select to authenticated using (user_id = (select auth.uid()));
create policy sync_tombstones_insert_own on public.sync_tombstones
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy sync_tombstones_update_own on public.sync_tombstones
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy sync_tombstones_delete_own on public.sync_tombstones
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.sync_tombstones from anon;
grant select, insert, update, delete on public.sync_tombstones to authenticated;

-- -------------------------------------------------------------
-- Funciones para guardar. Corren con TUS permisos (security invoker),
-- así que RLS se aplica igual que siempre. Devuelven 'applied' o 'stale'
-- (stale = ya había un cambio más nuevo; no se pisa).
-- La hora del dispositivo nunca puede ser posterior a la del servidor:
-- un reloj adelantado no gana siempre.
-- -------------------------------------------------------------
create or replace function public.apply_habit_log(
  p_habit_id uuid, p_date date, p_status text, p_value numeric, p_changed_at timestamptz
) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_at   timestamptz := least(p_changed_at, now());
  v_key  text := p_habit_id::text || ':' || p_date::text;
  v_rows integer;
begin
  if exists (
    select 1 from public.sync_tombstones t
     where t.user_id = auth.uid() and t.kind = 'habit_log' and t.key = v_key and t.changed_at >= v_at
  ) then
    return 'stale';
  end if;

  insert into public.habit_logs as l (habit_id, date, status, value, source, changed_at)
  values (p_habit_id, p_date, p_status, p_value, 'manual', v_at)
  on conflict (habit_id, date) do update
     set status = excluded.status, value = excluded.value, source = 'manual', changed_at = excluded.changed_at
   where l.changed_at < excluded.changed_at;
  get diagnostics v_rows = row_count;
  return case when v_rows > 0 then 'applied' else 'stale' end;
end;
$$;

create or replace function public.delete_habit_log(
  p_habit_id uuid, p_date date, p_changed_at timestamptz
) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_at  timestamptz := least(p_changed_at, now());
  v_key text := p_habit_id::text || ':' || p_date::text;
begin
  if exists (
    select 1 from public.habit_logs l
     where l.habit_id = p_habit_id and l.date = p_date and l.changed_at >= v_at
  ) then
    return 'stale';
  end if;

  delete from public.habit_logs l where l.habit_id = p_habit_id and l.date = p_date;

  insert into public.sync_tombstones as t (kind, key, changed_at)
  values ('habit_log', v_key, v_at)
  on conflict (user_id, kind, key) do update
     set changed_at = greatest(t.changed_at, excluded.changed_at);
  return 'applied';
end;
$$;

create or replace function public.apply_screen_time(
  p_date date, p_platform_id uuid, p_minutes integer, p_changed_at timestamptz
) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_at   timestamptz := least(p_changed_at, now());
  v_rows integer;
begin
  insert into public.screen_time as s (date, platform_id, minutes, changed_at)
  values (p_date, p_platform_id, p_minutes, v_at)
  on conflict (user_id, date, platform_id) do update
     set minutes = excluded.minutes, changed_at = excluded.changed_at
   where s.changed_at < excluded.changed_at;
  get diagnostics v_rows = row_count;
  return case when v_rows > 0 then 'applied' else 'stale' end;
end;
$$;

create or replace function public.apply_checkin(
  p_date date, p_energy smallint, p_mood smallint, p_sleep_hours numeric, p_note text, p_changed_at timestamptz
) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_at   timestamptz := least(p_changed_at, now());
  v_rows integer;
begin
  insert into public.daily_checkins as c (date, energy, mood, sleep_hours, note, changed_at)
  values (p_date, p_energy, p_mood, p_sleep_hours, p_note, v_at)
  on conflict (user_id, date) do update
     set energy = excluded.energy, mood = excluded.mood, sleep_hours = excluded.sleep_hours,
         note = excluded.note, changed_at = excluded.changed_at
   where c.changed_at < excluded.changed_at;
  get diagnostics v_rows = row_count;
  return case when v_rows > 0 then 'applied' else 'stale' end;
end;
$$;

-- Nota de recaída con id generado en el dispositivo: reintentar no la duplica.
-- Busca el registro del hábito en el servidor (sin conexión no se conoce su id).
create or replace function public.add_slip_note(
  p_id uuid, p_habit_id uuid, p_date date, p_occurred_at timestamptz,
  p_trigger text, p_situation text, p_emotion text, p_intensity smallint, p_plan text
) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  v_log uuid;
begin
  select l.id into v_log from public.habit_logs l where l.habit_id = p_habit_id and l.date = p_date;
  if v_log is null then
    raise exception 'No existe el registro de ese día' using errcode = 'P0002';
  end if;
  insert into public.slip_notes (id, habit_log_id, occurred_at, trigger, situation, emotion, intensity, plan)
  values (p_id, v_log, least(p_occurred_at, now()), p_trigger, p_situation, p_emotion, p_intensity, p_plan)
  on conflict (id) do nothing;
  return 'applied';
end;
$$;

revoke execute on function public.apply_habit_log(uuid, date, text, numeric, timestamptz) from public, anon;
revoke execute on function public.delete_habit_log(uuid, date, timestamptz) from public, anon;
revoke execute on function public.apply_screen_time(date, uuid, integer, timestamptz) from public, anon;
revoke execute on function public.apply_checkin(date, smallint, smallint, numeric, text, timestamptz) from public, anon;
revoke execute on function public.add_slip_note(uuid, uuid, date, timestamptz, text, text, text, smallint, text) from public, anon;
grant execute on function public.apply_habit_log(uuid, date, text, numeric, timestamptz) to authenticated;
grant execute on function public.delete_habit_log(uuid, date, timestamptz) to authenticated;
grant execute on function public.apply_screen_time(date, uuid, integer, timestamptz) to authenticated;
grant execute on function public.apply_checkin(date, smallint, smallint, numeric, text, timestamptz) to authenticated;
grant execute on function public.add_slip_note(uuid, uuid, date, timestamptz, text, text, text, smallint, text) to authenticated;

-- Para que la API vea las funciones nuevas enseguida.
notify pgrst, 'reload schema';
