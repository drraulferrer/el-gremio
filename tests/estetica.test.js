import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { HABILIDADES } from '../src/lib/habilidades'

const raiz = new URL('../', import.meta.url)
const dir = new URL('public/assets/', raiz)
const css = readFileSync(new URL('src/styles.css', raiz), 'utf8')

// Solo FICHEROS de la raíz de assets. `public/assets/insignias/` es una
// carpeta y tiene su propio presupuesto más abajo: son piezas de otra
// naturaleza —80, en diferido, dentro de una pestaña— y meterlas en el
// mismo saco que el fondo del tablero haría el tope de arriba inútil.
const ficheros = readdirSync(dir).filter((f) => statSync(new URL(f, dir)).isFile())

describe('las piezas del tablero', () => {
  it('están todas las que la interfaz pide', () => {
    const pedidas = [...css.matchAll(/\/assets\/([\w.-]+)/g)].map((m) => m[1])
    expect(pedidas.length).toBeGreaterThan(0)
    for (const f of new Set(pedidas)) expect(ficheros, f).toContain(f)
  })

  it('cada habilidad tiene su icono, y el icono existe', () => {
    for (const h of HABILIDADES) {
      expect(h.icono, h.id).toBe(`/assets/icono-${h.id}.png`)
      expect(ficheros, h.id).toContain(`icono-${h.id}.png`)
    }
  })

  it('los iconos de habilidad van teñidos, nunca en su oro', () => {
    // Son línea dorada para fondo oscuro: sobre la vitela no llegan a 2:1.
    // Se pintan con `IconoHabilidad`, que usa la silueta como máscara.
    expect(css).toMatch(/\.hab-icono\s*{[^}]*mask:\s*var\(--icono\)/)
    for (const f of ['Home.jsx', 'Panorama.jsx']) {
      const pantalla = readFileSync(new URL(`src/screens/${f}`, raiz), 'utf8')
      expect(pantalla, f).not.toMatch(/<img[^>]*icono}/)
      expect(pantalla, f).toContain('<IconoHabilidad')
    }
  })

  it('ninguna pesa lo que pesaba al llegar', () => {
    // Llegaron a 1024-2048 px y 11 MB entre todas: en una PWA que se abre
    // en el móvil de una familia, eso es medio minuto de espera con datos.
    let total = 0
    for (const f of ficheros) {
      const bytes = statSync(new URL(f, dir)).size
      total += bytes
      expect(bytes, `${f} pesa demasiado`).toBeLessThan(260 * 1024)
    }
    expect(total, 'el conjunto se ha ido de peso').toBeLessThan(700 * 1024)
  })
})

describe('la marca de agua de los assets', () => {
  // Las dieciséis piezas llegaron con un «AI生成» en la esquina inferior
  // izquierda. Sobre blanco no se ve; sobre el índigo del tablero, que es
  // donde se usan, se lee perfectamente. Este test existe porque el fallo
  // volvería en silencio el día que alguien reimporte un asset del zip.
  //
  // El glifo se detecta por lo que es: píxeles GRISES —sin color, que en
  // estas piezas de oro y teal no debería haber ninguno— en esa esquina.
  // Sin decodificador de imagen en los tests no se puede leer el píxel,
  // pero sí la cabecera del PNG. Y con eso basta para el guardarraíl que
  // de verdad importa: que nadie copie aquí la pieza de 1024 px del zip,
  // que es la única forma de que la marca vuelva.

  it('ninguna pieza conserva el tamaño original sin limpiar', () => {
    // El zip trae 1024x1024 y 2048x1152. Cualquier fichero de ese tamaño
    // en public/assets es una pieza recién copiada, o sea, con marca.
    for (const f of ficheros) {
      const buf = readFileSync(new URL(f, dir))
      if (buf.subarray(1, 4).toString() !== 'PNG') continue
      const ancho = buf.readUInt32BE(16)
      const alto = buf.readUInt32BE(20)
      expect(ancho, `${f} está sin redimensionar`).toBeLessThan(700)
      expect(alto, `${f} está sin redimensionar`).toBeLessThan(700)
    }
  })

  it('queda escrito de dónde salen y cómo se limpian', () => {
    // Si esto no está documentado, el próximo que toque los assets repite
    // el fallo. La receta vive en la guía copiada al repo.
    const guia = readFileSync(new URL('docs/GUIA-ASSETS.md', raiz), 'utf8')
    expect(guia).toMatch(/Inventario/)
  })
})

