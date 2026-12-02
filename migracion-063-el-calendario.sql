-- ============================================================
-- Migracion 063 · El calendario y la tablet de la nevera
--
-- Diseno y decisiones en docs/CALENDARIO.md (2-dic-2026). La familia
-- pidio un calendario de dia, semana y mes donde colocar misiones y
-- eventos, con una tablet en la nevera en la que cada cual marca lo suyo.
--
-- Que anade, todo aditivo (un cliente anterior sigue funcionando):
--
--   1. `challenges.hora`: la hora habitual de una mision («hacer la
--      cama, 8:00»). Con ella el dia de la nevera se ordena solo, sin
--      colocar cada diaria a mano. Null es «sin hora».
--
--   2. Tabla `agenda`. Cada fila es UNA de dos cosas:
--        · una mision colocada: challenge_id + profile_id (para quien),
--          en un dia y, si se quiere, a una hora;
--        · un evento: titulo, emoji, participantes (null = todo el
--          gremio), dia, hora y duracion. Sin XP ni Talis, y no se marca.
--      Los eventos se repiten ('semanal' con sus dias, o 'anual'); una
--      mision colocada no, porque para eso estan sus frecuencias.
--
--   3. `completions.canal`: 'nevera' cuando se marco en la tablet. La
--      familia decidio que alli marcar cuenta en el acto, sin validacion
--      de un adulto; con esta columna siempre se puede saber que se
--      aprobo asi.
--
-- Que NO cambia: el patron semanal ni `plan_diario` («programar
-- manana»). La agenda es una capa encima, igual que el plan lo es del
-- patron. La logica que la lee vive en src/lib/calendario.js.
--
-- Idempotente: se puede ejecutar dos veces sin dano.
-- ============================================================

-- 1. La hora habitual de una mision ---------------------------------

alter table public.challenges
  add column if not exists hora time;

-- 2. El canal de lo marcado en la nevera ----------------------------

alter table public.completions
  add column if not exists canal text check (canal is null or canal in ('nevera'));

-- 3. La agenda ------------------------------------------------------

create table if not exists public.agenda (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  dia date not null,
  -- Null es «sin hora» (todo el dia): un cumpleanos no tiene hora, y
  -- obligar a poner una fabricaria datos falsos.
  hora time,
  minutos integer check (minutos is null or minutos between 5 and 1440),
  -- Mision colocada.
  challenge_id uuid references public.challenges(id) on delete cascade,
  profile_id uuid references public.profiles(id) on delete cascade,
  -- Evento.
  titulo text check (titulo is null or length(btrim(titulo)) between 1 and 120),
  emoji text check (emoji is null or length(emoji) <= 16),
  participantes uuid[] check (participantes is null or cardinality(participantes) between 1 and 30),
  repite text not null default 'no' check (repite in ('no','semanal','anual')),
  dias smallint[] check (
    dias is null
    or (cardinality(dias) between 1 and 7 and dias <@ array[1,2,3,4,5,6,7]::smallint[])
  ),
  hasta date,
  nota text check (nota is null or length(nota) <= 280),
  created_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  constraint agenda_mision_o_evento check (
    (challenge_id is not null and profile_id is not null and titulo is null
      and participantes is null and repite = 'no')
    or (challenge_id is null and profile_id is null and titulo is not null)
  ),
  constraint agenda_dias_solo_semanal check (dias is null or repite = 'semanal'),
  constraint agenda_hasta_tras_dia check (hasta is null or hasta >= dia),
  constraint agenda_minutos_con_hora check (minutos is null or hora is not null)
);

create index if not exists idx_agenda_dia on public.agenda (family_id, dia);

create unique index if not exists agenda_mision_una_vez
  on public.agenda (family_id, dia, challenge_id, profile_id)
  where challenge_id is not null;

-- 4. El tope de fechas ----------------------------------------------
--
-- De una semana atras a 400 dias adelante. `plan_diario` limita a dos
-- dias porque solo sirve para manana; aqui el eje es el ano, y el tope
-- existe por lo mismo que alli: que una cuenta no pueda insertar diez mil
-- fechas. Solo se mira cuando la fecha cambia: un evento semanal creado
-- hace un ano tiene que poder editarse sin moverle el dia.

create or replace function public.tg_agenda_en_rango()
returns trigger language plpgsql security invoker as $$
begin
  -- Editar sin mover el dia no vuelve a mirar el rango.
  if tg_op = 'UPDATE' and new.dia = old.dia then
    return new;
  end if;
  if new.dia < current_date - 7 or new.dia > current_date + 400 then
    raise exception 'agenda_fuera_de_rango: % no esta entre hace 7 dias y dentro de 400', new.dia
      using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists agenda_en_rango on public.agenda;
create trigger agenda_en_rango before insert or update on public.agenda
  for each row execute function public.tg_agenda_en_rango();

-- 5. RLS, grants, tope de filas y tiempo real -----------------------

alter table public.agenda enable row level security;

drop policy if exists familia_miembro on public.agenda;
create policy familia_miembro on public.agenda
  for all to authenticated
  using (family_id in (select public.mis_gremios()))
  with check (family_id in (select public.mis_gremios()));

-- Las tablas nuevas no heredan los grants de siempre (leccion de la 028).
grant select on public.agenda to anon;
grant select, insert, update, delete on public.agenda to authenticated;

drop trigger if exists tope_agenda on public.agenda;
create trigger tope_agenda before insert on public.agenda
  for each row execute function public.tg_tope_filas('3000');

-- La nevera se entera de lo que se coloca desde un movil.
do $$ begin alter publication supabase_realtime add table public.agenda; exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------------
-- Comprobacion tras aplicar (todo deberia salir 1):
--
-- select
--   (select count(*) from information_schema.columns
--     where table_name='challenges' and column_name='hora') as hora,
--   (select count(*) from information_schema.columns
--     where table_name='completions' and column_name='canal') as canal,
--   (select count(*) from pg_policies
--     where schemaname='public' and tablename='agenda' and policyname='familia_miembro') as rls,
--   (select count(*) from pg_trigger
--     where tgname='tope_agenda' and not tgisinternal) as tope,
--   (select count(*) from pg_trigger
--     where tgname='agenda_en_rango' and not tgisinternal) as rango,
--   (select count(*) from pg_publication_tables
--     where pubname='supabase_realtime' and tablename='agenda') as realtime;
-- ------------------------------------------------------------------
