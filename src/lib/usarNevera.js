import { useEffect, useRef, useState } from 'react'
import { tocaRefrescar } from './frescura'

// ------------------------------------------------------------------
// Los ganchos de la tablet de la nevera (docs/CALENDARIO.md, «El modo
// nevera»): un reloj que avanza, un temporizador de «nadie la toca», la
// pantalla encendida y los datos al día. Las cuentas están en `nevera.js` y
// en `frescura.js`; esto es lo que
// necesita un navegador de verdad y por eso no lleva tests propios.
// ------------------------------------------------------------------

/**
 * La hora, renovada cada `cada` milisegundos. Con `cada = 0` se queda
 * quieta: el calendario del móvil no necesita repintarse solo.
 */
export function useAhora(cada = 30_000) {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    if (!cada) return undefined
    const t = setInterval(() => setAhora(new Date()), cada)
    return () => clearInterval(t)
  }, [cada])
  return ahora
}

const MIRAR_CADA_MS = 15_000

/**
 * Vuelve a pedir los datos cuando toca, sin que nadie lo pida: cada minuto
 * en un corte, cada dos si solo falla el tiempo real y cada media hora si
 * todo va bien (`tocaRefrescar`). Con `activo = false`, de noche, no pide
 * nada; al despertar se mira en el acto.
 */
export function useRefrescoSolo({ activo, conexion, refresh }) {
  const ultimo = useRef({ conexion, refresh })
  useEffect(() => {
    ultimo.current = { conexion, refresh }
  }, [conexion, refresh])

  useEffect(() => {
    if (!activo) return undefined
    const mirar = () => {
      if (tocaRefrescar(ultimo.current.conexion)) ultimo.current.refresh()
    }
    mirar()
    const t = setInterval(mirar, MIRAR_CADA_MS)
    return () => clearInterval(t)
  }, [activo])
}

// `input` por lo que no pasa por el teclado: dictar una nota, o elegir la
// hora en la rueda del iPad.
const TOQUES = ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart']

/**
 * Llama a `alCumplir` cuando pasan `ms` sin que nadie toque la pantalla, y
 * vuelve a armarse: una tablet que nadie toca en toda la noche pasa a «hoy»
 * a medianoche sin que nadie se lo pida.
 */
export function useSinTocar(activo, alCumplir, ms) {
  const ultimo = useRef(alCumplir)
  useEffect(() => {
    ultimo.current = alCumplir
  }, [alCumplir])

  useEffect(() => {
    if (!activo) return undefined
    let t = null
    const cumplir = () => {
      ultimo.current?.()
      t = setTimeout(cumplir, ms)
    }
    const rearmar = () => {
      clearTimeout(t)
      t = setTimeout(cumplir, ms)
    }
    TOQUES.forEach((e) => document.addEventListener(e, rearmar, { passive: true }))
    rearmar()
    return () => {
      clearTimeout(t)
      TOQUES.forEach((e) => document.removeEventListener(e, rearmar))
    }
  }, [activo, ms])
}

/**
 * Que la pantalla no se apague (Screen Wake Lock). El navegador suelta el
 * candado cada vez que la página se esconde, así que se vuelve a pedir al
 * volver. Donde no existe no hay alternativa desde la web: en un iPad,
 * Acceso guiado con el bloqueo automático desactivado.
 */
export function usePantallaEncendida(activo) {
  useEffect(() => {
    if (!activo || typeof navigator === 'undefined' || !navigator.wakeLock?.request) return undefined
    let candado = null
    let vivo = true

    async function pedir() {
      try {
        const nuevo = await navigator.wakeLock.request('screen')
        if (vivo) candado = nuevo
        else nuevo.release?.().catch(() => {})
      } catch {
        // Batería baja o una pestaña sin foco: se vuelve a intentar al
        // volver a primer plano, que es cuando tiene sentido.
      }
    }
    const alVolver = () => {
      if (document.visibilityState === 'visible') pedir()
    }

    pedir()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      vivo = false
      document.removeEventListener('visibilitychange', alVolver)
      candado?.release?.().catch(() => {})
    }
  }, [activo])
}

/** ¿Este navegador sabe mantener la pantalla encendida? */
export const sabeMantenerEncendida = () => typeof navigator !== 'undefined' && !!navigator.wakeLock?.request
