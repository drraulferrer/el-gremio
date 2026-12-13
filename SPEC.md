# SPEC · El Gremio

Especificación de la webapp de gamificación familiar. Este documento es la fuente de verdad para iterar el proyecto (formato compatible con un bucle SPEC → BUILD → REVIEW).

## 1. Contexto y decisiones cerradas

- Cuatro miembros de partida: dos adultos, una junior (11 años) y una peque (3 años). Desde agosto de 2026 el número es configurable (de 1 a 8) y los roles se pueden combinar como haga falta; la única invariante es que quede **al menos una persona adulta activa**, porque si no nadie puede validar.
- Las bajas son **retiradas**, no borrados: un perfil inactivo sale del selector pero conserva historial e insignias, y la XP que aportó sigue contando en las metas ya cerradas. El borrado real existe, pero solo sobre perfiles ya retirados, con confirmación por nombre y aviso numérico de lo que se pierde.
- La app vive en el dispositivo de cada miembro: webapp desplegada (Vite + React + Supabase + Vercel), instalable como PWA ligera.
- Los padres validan cada reto completado. Excepción deliberada: el rol peque recibe la estrella al momento porque a los 3 años la recompensa diferida no funciona.
- La peque **sí opera la app**, en una pantalla propia adaptada a su edad (revisión de agosto de 2026; la versión anterior de esta especificación decía que solo la manejaban los adultos). El panel parental conserva su pestaña Peque como vía alternativa cuando la tablet no está a mano.
- Sin ranking entre miembros. La única estructura comparativa es cooperativa: la meta del gremio.
- **El sistema es de habilidades, no de tareas** (revisión de agosto de 2026). Cada misión entrena una de ocho competencias: hogar, salud, aprendizaje, amabilidad, responsabilidad, cooperación, creatividad y autonomía. El objetivo declarado deja de ser "hacer la cama" y pasa a ser "volverse más autónoma". Fundamento y referencias en `docs/FUNDAMENTO-CIENTIFICO.md`.
- **El elogio específico es el componente central**, no un adorno: al validar, cada sugerencia de elogio ES el botón de validar, de forma que el camino de menor esfuerzo pasa a ser el que dice algo concreto. Diseñado así porque añadir un paso extra habría hecho que se dejara de validar.
- Recompensas dobles: progresión virtual (XP, niveles, insignias, rangos por habilidad) más catálogo de premios reales canjeables con Talis. Los premios se ordenan en tres niveles y el catálogo prioriza el nivel 1 (decidir algo), que es el que mejor sostiene el hábito. Los Talis son un andamio que se retira cuando el hábito se consolida.
- Se gamifica la fricción (hábitos y tareas que cuestan), no las actividades ya placenteras, para no minar la motivación intrínseca.
- Una única cuenta de autenticación familiar; perfiles internos estilo consola; panel parental protegido por PIN.
- **Cada perfil declara con qué género le habla la app** (femenino, masculino o sin especificar). Las cadenas que concuerdan llevan tres formas escritas a mano, `{masculino|femenino|neutra}`, y la neutra está **reescrita** para no necesitar marca: nada de arrobas ni de barras, que no se leen en voz alta y hay una criatura de tres años a la que le leen la pantalla. Sin especificar es el valor por defecto y, por tanto, el que más se lee.
- Se flexiona lo que habla de quien hace la misión ("Vestirse {solo|sola|sin ayuda}"), los rangos, las insignias y las etiquetas de rol. **No** se flexiona lo que habla de terceras personas ("Ayudar a su hermana", "Leer con las niñas"): describe a esta familia y se edita desde el panel.

## 2. Economía

- La XP nunca se gasta; solo sube. Determina el nivel.
- Curva de nivel: `xpAcumulada(nivel) = 50 · nivel · (nivel − 1)`. Nivel 2: 100 XP; nivel 3: 300; nivel 4: 600; nivel 5: 1000.
- Los Talis se ganan junto a la XP y se gastan en la tienda. Separar ambos evita que canjear se sienta como perder progreso. **Talis es el nombre narrativo; en el esquema la columna es `coins` y no hay migración que los renombre** (ver `src/lib/talis.js` y `docs/TALIS.md`).
- La proporcionalidad entre edades se regula en los valores de XP y Talis de cada misión, no en curvas distintas por persona.
- Frecuencias de misión: `diario` (una vez por día natural), `semanal` (una vez por semana ISO), `mensual` (una vez por mes natural), `unico` (una sola vez). Limitación conocida: las tareas trimestrales o anuales se modelan como `unico` y se reactivan a mano.
- Un rechazo no consume la frecuencia: la misión vuelve a estar disponible.
- **Toda misión conseguida se puede deshacer** (`undo_completion`): borra la petición y devuelve XP y Talis. En la pantalla de la peque, manteniendo pulsada la baldosa 1,5 s; en el panel, desde la sección "Hecho hoy" del día en curso; y quien pide una misión por error puede cancelarla desde su propia lista. Límite conocido: si los Talis ya se gastaron, el saldo se queda en cero en lugar de irse a negativo y el canje sigue en pie.

