import { describe, it, expect } from 'vitest'
import { componerAviso, todasLasPlantillas } from '../supabase/functions/notificar/mensajes.ts'
import { plantillaCompleta, marcasDe } from '../src/lib/genero'

const BASE = { nombre: 'Junior', n: 12, dia: '2026-08-16', profileId: 'p1' }

describe('el tono de los avisos', () => {
  it('ninguna frase riñe: nada de fallar, deber ni llevar sin', () => {
    // Esto lo lee una niña de once años en su móvil. La app puede picar y
    // retar; no puede reprochar.
    const prohibidas = /has fallado|no has hecho|llevas .* sin|deberías|tienes que|otra vez sin|perdid/i
    for (const a of todasLasPlantillas()) {
      expect(`${a.titulo} ${a.cuerpo}`, `frase con reproche: ${a.titulo}`).not.toMatch(prohibidas)
    }
  })

  it('y tampoco se hace la víctima: la app no echa de menos a nadie', () => {
    // Hasta la 062 se permitía. Durante siete semanas «Te echo de menos» y
    // «Se te echa en falta» llegaron cada tarde al móvil de un junior que no
    // abría la app, y repetida a diario la frase deja de ser un guiño: es una
    // voz que pide cuentas. Se pica y se reta; no se suplica.
    const victimismo = /echo de menos|echa(mos)? de menos|echa en falta|sin ti\b|te extraño|por favor/i
    for (const a of todasLasPlantillas()) {
      expect(`${a.titulo} ${a.cuerpo}`, `frase que suplica: ${a.titulo}`).not.toMatch(victimismo)
    }
  })

  it('ninguna frase lleva marca de género a medias', () => {
    for (const a of todasLasPlantillas()) {
      expect(plantillaCompleta(a.titulo), `título: ${a.titulo}`).toBe(true)
      expect(plantillaCompleta(a.cuerpo), `cuerpo: ${a.cuerpo}`).toBe(true)
    }
  })

  it('y ninguna necesita marca: se envían tal cual, sin pasar por flex', () => {
    // La Edge Function no tiene el catálogo de género, así que una marca
    // aquí llegaría al móvil como «{a|b|c}» en crudo.
    for (const a of todasLasPlantillas()) {
      expect(marcasDe(a.titulo)).toHaveLength(0)
      expect(marcasDe(a.cuerpo)).toHaveLength(0)
    }
  })

  it('no cuela ningún adjetivo con género de los típicos', () => {
    const genero = /\b(solo|sola|cansad[oa]|list[oa]|content[oa]|perdid[oa]|dormid[oa]|quiet[oa])\b/i
    for (const a of todasLasPlantillas()) {
      expect(`${a.titulo} ${a.cuerpo}`, `género en: ${a.titulo}`).not.toMatch(genero)
    }
  })
})

describe('qué frase toca', () => {
  it('la misma persona y el mismo día siempre reciben lo mismo', () => {
    expect(componerAviso('vuelve', BASE)).toEqual(componerAviso('vuelve', BASE))
  })

  it('dos personas el mismo día no reciben la misma frase', () => {
    const a = componerAviso('vuelve', { ...BASE, profileId: 'p1' })
    const b = componerAviso('vuelve', { ...BASE, profileId: 'p2' })
    expect(a).not.toEqual(b)
  })

  it('la misma persona no repite frase dos días seguidos', () => {
    const hoy = componerAviso('racha_riesgo', { ...BASE, dia: '2026-08-16' })
    const manana = componerAviso('racha_riesgo', { ...BASE, dia: '2026-08-17' })
    expect(hoy).not.toEqual(manana)
  })

  it('el número que se enseña es el que se le pasa', () => {
    const a = componerAviso('racha_riesgo', { ...BASE, n: 12, profileId: 'p3' })
    const texto = `${a.titulo} ${a.cuerpo}`
    if (/\d+/.test(texto)) expect(texto).toMatch(/\b(12|13)\b/)
  })

  it('nunca enseña un número negativo', () => {
    const a = componerAviso('sin_validar', { ...BASE, n: -5 })
    expect(`${a.titulo} ${a.cuerpo}`).not.toMatch(/-\d/)
  })

  it('con un solo día o una sola misión, nada suena a máquina', () => {
    // Pasó de verdad el 16-ago, en el primer envío real: a la junior, con
    // un día de racha, le llegó «1 días seguidos». `todasLasPlantillas`
    // ya pintaba con n=1 y nadie miraba el resultado.
    for (const a of todasLasPlantillas()) {
      const texto = `${a.titulo} ${a.cuerpo}`
      expect(texto, texto).not.toMatch(/\b1 (días|misiones)\b/)
    }
  })

  it('singular y plural cuadran en las de validar', () => {
    for (const profileId of ['a', 'b', 'c', 'd', 'e']) {
      const una = componerAviso('sin_validar', { ...BASE, n: 1, profileId })
      const texto = `${una.titulo} ${una.cuerpo}`
      expect(texto, texto).not.toMatch(/\b1 misiones\b/)
    }
  })

  it('un motivo inventado no pasa en silencio', () => {
    expect(() => componerAviso('lo_que_sea', BASE)).toThrow()
  })
})

describe('el recordatorio de programar (sin_programar)', () => {
  it('se compone sin reventar y no habla de números', () => {
    const a = componerAviso('sin_programar', { nombre: 'Ana', n: 0, dia: '2026-08-17', profileId: 'a1' })
    expect(a.titulo.length).toBeGreaterThan(0)
    expect(a.cuerpo.length).toBeGreaterThan(0)
    // Programar no es una cuenta: la frase no debe colar un número.
    expect(`${a.titulo} ${a.cuerpo}`).not.toMatch(/\d/)
  })

  it('entra en el banco general y por tanto pasa los filtros de tono y género', () => {
    // todasLasPlantillas() ya recorre todos los bancos; esto solo fija que
    // el motivo nuevo está enganchado y no se quedó suelto.
    const frases = componerAviso('sin_programar', { nombre: 'X', n: 0, dia: '2026-08-17', profileId: 'z' })
    expect(frases).toHaveProperty('titulo')
  })
})
