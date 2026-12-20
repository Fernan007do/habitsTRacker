-- =============================================================
-- 0004 · Hora sugerida de cada hábito
-- Ordena la pantalla Hoy cronológicamente. Opcional: los que no
-- tienen hora van después, en el orden manual de Ajustes.
-- =============================================================

alter table public.habits add column if not exists time_of_day time;
