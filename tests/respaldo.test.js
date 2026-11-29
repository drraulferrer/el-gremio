import { describe, it, expect, vi } from 'vitest'
import {
  esperarRed,
  conReintentos,
  explicarFallo,
  PAUSA_RED_MS,
  PACIENCIA_RED_MS,
  PAUSAS_REINTENTO_MS
} from '../scripts/respaldo.mjs'

// ------------------------------------------------------------------
// El respaldo espera a que haya red.
//
// Trece noches sin copia entre el 12-sep y el 27-nov de 2026, todas con el
// mismo mensaje: «IPv6 is not supported on your current network». No era
// IPv6. `pmset -g log` del 27-nov lo enseña: a las 04:23:04 el Mac hace un
// DarkWake con batería, launchd dispara el respaldo, y a las 04:23:06 vuelve
// a dormirse. Los cuatro reintentos iban seguidos, sin pausa, y se gastaron
// en esos dos segundos, antes de que hubiera red. El CLI, sin red, dice
// «IPv6» (ya estaba anotado en docs/RESPALDOS.md desde el 29-ago).
// ------------------------------------------------------------------

/** Un reloj que solo avanza cuando alguien duerme. */
function reloj() {
  let t = 0
  return {
    ahora: () => t,
    dormir: vi.fn((ms) => { t += ms })
  }
}

const callado = () => {}

describe('esperarRed', () => {
  it('con red, ni espera ni duerme', () => {
    const r = reloj()
    const res = esperarRed({ comprobar: () => true, ...r, avisar: callado })
    expect(res).toEqual({ ok: true, esperado: 0 })
    expect(r.dormir).not.toHaveBeenCalled()
  })

  it('sin red, espera y sigue en cuanto vuelve', () => {
    const r = reloj()
    const respuestas = [false, false, true]
    const res = esperarRed({ comprobar: () => respuestas.shift(), ...r, pausa: 1000, avisar: callado })
    expect(res.ok).toBe(true)
    expect(res.esperado).toBe(2000)
    expect(r.dormir).toHaveBeenCalledTimes(2)
    expect(r.dormir).toHaveBeenCalledWith(1000)
  })

  it('se rinde al agotar la paciencia, y no antes', () => {
    const r = reloj()
    const res = esperarRed({ comprobar: () => false, ...r, pausa: 1000, paciencia: 10_000, avisar: callado })
    expect(res.ok).toBe(false)
    expect(res.esperado).toBe(10_000)
    expect(r.dormir).toHaveBeenCalledTimes(10)
  })

  it('lo deja escrito en el log al empezar a esperar y al volver la red', () => {
    const r = reloj()
    const avisar = vi.fn()
    const respuestas = [false, true]
    esperarRed({ comprobar: () => respuestas.shift(), ...r, pausa: 60_000, avisar })
    expect(avisar).toHaveBeenCalledTimes(2)
    expect(avisar.mock.calls[0][0]).toMatch(/sin red/i)
    expect(avisar.mock.calls[1][0]).toMatch(/red de vuelta/i)
  })

  it('la paciencia por defecto cubre la noche y no pisa la siguiente', () => {
    // Si el Mac duerme hasta que alguien lo abre por la mañana, el respaldo
    // de las 4:23 tiene que seguir vivo para entonces; y rendirse antes de
    // las 4:23 del día siguiente, o habría dos a la vez.
    expect(PACIENCIA_RED_MS).toBeGreaterThanOrEqual(8 * 3600_000)
    expect(PACIENCIA_RED_MS).toBeLessThan(24 * 3600_000)
    expect(PAUSA_RED_MS).toBeGreaterThanOrEqual(30_000)
  })
})

describe('conReintentos', () => {
  const siempreHayRed = () => ({ ok: true, esperado: 0 })

  it('a la primera, sin dormir ni preguntar por la red', () => {
    const r = reloj()
    const esperar = vi.fn(siempreHayRed)
    const res = conReintentos(() => ({ ok: true, valor: 42 }), { dormir: r.dormir, esperarRed: esperar })
    expect(res).toEqual({ ok: true, valor: 42 })
    expect(r.dormir).not.toHaveBeenCalled()
    expect(esperar).not.toHaveBeenCalled()
  })

  it('tras un fallo mira la red y deja una pausa antes de volver', () => {
    const r = reloj()
    const esperar = vi.fn(siempreHayRed)
    const resultados = [{ ok: false, error: 'login role' }, { ok: true, valor: 'bien' }]
    const res = conReintentos(() => resultados.shift(), { dormir: r.dormir, esperarRed: esperar })
    expect(res).toEqual({ ok: true, valor: 'bien' })
    expect(esperar).toHaveBeenCalledTimes(1)
    expect(r.dormir).toHaveBeenCalledWith(PAUSAS_REINTENTO_MS[1])
  })

  it('sin red se para sin gastar los intentos', () => {
    const intentar = vi.fn(() => ({ ok: false, error: 'IPv6 is not supported on your current network' }))
    const res = conReintentos(intentar, { dormir: () => {}, esperarRed: () => ({ ok: false, esperado: 1 }) })
    expect(res.ok).toBe(false)
    expect(res.sinRed).toBe(true)
    expect(intentar).toHaveBeenCalledTimes(1)
  })

  it('si todo falla devuelve el último error', () => {
    const errores = ['uno', 'dos', 'tres', 'cuatro']
    const res = conReintentos(() => ({ ok: false, error: errores.shift() }), {
      dormir: () => {},
      esperarRed: siempreHayRed
    })
    expect(res).toEqual({ ok: false, ultimo: 'cuatro' })
  })

  it('las pausas entre intentos suman más de un minuto', () => {
    // Era exactamente el fallo: cuatro intentos en el mismo segundo.
    expect(PAUSAS_REINTENTO_MS[0]).toBe(0)
    expect(PAUSAS_REINTENTO_MS.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(60_000)
  })
})

describe('explicarFallo', () => {
  it('traduce el «IPv6» del CLI a lo que casi siempre es', () => {
    const texto = explicarFallo('IPv6 is not supported on your current network')
    expect(texto).toContain('IPv6 is not supported')
    expect(texto).toMatch(/sin red|no ten[ií]a red|sin conexi[oó]n/i)
    expect(texto).toContain('docs/RESPALDOS.md')
  })

  it('y deja los demás errores como vienen', () => {
    expect(explicarFallo('permission denied for table x')).toBe('permission denied for table x')
  })
})
