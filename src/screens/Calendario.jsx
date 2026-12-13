import { useMemo, useRef, useState } from 'react'
import Retrato from '../components/Retrato'
import { Modal } from '../components/ui'
import { perfilesActivos, porRol } from '../lib/miembros'
import { DIAS_SEMANA } from '../lib/misiones'
import { diaDe, fechaDeClave, textoHora, sePuedeMarcar } from '../lib/calendario'
import {
  diaDelGremio, semanaDelGremio, mesDelGremio, puntualesDelDia, tituloDeVista, moverFecha, isoDeFecha
} from '../lib/calendarioVistas'
import { dayKey } from '../lib/supabase'
import { guardarEvento, colocarMision, quitarDeAgenda } from '../lib/accionesAgenda'
import { VistaDia, VistaSemana, VistaMes, DiaElegido } from './CalendarioVistas'
import { FormEvento, FormColocar } from './CalendarioFormularios'
import { VistaColumnas } from './NeveraVistas'
import { AvisosDeMarca, ConfirmarMarca } from './NeveraMarcar'
import { VentanaDeApunte } from './Apuntes'
import { claseDe, seHace, textoDe } from '../lib/apuntes'
import { useApuntes } from '../lib/usarApuntes'
import { columnasDelDia, esMarcable, minutosEnZona } from '../lib/nevera'
import { useAhora } from '../lib/usarNevera'

// ------------------------------------------------------------------
// El calendario del gremio: día, semana y mes (docs/CALENDARIO.md).
//
// Una sola pantalla con dos modos. Sin `editable` es lo que ve cualquiera
// desde su móvil: mira, filtra por persona y abre el detalle de un evento.
// Con `editable`, que solo llega desde el panel detrás del PIN, además se
// colocan misiones y se crean y editan eventos.
//
// Marcar como hecho NO está aquí en el móvil: se sigue marcando desde la
// lista de misiones, con su validación de siempre. Con `marcas`, que solo
// llega en la tablet de la nevera, el día va en columnas por persona y se
// marca en el acto tocando y confirmando (NeveraVistas.jsx). De volver sola
// al tablero se ocupa la nevera, que desmonta esto.
//
// Los apuntes (notas, recados, llamadas…) se escriben y se tachan en los dos
// sitios donde alguien puede escribir: el panel y la nevera, y en esta sin
// PIN (docs/CALENDARIO.md, «Los apuntes»).
// ------------------------------------------------------------------

