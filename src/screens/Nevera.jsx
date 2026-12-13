import { useMemo, useRef, useState } from 'react'
import Calendario, { DetalleEvento, conCaras } from './Calendario'
import NeveraTablero from './NeveraTablero'
import NeveraPersona from './NeveraPersona'
import { AvisosDeMarca, ConfirmarMarca, useMarcasNevera } from './NeveraMarcar'
import { VentanaDeApunte } from './Apuntes'
import Icono from '../components/Icono'
import { recargarSiToca } from '../lib/actualizacion'
import { claseDe } from '../lib/apuntes'
import { fechaDeClave } from '../lib/calendario'
import { isoDeFecha, tituloDeVista } from '../lib/calendarioVistas'
import { textoSinConexion } from '../lib/frescura'
import { perfilesActivos, porRol } from '../lib/miembros'
import { esDeNoche, esRebote, minutosEnZona, preguntaDe, textoReloj, VUELTA_A_HOY_MS } from '../lib/nevera'
import { dayKey } from '../lib/supabase'
import { useApuntes } from '../lib/usarApuntes'
import { useAhora, useSinTocar, usePantallaEncendida, useRefrescoSolo } from '../lib/usarNevera'

// ------------------------------------------------------------------
// La tablet de la nevera (docs/CALENDARIO.md, «El modo nevera»).
//
// Con la marca del aparato puesta, la app arranca aquí en lugar del
// selector de perfiles. Tres sitios: el tablero, que es donde vive; la
// lista de una persona, al tocar su cara; y el calendario de siempre, con
// el día en columnas, la semana y el mes. Quitar la marca, colocar misiones
// y editar los eventos del panel están detrás del PIN; apuntar una nota, una
// cita o un recado, no (docs/CALENDARIO.md, «Los apuntes»).
//
// A los dos minutos sin que nadie la toque vuelve al tablero, y de noche
// se queda en negro con la hora.
//
// Una tablet en la cocina no la recarga nadie: lleva días con el mismo
// código. Por eso, si hay versión nueva, se recarga sola en uno de esos
// ratos, con la misma guardia contra el bucle que la pantalla de la peque
// (`recargarSiToca`).
// ------------------------------------------------------------------

const TABLERO = { vista: 'tablero' }
const SIN_AGENDA = []

function Cabecera({ family, fecha, reloj, aviso, onVolver, onAdultos }) {
  return (
    <header className="nev-cabecera">
      {onVolver && (
        <button type="button" className="btn btn-fantasma nev-volver" onClick={onVolver}>
          <Icono nombre="atras" tamano={20} /> Tablero
        </button>
      )}
      <div className="nev-casa">
        <span className="nev-gremio">{family.name}</span>
        <strong className="nev-fecha">{tituloDeVista('dia', fecha)}</strong>
      </div>
      {aviso && <span className="nev-sin-red" role="status">{aviso}</span>}
      <span className="nev-reloj" aria-label="Hora">{reloj}</span>
      <button type="button" className="btn btn-fantasma btn-mini" onClick={onAdultos}>
        <Icono nombre="candado" tamano={18} /> Adultos
      </button>
    </header>
  )
}

