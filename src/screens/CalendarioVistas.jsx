import Retrato from '../components/Retrato'
import { DIAS_SEMANA } from '../lib/misiones'
import { FREQ_LABEL } from '../lib/supabase'
import { flex, generoDe } from '../lib/genero'
import { claseDe, esNota, seHace } from '../lib/apuntes'

// ------------------------------------------------------------------
// Las tres vistas del calendario, solo de pintar: las cuentas llegan
// hechas de `calendarioVistas.js`.
//
// Cada tarea lleva su marca de hecha o no hecha y nada más: ni contadores
// por persona ni barras de progreso (docs/CALENDARIO.md, «No es un
// ranking»). Un día pasado sin marca no se pinta en rojo: se ve como
// quedó, sin reproche.
// ------------------------------------------------------------------

export const deMinutos = (m) => `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, '0')}`

export function tituloDe(item, perfilesPorId) {
  if (item.tipo === 'evento') return item.evento.titulo
  return flex(item.reto.title, generoDe(perfilesPorId.get(item.perfilId))) || 'Misión'
}

export const emojiDe = (item) => (item.tipo === 'evento' ? item.evento.emoji || '📅' : item.reto.emoji || '⭐')

/** Lo de toda la casa: ni caras ni «Todo el gremio», que no añaden nada. */
const deLaCasa = (item) => item.tipo === 'evento' && seHace(item.evento)

function Marca({ estado, deCasa = false }) {
  if (estado === 'aprobada' && deCasa) return <span className="chip chip-hecho">✓ hecho</span>
  if (estado === 'aprobada') return <span className="chip chip-hecho">✓ hecha</span>
  if (estado === 'pendiente') return <span className="chip chip-pendiente">⏳ por validar</span>
  return null
}

/** Las caras de un evento, o de quién es la misión. */
export function Caras({ item, perfilesPorId, tamano = 28 }) {
  if (deLaCasa(item)) return null
  if (item.tipo === 'evento' && item.todos) return <span className="cal-todos">Todos</span>
  const ids = item.tipo === 'evento' ? item.perfilIds : [item.perfilId]
  return (
    <span className="cal-caras-mini">
      {ids.slice(0, 4).map((id) => {
        const p = perfilesPorId.get(id)
        return p ? <Retrato key={id} perfil={p} tamano={tamano} vista="cabeza" /> : null
      })}
    </span>
  )
}

function quienes(item, perfilesPorId) {
  if (item.tipo === 'evento') {
    if (item.todos) return 'Todo el gremio'
    return item.perfilIds.map((id) => perfilesPorId.get(id)?.name).filter(Boolean).join(', ')
  }
  return perfilesPorId.get(item.perfilId)?.name || ''
}

function lineaDe(item, perfilesPorId) {
  const partes = [deLaCasa(item) ? claseDe(item.evento).nombre : quienes(item, perfilesPorId)]
  if (item.tipo === 'evento' && item.minutos != null && item.duracion) {
    partes.push(`hasta las ${deMinutos(item.minutos + item.duracion)}`)
  }
  if (item.tipo === 'mision' && item.colocada && item.reto.frequency !== 'diario') {
    partes.push(FREQ_LABEL[item.reto.frequency]?.toLowerCase())
  }
  if (item.tipo === 'mision' && !item.reto.active) partes.push('en pausa')
  return partes.filter(Boolean).join(' · ')
}

/** La clase de estilo: una nota va en papel amarillo también aquí. */
export const tipoDe = (item) =>
  item.tipo !== 'evento' ? '' : esNota(item.evento) ? ' evento nota' : ' evento'

