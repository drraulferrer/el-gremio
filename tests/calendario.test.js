import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { configurarZona, dayKey } from '../src/lib/supabase'
import {
  horaEnMinutos,
  textoHora,
  fechaDeClave,
  semanaDe,
  rejillaDelMes,
  eventoTocaEl,
  eventosDelDia,
  agendaDelDia,
  sePuedeMarcar,
  validarEvento,
  validarColocacion
} from '../src/lib/calendario'

// ------------------------------------------------------------------
// El calendario (docs/CALENDARIO.md): qué sale cada día, a qué hora, y
// si está hecho.
//
// Lo que defienden estos tests son las decisiones del 2-dic-2026:
//
//  1. Es una CAPA. Una diaria sale los días de su patrón, como siempre;
//     colocarla solo le cambia la hora ese día, y nunca la duplica.
//  2. Las semanales y mensuales sin día colocado van a la bandeja
//     «cuando sea»; colocadas, salen en su día y dejan la bandeja.
//  3. «Hecha» mira la fecha del calendario, no la de hoy: una semanal
//     hecha el lunes sale hecha el sábado en que estaba colocada.
//  4. Solo se marca hoy, porque `completions` no guarda para qué día
//     cuenta, solo cuándo se pidió.
//  5. Lo que no tiene hora va arriba; lo que la tiene, por orden.
// ------------------------------------------------------------------

beforeEach(() => configurarZona('Europe/Madrid'))
afterEach(() => configurarZona(null))

// 2026: el 2 de diciembre es miércoles; la semana va del lunes 30-nov al
// domingo 6-dic.
const MIERCOLES = fechaDeClave('2026-12-2')
const SABADO = fechaDeClave('2026-12-5')
const LUNES = fechaDeClave('2026-11-30')

const junior = { id: 'j', role: 'junior' }
const adulto = { id: 'a', role: 'adulto' }

const retos = [
  { id: 'cama', active: true, profile_id: 'j', frequency: 'diario', title: 'Hacer la cama', hora: '08:00:00' },
  { id: 'mesa', active: true, profile_id: 'j', frequency: 'diario', title: 'Poner la mesa', hora: '20:30:00' },
  { id: 'leer', active: true, profile_id: 'j', frequency: 'diario', title: 'Leer', hora: null },
  { id: 'lyx', active: true, profile_id: 'j', frequency: 'diario', title: 'Lunes y jueves', days: [1, 4] },
  { id: 'bano', active: true, profile_id: 'j', frequency: 'semanal', title: 'Limpiar el baño' },
  { id: 'arm', active: true, profile_id: 'j', frequency: 'mensual', title: 'Ordenar el armario' },
  { id: 'pausa', active: false, profile_id: 'j', frequency: 'diario', title: 'Pausada' },
  { id: 'menu', active: true, profile_id: null, target_roles: ['adulto'], frequency: 'semanal', title: 'Menú' }
]

const colocada = (challenge_id, dia, hora = null, profile_id = 'j') => ({
  id: `ag-${challenge_id}-${dia}`, challenge_id, profile_id, dia, hora, repite: 'no'
})

const evento = (extra) => ({
  id: 'ev', challenge_id: null, profile_id: null, titulo: 'Natación', emoji: '🏊',
  dia: '2026-12-1', hora: '17:30:00', minutos: 60, repite: 'no', participantes: null, ...extra
})

// El instante en que se pidió una misión, a mediodía de Madrid de ese día.
const pedida = (challenge_id, clave, status = 'aprobado', profile_id = 'j') => ({
  challenge_id, profile_id, status, requested_at: new Date(fechaDeClave(clave)).toISOString()
})

const ids = (r) => r.items.map((i) => (i.tipo === 'mision' ? i.reto.id : i.evento.id))

