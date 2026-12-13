import { useState } from 'react'
import { Modal } from '../components/ui'
import { CLASES, TEXTO_DE_NOTA, claseDe, esNota, seHace, textoDe } from '../lib/apuntes'
import { horaDeFormulario } from '../lib/accionesAgenda'
import { fechaDeClave, textoHora, TITULO_MAXIMO } from '../lib/calendario'
import { tituloDeVista } from '../lib/calendarioVistas'
import { BotonBorrar, ElegirPersonas } from './CalendarioFormularios'

// ------------------------------------------------------------------
// Los apuntes: leerlos, tacharlos y escribirlos (docs/CALENDARIO.md, «Los
// apuntes»).
//
// Los usan la nevera, sin PIN, y el calendario del panel. La ventana lee
// primero y escribe después: un formulario que abre el teclado en cuanto se
// toca un post-it estorba a quien solo quería leerlo.
// ------------------------------------------------------------------

/** Un post-it: papel amarillo con la esquina doblada. */
export function PostIt({ texto, className = '', children = null, ...resto }) {
  const largo = texto.length > 110 ? ' largo' : texto.length > 45 ? ' medio' : ''
  const Etiqueta = resto.onClick ? 'button' : 'div'
  return (
    <Etiqueta {...(resto.onClick ? { type: 'button' } : {})} className={`postit${largo} ${className}`.trim()} {...resto}>
      <span className="postit-texto">{texto}</span>
      {children}
    </Etiqueta>
  )
}

function DetalleApunte({ fila, perfilesPorId, acciones, onCambiar, onCerrar }) {
  const [ocupado, setOcupado] = useState(false)
  const clase = claseDe(fila)
  const nota = esNota(fila)
  const hecho = !!fila.hecho_at
  const quien = (fila.participantes || []).map((id) => perfilesPorId.get(id)?.name).filter(Boolean).join(', ')
  const cuando = [tituloDeVista('dia', fechaDeClave(fila.dia)), textoHora(fila.hora) && `a las ${textoHora(fila.hora)}`]
    .filter(Boolean)
    .join(', ')

  async function alternar() {
    setOcupado(true)
    const r = await (hecho ? acciones.recuperar(fila) : acciones.tachar(fila))
    setOcupado(false)
    if (!r.error) onCerrar()
  }

  return (
    <Modal titulo={nota ? 'Nota' : `${fila.emoji || clase.emoji} ${fila.titulo}`} onClose={onCerrar}>
      {nota && <PostIt texto={textoDe(fila)} className="postit-abierto" />}
      <p className="suave apunte-cuando">
        {fila.repite === 'anual' ? `Cada año, el ${cuando.replace(/^[^,]+, /, '')}` : cuando}
        {quien && ` · ${quien}`}
        {hecho && (nota ? ' · ya quitada' : ' · hecho')}
      </p>
      <div className="fila-botones">
        <button type="button" className="btn btn-fantasma" onClick={onCambiar}>Cambiar</button>
        {seHace(fila) && (
          <button type="button" className={hecho ? 'btn btn-fantasma' : nota ? 'btn' : 'btn btn-hecho'} disabled={ocupado} onClick={alternar}>
            {hecho ? (nota ? 'Volver a ponerla' : 'Está sin hacer') : nota ? 'Quitar la nota' : 'Hecho'}
          </button>
        )}
      </div>
    </Modal>
  )
}