## 2b. Equilibrio de la economía

Los precios se derivan de un modelo, no se eligen a ojo (`src/lib/economia.js`):

- **Supuestos**: 60 % de adherencia, 5 misiones activas por persona.
- **Cadencias objetivo**: nivel 1 cada 2 días, nivel 2 cada 7, nivel 3 cada 30, meta del gremio cada 12.
- **Bandas** = tasa de referencia × cadencia, ±25 %.

Medición de agosto de 2026 con los valores originales: nivel 3 caía en 11-18 días (debía ser 30) y la meta en 4,4 (debía ser 12). Se corrigieron subiendo precios de nivel 3 y la meta inicial de 600 a 1600 XP, **no** bajando lo que se gana: reducir la ganancia habría hecho el tablón menos gratificante para arreglar un problema que estaba en el otro lado.

Hay tests que fallan si alguien cambia los puntos de las misiones y descuadra las cadencias, y un diagnóstico en vivo en ⚙️ → Estado que usa las misiones activas reales: veinte misiones por persona disparan la economía aunque los precios sean correctos.

## 3. Roles

| Rol | Flujo |
|---|---|
| adulto | Pide misiones, espera validación del otro adulto (o la propia; modelo de confianza). Accede al panel con PIN. |
| junior | Pide misiones desde su dispositivo y espera el visto bueno. Canjea premios. |
| peque | Pantalla propia (`KidHome`): rejilla de botones enormes con dibujo, sin navegación ni texto imprescindible. Al tocar uno: alta + aprobación inmediata, celebración y sonido. Salir exige mantener pulsado 1,5 s. Un adulto puede hacer lo mismo desde la pestaña Peque del panel. |

## 4. Modelo de datos (Supabase, ver schema.sql)

- `families(id, owner → auth.users, name, parent_pin_hash)`
- `profiles(id, family_id, name, role, emoji, color, xp, coins, active)` — `active = false` es una retirada (migración 003). El código trata la ausencia de la columna como activo, así que una base sin migrar sigue funcionando.
- `challenges(id, family_id, profile_id nullable = todos, title, emoji, xp, coins, frequency, active)`
- `completions(id, family_id, challenge_id, profile_id, status pendiente|aprobado|rechazado, xp, coins, requested_at, resolved_at)` — xp y coins son copia del reto en el momento de pedirlo.
- `rewards(id, family_id, title, emoji, cost, active)`
- `redemptions(id, family_id, reward_id, profile_id, cost, status pendiente|entregado|cancelado)`
- `family_goals(id, family_id, title, emoji, target_xp, achieved, starts_at, achieved_at)` — una activa a la vez.
- `profile_badges(id, family_id, profile_id, code, earned_at)` con unique(profile_id, code).

RLS en todas las tablas: `family_id ∈ familias del auth.uid()`. Funciones `security invoker`:

- `resolve_completion(c_id, 'aprobado'|'rechazado')`: cierra la pendiente y, si aprueba, abona XP y Talis de forma atómica.
- `redeem_reward(rw_id, p_id) → 'ok'|'sin_monedas'|'no_disponible'`: descuenta Talis y crea el canje. El código de retorno `sin_monedas` **no se renombra**: viene de Postgres y cambiarlo obligaría a una migración por un motivo puramente cosmético.
- `resolve_redemption(r_id, 'entregado'|'cancelado')`: al cancelar devuelve los Talis.

## 4b. Biblioteca de tareas de la casa

`src/lib/tareas.js` contiene el catálogo doméstico completo aportado por la familia, agrupado por zonas (dormitorios, salón, cocina y mesa, colada, baño, plantas y terraza, y un bloque "a fondo" exclusivo de personas adultas por riesgo, químicos o altura).

Principios del catálogo:

