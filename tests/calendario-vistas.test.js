import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { configurarZona, dayKey } from '../src/lib/supabase'
import { fechaDeClave } from '../src/lib/calendario'
import {
  isoDeFecha,
  desdeCargaAgenda,
  unirAgenda,
  diaDelGremio,
  semanaDelGremio,
  mesDelGremio,
  puntualesDelDia,
  tituloDeVista,
  moverFecha
} from '../src/lib/calendarioVistas'

// ------------------------------------------------------------------
// Las tres vistas del calendario, para todo el gremio a la vez
// (docs/CALENDARIO.md, «Las tres vistas»).
//
// `agendaDelDia` responde por una persona. Aquí se juntan todas, y hay
// tres cosas que no pueden salir mal:
//
//  1. Un evento de varias personas sale UNA vez, con sus caras, y no una
//     vez por cada participante.
//  2. La semana y el mes enseñan lo PUNTUAL (citas, eventos que no se
//     repiten cada semana y misiones colocadas en un día) y de lo que se
//     repite solo dicen que lo hay: eso se ve entrando en el día. Lo pidió
//     la familia el 2-dic, con la semana llena de «diarias de siempre».
//  3. Cargar la agenda en dos trozos (lo reciente y lo que se repite) no
//     puede duplicar una fila que esté en los dos.
// ------------------------------------------------------------------

beforeEach(() => configurarZona('Europe/Madrid'))
afterEach(() => configurarZona(null))

const MIERCOLES = fechaDeClave('2026-12-2')
const AHORA = new Date('2026-12-02T09:00:00Z')

const junior = { id: 'j', role: 'junior', name: 'Junior' }
const adulto = { id: 'a', role: 'adulto', name: 'Adulto' }
const perfiles = [adulto, junior]

const retos = [
  { id: 'cama', active: true, profile_id: 'j', frequency: 'diario', title: 'Cama', hora: '08:00' },
  { id: 'cafe', active: true, profile_id: 'a', frequency: 'diario', title: 'Café', hora: '07:30' },
  { id: 'bano', active: true, profile_id: 'j', frequency: 'semanal', title: 'Baño' }
]

const natacion = {
  id: 'nat', challenge_id: null, profile_id: null, titulo: 'Natación', emoji: '🏊',
  dia: '2026-12-1', hora: '17:30', minutos: 60, repite: 'semanal', dias: [2, 4], participantes: null
}
const banoSabado = { id: 'col', challenge_id: 'bano', profile_id: 'j', dia: '2026-12-05', hora: '11:00', repite: 'no' }
const dentista = {
  id: 'den', challenge_id: null, profile_id: null, titulo: 'Dentista', emoji: '🦷',
  dia: '2026-12-01', hora: '17:00', repite: 'no', participantes: ['j']
}
const cumple = {
  id: 'cum', challenge_id: null, profile_id: null, titulo: 'Cumple', emoji: '🎂',
  dia: '2025-12-10', hora: null, repite: 'anual', participantes: null
}

describe('las fechas que viajan a la base', () => {
  it('la fecha va con ceros, como la guarda Postgres', () => {
    expect(isoDeFecha(fechaDeClave('2026-3-7'))).toBe('2026-03-07')
  })

  it('se carga desde diez semanas atrás, que cubre el mes anterior entero', () => {
    expect(desdeCargaAgenda(AHORA)).toBe('2026-09-23')
  })

  it('juntar los dos trozos de la carga no duplica filas', () => {
    const r = unirAgenda([natacion, banoSabado], [natacion])
    expect(r.map((f) => f.id)).toEqual(['nat', 'col'])
  })

  it('y aguanta un trozo que no llegó', () => {
    expect(unirAgenda(null, [natacion]).map((f) => f.id)).toEqual(['nat'])
  })
})

describe('el día de todo el gremio', () => {
  it('junta a todo el mundo, por hora', () => {
    const r = diaDelGremio({ perfiles, challenges: retos, agenda: [], fecha: MIERCOLES })
    expect(r.items.map((i) => i.reto.id)).toEqual(['cafe', 'cama'])
    expect(r.items.map((i) => i.perfilId)).toEqual(['a', 'j'])
  })

  it('un evento de todo el gremio sale una vez y lo dice', () => {
    const r = diaDelGremio({ perfiles, challenges: retos, agenda: [natacion], fecha: fechaDeClave('2026-12-3') })
    const eventos = r.items.filter((i) => i.tipo === 'evento')
    expect(eventos).toHaveLength(1)
    expect(eventos[0].todos).toBe(true)
  })

  it('un evento de varias personas sale una vez, con sus caras', () => {
    const solo = { ...natacion, participantes: ['j', 'a'] }
    const r = diaDelGremio({ perfiles, challenges: retos, agenda: [solo], fecha: fechaDeClave('2026-12-3') })
    const eventos = r.items.filter((i) => i.tipo === 'evento')
    expect(eventos).toHaveLength(1)
    expect(eventos[0].perfilIds).toEqual(['a', 'j'])
    expect(eventos[0].todos).toBe(false)
  })

  it('con el filtro de una persona, solo lo suyo', () => {
    const r = diaDelGremio({ perfiles: [junior], challenges: retos, agenda: [], fecha: MIERCOLES })
    expect(r.items.map((i) => i.reto.id)).toEqual(['cama'])
  })

  it('la bandeja dice de quién es cada cosa', () => {
    const r = diaDelGremio({ perfiles, challenges: retos, agenda: [], fecha: MIERCOLES })
    expect(r.cuandoSea.map((i) => [i.reto.id, i.perfilId])).toEqual([['bano', 'j']])
  })
})

