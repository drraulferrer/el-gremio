// ------------------------------------------------------------------
// El tablero de la nevera: lo que se lee de un vistazo al pasar
// (docs/CALENDARIO.md, «El tablero»).
//
// Hasta la 2.45.0 la tablet abría en una columna por persona con su día
// entero. Con cinco personas la quinta se salía de la pantalla, y para
// saber qué venía había que leerlo todo. El reparto en tarjetas viene de
// The Burrow (github.com/theNetworkChuck/the-burrow, MIT): de allí se toma
// la disposición, no el código ni los dibujos.
//
// Aquí solo las cuentas, sin red y sin React. Y una regla que manda sobre
// las demás: de cada persona sale QUÉ le toca, nunca CUÁNTO lleva. La
// nevera la ve toda la casa a la vez, y ahí un «3 de 5» es un ranking.
// ------------------------------------------------------------------

import { dayKey, diaSemana } from './supabase'
import { agendaDelDia, eventoTocaEl, fechaDeClave } from './calendario'
import { diaDelGremio, moverFecha, puntualesDelDia } from './calendarioVistas'
import { esNota, pendientesDeAntes, seHace } from './apuntes'

/** Las filas de «Hoy» que caben en una tablet sin desplazar nada. */
export const TOPE_HOY = 5
export const TOPE_PROXIMOS = 4

/** Hasta dónde mira «Estos días». */
export const DIAS_PROXIMOS = 14
/** Y hasta dónde la cuenta atrás: más lejos, el número no dice nada. */
export const DIAS_CUENTA = 100

/** Una misión con hora «toca» desde dos horas antes hasta una después. */
const CERCA_ANTES = 120
const CERCA_DESPUES = 60

// ------------------------------------------------------------------
// Hoy: los eventos
// ------------------------------------------------------------------

function cuandoEs(item, ahora) {
  if (item.estado) return 'hecho'
  if (item.minutos == null) return 'todo el dia'
  if (item.minutos > ahora) return 'luego'
  // Una cita pasa; una llamada que nadie ha hecho sigue pendiente.
  if (seHace(item.evento)) return 'pendiente'
  return item.duracion && item.minutos + item.duracion > ahora ? 'ahora' : 'antes'
}

const deCuando = (filas, cuando) => filas.filter((f) => f.cuando === cuando)

/** Un recado de otro día, con la forma de los de hoy. */
const deOtroDia = (evento) => ({
  clave: `evento:${evento.id}`, tipo: 'evento', evento, minutos: null, duracion: null, estado: null,
  perfilIds: [], todos: true, cuando: 'atrasado'
})

/**
 * Los eventos de hoy, en el orden en que importan: lo que está pasando, lo
 * siguiente, lo de después, lo que se pasó de hora sin hacerse, lo de todo
 * el día y lo que quedó de otros días. Lo que ya pasó y lo tachado van
 * aparte. Las notas no salen aquí: tienen su sitio en el centro.
 *
 * @returns {{ filas: object[], mas: number, antes: object[], hechos: object[] }}
 */
export function eventosDeHoy(datos, minutosAhora) {
  const eventos = diaDelGremio(datos).items
    .filter((item) => item.tipo === 'evento' && !esNota(item.evento))
    .map((item) => ({ ...item, cuando: cuandoEs(item, minutosAhora) }))

  const [siguiente, ...despues] = deCuando(eventos, 'luego')
  const enOrden = [
    ...deCuando(eventos, 'ahora'),
    ...(siguiente ? [{ ...siguiente, cuando: 'siguiente' }] : []),
    ...despues,
    ...deCuando(eventos, 'pendiente'),
    ...deCuando(eventos, 'todo el dia'),
    ...pendientesDeAntes(datos.agenda, datos.fecha).map(deOtroDia)
  ]
  return {
    filas: enOrden.slice(0, TOPE_HOY),
    mas: Math.max(0, enOrden.length - TOPE_HOY),
    antes: deCuando(eventos, 'antes'),
    hechos: deCuando(eventos, 'hecho')
  }
}

// ------------------------------------------------------------------
// La gente: qué le toca a cada cual
// ------------------------------------------------------------------

const esMisionPendiente = (item) =>
  item.tipo === 'mision' && !item.estado && (item.reto?.active !== false || item.colocada)

/**
 * La misión que tiene sentido enseñar ahora, o null.
 *
 * No es la primera de la lista: si alguien no marca «hacer la cama», esa
 * taparía el resto del día. Va primero lo que cae cerca de ahora; después
 * lo que no tiene hora, que se puede hacer ya; después lo que falta por
 * llegar, y lo atrasado al final. Todo sigue en la lista de esa persona.
 */
