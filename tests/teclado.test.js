import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { altoDelTeclado, vigilarTeclado } from '../src/lib/teclado'

// ------------------------------------------------------------------
// Las ventanas y el teclado de la pantalla.
//
// El 13-dic, en el iPad de casa, el teclado tapaba la ventana del PIN la
// primera vez que salía: iOS no siempre la empuja. Lo que se fija aquí es
// que no dependa de eso: sale arriba, y cabe en lo que queda libre.
// ------------------------------------------------------------------

describe('cuánto tapa el teclado', () => {
  it('lo que le falta a la parte visible para llegar abajo', () => {
    expect(altoDelTeclado({ alto: 768, visible: 360 })).toBe(408)
  })

  it('si iOS ya ha subido la página, tapa menos', () => {
    expect(altoDelTeclado({ alto: 844, visible: 500, desplazado: 100 })).toBe(244)
  })

  it('la barra del navegador o la de un teclado físico no cuentan', () => {
    expect(altoDelTeclado({ alto: 768, visible: 700 })).toBe(0)
  })

  it('ampliar la página con dos dedos no es un teclado', () => {
    expect(altoDelTeclado({ alto: 768, visible: 384, escala: 2 })).toBe(0)
  })

  it('sin medidas, nada', () => {
    expect(altoDelTeclado({})).toBe(0)
  })
})

describe('la vigilancia', () => {
  const ventana = (conVisor = true) => {
    const estilo = new Map()
    const oyentes = new Map()
    const visor = {
      height: 768, offsetTop: 0, scale: 1,
      addEventListener: (e, fn) => oyentes.set(e, fn),
      removeEventListener: (e) => oyentes.delete(e)
    }
    return {
      estilo, oyentes, visor,
      w: {
        visualViewport: conVisor ? visor : undefined,
        document: { documentElement: { clientHeight: 768, style: { setProperty: (k, v) => estilo.set(k, v) } } }
      }
    }
  }

  it('apunta lo que tapa al salir el teclado, y cero al irse', () => {
    const { w, visor, oyentes, estilo } = ventana()
    vigilarTeclado(w)
    visor.height = 360
    oyentes.get('resize')()
    expect(estilo.get('--teclado')).toBe('408px')
    visor.height = 768
    oyentes.get('resize')()
    expect(estilo.get('--teclado')).toBe('0px')
  })

  it('se puede parar, y sin `visualViewport` no hace nada', () => {
    const { w, oyentes } = ventana()
    vigilarTeclado(w)()
    expect(oyentes.size).toBe(0)
    expect(() => vigilarTeclado(ventana(false).w)()).not.toThrow()
  })
})

describe('la hoja de estilos', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

  it('una ventana donde se escribe sale arriba', () => {
    const regla = css.match(/\.modal-fondo:has\(textarea, input:not\([^{]*\{[^}]*\}/)?.[0] || ''
    expect(regla).toContain('align-items: flex-start')
  })

  it('y cabe en lo que deja libre el teclado', () => {
    expect(css).toMatch(/\.modal-fondo \{[^}]*var\(--teclado\)/)
    expect(css).toMatch(/\.modal \{[^}]*max-height: min\(86dvh, 100%\)/)
  })
})