function FilaDelDia({ item, perfilesPorId, onTocar, enBandeja = false }) {
  // En la bandeja no hay hora que dar: se dice de qué periodo es.
  const sinHora = enBandeja
    ? FREQ_LABEL[item.reto.frequency]
    : item.tipo === 'evento' && !deLaCasa(item) ? 'Todo el día' : 'Sin hora'
  const contenido = (
    <>
      <span className={'cal-hora' + (item.minutos == null ? ' sin' : '')}>
        {item.minutos == null ? sinHora : deMinutos(item.minutos)}
      </span>
      <span className="cal-emoji" aria-hidden="true">{emojiDe(item)}</span>
      <span className="crece cal-texto">
        <strong>{tituloDe(item, perfilesPorId)}</strong>
        <span className="suave">{lineaDe(item, perfilesPorId)}</span>
      </span>
      <Marca estado={item.estado} deCasa={deLaCasa(item)} />
      <Caras item={item} perfilesPorId={perfilesPorId} />
    </>
  )
  const clase = 'cal-fila' + tipoDe(item) + (item.estado === 'aprobada' ? ' hecha' : '')
  return onTocar ? (
    <button type="button" className={clase} onClick={() => onTocar(item)}>{contenido}</button>
  ) : (
    <div className={clase}>{contenido}</div>
  )
}

/**
 * `tocable` dice qué se puede tocar: en el móvil de una junior un evento
 * abre su detalle, pero una misión no hace nada, y un botón que no hace
 * nada confunde más que una fila quieta.
 */
