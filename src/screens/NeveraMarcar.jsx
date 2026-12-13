import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Retrato from '../components/Retrato'
import { Modal } from '../components/ui'
import { tocarEstrella } from '../lib/sonido'
import { marcarEnNevera, deshacerEnNevera } from '../lib/accionesNevera'
import { preguntaDe, quienesApuntan, conMarcasPuestas, soltarLlegadas, DESHACER_MS } from '../lib/nevera'
import { tituloDe, emojiDe } from './CalendarioVistas'

// ------------------------------------------------------------------
// Marcar en la nevera: la pregunta, el «Deshacer» y su estado
// (docs/CALENDARIO.md, «El modo nevera»).
//
// El estado vive en la pantalla de la nevera y no en cada vista: quien
// marca lo suyo y vuelve al tablero tiene que seguir viendo el «Deshacer».
// ------------------------------------------------------------------

/**
 * Apuntar y deshacer, con lo que se enseña mientras tanto.
 *
 * `completions` son las de la base más las marcas puestas aquí que todavía
 * no han vuelto: la tarea sale hecha en cuanto se toca. En cuanto la fila
 * llega, mandan los datos, y si un adulto la deshace desde el panel, aquí
 * también desaparece.
 */
export function useMarcasNevera({ family, perfilesPorId, completions, refresh }) {
  const [puestas, setPuestas] = useState(() => new Map())
  const enMarcha = useRef(new Set())
  const [hecho, setHecho] = useState(null)
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    setPuestas((prev) => soltarLlegadas(prev, completions))
  }, [completions])

  const poner = (clave, fila) => setPuestas((prev) => new Map(prev).set(clave, fila))
  const quitar = (clave) => setPuestas((prev) => new Map([...prev].filter(([c]) => c !== clave)))

  async function marcar(item, perfil, quien = null) {
    // Dos toques en el mismo instante llegan antes de que se repinte.
    if (enMarcha.current.has(item.clave)) return { ok: false, mensaje: '' }
    enMarcha.current.add(item.clave)
    const fila = {
      id: `puesta:${item.clave}`,
      challenge_id: item.reto.id,
      profile_id: perfil.id,
      status: 'aprobado',
      requested_at: new Date().toISOString()
    }
    setAviso('')
    poner(item.clave, fila)

    const r = await marcarEnNevera({ family, perfil, reto: item.reto, quien })
    enMarcha.current.delete(item.clave)
    if (!r.ok) {
      quitar(item.clave)
      // Si llegó a apuntarse, la pantalla tiene que enseñarla pendiente.
      if (r.id) await refresh()
      return r
    }

    poner(item.clave, { ...fila, id: r.id })
    if (perfil.role === 'peque') tocarEstrella()
    const titulo = tituloDe(item, perfilesPorId)
    setHecho({
      id: r.id,
      clave: item.clave,
      texto: quien ? `${titulo}: ${quien.name}, con ${perfil.name}` : `${titulo}: ${perfil.name}`
    })
    await refresh()
    return r
  }

  async function deshacer() {
    const r = await deshacerEnNevera({ id: hecho.id })
    if (r.ok) quitar(hecho.clave)
    else setAviso(r.mensaje)
    setHecho(null)
    await refresh()
  }

  return {
    completions: useMemo(() => conMarcasPuestas(completions, puestas), [completions, puestas]),
    marcar,
    deshacer,
    hecho,
    quitarHecho: useCallback(() => setHecho(null), []),
    aviso,
    avisar: setAviso
  }
}

/**
 * La pregunta antes de apuntar, en las columnas de todos. A una persona,
 * si lo ha hecho ella, con su cara grande para que la peque se reconozca.
 * En la columna de una mascota, quién lo ha hecho: los Talis van al animal
 * y la persona queda apuntada.
 */
export function ConfirmarMarca({ item, perfil, perfiles, perfilesPorId, marcas, onCerrar }) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const titulo = `${emojiDe(item)} ${tituloDe(item, perfilesPorId)}`

  async function confirmar(quien) {
    setOcupado(true)
    setError('')
    const r = await marcas.marcar(item, perfil, quien)
    setOcupado(false)
    if (r.ok) onCerrar()
    else setError(r.mensaje)
  }

  if (preguntaDe(perfil) === 'quien') {
    return (
      <Modal titulo={titulo} onClose={onCerrar}>
        <p className="nev-pregunta">¿Quién lo ha hecho con {perfil.name}?</p>
        <div className="nev-quienes">
          {quienesApuntan(perfiles).map((p) => (
            <button key={p.id} type="button" className="cal-cara" disabled={ocupado} onClick={() => confirmar(p)}>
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
        <button type="button" className="btn" disabled={ocupado} onClick={() => confirmar(null)}>
          {ocupado ? 'Apuntando…' : 'Sí, hecho'}
        </button>
      </div>
    </Modal>
  )
}

/** Diez segundos para arrepentirse; después, desde el panel. */
function AvisoDeshacer({ texto, onDeshacer, onCerrar }) {
  const [deshaciendo, setDeshaciendo] = useState(false)
  // El reloj corre desde que sale y no se reinicia porque la pantalla se
  // vuelva a pintar: la nevera se repinta sola cada cuarto de minuto.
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

/** Lo que flota al marcar. Va montado siempre, se esté en la vista que se esté. */
export function AvisosDeMarca({ marcas }) {
  if (marcas.aviso) {
    return (
      <div className="nev-deshacer" role="alert">
        <span>{marcas.aviso}</span>
        <button type="button" className="btn btn-mini btn-fantasma" onClick={() => marcas.avisar('')}>Vale</button>
      </div>
    )
  }
  if (!marcas.hecho) return null
  return (
    <AvisoDeshacer
      key={marcas.hecho.id}
      texto={marcas.hecho.texto}
      onDeshacer={marcas.deshacer}
      onCerrar={marcas.quitarHecho}
    />
  )
}