- Sin puntos: el catálogo solo declara título, emoji, roles aptos y frecuencia sugerida. Está desacoplado de la economía.
- Una tarea existe una sola vez y puede ser apta para varios roles (`roles: ['junior','adulto']`); no se duplica en el catálogo.
- La instanciación sí es por perfil: al activar una tarea desde la Biblioteca del panel parental se crea un `challenge` asignado a esa persona con valores propios de XP y Talis. Ahí vive la proporcionalidad por edades, así que dos perfiles pueden tener la misma tarea con recompensas distintas.
- Defaults al activar (`DEFAULTS_ROL`, editables misión a misión): peque 10/5, junior 15/8, adulto 10/5. A quien más le cuesta, más XP; los adultos puntúan bajo en tareas triviales para no inflar la meta cooperativa.
- La Biblioteca marca como "ya activa" cualquier tarea cuyo título coincida con una misión activa del perfil, para evitar duplicados reales.
- Los matices de seguridad del texto original (con supervisión, productos seguros, sin objetos peligrosos, acompañada) se conservan en los títulos; en el rol peque la supervisión queda además garantizada por diseño, porque sus misiones las opera un adulto.

## 5. Insignias

Automáticas (se evalúan en cliente tras cada carga y se insertan con upsert idempotente): primera misión, 10, 25 y 50 aprobadas, nivel 5, nivel 10, primer canje. Manual: `gremio`, otorgada a todos los perfiles al cerrar una meta familiar.

## 6. Pantallas

0. **Setup de arranque** (agosto de 2026). El primer contacto ya no son
   once diapositivas explicando el sistema antes de haber visto nada: son
   **ocho pasos con barra de progreso** que construyen el gremio —nombre,
   miembros, cuatro preguntas y PIN— y terminan en un resumen de lo que se
   va a crear.

   Las cuatro preguntas son las que personalizan la app, y cada una lleva
   debajo el principio que la sostiene (`porque`), de modo que se aprende
   el sistema **configurándolo**:

   | Pregunta | Qué decide | Principio que enseña |
   |---|---|---|
   | ¿Qué queréis que cambie primero? (hasta 3) | Las habilidades de las que salen las misiones | Aquí no se reparten tareas: se entrenan habilidades |
   | ¿Cuánto abarcáis la primera semana? | 3, 5 o 7 misiones por persona | Pocas y cumplidas sostienen más; la carga mueve la economía |
   | ¿Qué funciona en vuestra casa? | Qué premios llenan la tienda | El premio es andamio, y los que aguantan son decisiones |
   | ¿Qué queréis conseguir juntos? | El título de la meta del gremio | La única comparación del sistema es cooperativa |

   El plan lo calcula `src/lib/setup.js`, que no toca la red: reparte las
   misiones **por turnos** entre las habilidades elegidas (si no, elegir
   tres focos daba cinco misiones del primero), garantiza tres premios de
   nivel 1 y como mucho uno de nivel 3, y saca la cifra de la meta de
   `metaObjetivo()` con los roles reales de la casa. Es determinista: el
   resumen que se enseña es exactamente lo que se funda.

   Queda una salida en el resumen —«prefiero empezar en blanco»— y el
   contenido de arranque ya **no** sale de una lista fija de títulos, que
   era lo que hacía que cualquier casa empezase con las misiones de otra.

   **El tutorial largo sigue existiendo** (once pasos, por qué funciona
   así y dónde está cada cosa) pero ya no se abre al fundar: se lee desde
   ⚙️ → Evidencia, y sigue saliendo solo en un **dispositivo nuevo de una
   familia que ya existe**, que es donde de verdad hace falta.
1. **Login**: cuenta familiar única, alta y entrada.
2. **Onboarding**: es el setup del punto 0. Nombre del gremio → miembros con rol, género, emoji y color → las cuatro preguntas → PIN parental (de 4 a 8 dígitos, hash SHA-256 en cliente) → resumen y fundación. La zona horaria no se pregunta: se detecta y se cambia después en ⚙️ → Datos.
3. **ProfilePicker**: rejilla de perfiles, recuerda la elección por dispositivo (localStorage).
4. **Home** (por miembro): carnet con gema de nivel, barra de XP y Bolsa de Talis; estandarte de la meta del gremio; pestañas Misiones, Tienda, Insignias. Celebración animada al recibir validación (vía realtime) y al subir de nivel.
5. **KidHome** (rol peque): además de la rejilla de misiones, **el tarro de estrellas**. El contador de la cabecera se vacía cada noche; el tarro no, y esa es la diferencia que hace que esperar tenga sentido a los tres años. Al tocarlo se abre su tienda: los premios de **nivel 1** (los de decidir algo), cada uno con una fila de estrellas —encendidas las que ya tiene, apagadas las que faltan—. Sin cifras en ninguna parte: sus Talis se dibujan como estrellas a razón de una por misión suya. Los premios que aún no alcanza **no se esconden**, se ven apagados: ver lo que viene es parte de lo que sostiene la espera.

   El resto de la pantalla: cabecera con su avatar y las estrellas de hoy, rejilla de misiones a dos columnas con botones de 165 px de alto, botón de silencio y salida por pulsación mantenida. Paleta propia (papel crema, colores saturados, bordes gruesos) deliberadamente distinta del tablero nocturno: no busca combinar, busca que reconozca su sitio.
