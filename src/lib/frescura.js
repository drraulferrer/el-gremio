// ------------------------------------------------------------------
// ¿Lo que enseña esta pantalla es de ahora?
//
// Un móvil se mira, se guarda y al volver recarga. La tablet de la nevera
// no se esconde nunca, y hasta la 2.45.0 solo recargaba con un aviso de
// tiempo real. Los avisos que se pierden mientras no hay wifi no se
// repiten: tras un corte, la nevera se quedaba con lo de antes hasta que
// alguien cambiara otra cosa, y nada en la pantalla lo decía.
//
// Aquí va el estado de la conexión como una cuenta pura: cuándo empezó el
// corte, cuándo fue la última carga buena y si el canal de tiempo real
// está vivo. Con eso se decide cuándo volver a pedirlo todo y qué se lee.
// ------------------------------------------------------------------

import { dayKey, diaSemana } from './supabase'
import { minutosEnZona, textoReloj } from './nevera'

/** En un corte, se vuelve a probar cada minuto. */
export const REINTENTO_MS = 60 * 1000
/** Sin canal pero con red, pedirlo es la única forma de enterarse. */
export const SIN_CANAL_MS = 2 * 60 * 1000
/**
 * Con todo en orden, un repaso cada media hora por si un aviso se perdió.
 * No menos: cada carga son dieciocho consultas, y una tablet encendida todo
 * el día las pagaría con el tope de tráfico del plan gratuito.
 */
export const REPASO_MS = 30 * 60 * 1000
/** Un corte más corto que esto no se enseña: un router parpadea. */
export const AVISO_TRAS_MS = 60 * 1000

export const FRESCO = {
  corte: null, // cuándo empezó el corte en curso
  esLaRed: true, // si el corte es de conexión o es que la base contesta mal
  ultima: null, // cuándo acabó la última carga buena
  enVuelo: null, // cuándo se pidió la que todavía no ha contestado
  ultimoIntento: null,
  canal: false // si el tiempo real está conectado
}

export const alIntentar = (estado, t) => ({ ...estado, enVuelo: t, ultimoIntento: t })

export const alCargarBien = (estado, t) => ({ ...estado, corte: null, enVuelo: null, ultima: t })

/** El corte empieza la primera vez; los fallos siguientes no lo mueven. */
export const alCortarse = (estado, t, esLaRed = true) => ({
  ...estado,
  enVuelo: null,
  corte: estado.corte ?? t,
  esLaRed
})

export const alCambiarCanal = (estado, aviso) => ({ ...estado, canal: aviso === 'SUBSCRIBED' })

/** El mismo estado, por mensajes: es lo que usa `useReducer` en App. */
export function siguienteConexion(estado, m) {
  switch (m.tipo) {
    case 'intento': return alIntentar(estado, m.t)
    case 'bien': return alCargarBien(estado, m.t)
    case 'corte': return alCortarse(estado, m.t, m.esLaRed)
    case 'canal': return alCambiarCanal(estado, m.aviso)
    default: return estado
  }
}

/** ¿Hay que volver a pedirlo todo, sin que nadie lo haya pedido? */
export function tocaRefrescar(estado, ahora = Date.now()) {
  if (estado.enVuelo != null) return false
  const enCorte = estado.corte != null
  const desde = enCorte ? Math.max(estado.corte, estado.ultimoIntento ?? 0) : estado.ultima
  if (desde == null) return false
  const espera = enCorte ? REINTENTO_MS : estado.canal ? REPASO_MS : SIN_CANAL_MS
  // Si el reloj del aparato se corrige hacia atrás, `desde` queda en el
  // futuro: sin esto, la tablet no volvería a pedir nada hasta alcanzarlo.
  return ahora < desde || ahora - desde >= espera
}

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']

function aLas(instante) {
  const minutos = minutosEnZona(instante)
  return `${Math.floor(minutos / 60) === 1 ? 'la' : 'las'} ${textoReloj(minutos)}`
}

/** «Sin conexión desde las 7:40», o nada si no hace falta decirlo. */
export function textoSinConexion(estado, ahora = Date.now()) {
  const desde = estado.corte ?? estado.enVuelo
  if (desde == null || ahora - desde < AVISO_TRAS_MS) return ''
  const instante = new Date(desde)
  const otroDia = dayKey(instante) !== dayKey(new Date(ahora))
  const cuando = otroDia ? `el ${DIAS[diaSemana(instante) - 1]} a ${aLas(instante)}` : aLas(instante)
  const esLaRed = estado.corte == null || estado.esLaRed
  return `${esLaRed ? 'Sin conexión' : 'Sin actualizar'} desde ${cuando}`
}
