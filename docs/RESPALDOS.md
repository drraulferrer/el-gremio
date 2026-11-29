# Copias de seguridad

Hasta el 23-ago-2026 esta base no tenía ninguna copia. Ni volcado, ni script, ni
procedimiento escrito: un `delete` mal filtrado en el editor SQL o una migración
torcida se llevaba por delante las misiones, las rachas y los reconocimientos, y
no había vuelta atrás. El plan gratuito de Supabase tampoco guarda nada por su
cuenta. Esto lo arregla.

Son dos comandos y una línea de cron.

```bash
npm run respaldo                    # vuelca, cifra y comprueba
npm run respaldo -- --estado        # qué copias hay, sin tocar nada
npm run restaurar -- --ultimo --db-url
```

## Puesta en marcha (una vez)

**1. Enlazar el proyecto.** El volcado sale por el CLI de Supabase, que necesita
saber a qué base habla.

```bash
supabase link --project-ref <ref>
```

**Ya está hecho** en este Mac desde el 23-ago (`supabase/.temp/linked-project.json`
apunta a `chfbrawsoulfiywiqhpe`). Y **no hace falta la contraseña de la base**:
`consulta()` habla por `supabase db query --linked`, que va por la API de gestión
con el testigo del CLI, no por Postgres. Comprobado desde un entorno pelado
—sin TTY y con `env -i`—, que es lo más parecido a cron que se puede probar sin
esperar a las 4:23.

**2. Elegir la contraseña de las copias.** Es la que cifra los ficheros. Que sea
larga: es lo único que separa el volcado de quien encuentre el disco.

```bash
security add-generic-password -a "$USER" -s el-gremio-respaldo -T /usr/bin/security -w
```

Sin `-w <valor>`: así te la pide sin mostrarla y no queda en el historial de la
terminal. **Si la pierdes, las copias no se abren.** Guárdala también donde
guardes lo demás importante, y no solo en este Mac: una copia cifrada cuya
contraseña vive únicamente en el llavero de la máquina que puede romperse no
protege del caso que más importa.

**El `-T /usr/bin/security` no es opcional, y cuesta dos noches descubrirlo.**
Sin él, el ítem se crea igual y `security find-generic-password -s
el-gremio-respaldo` lo encuentra —parece que todo está bien—, pero **leer el
valor con `-w` es otro permiso**, y ese es el que usa el script. Sin autorizar al
binario, la lectura falla y el script cree que la contraseña no existe. Con el
cron, además, falla de noche y en un log que nadie mira: pasó el 27 y el 29 de
agosto de 2026, y hasta el 29 no hubo ni una sola copia de esta base.

Si macOS pregunta al leerla, hay que decirle **Permitir siempre**: con «Permitir
una vez», el cron vuelve a fallar en silencio.

La comprobación buena, la que de verdad dice que esto va a funcionar, **lee el
valor**:

```bash
security find-generic-password -s el-gremio-respaldo -w >/dev/null && echo "✓ legible"
```

Comprobar solo que el ítem existe, sin `-w`, no sirve: es exactamente lo que
dejaba pasar el fallo.

**3. Comprobar que funciona**, antes de fiarte de ello:

```bash
npm run respaldo
```

Tiene que terminar en `✓ … (abierto y comprobado)`. Ese «comprobado» no es
decorativo: el script vuelve a abrir el fichero que acaba de escribir, cuenta las
filas de cada tabla y las compara con las que había en la base. Si no cuadran,
falla y no da la copia por buena.

**4. Ponerlo en launchd**, para que no dependa de acordarse.

**Ya está puesto** desde el 30-ago-2026, en
`~/Library/LaunchAgents/com.elgremio.respaldo.plist`, a las 4:23. Se comprueba
con `launchctl print gui/$UID/com.elgremio.respaldo`.

### Por qué launchd y no cron, que es lo que había

Costó tres días y cero copias averiguarlo, así que conviene que quede escrito.
**Cron falla aquí por dos motivos independientes, y los dos en silencio:**

**1. Cron no llega al Llavero.** Corre fuera de la sesión de inicio, así que
`security find-generic-password -w` no puede leer la contraseña de las copias.
Las ejecuciones del 27 y del 29 de agosto sí arrancaron, y las dos murieron en
«Falta la contraseña de respaldo en el Llavero». Es exactamente la misma
lección que ya estaba aprendida en este Mac para `valida-edpain`, y que no se
trajo aquí.

**2. Cron no recupera lo que se pierde.** Si la máquina duerme a las 4:23 —lo
normal en un portátil— esa noche no hay copia y no se vuelve a intentar. Faltan
el 28 y el 30 justamente por eso: el Mac estaba en Deep Idle y no despertó
hasta las 8:55.

