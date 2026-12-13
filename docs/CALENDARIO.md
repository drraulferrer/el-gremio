# El calendario y la tablet de la nevera

Un calendario con vista de día, de semana y de mes donde se colocan las
misiones y los eventos de la casa, y un modo para tablet pensado para
dejarla en la nevera: toda la familia ve qué toca, a quién le toca y lo va
marcando sobre la marcha. Propuesto por la familia el 2-dic-2026; este
documento recoge sus decisiones y el diseño que sale de ellas.

## Lo que decidió la familia, y lo que cuesta

Cuatro preguntas, cuatro respuestas (2-dic-2026):

| Pregunta | Respuesta |
|---|---|
| ¿Qué va en el calendario? | **Misiones y eventos.** Además de colocar misiones en un día, citas sin puntos: dentista, cumpleaños, natación |
| ¿Qué pasa al marcar en la nevera? | **Cuenta en el acto**, sin pasar por la validación de un adulto |
| ¿Cómo se sabe quién marca? | **Tocar y confirmar**: se toca la tarea en la columna de cada persona y sale su cara con "¿Lo has hecho tú?". Desde la 2.46.0, en la lista de cada persona no se pregunta: ya se ha tocado su cara para entrar (13-dic) |
| ¿Con qué detalle se coloca? | **Hora exacta** |

Dos de ellas se apartan de reglas que la app tenía razonadas, y conviene
dejar escrito el coste para que nadie lo descubra después:

**Cuenta en el acto.** Hasta ahora lo que marca una junior queda pendiente
y un adulto lo valida con un elogio concreto, que es el componente con más
respaldo de todo el sistema de reconocimiento (ver la cabecera de
`completions` en `schema.sql`). En la nevera se pierde ese momento: la
misión se aprueba sin elogio y los Talis no pasan por las manos de nadie.
Los contrapesos que se ponen son tres:

- **Solo en la nevera.** En el móvil todo sigue como hoy. Lo marcado en la
  tablet lleva `completions.canal = 'nevera'`, así que siempre se puede
  saber qué se aprobó sin validar.
- **Deshacer.** Diez segundos para deshacer el toque en la propia tablet, y
  después desde el panel con `undo_completion`, que ya existe.
- **El elogio llega después.** Los adultos ven en el panel lo marcado en la
  nevera y pueden añadir el elogio cuando lo vean (fase 4, 2.45.0: ver «Lo
  marcado en la nevera, en el panel»).

**Hora exacta.** Se permite también «sin hora» (todo el día), porque un
cumpleaños no tiene hora y obligar a poner una fabricaría datos falsos. Lo
que lleva hora se ordena por ella; lo que no, va arriba.

## Qué es y qué no es

Es **una capa de fechas encima de lo que ya hay**. No sustituye el patrón
semanal de las diarias ni «programar mañana» (`plan_diario`): una diaria
sigue saliendo los días que marca su patrón, y el calendario solo le añade
una hora habitual para ordenarla dentro del día.

**No es un ranking.** La regla de `Cuadro.jsx` («la app no tiene ranking a
propósito») vale aquí con más motivo, porque la nevera la ve toda la casa a
la vez. Cada tarea lleva su marca de hecha o no hecha y nada más: ni
contadores por persona («3 de 5»), ni barras de progreso, ni orden por lo
hecho. Las columnas van por rol, como en el resto de la app.

## El modelo (migración 063)

Tres cambios, todos aditivos: un cliente anterior sigue funcionando.

**`challenges.hora` (time, null).** La hora habitual de una misión: «hacer
la cama, 8:00». Con ella el día de la nevera se ordena solo, sin colocar
cada diaria a mano. Null es «sin hora».

**`agenda`, tabla nueva.** Una fila es una de dos cosas:

- **Una misión colocada**: `challenge_id` y `profile_id` (para quién), en
  un `dia` y, si se quiere, a una `hora`. Es «limpiar el baño, el sábado a
  las 11, Marta».
- **Un evento**: `titulo`, `emoji`, `participantes` (null es todo el
  gremio), `dia`, `hora` y `minutos` de duración. No da XP ni Talis y no se
  marca como hecho.

