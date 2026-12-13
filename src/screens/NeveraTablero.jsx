import { useMemo } from 'react'
import Retrato from '../components/Retrato'
import Icono from '../components/Icono'
import { PostIt } from './Apuntes'
import { deCuando, notasPuestas, resumir, seHace, textoDe } from '../lib/apuntes'
import {
  cuentaAtras, diaCorto, enCuanto, eventosDeHoy, faltan, genteDelTablero, proximosDias
} from '../lib/tablero'
import { Caras, deMinutos, emojiDe, tituloDe } from './CalendarioVistas'

// ------------------------------------------------------------------
// El tablero de la nevera (docs/CALENDARIO.md, «El tablero»): qué pasa
// hoy, las notas de la casa, qué viene y qué le toca a cada cual. Se lee
// desde la puerta de la cocina, sin tocar nada.
//
// Las notas van en el centro y la gente en una tira, desde la 2.48.0: las
// caras grandes ocupaban el mejor sitio para decir una sola cosa cada una.
// Junto a cada cara va lo que toca ahora. Ni «3 de 5», ni Talis, ni barra: la
// ve toda la casa a la vez, y el orden de las caras no cambia nunca.
// ------------------------------------------------------------------

function cuandoEnPalabras(fila, minutosAhora, hoy) {
  if (fila.cuando === 'siguiente') return `Lo siguiente, ${enCuanto(fila.minutos - minutosAhora)}`
  if (fila.cuando === 'ahora') return `Ahora, hasta las ${deMinutos(fila.minutos + fila.duracion)}`
  if (fila.cuando === 'atrasado') return deCuando(fila.evento.dia, hoy)
  return ''
}

