// ------------------------------------------------------------------
// Marcar desde la nevera (docs/CALENDARIO.md, «Cuenta en el acto»).
//
// En el móvil, lo que marca una junior queda pendiente hasta que un adulto
// lo valida con un elogio. En la nevera la familia decidió otra cosa: se
// apunta y se aprueba en el acto, como ya hacen la estrella de la peque y
// las misiones de la mascota. La diferencia que queda escrita es
// `canal = 'nevera'`: siempre se puede saber qué se aprobó sin validar, y
// la fase 4 le enseñará esa lista a los adultos para que añadan el elogio.
//
// Mismas costumbres que `acciones.js`: cada paso por `operacion()`, nunca
// lanza, y devuelve `{ ok, id, mensaje }`. El cliente se inyecta para que
// los tests corran contra la demo.
// ------------------------------------------------------------------

import { supabase, operacion } from './supabase'
import { log, nuevoRequestId } from './log'
import { revisarElogio } from './repasoNevera'

/**
 * Apunta y aprueba una misión marcada en la tablet.
 *
 * En la columna de una mascota hace falta `quien`: el XP y los Talis van
 * al animal, y `registrado_por` guarda la persona que lo hizo, igual que
 * `apuntarMisionDeMascota` (docs/MASCOTAS.md, §2.1).
 *
 * Si se apunta pero la aprobación falla, la misión queda pendiente y el
 * mensaje lo dice: no se pierde, la valida un adulto en el panel.
 */
export async function marcarEnNevera({ family, perfil, reto, quien = null, cliente = supabase }) {
  const esMascota = perfil?.role === 'mascota'
  if (esMascota && !quien) return { ok: false, id: null, mensaje: 'Falta decir quién lo ha hecho.' }

  const requestId = nuevoRequestId()
  log.info('nevera.marcada', { request_id: requestId, challenge_id: reto.id, profile_id: perfil.id })

  const fila = {
    family_id: family.id,
    challenge_id: reto.id,
    profile_id: perfil.id,
    xp: reto.xp,
    coins: reto.coins,
    canal: 'nevera',
    ...(esMascota ? { registrado_por: quien.id } : {})
  }

  const alta = await operacion(
    'nevera.marca.alta_error',
    () => cliente.from('completions').insert(fila).select().single(),
    { request_id: requestId, challenge_id: reto.id }
  )
  if (alta.error || !alta.data) {
    return { ok: false, id: null, mensaje: alta.mensaje || 'No se ha podido apuntar.' }
  }

  // Los tres argumentos siempre: con dos, una sobrecarga vieja de la
  // función hace la llamada ambigua (ver `estrellaInmediata`).
  const aprobacion = await operacion(
    'nevera.marca.aprobacion_error',
    () => cliente.rpc('resolve_completion', { c_id: alta.data.id, new_status: 'aprobado', praise_text: null }),
    { request_id: requestId, completion_id: alta.data.id }
  )
  if (aprobacion.error) {
    return {
      ok: false,
      id: alta.data.id,
      mensaje: 'Se ha apuntado, pero ha quedado por validar: un adulto puede hacerlo desde el panel.'
    }
  }
  return { ok: true, id: alta.data.id, mensaje: '' }
}

/**
 * El elogio que no hubo en la nevera, añadido desde el panel (fase 4).
 *
 * Solo escribe si la marca es de la nevera y sigue sin elogio: con dos
 * adultos mirando a la vez, el segundo no pisa las palabras del primero.
 * El texto no va a los registros, que puede llevar nombres de la casa.
 */
export async function elogiarDespues({ id, texto, cliente = supabase }) {
  const revision = revisarElogio(texto)
  if (!revision.ok) return { ok: false, mensaje: revision.mensaje }

  const { data, error, mensaje } = await operacion(
    'nevera.elogio.error',
    () =>
      cliente
        .from('completions')
        .update({ praise: revision.texto })
        .eq('id', id)
        .eq('canal', 'nevera')
        .is('praise', null)
        .select(),
    { completion_id: id }
  )
  if (error) return { ok: false, mensaje: mensaje || 'No se ha podido guardar el elogio.' }
  if (!Array.isArray(data) || data.length === 0) {
    return { ok: false, mensaje: 'Esa marca ya tiene elogio, o ya no está.' }
  }
  log.info('nevera.elogio_despues', { completion_id: id })
  return { ok: true, mensaje: '' }
}

/** El «Deshacer» de la tablet: borra la marca y devuelve XP y Talis. */
export async function deshacerEnNevera({ id, cliente = supabase }) {
  const { data, error, mensaje } = await operacion(
    'nevera.deshacer.error',
    () => cliente.rpc('undo_completion', { c_id: id }),
    { completion_id: id }
  )
  if (error) return { ok: false, mensaje: mensaje || 'No se ha podido deshacer.' }
  if (data === 'no_existe') return { ok: false, mensaje: 'Esa marca ya no está.' }
  if (data === 'campana_cerrada') {
    return { ok: false, mensaje: 'Esa tarea es de una operación de limpieza ya cerrada y no se puede deshacer.' }
  }
  log.info('nevera.deshecha', { completion_id: id })
  return { ok: true, mensaje: '' }
}