export default function Nevera({ family, data, refresh, conexion, versionNueva = false, onAdultos }) {
  const ahora = useAhora(15_000)
  const minutos = minutosEnZona(ahora)
  const hoy = dayKey(ahora)
  const fecha = useMemo(() => fechaDeClave(hoy), [hoy])
  const [donde, setDonde] = useState(TABLERO)
  const [detalle, setDetalle] = useState(null)
  const [preguntando, setPreguntando] = useState(null)
  const [apunte, setApunte] = useState(null)
  const [dormida, setDormida] = useState(false)
  const deNoche = dormida && esDeNoche(minutos)

  usePantallaEncendida(true)
  useRefrescoSolo({ activo: !deNoche, conexion, refresh })

  const perfiles = useMemo(() => porRol(perfilesActivos(data.profiles)), [data.profiles])
  const perfilesPorId = useMemo(() => new Map(data.profiles.map((p) => [p.id, p])), [data.profiles])
  const marcas = useMarcasNevera({ family, perfilesPorId, completions: data.completions, refresh })
  const apuntes = useApuntes({ familyId: family.id, agenda: data.agenda || SIN_AGENDA, refresh })
  const datos = useMemo(() => ({
    perfiles,
    challenges: data.challenges,
    plan: data.planDiario || [],
    agenda: apuntes.agenda,
    completions: marcas.completions,
    fecha
  }), [perfiles, data.challenges, data.planDiario, apuntes.agenda, marcas.completions, fecha])

  const hayNueva = useRef(versionNueva)
  hayNueva.current = versionNueva
  useSinTocar(true, () => {
    setDonde(TABLERO)
    setDetalle(null)
    setPreguntando(null)
    setApunte(null)
    setDormida(esDeNoche(minutosEnZona(new Date())))
    if (hayNueva.current) recargarSiToca({ ocultaMs: VUELTA_A_HOY_MS, motivo: 'nevera_quieta' })
  }, VUELTA_A_HOY_MS)

  // En la lista de alguien ya se ha tocado su cara para entrar, así que no
  // se vuelve a preguntar si ha sido esa persona. A una mascota, sí: hay que
  // saber quién lo ha hecho con ella.
  const abrirEvento = (item) =>
    claseDe(item.evento) ? setApunte({ modo: 'ver', fila: item.evento }) : setDetalle(conCaras(item))

  const ultimaMarca = useRef(0)
  async function tocar(item, perfil) {
    const t = Date.now()
    if (esRebote(t, ultimaMarca.current)) return
    if (item.tipo === 'evento') return abrirEvento(item)
    if (preguntaDe(perfil) === 'quien') return setPreguntando({ item, perfil })
    ultimaMarca.current = t
    const r = await marcas.marcar(item, perfil)
    if (!r.ok && r.mensaje) marcas.avisar(r.mensaje)
  }

  const persona = donde.vista === 'persona' ? perfiles.find((p) => p.id === donde.id) : null
  const enCalendario = donde.vista === 'calendario'
  const volver = () => setDonde(TABLERO)
  const reloj = textoReloj(minutos)

  return (
    <div className={'app nevera' + (enCalendario ? '' : ' de-una-pieza')}>
      <Cabecera
        family={family}
        fecha={fecha}
        reloj={reloj}
        aviso={textoSinConexion(conexion, ahora.getTime())}
        onVolver={enCalendario ? volver : null}
        onAdultos={onAdultos}
      />

      {enCalendario && (
        <Calendario
          family={family}
          data={{ ...data, completions: marcas.completions }}
          marcas={marcas}
          apuntes={apuntes}
          vistaInicial={donde.cual}
          refresh={refresh}
        />
      )}
      {persona && (
        <NeveraPersona
          perfil={persona}
          perfilesPorId={perfilesPorId}
          datos={datos}
          ahora={ahora}
          onTocar={tocar}
          onVolver={volver}
        />
      )}
      {!enCalendario && !persona && (
        <NeveraTablero
          datos={datos}
          perfilesPorId={perfilesPorId}
          minutosAhora={minutos}
          onAbrirPersona={(p) => setDonde({ vista: 'persona', id: p.id })}
          onAbrirCalendario={(cual) => setDonde({ vista: 'calendario', cual })}
          onAbrirEvento={abrirEvento}
          onAbrirNota={(fila) => setApunte({ modo: 'ver', fila })}
          onApuntar={() => setApunte({ modo: 'escribir', dia: isoDeFecha(fecha), clase: 'nota' })}
          onTachar={apuntes.tachar}
        />
      )}

      {preguntando && (
        <ConfirmarMarca
          item={preguntando.item}
          perfil={preguntando.perfil}
          perfiles={perfiles}
          perfilesPorId={perfilesPorId}
          marcas={marcas}
          onCerrar={() => setPreguntando(null)}
        />
      )}
      {detalle && <DetalleEvento item={detalle} perfilesPorId={perfilesPorId} onCerrar={() => setDetalle(null)} />}
      <VentanaDeApunte abierto={apunte} onAbrir={setApunte} perfiles={perfiles} perfilesPorId={perfilesPorId} acciones={apuntes} />
      <AvisosDeMarca marcas={apuntes.hecho || apuntes.aviso ? apuntes : marcas} />

      {/* El primer toque solo despierta: esto lo recibe entero, y lo que
          hay debajo no se entera. */}
      {deNoche && (
        <button
          type="button"
          className="nev-noche"
          aria-label={`Son las ${reloj}. Toca para ver el tablero.`}
          onClick={() => setDormida(false)}
        >
          {reloj}
        </button>
      )}
    </div>
  )
}