describe('las horas', () => {
  it('lee la hora de la base con y sin segundos', () => {
    expect(horaEnMinutos('08:30')).toBe(510)
    expect(horaEnMinutos('08:30:00')).toBe(510)
    expect(horaEnMinutos('00:00')).toBe(0)
  })

  it('sin hora, o con una hora imposible, es null y no cero', () => {
    // Cero sería medianoche, y lo sin hora iría al principio por error.
    expect(horaEnMinutos(null)).toBeNull()
    expect(horaEnMinutos('')).toBeNull()
    expect(horaEnMinutos('25:00')).toBeNull()
    expect(horaEnMinutos('8:61')).toBeNull()
  })

  it('se escribe como se dice, sin cero delante de la hora', () => {
    expect(textoHora('08:05:00')).toBe('8:05')
    expect(textoHora('20:30')).toBe('20:30')
    expect(textoHora(null)).toBe('')
  })
})

describe('los días del calendario', () => {
  it('una clave vuelve a ser la misma clave', () => {
    for (const k of ['2026-12-2', '2026-3-29', '2026-10-25', '2027-1-1']) {
      expect(dayKey(fechaDeClave(k))).toBe(k)
    }
  })

  it('acepta también la fecha tal como llega de la base', () => {
    expect(dayKey(fechaDeClave('2026-12-02'))).toBe('2026-12-2')
  })

  it('la semana va de lunes a domingo', () => {
    expect(semanaDe(MIERCOLES).map((d) => dayKey(d))).toEqual([
      '2026-11-30', '2026-12-1', '2026-12-2', '2026-12-3', '2026-12-4', '2026-12-5', '2026-12-6'
    ])
  })

  it('un domingo pertenece a la semana que acaba ese domingo', () => {
    const dom = fechaDeClave('2026-12-6')
    expect(dayKey(semanaDe(dom)[0])).toBe('2026-11-30')
  })

  it('el mes se dibuja en semanas completas, de lunes a domingo', () => {
    const filas = rejillaDelMes(MIERCOLES)
    expect(filas.length).toBe(5)
    expect(filas.every((f) => f.length === 7)).toBe(true)
    expect(dayKey(filas[0][0])).toBe('2026-11-30')
    expect(dayKey(filas[4][6])).toBe('2027-1-3')
  })

  it('el cambio de hora no descuadra la semana', () => {
    // El 25-oct-2026 Madrid pasa de +2 a +1. Sumar 24 h en local se come
    // o repite un día justo ahí.
    expect(semanaDe(fechaDeClave('2026-10-25')).map((d) => dayKey(d))).toEqual([
      '2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25'
    ])
  })
})

describe('los eventos y sus repeticiones', () => {
  it('uno suelto sale solo su día', () => {
    const ev = evento()
    expect(eventoTocaEl(ev, fechaDeClave('2026-12-1'))).toBe(true)
    expect(eventoTocaEl(ev, fechaDeClave('2026-12-8'))).toBe(false)
  })

  it('el semanal sin días sale el mismo día de la semana que su fecha', () => {
    const ev = evento({ repite: 'semanal' }) // el 1-dic es martes
    expect(eventoTocaEl(ev, fechaDeClave('2026-12-8'))).toBe(true)
    expect(eventoTocaEl(ev, fechaDeClave('2026-12-9'))).toBe(false)
  })

  it('el semanal con días sale esos días, y nunca antes de empezar', () => {
    const ev = evento({ repite: 'semanal', dias: [2, 4] })
    expect(eventoTocaEl(ev, fechaDeClave('2026-12-3'))).toBe(true) // jueves
    expect(eventoTocaEl(ev, fechaDeClave('2026-11-26'))).toBe(false) // jueves anterior
  })

  it('el semanal se acaba en su «hasta», que cuenta', () => {
    const ev = evento({ repite: 'semanal', hasta: '2026-12-15' })
    expect(eventoTocaEl(ev, fechaDeClave('2026-12-15'))).toBe(true)
    expect(eventoTocaEl(ev, fechaDeClave('2026-12-22'))).toBe(false)
  })

  it('el anual sale cada año el mismo día, desde el suyo', () => {
    const cumple = evento({ dia: '2026-3-14', repite: 'anual', hora: null, minutos: null })
    expect(eventoTocaEl(cumple, fechaDeClave('2027-3-14'))).toBe(true)
    expect(eventoTocaEl(cumple, fechaDeClave('2025-3-14'))).toBe(false)
    expect(eventoTocaEl(cumple, fechaDeClave('2027-3-15'))).toBe(false)
  })

  it('quien cumple el 29 de febrero lo celebra el 28 los años que no lo hay', () => {
    const cumple = evento({ dia: '2024-2-29', repite: 'anual', hora: null })
    expect(eventoTocaEl(cumple, fechaDeClave('2027-2-28'))).toBe(true)
    expect(eventoTocaEl(cumple, fechaDeClave('2028-2-29'))).toBe(true)
    expect(eventoTocaEl(cumple, fechaDeClave('2028-2-28'))).toBe(false)
  })

  it('una misión colocada no es un evento', () => {
    const agenda = [evento(), colocada('bano', '2026-12-1')]
    expect(eventosDelDia(agenda, fechaDeClave('2026-12-1')).map((e) => e.id)).toEqual(['ev'])
  })
})

