-- =============================================================
-- 0003 · Seed inicial
-- seed_user(uuid) carga perfil, categorías, hábitos, plataformas y
-- proyectos de ejemplo. Se puede volver a correr sin duplicar nada:
-- cada fila tiene un seed_key y se usa "on conflict do nothing".
-- Si renombrás o editás algo desde la app, volver a correrla NO lo pisa.
--
-- Para correrla a mano (SQL Editor):
--   select public.seed_user('<tu-user-id>');
-- Tu user id está en Authentication → Users.
-- =============================================================

create or replace function public.seed_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tz text;
begin
  insert into public.profiles (id, display_name)
  values (p_user, null)
  on conflict (id) do nothing;

  select timezone into v_tz from public.profiles where id = p_user;

  -- Categorías (colores de Google Calendar)
  insert into public.categories (user_id, seed_key, name, color, icon, sort_order) values
    (p_user, 'lectura',     'Lectura diaria',     '#7986CB', 'book-open',      10),
    (p_user, 'predicacion', 'Predicación',        '#3F51B5', 'megaphone',      20),
    (p_user, 'espiritual',  'Espiritual',         '#8E24AA', 'church',         30),
    (p_user, 'ejercicio',   'Ejercicio',          '#E5533D', 'dumbbell',       40),
    (p_user, 'guitarra',    'Guitarra',           '#E67C73', 'guitar',         50),
    (p_user, 'descanso',    'Descanso',           '#039BE5', 'moon',           60),
    (p_user, 'hogar',       'Hogar',              '#0B8043', 'house',          70),
    (p_user, 'curso',       'Curso',              '#F6BF26', 'graduation-cap', 80),
    (p_user, 'trabajo',     'Trabajo y clientes', '#F4511E', 'briefcase',      90),
    (p_user, 'evitar',      'Hábitos a evitar',   '#616161', 'ban',           100)
  on conflict (user_id, seed_key) do nothing;

  -- Hábitos
  insert into public.habits (
    user_id, seed_key, category_id, name, icon, sort_order,
    kind, measure, unit, target_value, target_period, minimum_value,
    streak_mode, calendar_keywords, auto_source
  )
  select
    p_user, h.seed_key, c.id, h.name, h.icon, h.sort_order,
    h.kind, h.measure, h.unit, h.target_value, h.target_period, h.minimum_value,
    h.streak_mode, h.keywords, h.auto_source
  from (values
    ('lectura',          'lectura',     'Lectura diaria (texto, Biblia y matutina)', 'book-open',      10, 'positive', 'boolean',  null::text, 1::numeric,  'daily',  null::numeric, 'never_miss_twice', array['Desayuno'],                                   null::text),
    ('predicacion',      'predicacion', 'Predicación',                               'megaphone',      20, 'positive', 'quantity', 'h',        13,          'weekly', null,          'strict',           array['predicación','Salida','revisitas','cartas'], null),
    ('estudio_personal', 'espiritual',  'Estudio personal',                          'book-marked',    30, 'positive', 'boolean',  null,       1,           'weekly', null,          'strict',           array['Estudio personal'],                          null),
    ('estudio_reunion',  'espiritual',  'Estudio para la reunión de entresemana',    'notebook-pen',   40, 'positive', 'boolean',  null,       2,           'weekly', null,          'strict',           array['Estudio reunión'],                           null),
    ('atalaya',          'espiritual',  'Estudio de La Atalaya',                     'book',           50, 'positive', 'boolean',  null,       1,           'weekly', null,          'strict',           array['Atalaya'],                                   null),
    ('reuniones',        'espiritual',  'Asistencia a las reuniones',                'church',         60, 'positive', 'boolean',  null,       2,           'weekly', null,          'strict',           array['Reunión'],                                   null),
    ('abdominales',      'ejercicio',   'Abdominales y pogo hops',                   'activity',       70, 'positive', 'boolean',  null,       3,           'weekly', null,          'strict',           array['Abdominales'],                               null),
    ('entrenamiento',    'ejercicio',   'Entrenamiento (torso y piernas)',           'dumbbell',       80, 'positive', 'boolean',  null,       4,           'weekly', null,          'strict',           array['Entrenamiento'],                             null),
    ('guitarra',         'guitarra',    'Guitarra',                                  'guitar',         90, 'positive', 'quantity', 'min',      20,          'daily',  5,             'never_miss_twice', array['Guitarra'],                                  null),
    ('dormir',           'descanso',    'Acostarme a horario',                       'moon',          100, 'positive', 'boolean',  null,       1,           'daily',  null,          'never_miss_twice', array['a dormir'],                                  null),
    ('limpieza',         'hogar',       'Limpieza y orden de la casa',               'house',         110, 'positive', 'boolean',  null,       1,           'weekly', null,          'strict',           array['Limpieza'],                                  null),
    ('curso',            'curso',       'Curso: material y pre-entregables',         'graduation-cap',120, 'positive', 'boolean',  null,       1,           'weekly', null,          'strict',           array['Curso'],                                     null),
    ('cliente_a',        'trabajo',     'Cliente A',                                 'briefcase',     130, 'positive', 'quantity', 'h',        3,           'weekly', null,          'strict',           array['Cliente A'],                                 null),
    ('cliente_b',        'trabajo',     'Cliente B',                                 'briefcase',     140, 'positive', 'quantity', 'h',        3,           'weekly', null,          'strict',           array['Cliente B'],                                 null),
    ('pantallas',        'evitar',      'Pantallas bajo control',                    'smartphone',    150, 'negative', 'boolean',  null,       0,           'daily',  null,          'strict',           array[]::text[],                                    'screen_time'),
    ('evitar_1',         'evitar',      'Hábito a evitar 1',                         'ban',           160, 'negative', 'boolean',  null,       0,           'daily',  null,          'strict',           array[]::text[],                                    null),
    ('evitar_2',         'evitar',      'Hábito a evitar 2',                         'ban',           170, 'negative', 'boolean',  null,       0,           'daily',  null,          'strict',           array[]::text[],                                    null),
    ('evitar_3',         'evitar',      'Hábito a evitar 3',                         'ban',           180, 'negative', 'boolean',  null,       0,           'daily',  null,          'strict',           array[]::text[],                                    null)
  ) as h(seed_key, category_key, name, icon, sort_order, kind, measure, unit, target_value, target_period, minimum_value, streak_mode, keywords, auto_source)
  join public.categories c on c.user_id = p_user and c.seed_key = h.category_key
  on conflict (user_id, seed_key) do nothing;

  -- Plataformas para el tiempo de pantalla (fase 3). Límites editables en Ajustes.
  insert into public.platforms (user_id, seed_key, name, daily_limit_minutes, sort_order) values
    (p_user, 'youtube',   'YouTube',   30, 10),
    (p_user, 'netflix',   'Netflix',   30, 20),
    (p_user, 'instagram', 'Instagram', 15, 30),
    (p_user, 'tiktok',    'TikTok',    15, 40),
    (p_user, 'otros',     'Otros',     30, 50)
  on conflict (user_id, seed_key) do nothing;

  -- Proyectos de ejemplo (fase 3)
  insert into public.projects (user_id, seed_key, name, start_date, deadline, total_units, unit_label) values
    (p_user, 'pasto', 'Cortar todo el pasto',
       (now() at time zone v_tz)::date, date '2027-01-10', 5000, 'm²'),
    (p_user, 'territorios', 'Listas de territorios',
       (now() at time zone v_tz)::date,
       (date_trunc('month', now() at time zone v_tz) + interval '1 month - 1 day')::date,
       null, 'territorios')
  on conflict (user_id, seed_key) do nothing;
end;
$$;

-- Solo se puede llamar desde el SQL Editor o desde el trigger, nunca desde la app.
revoke execute on function public.seed_user(uuid) from public, anon, authenticated;

-- Al crear un usuario nuevo en Auth, se carga todo automáticamente.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.seed_user(new.id);
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
