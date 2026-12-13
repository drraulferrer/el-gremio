// ------------------------------------------------------------------
// El modo nevera: la tablet de la cocina (docs/CALENDARIO.md, «El modo
// nevera», fase 3).
//
// Aquí va lo que se puede probar sin pantalla: la marca del aparato, las
// columnas del día, qué se puede marcar y dónde cae la línea de la hora.
// Lo que escribe en la base está en `accionesNevera.js`, y los ganchos de
// React (el reloj, la vuelta a hoy, la pantalla encendida), en
// `usarNevera.js`.
// ------------------------------------------------------------------

import { zonaActual } from './supabase'
import { agendaDelDia, porHora, sePuedeMarcar } from './calendario'

export const CLAVE_NEVERA = 'gremio_nevera'

/** Sin que nadie la toque, vuelve al tablero. De noche, además, se apaga. */
export const VUELTA_A_HOY_MS = 2 * 60 * 1000

/** Lo que dura el «Deshacer» tras marcar. Después, desde el panel. */
export const DESHACER_MS = 10 * 1000

/**
 * Tras marcar en la lista de alguien, lo que tarda en valer otro toque. La
 * tarea marcada se va de la lista y la siguiente sube justo debajo del
 * dedo: sin esto, un doble toque marca las dos.
 */
export const REBOTE_MS = 800

export const esRebote = (t, ultimaMarca) => t >= ultimaMarca && t - ultimaMarca < REBOTE_MS

// ------------------------------------------------------------------
// La marca del aparato
//
// Guarda el gremio y no un simple «sí»: una tablet con dos gremios abiertos
// es la nevera de uno de ellos, y al cambiar al otro tiene que volver a ser
// una pantalla normal. Va en `localStorage` como el resto de marcas de
// aparato, y en Safari privado `localStorage` lanza al escribir: sin
// almacén la marca no se guarda, que es peor pero no rompe nada.
// ------------------------------------------------------------------

export function esNevera(familyId, almacen = globalThis.localStorage) {
  if (!familyId || !almacen) return false
  try {
    return almacen.getItem(CLAVE_NEVERA) === String(familyId)
  } catch {
    return false
  }
}

export function ponerNevera(familyId, almacen = globalThis.localStorage) {
  if (!familyId || !almacen) return false
  try {
    almacen.setItem(CLAVE_NEVERA, String(familyId))
    return true
  } catch {
    return false
  }
}

export function quitarNevera(almacen = globalThis.localStorage) {
  try {
    almacen?.removeItem(CLAVE_NEVERA)
  } catch {
    // Sin almacén tampoco había marca que quitar.
  }
}

// ------------------------------------------------------------------
// El día en columnas
// ------------------------------------------------------------------

const esDeTodos = (item) => item.tipo === 'evento' && !Array.isArray(item.evento.participantes)

/**
 * Una columna por persona, y arriba lo que es de todo el gremio.
 *
 * Un evento de todos repetido en cinco columnas ocupa cinco veces el
 * mismo sitio y no dice nada nuevo; por eso va una sola vez, en la franja
 * de arriba. Un evento con participantes sí sale en la columna de cada
 * uno: «natación» en la de quien va.
 *
 * @returns {{ comunes: object[], columnas: { perfil, items, cuandoSea }[] }}
 */
export function columnasDelDia({ perfiles = [], challenges = [], plan = [], agenda = [], completions = [], fecha }) {
  const comunes = new Map()
  const columnas = perfiles.map((perfil) => {
    const { items, cuandoSea } = agendaDelDia({ perfil, challenges, plan, agenda, completions, fecha })
    const propios = []
    for (const item of items) {
      if (esDeTodos(item)) comunes.set(item.clave, item)
      else propios.push(item)
    }
    return { perfil, items: propios, cuandoSea }
  })
  return { comunes: porHora([...comunes.values()]), columnas }
}