function FormApunte({ fila = null, dia, clase = 'nota', perfiles, acciones, onCerrar }) {
  const [a, setA] = useState(() => ({
    clase: fila?.clase || clase,
    texto: textoDe(fila),
    dia: fila?.dia || dia,
    hora: horaDeFormulario(fila?.hora) || '',
    participantes: fila?.participantes || []
  }))
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const set = (cambio) => { setA((x) => ({ ...x, ...cambio })); setError('') }
  const elegida = claseDe(a)
  const nota = esNota(a)

  async function esperar(promesa) {
    setOcupado(true)
    const r = await promesa
    setOcupado(false)
    if (r.error) setError(r.mensaje || 'No se ha podido guardar.')
    else onCerrar()
  }

  const campo = {
    id: 'apunte-texto',
    value: a.texto,
    maxLength: nota ? TEXTO_DE_NOTA : TITULO_MAXIMO,
    autoFocus: true,
    placeholder: elegida.ejemplo,
    onChange: (x) => set({ texto: x.target.value })
  }

  return (
    <Modal titulo={fila ? 'Cambiar' : `Apuntar el ${tituloDeVista('dia', fechaDeClave(a.dia || dia))}`} onClose={onCerrar}>
      <form className="apunte-form" onSubmit={(ev) => { ev.preventDefault(); esperar(acciones.guardar(a, fila)) }}>
        <div className="apunte-clases" role="group" aria-label="Qué es">
          {CLASES.map((c) => (
            <button key={c.id} type="button" className={'apunte-clase' + (c.id === a.clase ? ' sel' : '')} aria-pressed={c.id === a.clase} onClick={() => set({ clase: c.id })}>
              <span aria-hidden="true">{c.emoji}</span> {c.nombre}
            </button>
          ))}
        </div>
        <div className="campo">
          <label htmlFor="apunte-texto">{nota ? 'Qué dice' : 'Qué'}</label>
          {nota ? (
            <div className="postit postit-escribir"><textarea rows={4} {...campo} /></div>
          ) : (
            <input {...campo} />
          )}
        </div>
        <div className="fila" style={{ gap: 10 }}>
          <div className="campo crece">
            <label htmlFor="apunte-dia">Día</label>
            <input id="apunte-dia" type="date" required value={a.dia} onChange={(x) => set({ dia: x.target.value })} />
          </div>
          {elegida.hora && (
            <div className="campo crece">
              <label htmlFor="apunte-hora">Hora (opcional)</label>
              <input id="apunte-hora" type="time" value={a.hora} onChange={(x) => set({ hora: x.target.value })} />
            </div>
          )}
        </div>
        {nota && <p className="suave apunte-pista">Sale en el tablero desde ese día, hasta que alguien la quite.</p>}
        {a.clase === 'cumple' && <p className="suave apunte-pista">Vuelve a salir cada año.</p>}
        {elegida.quien && (
          <div className="campo">
            <label>Quién va</label>
            <ElegirPersonas perfiles={perfiles} elegidos={a.participantes} onCambiar={(participantes) => set({ participantes })} />
          </div>
        )}
        {error && <p className="error-texto" role="alert">{error}</p>}
        <button type="submit" className="btn btn-bloque" disabled={ocupado || !a.texto.trim()}>{fila ? 'Guardar' : 'Apuntar'}</button>
      </form>
      {fila && (
        <div style={{ marginTop: 10 }}>
          <BotonBorrar
            etiqueta="Borrar"
            ocupado={ocupado}
            aviso={fila.repite === 'anual' ? 'Se borra de todos los años.' : 'Se borra del calendario y no se puede deshacer.'}
            onBorrar={() => esperar(acciones.borrar(fila))}
          />
        </div>
      )}
    </Modal>
  )
}

/**
 * La ventana de un apunte, que la abre quien la necesita.
 *
 * @param {null | { modo: 'ver'|'escribir', fila?: object, dia?: string, clase?: string }} abierto
 */
export function VentanaDeApunte({ abierto, onAbrir, perfiles, perfilesPorId, acciones }) {
  if (!abierto) return null
  const cerrar = () => onAbrir(null)
  if (abierto.modo === 'ver') {
    return (
      <DetalleApunte
        fila={abierto.fila}
        perfilesPorId={perfilesPorId}
        acciones={acciones}
        onCambiar={() => onAbrir({ modo: 'escribir', fila: abierto.fila })}
        onCerrar={cerrar}
      />
    )
  }
  return (
    <FormApunte
      fila={abierto.fila}
      dia={abierto.dia}
      clase={abierto.clase}
      perfiles={perfiles}
      acciones={acciones}
      onCerrar={cerrar}
    />
  )
}
