import { describe, it, expect } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

// ------------------------------------------------------------------
// Las letras salen de casa.
//
// Pedirlas a Google era una petición a un tercero, con la IP de quien
// abre la app, que la política de privacidad no contaba. Si vuelven por
// descuido, la app se ve igual de bien y nadie se entera: por eso hay
// test.
// ------------------------------------------------------------------

const raiz = new URL('../', import.meta.url)
const leer = (ruta) => readFileSync(new URL(ruta, raiz), 'utf8')
const CARPETA = 'public/fuentes/'
const fuentes = leer(`${CARPETA}fuentes.css`)
const ficheros = readdirSync(new URL(CARPETA, raiz))
const caras = [...fuentes.matchAll(/@font-face {([^}]*)}/g)].map(([, cuerpo]) => ({
  familia: cuerpo.match(/font-family: '([^']+)'/)[1],
  fichero: cuerpo.match(/url\('\.\/([^']+)'\)/)[1],
  cuerpo
}))

describe('nada de lo que se sirve pide letras a Google', () => {
  const DE_GOOGLE = /fonts\.(googleapis|gstatic)\.com/
  const servidos = [
    'index.html',
    'vercel.json',
    'src/styles.css',
    `${CARPETA}fuentes.css`,
    'public/narrativa/index.html',
    'public/legal/privacidad.html',
    'public/legal/terminos.html'
  ]

  for (const ruta of servidos) {
    it(ruta, () => expect(leer(ruta)).not.toMatch(DE_GOOGLE))
  }

  it('y la política de seguridad solo admite las de casa, en las dos copias', () => {
    for (const ruta of ['index.html', 'vercel.json']) {
      expect(leer(ruta), ruta).toMatch(/font-src 'self';/)
      expect(leer(ruta), ruta).toMatch(/style-src 'self' 'unsafe-inline';/)
    }
  })
})

describe('las que se declaran existen', () => {
  it('cada cara tiene su fichero, y es un woff2 de verdad', () => {
    expect(caras.length).toBeGreaterThan(0)
    for (const { fichero } of caras) {
      expect(existsSync(new URL(CARPETA + fichero, raiz)), fichero).toBe(true)
      expect(readFileSync(new URL(CARPETA + fichero, raiz)).subarray(0, 4).toString(), fichero).toBe('wOF2')
    }
  })

  it('y no hay ficheros que nadie pida', () => {
    const pedidos = new Set(caras.map((c) => c.fichero))
    expect(ficheros.filter((f) => f.endsWith('.woff2') && !pedidos.has(f))).toEqual([])
  })

  it('el texto se lee mientras llegan', () => {
    for (const { fichero, cuerpo } of caras) expect(cuerpo, fichero).toContain('font-display: swap')
  })

  it('llevan la versión en el nombre, que es lo que permite guardarlas un año', () => {
    for (const { fichero } of caras) expect(fichero).toMatch(/-v\d+\.woff2$/)
  })

  it('las cuatro voces de la hoja están entre ellas, con su licencia', () => {
    const familias = new Set(caras.map((c) => c.familia))
    for (const voz of ['display', 'cuerpo', 'cifras', 'peque']) {
      const familia = leer('src/styles.css').match(new RegExp(`--${voz}:\\s*'([^']+)'`))[1]
      expect(familias.has(familia), familia).toBe(true)
      expect(ficheros).toContain(`OFL-${familia.toLowerCase().replaceAll(' ', '-')}.txt`)
    }
  })

  it('y las que se adelantan en index.html son de esas', () => {
    const adelantadas = [...leer('index.html').matchAll(/rel="preload" href="\/fuentes\/([^"]+)"/g)].map((m) => m[1])
    expect(adelantadas.length).toBeGreaterThan(0)
    for (const f of adelantadas) expect(caras.map((c) => c.fichero)).toContain(f)
  })
})
