// ------------------------------------------------------------------
// Las reglas de `agenda` en la demo (espejo de las migraciones 063 y 064).
//
// La base pone en la tabla seis checks de forma, un índice único y un
// trigger de rango de fechas. La demo los imita aquí, con los mismos
// nombres en el mensaje de error, para que quien vea fallar algo en la
// demo reconozca el fallo de producción. Sale de `fakeBackend.js`, que ya
// pasa de las 800 líneas.
// ------------------------------------------------------------------

const DIA_MS = 86400000
const DIAS_ATRAS = 7
const DIAS_ADELANTE = 400

const ordinal = (iso) => {
  const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return a * 10000 + m * 100 + d
}

const ordinalDe = (fecha) => fecha.getFullYear() * 10000 + (fecha.getMonth() + 1) * 100 + fecha.getDate()

const check = (nombre) => ({
  message: `new row for relation "agenda" violates check constraint "${nombre}"`,
  code: '23514'
})

const CLASES = ['nota', 'cita', 'recado', 'llamada', 'tarea', 'cumple']
const SE_HACEN = ['nota', 'recado', 'llamada', 'tarea']

const hay = (v) => v !== null && v !== undefined && v !== ''

/**
 * El error que daría la base al escribir esta fila, o null.
 *
 * @param {object} fila la fila tal como quedaría (con sus defectos)
 * @param {object[]} existentes las demás filas de la tabla
 * @param {{ anterior?: object|null, ahora?: Date }} opciones `anterior` es
 *   la fila antes de un update; sin ella, es un insert.
 */
export function errorDeAgenda(fila, existentes = [], { anterior = null, ahora = new Date() } = {}) {
  const esMision = hay(fila.challenge_id) && hay(fila.profile_id) && !hay(fila.titulo) &&
    !hay(fila.participantes) && (fila.repite || 'no') === 'no'
  const esEvento = !hay(fila.challenge_id) && !hay(fila.profile_id) && hay(fila.titulo)
  if (!esMision && !esEvento) return check('agenda_mision_o_evento')

  if (hay(fila.titulo) && (String(fila.titulo).trim().length < 1 || String(fila.titulo).trim().length > 120)) {
    return check('agenda_titulo_check')
  }
  if (!['no', 'semanal', 'anual'].includes(fila.repite || 'no')) return check('agenda_repite_check')
  if (Array.isArray(fila.dias) && fila.dias.length && (fila.repite || 'no') !== 'semanal') {
    return check('agenda_dias_solo_semanal')
  }
  if (hay(fila.hasta) && ordinal(fila.hasta) < ordinal(fila.dia)) return check('agenda_hasta_tras_dia')
  if (hay(fila.minutos) && !hay(fila.hora)) return check('agenda_minutos_con_hora')
  if (hay(fila.minutos) && (fila.minutos < 5 || fila.minutos > 1440)) return check('agenda_minutos_check')

  if (hay(fila.clase) && (!CLASES.includes(fila.clase) || hay(fila.challenge_id))) return check('agenda_clase_check')
  if (hay(fila.hecho_at) && (!SE_HACEN.includes(fila.clase) || (fila.repite || 'no') !== 'no')) {
    return check('agenda_hecho_con_clase')
  }

  // `tg_agenda_en_rango`: solo cuando la fecha es nueva o cambia.
  if (!anterior || ordinal(anterior.dia) !== ordinal(fila.dia)) {
    const n = ordinal(fila.dia)
    const desde = ordinalDe(new Date(ahora.getTime() - DIAS_ATRAS * DIA_MS))
    const hasta = ordinalDe(new Date(ahora.getTime() + DIAS_ADELANTE * DIA_MS))
    if (n < desde || n > hasta) {
      return {
        message: `agenda_fuera_de_rango: ${fila.dia} no esta entre hace 7 dias y dentro de 400`,
        code: 'P0001'
      }
    }
  }

  // `agenda_mision_una_vez`.
  if (esMision) {
    const repetida = existentes.some(
      (f) => f.id !== fila.id && f.family_id === fila.family_id && f.challenge_id === fila.challenge_id &&
        f.profile_id === fila.profile_id && ordinal(f.dia) === ordinal(fila.dia)
    )
    if (repetida) {
      return { message: 'duplicate key value violates unique constraint "agenda_mision_una_vez"', code: '23505' }
    }
  }
  return null
}