export function loQueToca(items, minutosAhora) {
  const pendientes = items.filter(esMisionPendiente)
  const conHora = pendientes
    .filter((i) => i.minutos != null)
    .sort((x, y) => x.minutos - y.minutos)
  const cerca = conHora.find(
    (i) => i.minutos >= minutosAhora - CERCA_DESPUES && i.minutos <= minutosAhora + CERCA_ANTES
  )
  return (
    cerca ||
    pendientes.find((i) => i.minutos == null) ||
    conHora.find((i) => i.minutos > minutosAhora) ||
    conHora[conHora.length - 1] ||
    null
  )
}

/** Una ficha por persona, en el orden en que llegan los perfiles. */
export function genteDelTablero({ perfiles = [], ...datos }, minutosAhora) {
  return perfiles.map((perfil) => {
    const { items } = agendaDelDia({ ...datos, perfil })
    const toca = loQueToca(items, minutosAhora)
    const teniaAlgo = items.some((i) => i.tipo === 'mision')
    return { perfil, toca, estado: toca ? 'toca' : teniaAlgo ? 'listo' : 'nada' }
  })
}

// ------------------------------------------------------------------
// Lo que viene
// ------------------------------------------------------------------

/**
 * El próximo día señalado. Cuenta como señalado un evento sin hora que no
 * es de cada semana: un cumpleaños, Nochebuena, un viaje. Lo que tiene
 * hora es una cita, y para eso está «Estos días». Un recado sin hora
 * tampoco cuenta: nadie espera seis días para comprar pilas.
 */
export function cuentaAtras({ agenda = [], fecha }) {
  const senalados = agenda.filter(
    (f) => !f.challenge_id && f.titulo && !f.hora && f.repite !== 'semanal' && !seHace(f)
  )
  if (senalados.length === 0) return null
  for (let dias = 1; dias <= DIAS_CUENTA; dias += 1) {
    const dia = moverFecha('dia', fecha, dias)
    const evento = senalados.find((e) => eventoTocaEl(e, dia))
    if (evento) return { evento, dias, fecha: dia }
  }
  return null
}

/**
 * Lo puntual desde mañana, sin el evento que ya sale en la cuenta atrás, ni
 * las notas, que saldrán en el centro cuando llegue su día, ni lo tachado.
 */
export function proximosDias(datos, eventoEnCuenta = null) {
  const filas = []
  for (let n = 1; n <= DIAS_PROXIMOS && filas.length < TOPE_PROXIMOS; n += 1) {
    const dia = moverFecha('dia', datos.fecha, n)
    for (const item of puntualesDelDia({ ...datos, fecha: dia }).fichas) {
      if (item.tipo === 'evento' && (item.evento.id === eventoEnCuenta || esNota(item.evento) || item.estado)) continue
      filas.push({ clave: `${dayKey(dia)}:${item.clave}`, fecha: dia, item })
    }
  }
  return filas.slice(0, TOPE_PROXIMOS)
}

// ------------------------------------------------------------------
// La lista de una persona
// ------------------------------------------------------------------

/**
 * El día de alguien, separado en lo que le falta, lo que puede hacer
 * cuando quiera, lo que ha hecho HOY y sus citas. Lo semanal que hizo otro
 * día no sale: ni se pide otra vez ni es de hoy. Los recados y las notas
 * tampoco: son de toda la casa.
 */
export function listaDePersona({ perfil, challenges = [], plan = [], agenda = [], completions = [], fecha }) {
  const { items, cuandoSea } = agendaDelDia({ perfil, challenges, plan, agenda, completions, fecha })
  const clave = dayKey(fecha)
  const deHoy = new Set(
    completions
      .filter((c) => c.profile_id === perfil.id && c.status !== 'rechazado' && dayKey(new Date(c.requested_at)) === clave)
      .map((c) => c.challenge_id)
  )
  const misiones = items.filter((i) => i.tipo === 'mision')
  return {
    porHacer: misiones.filter((i) => !i.estado),
    cuandoSea: cuandoSea.filter((i) => !i.estado),
    hecho: [...misiones, ...cuandoSea].filter((i) => i.estado && deHoy.has(i.reto.id)),
    citas: items.filter((i) => i.tipo === 'evento' && !seHace(i.evento))
  }
}

// ------------------------------------------------------------------
// Cómo se dice
// ------------------------------------------------------------------

const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

/** «Mañana», «Mar 15». */
export function diaCorto(dia, hoy) {
  if (dayKey(dia) === dayKey(moverFecha('dia', hoy, 1))) return 'Mañana'
  return `${DIAS_CORTOS[diaSemana(dia) - 1]} ${fechaDeClave(dayKey(dia)).getUTCDate()}`
}

export const faltan = (dias) => (dias === 1 ? 'día para' : 'días para')

/** «en 25 min», «en 1 h», «en 2 h 10 min». */
export function enCuanto(minutos) {
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  return 'en ' + [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ')
}
