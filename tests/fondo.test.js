import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

// ------------------------------------------------------------------
// El fondo es plano, y lo sigue siendo.
//
// Hasta la 2.46.0 había una capa de luz ambiental animada y tarjetas de
// cristal. Dio dos averías: parpadeaba al cambiar de pantalla, porque
// React la desmontaba, y perdía cuadros en el móvil. La vitela de la
// 2.47.0 no lleva nada de eso, y estos tests están para que no vuelva por
// partes.
// ------------------------------------------------------------------

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
const cssCrudo = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')

// Sin comentarios: si no, buscar "fixed" encuentra el comentario que
// explica por qué se quitó `background-attachment: fixed`, y el test se
// autoengaña. Pasó a la primera.
const css = cssCrudo.replace(/\/\*[\s\S]*?\*\//g, '')

describe('el fondo no usa recursos que parpadean en iOS', () => {
  it('el body no lleva background-attachment: fixed', () => {
    // En Safari de iOS repinta mal al hacer scroll.
    const cuerpo = css.slice(css.indexOf('\nbody {'), css.indexOf('#root {'))
    expect(cuerpo).toContain('background')
    expect(/background[^;]*\bfixed\b/.test(cuerpo)).toBe(false)
  })

  it('no queda cristal: ni un desenfoque de fondo en toda la hoja', () => {
    expect(css).not.toMatch(/backdrop-filter/)
  })

  it('ni capa de luz ambiental montada detrás', () => {
    expect(app).not.toMatch(/<Ambiente/)
    expect(css).not.toMatch(/\.ambiente\b/)
  })
})

describe('la navegación', () => {
  it('es un solo <nav> que la hoja coloca abajo o arriba', () => {
    // Dos barras, una por ancho, serían dos listas de secciones que
    // mantener iguales a mano.
    expect(css).toMatch(/\n\.tabbar\s*{[^}]*bottom:\s*0/)
    expect(css).toMatch(/@media \(min-width: 960px\)\s*{\s*\.tabbar\s*{[^}]*top:\s*0/)
    for (const f of ['Home.jsx', 'ParentPanel.jsx']) {
      const pantalla = readFileSync(new URL(`../src/screens/${f}`, import.meta.url), 'utf8')
      expect(pantalla.match(/<BarraSecciones/g), f).toHaveLength(1)
      expect(pantalla, f).toContain('con-barra')
    }
  })
})