6. **ParentPanel** (tras PIN): Validar (misiones y canjes en un toque), Peque (estrella inmediata), Misiones (CRUD + plantillas + pausar), Premios (CRUD + pausar), Meta (crear, editar, cerrar con insignia para todos).
7. **Ajustes** (⚙️ en la cabecera del panel, control segmentado de cuatro secciones; dos por fila en móvil, cuatro en línea a partir de 540 px):
   - **Miembros**: alta, edición, retirada, reincorporación y borrado con confirmación.
   - **PIN**: cambio del PIN parental, pidiendo el actual. Entre 4 y 8 dígitos; avisa sin bloquear si es trivial. Se comprueba contra el servidor, así que el cambio es inmediato en todos los dispositivos.
   - **Dispositivos**: QR y URL para abrir el gremio en otro aparato, más instrucciones de instalación por plataforma. La URL se calcula (`origin + BASE_URL`), no se escribe a mano, y el QR se genera en el propio dispositivo: mandar la dirección a un servicio externo de QR sería filtrarla sin motivo.
   - **Estado**: versión desplegada, salud del backend, banderas, últimos errores, antigüedad de la rotación de credenciales.

   Van aquí y no en la barra de pestañas porque con seis pestañas los rótulos dejan de caber en un móvil.

## 7. Diseño

**Cristal líquido (agosto 2026).** El material de iOS 26 no existe en un
navegador: no hay refracción real ni lente que deforme el fondo. Se
reproduce lo que sí lo hace reconocible: translucidez con desenfoque y
saturación del fondo, una línea especular en el borde superior, un filo
claro alrededor, y **luz ambiental** por detrás (tres manchas de color muy
desenfocadas y muy lentas) para que haya algo que refractar.

Dos límites deliberados:

- **El desenfoque real se reserva a lo que flota**: barra inferior, hojas,
  cabeceras, control segmentado y botones de icono. Las tarjetas usan el
  mismo aspecto sin `backdrop-filter`: veinte tarjetas con desenfoque
  cuestan cuadros de animación en un móvil y el efecto casi no se aprecia
  sobre contenido que no se mueve.
- **La pantalla de la peque no lleva cristal en sus baldosas.** El material
  vive de dejar ver lo de detrás y ahí hace falta lo contrario: color plano,
  borde grueso y máximo contraste. Solo su cabecera lo usa, y muy poco
  translúcida, porque encima se dibuja el reloj del sistema en blanco.

Contraste medido sobre el peor caso (texto secundario en una hoja apoyada
en la zona más clara del fondo): 4,69:1. La primera versión daba 4,33 y se
corrigió oscureciendo la superficie de las hojas, no aclarando el texto.
Con `prefers-reduced-transparency` el material pasa a superficies opacas y
la luz ambiental desaparece; con `prefers-reduced-motion`, las manchas se
quedan quietas.

**Zonas seguras (agosto 2026).** `viewport-fit=cover` más
`apple-mobile-web-app-status-bar-style: black-translucent` hacen que el
contenido se dibuje bajo la barra de estado y el indicador de inicio. Las
variables `--sat/--sab/--sal/--sar` devuelven ese espacio y las usan `.app`,
`.pantalla-centrada`, `.tabbar`, `.modal-fondo`, `.kid` y `.kid-salida`.
Consecuencia menos evidente: iOS pinta el reloj y la batería **en blanco**
con ese modo, así que la cabecera de la peque es oscura y va a sangre —
sobre el papel crema original la hora no se habría leído.

**Iconos.** Los emoji son contenido (misión, premio, avatar) y se quedan;
los mandos (pestañas, editar, pausar, cerrar, salir) usan SVG propios de
trazo 1,75 sobre rejilla de 24 (`src/components/Icono.jsx`). Un emoji como
icono de sistema cambia de forma en cada plataforma y no hereda el color
del tema.

