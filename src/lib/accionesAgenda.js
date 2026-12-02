// ------------------------------------------------------------------
// Escribir en la agenda del calendario (migración 063).
//
// Va aparte de `acciones.js`, que ya pasa de las mil líneas. Las mismas
// costumbres que allí: cada acción valida antes con las palabras de
// `calendario.js`, escribe por `operacion()` para que quede registrada, y
// devuelve `{ data, error, mensaje }` sin lanzar nunca.
//
// Las filas se construyen en funciones puras (`filaDeEvento`,
// `filaDeColocacion`) para que lo que viaja a la base se pueda probar sin
// red: es ahí donde un «sin hora» mal traducido se convertiría en una
// medianoche falsa.
// ------------------------------------------------------------------

import { supabase, operacion, dayKey } from './supabase'
import { fechaDeClave, horaEnMinutos, validarEvento, validarColocacion } from './calendario'

const NOTA_MAXIMA = 280

const texto = (v) => String(v ?? '').trim()

/**
 * `08:30` o null. Null es «sin hora», no medianoche. Sirve también para
 * el `value` de un `<input type="time">`, que no acepta los segundos que
 * devuelve Postgres.
 */
export function horaDeFormulario(hora) {
  const total = horaEnMinutos(hora)
  if (total == null) return null
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

const mismoDia = (a, b) => !!a && !!b && dayKey(fechaDeClave(a)) === dayKey(fechaDeClave(b))

const fallo = (mensaje) => ({ data: null, error: new Error(mensaje), mensaje })

/**
 * La fila de un evento tal como la guarda la base, a partir del formulario.
 * Sin `family_id` ni `created_by`: esos solo van al crear.
 */
export function filaDeEvento(datos = {}) {
  const repite = datos.repite || 'no'
  const hora = horaDeFormulario(datos.hora)
  const minutos = hora && datos.minutos !== '' && datos.minutos != null ? Number(datos.minutos) : null
  const dias = repite === 'semanal' && Array.isArray(datos.dias) && datos.dias.length
    ? [...new Set(datos.dias.map(Number))].sort((a, b) => a - b)
    : null
  const participantes = Array.isArray(datos.participantes) && datos.participantes.length
    ? [...new Set(datos.participantes)]
    : null
  return {
    titulo: texto(datos.titulo),
    emoji: texto(datos.emoji) || null,
    dia: datos.dia,
    hora,
    minutos,
    participantes,
    repite,
    dias,
    hasta: repite !== 'no' && datos.hasta ? datos.hasta : null,
    nota: texto(datos.nota).slice(0, NOTA_MAXIMA) || null
  }
}

/** La fila de una misión colocada. */
export function filaDeColocacion(datos = {}) {
  return {
    challenge_id: datos.challenge_id,
    profile_id: datos.profile_id,
    dia: datos.dia,
    hora: horaDeFormulario(datos.hora)
  }
}

/**
 * Crea un evento, o lo edita si llega `anterior` (la fila de antes).
 * Editar sin mover el día no vuelve a mirar el rango de fechas.
 */
export async function guardarEvento({ familyId, autorId = null, anterior = null, datos, cliente = supabase }) {
  const sinMover = anterior && mismoDia(anterior.dia, datos.dia)
  const v = validarEvento(datos, new Date(), { mirarRango: !sinMover })
  if (!v.ok) return fallo(v.mensaje)
  const fila = filaDeEvento(datos)
  if (anterior) {
    return operacion('agenda.evento.editar.error', () => cliente.from('agenda').update(fila).eq('id', anterior.id), {
      agenda_id: anterior.id
    })
  }
  return operacion(
    'agenda.evento.crear.error',
    () => cliente.from('agenda').insert([{ ...fila, family_id: familyId, created_by: autorId }]),
    { family_id: familyId }
  )
}

/** Coloca una misión en un día, o la mueve si llega `anterior`. */
export async function colocarMision({ familyId, autorId = null, anterior = null, datos, cliente = supabase }) {
  const sinMover = anterior && mismoDia(anterior.dia, datos.dia)
  const v = validarColocacion(datos, new Date(), { mirarRango: !sinMover })
  if (!v.ok) return fallo(v.mensaje)
  const fila = filaDeColocacion(datos)
  if (anterior) {
    // La misión no cambia al mover: se cambia el día, la hora o la persona.
    const cambio = { dia: fila.dia, hora: fila.hora, profile_id: fila.profile_id }
    return operacion(
      'agenda.colocacion.mover.error',
      () => cliente.from('agenda').update(cambio).eq('id', anterior.id),
      { agenda_id: anterior.id }
    )
  }
  return operacion(
    'agenda.colocacion.crear.error',
    () => cliente.from('agenda').insert([{ ...fila, family_id: familyId, created_by: autorId }]),
    { family_id: familyId, challenge_id: fila.challenge_id }
  )
}

/**
 * Quita una fila de la agenda. En un evento que se repite se van todas sus
 * repeticiones: saltarse solo una queda fuera de esta versión
 * (docs/CALENDARIO.md, «Lo que queda abierto»).
 */
export async function quitarDeAgenda({ id, cliente = supabase }) {
  return operacion('agenda.quitar.error', () => cliente.from('agenda').delete().eq('id', id), { agenda_id: id })
}

/** La hora habitual de una misión (`challenges.hora`), o null para quitarla. */
export async function ponerHoraHabitual({ retoId, hora, cliente = supabase }) {
  const valor = horaDeFormulario(hora)
  if (texto(hora) && !valor) return fallo('Esa hora no existe.')
  return operacion('mision.hora.error', () => cliente.from('challenges').update({ hora: valor }).eq('id', retoId), {
    challenge_id: retoId
  })
}