describe('las dos reglas visuales que no se negocian', () => {
  it('el mundo de la peque redefine --display: si no, sale en serif', () => {
    // Es el fallo más caro de este cambio de tipografía: --display pasó a
    // ser una serif y la pantalla de una niña de tres años se quedó con
    // una serif grabada hasta que se redefinió la variable en sus raíces.
    expect(css).toMatch(/\.kid[\s\S]{0,400}--display:\s*var\(--peque\)/)
    // Y desde la 2.47.0 también la de leer y la de las cifras, que fuera
    // son otras dos familias.
    expect(css).toMatch(/--display:\s*var\(--peque\);\s*--cuerpo:\s*var\(--peque\);\s*--cifras:\s*var\(--peque\)/)
  })

  it('el foco va en cobalto: el latón dice «cumplido», no «estás aquí»', () => {
    const foco = css.match(/button:focus-visible\s*{[^}]*}/)
    expect(foco).toBeTruthy()
    expect(foco[0]).toContain('var(--azul)')
    expect(foco[0]).not.toContain('var(--laton)')
  })

  it('el latón de marcar es solo del botón de marcar', () => {
    // Si el botón de siempre fuera también de latón, «Hecho» dejaría de
    // distinguirse de «Canjear» o de «Guardar».
    expect(css.match(/\n\.btn\s*{[^}]*}/)[0]).toContain('background: var(--azul)')
    expect(css).toMatch(/\.btn-hecho\s*{[^}]*background:\s*var\(--laton\)/)
  })
})