Tema "vitela y cobalto" (desde la 2.47.0; antes, "tablero nocturno"): fondo `#f8f9ff`, cartas blancas con filo de 1 px, cobalto `#00288e` para la navegación y las acciones, latón `#d97707` para lo cumplido, cobre `#904d00` para los Talis y verdín `#006a63` para la XP. Tipografías: Newsreader (títulos), Source Sans 3 (cuerpo), Space Mono (cifras) y Baloo 2 solo en la pantalla de la peque. Firma visual: el escudo, con el laurel dorado sobre cobalto, y la gema del nivel. Una sola pieza de movimiento orquestada: la celebración de estrellas. `prefers-reduced-motion` respetado. Objetivos táctiles de 48 px o más.

## 8. Riesgo principal y contramedidas

El riesgo del producto no es técnico sino motivacional: el decaimiento de la novedad hacia la semana 3 o 4. Contramedidas ya integradas: validación en un toque para que el coste parental sea mínimo, meta cooperativa renovable, premios reales, plantillas para rotar misiones sin esfuerzo. Contramedidas pendientes en el backlog: rotación programada y resumen semanal.

## 9. Backlog v2 (por orden de valor estimado)

1. Rachas con "protector de racha" (un fallo perdonado por semana) para la junior.
2. Resumen semanal del gremio: XP total, misiones, gráfico simple, enviado o mostrado el domingo.
3. Rotación mensual de misiones sugerida desde la biblioteca (recordatorio de cambiar el subconjunto activo).
4. Foto opcional como evidencia al pedir una misión.
5. Notificaciones push (requiere service worker) para "tienes una validación pendiente".
6. Modo offline básico con cola de peticiones.
7. Exportación CSV del historial.
8. Sonidos de celebración opcionales.
9. Ajuste estacional de dificultad (vacaciones frente a curso escolar).

## 9b. Capa de producción

Añadida en agosto de 2026. La restricción de partida es que no hay servidor
propio: el frontend es estático en GitHub Pages y el backend es Supabase.
Todo lo que en una arquitectura clásica viviría en el servidor se ha llevado
a Postgres, que es el único punto que no se puede saltar desde la consola
del navegador.

| Requisito | Solución | Límite conocido |
|---|---|---|
| Logs estructurados | JSON con `ts`, `nivel`, `evento`, `sesion_id`, `request_id`, `family_id`, `profile_id`, `release`; consola siempre, tabla `app_logs` para warn y error | Envío por lotes cada 5 s: un cierre brusco puede perder los últimos |
| Monitorización de errores | `window.onerror`, `unhandledrejection` y `ErrorBoundary`, con agrupación por huella y frecuencia | El proveedor externo (Sentry) queda listo pero apagado; sin DSN no sale nada hacia terceros |
| Límite de ritmo | Disparadores `before insert` sobre `rate_guard`, por familia y ventana horaria | Login y alta los limita Supabase Auth, no esto |
| Health check | Función SQL `health()`, `scripts/health-check.mjs` y Edge Function opcional | La Edge Function necesita la CLI de Supabase; la app no depende de ella |
| Plan de rollback | Despliegues etiquetados, `version.json` publicado, `npm run rollback` en menos de 2 min, más banderas para apagar funciones sin desplegar | Un rollback de frontend no deshace una migración de esquema |
| Rotación de secretos | Calendario de 90 días, `npm run secrets:check`, `docs/ROTACION-SECRETOS.md` | Solo la contraseña de la cuenta familiar obliga a volver a entrar en todos los dispositivos |

Redacción obligatoria: email, contraseña, PIN y tokens nunca llegan al
registro, ni siquiera si alguien los pasa por descuido (`redactar`, con
tests que lo comprueban).

## 10. Criterios de aceptación de la v1

- Una familia nueva pasa de cero a operativa en menos de 15 minutos siguiendo el README.
- Una misión pedida en el dispositivo de la junior aparece en el panel parental y, al validarla, la celebración llega a su dispositivo sin recargar.
- Un canje descuenta Talis, queda pendiente de entrega y una cancelación los devuelve.
- La estrella del modo peque abona puntos al momento y respeta la frecuencia diaria.
- Cerrar una meta otorga la insignia 🏰 a los cuatro perfiles.
- La peque abre su perfil, toca un dibujo y ve la estrella sin ayuda; no consigue salir de su pantalla con un toque suelto.
- Un error de red o de permisos se ve en pantalla con un mensaje en castellano y queda registrado con su id de petición.
- `npm run health` distingue "la web está caída" de "Supabase está caído".