export function VistaDia({ dia, perfilesPorId, onTocarItem, onTocarBandeja, tocable = () => true }) {
  return (
    <div>
      {dia.items.length === 0 && <div className="vacio">Nada apuntado este día.</div>}
      <div className="cal-lista">
        {dia.items.map((item) => (
          <FilaDelDia key={item.clave} item={item} perfilesPorId={perfilesPorId} onTocar={tocable(item) ? onTocarItem : null} />
        ))}
      </div>
      {dia.cuandoSea.length > 0 && (
        <>
          <div className="titulo-seccion">Cuando sea</div>
          <p className="suave" style={{ margin: '-4px 4px 8px' }}>
            Sin día fijo: valen cualquier día de su semana o de su mes.
            {onTocarBandeja && ' Tócalas para darles uno.'}
          </p>
          <div className="cal-lista">
            {dia.cuandoSea.map((item) => (
              <FilaDelDia key={item.clave} item={{ ...item, minutos: null }} perfilesPorId={perfilesPorId} onTocar={onTocarBandeja} enBandeja />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Ficha({ item, perfilesPorId, onTocar, mini = false }) {
  const clase = 'cal-ficha' + tipoDe(item) + (item.estado === 'aprobada' ? ' hecha' : '')
  const contenido = (
    <>
      {item.minutos != null && <span className="cal-ficha-hora">{deMinutos(item.minutos)}</span>}
      <span aria-hidden="true">{emojiDe(item)}</span>
      <span className="cal-ficha-texto">{tituloDe(item, perfilesPorId)}</span>
      {item.estado === 'aprobada' && <span className="cal-ficha-marca" aria-label="hecha">✓</span>}
      {!mini && <Caras item={item} perfilesPorId={perfilesPorId} tamano={20} />}
    </>
  )
  return onTocar ? (
    <button type="button" className={clase} onClick={() => onTocar(item)}>{contenido}</button>
  ) : (
    // Un span y no un div: en el mes va dentro del botón de la celda.
    <span className={clase}>{contenido}</span>
  )
}

const nombreCorto = (fecha, i) => `${DIAS_SEMANA[i].nombre.slice(0, 3)} ${Number(fecha.slice(fecha.lastIndexOf('-') + 1))}`

/**
 * Un día de la semana: arriba lo puntual (citas, eventos que no son
 * semanales, misiones colocadas). Lo que se repite no se despliega aquí:
 * se ve tocando el día, que abre su vista entera.
 */
function DiaDeSemana({ dia, indice, perfilesPorId, onAbrirDia, onTocarFicha, tocable, onApuntar }) {
  return (
    <div className={'cal-dia' + (dia.esHoy ? ' hoy' : '')}>
      <div className="cal-dia-arriba">
        <button type="button" className="cal-dia-cabecera" onClick={() => onAbrirDia(dia.fecha)}>
          {nombreCorto(dia.clave, indice)}
          {dia.esHoy && <span className="cal-hoy">hoy</span>}
        </button>
        {onApuntar && (
          <button type="button" className="cal-mas-dia" aria-label={`Apuntar algo el ${nombreCorto(dia.clave, indice)}`} onClick={() => onApuntar(dia.fecha)}>
            +
          </button>
        )}
      </div>
      <div className="cal-fichas">
        {dia.fichas.map((f) => (
          <Ficha key={f.clave} item={f} perfilesPorId={perfilesPorId} onTocar={tocable(f) ? onTocarFicha : null} />
        ))}
        {dia.hayDeSiempre && (
          <button type="button" className="cal-diarias" onClick={() => onAbrirDia(dia.fecha)}>
            Y lo de cada día
          </button>
        )}
      </div>
    </div>
  )
}

export function VistaSemana({ dias, perfilesPorId, onAbrirDia, onTocarFicha, tocable = () => true, onApuntar = null }) {
  return (
    <div className="cal-semana">
      {dias.map((dia, i) => (
        <DiaDeSemana
          key={dia.clave}
          dia={dia}
          indice={i}
          perfilesPorId={perfilesPorId}
          onAbrirDia={onAbrirDia}
          onTocarFicha={onTocarFicha}
          tocable={tocable}
          onApuntar={onApuntar}
        />
      ))}
    </div>
  )
}

/**
 * La rejilla del mes. Tocar un día lo ELIGE: debajo sale lo puntual de ese
 * día y, en el panel, desde ahí se apunta. A la vista entera del día se va
 * con «Ver el día entero».
 */
export function VistaMes({ filas, perfilesPorId, elegida, onElegir }) {
  return (
    <div className="cal-mes" role="grid">
      <div className="cal-mes-fila cal-mes-letras" role="row">
        {DIAS_SEMANA.map((d) => <span key={d.n} role="columnheader" aria-label={d.nombre}>{d.letra}</span>)}
      </div>
      {filas.map((semana) => (
        <div className="cal-mes-fila" role="row" key={semana[0].clave}>
          {semana.map((celda) => (
            <button
              key={celda.clave}
              type="button"
              role="gridcell"
              aria-selected={celda.clave === elegida}
              className={
                'cal-celda' + (celda.enMes ? '' : ' fuera') + (celda.esHoy ? ' hoy' : '') + (celda.clave === elegida ? ' sel' : '')
              }
              onClick={() => onElegir(celda.fecha)}
            >
              <span className="cal-celda-num">{Number(celda.clave.slice(celda.clave.lastIndexOf('-') + 1))}</span>
              {celda.fichas.map((f) => <Ficha key={f.clave} item={f} perfilesPorId={perfilesPorId} mini />)}
              {celda.mas > 0 && <span className="cal-mas">+{celda.mas}</span>}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

/**
 * Debajo del mes: lo puntual del día elegido, para leerlo sin salir del
 * mes y apuntar en él: en el panel, también una misión; en la nevera, sin
 * PIN, una cita, un recado o una nota.
 */
export function DiaElegido({
  dia, titulo, perfilesPorId, onTocarItem, tocable = () => true, onAbrirDia, onApuntar = null, onApunte = null
}) {
  return (
    <section className="cal-elegido" aria-label={titulo}>
      <h4 className="cal-elegido-titulo">{titulo}</h4>
      {dia.fichas.length === 0 ? (
        <p className="suave cal-elegido-vacio">Nada puntual este día.</p>
      ) : (
        <div className="cal-lista">
          {dia.fichas.map((item) => (
            <FilaDelDia key={item.clave} item={item} perfilesPorId={perfilesPorId} onTocar={tocable(item) ? onTocarItem : null} />
          ))}
        </div>
      )}
      <div className="fila-botones cal-elegido-botones">
        {onApuntar && (
          <>
            <button type="button" className="btn btn-mini" onClick={() => onApuntar('evento', dia.fecha)}>+ Evento</button>
            <button type="button" className="btn btn-fantasma btn-mini" onClick={() => onApuntar('colocar', dia.fecha)}>+ Misión</button>
          </>
        )}
        {onApunte && (
          <button type="button" className={'btn btn-mini' + (onApuntar ? ' btn-fantasma' : '')} onClick={() => onApunte(dia.fecha, onApuntar ? 'nota' : 'cita')}>
            {onApuntar ? '+ Nota o recado' : '+ Apuntar este día'}
          </button>
        )}
        <button type="button" className="btn btn-fantasma btn-mini" onClick={() => onAbrirDia(dia.fecha)}>
          {dia.hayDeSiempre ? 'Ver el día entero, con lo de cada día' : 'Ver el día entero'}
        </button>
      </div>
    </section>
  )
}
