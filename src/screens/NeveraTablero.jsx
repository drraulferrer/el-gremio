import { useMemo } from 'react'
import Retrato from '../components/Retrato'
import Icono from '../components/Icono'
import {
  cuentaAtras, diaCorto, enCuanto, eventosDeHoy, faltan, genteDelTablero, proximosDias
} from '../lib/tablero'
import { Caras, deMinutos, emojiDe, tituloDe } from './CalendarioVistas'

// ------------------------------------------------------------------
// El tablero de la nevera (docs/CALENDARIO.md, «El tablero»): qué pasa
// hoy, qué le toca a cada cual y qué viene. Se lee desde la puerta de la
// cocina, sin tocar nada.
//
// Bajo cada cara va lo que toca ahora. Ni «3 de 5», ni Talis, ni barra: la
// ve toda la casa a la vez, y el orden de las caras no cambia nunca.
// ------------------------------------------------------------------

function cuandoEnPalabras(fila, minutosAhora) {
  if (fila.cuando === 'siguiente') return `Lo siguiente, ${enCuanto(fila.minutos - minutosAhora)}`
  if (fila.cuando === 'ahora') return `Ahora, hasta las ${deMinutos(fila.minutos + fila.duracion)}`
  return ''
}

function FilaDeHoy({ fila, perfilesPorId, minutosAhora, onAbrir }) {
  const cuando = cuandoEnPalabras(fila, minutosAhora)
  return (
    <button type="button" className={'tbl-evento' + (cuando ? ' destacado' : '')} onClick={() => onAbrir(fila)}>
      <span className="tbl-hora">
        {fila.minutos == null ? <span aria-hidden="true">{emojiDe(fila)}</span> : deMinutos(fila.minutos)}
      </span>
      <span className="tbl-texto">
        {cuando && <small>{cuando}</small>}
        <b>{tituloDe(fila, perfilesPorId)}</b>
      </span>
      <Caras item={fila} perfilesPorId={perfilesPorId} tamano={fila.perfilIds.length > 2 ? 28 : 38} />
    </button>
  )
}

function Hoy({ hoy, perfilesPorId, minutosAhora, onAbrirEvento, onAbrirDia }) {
  return (
    <section className="tbl-carta tbl-hoy" aria-labelledby="tbl-hoy">
      <h2 id="tbl-hoy">Hoy</h2>
      {hoy.filas.length === 0 && (
        <p className="suave">{hoy.antes.length ? 'No queda nada apuntado.' : 'No hay nada apuntado.'}</p>
      )}
      <div className="tbl-eventos">
        {hoy.filas.map((fila) => (
          <FilaDeHoy key={fila.clave} fila={fila} perfilesPorId={perfilesPorId} minutosAhora={minutosAhora} onAbrir={onAbrirEvento} />
        ))}
      </div>
      {hoy.mas > 0 && (
        <button type="button" className="btn btn-fantasma btn-mini" onClick={onAbrirDia}>
          {hoy.mas === 1 ? 'Y uno más' : `Y ${hoy.mas} más`}
        </button>
      )}
      {hoy.antes.length > 0 && (
        <p className="tbl-antes">Antes: {hoy.antes.map((i) => tituloDe(i, perfilesPorId)).join(', ')}</p>
      )}
    </section>
  )
}

function Ficha({ perfil, toca, estado, perfilesPorId, tamano, onAbrir }) {
  const hora = toca?.minutos != null ? deMinutos(toca.minutos) : ''
  return (
    <button type="button" className="tbl-ficha" onClick={() => onAbrir(perfil)}>
      <Retrato perfil={perfil} tamano={tamano} vista="cabeza" />
      <strong>{perfil.name}</strong>
      {toca ? (
        <span className="tbl-toca">
          <span className="tbl-emoji" aria-hidden="true">{emojiDe(toca)}</span>
          <b>{tituloDe(toca, perfilesPorId)}</b>
          {hora && <small>{hora}</small>}
        </span>
      ) : (
        <span className={'tbl-toca' + (estado === 'listo' ? ' listo' : ' nada')}>
          {estado === 'listo' ? 'Todo listo por hoy' : 'Nada para hoy'}
        </span>
      )}
    </button>
  )
}

