// ------------------------------------------------------------------
// Las tres vistas del calendario, para todo el gremio a la vez.
//
// `agendaDelDia` (calendario.js) responde por UNA persona. El calendario
// de la casa enseña a varias, y eso trae dos problemas que se resuelven
// aquí y no en los componentes:
//
//   · un evento de cuatro personas no puede salir cuatro veces: sale una,
//     con las caras de quienes van;
//   · la semana y el mes no caben si cada día lleva todas las diarias de
//     todo el mundo. Enseñan los eventos y lo colocado, y de las diarias
//     solo que las hay. Para verlas está el día.
//
// También vive aquí lo que la carga necesita para pedir la agenda a la
// base: la fecha con ceros y la unión de los dos trozos.
// ------------------------------------------------------------------

import { dayKey, diaSemana } from './supabase'
import { agendaDelDia, fechaDeClave, semanaDe, rejillaDelMes, porHora } from './calendario'

const DIA_MS = 86400000

/** Diez semanas: cubre el mes anterior entero, se mire el día que se mire. */
export const SEMANAS_DE_CARGA = 10

/** Las fichas que caben en una celda del mes antes del «+N». */
export const FICHAS_POR_CELDA = 3

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre']
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

function partes(fecha) {
  const [a, m, d] = dayKey(fecha).split('-').map(Number)
  return { a, m, d }
}

const masDias = (fecha, n) => new Date(fecha.getTime() + n * DIA_MS)

// ------------------------------------------------------------------
// La carga
// ------------------------------------------------------------------

/** `2026-03-07`: como guarda Postgres un `date`, y como se le pregunta. */
export function isoDeFecha(fecha) {
  const { a, m, d } = partes(fecha)
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Desde qué fecha se pide la agenda que no se repite. */
export function desdeCargaAgenda(ahora = new Date()) {
  return isoDeFecha(masDias(fechaDeClave(dayKey(ahora)), -SEMANAS_DE_CARGA * 7))
}

/**
 * La agenda llega en dos trozos: lo de las últimas semanas en adelante, y
 * lo que se repite (un cumpleaños apuntado hace dos años sigue saliendo).
 * Un evento semanal reciente está en los dos, y no puede salir dos veces.
 */
export function unirAgenda(...trozos) {
  const vistos = new Set()
  const filas = []
  for (const trozo of trozos) {
    for (const fila of trozo || []) {
      if (vistos.has(fila.id)) continue
      vistos.add(fila.id)
      filas.push(fila)
    }
  }
  return filas
}

// ------------------------------------------------------------------
// El día, la semana y el mes
// ------------------------------------------------------------------

/**
 * Lo de ese día para las personas del filtro.
 *
 * @returns {{ items: object[], cuandoSea: object[] }} los eventos llevan
 *   `perfilIds` (quiénes del filtro van) y `todos` (si es de todo el gremio).
 */
export function diaDelGremio({ perfiles = [], challenges = [], plan = [], agenda = [], completions = [], fecha }) {
  const items = []
  const eventos = new Map()
  const cuandoSea = []

  for (const perfil of perfiles) {
    const dia = agendaDelDia({ perfil, challenges, plan, agenda, completions, fecha })
    for (const item of dia.items) {
      if (item.tipo !== 'evento') {
        items.push(item)
        continue
      }
      const visto = eventos.get(item.evento.id)
      if (visto) {
        visto.perfilIds.push(perfil.id)
        continue
      }
      const nuevo = { ...item, perfilIds: [perfil.id], todos: !Array.isArray(item.evento.participantes) }
      eventos.set(item.evento.id, nuevo)
      items.push(nuevo)
    }
    cuandoSea.push(...dia.cuandoSea)
  }

  return { items: porHora(items), cuandoSea }
}

/**
 * Lo puntual es lo que la semana y el mes enseñan: una cita, un evento que
 * no se repite cada semana (un cumpleaños sale una vez al año, así que en
 * su mes es puntual) y una misión colocada en un día. Lo que se repite, las
 * diarias y lo semanal, se ve entrando en el día: así lo pidió la familia
 * el 2-dic, con la semana llena de diarias que tapaban las citas.
 */
const esPuntual = (item) => (item.tipo === 'evento' ? item.evento.repite !== 'semanal' : !!item.colocada)

/** Lo puntual de un día, entero, y si además hay algo de lo que se repite. */
export function puntualesDelDia({ fecha, ahora = new Date(), ...datos }) {
  const { items } = diaDelGremio({ ...datos, fecha })
  const fichas = items.filter(esPuntual)
  return {
    fecha,
    clave: dayKey(fecha),
    esHoy: dayKey(fecha) === dayKey(ahora),
    fichas,
    hayDeSiempre: fichas.length < items.length
  }
}

const resumenDelDia = (datos, fecha, ahora) => puntualesDelDia({ ...datos, fecha, ahora })

export function semanaDelGremio({ fecha, ahora = new Date(), ...datos }) {
  return semanaDe(fecha).map((dia) => resumenDelDia(datos, dia, ahora))
}

/** El mes de `fecha` en semanas completas; cada celda, con sus fichas. */
export function mesDelGremio({ fecha, ahora = new Date(), ...datos }) {
  const mes = partes(fecha).m
  return rejillaDelMes(fecha).map((semana) =>
    semana.map((dia) => {
      const resumen = resumenDelDia(datos, dia, ahora)
      return {
        ...resumen,
        enMes: partes(dia).m === mes,
        fichas: resumen.fichas.slice(0, FICHAS_POR_CELDA),
        mas: Math.max(0, resumen.fichas.length - FICHAS_POR_CELDA)
      }
    })
  )
}

// ------------------------------------------------------------------
// La cabecera
// ------------------------------------------------------------------

/** Lo que se lee arriba: «miércoles, 2 de diciembre», «30 nov – 6 dic»… */
export function tituloDeVista(vista, fecha) {
  const { a, m, d } = partes(fecha)
  if (vista === 'mes') return `${MESES[m - 1]} de ${a}`
  if (vista === 'semana') {
    const dias = semanaDe(fecha)
    const ini = partes(dias[0])
    const fin = partes(dias[6])
    const desde = ini.m === fin.m ? `${ini.d}` : `${ini.d} ${MESES_CORTOS[ini.m - 1]}`
    return `${desde} – ${fin.d} ${MESES_CORTOS[fin.m - 1]}`
  }
  return `${DIAS[diaSemana(fecha) - 1]}, ${d} de ${MESES[m - 1]}`
}

/** Un paso adelante o atrás: un día, una semana, o al día 1 del otro mes. */
export function moverFecha(vista, fecha, n) {
  if (vista === 'semana') return masDias(fecha, 7 * n)
  if (vista === 'mes') {
    const { a, m } = partes(fecha)
    const total = a * 12 + (m - 1) + n
    return fechaDeClave(`${Math.floor(total / 12)}-${(total % 12) + 1}-1`)
  }
  return masDias(fecha, n)
}
