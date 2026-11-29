-- Migracion 062 · los avisos saben callarse.
--
-- Ejecuta este fichero en el SQL Editor de Supabase. Si empiezas de cero,
-- schema.sql ya lo incluye. Es idempotente.
--
-- ------------------------------------------------------------------
-- DE DONDE SALE ESTO
--
-- El gremio dejo de moverse el 4-oct-2026 y la app siguio escribiendo cada
-- tarde. Entre el 5-oct y el 26-nov, 53 dias, se entregaron 52 avisos de
-- "vuelve" a un junior ("Te echo de menos", "Se te echa en falta"), 52 de
-- "sin validar" y 53 de "sin programar" a un adulto. No sirvio ninguno: en
-- siete semanas no se valido nada.
--
-- La vista calculaba `ultimo_dia` desde la 019 y ninguna rama del `case` lo
-- leia, asi que el aviso del dia cincuenta y cuatro era el mismo que el del
-- primero. La propia funcion de envio lo dice en su cabecera: mandar de mas
-- es lo que hace que se silencie la app.
--
-- ------------------------------------------------------------------
-- LA REGLA
--
-- Mientras hay movimiento, como siempre. Cuando se para, se avisa tras 1, 3 y
-- 7 dias COMPLETOS sin actividad, y despues silencio hasta que alguien vuelva.
-- La lista vive en un solo sitio, `toca_avisar`, para poder cambiarla sin
-- tocar la vista.
--
-- Dos medidas, porque los avisos hablan de dos cosas distintas:
--
--   * `ausencia` es de la PERSONA: dias completos desde su ultima mision
--     aprobada, o desde que se creo el perfil si no tiene ninguna. La usa
--     "vuelve".
--   * `ausencia_gremio` es de la CASA: dias completos desde el ultimo
--     movimiento del gremio, sea una mision pedida, una resuelta o un plan
--     del dia siguiente, o desde que nacio el gremio. La usan "sin validar" y
--     "sin programar": la cola y el plan son de todos, y basta con que se
--     mueva alguien para que vuelva a tener sentido recordarlos.
--
-- "Racha en riesgo" no lleva freno porque no lo necesita: solo existe el dia
-- siguiente a haber hecho algo.
--
-- Contado en el calendario de la familia: si hoy o ayer paso algo, la
-- ausencia es 0. Asi, tras la ultima actividad se avisa ese dia y el
-- siguiente (como siempre), y despues al tercero, al quinto y al noveno dia
-- de calendario. Cinco avisos donde hubo cincuenta y dos.
--
-- ------------------------------------------------------------------
-- LA NOCHE, TAMBIEN AQUI
--
-- Hasta hoy la funcion de envio decidia el aviso de noche a partir de
-- `sin_plan_manana`. Era el unico "a quien" que vivia fuera del SQL, y por eso
-- un freno puesto solo en `motivo` no habria llegado a la noche. Ahora la
-- vista expone `motivo_noche` y la funcion solo lo lee.
--
-- ORDEN DE DESPLIEGUE: primero esto, despues la funcion (con --no-verify-jwt,
-- ver ARRANQUE-SESION.md). Al reves, la funcion nueva leeria una columna que
-- no existe y la noche se quedaria muda. La funcion vieja, en cambio, sigue
-- funcionando con esta vista: las columnas nuevas van al final y las de
-- siempre no cambian.
-- ------------------------------------------------------------------

create or replace function public.toca_avisar(p_dias_sin_actividad integer)
returns boolean
language sql
immutable
set search_path = ''
as $fn$
  -- 0 es que hay movimiento: hoy o ayer paso algo. Despues, 1, 3 y 7 dias
  -- completos sin nada, y ya no se insiste. Un null no avisa.
  select coalesce(p_dias_sin_actividad in (0, 1, 3, 7), false)
$fn$;

