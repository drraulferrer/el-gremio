import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { guardarApunte, quitarDeAgenda, tacharApunte } from './accionesAgenda'
import { conCambios, esNota, resumir, soltarCambios, textoDe } from './apuntes'

// ------------------------------------------------------------------
// Escribir, tachar y borrar apuntes, con lo que se enseña mientras tanto
// (docs/CALENDARIO.md, «Los apuntes»).
//
// Igual que al marcar una misión en la nevera: lo tachado se pinta en el
// acto, se retira si la base falla, y se puede deshacer durante diez
// segundos. Devuelve lo mismo que espera `AvisosDeMarca`.
// ------------------------------------------------------------------

export function useApuntes({ familyId, autorId = null, agenda, refresh }) {
  const [cambios, setCambios] = useState(() => new Map())
  const enMarcha = useRef(new Map())
  const [hecho, setHecho] = useState(null)
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    setCambios((prev) => soltarCambios(prev, agenda))
  }, [agenda])

  const poner = (id, hechoAt) => setCambios((prev) => new Map(prev).set(id, hechoAt))
  const quitar = (id) => setCambios((prev) => new Map([...prev].filter(([i]) => i !== id)))

  async function cambiar(fila, hechoAt) {
    setAviso('')
    poner(fila.id, hechoAt)
    // Con la red lenta, «Deshacer» llega antes de que la base conteste a lo
    // primero: se espera el turno, para que gane lo último que se tocó.
    const turno = (enMarcha.current.get(fila.id) || Promise.resolve())
      .then(() => tacharApunte({ id: fila.id, hechoAt }))
    enMarcha.current.set(fila.id, turno)
    const r = await turno
    if (enMarcha.current.get(fila.id) === turno) enMarcha.current.delete(fila.id)
    if (r.error) {
      quitar(fila.id)
      setAviso(r.mensaje || 'No se ha podido guardar. Prueba otra vez.')
      return r
    }
    await refresh()
    return r
  }

  async function tachar(fila) {
    const texto = resumir(textoDe(fila))
    setHecho({ id: fila.id, fila, texto: esNota(fila) ? `Nota quitada: ${texto}` : `Hecho: ${texto}` })
    const r = await cambiar(fila, new Date().toISOString())
    if (r.error) setHecho(null)
    return r
  }

  const recuperar = (fila) => {
    setHecho(null)
    return cambiar(fila, null)
  }

  async function guardar(datos, anterior = null) {
    const r = await guardarApunte({ familyId, autorId, anterior, datos })
    if (!r.error) await refresh()
    return r
  }

  async function borrar(fila) {
    const r = await quitarDeAgenda({ id: fila.id })
    if (!r.error) await refresh()
    return r
  }

  return {
    agenda: useMemo(() => conCambios(agenda, cambios), [agenda, cambios]),
    guardar,
    borrar,
    tachar,
    recuperar,
    hecho,
    deshacer: () => recuperar(hecho.fila),
    quitarHecho: useCallback(() => setHecho(null), []),
    aviso,
    avisar: setAviso
  }
}
