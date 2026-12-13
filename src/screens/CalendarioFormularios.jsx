import { useState } from 'react'
import { Modal, Plegable } from '../components/ui'
import Retrato from '../components/Retrato'
import SelectorEmoji from '../components/SelectorEmoji'
import { DIAS_SEMANA, esParaPerfil } from '../lib/misiones'
import { diaSemana, FREQ_LABEL } from '../lib/supabase'
import { fechaDeClave, textoHora } from '../lib/calendario'
import { horaDeFormulario } from '../lib/accionesAgenda'
import { flex, generoDe } from '../lib/genero'

// ------------------------------------------------------------------
// Los dos formularios del calendario: un evento y una misión colocada.
//
// Solo se abren detrás del PIN (docs/CALENDARIO.md, «Quién puede qué»). Los
// apuntes, que no lo piden, tienen el suyo en Apuntes.jsx.
// Validan con las mismas palabras que `calendario.js` antes de escribir;
// el mensaje que vuelve de la acción se enseña tal cual, porque ya viene
// dicho para quien lo lee.
// ------------------------------------------------------------------

const DURACIONES = [15, 30, 45, 60, 90, 120, 180, 240]

const textoDuracion = (m) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`)

/** Borrar en dos toques: el primero pregunta, el segundo borra. */
export function BotonBorrar({ etiqueta, aviso, onBorrar, ocupado }) {
  const [seguro, setSeguro] = useState(false)
  if (!seguro) {
    return (
      <button type="button" className="btn btn-fantasma btn-bloque" disabled={ocupado} onClick={() => setSeguro(true)}>
        {etiqueta}
      </button>
    )
  }
  return (
    <div className="carta" style={{ marginTop: 10 }}>
      <p style={{ marginTop: 0 }}>{aviso}</p>
      <div className="fila-botones">
        <button type="button" className="btn btn-fantasma" onClick={() => setSeguro(false)}>No</button>
        <button type="button" className="btn btn-peligro" disabled={ocupado} onClick={onBorrar}>Sí, {etiqueta.toLowerCase()}</button>
      </div>
    </div>
  )
}

/** Caras que se encienden y se apagan. Ninguna encendida es «todo el gremio». */
export function ElegirPersonas({ perfiles, elegidos, onCambiar }) {
  const todos = elegidos.length === 0
  const alternar = (id) => onCambiar(elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id])
  return (
    <div className="cal-caras" role="group" aria-label="Quién va">
      <button type="button" className={'cal-cara' + (todos ? ' sel' : '')} aria-label="Todo el gremio" aria-pressed={todos} onClick={() => onCambiar([])}>
        <span className="cal-cara-todos">👥</span>
        <span className="cal-cara-nombre">Todos</span>
      </button>
      {perfiles.map((p) => (
        <button
          key={p.id}
          type="button"
          className={'cal-cara' + (elegidos.includes(p.id) ? ' sel' : '')}
          aria-label={p.name}
          aria-pressed={elegidos.includes(p.id)}
          onClick={() => alternar(p.id)}
        >
          <Retrato perfil={p} tamano={34} vista="cabeza" />
          <span className="cal-cara-nombre">{p.name}</span>
        </button>
      ))}
    </div>
  )
}

export function FormEvento({ fila, dia, perfiles, onGuardar, onBorrar, onCerrar }) {
  const [e, setE] = useState(() => ({
    titulo: fila?.titulo || '',
    emoji: fila?.emoji || '📅',
    dia: fila?.dia || dia,
    hora: horaDeFormulario(fila?.hora) || '',
    minutos: fila?.minutos ?? '',
    participantes: fila?.participantes || [],
    repite: fila?.repite || 'no',
    dias: fila?.dias || [],
    hasta: fila?.hasta || '',
    nota: fila?.nota || ''
  }))
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const set = (cambio) => { setE((x) => ({ ...x, ...cambio })); setError('') }

  // Un evento semanal sin días marcados se repite el día de la semana en
  // que empieza; se enseña así para que la tira no parezca vacía.
  const diasVistos = e.dias.length ? e.dias : e.dia ? [diaSemana(fechaDeClave(e.dia))] : []
  const alternarDia = (n) => set({ dias: diasVistos.includes(n) ? diasVistos.filter((d) => d !== n) : [...diasVistos, n] })

  async function guardar(ev) {
    ev.preventDefault()
    setOcupado(true)
    const r = await onGuardar({ ...e, dias: e.repite === 'semanal' ? diasVistos : [] })
    setOcupado(false)
    if (r?.mensaje) setError(r.mensaje)
  }

  async function borrar() {
    setOcupado(true)
    const r = await onBorrar()
    setOcupado(false)
    if (r?.mensaje) setError(r.mensaje)
  }

  return (
    <Modal titulo={fila ? 'Editar evento' : 'Nuevo evento'} onClose={onCerrar}>
      <form onSubmit={guardar}>
        <div className="campo">
          <label htmlFor="evento-titulo">Qué</label>
          <input id="evento-titulo" value={e.titulo} maxLength={120} autoFocus placeholder="Dentista, natación, cumple de la abuela…" onChange={(x) => set({ titulo: x.target.value })} />
        </div>
        <div className="fila" style={{ gap: 10 }}>
          <div className="campo crece">
            <label htmlFor="evento-dia">Día</label>
            <input id="evento-dia" type="date" value={e.dia} onChange={(x) => set({ dia: x.target.value })} />
          </div>
          <div className="campo crece">
            <label htmlFor="evento-hora">Hora</label>
            <input id="evento-hora" type="time" value={e.hora} onChange={(x) => set({ hora: x.target.value, minutos: x.target.value ? e.minutos : '' })} />
          </div>
        </div>
        {e.hora ? (
          <div className="campo">
            <label htmlFor="evento-duracion">Cuánto dura</label>
            <select id="evento-duracion" value={e.minutos} onChange={(x) => set({ minutos: x.target.value })}>
              <option value="">Sin duración</option>
              {DURACIONES.map((m) => <option key={m} value={m}>{textoDuracion(m)}</option>)}
            </select>
          </div>
        ) : (
          <p className="suave" style={{ margin: '-4px 4px 12px' }}>Sin hora es todo el día, y sale arriba.</p>
        )}
        <div className="campo">
          <label>Quién va</label>
          <ElegirPersonas perfiles={perfiles} elegidos={e.participantes} onCambiar={(participantes) => set({ participantes })} />
        </div>
        <div className="campo">
          <label htmlFor="evento-repite">Se repite</label>
          <select id="evento-repite" value={e.repite} onChange={(x) => set({ repite: x.target.value })}>
            <option value="no">No</option>
            <option value="semanal">Cada semana</option>
            <option value="anual">Cada año (cumpleaños)</option>
          </select>
        </div>
        {e.repite === 'semanal' && (
          <div className="campo">
            <label id="evento-dias">Qué días</label>
            <div className="tira-dias" role="group" aria-labelledby="evento-dias">
              {DIAS_SEMANA.map((d) => (
                <button
                  key={d.n}
                  type="button"
                  className={'dia-casilla' + (diasVistos.includes(d.n) ? ' sel' : '')}
                  aria-pressed={diasVistos.includes(d.n)}
                  aria-label={d.nombre}
                  onClick={() => alternarDia(d.n)}
                >
                  {d.letra}
                </button>
              ))}
            </div>
          </div>
        )}
        {e.repite !== 'no' && (
          <div className="campo">
            <label htmlFor="evento-hasta">Hasta (opcional)</label>
            <input id="evento-hasta" type="date" value={e.hasta} onChange={(x) => set({ hasta: x.target.value })} />
          </div>
        )}
        <div className="campo">
          <label htmlFor="evento-nota">Nota (opcional)</label>
          <textarea id="evento-nota" rows={2} maxLength={280} value={e.nota} onChange={(x) => set({ nota: x.target.value })} />
        </div>
        <Plegable id="evento-emoji" titulo={`Dibujo ${e.emoji}`}>
          <SelectorEmoji valor={e.emoji} onElegir={(emoji) => set({ emoji })} id="evento-emoji-buscar" />
        </Plegable>
        {error && <p className="error-texto" role="alert">{error}</p>}
        <button type="submit" className="btn btn-bloque" disabled={ocupado} style={{ marginTop: 12 }}>Guardar</button>
      </form>
      {fila && (
        <div style={{ marginTop: 10 }}>
          <BotonBorrar
            etiqueta="Borrar"
            ocupado={ocupado}
            aviso={fila.repite === 'no' ? 'Se borra este evento.' : 'Se borra el evento con todas sus repeticiones. Para quitar solo una, de momento hay que poner una fecha «hasta».'}
            onBorrar={borrar}
          />
        </div>
      )}
    </Modal>
  )
}

/**
 * Cómo se lee una misión en el desplegable. Cada persona suele tener su
 * propia «Limpieza», así que sin el nombre habría cinco opciones iguales;
 * y el título pasa por `flex` para que no salga «{solo|sola|sin ayuda}».
 */
function nombreDeMision(ch, perfiles) {
  const dueno = ch.profile_id ? perfiles.find((p) => p.id === ch.profile_id) : null
  const titulo = flex(ch.title, dueno ? generoDe(dueno) : 'neutro')
  return [`${ch.emoji || '⭐'} ${titulo}`, FREQ_LABEL[ch.frequency] || ch.frequency, dueno?.name].filter(Boolean).join(' · ')
}

/**
 * Colocar una misión en un día (o moverla, o quitarla). Con `fila` la
 * misión ya está elegida y solo se cambia el día, la hora o la persona.
 */
export function FormColocar({ fila, dia, retoInicial, perfilInicial, challenges, perfiles, onGuardar, onQuitar, onCerrar }) {
  const retos = challenges.filter((ch) => ch.active || ch.id === (fila?.challenge_id || retoInicial?.id))
  const [c, setC] = useState(() => ({
    challenge_id: fila?.challenge_id || retoInicial?.id || '',
    profile_id: fila?.profile_id || perfilInicial || '',
    dia: fila?.dia || dia,
    hora: horaDeFormulario(fila?.hora) || ''
  }))
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const reto = retos.find((ch) => ch.id === c.challenge_id) || null
  const candidatos = reto ? perfiles.filter((p) => esParaPerfil(reto, p)) : perfiles
  const set = (cambio) => { setC((x) => ({ ...x, ...cambio })); setError('') }

  function elegirReto(id) {
    const nuevo = retos.find((ch) => ch.id === id)
    const quedan = nuevo ? perfiles.filter((p) => esParaPerfil(nuevo, p)) : []
    // Si la persona elegida no puede hacer la nueva misión, se propone la
    // única que puede, o ninguna: mejor un hueco que una asignación muda.
    const sigue = quedan.some((p) => p.id === c.profile_id)
    set({ challenge_id: id, profile_id: sigue ? c.profile_id : quedan.length === 1 ? quedan[0].id : '' })
  }

  async function guardar(ev) {
    ev.preventDefault()
    setOcupado(true)
    const r = await onGuardar(c)
    setOcupado(false)
    if (r?.mensaje) setError(r.mensaje)
  }

  async function quitar() {
    setOcupado(true)
    const r = await onQuitar()
    setOcupado(false)
    if (r?.mensaje) setError(r.mensaje)
  }

  return (
    <Modal titulo={fila ? 'Mover misión' : 'Colocar misión'} onClose={onCerrar}>
      <form onSubmit={guardar}>
        <div className="campo">
          <label htmlFor="colocar-mision">Misión</label>
          {fila ? (
            <strong>{reto ? nombreDeMision(reto, perfiles) : 'Misión'}</strong>
          ) : (
            <select id="colocar-mision" value={c.challenge_id} onChange={(x) => elegirReto(x.target.value)}>
              <option value="">Elige una misión</option>
              {retos.map((ch) => (
                <option key={ch.id} value={ch.id}>{nombreDeMision(ch, perfiles)}</option>
              ))}
            </select>
          )}
        </div>
        <div className="campo">
          <label htmlFor="colocar-quien">Para quién</label>
          <select id="colocar-quien" value={c.profile_id} onChange={(x) => set({ profile_id: x.target.value })}>
            <option value="">Elige a quién</option>
            {candidatos.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="fila" style={{ gap: 10 }}>
          <div className="campo crece">
            <label htmlFor="colocar-dia">Día</label>
            <input id="colocar-dia" type="date" value={c.dia} onChange={(x) => set({ dia: x.target.value })} />
          </div>
          <div className="campo crece">
            <label htmlFor="colocar-hora">Hora</label>
            <input id="colocar-hora" type="time" value={c.hora} onChange={(x) => set({ hora: x.target.value })} />
          </div>
        </div>
        {!c.hora && (
          <p className="suave" style={{ margin: '-4px 4px 12px' }}>
            {reto?.hora ? `Sin hora, sale a su hora habitual (${textoHora(reto.hora)}).` : 'Sin hora, sale arriba del día.'}
          </p>
        )}
        {error && <p className="error-texto" role="alert">{error}</p>}
        <button type="submit" className="btn btn-bloque" disabled={ocupado}>Guardar</button>
      </form>
      {fila && (
        <div style={{ marginTop: 10 }}>
          <BotonBorrar etiqueta="Quitar del día" ocupado={ocupado} aviso="La misión vuelve a su sitio de siempre; no se borra." onBorrar={quitar} />
        </div>
      )}
    </Modal>
  )
}
