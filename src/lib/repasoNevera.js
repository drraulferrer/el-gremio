// ------------------------------------------------------------------
// Lo marcado en la nevera, visto desde el panel (docs/CALENDARIO.md,
// fase 4).
//
// En la tablet de la cocina lo que se marca cuenta en el acto, sin que un
// adulto lo valide, y por eso se pierde el elogio, que es lo que más
// respaldo tiene de todo el reconocimiento. Esta lista es el contrapeso:
// el adulto ve lo que contó sin pasar por él y puede añadir el elogio que
// no hubo, o deshacer lo que no se hizo.
//
// Dos decisiones que gobiernan el fichero:
//
//  1. **Hoy y ayer, nada más.** Un elogio vale cerca del hecho; «has
//     hecho la cama» cinco días después ya no dice nada. Ayer entra porque
//     lo de la noche se repasa a la mañana siguiente.
//  2. **No es una cola.** Lo que el adulto no elogia no se queda
//     esperando: sale de la lista al acabar el día siguiente. Por eso no
//     suma en el contador de «Validar» y no hace falta un «visto».
//
// Deshacer también llega hasta ayer, y no solo hasta hoy como en «Hecho
// hoy» del panel. Allí deshacer lo antiguo es reescribir algo que un
// adulto ya validó; aquí nadie lo validó, y este repaso es la validación
// que faltó.
// ------------------------------------------------------------------

import { dayKey, zonaActual } from './supabase'
import { minutosEnZona, textoReloj } from './nevera'

export const TEXTO_MINIMO = 3
export const TEXTO_MAXIMO = 240

/**
 * Las claves de hoy y de ayer EN la zona del gremio.
 *
 * Ayer se saca del mediodía de ayer y no de «ahora menos 24 horas»: el día
 * que se retrasa la hora dura 25, y a las 23:30 restar 24 horas cae en el
 * mismo día.
 */
export function diasDeRepaso(ahora = new Date(), tz = zonaActual()) {
  const hoy = dayKey(ahora, tz)
  const mediodiaDeAyer = new Date(ahora.getTime() - (minutosEnZona(ahora, tz) + 12 * 60) * 60000)
  return { hoy, ayer: dayKey(mediodiaDeAyer, tz) }
}

const sinElogio = (c) => !String(c.praise || '').trim()

/**
 * Lo que contó en la nevera y todavía no tiene elogio, de hoy y de ayer.
 *
 * Fuera las mascotas: su elogio sería para quien lo hizo, que está en
 * `registrado_por`, y no tiene dónde verlo. Fuera también lo de un perfil
 * que ya no existe, porque no hay a quién decírselo.
 *
 * @returns {{ completion: object, dia: 'hoy'|'ayer', minutos: number }[]}
 */
export function marcadoEnNevera({ completions = [], perfiles = [], ahora = new Date(), tz = zonaActual() } = {}) {
  const { hoy, ayer } = diasDeRepaso(ahora, tz)
  const perfilDe = new Map(perfiles.map((p) => [p.id, p]))

  return completions
    .filter((c) => c.canal === 'nevera' && c.status === 'aprobado' && sinElogio(c))
    .filter((c) => {
      const perfil = perfilDe.get(c.profile_id)
      return Boolean(perfil) && perfil.role !== 'mascota'
    })
    .map((c) => {
      const instante = new Date(c.requested_at)
      if (Number.isNaN(instante.getTime())) return null
      const clave = dayKey(instante, tz)
      const dia = clave === hoy ? 'hoy' : clave === ayer ? 'ayer' : null
      return dia ? { completion: c, dia, minutos: minutosEnZona(instante, tz) } : null
    })
    .filter(Boolean)
    .sort((a, b) => String(b.completion.requested_at).localeCompare(String(a.completion.requested_at)))
}

/** «hoy a las 8:05», «ayer a la 1:30». */
export function textoCuando({ dia, minutos }) {
  const hora = Math.floor(minutos / 60) % 24
  return `${dia} ${hora === 1 ? 'a la' : 'a las'} ${textoReloj(minutos)}`
}

/**
 * Al validar, un elogio vacío vale: es «validar sin elogio». Aquí no,
 * porque lo marcado ya está aprobado y lo único que se añade es el texto.
 */
export function revisarElogio(texto) {
  const limpio = String(texto || '').trim()
  if (limpio.length < TEXTO_MINIMO) return { ok: false, mensaje: 'Escribe al menos una palabra de verdad.' }
  if (limpio.length > TEXTO_MAXIMO) {
    return { ok: false, mensaje: `Demasiado largo: el tope son ${TEXTO_MAXIMO} caracteres.` }
  }
  return { ok: true, texto: limpio }
}