function FilaDeHoy({ fila, fecha, perfilesPorId, minutosAhora, onAbrir, onTachar }) {
  const cuando = cuandoEnPalabras(fila, minutosAhora, fecha)
  const destaca = fila.cuando === 'siguiente' || fila.cuando === 'ahora'
  const contenido = (
    <button type="button" className={'tbl-evento' + (destaca ? ' destacado' : '')} onClick={() => onAbrir(fila)}>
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
  if (!seHace(fila.evento)) return contenido
  // La casilla va aparte: se tacha de un toque, sin abrir nada.
  return (
    <div className={'tbl-con-casilla' + (destaca ? ' destacado' : '')}>
      {contenido}
      <button type="button" className="tbl-casilla" aria-label={`Hecho: ${fila.evento.titulo}`} onClick={() => onTachar(fila.evento)}>
        <span className="nev-marca" aria-hidden="true" />
      </button>
    </div>
  )
}

const enLinea = (items, perfilesPorId) => items.map((i) => tituloDe(i, perfilesPorId)).join(', ')

function Hoy({ hoy, fecha, perfilesPorId, minutosAhora, onAbrirEvento, onAbrirDia, onTachar }) {
  return (
    <section className="tbl-carta tbl-hoy" aria-labelledby="tbl-hoy">
      <h2 id="tbl-hoy">Hoy</h2>
      {hoy.filas.length === 0 && (
        <p className="suave">{hoy.antes.length + hoy.hechos.length ? 'No queda nada apuntado.' : 'No hay nada apuntado.'}</p>
      )}
      <div className="tbl-eventos">
        {hoy.filas.map((fila) => (
          <FilaDeHoy
            key={fila.clave}
            fila={fila}
            fecha={fecha}
            perfilesPorId={perfilesPorId}
            minutosAhora={minutosAhora}
            onAbrir={onAbrirEvento}
            onTachar={onTachar}
          />
        ))}
      </div>
      {hoy.mas > 0 && (
        <button type="button" className="btn btn-fantasma btn-mini" onClick={onAbrirDia}>
          {hoy.mas === 1 ? 'Y uno más' : `Y ${hoy.mas} más`}
        </button>
      )}
      {hoy.antes.length > 0 && (
        <p className="tbl-antes">Antes: {enLinea(hoy.antes, perfilesPorId)}</p>
      )}
      {hoy.hechos.length > 0 && (
        <p className="tbl-antes">Hecho: {enLinea(hoy.hechos, perfilesPorId)}</p>
      )}
    </section>
  )
}

/**
 * El corcho: los post-its de la casa y el hueco para poner otro. Con
 * muchos, el hueco sube a la cabecera: al final de la lista se perdía.
 */
function Notas({ notas, onAbrir, onApuntar }) {
  const muchas = notas.length > NOTAS_GRANDES
  return (
    <section className="tbl-carta tbl-notas" aria-labelledby="tbl-notas">
      <div className="fila-separada">
        <h2 id="tbl-notas">Notas</h2>
        {muchas && <button type="button" className="btn btn-mini btn-fantasma" onClick={onApuntar}>+ Nota</button>}
      </div>
      <div className={'tbl-corcho' + (muchas ? ' muchas' : '')}>
        {notas.map((fila) => (
          <PostIt key={fila.id} texto={textoDe(fila)} aria-label={`Nota: ${resumir(textoDe(fila))}`} onClick={() => onAbrir(fila)} />
        ))}
        {!muchas && (
          <button type="button" className="postit-hueco" onClick={onApuntar}>
            <span aria-hidden="true">+</span> {notas.length ? 'Nota' : 'Pon la primera nota'}
          </button>
        )}
      </div>
    </section>
  )
}

function Ficha({ perfil, toca, estado, perfilesPorId, onAbrir }) {
  const hora = toca?.minutos != null ? deMinutos(toca.minutos) : ''
  return (
    <button type="button" className="tbl-ficha" onClick={() => onAbrir(perfil)}>
      <Retrato perfil={perfil} tamano={44} vista="cabeza" />
      <span className="tbl-texto">
        <strong>{perfil.name}</strong>
        {toca ? (
          <span className="tbl-toca">
            <span aria-hidden="true">{emojiDe(toca)}</span> {hora && <small>{hora}</small>} {tituloDe(toca, perfilesPorId)}
          </span>
        ) : (
          <span className={'tbl-toca' + (estado === 'listo' ? ' listo' : '')}>
            {estado === 'listo' ? 'Todo listo' : 'Nada para hoy'}
          </span>
        )}
      </span>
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

/** Cinco notas y el hueco caben grandes; a partir de ahí, más pequeñas. */
const NOTAS_GRANDES = 5

export default function NeveraTablero({
  datos, perfilesPorId, minutosAhora,
  onAbrirPersona, onAbrirCalendario, onAbrirEvento, onAbrirNota, onApuntar, onTachar
}) {
  const hoy = useMemo(() => eventosDeHoy(datos, minutosAhora), [datos, minutosAhora])
  const gente = useMemo(() => genteDelTablero(datos, minutosAhora), [datos, minutosAhora])
  // Lo que viene no cambia con el minuto: solo con los datos o con el día.
  const { cuenta, dias } = useMemo(() => {
    const c = cuentaAtras(datos)
    return { cuenta: c, dias: proximosDias(datos, c?.evento.id) }
  }, [datos])
  const notas = useMemo(() => notasPuestas(datos.agenda, datos.fecha), [datos.agenda, datos.fecha])

  return (
    <>
      <main className="tbl">
        <Hoy
          hoy={hoy}
          fecha={datos.fecha}
          perfilesPorId={perfilesPorId}
          minutosAhora={minutosAhora}
          onAbrirEvento={onAbrirEvento}
          onAbrirDia={() => onAbrirCalendario('dia')}
          onTachar={onTachar}
        />

        <Notas notas={notas} onAbrir={onAbrirNota} onApuntar={onApuntar} />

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

      <section className="tbl-gente" aria-label="Le toca a">
        {gente.map((g) => (
          <Ficha key={g.perfil.id} {...g} perfilesPorId={perfilesPorId} onAbrir={onAbrirPersona} />
        ))}
      </section>

      <nav className="tbl-muelle" aria-label="Calendario">
        <button type="button" onClick={() => onAbrirCalendario('dia')}><Icono nombre="misiones" tamano={26} /> El día entero</button>
        <button type="button" onClick={() => onAbrirCalendario('semana')}><Icono nombre="cuadro" tamano={26} /> La semana</button>
        <button type="button" onClick={() => onAbrirCalendario('mes')}><Icono nombre="calendario" tamano={26} /> El mes</button>
      </nav>
    </>
  )
}