Juntando las dos: **hasta el 29-ago-2026 esta base no tuvo ni una sola copia
automática.** Las noches que el Mac estaba despierto, cron corría y moría en el
Llavero; las que dormía, ni siquiera corría. Y el log solo lo mira quien lo
abre.

Un LaunchAgent arregla los dos: corre en la sesión del usuario —así que alcanza
el Llavero— y `StartCalendarInterval` **guarda el disparo pendiente y lo
ejecuta al despertar**.

Lo que sí se conserva de la versión de cron es el shell de login (`zsh -lc`):
node vive en nvm, bajo `~/.nvm/versions/node/<versión>/bin`, y con una ruta
absoluta esto se rompería en el próximo `nvm install`. La página anterior
llegó a recomendar `/usr/bin/node`, que **en este Mac no existe**.

El `crontab` quedó con un comentario que apunta aquí, para quien lo mire.

El log no va en `dist/`: cada `vite build` vacía esa carpeta y se llevaría el
historial justo cuando hiciera falta mirarlo.

### Noches sin red

launchd recupera el disparo perdido, pero lo recupera **cuando el Mac despierta,
y un DarkWake con batería puede durar dos segundos**. Entre el 12-sep y el
27-nov de 2026 hubo trece noches sin copia por eso, todas con el mismo mensaje
del CLI: «IPv6 is not supported on your current network».

No era IPv6. `db query --linked` va por HTTPS a la API de gestión de Supabase y
no necesita IPv6 (se comprobó el 27-nov en una red sin ruta IPv6, con
`--debug`). El CLI dice «IPv6» ante cualquier fallo de red, como ya se había
visto el 29-ago al restaurar (ver más abajo). Lo que pasaba lo enseña
`pmset -g log` del 27-nov:

```
04:23:04  DarkWake from Deep Idle … Using BATT
04:23:05  (launchd dispara el respaldo)
04:23:06  Entering Sleep state due to 'Sleep Service Back to Sleep'
```

Los cuatro reintentos iban seguidos, sin pausa, y se gastaban en esos dos
segundos, antes de que hubiera red.

Desde el 27-nov:

- **Sin red, espera.** `esperarRed()` comprueba la API cada minuto durante un
  máximo de doce horas. El proceso se duerme con el Mac y sigue al despertar,
  así que la copia sale en el primer despertar con conexión, como muy tarde
  cuando alguien abre el portátil. Doce horas cubren la noche y la mañana, y
  se rinde mucho antes de las 4:23 siguientes.
- **La copia se nombra al tener red**, no al arrancar. Eso no la acerca a la
  hora de los datos tanto como se pensó: dos segundos de DarkWake bastan para
  que la comprobación de red pase, y el volcado termina horas después (ver la
  tabla de abajo).
- **Pausas entre reintentos** (0, 5, 20 y 60 s), y antes de cada uno se vuelve a
  mirar la red.
- **`caffeinate -i -t 900 -w <pid>`** durante el volcado. **No alarga un
  DarkWake con batería.** El Mac vuelve a dormirse por «Sleep Service Back to
  Sleep», que no respeta la aserción `PreventUserIdleSystemSleep`. Se deja porque
  no estorba y con el Mac despierto sí sirve.
- **El error dice lo que suele ser.** Si el CLI vuelve a decir «IPv6», el log
  añade que casi siempre es que no había red y remite aquí.

Las dos primeras noches con el código nuevo, según el log y `pmset -g log`:

| noche | arranca | qué pasó | copia lista |
|---|---|---|---|
| 28-nov | 04:31:37, DarkWake de 16 s | a las 08:09 una consulta se encontró sin red; volvió a las 08:50, tras 41 min | 09:18 |
| 29-nov | 04:25:37, DarkWake de 2 s | sin aviso de red; el Mac durmió hasta que se abrió la tapa (09:36:18) | 09:37 |

Las dos noches la aserción de `caffeinate` siguió viva toda la espera (4 h 47 min
y 5 h 12 min) y el Mac se durmió igual. Así que **la copia sale, de hecho,
cuando alguien abre el portátil**, no a las 4:23.

Y eso tiene un coste que antes no había: el script hace **una consulta por
tabla**, así que un volcado repartido en cinco horas tiene cada tabla de un
momento distinto. De madrugada lo normal es que nadie escriba, pero una fila
escrita a media mañana puede quedar en una tabla y faltarle a otra de la que
depende, y entonces restaurar podría fallar por la clave ajena. **Está sin
resolver.** El arreglo barato es repetir el volcado entero si el primero tardó
más de unos minutos: en ese momento el Mac está despierto y la segunda pasada
tarda un minuto.

Lo que sigue igual: **el log solo lo mira quien lo abre.** Un fallo que dure
varias noches seguirá sin avisar a nadie.

