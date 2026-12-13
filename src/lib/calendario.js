// ------------------------------------------------------------------
// El calendario: qué sale cada día, a qué hora, y si está hecho.
//
// Diseño y decisiones en docs/CALENDARIO.md. Aquí solo las cuentas, sin
// red y sin React, para que las tres vistas (día, semana y mes) y la
// tablet de la nevera lean exactamente lo mismo.
//
// ES UNA CAPA. Las diarias salen por `planDelDia`, la vía de siempre
// (patrón semanal, o plan de mañana si lo hay); la agenda solo añade:
//
//   · misiones colocadas en un día, a una hora, para una persona;
//   · eventos sin puntos, con su repetición;
//   · y la hora habitual de cada misión (`challenges.hora`).
//
// Las semanales, mensuales y únicas sin día colocado no desaparecen: van
// a la bandeja «cuando sea», porque se pueden hacer cualquier día del
// periodo, como hasta ahora.
// ------------------------------------------------------------------

import { dayKey, diaSemana, weekKey, monthKey } from './supabase'
import { esParaPerfil, planDelDia } from './misiones'

const DIA_MS = 86400000

/** Los límites de fecha de la agenda. Los mismos que `tg_agenda_en_rango`. */
export const DIAS_ATRAS = 7
export const DIAS_ADELANTE = 400
export const TITULO_MAXIMO = 120
export const DURACION_MINIMA = 5
export const DURACION_MAXIMA = 1440
export const REPETICIONES = ['no', 'semanal', 'anual']

// ------------------------------------------------------------------
// Horas
// ------------------------------------------------------------------

/**
 * Minutos desde medianoche, o null si no hay hora. Acepta lo que devuelve
 * Postgres (`08:30:00`) y lo que escribe un formulario (`08:30`).
 *
 * Null y no cero: cero es medianoche, y lo que no tiene hora va arriba por
 * ser «sin hora», no por ser lo primero del día.
 */
