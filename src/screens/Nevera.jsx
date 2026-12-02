import { useRef } from 'react'
import Calendario from './Calendario'
import Icono from '../components/Icono'
import { recargarSiToca } from '../lib/actualizacion'
import { minutosEnZona, textoReloj, VUELTA_A_HOY_MS } from '../lib/nevera'
import { useAhora, useSinTocar, usePantallaEncendida } from '../lib/usarNevera'

// ------------------------------------------------------------------
// La tablet de la nevera (docs/CALENDARIO.md, «El modo nevera»).
//
// Con la marca del aparato puesta, la app arranca aquí en lugar del
// selector de perfiles: el calendario del día con una columna por
// persona, un reloj que se lee desde la puerta y un botón para los
// adultos, que pide el PIN. Quitar la marca, colocar y editar están detrás
// de ese PIN, en el panel de siempre.
//
// Una tablet en la cocina no la recarga nadie: lleva días con el mismo
// código. Por eso, si hay versión nueva, se recarga sola cuando lleva un
// rato sin que nadie la toque, con la misma guardia contra el bucle que
// la pantalla de la peque (`recargarSiToca`).
// ------------------------------------------------------------------

export default function Nevera({ family, data, refresh, versionNueva = false, onAdultos }) {
  const ahora = useAhora(15_000)
  usePantallaEncendida(true)

  const hayNueva = useRef(versionNueva)
  hayNueva.current = versionNueva
  useSinTocar(true, () => {
    if (hayNueva.current) recargarSiToca({ ocultaMs: VUELTA_A_HOY_MS, motivo: 'nevera_quieta' })
  }, VUELTA_A_HOY_MS)

  return (
    <div className="app nevera">
      <header className="nev-cabecera">
        <strong className="nev-gremio">{family.name}</strong>
        <span className="nev-reloj" aria-label="Hora">{textoReloj(minutosEnZona(ahora))}</span>
        <button type="button" className="btn btn-fantasma btn-mini" onClick={onAdultos}>
          <Icono nombre="candado" tamano={18} /> Adultos
        </button>
      </header>
      <Calendario family={family} data={data} nevera refresh={refresh} />
    </div>
  )
}
