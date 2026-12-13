// ------------------------------------------------------------------
// El icono de una habilidad, en su color.
//
// Las ocho piezas de la guía son línea dorada, pensadas para el tablero
// oscuro que hubo hasta la 2.46.0: sobre blanco no llegan a 2:1. En vez de
// redibujarlas se usa su silueta como máscara y se pinta con el color de
// la habilidad, que sí pasa AA. La máscara está en `.hab-icono`.
// ------------------------------------------------------------------

export default function IconoHabilidad({ habilidad, className = '' }) {
  return (
    <span
      className={'hab-icono' + (className ? ' ' + className : '')}
      style={{ '--icono': `url(${habilidad.icono})`, color: habilidad.color }}
      aria-hidden="true"
    />
  )
}