function EstosDias({ dias, fecha, perfilesPorId, onAbrirEvento }) {
  return (
    <section className="tbl-carta tbl-proximos" aria-labelledby="tbl-proximos">
      <h2 id="tbl-proximos">Estos días</h2>
      {dias.length === 0 && <p className="suave">Nada apuntado en las próximas dos semanas.</p>}
      <ul>
        {dias.map(({ clave, fecha: dia, item }) => {
          const contenido = (
            <>
              <span className="tbl-texto">
                <small>{diaCorto(dia, fecha)}{item.minutos != null && `, ${deMinutos(item.minutos)}`}</small>
                <b>{tituloDe(item, perfilesPorId)}</b>
              </span>
              <Caras item={item} perfilesPorId={perfilesPorId} tamano={34} />
            </>
          )
          return (
            <li key={clave}>
              {item.tipo === 'evento' ? (
                <button type="button" className="tbl-proximo" onClick={() => onAbrirEvento(item)}>{contenido}</button>
              ) : (
                <div className="tbl-proximo">{contenido}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Seis caras caben grandes en dos filas; a partir de ahí, más pequeñas. */
const CARAS_GRANDES = 6

export default function NeveraTablero({
  datos, perfilesPorId, minutosAhora, onAbrirPersona, onAbrirCalendario, onAbrirEvento
}) {
  const hoy = useMemo(() => eventosDeHoy(datos, minutosAhora), [datos, minutosAhora])
  const gente = useMemo(() => genteDelTablero(datos, minutosAhora), [datos, minutosAhora])
  // Lo que viene no cambia con el minuto: solo con los datos o con el día.
  const { cuenta, dias } = useMemo(() => {
    const c = cuentaAtras(datos)
    return { cuenta: c, dias: proximosDias(datos, c?.evento.id) }
  }, [datos])
  const muchas = gente.length > CARAS_GRANDES

  return (
    <>
      <main className="tbl">
        <Hoy
          hoy={hoy}
          perfilesPorId={perfilesPorId}
          minutosAhora={minutosAhora}
          onAbrirEvento={onAbrirEvento}
          onAbrirDia={() => onAbrirCalendario('dia')}
        />

        <section className="tbl-carta tbl-gente" aria-labelledby="tbl-gente">
          <h2 id="tbl-gente">Le toca a</h2>
          <div className={'tbl-fichas' + (muchas ? ' muchas' : '')}>
            {gente.map((g) => (
              <Ficha key={g.perfil.id} {...g} perfilesPorId={perfilesPorId} tamano={muchas ? 60 : 92} onAbrir={onAbrirPersona} />
            ))}
          </div>
        </section>

        <div className="tbl-lado">
          {cuenta && (
            <section className="tbl-carta tbl-cuenta">
              <span className="tbl-numero">{cuenta.dias}</span>
              <span>{faltan(cuenta.dias)} <b>{cuenta.evento.titulo}</b></span>
            </section>
          )}
          <EstosDias dias={dias} fecha={datos.fecha} perfilesPorId={perfilesPorId} onAbrirEvento={onAbrirEvento} />
        </div>
      </main>

      <nav className="tbl-muelle" aria-label="Calendario">
        <button type="button" onClick={() => onAbrirCalendario('dia')}><Icono nombre="misiones" tamano={26} /> El día entero</button>
        <button type="button" onClick={() => onAbrirCalendario('semana')}><Icono nombre="cuadro" tamano={26} /> La semana</button>
        <button type="button" onClick={() => onAbrirCalendario('mes')}><Icono nombre="calendario" tamano={26} /> El mes</button>
      </nav>
    </>
  )
}
