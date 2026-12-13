import { describe, it, expect } from 'vitest'
import { configurarZona } from '../src/lib/supabase'
import { fechaDeClave } from '../src/lib/calendario'
import {
  eventosDeHoy,
  loQueToca,
  genteDelTablero,
  cuentaAtras,
  proximosDias,
  listaDePersona,
  faltan,
  diaCorto,
  TOPE_HOY,
  TOPE_PROXIMOS
} from '../src/lib/tablero'

// ------------------------------------------------------------------
// El tablero de la nevera (docs/CALENDARIO.md, «El tablero»).
//
// Lo que no puede salir mal:
//
//  · a cada cual le sale UNA cosa, la que tiene sentido hacer ahora, y
//    nunca un contador;
//  · lo que ya pasó no se queda arriba tapando lo que viene;
//  · un evento de varias personas sale una vez, con sus caras;
//  · la cuenta atrás es de días señalados, no de la revisión de la caldera.
// ------------------------------------------------------------------

configurarZona('Europe/Madrid')

const HOY = '2026-12-13' // domingo
const fecha = fechaDeClave(HOY)
const a = (h, m = 0) => h * 60 + m

const ana = { id: 'ana', name: 'Ana', role: 'adulto' }
const leo = { id: 'leo', name: 'Leo', role: 'junior' }
const toby = { id: 'toby', name: 'Toby', role: 'mascota' }
const perfiles = [ana, leo, toby]

const reto = (id, extra = {}) => ({
  id, title: id, emoji: '⭐', frequency: 'diario', active: true, profile_id: 'leo', ...extra
})
const evento = (id, extra = {}) => ({
  id, titulo: id, dia: HOY, hora: null, repite: 'no', participantes: null, challenge_id: null, ...extra
})
const hecha = (challenge_id, profile_id = 'leo', status = 'aprobado') => ({
  id: 'c-' + challenge_id, challenge_id, profile_id, status, requested_at: '2026-12-13T09:00:00Z'
})

const base = { perfiles, challenges: [], plan: [], agenda: [], completions: [], fecha }

describe('lo de hoy', () => {
  const agenda = [
    evento('mercadillo', { hora: '10:00' }),
    evento('natacion', { hora: '17:30', participantes: ['leo'] }),
    evento('cena', { hora: '20:30', participantes: ['ana', 'leo'] }),
    evento('santa lucia')
  ]

  it('destaca lo siguiente, deja lo de todo el día detrás y lo pasado aparte', () => {
    const hoy = eventosDeHoy({ ...base, agenda }, a(17, 5))
    expect(hoy.filas.map((f) => f.evento.id)).toEqual(['natacion', 'cena', 'santa lucia'])
    expect(hoy.filas.map((f) => f.cuando)).toEqual(['siguiente', 'luego', 'todo el dia'])
    expect(hoy.antes.map((f) => f.evento.id)).toEqual(['mercadillo'])
    expect(hoy.mas).toBe(0)
  })

  it('un evento con duración sigue mientras dura, y no es el siguiente', () => {
    const larga = [evento('natacion', { hora: '17:30', minutos: 60 }), evento('cena', { hora: '20:30' })]
    const hoy = eventosDeHoy({ ...base, agenda: larga }, a(18, 0))
    expect(hoy.filas.map((f) => [f.evento.id, f.cuando])).toEqual([['natacion', 'ahora'], ['cena', 'siguiente']])
    expect(eventosDeHoy({ ...base, agenda: larga }, a(18, 30)).antes.map((f) => f.evento.id)).toEqual(['natacion'])
  })

  it('sin duración, se da por pasado en cuanto empieza', () => {
    expect(eventosDeHoy({ ...base, agenda }, a(17, 30)).filas[0].evento.id).toBe('cena')
  })

  it('uno de varias personas sale una vez, con sus caras', () => {
    const hoy = eventosDeHoy({ ...base, agenda }, a(17, 5))
    expect(hoy.filas.find((f) => f.evento.id === 'cena').perfilIds).toEqual(['ana', 'leo'])
    expect(hoy.filas.find((f) => f.evento.id === 'santa lucia').todos).toBe(true)
  })

  it('lo que no cabe se cuenta, y las misiones no entran', () => {
    const muchos = Array.from({ length: TOPE_HOY + 2 }, (_, i) => evento('e' + i, { hora: `18:${10 + i}` }))
    const hoy = eventosDeHoy({ ...base, challenges: [reto('cama')], agenda: muchos }, a(9))
    expect(hoy.filas).toHaveLength(TOPE_HOY)
    expect(hoy.mas).toBe(2)
  })
})