export function horaEnMinutos(hora) {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(hora ?? '').trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

/** «8:05» y no «08:05»: así se dice y así se lee en la nevera. */
export function textoHora(hora) {
  const total = horaEnMinutos(hora)
  if (total == null) return ''
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

// ------------------------------------------------------------------
// Días
//
// Un día del calendario se representa con una Date a MEDIODÍA UTC de esa
// fecha. A mediodía UTC es la misma fecha en cualquier zona entre -11 y
// +11, así que `dayKey` devuelve la clave de partida también con la zona
// del gremio puesta. Y sumar días es sumar 24 h en UTC, donde no hay
// cambio de hora que se coma o repita un día.
// ------------------------------------------------------------------

function partes(clave) {
  const [a, m, d] = String(clave).slice(0, 10).split('-').map(Number)
  return { a, m, d }
}

/** La Date de un día del calendario, desde `2026-12-2` o `2026-12-02`. */
export function fechaDeClave(clave) {
  const { a, m, d } = partes(clave)
  return new Date(Date.UTC(a, m - 1, d, 12))
}

/** El día del calendario en el que cae un instante, en la zona del gremio. */
export function diaDe(instante = new Date()) {
  return fechaDeClave(dayKey(instante))
}

function masDias(fecha, n) {
  return new Date(fecha.getTime() + n * DIA_MS)
}

/** Un número que ordena fechas: 20261202. */
function ordinal(clave) {
  const { a, m, d } = partes(clave)
  return a * 10000 + m * 100 + d
}

/** Los siete días de la semana de esa fecha, de lunes a domingo. */
export function semanaDe(fecha) {
  const dia = diaDe(fecha)
  const lunes = masDias(dia, 1 - diaSemana(dia))
  return Array.from({ length: 7 }, (_, i) => masDias(lunes, i))
}

/**
 * El mes de esa fecha en semanas completas de lunes a domingo, con los
 * días del mes anterior y del siguiente que hagan falta para cerrarlas.
 */
export function rejillaDelMes(fecha) {
  const { a, m } = partes(dayKey(fecha))
  const primero = fechaDeClave(`${a}-${m}-1`)
  const ultimo = masDias(fechaDeClave(m === 12 ? `${a + 1}-1-1` : `${a}-${m + 1}-1`), -1)
  const filas = []
  let lunes = semanaDe(primero)[0]
  while (lunes.getTime() <= ultimo.getTime()) {
    filas.push(Array.from({ length: 7 }, (_, i) => masDias(lunes, i)))
    lunes = masDias(lunes, 7)
  }
  return filas
}

/** ¿Es ese día el de hoy en la casa? Solo hoy se marca. */
export function sePuedeMarcar(fecha, ahora = new Date()) {
  return dayKey(fecha) === dayKey(ahora)
}

// ------------------------------------------------------------------
// Eventos
// ------------------------------------------------------------------

const esBisiesto = (a) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0

/** ¿Sale este evento ese día, con su repetición resuelta? */
export function eventoTocaEl(evento, fecha) {
  const clave = dayKey(fecha)
  const hoy = ordinal(clave)
  const inicio = ordinal(evento.dia)
  if (hoy < inicio) return false
  if (evento.hasta && hoy > ordinal(evento.hasta)) return false

  const repite = evento.repite || 'no'
  if (repite === 'no') return hoy === inicio

  if (repite === 'semanal') {
    const dias = Array.isArray(evento.dias) && evento.dias.length
      ? evento.dias.map(Number)
      : [diaSemana(fechaDeClave(evento.dia))]
    return dias.includes(diaSemana(fecha))
  }

  if (repite === 'anual') {
    const origen = partes(evento.dia)
    const aqui = partes(clave)
    // Quien nace un 29 de febrero lo celebra el 28 los años que no lo hay.
    const dia = origen.m === 2 && origen.d === 29 && !esBisiesto(aqui.a) ? 28 : origen.d
    return aqui.m === origen.m && aqui.d === dia
  }

  return false
}

const esEvento = (fila) => !fila.challenge_id && fila.titulo
const esColocacion = (fila) => !!fila.challenge_id

/** Los eventos de ese día, de todo el gremio. */
export function eventosDelDia(agenda = [], fecha) {
  return agenda.filter((f) => esEvento(f) && eventoTocaEl(f, fecha))
}

function participa(evento, perfil) {
  return !Array.isArray(evento.participantes) || evento.participantes.includes(perfil.id)
}

// ------------------------------------------------------------------
// Hecha o no
//
// La misma regla que `canDo`, pero mirando la fecha del CALENDARIO y no la
// de hoy. Lo pendiente de validar cuenta como hecho a efectos de no
// volver a pedirlo, igual que allí, y se distingue para enseñarlo.
// ------------------------------------------------------------------

function mismoPeriodo(reto, instante, fecha) {
  switch (reto.frequency) {
    case 'unico': return true
    case 'mensual': return monthKey(instante) === monthKey(fecha)
    case 'semanal': return weekKey(instante) === weekKey(fecha)
    default: return dayKey(instante) === dayKey(fecha)
  }
}

export function estadoEl(reto, perfilId, completions = [], fecha) {
  const suyas = completions.filter(
    (c) => c.challenge_id === reto.id && c.profile_id === perfilId && c.status !== 'rechazado' &&
      mismoPeriodo(reto, new Date(c.requested_at), fecha)
  )
  if (suyas.some((c) => c.status === 'aprobado')) return 'aprobada'
  if (suyas.length) return 'pendiente'
  return null
}

// ------------------------------------------------------------------
// El día de una persona
// ------------------------------------------------------------------

/** ¿Hay alguna colocación de esa misión para esa persona en el periodo? */
function colocadaEnPeriodo(reto, perfil, colocaciones, fecha) {
  return colocaciones.some(
    (f) => f.challenge_id === reto.id && f.profile_id === perfil.id &&
      mismoPeriodo(reto, fechaDeClave(f.dia), fecha)
  )
}

function itemDeMision(reto, perfil, { colocacion = null, completions, fecha }) {
  const propia = horaEnMinutos(colocacion?.hora)
  return {
    clave: `mision:${reto.id}:${perfil.id}`,
    tipo: 'mision',
    reto,
    perfilId: perfil.id,
    minutos: propia ?? horaEnMinutos(reto.hora),
    colocada: !!colocacion,
    agendaId: colocacion?.id ?? null,
    estado: estadoEl(reto, perfil.id, completions, fecha)
  }
}

function itemDeEvento(evento) {
  return {
    clave: `evento:${evento.id}`,
    tipo: 'evento',
    evento,
    minutos: horaEnMinutos(evento.hora),
    duracion: evento.minutos ?? null,
    // Un recado tachado se pinta como una misión hecha (apuntes.js).
    estado: evento.hecho_at ? 'aprobada' : null
  }
}

/** Lo sin hora arriba, en el orden en que llegó; lo demás por la hora. */
export function porHora(items) {
  const sinHora = items.filter((i) => i.minutos == null)
  const conHora = items
    .map((item, orden) => ({ item, orden }))
    .filter(({ item }) => item.minutos != null)
    .sort((x, y) => x.item.minutos - y.item.minutos || x.orden - y.orden)
    .map(({ item }) => item)
  return [...sinHora, ...conHora]
}

const ORDEN_BANDEJA = { semanal: 0, mensual: 1, unico: 2 }

/**
 * Lo que le sale a una persona ese día.
 *
 * @returns {{ items: object[], cuandoSea: object[] }} `items`, por hora;
 *   `cuandoSea`, las semanales, mensuales y únicas sin día en su periodo.
 */
export function agendaDelDia({ perfil, challenges = [], plan = [], agenda = [], completions = [], fecha }) {
  const clave = dayKey(fecha)
  const porId = new Map(challenges.map((ch) => [ch.id, ch]))
  const colocaciones = agenda.filter(esColocacion)
  const deHoy = colocaciones.filter((f) => f.profile_id === perfil.id && dayKey(fechaDeClave(f.dia)) === clave)
  const contexto = { completions, fecha }

  const items = []
  const yaEsta = new Set()

  // 1. Las diarias de su patrón (o de su plan), con la hora de la
  //    colocación si la hay ese día.
  for (const reto of planDelDia(perfil, challenges, plan, fecha)) {
    if (reto.frequency !== 'diario') continue
    const colocacion = deHoy.find((f) => f.challenge_id === reto.id) || null
    items.push(itemDeMision(reto, perfil, { ...contexto, colocacion }))
    yaEsta.add(reto.id)
  }

  // 2. Lo colocado ese día que no ha salido ya: semanales en su sábado,
  //    una diaria fuera de su patrón, una pausada puesta a propósito.
  for (const colocacion of deHoy) {
    const reto = porId.get(colocacion.challenge_id)
    if (!reto || yaEsta.has(reto.id)) continue
    items.push(itemDeMision(reto, perfil, { ...contexto, colocacion }))
    yaEsta.add(reto.id)
  }

  // 3. Los eventos en los que participa.
  for (const evento of eventosDelDia(agenda, fecha)) {
    if (participa(evento, perfil)) items.push(itemDeEvento(evento))
  }

  // 4. La bandeja: lo que no es diario, le toca, y no tiene día en su
  //    periodo. Una única colocada en cualquier fecha ya tiene su día.
  const cuandoSea = challenges
    .filter((ch) => ch.active && ch.frequency !== 'diario' && esParaPerfil(ch, perfil))
    .filter((ch) => !colocadaEnPeriodo(ch, perfil, colocaciones, fecha))
    .map((reto, orden) => ({ reto, orden }))
    .sort((x, y) => ORDEN_BANDEJA[x.reto.frequency] - ORDEN_BANDEJA[y.reto.frequency] || x.orden - y.orden)
    .map(({ reto }) => itemDeMision(reto, perfil, contexto))

  return { items: porHora(items), cuandoSea }
}

// ------------------------------------------------------------------
// Validación de formularios
//
// Lo mismo que rechazaría la base (checks de `agenda` y el trigger de
// rango), dicho antes y con palabras. La base sigue siendo quien manda.
// ------------------------------------------------------------------

const MAL = (mensaje) => ({ ok: false, mensaje })
const BIEN = { ok: true, mensaje: '' }

function fechaEnRango(dia, hoy, mirarRango) {
  if (!dia || !/^\d{4}-\d{1,2}-\d{1,2}/.test(String(dia))) return 'Falta la fecha.'
  if (!mirarRango) return ''
  const base = diaDe(hoy)
  const desde = ordinal(dayKey(masDias(base, -DIAS_ATRAS)))
  const hasta = ordinal(dayKey(masDias(base, DIAS_ADELANTE)))
  const n = ordinal(dia)
  if (n < desde) return `Solo se puede apuntar hasta ${DIAS_ATRAS} días atrás.`
  if (n > hasta) return `Solo se puede apuntar hasta ${DIAS_ADELANTE} días adelante.`
  return ''
}

function horaValida(hora) {
  if (hora == null || hora === '') return ''
  return horaEnMinutos(hora) == null ? 'Esa hora no existe.' : ''
}

/**
 * ¿Se puede guardar este evento?
 *
 * `mirarRango: false` al editar sin mover el día, igual que el trigger: un
 * evento semanal creado hace un año tiene que poder cambiar de título.
 */
export function validarEvento(datos = {}, hoy = new Date(), { mirarRango = true } = {}) {
  const titulo = String(datos.titulo ?? '').trim()
  if (!titulo) return MAL('El evento necesita un título.')
  if (titulo.length > TITULO_MAXIMO) return MAL(`El título no puede pasar de ${TITULO_MAXIMO} caracteres.`)

  const fecha = fechaEnRango(datos.dia, hoy, mirarRango)
  if (fecha) return MAL(fecha)

  const hora = horaValida(datos.hora)
  if (hora) return MAL(hora)

  if (datos.minutos != null && datos.minutos !== '') {
    const m = Number(datos.minutos)
    if (horaEnMinutos(datos.hora) == null) return MAL('Para poner una duración hace falta una hora de empiece.')
    if (!Number.isInteger(m) || m < DURACION_MINIMA || m > DURACION_MAXIMA) {
      return MAL(`La duración va de ${DURACION_MINIMA} minutos a un día entero.`)
    }
  }

  const repite = datos.repite || 'no'
  if (!REPETICIONES.includes(repite)) return MAL('Esa repetición no existe.')
  if (Array.isArray(datos.dias) && datos.dias.length && repite !== 'semanal') {
    return MAL('Los días de la semana solo valen si el evento se repite cada semana.')
  }
  if (datos.hasta && ordinal(datos.hasta) < ordinal(datos.dia)) {
    return MAL('La repetición no puede acabar antes de empezar.')
  }
  return BIEN
}

/** ¿Se puede colocar esta misión? */
export function validarColocacion(datos = {}, hoy = new Date(), { mirarRango = true } = {}) {
  if (!datos.challenge_id) return MAL('Falta la misión.')
  if (!datos.profile_id) return MAL('Falta a quién le toca.')
  const fecha = fechaEnRango(datos.dia, hoy, mirarRango)
  if (fecha) return MAL(fecha)
  const hora = horaValida(datos.hora)
  if (hora) return MAL(hora)
  return BIEN
}
