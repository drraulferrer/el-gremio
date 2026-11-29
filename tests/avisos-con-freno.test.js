import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

// ------------------------------------------------------------------
// Los avisos saben callarse (migración 062).
//
// Entre el 5 de octubre y el 26 de noviembre de 2026 nadie validó una sola
// misión y la app siguió escribiendo cada tarde: 52 «vuelve» a un junior,
// 52 «sin validar» y 53 «sin programar» a un adulto. La vista calculaba
// `ultimo_dia` desde la 019 y ninguna rama del `case` lo leía, así que el
// aviso del día cincuenta y cuatro era el mismo que el del primero.
//
// LA REGLA: mientras hay movimiento, como siempre; cuando se para, se avisa
// tras 1, 3 y 7 días completos sin actividad, y después silencio hasta que
// alguien vuelva. El «vuelve» mide a la persona; validar y programar, al
// gremio, porque la cola y el plan son de la casa.
// ------------------------------------------------------------------

const raiz = new URL('../', import.meta.url)
const leer = (f) => readFileSync(new URL(f, raiz), 'utf8')

const schema = leer('schema.sql')
const m062 = leer('migracion-062-los-avisos-saben-callarse.sql')
const notificar = leer('supabase/functions/notificar/index.ts')

const vista = (sql) => {
  const i = sql.indexOf('create or replace view public.push_pendientes')
  return sql.slice(i, sql.indexOf('grant select on public.push_pendientes', i))
}

const funcion = (sql) => {
  const i = sql.indexOf('create or replace function public.toca_avisar')
  return sql.slice(i, sql.indexOf('$fn$;', i) + 5)
}

// Postgres guarda la vista ya analizada y tira los comentarios, así que las
// dos copias pueden comentar distinto (con y sin acentos) y ser la misma
// vista. Lo que tiene que coincidir es el SQL.
const sinComentarios = (sql) => sql.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim()

describe('una sola lista de días, y es la prometida', () => {
  it('la función existe en la 062 y en schema.sql', () => {
    expect(funcion(m062)).toContain('create or replace function public.toca_avisar(p_dias_sin_actividad integer)')
    expect(funcion(schema)).toContain('create or replace function public.toca_avisar(p_dias_sin_actividad integer)')
  })

  it('avisa con actividad y tras 1, 3 y 7 días sin ella', () => {
    expect(funcion(m062)).toContain('in (0, 1, 3, 7)')
  })

  it('y un día desconocido no avisa', () => {
    // `null in (...)` es null, y un null en el `case` caería a la rama
    // siguiente sin que nadie lo decidiera.
    expect(funcion(m062)).toContain('coalesce(')
    expect(funcion(m062)).toContain(', false)')
  })

  it('las dos copias del cuerpo son idénticas y sin acentos', () => {
    // `pg_proc.prosrc` guarda los comentarios: un acento de diferencia son
    // dos funciones distintas en la base (ver ARRANQUE-SESION.md).
    expect(funcion(schema)).toBe(funcion(m062))
    expect(funcion(m062)).not.toMatch(/[áéíóúüñÁÉÍÓÚÜÑ]/)
  })

  it('fija su search_path', () => {
    expect(funcion(m062)).toContain("set search_path = ''")
  })
})

describe('la vista', () => {
  it('conserva security_invoker en las dos copias', () => {
    // `create or replace view` sin `with (...)` BORRA la opción, y sin ella
    // cualquier cuenta vería las familias de las demás.
    for (const sql of [schema, m062]) {
      expect(vista(sql)).toContain('create or replace view public.push_pendientes\nwith (security_invoker = true) as')
    }
  })

  it('las dos copias dicen lo mismo', () => {
    expect(sinComentarios(vista(schema))).toBe(sinComentarios(vista(m062)))
  })

  it('por fin lee `ultimo_dia`', () => {
    expect(vista(m062)).toContain('coalesce(a.ultimo_dia, a.alta)')
  })

  it('el «vuelve» mira la ausencia de la persona', () => {
    expect(vista(m062)).toContain("when public.toca_avisar(a.ausencia) then 'vuelve'")
    expect(vista(m062)).not.toMatch(/else 'vuelve'/)
  })

  it('el «sin validar» mira la del gremio', () => {
    expect(vista(m062)).toContain(
      "when a.role = 'adulto' and a.por_validar > 0 and public.toca_avisar(a.ausencia_gremio) then 'sin_validar'"
    )
  })

  it('la actividad del gremio cuenta misiones pedidas, resueltas y planes', () => {
    const v = vista(m062)
    expect(v).toContain('c.requested_at at time zone f.timezone')
    expect(v).toContain('c.resolved_at at time zone f.timezone')
    expect(v).toContain('pl.created_at at time zone f.timezone')
    // Sin nada de eso, cuenta desde que nació el gremio.
    expect(v).toContain('(f.created_at at time zone f.timezone)::date')
  })

  it('las columnas nuevas van al final, que es lo único que admite `create or replace view`', () => {
    const v = vista(m062)
    const final = v.slice(v.lastIndexOf('\nselect '))
    // Con la coma detrás: dentro de los `case` las mismas columnas aparecen
    // seguidas de `>`, `)` o `and`, y `indexOf` se quedaría con esas.
    const orden = ['a.racha,', 'end as motivo,', 'a.por_validar,', 'a.sin_plan_manana,', 'a.ausencia,', 'a.ausencia_gremio,', 'end as motivo_noche']
    const posiciones = orden.map((t) => final.indexOf(t))
    for (const [i, p] of posiciones.entries()) expect(p, `falta ${orden[i]}`).toBeGreaterThan(-1)
    expect([...posiciones].sort((x, y) => x - y)).toEqual(posiciones)
  })
})

describe('la noche también la decide la vista', () => {
  it('expone el motivo de la noche ya con el freno puesto', () => {
    expect(vista(m062)).toContain(
      "when a.role = 'adulto' and a.sin_plan_manana and public.toca_avisar(a.ausencia_gremio) then 'sin_programar'"
    )
  })

  it('y la función de envío solo lo lee', () => {
    // Era el único «a quién» que vivía fuera del SQL, y por eso el freno no
    // habría llegado a la noche aunque se pusiera en la vista.
    expect(notificar).toContain("franja === 'noche' ? p.motivo_noche : p.motivo")
    expect(notificar).not.toContain("p.sin_plan_manana ? 'sin_programar'")
  })
})