describe('la semana', () => {
  const semana = () =>
    semanaDelGremio({ perfiles, challenges: retos, agenda: [natacion, banoSabado, dentista], fecha: MIERCOLES, ahora: AHORA })

  it('son siete días de lunes a domingo, y sabe cuál es hoy', () => {
    const s = semana()
    expect(s.map((d) => d.clave)).toEqual(['2026-11-30', '2026-12-1', '2026-12-2', '2026-12-3', '2026-12-4', '2026-12-5', '2026-12-6'])
    expect(s.filter((d) => d.esHoy).map((d) => d.clave)).toEqual(['2026-12-2'])
  })

  it('enseña lo puntual: la cita y lo colocado, no lo semanal ni las diarias', () => {
    const s = semana()
    const martes = s[1]
    const sabado = s[5]
    expect(martes.fichas.map((f) => f.evento?.id)).toEqual(['den'])
    expect(sabado.fichas.map((f) => f.reto?.id)).toEqual(['bano'])
    expect(s[3].fichas).toHaveLength(0) // jueves: solo natación, que es semanal
  })

  it('de lo que se repite solo dice que lo hay', () => {
    expect(semana().every((d) => d.hayDeSiempre)).toBe(true)
    const soloNatacion = semanaDelGremio({ perfiles, challenges: [], agenda: [natacion], fecha: MIERCOLES, ahora: AHORA })
    expect(soloNatacion.map((d) => d.hayDeSiempre)).toEqual([false, true, false, true, false, false, false])
    const vacia = semanaDelGremio({ perfiles, challenges: [], agenda: [], fecha: MIERCOLES, ahora: AHORA })
    expect(vacia.some((d) => d.hayDeSiempre)).toBe(false)
  })
})

describe('el mes', () => {
  const mes = (extra = {}) =>
    mesDelGremio({ perfiles, challenges: retos, agenda: [natacion, banoSabado, dentista, cumple], fecha: MIERCOLES, ahora: AHORA, ...extra })

  it('semanas completas, con los días de fuera marcados', () => {
    const filas = mes()
    expect(filas).toHaveLength(5)
    expect(filas[0][0].enMes).toBe(false) // 30 de noviembre
    expect(filas[0][1].enMes).toBe(true)
  })

  it('cada día con lo puntual: la cita, el cumpleaños del año y lo colocado', () => {
    const filas = mes()
    const celda = (clave) => filas.flat().find((c) => c.clave === clave)
    expect(celda('2026-12-1').fichas.map((f) => f.evento?.id)).toEqual(['den'])
    expect(celda('2026-12-10').fichas.map((f) => f.evento?.id)).toEqual(['cum'])
    expect(celda('2026-12-5').fichas.map((f) => f.reto?.id)).toEqual(['bano'])
    expect(celda('2026-12-3').fichas).toHaveLength(0) // natación es semanal
    expect(celda('2026-12-2').esHoy).toBe(true)
  })

  it('el día elegido trae todo lo puntual, sin el tope de la celda', () => {
    const muchos = Array.from({ length: 5 }, (_, i) => ({ ...dentista, id: `e${i}`, dia: '2026-12-10' }))
    const dia = puntualesDelDia({ perfiles, challenges: retos, agenda: muchos, fecha: fechaDeClave('2026-12-10'), ahora: AHORA })
    expect(dia.fichas).toHaveLength(5)
    expect(dia.hayDeSiempre).toBe(true)
  })

  it('lo colocado para alguien de fuera del filtro no sale', () => {
    const filas = mes({ perfiles: [adulto] })
    const sabado = filas.flat().find((c) => c.clave === '2026-12-5')
    expect(sabado.fichas).toHaveLength(0)
  })

  it('una celda llena enseña tres fichas y cuántas más hay', () => {
    const muchos = Array.from({ length: 5 }, (_, i) => ({ ...natacion, id: `e${i}`, repite: 'no', dia: '2026-12-10', dias: null }))
    const celda = mes({ agenda: muchos }).flat().find((c) => c.clave === '2026-12-10')
    expect(celda.fichas).toHaveLength(3)
    expect(celda.mas).toBe(2)
  })
})

describe('el título y el paso de cada vista', () => {
  it('el día se nombra entero', () => {
    expect(tituloDeVista('dia', MIERCOLES)).toBe('miércoles, 2 de diciembre')
  })

  it('la semana, de lunes a domingo', () => {
    expect(tituloDeVista('semana', MIERCOLES)).toBe('30 nov – 6 dic')
  })

  it('el mes, con su año', () => {
    expect(tituloDeVista('mes', MIERCOLES)).toBe('diciembre de 2026')
  })

  it('cada vista avanza lo suyo', () => {
    expect(dayKey(moverFecha('dia', MIERCOLES, 1))).toBe('2026-12-3')
    expect(dayKey(moverFecha('semana', MIERCOLES, -1))).toBe('2026-11-25')
    expect(dayKey(moverFecha('mes', MIERCOLES, 1))).toBe('2027-1-1')
    expect(dayKey(moverFecha('mes', fechaDeClave('2026-1-31'), 1))).toBe('2026-2-1')
  })
})