describe('el día de una persona', () => {
  it('sin agenda, salen las diarias de su patrón y nada más que no toque', () => {
    const r = agendaDelDia({ perfil: junior, challenges: retos, fecha: MIERCOLES })
    expect(ids(r)).toEqual(expect.arrayContaining(['cama', 'mesa', 'leer']))
    expect(ids(r)).not.toContain('lyx') // lunes y jueves
    expect(ids(r)).not.toContain('pausa')
    expect(ids(r)).not.toContain('menu') // es de adultos
  })

  it('lo que no tiene hora va arriba, y lo demás por orden', () => {
    const r = agendaDelDia({ perfil: junior, challenges: retos, fecha: MIERCOLES })
    expect(ids(r)).toEqual(['leer', 'cama', 'mesa'])
  })

  it('colocar una diaria ese día le cambia la hora y no la duplica', () => {
    const agenda = [colocada('mesa', '2026-12-2', '07:00:00')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: MIERCOLES })
    expect(ids(r).filter((x) => x === 'mesa')).toHaveLength(1)
    expect(ids(r)).toEqual(['leer', 'mesa', 'cama'])
    expect(r.items.find((i) => i.reto.id === 'mesa').colocada).toBe(true)
  })

  it('colocada sin hora, se queda con la habitual', () => {
    const agenda = [colocada('mesa', '2026-12-2', null)]
    const r = agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: MIERCOLES })
    expect(r.items.find((i) => i.reto.id === 'mesa').minutos).toBe(20 * 60 + 30)
  })

  it('una diaria colocada un día que su patrón no toca, sale ese día', () => {
    const agenda = [colocada('lyx', '2026-12-2', '18:00')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: MIERCOLES })
    expect(ids(r)).toContain('lyx')
  })

  it('una pausada colocada sale ese día, como en el plan', () => {
    const agenda = [colocada('pausa', '2026-12-2')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: MIERCOLES })
    expect(ids(r)).toContain('pausa')
  })

  it('lo colocado para otra persona no sale', () => {
    const agenda = [colocada('bano', '2026-12-2', '11:00', 'otra')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: MIERCOLES })
    expect(ids(r)).not.toContain('bano')
  })

  it('las diarias siguen saliendo con el plan de mañana', () => {
    const plan = [{ challenge_id: 'lyx', profile_id: 'j', dia: '2026-12-02' }]
    const r = agendaDelDia({ perfil: junior, challenges: retos, plan, fecha: MIERCOLES })
    expect(ids(r)).toContain('lyx')
    expect(ids(r)).not.toContain('cama') // con plan, solo lo planificado
  })
})

