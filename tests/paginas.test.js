import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'

// ------------------------------------------------------------------
// Las páginas sueltas de `public/`: la que cuenta el proyecto y las dos
// legales. No pasan por Vite ni por React, así que nadie más las mira.
//
// EL FALLO QUE FIJA. La de la narrativa llevaba su script en línea y dos
// fuentes en base64. La política de seguridad de vercel.json no admite ni
// una cosa ni la otra, y como las secciones nacían con `opacity: 0` a la
// espera de ese script, en producción solo se veía la portada y debajo
// veinte pantallas vacías. En local se veía perfecta: el servidor de
// desarrollo no manda esa cabecera.
// ------------------------------------------------------------------

const raiz = new URL('../', import.meta.url)
const leer = (ruta) => readFileSync(new URL(ruta, raiz), 'utf8')
const PAGINAS = ['public/narrativa/index.html', 'public/legal/privacidad.html', 'public/legal/terminos.html']
const hoja = leer('src/styles.css')
const token = (texto, n) => texto.match(new RegExp(`--${n}:\\s*(#[0-9a-fA-F]{6})`))?.[1]

describe('las páginas sueltas caben en la política de seguridad', () => {
  const csp = JSON.parse(leer('vercel.json')).headers
    .flatMap((h) => h.headers)
    .find((h) => h.key === 'Content-Security-Policy').value

  it('la política sigue sin admitir scripts en línea ni fuentes en data:', () => {
    // Si algún día los admite, los dos tests de abajo sobran.
    expect(csp.match(/script-src[^;]*/)[0]).not.toContain('unsafe-inline')
    expect(csp.match(/font-src[^;]*/)[0]).not.toContain('data:')
  })

  for (const pagina of PAGINAS) {
    it(`${pagina} no lleva nada que se vaya a bloquear`, () => {
      const html = leer(pagina)
      for (const [etiqueta] of html.matchAll(/<script\b[^>]*>/g)) expect(etiqueta).toMatch(/\bsrc="/)
      expect(html).not.toMatch(/\son(click|load|error)=/)
      expect(html).not.toMatch(/url\(data:font/)
    })

    it(`${pagina} no pide nada a terceros`, () => {
      // Las abre gente sin cuenta, y una de ellas es la que cuenta qué datos
      // salen de aquí. Una fuente de Google ya es una petición con su IP.
      const html = leer(pagina)
      expect(html).not.toMatch(/<(link|script|img|iframe)\b[^>]*(href|src)="https?:\/\/(?!elgremioapp\.com)/)
      expect(html).not.toMatch(/@import|url\(['"]?https?:/)
    })
  }

  it('y el script de la narrativa existe donde se pide', () => {
    const src = leer(PAGINAS[0]).match(/<script src="\.\/([\w.-]+)"/)[1]
    expect(existsSync(new URL(`public/narrativa/${src}`, raiz))).toBe(true)
  })
})

describe('la narrativa se lee aunque el script no corra', () => {
  const html = leer(PAGINAS[0])
  const guion = leer('public/narrativa/narrativa.js')

  it('solo esconde las secciones cuando el script ya está en marcha', () => {
    expect(html).toMatch(/\.con-js \.rev\{opacity:0/)
    expect(html).not.toMatch(/(^|\n)\.(rev|paso)\{[^}]*opacity:0/)
    expect(guion).toContain("classList.add('con-js')")
  })

  it('y las cifras de la portada llevan el número, no un cero', () => {
    const cifras = [...html.matchAll(/class="contar" data-a="(\d+)">(\d+)</g)]
    expect(cifras.length).toBeGreaterThan(0)
    for (const [, destino, escrito] of cifras) expect(escrito).toBe(destino)
  })
})

describe('y van con la paleta de la app', () => {
  it('comparten fondo, tinta y cobalto con la hoja principal', () => {
    for (const pagina of PAGINAS) {
      const html = leer(pagina)
      expect(token(html, 'fondo') ?? token(html, 'tablero'), pagina).toBe(token(hoja, 'tablero'))
      expect(token(html, 'tinta'), pagina).toBe(token(hoja, 'tinta'))
      expect(token(html, 'azul'), pagina).toBe(token(hoja, 'azul'))
    }
  })
})