Los eventos pueden repetirse: `repite` es `'no'`, `'semanal'` (con `dias`,
los mismos números ISO que `challenges.days`, y un `hasta` opcional) o
`'anual'` (cumpleaños). Una misión colocada no se repite: para eso ya
están las frecuencias de las misiones.

Reglas en la base, igual que el resto:

- RLS `familia_miembro`, el mismo patrón que `plan_diario`.
- Una `check` que obliga a ser una cosa o la otra: misión (`challenge_id`
  y `profile_id`, sin `titulo`) o evento (`titulo`, sin `challenge_id`).
- `dia` entre hace 7 días y dentro de 400. `plan_diario` limita a ±2 días
  porque solo sirve para mañana; aquí el eje es el año, y el tope existe
  por lo mismo que allí: que una cuenta no pueda insertar diez mil fechas.
- `tope_de_filas` con un máximo de 3.000 filas por gremio.
- En `supabase_realtime`, para que la nevera se entere de lo que se coloca
  desde un móvil.

**`completions.canal` (text, null).** `'nevera'` cuando se marcó en la
tablet; null en todo lo demás.

## Qué sale cada día (`src/lib/calendario.js`)

Lógica pura, sin red, con tests. Para una fecha y una persona salen:

1. **Las diarias de ese día**, por la vía de siempre (`planDelDia`: patrón
   semanal, o plan si lo hay), a su hora habitual.
2. **Las misiones colocadas ese día** para esa persona, a la hora de la
   colocación, que manda sobre la habitual.
3. **Los eventos** en los que participa, con la repetición ya resuelta.
4. **Una bandeja «cuando sea»** con las semanales y mensuales que no
   tienen día colocado en ese periodo. Se pueden hacer cualquier día, como
   ahora; si se colocan, salen en su día y desaparecen de la bandeja.

Hecha o no hecha se decide con la misma regla que `canDo`, pero mirando la
fecha del calendario y no la de hoy: una diaria está hecha si hay una
completación aprobada o pendiente ese día, una semanal si la hay esa
semana, una mensual si la hay ese mes y una única si la hay alguna vez.
Todo en la zona horaria del gremio, con `dayKey`, `weekKey` y `monthKey`.

**Solo se marca hoy.** Los días pasados se ven como quedaron y los futuros
son plan. Marcar ayer desde la nevera apuntaría hoy, porque `completions`
no guarda para qué día cuenta, solo cuándo se pidió.

## Las tres vistas

- **Día.** En el móvil, una lista por horas con la cara de cada cual. En la
  tablet, una columna por persona con su retrato arriba y una línea que
  marca la hora actual.
- **Semana.** Siete columnas con **lo puntual** de cada día: citas,
  eventos que no son semanales, cumpleaños, apuntes y misiones colocadas. Lo que se
  repite (las diarias y los eventos semanales) no se despliega aquí: «Y lo
  de cada día ›» y el nombre del día abren su vista entera. En el panel,
  cada día lleva un «+» para apuntar en él una cita, una misión o una nota;
  en la nevera, el mismo «+» abre el apunte.
- **Mes.** La rejilla clásica con lo puntual como fichas pequeñas. Tocar
  un día lo **elige**: debajo sale lo puntual de ese día, con «Ver el día
  entero ›» y, en el panel, «+ Evento» y «+ Misión» para ese día. En la
  tablet en horizontal sale al lado: debajo quedaba fuera de la pantalla, y
  con él el botón de apuntar.

Lo de «puntual» lo pidió la familia el 2-dic al ver la 2.43.0: la primera
semana plegaba las diarias pero enseñaba la natación de cada miércoles y
jueves, y el mes no servía para apuntar. Un cumpleaños se repite cada año,
pero en su mes sale una vez, y por eso cuenta como puntual.

En las tres, una fila de caras para filtrar por persona.

**Dónde está (2.44.0).** Sin pestaña propia en la barra, que ya va llena:

- **Para mirar**, en la pestaña Misiones de cada cual, con un conmutador
  «Lista · Calendario». Empieza filtrado por la persona que lo abre. Se
  toca un evento para leer su detalle; las misiones se marcan desde la
  lista, como siempre.
- **Para colocar y apuntar**, en el panel, con el icono del calendario de
  la cabecera (junto a los ajustes). Tocar un evento lo edita; tocar una
  misión colocada la mueve o la quita del día; tocar una diaria la coloca
  a otra hora solo ese día; tocar una de la bandeja le da un día. Para
  apuntar en un día concreto sin pasar por su vista: el «+» de cada día en
  la semana, o «+ Evento» y «+ Misión» bajo el día elegido en el mes.
- **La hora habitual**, en el editor de misiones del panel.

La columna por persona del día y la línea de la hora actual son de la
tablet, desde la 2.44.0.

Quién puede qué: **todo el mundo ve**; **colocar misiones, crear eventos y
poner la hora habitual** es de adultos y va detrás del PIN, como el resto
del panel. En la nevera, además, **cualquiera apunta** notas, citas, recados,
llamadas, tareas de todos y cumpleaños.

## El modo nevera

Se activa en el aparato desde Ajustes › Dispositivos, detrás del PIN: «Esta
tablet es la de la nevera». Es una marca del aparato en `localStorage`
(`gremio_nevera`), como las demás marcas de aparato, no un dato del gremio.
Guarda el gremio y no un simple «sí»: con dos gremios en la misma tablet,
la nevera es de uno. Cerrar sesión la quita.

**Hecho en la 2.44.0** (2-dic). El código: `src/lib/nevera.js` (la marca,
las columnas, qué se marca y la línea de la hora, con tests),
`src/lib/accionesNevera.js` (apuntar y aprobar, deshacer),
`src/lib/usarNevera.js` (reloj, vuelta a hoy, pantalla encendida),
`src/screens/Nevera.jsx` y `src/screens/NeveraVistas.jsx`.

Con la marca puesta, la app arranca en **el tablero** en lugar del selector
de perfiles. Hasta la 2.45.0 arrancaba en la vista de día, que sigue ahí en
"El día entero". Así funciona la tablet:

- **Marcar.** Se toca una tarea de hoy en la columna de alguien y sale su
  cara con «¿Lo has hecho tú?». Al confirmar se apunta y se aprueba en el
  acto con `canal = 'nevera'`, y aparece «Deshacer» durante diez segundos.
  Para la peque suena su estrella, la misma de su pantalla. En la
  columna de una mascota la pregunta es otra, «¿Quién lo ha hecho?», y se
  guarda en `registrado_por`, como ya hace `apuntarMisionDeMascota`.
- **Lo de todo el gremio va una vez, arriba**, y no repetido en cada
  columna. Un evento con participantes sale en la columna de cada uno.
- **Solo se marca lo de hoy que no está hecho ni pendiente.** Lo que alguien
  pidió desde su móvil lo resuelve un adulto en el panel, no un toque en la
  cocina.
- **Vuelve sola al tablero** tras dos minutos sin que nadie la toque.
- **No se apaga la pantalla**, con la API Screen Wake Lock donde exista.
- **Se recarga sola** si hay versión nueva, en uno de esos ratos de dos
  minutos quieta, con la guarda contra el bucle de `recargarSiToca`.
- **Se entera sola** de lo que se marca o se coloca desde los móviles, por
  el canal de tiempo real que ya usa la app, con `agenda` añadida.
- **Salir del modo nevera, colocar misiones y editar los eventos del panel**
  piden el PIN de adulto. Apuntar, no: ver "Los apuntes".

### El tablero

**Hecho en la 2.46.0** (13-dic), a petición de la familia tras ver The
Burrow (`github.com/theNetworkChuck/the-burrow`, licencia MIT). De allí se
toma la disposición en tarjetas; ni el código ni los dibujos. El código:
`src/lib/tablero.js` (qué sale y en qué orden, con tests),
`src/screens/NeveraTablero.jsx` y `src/screens/NeveraPersona.jsx`.