-- `security_invoker = true` NO es opcional, y `create or replace view` sin
-- `with (...)` la BORRA. Sin ella la vista se ejecuta con los permisos de su
-- dueno, se salta la RLS y cualquier cuenta veria las familias de las demas.
create or replace view public.push_pendientes
with (security_invoker = true) as
with hoy as (
  select f.id as family_id,
         (now() at time zone f.timezone)::date as dia,
         extract(hour from now() at time zone f.timezone)::int as hora
    from public.families f
),
actividad as (
  select p.id as profile_id,
         p.family_id,
         p.name,
         p.role,
         h.dia,
         h.hora,
         (select count(*) from public.completions c
           where c.profile_id = p.id and c.status = 'aprobado' and c.resolved_at is not null
             and (c.resolved_at at time zone f.timezone)::date = h.dia) as hechas_hoy,
         (select max((c.resolved_at at time zone f.timezone)::date) from public.completions c
           where c.profile_id = p.id and c.status = 'aprobado' and c.resolved_at is not null) as ultimo_dia,
         -- Para quien no ha hecho nada nunca: su ausencia cuenta desde el alta.
         (p.created_at at time zone f.timezone)::date as alta,
         -- El ultimo movimiento de la casa. `greatest` ignora los null: un
         -- gremio sin misiones ni planes cuenta desde que nacio.
         greatest(
           (select max(greatest((c.requested_at at time zone f.timezone)::date,
                                (c.resolved_at at time zone f.timezone)::date))
              from public.completions c
             where c.family_id = p.family_id),
           (select max((pl.created_at at time zone f.timezone)::date)
              from public.plan_diario pl
             where pl.family_id = p.family_id),
           (f.created_at at time zone f.timezone)::date
         ) as ultimo_del_gremio,
         (select count(*) from public.completions c
           where c.family_id = p.family_id and c.status = 'pendiente') as por_validar,
         public.streak_days(p.id, f.timezone) as racha,
         public.sin_mision_ese_dia(p.id, h.dia) as dia_libre,
         not exists (
           select 1 from public.plan_diario pl
            where pl.family_id = p.family_id and pl.dia = h.dia + 1
         ) as sin_plan_manana
    from public.profiles p
    join public.families f on f.id = p.family_id
    join hoy h on h.family_id = p.family_id
   where p.active
     and p.role not in ('peque','mascota')
),
ausencias as (
  -- Dias COMPLETOS sin actividad: si fue hoy o ayer, 0.
  select a.*,
         greatest(a.dia - coalesce(a.ultimo_dia, a.alta) - 1, 0) as ausencia,
         greatest(a.dia - a.ultimo_del_gremio - 1, 0) as ausencia_gremio
    from actividad a
)
select a.profile_id,
       a.family_id,
       a.name,
       a.role,
       a.dia,
       a.hora,
       a.racha,
       case
         when a.hechas_hoy > 0 then null
         when a.dia_libre and a.role <> 'adulto' then null
         when not a.dia_libre and a.racha > 0 then 'racha_riesgo'
         when a.role = 'adulto' and a.por_validar > 0 and public.toca_avisar(a.ausencia_gremio) then 'sin_validar'
         when a.dia_libre then null
         when public.toca_avisar(a.ausencia) then 'vuelve'
       end as motivo,
       a.por_validar,
       a.sin_plan_manana,
       -- Las tres siguientes, nuevas y al final: `create or replace view` no
       -- admite otra cosa. Las dos ausencias estan para poder mirar desde el
       -- editor por que alguien recibe un aviso, o por que ya no.
       a.ausencia,
       a.ausencia_gremio,
       case
         when a.role = 'adulto' and a.sin_plan_manana and public.toca_avisar(a.ausencia_gremio) then 'sin_programar'
       end as motivo_noche
  from ausencias a;

grant select on public.push_pendientes to authenticated;

-- ------------------------------------------------------------------
-- COMPROBACION
--
--   select role, motivo, motivo_noche, ausencia, ausencia_gremio
--     from public.push_pendientes order by role;
--   -- Nadie con ausencia 2, 4, 5, 6 u 8+ tiene motivo, salvo racha_riesgo.
--
--   select public.toca_avisar(d) from generate_series(0, 9) d;
--   -- t t f t f f f t f f
-- ------------------------------------------------------------------