const SIN_AGENDA = []
const VISTAS = [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']]

/** Un evento del día de una persona, con las caras que espera el detalle. */
export function conCaras(item) {
  if (item.perfilIds) return item
  const participantes = item.evento.participantes
  return { ...item, todos: !Array.isArray(participantes), perfilIds: participantes || [] }
}

function textoRepeticion(evento) {
  if (evento.repite === 'anual') return 'Cada año'
  if (evento.repite !== 'semanal') return ''
  const dias = (evento.dias || []).map((n) => DIAS_SEMANA.find((d) => d.n === Number(n))?.nombre).filter(Boolean)
  const hasta = evento.hasta ? `, hasta el ${tituloDeVista('dia', fechaDeClave(evento.hasta))}` : ''
  return `Cada semana${dias.length ? `: ${dias.join(', ')}` : ''}${hasta}`
}

export function DetalleEvento({ item, perfilesPorId, onCerrar }) {
  const e = item.evento
  const quien = item.todos
    ? 'Todo el gremio'
    : item.perfilIds.map((id) => perfilesPorId.get(id)?.name).filter(Boolean).join(', ')
  return (
    <Modal titulo={`${e.emoji || '📅'} ${e.titulo}`} onClose={onCerrar}>
      {(e.hora || !seHace(e)) && (
        <p>{e.hora ? `A las ${textoHora(e.hora)}` : 'Todo el día'}{e.minutos ? `, ${e.minutos} minutos` : ''}</p>
      )}
      <p className="suave">{quien}{e.hecho_at && (e.clase === 'nota' ? ' · ya quitada' : ' · hecho')}</p>
      {textoRepeticion(e) && <p className="suave">{textoRepeticion(e)}</p>}
      {e.nota && <p className="apunte-entero">{textoDe(e)}</p>}
    </Modal>
  )
}

export default function Calendario({
  family, data, perfil = null, editable = false, marcas = null, apuntes = null, vistaInicial = 'dia', autorId = null, refresh
}) {
  const nevera = !!marcas
  const perfiles = useMemo(() => porRol(perfilesActivos(data.profiles)), [data.profiles])
  const perfilesPorId = useMemo(() => new Map(data.profiles.map((p) => [p.id, p])), [data.profiles])
  const [vista, setVista] = useState(vistaInicial)
  const [fecha, setFecha] = useState(() => diaDe(new Date()))
  // En el móvil de cada cual se empieza por lo suyo; en el panel, por todos.
  const [filtro, setFiltro] = useState(() => (!editable && perfil ? perfil.id : 'todos'))
  const [editando, setEditando] = useState(null)
  const [detalle, setDetalle] = useState(null)
  const [marcando, setMarcando] = useState(null)
  // El «+» de un día de la semana: primero se elige qué se apunta.
  const [apuntandoEn, setApuntandoEn] = useState(null)
  // La nevera trae los suyos, para que el «Deshacer» siga al volver al tablero.
  const propios = useApuntes({ familyId: family.id, autorId, agenda: data.agenda || SIN_AGENDA, refresh })
  const acciones = apuntes || propios
  const [apunte, setApunte] = useState(null)
  const escribe = editable || nevera
  // En la nevera la hora avanza sola, por la línea de «ahora».
  const ahora = useAhora(nevera ? 30_000 : 0)

  const datos = useMemo(() => ({
    perfiles: filtro === 'todos' ? perfiles : perfiles.filter((p) => p.id === filtro),
    challenges: data.challenges,
    plan: data.planDiario || [],
    agenda: acciones.agenda,
    completions: data.completions,
    fecha
  }), [fecha, filtro, perfiles, data, acciones.agenda])

  const contenido = useMemo(() => {
    if (vista === 'semana') return semanaDelGremio(datos)
    if (vista === 'mes') return mesDelGremio(datos)
    if (nevera) return columnasDelDia(datos)
    return diaDelGremio(datos)
  }, [vista, datos, nevera])

  // En el mes, `fecha` es el día elegido, y debajo de la rejilla sale lo suyo.
  const diaElegido = useMemo(() => (vista === 'mes' ? puntualesDelDia(datos) : null), [vista, datos])

  const filaDeAgenda = (id) => (data.agenda || []).find((f) => f.id === id) || null

  function abrirDia(f) {
    setFecha(f)
    setVista('dia')
  }

  // El día elegido sale debajo del mes, fuera de la pantalla en un móvil: al
  // tocarlo se baja hasta él, que es donde está el botón de apuntar.
  const refMes = useRef(null)
  function elegirDia(f) {
    setFecha(f)
    requestAnimationFrame(() => refMes.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }))
  }

  // Qué se puede tocar. Sin PIN, solo los eventos (para leer su detalle).
  const tocable = (item) => editable || item.tipo === 'evento'

  function tocarItem(item) {
    if (escribe && item.tipo === 'evento' && claseDe(item.evento)) return setApunte({ modo: 'ver', fila: item.evento })
    if (!editable) {
      if (item.tipo === 'evento') setDetalle(item)
      return
    }
    if (item.tipo === 'evento') return setEditando({ tipo: 'evento', fila: item.evento })
    if (item.colocada) return setEditando({ tipo: 'colocar', fila: filaDeAgenda(item.agendaId) })
    // Una diaria sin colocar: se coloca a otra hora solo ese día.
    setEditando({ tipo: 'colocar', fila: null, reto: item.reto, perfilId: item.perfilId })
  }

  // En la nevera: un evento abre su detalle; una misión de hoy sin hacer,
  // la pregunta de quién la ha hecho.
  function tocarEnNevera(item, dueno) {
    if (item.tipo === 'evento') return claseDe(item.evento) ? tocarItem(item) : setDetalle(conCaras(item))
    if (dueno && esMarcable(item, fecha, new Date())) setMarcando({ item, perfil: dueno })
  }

  // Apuntar en un día concreto, desde el «+» de la semana o desde el día
  // elegido del mes. Solo con `editable`: apuntar sigue detrás del PIN.
  function apuntar(tipo, f) {
    setApuntandoEn(null)
    setEditando({ tipo, fila: null, dia: isoDeFecha(f) })
  }

  const apuntarEn = (f, clase = 'cita') => {
    setApuntandoEn(null)
    setApunte({ modo: 'escribir', dia: isoDeFecha(f), clase })
  }

  const tocarBandeja = editable
    ? (item) => setEditando({ tipo: 'colocar', fila: null, reto: item.reto, perfilId: item.perfilId })
    : null

  async function alGuardar(promesa) {
    const r = await promesa
    if (!r.error) {
      setEditando(null)
      await refresh()
    }
    return r
  }

  const guardarEv = (datos) =>
    alGuardar(guardarEvento({ familyId: family.id, autorId, anterior: editando.fila, datos }))
  const guardarCol = (datos) =>
    alGuardar(colocarMision({ familyId: family.id, autorId, anterior: editando.fila, datos }))
  const borrarFila = () => alGuardar(quitarDeAgenda({ id: editando.fila.id }))

  return (
    <div>
      <div className="segmentos cal-vistas" role="tablist" aria-label="Vista del calendario">
        {VISTAS.map(([id, texto]) => (
          <button key={id} type="button" role="tab" aria-selected={vista === id} className={vista === id ? 'activo' : ''} onClick={() => setVista(id)}>
            {texto}
          </button>
        ))}
      </div>

      <div className="cal-nav">
        <button type="button" className="btn-icono" aria-label="Anterior" onClick={() => setFecha(moverFecha(vista, fecha, -1))}>‹</button>
        <h3 className="cal-titulo" aria-live="polite">{tituloDeVista(vista, fecha)}</h3>
        <button type="button" className="btn-icono" aria-label="Siguiente" onClick={() => setFecha(moverFecha(vista, fecha, 1))}>›</button>
        <button type="button" className="btn btn-fantasma btn-mini" onClick={() => setFecha(diaDe(new Date()))}>Hoy</button>
      </div>

      <div className="cal-caras" role="group" aria-label="Filtrar por persona">
        <button type="button" className={'cal-cara' + (filtro === 'todos' ? ' sel' : '')} aria-label="Todos" aria-pressed={filtro === 'todos'} onClick={() => setFiltro('todos')}>
          <span className="cal-cara-todos">👥</span>
          <span className="cal-cara-nombre">Todos</span>
        </button>
        {perfiles.map((p) => (
          <button key={p.id} type="button" className={'cal-cara' + (filtro === p.id ? ' sel' : '')} aria-label={p.name} aria-pressed={filtro === p.id} onClick={() => setFiltro(p.id)}>
            <Retrato perfil={p} tamano={34} vista="cabeza" />
            <span className="cal-cara-nombre">{p.name}</span>
          </button>
        ))}
      </div>

      {editable && (
        <div className="fila-botones cal-acciones">
          <button type="button" className="btn btn-mini" onClick={() => setEditando({ tipo: 'evento', fila: null })}>+ Evento</button>
          <button type="button" className="btn btn-fantasma btn-mini" onClick={() => setEditando({ tipo: 'colocar', fila: null })}>+ Misión en un día</button>
          <button type="button" className="btn btn-fantasma btn-mini" onClick={() => apuntarEn(fecha, 'nota')}>+ Nota o recado</button>
        </div>
      )}
      {nevera && vista === 'dia' && (
        <div className="fila-botones cal-acciones">
          <button type="button" className="btn btn-mini" onClick={() => apuntarEn(fecha)}>+ Apuntar este día</button>
        </div>
      )}

      {vista === 'dia' && nevera && (
        <VistaColumnas
          dia={contenido}
          perfilesPorId={perfilesPorId}
          fecha={fecha}
          ahora={ahora}
          minutosAhora={minutosEnZona(ahora)}
          esHoy={sePuedeMarcar(fecha, ahora)}
          onTocar={tocarEnNevera}
        />
      )}
      {vista === 'dia' && !nevera && (
        <VistaDia dia={contenido} perfilesPorId={perfilesPorId} onTocarItem={tocarItem} onTocarBandeja={tocarBandeja} tocable={tocable} />
      )}
      {vista === 'semana' && (
        <VistaSemana
          dias={contenido}
          perfilesPorId={perfilesPorId}
          onAbrirDia={abrirDia}
          onTocarFicha={tocarItem}
          tocable={tocable}
          onApuntar={editable ? setApuntandoEn : nevera ? apuntarEn : null}
        />
      )}
      {vista === 'mes' && (
        <div className="cal-mes-y-dia" ref={refMes}>
          <VistaMes filas={contenido} perfilesPorId={perfilesPorId} elegida={dayKey(fecha)} onElegir={elegirDia} />
          <DiaElegido
            dia={diaElegido}
            titulo={tituloDeVista('dia', fecha)}
            perfilesPorId={perfilesPorId}
            onTocarItem={tocarItem}
            tocable={tocable}
            onAbrirDia={abrirDia}
            onApuntar={editable ? apuntar : null}
            onApunte={escribe ? apuntarEn : null}
          />
        </div>
      )}

      {apuntandoEn && (
        <Modal titulo={`Apuntar el ${tituloDeVista('dia', apuntandoEn)}`} onClose={() => setApuntandoEn(null)}>
          <div className="cal-que-apuntar">
            <button type="button" className="btn btn-bloque" onClick={() => apuntar('evento', apuntandoEn)}>
              Un evento o una cita
            </button>
            <button type="button" className="btn btn-bloque" onClick={() => apuntar('colocar', apuntandoEn)}>
              Una misión ese día
            </button>
            <button type="button" className="btn btn-bloque" onClick={() => apuntarEn(apuntandoEn, 'nota')}>
              Una nota, un recado o una llamada
            </button>
          </div>
        </Modal>
      )}

      {editando?.tipo === 'evento' && (
        <FormEvento
          fila={editando.fila}
          dia={editando.dia || isoDeFecha(fecha)}
          perfiles={perfiles}
          onGuardar={guardarEv}
          onBorrar={borrarFila}
          onCerrar={() => setEditando(null)}
        />
      )}
      {editando?.tipo === 'colocar' && (
        <FormColocar
          fila={editando.fila}
          dia={editando.dia || isoDeFecha(fecha)}
          retoInicial={editando.reto}
          perfilInicial={editando.perfilId}
          challenges={data.challenges}
          perfiles={perfiles}
          onGuardar={guardarCol}
          onQuitar={borrarFila}
          onCerrar={() => setEditando(null)}
        />
      )}
      {marcando && (
        <ConfirmarMarca
          item={marcando.item}
          perfil={marcando.perfil}
          perfiles={perfiles}
          perfilesPorId={perfilesPorId}
          marcas={marcas}
          onCerrar={() => setMarcando(null)}
        />
      )}
      {detalle && <DetalleEvento item={detalle} perfilesPorId={perfilesPorId} onCerrar={() => setDetalle(null)} />}
      <VentanaDeApunte abierto={apunte} onAbrir={setApunte} perfiles={perfiles} perfilesPorId={perfilesPorId} acciones={acciones} />
      {editable && <AvisosDeMarca marcas={propios} />}
    </div>
  )
}
