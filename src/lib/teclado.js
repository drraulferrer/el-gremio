// ------------------------------------------------------------------
// Cuánto tapa el teclado de la pantalla.
//
// En el iPad y en el móvil el teclado se pone encima de la página sin
// avisar a la hoja de estilos: ni `dvh` ni `position: fixed` se enteran.
// iOS intenta subir el campo que se está escribiendo, pero la primera vez
// no siempre lo hace, y la ventana del PIN se quedaba debajo.
//
// Aquí se mide con `visualViewport` y se deja en `--teclado`, que las
// ventanas restan de su sitio (`.modal-fondo` en styles.css).
// ------------------------------------------------------------------

/**
 * Por debajo de esto no es un teclado: es la barra del navegador, o la
 * tira de atajos que iPadOS enseña con un teclado físico.
 */
const MINIMO = 100

/** Los píxeles de abajo que no se ven. Con la página ampliada, ninguno. */
export function altoDelTeclado({ alto, visible, desplazado = 0, escala = 1 }) {
  if (!alto || !visible || escala > 1.05) return 0
  const tapado = Math.round(alto - visible - desplazado)
  return tapado >= MINIMO ? tapado : 0
}

/** Mantiene `--teclado` al día. Devuelve cómo dejar de hacerlo. */
export function vigilarTeclado(ventana = globalThis.window) {
  const visor = ventana?.visualViewport
  if (!visor) return () => {}
  const raiz = ventana.document.documentElement

  const medir = () => {
    const alto = altoDelTeclado({
      alto: raiz.clientHeight,
      visible: visor.height,
      desplazado: visor.offsetTop,
      escala: visor.scale
    })
    raiz.style.setProperty('--teclado', `${alto}px`)
  }

  visor.addEventListener('resize', medir)
  visor.addEventListener('scroll', medir)
  return () => {
    visor.removeEventListener('resize', medir)
    visor.removeEventListener('scroll', medir)
  }
}
