// ------------------------------------------------------------------
// Los apuntes: lo que se escribe en la nevera (docs/CALENDARIO.md, «Los
// apuntes», migración 064).
//
// Un apunte es un evento de la agenda con `clase`. Dos cosas lo separan de
// los eventos que crea un adulto en el panel:
//
//   · se apunta sin PIN, porque no da XP ni Talis y no manda nada a nadie;
//   · los que se hacen (un recado, una llamada, una tarea de todos) se
//     tachan. No son de una persona, así que nadie queda señalado por no
//     haberlos hecho.
//
// La nota es aparte: sale en el tablero como un post-it desde su día y se
// queda hasta que alguien la quita.
// ------------------------------------------------------------------

import { dayKey } from './supabase'
import { diaDe, fechaDeClave, horaEnMinutos, TITULO_MAXIMO } from './calendario'

const DIA_MS = 86400000

export const TEXTO_DE_NOTA = 280

/** Cuántos días sigue en el tablero lo que se quedó sin hacer. */
export const DIAS_PENDIENTE = 7

export const CLASES = [
  { id: 'nota', nombre: 'Nota', emoji: '📝', seHace: true, hora: false, quien: false, ejemplo: 'El jueves hay que llevar el disfraz…' },
  { id: 'cita', nombre: 'Cita', emoji: '📅', seHace: false, hora: true, quien: true, ejemplo: 'Dentista, reunión del cole…' },
  { id: 'recado', nombre: 'Recado', emoji: '🛍️', seHace: true, hora: true, quien: false, ejemplo: 'Recoger el paquete, comprar pilas…' },
  { id: 'llamada', nombre: 'Llamada', emoji: '📞', seHace: true, hora: true, quien: false, ejemplo: 'Llamar al taller…' },
  { id: 'tarea', nombre: 'Tarea de todos', emoji: '🧺', seHace: true, hora: true, quien: false, ejemplo: 'Ordenar el trastero…' },
  { id: 'cumple', nombre: 'Cumpleaños', emoji: '🎂', seHace: false, hora: false, quien: false, ejemplo: 'Cumpleaños de la abuela…' }
]

const porId = new Map(CLASES.map((c) => [c.id, c]))

/** La clase de una fila, o null si es un evento de los del panel. */
export const claseDe = (fila) => porId.get(fila?.clase) || null

export const esNota = (fila) => fila?.clase === 'nota'

/** ¿Se tacha? Una cita y un cumpleaños no se hacen: pasan. */
export const seHace = (fila) => !!claseDe(fila)?.seHace

/** El texto entero: el de una nota larga no cabe en `titulo`. */
export const textoDe = (fila) => fila?.nota || fila?.titulo || ''

/**
 * Una línea de hasta 120 caracteres para la semana y el mes. Los saltos de
 * línea pasan a comas, que es como se lee una lista en una línea, salvo que
 * ya hubiera un signo («Comprar:» y debajo la lista).
 */
export function resumir(texto) {
  const linea = String(texto ?? '').trim()
    .replace(/([,;:.!?…])\s*\n\s*/g, '$1 ')
    .replace(/\s*\n\s*/g, ', ')
    .replace(/\s+/g, ' ')
  if (linea.length <= TITULO_MAXIMO) return linea
  // Un emoji ocupa dos unidades de JS: si el corte cae en medio, la mitad
  // suelta es un texto que la base rechaza, y se quita.
  const corte = linea.slice(0, TITULO_MAXIMO - 1).replace(/[\uD800-\uDBFF]$/, '')
  const espacio = corte.lastIndexOf(' ')
  return `${corte.slice(0, espacio > TITULO_MAXIMO / 2 ? espacio : corte.length).replace(/[,;:.]$/, '')}…`
}

// ------------------------------------------------------------------
// Lo que sale en el tablero
// ------------------------------------------------------------------

const comoFecha = (fila) => fechaDeClave(fila.dia).getTime()

/**
 * Los post-its de hoy: los de su día y los que nadie ha quitado. El más
 * nuevo, primero, que es el que nadie ha leído todavía.
 */
export function notasPuestas(agenda = [], fecha) {
  const hoy = diaDe(fecha).getTime()
  return agenda
    .filter((f) => esNota(f) && !f.hecho_at && comoFecha(f) <= hoy)
    .sort((x, y) => comoFecha(y) - comoFecha(x) || String(y.created_at).localeCompare(String(x.created_at)))
}

/**
 * Los recados, llamadas y tareas de los últimos días que siguen sin hacer.
 * Sin esto, «comprar pilas» desaparecía del tablero a medianoche.
 */
export function pendientesDeAntes(agenda = [], fecha) {
  const hoy = diaDe(fecha).getTime()
  return agenda
    .filter((f) => seHace(f) && !esNota(f) && !f.hecho_at)
    .filter((f) => comoFecha(f) < hoy && comoFecha(f) >= hoy - DIAS_PENDIENTE * DIA_MS)
    .sort((x, y) => comoFecha(x) - comoFecha(y) || (horaEnMinutos(x.hora) ?? -1) - (horaEnMinutos(y.hora) ?? -1))
}

const DIAS_LARGOS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

/** «De ayer», «Del martes». Solo se usa con la última semana. */
export function deCuando(dia, hoy) {
  const suyo = fechaDeClave(dia)
  if (dayKey(suyo) === dayKey(new Date(diaDe(hoy).getTime() - DIA_MS))) return 'De ayer'
  return `Del ${DIAS_LARGOS[suyo.getUTCDay()]}`
}

// ------------------------------------------------------------------
// Tachar sin esperar a la base
// ------------------------------------------------------------------

/**
 * La agenda con lo que se acaba de tachar (o de recuperar) en esta tablet.
 *
 * @param {Map<string, string|null>} cambios id de la fila → su `hecho_at`
 */
export function conCambios(agenda = [], cambios = new Map()) {
  if (cambios.size === 0) return agenda
  return agenda.map((f) => (cambios.has(f.id) ? { ...f, hecho_at: cambios.get(f.id) } : f))
}

/** Los cambios que la base todavía no ha devuelto. */
export function soltarCambios(cambios, agenda = []) {
  const deLaBase = new Map(agenda.map((f) => [f.id, f]))
  const quedan = new Map([...cambios].filter(([id, hecho]) => {
    const fila = deLaBase.get(id)
    return fila && !!fila.hecho_at !== !!hecho
  }))
  return quedan.size === cambios.size ? cambios : quedan
}
