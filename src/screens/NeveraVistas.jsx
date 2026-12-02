import { useCallback, useEffect, useRef, useState } from 'react'
import Retrato from '../components/Retrato'
import { Modal } from '../components/ui'
import { FREQ_LABEL } from '../lib/supabase'
import { tocarEstrella } from '../lib/sonido'
import { marcarEnNevera, deshacerEnNevera } from '../lib/accionesNevera'
import { esMarcable, dondeVaAhora, preguntaDe, quienesApuntan, textoReloj, DESHACER_MS } from '../lib/nevera'
import { deMinutos, tituloDe, emojiDe } from './CalendarioVistas'

// ------------------------------------------------------------------
// Lo que solo se pinta en la tablet de la nevera: el día en columnas,
// la pregunta al marcar y el «Deshacer» (docs/CALENDARIO.md, «El modo
// nevera»).
//
// Igual que en el resto del calendario, cada tarea lleva su marca y nada
// más: ni «3 de 5» por columna ni barras. La nevera la ve toda la casa a
// la vez, y ahí un contador es un ranking aunque nadie lo llame así.
// ------------------------------------------------------------------

function horaDe(item, enBandeja) {
  if (enBandeja) return FREQ_LABEL[item.reto.frequency] || ''
  if (item.minutos != null) return deMinutos(item.minutos)
  return item.tipo === 'evento' ? 'Todo el día' : ''
}

function estadoEnPalabras(item, marcable) {
  if (item.tipo === 'evento') return 'evento'
  if (item.estado === 'aprobada') return 'hecha'
  if (item.estado === 'pendiente') return 'por validar'
  return marcable ? 'sin hacer, toca para marcarla' : 'sin hacer'
}

function FilaNevera({ item, perfil, perfilesPorId, fecha, ahora, onTocar, enBandeja = false }) {
  const marcable = esMarcable(item, fecha, ahora)
  const tocable = marcable || item.tipo === 'evento'
  const titulo = tituloDe(item, perfilesPorId)
  const hora = horaDe(item, enBandeja)
  const clase =
    'nev-fila' + (item.tipo === 'evento' ? ' evento' : '') + (item.estado === 'aprobada' ? ' hecha' : '')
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
      {item.tipo === 'mision' && (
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

/**
 * La pregunta antes de apuntar. A una persona, si lo ha hecho ella, con su
 * cara grande para que la peque se reconozca. En la columna de una
 * mascota, quién lo ha hecho: los Talis van al animal y la persona queda
 * apuntada.
 */
export function ConfirmarMarca({ item, perfil, perfiles, perfilesPorId, ocupado, error, onConfirmar, onCerrar }) {
  const titulo = `${emojiDe(item)} ${tituloDe(item, perfilesPorId)}`
  if (preguntaDe(perfil) === 'quien') {
    return (
      <Modal titulo={titulo} onClose={onCerrar}>
        <p className="nev-pregunta">¿Quién lo ha hecho con {perfil.name}?</p>
        <div className="nev-quienes">
          {quienesApuntan(perfiles).map((p) => (
            <button key={p.id} type="button" className="cal-cara" disabled={ocupado} onClick={() => onConfirmar(p)}>
              <Retrato perfil={p} tamano={56} vista="cabeza" />
              <span className="cal-cara-nombre">{p.name}</span>
            </button>
          ))}
        </div>
        {error && <p className="aviso" role="alert">{error}</p>}
      </Modal>
    )
  }
  return (
    <Modal titulo={titulo} onClose={onCerrar}>
      <div className="nev-confirmar">
        <Retrato perfil={perfil} tamano={120} vista="cabeza" />
        <p className="nev-pregunta">¿Lo has hecho tú, {perfil.name}?</p>
      </div>
      {error && <p className="aviso" role="alert">{error}</p>}
      <div className="fila-botones">
        <button type="button" className="btn btn-fantasma" onClick={onCerrar}>No</button>
        <button type="button" className="btn" disabled={ocupado} onClick={() => onConfirmar(null)}>
          {ocupado ? 'Apuntando…' : 'Sí, hecho'}
        </button>
      </div>
    </Modal>
  )
}

/** Diez segundos para arrepentirse; después, desde el panel. */
export function AvisoDeshacer({ texto, onDeshacer, onCerrar }) {
  const [deshaciendo, setDeshaciendo] = useState(false)
  // El reloj corre desde que sale y no se reinicia porque la pantalla se
  // vuelva a pintar: la nevera se repinta sola cada medio minuto.
  const cerrar = useRef(onCerrar)
  useEffect(() => {
    cerrar.current = onCerrar
  }, [onCerrar])
  useEffect(() => {
    const t = setTimeout(() => cerrar.current(), DESHACER_MS)
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="nev-deshacer" role="status">
      <span>✓ {texto}</span>
      <button
        type="button"
        className="btn btn-mini"
        disabled={deshaciendo}
        onClick={async () => {
          setDeshaciendo(true)
          await onDeshacer()
        }}
      >
        Deshacer
      </button>
    </div>
  )
}

/**
 * Marcar y deshacer, con su estado. Va siempre montado mientras la tablet
 * es la nevera: el «Deshacer» tiene que seguir ahí cuando la pregunta ya
 * se ha cerrado.
 */
export function MarcarEnNevera({ family, marcando, perfiles, perfilesPorId, refresh, onCerrar }) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [hecho, setHecho] = useState(null)
  const [aviso, setAviso] = useState('')
  const quitarHecho = useCallback(() => setHecho(null), [])

  async function confirmar(quien) {
    const { item, perfil } = marcando
    setOcupado(true)
    setError('')
    const r = await marcarEnNevera({ family, perfil, reto: item.reto, quien })
    setOcupado(false)
    if (!r.ok) {
      setError(r.mensaje)
      // Si llegó a apuntarse, la pantalla tiene que enseñarla pendiente.
      if (r.id) await refresh()
      return
    }
    if (perfil.role === 'peque') tocarEstrella()
    const titulo = tituloDe(item, perfilesPorId)
    setHecho({ id: r.id, texto: quien ? `${titulo}: ${quien.name}, con ${perfil.name}` : `${titulo}: ${perfil.name}` })
    onCerrar()
    await refresh()
  }

  async function deshacer() {
    const r = await deshacerEnNevera({ id: hecho.id })
    setHecho(null)
    if (!r.ok) setAviso(r.mensaje)
    await refresh()
  }

  function cerrar() {
    setError('')
    onCerrar()
  }

  return (
    <>
      {marcando && (
        <ConfirmarMarca
          item={marcando.item}
          perfil={marcando.perfil}
          perfiles={perfiles}
          perfilesPorId={perfilesPorId}
          ocupado={ocupado}
          error={error}
          onConfirmar={confirmar}
          onCerrar={cerrar}
        />
      )}
      {hecho && <AvisoDeshacer key={hecho.id} texto={hecho.texto} onDeshacer={deshacer} onCerrar={quitarHecho} />}
      {aviso && (
        <div className="nev-deshacer" role="alert">
          <span>{aviso}</span>
          <button type="button" className="btn btn-mini btn-fantasma" onClick={() => setAviso('')}>Vale</button>
        </div>
      )}
    </>
  )
}
