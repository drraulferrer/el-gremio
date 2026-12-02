// ------------------------------------------------------------------
// «Marcado en la nevera», en la pestaña Validar del panel (fase 4 de
// docs/CALENDARIO.md).
//
// Lo marcado en la tablet de la cocina ya contó: no se valida, se repasa.
// Cada tarjeta ofrece las mismas frases de elogio que la validación, cada
// una ES el botón, y «Deshacer» para lo que no se hizo. La lógica de qué
// entra (hoy y ayer, sin elogio, sin mascotas) está en repasoNevera.js.
// ------------------------------------------------------------------

import { useState } from 'react'
import { Talis } from '../components/ui'
import Retrato from '../components/Retrato'
import Icono from '../components/Icono'
import { sugerenciasDeElogio, rachaDeMision } from '../lib/elogio'
import { flex, generoDe } from '../lib/genero'
import { textoCuando, revisarElogio, TEXTO_MAXIMO } from '../lib/repasoNevera'

export default function RepasoNevera({ items, perfilDe, retoDe, completions, onElogiar, onDeshacer }) {
  if (!items.length) return null
  return (
    <>
      <div className="titulo-seccion">Marcado en la nevera</div>
      <p className="suave" style={{ margin: '0 4px 12px' }}>
        Contó al marcarlo, sin pasar por un adulto. Si lo has visto, dile qué ha hecho bien; si no se hizo,
        deshazlo.
      </p>
      {items.map((item) => (
        <TarjetaNevera
          key={item.completion.id}
          item={item}
          perfil={perfilDe(item.completion.profile_id)}
          reto={retoDe(item.completion.challenge_id)}
          completions={completions}
          onElogiar={onElogiar}
          onDeshacer={onDeshacer}
        />
      ))}
    </>
  )
}

// Cerrada por defecto: una nevera de verdad marca quince cosas al día, y
// con las frases a la vista la sección empujaría los canjes fuera de la
// pantalla. Las frases salen al tocar «Elogiar».
function TarjetaNevera({ item, perfil, reto, completions, onElogiar, onDeshacer }) {
  const [abierta, setAbierta] = useState(false)
  const [escribiendo, setEscribiendo] = useState(false)
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const c = item.completion
  const genero = generoDe(perfil)
  const titulo = flex(reto?.title, genero) || 'Misión'
  // La racha se cuenta hasta el día de la marca, no hasta hoy: lo de ayer
  // se elogia con la racha que llevaba ayer.
  const racha = rachaDeMision(c.challenge_id, c.profile_id, completions, new Date(c.requested_at))
  const sugerencias = sugerenciasDeElogio({ reto, racha }).map((f) => flex(f, genero))

  async function elogiar(frase) {
    if (!revisarElogio(frase).ok) return
    setOcupado(true)
    await onElogiar(c.id, frase)
    setOcupado(false)
  }

  async function deshacer() {
    setOcupado(true)
    await onDeshacer(c.id)
    setOcupado(false)
  }

  return (
    <div className="carta">
      <div className="fila" style={{ marginBottom: 10 }}>
        <Retrato perfil={perfil} tamano={40} />
        <div className="crece">
          <strong>{reto?.emoji} {titulo}</strong>
          <div className="suave">
            {perfil?.name} · {textoCuando(item)} · +{c.xp} XP · +<Talis n={c.coins} />
          </div>
        </div>
      </div>

      <div className="fila">
        <button
          className="btn btn-mini crece"
          disabled={ocupado}
          onClick={() => setAbierta(!abierta)}
          aria-expanded={abierta}
          aria-label={`Elogiar a ${perfil?.name || ''}: ${titulo}`}
        >
          <Icono nombre="editar" tamano={18} /> Elogiar
        </button>
        <button
          className="btn btn-fantasma btn-mini"
          disabled={ocupado}
          onClick={deshacer}
          aria-label={`Deshacer ${titulo} de ${perfil?.name || ''}`}
        >
          <Icono nombre="atras" tamano={18} /> Deshacer
        </button>
      </div>

      {abierta && <div className="elogios" style={{ marginTop: 10 }}>
        {sugerencias.map((frase) => (
          <button key={frase} className="elogio" disabled={ocupado} onClick={() => elogiar(frase)}>
            {frase}
          </button>
        ))}
        <button className="elogio elogio-propio" disabled={ocupado} onClick={() => setEscribiendo(!escribiendo)}>
          <Icono nombre="editar" tamano={16} /> Escribir otro
        </button>
      </div>}

      {abierta && escribiendo && (
        <div className="campo" style={{ marginTop: 10 }}>
          <label>Tu elogio</label>
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={TEXTO_MAXIMO}
            autoFocus
            placeholder="Has…"
            onKeyDown={(e) => { if (e.key === 'Enter') elogiar(texto) }}
          />
          <button
            className="btn btn-exito btn-mini"
            disabled={!revisarElogio(texto).ok || ocupado}
            onClick={() => elogiar(texto)}
          >
            <Icono nombre="validar" tamano={18} /> Guardar el elogio
          </button>
        </div>
      )}
    </div>
  )
}