## Qué guarda, y qué no

Todas las tablas de `public` **que existan en ese momento**. No hay lista escrita
a mano: se preguntan al catálogo, así que una tabla nueva entra sola en la
siguiente copia en vez de quedarse fuera en silencio, que es como se pierden los
datos de verdad.

Guarda además `auth.users`, donde viven las cuentas. Sin ella, una base
restaurada tendría las familias enteras y nadie podría entrar.

**No guarda la estructura.** Para eso está `schema.sql` y las migraciones, que sí
están en Git. Restaurar es: primero el esquema, después los datos.

**No guarda los ficheros de Storage** ni los secretos de las Edge Functions.
Ninguno de los dos se usa hoy en este proyecto; si algún día se usan, hay que
ampliar esto y este párrafo deja de ser cierto.

## Dónde acaban, y hasta cuándo

En `~/el-gremio-respaldos/`, fuera del repositorio a propósito: llevan datos
personales de la familia y este repositorio es público.

No se borra nada solo. Cuando se acumulen, `npm run respaldo -- --podar 30` deja
las 30 últimas y dice cuáles borra. Que la poda sea manual es deliberado: un
script que borra copias sin que nadie se lo pida es un script que un día borra la
que hacía falta.

**Todas las copias viven en este Mac.** Si el Mac desaparece, desaparecen con él.
Sacar una copia al mes a otro sitio sigue pendiente y es la mitad que falta.

## Restaurar

```bash
read -rs RESTAURAR_DB_URL && export RESTAURAR_DB_URL   # la cadena del DESTINO
npm run restaurar -- --ultimo --db-url --ensayo        # enseña el plan, no toca nada
npm run restaurar -- --ultimo --db-url
```

La cadena de conexión del destino está en su panel: **Connect → Direct connection**
o **Session pooler**. Va en una variable de entorno y no en un argumento **porque
lleva la contraseña de la base**: así no queda en el historial de la terminal ni a
la vista en la lista de procesos. El script tampoco la imprime nunca, ni siquiera
dentro de los errores que devuelve el CLI.

Antes hay que crear el esquema en el proyecto de destino: pega `schema.sql` en su
editor SQL, o pásalo con `psql "$RESTAURAR_DB_URL" -f schema.sql`.

### Por qué `--db-url` y no `--a <ref>`

Porque `--a` **solo vale para restaurar encima del proyecto enlazado**, y eso se
descubrió el 29-ago-2026 al intentar por primera vez la restauración que este
documento llevaba desde agosto prometiendo.

`supabase db query --project-ref <ref>` no elige a qué proyecto hablar: solo
comprueba que ese ref sea el del proyecto **enlazado**. Contra cualquier otro
falla, y por red el error que sale es de IPv6, que despista del todo. La única
forma de apuntar a otro proyecto con `--a` sería enlazarlo, y eso tiene dos
efectos feos: el script pasaría a verlo como «producción» y exigiría
`--si-de-verdad` —la bandera que existe para lo contrario—, y **el respaldo
nocturno de las 4:23 empezaría a volcar la base equivocada** hasta que alguien se
diera cuenta.

`--a` se conserva porque sigue siendo la vía correcta para el caso de desastre:
restaurar encima del proyecto de siempre.

Lo que hace, por orden: descifra la copia, le pregunta al catálogo **del destino**
en qué orden se pueden tocar las tablas sin romper una clave ajena, vacía en orden
inverso, inserta en orden directo y recoloca las secuencias. Sin ese último paso,
el primer `insert` que hiciera la aplicación chocaría con una clave que ya existe.

Si el destino es el proyecto que tienes enlazado —o sea, producción— se planta y
exige `--si-de-verdad`. Con `--db-url` la comprobación es la misma: saca el ref de
la cadena de conexión y lo compara. Si no consigue sacarlo, **lo dice en vez de
callarse**, porque una salvaguarda que no se sabe si está puesta es peor que no
tenerla. Restaurar encima de una base viva borra todo lo ocurrido
desde la copia, y eso no puede pasar por un despiste al pegar un ref.

Las cuentas de `auth.users` **no se restauran automáticamente**: esa tabla la
gestiona Supabase, e insertarla a mano deja las cuentas a medias, sin
`identities` y sin poder iniciar sesión. El volcado está para saber quién había;
recrearlas es un paso aparte con la API de admin.

## La prueba que falta

Un respaldo que nunca se ha restaurado no es una protección: es un fichero que da
tranquilidad. Mientras no se haya hecho **una restauración completa en un
proyecto vacío**, con una cuenta entrando después, esto está a medias.

Es una tarde de trabajo y conviene hacerla pronto, no el día que haga falta.
