# Gustos de El Gremio para unslop-ui

Decisiones del 2 de diciembre de 2026, al pasar unslop y unslop-ui por toda
la app (2.44.1). Cualquier pasada futura las lee antes de cortar nada. Los
títulos de sección van en inglés porque son los que busca la skill.

## Bans

- Los signos de exclamación
- El texto en mayúsculas sostenidas, salvo las siglas (PIN, XP, QR)
- La raya de inciso, con espacios o sin ellos; una raya sola como valor vacío sí vale
- Un emoji delante del texto de un botón, una pestaña o un título de sección: los mandos llevan un icono de src/components/Icono.jsx o ninguno

## Keep

- Todo el mundo de la peque, exclamaciones incluidas: KidHome.jsx, FichaPeque.jsx, JuegosPeque.jsx y los textos de los juegos en src/lib/juego.js. Es elogio dicho en voz alta a una niña de tres años, y ahí la exclamación es la entonación
- Los emoji que son contenido: el de cada misión, premio, meta, evento, avatar y mascota (la regla está escrita al principio de src/components/Icono.jsx)
- Los chips de estado ✓ y ⏳, y los avisos ⚠ de Datos y Dispositivos: dicen un estado
- El degradado de teal a oro de las barras de progreso (Home.jsx): es el progreso que se vuelve reconocimiento, el único sitio donde los dos colores se juntan a propósito
- La llama inquieta de la racha: se pinta desde un estado real
- El «·» que une un rótulo con su pista dentro de un mismo control, como en «Esfuerzo · decide los puntos y el reloj»

## Off

- unslop 14, porque la voz de la casa une dos cláusulas con dos puntos a propósito