/**
 * ¿Se puede marcar desde la nevera?
 *
 * Solo misiones, solo hoy y solo lo que no está ya hecho ni pendiente de
 * validar: lo pendiente lo pidió alguien desde su móvil y lo resuelve un
 * adulto en el panel, no un toque en la cocina. Una misión en pausa no se
 * marca, salvo que un adulto la haya colocado ese día a propósito.
 */
export function esMarcable(item, fecha, ahora = new Date()) {
  if (!item || item.tipo !== 'mision' || item.estado) return false
  if (!sePuedeMarcar(fecha, ahora)) return false
  return item.reto?.active !== false || !!item.colocada
}

/** La pregunta al marcar: a una persona, si fue ella; a una mascota, quién. */
export function preguntaDe(perfil) {
  return perfil?.role === 'mascota' ? 'quien' : 'tu'
}

/**
 * Las marcas de la base más las puestas aquí que todavía no han vuelto.
 *
 * Se pintan hechas en cuanto se tocan. Cuando la fila de verdad llega en
 * `completions`, la de aquí sobra y mandan los datos.
 *
 * @param {Map<string, object>} puestas clave del item → fila de `completions`
 */
export function conMarcasPuestas(completions = [], puestas = new Map()) {
  const llegadas = new Set(completions.map((c) => c.id))
  const faltan = [...puestas.values()].filter((fila) => !llegadas.has(fila.id))
  return faltan.length ? [...faltan, ...completions] : completions
}

/** Las que siguen haciendo falta: las que la base ya ha devuelto se sueltan. */
export function soltarLlegadas(puestas, completions = []) {
  const llegadas = new Set(completions.map((c) => c.id))
  const quedan = new Map([...puestas].filter(([, fila]) => !llegadas.has(fila.id)))
  return quedan.size === puestas.size ? puestas : quedan
}

/** Quién puede haber hecho lo de una mascota: cualquiera menos otra mascota. */
export function quienesApuntan(perfiles = []) {
  return perfiles.filter((p) => p.role !== 'mascota')
}

// ------------------------------------------------------------------
// La hora
// ------------------------------------------------------------------

/**
 * Minutos desde medianoche EN la zona del gremio. Una tablet mal
 * configurada no debería poner la línea de la hora en otro sitio que el
 * resto de la app; si `Intl` falla, la hora del aparato.
 */
export function minutosEnZona(instante = new Date(), tz = zonaActual()) {
  try {
    const partes = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(instante)
    const h = Number(partes.find((p) => p.type === 'hour')?.value)
    const m = Number(partes.find((p) => p.type === 'minute')?.value)
    if (Number.isFinite(h) && Number.isFinite(m)) return (h % 24) * 60 + m
  } catch {
    // Zona que el navegador no conoce: se cae a la del aparato.
  }
  return instante.getHours() * 60 + instante.getMinutes()
}

// De once de la noche a seis y media. La pantalla no se puede apagar desde
// la web sin que la tablet se bloquee, así que de noche se queda en negro
// con la hora: en la cocina a oscuras, un tablero encendido es una lámpara.
export const NOCHE_DESDE = 23 * 60
export const NOCHE_HASTA = 6 * 60 + 30

export const esDeNoche = (minutos) => minutos >= NOCHE_DESDE || minutos < NOCHE_HASTA

export const textoReloj = (minutos) => `${Math.floor(minutos / 60) % 24}:${String(minutos % 60).padStart(2, '0')}`

/**
 * Dónde va la línea de «ahora» en una lista ya ordenada por `porHora`:
 * después de lo que no tiene hora (que va arriba) y de lo que ya ha
 * empezado. Devuelve el índice antes del cual se pinta.
 */
export function dondeVaAhora(items = [], minutosAhora = 0) {
  const siguiente = items.findIndex((item) => item.minutos != null && item.minutos > minutosAhora)
  return siguiente === -1 ? items.length : siguiente
}
