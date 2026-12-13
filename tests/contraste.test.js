import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { HABILIDADES } from '../src/lib/habilidades'
import { NIVELES } from '../src/lib/premios'

// ------------------------------------------------------------------
// El contraste de la paleta, calculado y no supuesto.
//
// Sale de la revisión de usabilidad del 31-ago. Los colores de TEXTO ya
// estaban bien pero el contorno de los controles no: `--linea` se queda
// por debajo de 2:1, así que un campo de texto era casi invisible hasta
// enfocarlo.
//
// Con la vitela de la 2.47.0 la regla es la misma y el riesgo es otro: en
// claro, los colores vivos (latón, verdín, rojo) son los que se quedan
// cortos como texto. Por eso se vigilan también los pares de pastilla y
// los colores que salen de los datos (habilidades y niveles de premio).
//
// Lo que este fichero defiende no es un color: es la SEPARACIÓN. Hay dos
// tokens porque hacen dos cosas distintas, y fundirlos en uno rompe algo
// en cualquiera de las dos direcciones —o se apagan los controles, o se
// encienden las 45 rayas decorativas de la app—.
// ------------------------------------------------------------------

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

/** El valor de una variable CSS declarada en `:root`. */
function token(nombre) {
  const m = css.match(new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{6})`))
  return m ? m[1] : null
}

function luminancia(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

/** El cociente de contraste de WCAG entre dos colores. */
function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

const SUPERFICIES = ['tablero', 'tablero-hondo', 'carta', 'carta-alta', 'azul-suave']
const TEXTOS = ['tinta', 'tinta-suave', 'azul', 'azul-vivo', 'talis', 'xp', 'exito', 'peligro']

describe('el texto pasa AA sobre todas las superficies', () => {
  for (const t of TEXTOS) {
    it(`--${t}`, () => {
      const color = token(t)
      expect(color, `falta el token --${t}`).toBeTruthy()
      for (const s of SUPERFICIES) {
        const r = contraste(color, token(s))
        expect(r, `--${t} sobre --${s} da ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
      }
    })
  }
})

describe('cada pastilla lleva su tinta, y se lee', () => {
  const PARES = [
    ['azul-tinta', 'azul-suave'], ['talis-tinta', 'talis-fondo'], ['xp-tinta', 'xp-fondo'],
    ['exito-tinta', 'exito-fondo'], ['peligro-tinta', 'peligro-fondo'], ['tinta', 'peligro-fondo'],
    ['tinta', 'talis-fondo'], ['tinta', 'exito-fondo'], ['laton-tinta', 'laton'], ['laton-tinta', 'laton-claro']
  ]
  for (const [texto, fondo] of PARES) {
    it(`--${texto} sobre --${fondo}`, () => {
      const r = contraste(token(texto), token(fondo))
      expect(r, `da ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
    })
  }

  it('y el blanco se lee en los botones que lo llevan', () => {
    for (const fondo of ['azul', 'azul-vivo', 'exito', 'peligro', 'peligro-tinta', 'talis']) {
      expect(contraste('#ffffff', token(fondo)), fondo).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('el latón es un relleno: como texto se queda en 3:1', () => {
    expect(contraste(token('laton'), token('carta'))).toBeLessThan(4.5)
    expect(css, 'hay texto en latón').not.toMatch(/[^-]color:\s*var\(--laton\)/)
  })
})

describe('los colores que vienen de los datos', () => {
  it('cada habilidad se lee en blanco y en su propio baldosín', () => {
    for (const h of HABILIDADES) {
      expect(contraste(h.color, token('carta')), h.id).toBeGreaterThanOrEqual(4.5)
      expect(contraste(h.color, h.fondo), `${h.id} sobre su fondo`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('y no hay dos habilidades del mismo color', () => {
    expect(new Set(HABILIDADES.map((h) => h.color)).size).toBe(HABILIDADES.length)
  })

  it('cada nivel de premio se lee en su tarjeta', () => {
    for (const [n, nivel] of Object.entries(NIVELES)) {
      expect(contraste(nivel.color, token('carta')), n).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('el contorno de un control pasa 1.4.11', () => {
  it('--filo-control llega a 3:1 en la peor superficie', () => {
    // 3:1 es lo que WCAG pide para «la información visual necesaria para
    // identificar un componente de interfaz». Un campo cuyo filo no llega
    // es un campo que hay que adivinar.
    const filo = token('filo-control')
    expect(filo, 'falta el token --filo-control').toBeTruthy()
    for (const s of SUPERFICIES) {
      const r = contraste(filo, token(s))
      expect(r, `--filo-control sobre --${s} da ${r.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
    }
  })

  it('y el anillo de foco también, que es la otra mitad de la regla', () => {
    for (const s of SUPERFICIES) {
      expect(contraste(token('azul'), token(s))).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('los dos tokens de filo son dos, y a propósito', () => {
  it('`--linea` NO llega a 3:1, y no pasa nada: es decoración', () => {
    // Está escrito como expectativa y no como queja: si algún día alguien
    // la sube, este test cae y le obliga a mirar las 45 rayas que toca.
    const r = contraste(token('linea'), token('carta'))
    expect(r).toBeLessThan(3)
  })

  it('ningún control se ha quedado con la raya decorativa', () => {
    // Los doce controles del reparto. Si alguien añade un control nuevo
    // con `--linea`, esta lista deja de cuadrar.
    const CONTROLES = [
      'input, select, textarea', '.btn-fantasma',
      '.grid-emojis button, .grid-colores button', '.picker-perfil',
      '.detalle-cerrar', '.boton-peque', '.plan-toggle', '.dia-casilla',
      '.setup-opcion', '.ver-catalogo > summary', '.plegable > summary',
      '.pausadas-bloque > summary'
    ]
    for (const sel of CONTROLES) {
      // El bloque de ese selector que declara un filo.
      const bloques = [...css.matchAll(new RegExp(
        '^' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'gm'
      ))].map((m) => m[1]).filter((b) => /border[^:]*:/.test(b))
      const conFilo = bloques.find((b) => b.includes('--filo-control') || b.includes('--linea'))
      expect(conFilo, `${sel} no declara ningún filo`).toBeTruthy()
      expect(conFilo, `${sel} sigue con la raya decorativa`).toContain('--filo-control')
    }
  })

  it('y quedan rayas decorativas de sobra, o sea que no se subió todo', () => {
    // Si esto llegara a cero, alguien habría «arreglado» el contraste
    // encendiendo la app entera, que es justo lo que no se quería.
    expect((css.match(/var\(--linea\)/g) || []).length).toBeGreaterThan(30)
  })
})

describe('las notas de la nevera', () => {
  it('se leen: tinta sobre el papel, también como texto de ejemplo', () => {
    expect(contraste(token('postit-tinta'), token('postit'))).toBeGreaterThanOrEqual(7)
  })

  it('el doblez se distingue del papel y el papel no es la vitela', () => {
    expect(token('postit-doblez')).not.toBe(token('postit'))
    expect(token('postit')).not.toBe(token('tablero'))
  })
})
