import Retrato from '../components/Retrato'
import { FREQ_LABEL } from '../lib/supabase'
import { esMarcable, dondeVaAhora, textoReloj } from '../lib/nevera'
import { claseDe, seHace } from '../lib/apuntes'
import { deMinutos, tituloDe, emojiDe, tipoDe } from './CalendarioVistas'

// ------------------------------------------------------------------
// El día entero en la tablet de la nevera: una columna por persona, y la
// fila de cada tarea, que también usa la lista de una persona
// (docs/CALENDARIO.md, «El modo nevera»). Marcar está en NeveraMarcar.jsx.
//
// Igual que en el resto del calendario, cada tarea lleva su marca y nada
// más: ni «3 de 5» por columna ni barras. La nevera la ve toda la casa a
// la vez, y ahí un contador es un ranking aunque nadie lo llame así.
// ------------------------------------------------------------------

function horaDe(item, enBandeja) {
  if (enBandeja) return FREQ_LABEL[item.reto.frequency] || ''
  if (item.minutos != null) return deMinutos(item.minutos)
  if (item.tipo !== 'evento') return ''
  return seHace(item.evento) ? claseDe(item.evento).nombre : 'Todo el día'
}

function estadoEnPalabras(item, marcable) {
  if (item.tipo === 'evento' && !seHace(item.evento)) return 'evento'
  if (item.estado === 'aprobada') return 'hecha'
  if (item.estado === 'pendiente') return 'por validar'
  return marcable ? 'sin hacer, toca para marcarla' : 'sin hacer'
}

export function FilaNevera({ item, perfil, perfilesPorId, fecha, ahora, onTocar, enBandeja = false }) {
  const marcable = esMarcable(item, fecha, ahora)
  const tocable = marcable || item.tipo === 'evento'
  const titulo = tituloDe(item, perfilesPorId)
  const hora = horaDe(item, enBandeja)
  const clase =
    'nev-fila' + tipoDe(item) + (item.estado === 'aprobada' ? ' hecha' : '')
  const contenido = (
    <>
      <span className="nev-emoji" aria-hidden="true">{emojiDe(item)}</span>
      {/* La hora encima del título y no en su propia columna: con cinco
          columnas en una tablet, una columna fija para la hora dejaba el
          título en setenta píxeles. */}
      <span className="nev-texto">
        {hora && <span className={'nev-hora' + (item.minutos == null || enBandeja ? ' sin' : '')}>{hora}</span>}
        <span className="nev-titulo">{titulo}</span>
      </span>
      {(item.tipo === 'mision' || seHace(item.evento)) && (
        <span className={'nev-marca' + (item.estado ? ' ' + item.estado : '')} aria-hidden="true">
          {item.estado === 'aprobada' ? '✓' : item.estado === 'pendiente' ? '⏳' : ''}
        </span>
      )}
    </>
  )
  const etiqueta = [titulo, hora, estadoEnPalabras(item, marcable)].filter(Boolean).join(', ')
  return tocable ? (
    <button type="button" className={clase} aria-label={etiqueta} onClick={() => onTocar(item, perfil)}>
      {contenido}
    </button>
  ) : (
    <div className={clase} aria-label={etiqueta}>{contenido}</div>
  )
}

function LineaAhora({ minutos }) {
  return (
    <div className="nev-ahora" role="presentation">
      <span>{textoReloj(minutos)}</span>
    </div>
  )
}

function Columna({ columna, perfilesPorId, fecha, ahora, minutosAhora, esHoy, onTocar }) {
  const { perfil, items, cuandoSea } = columna
  const linea = esHoy ? dondeVaAhora(items, minutosAhora) : -1
  const props = { perfil, perfilesPorId, fecha, ahora, onTocar }
  return (
    <section className="nev-columna" aria-label={perfil.name}>
      <header className="nev-cara">
        <Retrato perfil={perfil} tamano={56} vista="cabeza" />
        <strong>{perfil.name}</strong>
      </header>
      <div className="nev-lista">
        {items.length === 0 && <p className="suave nev-vacio">Nada apuntado.</p>}
        {items.map((item, i) => (
          <div key={item.clave} className="nev-hueco">
            {i === linea && <LineaAhora minutos={minutosAhora} />}
            <FilaNevera item={item} {...props} />
          </div>
        ))}
        {linea === items.length && items.length > 0 && <LineaAhora minutos={minutosAhora} />}
      </div>
      {cuandoSea.length > 0 && (
        <>
          <div className="nev-bandeja">Cuando sea</div>
          <div className="nev-lista">
            {cuandoSea.map((item) => (
              <FilaNevera key={item.clave} item={item} {...props} enBandeja />
            ))}
          </div>
        </>
      )}
    </section>
  )
}

/**
 * El día de la nevera: arriba lo de todo el gremio, debajo una columna por
 * persona con su cara. En una tablet en horizontal caben cinco o seis; en
 * algo más estrecho, las columnas se desplazan de lado.
 */
export function VistaColumnas({ dia, perfilesPorId, fecha, ahora, minutosAhora, esHoy, onTocar }) {
  const props = { perfilesPorId, fecha, ahora, onTocar }
  return (
    <div className="nevera-dia">
      {dia.comunes.length > 0 && (
        <div className="nev-comunes" aria-label="Para todo el gremio">
          {dia.comunes.map((item) => (
            <FilaNevera key={item.clave} item={item} perfil={null} {...props} />
          ))}
        </div>
      )}
      {dia.columnas.length === 0 ? (
        <div className="vacio">Nadie en el gremio con ese filtro.</div>
      ) : (
        <div className="nev-columnas">
          {dia.columnas.map((columna) => (
            <Columna key={columna.perfil.id} columna={columna} minutosAhora={minutosAhora} esHoy={esHoy} {...props} />
          ))}
        </div>
      )}
    </div>
  )
}
