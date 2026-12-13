import { useMemo } from 'react'
import Retrato from '../components/Retrato'
import { listaDePersona } from '../lib/tablero'
import { FilaNevera } from './NeveraVistas'

// ------------------------------------------------------------------
// La lista de una persona, al tocar su cara en el tablero de la nevera
// (docs/CALENDARIO.md, «La lista de cada persona»).
//
// Tocar una tarea la marca, sin volver a preguntar quién ha sido: para
// llegar aquí ya se ha tocado una cara. Lo marcado pasa al otro lado y se
// puede deshacer durante diez segundos.
// ------------------------------------------------------------------

function Lista({ titulo, items, enBandeja = false, ...fila }) {
  if (items.length === 0) return null
  return (
    <>
      <h2>{titulo}</h2>
      <div className="nev-lista">
        {items.map((item) => <FilaNevera key={item.clave} item={item} enBandeja={enBandeja} {...fila} />)}
      </div>
    </>
  )
}

export default function NeveraPersona({ perfil, perfilesPorId, datos, ahora, onTocar, onVolver }) {
  const { porHacer, cuandoSea, hecho, citas } = useMemo(() => listaDePersona({ ...datos, perfil }), [datos, perfil])
  const fila = { perfil, perfilesPorId, fecha: datos.fecha, ahora, onTocar }

  return (
    <main className="tbl-persona">
      <aside className="tbl-carta">
        <Retrato perfil={perfil} tamano={168} vista="cuerpo" />
        <strong className="tbl-nombre">{perfil.name}</strong>
        <button type="button" className="btn btn-fantasma btn-bloque" onClick={onVolver}>Volver al tablero</button>
      </aside>

      <section className="tbl-carta" aria-label="Por hacer">
        {porHacer.length === 0 && (
          <>
            <h2>Por hacer</h2>
            <p className="suave">{hecho.length ? 'Todo listo por hoy.' : 'Nada para hoy.'}</p>
          </>
        )}
        <Lista titulo="Por hacer" items={porHacer} {...fila} />
        <Lista titulo="Cuando sea" items={cuandoSea} enBandeja {...fila} />
      </section>

      <section className="tbl-carta" aria-label="Hecho y citas">
        <Lista titulo="Citas de hoy" items={citas} {...fila} />
        {hecho.length > 0 ? (
          <Lista titulo="Hecho hoy" items={hecho} {...fila} />
        ) : (
          <>
            <h2>Hecho hoy</h2>
            <p className="suave">Lo que se marque sale aquí.</p>
          </>
        )}
      </section>
    </main>
  )
}
