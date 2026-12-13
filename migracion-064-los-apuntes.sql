-- ============================================================
-- Migracion 064 · Los apuntes de la nevera
--
-- Diseno y decisiones en docs/CALENDARIO.md, «Los apuntes»
-- (13-dic-2026). La familia pidio poder apuntar desde la tablet, en un
-- dia de la semana o del mes, citas, recados, llamadas, tareas de todos y
-- cumpleanos, y notas que salgan en el tablero como un post-it.
--
-- Un apunte es un evento de `agenda` con `clase`. No hace falta otra
-- tabla: ya tiene dia, hora, RLS, tope de filas y tiempo real. Todo es
-- aditivo, y un cliente anterior los ve como eventos corrientes.
--
--   1. `agenda.clase`: que es. Null es un evento de los de siempre, de
--      los que crea un adulto desde el panel.
--
--   2. `agenda.hecho_at`: cuando se tacho un recado, una llamada o una
--      tarea, o cuando se quito una nota del tablero. Sin XP ni Talis:
--      no son de nadie en particular. Una cita y un cumpleanos no se
--      hacen, y lo que se repite tampoco: se tacharia para siempre.
--
-- El texto de una nota va entero en `nota` (280) y resumido en `titulo`
-- (120), que es lo que cabe en la semana y en el mes.
--
-- Idempotente: se puede ejecutar dos veces sin dano.
-- ============================================================

alter table public.agenda add column if not exists clase text;
alter table public.agenda add column if not exists hecho_at timestamptz;

alter table public.agenda drop constraint if exists agenda_clase_check;
alter table public.agenda add constraint agenda_clase_check check (
  clase is null
  or (clase in ('nota','cita','recado','llamada','tarea','cumple') and challenge_id is null)
);

-- El `clase is not null` no sobra: sin el, un evento sin clase daria null,
-- y un check da por bueno lo que sale null.
alter table public.agenda drop constraint if exists agenda_hecho_con_clase;
alter table public.agenda add constraint agenda_hecho_con_clase check (
  hecho_at is null
  or (clase is not null and clase in ('nota','recado','llamada','tarea') and repite = 'no')
);

-- ------------------------------------------------------------------
-- Comprobacion tras aplicar (todo deberia salir 1):
--
-- select
--   (select count(*) from information_schema.columns
--     where table_schema='public' and table_name='agenda' and column_name='clase') as clase,
--   (select count(*) from information_schema.columns
--     where table_schema='public' and table_name='agenda' and column_name='hecho_at') as hecho_at,
--   (select count(*) from pg_constraint where conname='agenda_clase_check') as check_clase,
--   (select count(*) from pg_constraint where conname='agenda_hecho_con_clase') as check_hecho;
-- ------------------------------------------------------------------