Lo que cambia es la pregunta que responde la pantalla. Las columnas enseñan
el día entero de todos, y con cinco personas la quinta se salía por la
derecha. El tablero enseña qué viene y qué le toca a cada cual, cabe entero
en 1.024 × 768 y deja las columnas a un toque, en "El día entero".

- **Hoy**: los eventos del día, con lo que está pasando y lo siguiente
  destacados ("Lo siguiente, en 25 min"), después lo de más tarde y lo de
  todo el día. Lo que ya pasó baja a una línea, "Antes: …". Caben cinco; si
  hay más, "Y 2 más" abre el día.
- **Notas**: los post-its, en el centro (ver "Los apuntes").
- **Le toca a**: una ficha por persona con **una sola** misión. Hasta la
  2.47.1 eran caras grandes y ocupaban el centro; desde la 2.48.0 son una
  tira de botones pequeños encima del muelle, porque la familia quiso ese
  sitio para las notas. No es la
  primera de la lista: si alguien no marca "hacer la cama", esa taparía el
  resto del día. El orden es lo que cae cerca de ahora (desde dos horas
  antes de su hora hasta una después), lo que no tiene hora, lo que falta
  por llegar y, lo último, lo atrasado. Sin nada pendiente, "Todo listo por
  hoy"; sin nada ese día, "Nada para hoy". Ni "3 de 5", ni Talis, ni barra,
  y las caras van siempre en el mismo orden, por rol.
- **La cuenta atrás**: el próximo evento **sin hora** que no es de cada
  semana, hasta cien días. Un cumpleaños, Nochebuena o un viaje no tienen
  hora; la revisión de la caldera sí, y por eso no sale aquí. Quien quiera
  una cuenta atrás apunta el evento como "todo el día".
- **Estos días**: lo puntual de las dos semanas siguientes, cuatro como
  mucho.

### Los apuntes

**Hecho en la 2.48.0** (13-dic), con la migración 064. La familia pidió
poder escribir en la nevera: citas, tareas que no son de nadie en
particular, cumpleaños, llamadas, recados y notas como un post-it. El código:
`src/lib/apuntes.js` (las clases y qué sale, con tests),
`src/lib/usarApuntes.js` y `src/screens/Apuntes.jsx`.

Un apunte es un evento de `agenda` con `clase`. No hay tabla nueva, y una
app anterior lo enseña como un evento corriente.

| Clase | Hora | Quién va | Se tacha | Dónde sale |
|---|---|---|---|---|
| Nota | no | no | se quita | En el centro del tablero, desde su día y hasta que alguien la quita |
| Cita | sí | sí | no | En "Hoy" y en la lista de quien va |
| Recado, llamada, tarea de todos | sí | no | sí | En "Hoy", con su casilla |
| Cumpleaños | no | no | no | Vuelve cada año y alimenta la cuenta atrás |

- **Desde dónde.** En la nevera, "+ Nota" en el tablero, el "+" de cada día
  de la semana y "+ Apuntar este día" en el mes y en el día. En el panel,
  "+ Nota o recado", para dejar una nota desde el móvil.
- **Sin PIN.** No da XP ni Talis y no avisa a nadie, así que no hay nada que
  proteger. El coste: cualquiera que pase por la cocina puede escribir,
  cambiar o borrar un apunte. Los eventos que crea un adulto en el panel no
  llevan clase y en la nevera solo se leen.
- **Lo de todos no es de nadie.** Un recado no le sale a ninguna persona en
  su lista ni lleva caras: si nadie lo hace, nadie queda señalado.
- **Lo que no se hace se queda.** Un recado sin tachar sigue en el tablero
  siete días, con "De ayer" o "Del martes". Antes, "comprar pilas"
  habría desaparecido a medianoche.
- **Tachar es un toque**, con "Deshacer" durante diez segundos. Al quitar una
  nota, igual. En la tablet el aviso sale en la cabecera, porque abajo tapaba
  el botón de la semana.
- **Primero se lee.** Tocar una nota la abre entera; para cambiarla hay otro
  botón. Así el teclado no salta a quien solo quería leer.
