// ------------------------------------------------------------------
// El escudo del gremio: el laurel dorado sobre un campo de cobalto.
//
// La pieza es un PNG de oro con fondo transparente, dibujado para ir
// sobre oscuro. En la vitela se quedaba en un amarillo pálido, así que el
// campo lo pone la hoja (`.escudo`) y la pieza no cambia.
// ------------------------------------------------------------------

const EMBLEMA = import.meta.env.BASE_URL + 'assets/emblema-gremio.png'

export default function Escudo({ tamano = 96 }) {
  return <img src={EMBLEMA} alt="" className="escudo" width={tamano} height={tamano} />
}
