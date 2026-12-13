import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { CLASES } from '../src/lib/apuntes'

// ------------------------------------------------------------------
// La agenda en la base (migración 063, docs/CALENDARIO.md).
//
// Las reglas que importan viven en la base y no en la interfaz, como en
// el resto del proyecto: que una fila sea misión O evento y nunca las dos
// cosas, que la fecha tenga un tope, que haya tope de filas por gremio y
// que la nevera se entere en tiempo real. Y la disciplina de las dos
// copias: lo que dice la migración lo dice también `schema.sql`.
// ------------------------------------------------------------------

const raiz = new URL('../', import.meta.url)
const leer = (f) => readFileSync(new URL(f, raiz), 'utf8')

const schema = leer('schema.sql')
const m063 = leer('migracion-063-el-calendario.sql')

const sinComentarios = (sql) => sql.replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim()

const tabla = (sql) => {
  const i = sql.indexOf('create table if not exists public.agenda (')
  return i < 0 ? '' : sql.slice(i, sql.indexOf('\n);', i) + 3)
}

const funcionRango = (sql) => {
  const i = sql.indexOf('create or replace function public.tg_agenda_en_rango()')
  return i < 0 ? '' : sql.slice(i, sql.indexOf('end $$;', i) + 7)
}

describe('la tabla', () => {
  it('existe en la 063 y en schema.sql, y es la misma', () => {
    expect(tabla(m063)).not.toBe('')
    expect(sinComentarios(tabla(schema))).toBe(sinComentarios(tabla(m063)))
  })

  it('una fila es una misión colocada o un evento, nunca las dos cosas', () => {
    const t = sinComentarios(tabla(m063))
    expect(t).toContain('constraint agenda_mision_o_evento check')
    expect(t).toContain('challenge_id is not null and profile_id is not null and titulo is null')
    expect(t).toContain('challenge_id is null and profile_id is null and titulo is not null')
  })

  it('una misión colocada no se repite: para eso están las frecuencias', () => {
    expect(sinComentarios(tabla(m063))).toContain("participantes is null and repite = 'no'")
  })

  it('se repite solo de tres maneras', () => {
    expect(sinComentarios(tabla(m063))).toContain("repite in ('no','semanal','anual')")
  })

  it('los días de la semana son los de challenges.days', () => {
    expect(sinComentarios(tabla(m063))).toContain('dias <@ array[1,2,3,4,5,6,7]::smallint[]')
  })

  it('una duración necesita hora, y va de 5 minutos a un día', () => {
    const t = sinComentarios(tabla(m063))
    expect(t).toContain('minutos between 5 and 1440')
    expect(t).toContain('minutos is null or hora is not null')
  })

  it('el título tiene el mismo límite que el de una misión', () => {
    expect(sinComentarios(tabla(m063))).toContain('length(btrim(titulo)) between 1 and 120')
  })

  it('la misma misión, a la misma persona, el mismo día, una vez', () => {
    for (const sql of [m063, schema]) {
      expect(sinComentarios(sql)).toContain(
        'create unique index if not exists agenda_mision_una_vez on public.agenda (family_id, dia, challenge_id, profile_id) where challenge_id is not null'
      )
    }
  })
})

describe('el tope de fechas', () => {
  it('existe en las dos copias y es el mismo', () => {
    expect(funcionRango(m063)).not.toBe('')
    expect(sinComentarios(funcionRango(schema))).toBe(sinComentarios(funcionRango(m063)))
  })

  it('va de una semana atrás a 400 días adelante, como dice la interfaz', () => {
    const f = sinComentarios(funcionRango(m063))
    expect(f).toContain('current_date - 7')
    expect(f).toContain('current_date + 400')
  })

  it('solo mira la fecha cuando cambia, para no bloquear un evento antiguo que se repite', () => {
    expect(sinComentarios(funcionRango(m063))).toContain("tg_op = 'UPDATE' and new.dia = old.dia")
  })
})

describe('permisos, tope y tiempo real', () => {
  for (const [nombre, sql] of [['063', m063], ['schema.sql', schema]]) {
    const s = sinComentarios(sql)

    it(`RLS de familia en ${nombre}`, () => {
      expect(s).toContain('alter table public.agenda enable row level security')
    })

    it(`tope de 3.000 filas por gremio en ${nombre}`, () => {
      expect(s).toContain('create trigger tope_agenda before insert on public.agenda for each row execute function public.tg_tope_filas(\'3000\')')
    })

    it(`la nevera se entera en tiempo real en ${nombre}`, () => {
      expect(s).toContain('alter publication supabase_realtime add table public.agenda')
    })

    it(`grants explícitos en ${nombre} (las tablas nuevas no los heredan)`, () => {
      expect(s).toContain('grant select, insert, update, delete on public.agenda to authenticated')
    })

    it(`la hora habitual de una misión en ${nombre}`, () => {
      expect(s).toContain('alter table public.challenges add column if not exists hora time')
    })

    it(`el canal de lo marcado en la nevera en ${nombre}`, () => {
      expect(s).toContain("alter table public.completions add column if not exists canal text check (canal is null or canal in ('nevera'))")
    })
  }

  it('la política es la de siempre: miembros del gremio', () => {
    const s = sinComentarios(m063)
    expect(s).toContain('create policy familia_miembro on public.agenda for all to authenticated')
    expect(s).toContain('using (family_id in (select public.mis_gremios()))')
  })

  it('en schema.sql, agenda entra en la lista del bucle de políticas', () => {
    const i = schema.indexOf("foreach t in array array['profiles'")
    const linea = schema.slice(i, schema.indexOf('\n', i))
    expect(linea).toContain("'agenda'")
  })
})

// ------------------------------------------------------------------
// Los apuntes (migración 064)
// ------------------------------------------------------------------
describe('los apuntes de la nevera', () => {
  const m064 = leer('migracion-064-los-apuntes.sql')
  const parte = (sql, desde) => {
    const s = sinComentarios(sql)
    const i = s.indexOf(desde)
    return i < 0 ? '' : s.slice(i, s.indexOf(';', i) + 1)
  }
  const PIEZAS = [
    'alter table public.agenda add column if not exists clase',
    'alter table public.agenda add column if not exists hecho_at',
    'alter table public.agenda add constraint agenda_clase_check',
    'alter table public.agenda add constraint agenda_hecho_con_clase'
  ]

  for (const pieza of PIEZAS) {
    it(`${pieza.split(' ').at(-1)} dice lo mismo en la 064 y en schema.sql`, () => {
      expect(parte(m064, pieza)).not.toBe('')
      expect(parte(schema, pieza)).toBe(parte(m064, pieza))
    })
  }

  it('las clases son las de la interfaz', () => {
    const check = parte(m064, PIEZAS[2])
    for (const c of CLASES) expect(check).toContain(`'${c.id}'`)
  })

  it('solo se tacha lo que se hace, y un evento sin clase no se cuela por ser null', () => {
    const check = parte(m064, PIEZAS[3])
    expect(check).toContain('clase is not null and clase in')
    for (const c of CLASES) expect(check.includes(`'${c.id}'`), c.id).toBe(c.seHace)
  })
})
