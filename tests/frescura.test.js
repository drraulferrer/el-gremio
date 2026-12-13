import { describe, it, expect } from 'vitest'
import { configurarZona } from '../src/lib/supabase'
import {
  alIntentar, alCargarBien, alCortarse, alCambiarCanal, FRESCO,
  tocaRefrescar, textoSinConexion,
  REINTENTO_MS, SIN_CANAL_MS, REPASO_MS, AVISO_TRAS_MS
} from '../src/lib/frescura'
import { esDeNoche } from '../src/lib/nevera'

// ------------------------------------------------------------------
// Que la nevera no enseñe datos viejos sin decirlo.
//
// Nace de un hueco de la 2.44.0: la tablet solo recargaba con un aviso de
// tiempo real, y los que se pierden mientras no hay wifi no se repiten. Un
// corte de un minuto la dejaba parada hasta el siguiente cambio, y nada en
// la pantalla lo contaba.
// ------------------------------------------------------------------

configurarZona('Europe/Madrid')
const T = Date.parse('2026-12-13T06:40:00Z') // las 7:40 en Madrid

describe('el estado de la conexión', () => {
  it('guarda cuándo empezó el corte, no el último fallo', () => {
    const uno = alCortarse(FRESCO, T)
    const dos = alCortarse(uno, T + 60_000)
    expect(dos.corte).toBe(T)
    expect(FRESCO.corte).toBeNull()
  })

  it('una carga buena acaba el corte y apunta la hora', () => {
    const e = alCargarBien(alCortarse(FRESCO, T), T + 90_000)
    expect(e).toMatchObject({ corte: null, ultima: T + 90_000 })
  })

  it('el canal se da por vivo solo con SUBSCRIBED', () => {
    expect(alCambiarCanal(FRESCO, 'SUBSCRIBED').canal).toBe(true)
    for (const s of ['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']) {
      expect(alCambiarCanal({ ...FRESCO, canal: true }, s).canal).toBe(false)
    }
  })
})

describe('cuándo se vuelve a pedir todo', () => {
  const bien = { corte: null, ultima: T, canal: true }

  it('con el canal vivo, de tarde en tarde', () => {
    expect(tocaRefrescar(bien, T + REPASO_MS - 1)).toBe(false)
    expect(tocaRefrescar(bien, T + REPASO_MS)).toBe(true)
  })

  it('sin canal, más a menudo: es la única forma de enterarse', () => {
    expect(tocaRefrescar({ ...bien, canal: false }, T + SIN_CANAL_MS)).toBe(true)
    expect(SIN_CANAL_MS).toBeLessThan(REPASO_MS)
  })

  it('en un corte, se reintenta por la hora del último intento', () => {
    const e = { ...bien, corte: T, ultimoIntento: T + 5_000 }
    expect(tocaRefrescar(e, T + REINTENTO_MS)).toBe(false)
    expect(tocaRefrescar(e, T + 5_000 + REINTENTO_MS)).toBe(true)
  })

  it('con una petición en marcha no se amontona otra', () => {
    expect(tocaRefrescar(alIntentar(bien, T + REPASO_MS), T + REPASO_MS + 1)).toBe(false)
  })

  it('un reloj que retrocede no la deja parada', () => {
    expect(tocaRefrescar(bien, T - 3_600_000)).toBe(true)
  })
})

describe('lo que se lee', () => {
  it('nada mientras puede ser un parpadeo; después, desde cuándo', () => {
    const e = alCortarse(FRESCO, T)
    expect(textoSinConexion(e, T + AVISO_TRAS_MS - 1)).toBe('')
    expect(textoSinConexion(e, T + AVISO_TRAS_MS)).toBe('Sin conexión desde las 7:40')
    expect(textoSinConexion(FRESCO, T)).toBe('')
  })

  it('una carga que no contesta también es un corte, desde que se pidió', () => {
    const e = alIntentar({ ...FRESCO, ultima: T - 60_000 }, T)
    expect(textoSinConexion(e, T + AVISO_TRAS_MS)).toBe('Sin conexión desde las 7:40')
    expect(textoSinConexion(alCargarBien(e, T + 1_000), T + AVISO_TRAS_MS)).toBe('')
  })

  it('si la red va y lo que falla es otra cosa, no le echa la culpa al wifi', () => {
    expect(textoSinConexion(alCortarse(FRESCO, T, false), T + AVISO_TRAS_MS)).toBe('Sin actualizar desde las 7:40')
  })

  it('a la una es «la una», y de otro día se dice el día', () => {
    const una = Date.parse('2026-12-13T12:05:00Z')
    expect(textoSinConexion(alCortarse(FRESCO, una), una + AVISO_TRAS_MS)).toBe('Sin conexión desde las 13:05')
    const madrugada = Date.parse('2026-12-13T00:05:00Z')
    expect(textoSinConexion(alCortarse(FRESCO, madrugada), madrugada + AVISO_TRAS_MS)).toBe('Sin conexión desde la 1:05')
    expect(textoSinConexion(alCortarse(FRESCO, T), T + 86_400_000)).toBe('Sin conexión desde el domingo a las 7:40')
  })
})

describe('la noche', () => {
  it('de once a seis y media, pasando por la medianoche', () => {
    expect([22 * 60 + 59, 23 * 60, 0, 6 * 60 + 29, 6 * 60 + 30, 12 * 60].map((m) => esDeNoche(m)))
      .toEqual([false, true, true, true, false, false])
  })
})