describe('la bandeja «cuando sea»', () => {
  it('las semanales y mensuales sin día van a la bandeja, no al día', () => {
    const r = agendaDelDia({ perfil: junior, challenges: retos, fecha: MIERCOLES })
    expect(r.cuandoSea.map((i) => i.reto.id)).toEqual(['bano', 'arm'])
    expect(ids(r)).not.toContain('bano')
  })

  it('colocada el sábado, sale el sábado y deja la bandeja toda la semana', () => {
    const agenda = [colocada('bano', '2026-12-5', '11:00')]
    const miercoles = agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: MIERCOLES })
    const sabado = agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: SABADO })
    expect(miercoles.cuandoSea.map((i) => i.reto.id)).not.toContain('bano')
    expect(ids(miercoles)).not.toContain('bano')
    expect(ids(sabado)).toContain('bano')
  })

  it('colocada otra semana, esta semana sigue en la bandeja', () => {
    const agenda = [colocada('bano', '2026-12-12')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: MIERCOLES })
    expect(r.cuandoSea.map((i) => i.reto.id)).toContain('bano')
  })

  it('una misión de rol va a la bandeja de cada adulto', () => {
    const r = agendaDelDia({ perfil: adulto, challenges: retos, fecha: MIERCOLES })
    expect(r.cuandoSea.map((i) => i.reto.id)).toEqual(['menu'])
  })
})

describe('hecha o no, según la fecha del calendario', () => {
  it('una diaria aprobada ese día está hecha', () => {
    const completions = [pedida('cama', '2026-12-2')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, completions, fecha: MIERCOLES })
    expect(r.items.find((i) => i.reto.id === 'cama').estado).toBe('aprobada')
  })

  it('pendiente de validar se distingue de hecha', () => {
    const completions = [pedida('cama', '2026-12-2', 'pendiente')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, completions, fecha: MIERCOLES })
    expect(r.items.find((i) => i.reto.id === 'cama').estado).toBe('pendiente')
  })

  it('rechazada es como no hecha', () => {
    const completions = [pedida('cama', '2026-12-2', 'rechazado')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, completions, fecha: MIERCOLES })
    expect(r.items.find((i) => i.reto.id === 'cama').estado).toBeNull()
  })

  it('la cama de ayer no hace la de hoy', () => {
    const completions = [pedida('cama', '2026-12-1')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, completions, fecha: MIERCOLES })
    expect(r.items.find((i) => i.reto.id === 'cama').estado).toBeNull()
  })

  it('una semanal hecha el lunes sale hecha el sábado en que estaba colocada', () => {
    const agenda = [colocada('bano', '2026-12-5', '11:00')]
    const completions = [pedida('bano', '2026-11-30')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, agenda, completions, fecha: SABADO })
    expect(r.items.find((i) => i.reto.id === 'bano').estado).toBe('aprobada')
  })

  it('lo hecho por otra persona no cuenta', () => {
    const completions = [pedida('cama', '2026-12-2', 'aprobado', 'otra')]
    const r = agendaDelDia({ perfil: junior, challenges: retos, completions, fecha: MIERCOLES })
    expect(r.items.find((i) => i.reto.id === 'cama').estado).toBeNull()
  })
})

describe('los eventos en el día de cada cual', () => {
  it('un evento de todo el gremio sale a todo el mundo', () => {
    const agenda = [evento({ dia: '2026-12-2' })]
    expect(ids(agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: MIERCOLES }))).toContain('ev')
    expect(ids(agendaDelDia({ perfil: adulto, challenges: retos, agenda, fecha: MIERCOLES }))).toContain('ev')
  })

  it('con participantes, solo a quien participa', () => {
    const agenda = [evento({ dia: '2026-12-2', participantes: ['j'] })]
    expect(ids(agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: MIERCOLES }))).toContain('ev')
    expect(ids(agendaDelDia({ perfil: adulto, challenges: retos, agenda, fecha: MIERCOLES }))).not.toContain('ev')
  })

  it('un evento ocupa su sitio por hora entre las misiones', () => {
    const agenda = [evento({ dia: '2026-12-2' })] // 17:30
    const r = agendaDelDia({ perfil: junior, challenges: retos, agenda, fecha: MIERCOLES })
    expect(ids(r)).toEqual(['leer', 'cama', 'ev', 'mesa'])
    expect(r.items.find((i) => i.tipo === 'evento').duracion).toBe(60)
  })
})