describe('lo que le toca a cada cual', () => {
  const item = (id, minutos, extra = {}) => ({
    clave: id, tipo: 'mision', reto: { id, active: true }, minutos, estado: null, ...extra
  })

  it('primero lo que cae cerca de ahora', () => {
    const items = [item('cama', null), item('mochila', a(18, 30)), item('mesa', a(20))]
    expect(loQueToca(items, a(17, 5)).clave).toBe('mochila')
  })

  it('si no hay nada cerca, lo que no tiene hora y se puede hacer ya', () => {
    const items = [item('cama', null), item('mesa', a(20))]
    expect(loQueToca(items, a(9)).clave).toBe('cama')
  })

  it('sin nada suelto, lo siguiente del día aunque falte mucho', () => {
    expect(loQueToca([item('dientes', a(8)), item('mesa', a(20))], a(12)).clave).toBe('mesa')
  })

  it('lo atrasado sale lo último, y de lo atrasado, lo más reciente', () => {
    expect(loQueToca([item('cama', a(8)), item('leer', a(17))], a(21)).clave).toBe('leer')
  })

  it('una hora después de su hora todavía le toca', () => {
    const items = [item('leer', null), item('mochila', a(18, 30))]
    expect(loQueToca(items, a(19, 20)).clave).toBe('mochila')
    expect(loQueToca(items, a(19, 31)).clave).toBe('leer')
  })

  it('ni lo hecho, ni lo pendiente de validar, ni un evento, ni lo que está en pausa', () => {
    expect(loQueToca([
      item('a', null, { estado: 'aprobada' }),
      item('b', null, { estado: 'pendiente' }),
      { clave: 'e', tipo: 'evento', evento: {}, minutos: a(18), estado: null },
      item('c', null, { reto: { id: 'c', active: false } })
    ], a(17))).toBeNull()
  })

  it('distingue haber acabado de no tener nada, y no lleva cuentas', () => {
    const gente = genteDelTablero({ ...base, challenges: [reto('cama')], completions: [hecha('cama')] }, a(10))
    expect(gente.map((g) => [g.perfil.id, g.estado])).toEqual([['ana', 'nada'], ['leo', 'listo'], ['toby', 'nada']])
    for (const g of gente) expect(Object.keys(g).sort()).toEqual(['estado', 'perfil', 'toca'])
  })

  it('el orden es el de los perfiles, se haya hecho lo que se haya hecho', () => {
    const challenges = [reto('cama'), reto('cocina', { profile_id: 'ana' })]
    const ids = (completions) => genteDelTablero({ ...base, challenges, completions }, a(10)).map((g) => g.perfil.id)
    expect(ids([])).toEqual(ids([hecha('cama'), hecha('cocina', 'ana')]))
  })
})

describe('la cuenta atrás', () => {
  it('es del día señalado más cercano: sin hora y que no sea de cada semana', () => {
    const agenda = [
      evento('caldera', { dia: '2026-12-15', hora: '09:00' }),
      evento('basura', { dia: '2026-12-01', repite: 'semanal', dias: [3] }),
      evento('nochebuena', { dia: '2025-12-24', repite: 'anual' }),
      evento('viaje', { dia: '2026-12-30' })
    ]
    const c = cuentaAtras({ agenda, fecha })
    expect([c.evento.id, c.dias]).toEqual(['nochebuena', 11])
  })

  it('lo de hoy ya no se cuenta, y lo muy lejano tampoco', () => {
    expect(cuentaAtras({ agenda: [evento('cumple')], fecha })).toBeNull()
    expect(cuentaAtras({ agenda: [evento('verano', { dia: '2027-07-01' })], fecha })).toBeNull()
  })

  it('se dice en castellano', () => {
    expect(faltan(1)).toBe('día para')
    expect(faltan(11)).toBe('días para')
  })
})

describe('estos días', () => {
  it('lo puntual desde mañana, sin lo que ya sale en la cuenta atrás', () => {
    const agenda = [
      evento('hoy', { hora: '10:00' }),
      evento('dentista', { dia: '2026-12-15', hora: '17:30', participantes: ['leo'] }),
      evento('natacion', { dia: '2026-12-02', hora: '18:00', repite: 'semanal', dias: [3] }),
      evento('nochebuena', { dia: '2026-12-24' })
    ]
    const dias = proximosDias({ ...base, agenda }, 'nochebuena')
    expect(dias.map((d) => d.item.evento.id)).toEqual(['dentista'])
    expect(diaCorto(dias[0].fecha, fecha)).toBe('Mar 15')
  })

  it('mañana se llama mañana', () => {
    expect(diaCorto(fechaDeClave('2026-12-14'), fecha)).toBe('Mañana')
  })

  it('con tope, y una misión colocada también cuenta', () => {
    const agenda = [
      { id: 'col', challenge_id: 'bano', profile_id: 'leo', dia: '2026-12-14', hora: '11:00' },
      ...Array.from({ length: 9 }, (_, i) => evento('e' + i, { dia: '2026-12-16', hora: `1${i}:00` }))
    ]
    const dias = proximosDias({ ...base, challenges: [reto('bano', { frequency: 'semanal' })], agenda })
    expect(dias).toHaveLength(TOPE_PROXIMOS)
    expect(dias[0].item.tipo).toBe('mision')
  })
})

describe('la lista de una persona', () => {
  it('separa lo que falta, lo suelto, lo hecho y las citas', () => {
    const challenges = [reto('cama'), reto('mesa', { hora: '20:00' }), reto('bano', { frequency: 'semanal' }), reto('ropa', { frequency: 'semanal' })]
    const agenda = [evento('natacion', { hora: '17:30', participantes: ['leo'] }), evento('de ana', { participantes: ['ana'] })]
    const l = listaDePersona({ ...base, challenges, agenda, completions: [hecha('cama'), hecha('ropa', 'leo', 'pendiente')], perfil: leo })
    const ids = (xs) => xs.map((i) => i.reto?.id || i.evento.id)
    expect(ids(l.porHacer)).toEqual(['mesa'])
    expect(ids(l.cuandoSea)).toEqual(['bano'])
    expect(ids(l.hecho)).toEqual(['cama', 'ropa'])
    expect(ids(l.citas)).toEqual(['natacion'])
  })

  it('lo semanal hecho otro día ni se pide ni sale como hecho hoy', () => {
    const jueves = { ...hecha('bano'), requested_at: '2026-12-10T18:00:00Z' }
    const l = listaDePersona({ ...base, challenges: [reto('bano', { frequency: 'semanal' })], completions: [jueves], perfil: leo })
    expect([l.porHacer, l.cuandoSea, l.hecho]).toEqual([[], [], []])
  })
})
