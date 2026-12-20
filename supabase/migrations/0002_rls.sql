-- =============================================================
-- 0002 · Row Level Security
-- Cada fila solo la ve y la toca su dueño: user_id = auth.uid().
-- =============================================================

-- profiles usa "id" en lugar de "user_id"
alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "profiles_delete_own" on public.profiles
  for delete to authenticated using (id = (select auth.uid()));

-- El resto de las tablas: las mismas 4 políticas sobre user_id
do $$
declare
  t text;
begin
  foreach t in array array[
    'categories', 'habits', 'habit_logs', 'slip_notes', 'platforms',
    'screen_time', 'projects', 'project_progress', 'daily_checkins',
    'pauses', 'achievements_unlocked'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);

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
  end loop;
end;
$$;

-- Permisos de tabla: solo usuarios logueados. Los anónimos no tocan nada.
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

-- Verificación (debería devolver 0 filas): tablas públicas sin RLS
-- select tablename from pg_tables where schemaname = 'public' and not rowsecurity;