- **Escribir cuenta como tocar.** La vuelta al tablero a los dos minutos mira
  también el evento `input`, porque dictar no pulsa ninguna tecla.
- **Las notas puestas se cargan siempre**, aunque tengan meses: la carga de la
  agenda empieza unas semanas atrás, y una nota vieja se habría caído del
  tablero sin que nadie la quitara.

En la base, `clase` admite solo esas seis y nunca en una misión, y `hecho_at`
solo se puede poner en lo que se hace. El texto largo de una nota va en
`nota` (280) y su resumen en `titulo` (120), que es lo que cabe en el mes.

### La lista de cada persona

Se abre al tocar una cara: lo que le falta, lo que puede hacer cuando sea,
lo hecho hoy y sus citas. **Tocar una tarea la marca, sin preguntar**,
porque para llegar ahí ya se ha tocado la cara: son los mismos dos toques
que en las columnas. En la de una mascota sí se pregunta quién ha sido.

La tarea marcada se va de la lista y la siguiente sube justo debajo del
dedo. En la prueba, un doble toque marcaba las dos; por eso, tras cada
marca, la lista no atiende otro toque en 0,8 segundos. El "Deshacer" sigue
visible aunque se vuelva al tablero.

### Los datos al día

Hasta la 2.45.0 la tablet solo recargaba con un aviso de tiempo real, y los
que se pierden sin wifi no se repiten. Reproducido el 13-dic con un servidor
local que se tira y se levanta: lo marcado desde un móvil durante el corte
no aparecía al volver la red, y nada lo decía. Ahora (`src/lib/frescura.js`,
con tests):

- Al caerse el canal se prueba a cargar, y al volver se carga otra vez. Vale
  para toda la app, no solo para la nevera.
- La nevera, además, pide los datos por su cuenta: cada minuto en un corte,
  cada dos si hay red pero falla el tiempo real y cada media hora si todo va
  bien. No más a menudo, porque cada carga son dieciocho consultas.
- Tras un minuto de corte, arriba sale "Sin conexión desde las 7:40". Si hay
  red pero la base contesta con un error, "Sin actualizar desde las 7:40".

### De noche

De 23:00 a 6:30, tras dos minutos sin que nadie la toque, la pantalla se
queda en negro con la hora. El primer toque solo la despierta y no llega a
lo que hay debajo. La pantalla sigue encendida: desde la web no se puede
apagar sin que la tablet se bloquee. Las horas son constantes de
`src/lib/nevera.js` (`NOCHE_DESDE`, `NOCHE_HASTA`), no un ajuste.

## Lo marcado en la nevera, en el panel

**Hecho en la 2.45.0** (2-dic). En Validar, después de los canjes, una
sección «Marcado en la nevera» con lo que contó en la tablet sin pasar por
un adulto. El código: `src/lib/repasoNevera.js` (qué entra y cómo se dice
la hora, con tests), `elogiarDespues` en `src/lib/accionesNevera.js` y
`src/screens/RepasoNevera.jsx`.

- **Qué entra.** Lo de `canal = 'nevera'`, aprobado y sin elogio, de hoy y
  de ayer en la zona del gremio. Ayer entra porque lo de la noche se repasa
  a la mañana siguiente; más atrás, un elogio ya no dice nada. Ayer se
  calcula desde el mediodía de ayer, porque el día que se retrasa la hora
  dura 25 y restar 24 horas a las 23:30 cae en el mismo día.
- **Sin mascotas.** Su elogio sería para quien lo hizo (`registrado_por`),
  y esa persona no tiene dónde verlo. Lo de la mascota sigue en «Hecho hoy».
- **Cada tarjeta, cerrada.** Cara, misión, «Leo · ayer a las 20:40» y dos
  botones: «Elogiar», que abre las mismas frases de la validación (cada una
  ES el botón, más «Escribir otro»), y «Deshacer». Cerrada porque una
  nevera de verdad marca quince cosas al día.