describe('solo se marca hoy', () => {
  const ahora = new Date('2026-12-02T09:00:00Z')

  it('hoy sí', () => {
    expect(sePuedeMarcar(MIERCOLES, ahora)).toBe(true)
  })

  it('ni ayer ni mañana', () => {
    expect(sePuedeMarcar(fechaDeClave('2026-12-1'), ahora)).toBe(false)
    expect(sePuedeMarcar(fechaDeClave('2026-12-3'), ahora)).toBe(false)
  })

  it('a las 00:30 de Madrid ya es el día nuevo, aunque en UTC no', () => {
    expect(sePuedeMarcar(fechaDeClave('2026-12-3'), new Date('2026-12-02T23:30:00Z'))).toBe(true)
  })
})

describe('lo que la base va a rechazar, se dice antes', () => {
  const hoy = MIERCOLES

  it('un evento necesita título', () => {
    expect(validarEvento({ titulo: '  ', dia: '2026-12-10' }, hoy).ok).toBe(false)
    expect(validarEvento({ titulo: 'Dentista', dia: '2026-12-10' }, hoy).ok).toBe(true)
  })

  it('el título no pasa de 120', () => {
    expect(validarEvento({ titulo: 'x'.repeat(121), dia: '2026-12-10' }, hoy).ok).toBe(false)
  })

  it('ni más de una semana atrás ni más de 400 días adelante', () => {
    expect(validarEvento({ titulo: 'a', dia: '2026-11-24' }, hoy).ok).toBe(false)
    expect(validarEvento({ titulo: 'a', dia: '2026-11-25' }, hoy).ok).toBe(true)
    expect(validarEvento({ titulo: 'a', dia: '2028-1-6' }, hoy).ok).toBe(true)
    expect(validarEvento({ titulo: 'a', dia: '2028-1-7' }, hoy).ok).toBe(false)
  })

  it('una duración sin hora no tiene dónde empezar', () => {
    expect(validarEvento({ titulo: 'a', dia: '2026-12-10', minutos: 60 }, hoy).ok).toBe(false)
    expect(validarEvento({ titulo: 'a', dia: '2026-12-10', hora: '17:00', minutos: 60 }, hoy).ok).toBe(true)
  })

  it('la duración va de 5 minutos a un día', () => {
    expect(validarEvento({ titulo: 'a', dia: '2026-12-10', hora: '17:00', minutos: 4 }, hoy).ok).toBe(false)
    expect(validarEvento({ titulo: 'a', dia: '2026-12-10', hora: '17:00', minutos: 1441 }, hoy).ok).toBe(false)
  })

  it('una hora imposible no pasa', () => {
    expect(validarEvento({ titulo: 'a', dia: '2026-12-10', hora: '24:00' }, hoy).ok).toBe(false)
  })

  it('el «hasta» no puede ir antes de empezar', () => {
    expect(validarEvento({ titulo: 'a', dia: '2026-12-10', repite: 'semanal', hasta: '2026-12-9' }, hoy).ok).toBe(false)
  })

  it('los días de la semana solo tienen sentido si se repite cada semana', () => {
    expect(validarEvento({ titulo: 'a', dia: '2026-12-10', repite: 'no', dias: [2] }, hoy).ok).toBe(false)
    expect(validarEvento({ titulo: 'a', dia: '2026-12-10', repite: 'semanal', dias: [2, 4] }, hoy).ok).toBe(true)
  })

  it('colocar una misión pide misión, persona y fecha en rango', () => {
    expect(validarColocacion({ challenge_id: 'bano', profile_id: 'j', dia: '2026-12-5' }, hoy).ok).toBe(true)
    expect(validarColocacion({ challenge_id: 'bano', dia: '2026-12-5' }, hoy).ok).toBe(false)
    expect(validarColocacion({ challenge_id: 'bano', profile_id: 'j', dia: '2028-6-1' }, hoy).ok).toBe(false)
  })

  it('los mensajes se pueden leer en voz alta', () => {
    const r = validarEvento({ titulo: '', dia: '2026-12-10' }, hoy)
    expect(r.mensaje).toMatch(/^[A-ZÁÉÍÓÚ¿]/)
    expect(r.mensaje.endsWith('.')).toBe(true)
  })
})