describe('el mundo de la peque no se puede arrastrar', () => {
  // El fallo: `.kid-cabecera` iba a sangre con `width:100vw` +
  // `margin-left:50%` + `transform:translateX(-50%)`. El transform la
  // devolvía a su sitio A LA VISTA, pero los transforms no cuentan para
  // `scrollWidth`, así que la caja de layout seguía midiendo 563 px dentro
  // de un contenedor de 375. Y como `.kid` tiene `overflow-y:auto` —que
  // por la regla de CSS de que `visible` no puede convivir con otro valor
  // fuerza `overflow-x:auto`—, esos 188 px se volvían scroll horizontal:
  // la pantalla de la peque se arrastraba y se salía del móvil.
  // Sin comentarios: el bloque de `.kid-cabecera` EXPLICA el fallo citando
  // `width:100vw`, y sin quitarlos el test se dispararía con su propia
  // documentación.
  const bloque = (sel) => {
    const i = css.indexOf(`\n${sel} {`)
    if (i < 0) return ''
    return css.slice(i, css.indexOf('\n}', i)).replace(/\/\*[\s\S]*?\*\//g, '')
  }

  it('la cabecera va a sangre con márgenes negativos, no con 100vw', () => {
    const cab = bloque('.kid-cabecera')
    expect(cab).toBeTruthy()
    expect(cab, 'vuelve el desbordamiento horizontal').not.toMatch(/width:\s*100vw/)
    expect(cab, 'vuelve el desbordamiento horizontal').not.toMatch(/margin-left:\s*50%/)
    expect(cab).toMatch(/margin-left:\s*calc\(-1 \* var\(--kid-margen-izq\)\)/)
    expect(cab).toMatch(/margin-right:\s*calc\(-1 \* var\(--kid-margen-der\)\)/)
  })

  it('el margen lateral es UNA variable, no dos valores sueltos', () => {
    // Si el padding del contenedor y el margen negativo de la cabecera se
    // escriben por separado, vuelven a desincronizarse en cuanto alguien
    // toque uno. Incluida la media query de pantalla ancha.
    const kid = bloque('.kid')
    expect(kid).toMatch(/--kid-margen-izq:/)
    expect(kid).toMatch(/--kid-margen-der:/)
    expect(kid).toMatch(/padding:[^;]*var\(--kid-margen-der\)[^;]*var\(--kid-margen-izq\)/)
    expect(css, 'la media query ancha debe mover la variable, no el padding')
      .not.toMatch(/\.kid \{\s*padding-inline:/)
  })

  it('las capas fijas del mundo peque contienen el rebote de iOS', () => {
    // Sin `overscroll-behavior`, el rebote elástico se propaga al
    // documento y la capa entera se arrastra fuera de la pantalla.
    for (const sel of ['.kid', '.kid-tienda']) {
      expect(bloque(sel), `${sel} sin contención`).toMatch(/overscroll-behavior:\s*contain/)
    }
  })
})

describe('el icono de la app instalada', () => {
  const publico = readdirSync(new URL('public/', raiz))
  const html = readFileSync(new URL('index.html', raiz), 'utf8')
  const manifiesto = JSON.parse(readFileSync(new URL('public/manifest.webmanifest', raiz), 'utf8'))

  it('apple-touch-icon es PNG: iOS no admite SVG ahí', () => {
    // Con un SVG, iOS no puede leerlo y pone en el escritorio una
    // miniatura de la web en vez del emblema.
    const m = html.match(/<link rel="apple-touch-icon"[^>]*>/)
    expect(m).toBeTruthy()
    expect(m[0]).toMatch(/\.png/)
    expect(m[0]).not.toMatch(/\.svg/)
  })

  it('están los ficheros de las rutas que iOS sondea SOLO', () => {
    // La trampa que costó el segundo intento: iOS pide
    // /apple-touch-icon.png y /apple-touch-icon-precomposed.png por su
    // cuenta, sin leer el HTML. Como vercel.json reescribe todo lo que no
    // existe a index.html, esas rutas devolvían 200 con HTML; iOS daba el
    // 200 por bueno, no podía decodificarlo y pintaba una «E».
    //
    // En Vercel el fichero estático gana al rewrite, así que basta con
    // que existan. Si alguien los borra por parecer duplicados, vuelve la
    // letra y nadie relaciona una cosa con la otra.
    for (const f of ['apple-touch-icon.png', 'apple-touch-icon-precomposed.png', 'favicon.ico']) {
      expect(publico, `falta ${f}: iOS lo sondea solo`).toContain(f)
    }
  })

  it('el rewrite catch-all sigue ahí, que es lo que hace necesarios esos ficheros', () => {
    // Si algún día se quita, este test recuerda por qué existían.
    const vercel = JSON.parse(readFileSync(new URL('vercel.json', raiz), 'utf8'))
    const pillaTodo = vercel.rewrites?.some((r) => r.source === '/(.*)' && r.destination === '/index.html')
    expect(pillaTodo).toBe(true)
  })

  it('el manifiesto declara tamaños y tiene un icono maskable', () => {
    expect(manifiesto.icons.length).toBeGreaterThanOrEqual(2)
    for (const i of manifiesto.icons) {
      expect(i.type, i.src).toBe('image/png')
      expect(i.sizes, i.src).toMatch(/^\d+x\d+$/)
      expect(publico, i.src).toContain(i.src.replace('./', ''))
    }
    expect(manifiesto.icons.some((i) => i.purpose === 'maskable')).toBe(true)
  })

  it('la barra de estado va en cobalto y la app abre sobre la vitela', () => {
    // Los dos salen de la hoja: con la app instalada, iOS pinta la hora en
    // blanco y la franja de arriba (`.velo-superior`) es de este cobalto.
    const token = (n) => css.match(new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`))[1]
    expect(manifiesto.theme_color).toBe(token('azul'))
    expect(manifiesto.background_color).toBe(token('tablero'))
    expect(html).toContain(`<meta name="theme-color" content="${token('azul')}"`)
    expect(css.match(/\.velo-superior\s*{[^}]*}/)[0]).toContain('background: var(--azul)')
  })

  it('no queda nadie apuntando al icono viejo', () => {
    expect(publico).not.toContain('icon.svg')
    const sw = readFileSync(new URL('public/sw.js', raiz), 'utf8')
    expect(sw).not.toMatch(/icon\.svg/)
  })
})

describe('nada se escapa del carrusel de habilidades', () => {
  // EL FALLO QUE FIJA, que se vio en un móvil y no en el navegador:
  // la pantalla de Hoy salía encogida al 66 % y pegada a la izquierda,
  // con medio dedo de fondo vacío a la derecha.
  //
  // La causa: los `.sr` —el texto que solo leen los lectores de
  // pantalla— van en `position: absolute`, así que se colocan contra el
  // antecesor POSICIONADO más cercano, no contra su padre. La tira de
  // habilidades tiene `overflow-x: auto` pero no tenía `position`, de
  // modo que su recorte no alcanzaba a esos `.sr`: se quedaban tumbados
  // a 692 px del margen, el documento entero pasaba a medir eso de
  // ancho y Safari de iOS alejaba la página para que cupiera.
  //
  // El arreglo es una línea en cada contenedor. Este test existe porque
  // quitarla no rompe nada visible en un portátil.
  const bloque = (sel) => {
    const i = css.indexOf(`\n${sel} {`)
    if (i < 0) return ''
    return css.slice(i, css.indexOf('\n}', i)).replace(/\/\*[\s\S]*?\*\//g, '')
  }

  it('la ficha y la barra del día se posicionan: si no, el .sr se escapa', () => {
    for (const sel of ['.ficha-hab', '.barra-dia']) {
      expect(bloque(sel), `${sel} sin position: vuelve el desbordamiento`).toMatch(/position:\s*relative/)
    }
  })

  it('la tira sigue recortando de verdad', () => {
    expect(bloque('.tira-habilidades')).toMatch(/overflow-x:\s*auto/)
  })

  it('el texto para lectores de pantalla no ocupa sitio', () => {
    // Si algún día alguien le quita el `clip-path` o el 1 px, vuelve a
    // empujar el ancho del documento estando «oculto».
    const sr = bloque('.sr')
    expect(sr).toMatch(/width:\s*1px/)
    expect(sr).toMatch(/clip-path:\s*inset\(50%\)/)
  })
})

describe('las clases que se usan existen en la hoja', () => {
  // El fallo que fija: la ficha de un sello se escribió con
  // `className="btn btn-primario ancho"`, y NI `btn-primario` NI `ancho`
  // existen —las reales son `btn` y `btn-bloque`—. El botón salía sin
  // ancho ni estilo y quedaba medio fuera de la pantalla. Nada falló al
  // compilar: una clase inventada es HTML válido.
  const componentes = []
  const recorrer = (carpeta) => {
    for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
      const ruta = new URL(entrada.name + (entrada.isDirectory() ? '/' : ''), carpeta)
      if (entrada.isDirectory()) recorrer(ruta)
      else if (entrada.name.endsWith('.jsx')) componentes.push(ruta)
    }
  }
  recorrer(new URL('src/', raiz))

  it('ninguna clase de botón está inventada', () => {
    const huerfanas = new Set()
    for (const f of componentes) {
      const texto = readFileSync(f, 'utf8')
      for (const m of texto.matchAll(/className="([^"{}]+)"/g)) {
        for (const clase of m[1].split(/\s+/).filter(Boolean)) {
          // Solo las de botón: son las que llevan el aspecto y el ancho,
          // y donde inventarse una se nota tarde y en un móvil.
          if (!clase.startsWith('btn')) continue
          if (!new RegExp(`\\.${clase}[\\s,{:.]`).test(css)) huerfanas.add(clase)
        }
      }
    }
    expect([...huerfanas], `clases sin definir en styles.css: ${[...huerfanas].join(', ')}`).toEqual([])
  })
})