- **El elogio no pisa.** Se escribe con un `update` filtrado por
  `canal = 'nevera'` y `praise is null`: si otro adulto se adelantó, el
  segundo recibe «Esa marca ya tiene elogio, o ya no está». La política
  `familia_miembro` de `completions` ya permitía escribir, así que no hubo
  migración.
- **Deshacer llega hasta ayer**, no solo hoy como en «Hecho hoy». Allí
  deshacer lo antiguo es reescribir algo que un adulto validó; aquí nadie
  lo validó, y el repaso es la validación que faltó.
- **No es una cola.** No suma en el contador de Validar ni tiene «visto»:
  lo que nadie elogia sale de la lista al acabar el día siguiente. Una vez
  elogiado, lo de hoy pasa a «Hecho hoy» con su elogio y la marca «en la
  nevera»; lo de ayer se ve en el historial y en el muro de esa persona.

Si la familia quisiera una cola de verdad, con «visto sin elogio», haría
falta una columna (`completions.repasado_at`) y una migración. Se dejó
fuera a propósito: obliga a despachar cada marca, y eso es lo que la
nevera vino a quitar.

## Fases

| Fase | Qué | Se ve |
|---|---|---|
| 1 | Migración 063, su espejo en `schema.sql`, `src/lib/calendario.js`, el backend simulado y los tests | Nada todavía. La migración se aplica en producción con la fase 2 |
| 2 | El calendario en la app: día, semana y mes; colocar misiones, crear eventos y la hora habitual en el editor de misiones. Hecha el 2-dic, con la 063 aplicada ese día | 2.43.0 |
| 3 | El modo nevera: disposición de tablet, marcar con confirmación, deshacer, vuelta a hoy, pantalla encendida. Hecha el 2-dic, con la semana y el mes para lo puntual | 2.44.0 |
| 4 | Lo marcado en la nevera: lista para adultos, deshacer y elogio a posteriori. Hecha el 2-dic, sin migración | 2.45.0 |
| 5 | El tablero, la lista de cada persona, los datos al día y la noche. Hecha el 13-dic, sin migración | 2.46.0 |
| 6 | Los apuntes: notas como post-its, citas, recados, llamadas, tareas de todos y cumpleaños desde la nevera. Hecha el 13-dic, con la migración 064 | 2.48.0 |
| 7 | La cena de hoy, y quizá una nota dibujada con el dedo. Necesita migración | Pendiente |

## Lo que queda abierto

- **Screen Wake Lock en iPad.** No está comprobado en el aparato de la
  casa. Si no funciona, la alternativa es el Acceso guiado de iPadOS con
  el bloqueo automático desactivado, que es configuración del aparato y no
  de la app.
- **Muchas columnas en "El día entero".** Cada columna pide 230 píxeles: a
  1.024 de ancho caben cuatro, y con cinco o más personas se desplazan de
  lado. Desde la 2.46.0 ya no es lo primero que se ve: el tablero enseña a
  todos.
- **El tablero en la tablet de la casa.** Medido en el navegador a 1.024 ×
  768. Falta verlo en el aparato, con los datos de la familia.
- **La vuelta al tablero depende de que la página esté despierta.** Un
  navegador que congela la pestaña (pantalla apagada, otra app delante)
  aplaza el temporizador, y la nevera vuelve al despertar, no a los
  dos minutos exactos. En la prueba del 2-dic, con el panel del navegador
  oculto, pasó eso: volvió al despertarlo.
- **Saltarse una repetición** (no hay natación en vacaciones). Queda fuera
  de la primera versión: se borra y se vuelve a crear con `hasta`.
- **Purgar la agenda antigua.** Con el tope de 3.000 filas y el ritmo
  esperable (unas diez colocaciones por semana) hay años de margen, pero
  hará falta una purga como la de `plan_diario` en el cron de las 4:12.
- **Privacidad en la cocina.** La nevera la ve quien entre en casa. Los
  títulos de los eventos se leen desde la puerta; si eso molesta, la
  solución es un evento «privado» que en la nevera solo enseñe la hora. Con
  las notas pesa más, porque van en grande y en el centro.
