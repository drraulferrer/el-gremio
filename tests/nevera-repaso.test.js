import { describe, it, expect, beforeEach } from 'vitest'
import { dayKey } from '../src/lib/supabase'
import { crearClienteDemo } from '../src/lib/fakeBackend'
import { marcarEnNevera, elogiarDespues } from '../src/lib/accionesNevera'
import { diasDeRepaso, marcadoEnNevera, textoCuando, revisarElogio } from '../src/lib/repasoNevera'

// ------------------------------------------------------------------
// Lo marcado en la nevera, en el panel (docs/CALENDARIO.md, fase 4).
//
// Lo que no puede salir mal:
//
//  · la lista enseña lo que contó sin pasar por un adulto y todavía no
//    tiene elogio, de hoy y de ayer, y nada más;
//  · «ayer» es ayer en la zona del gremio también el día que cambia la
//    hora, que tiene 25 horas;
//  · un elogio a posteriori no pisa otro que ya estuviera puesto, ni se
//    escribe en lo que no viene de la nevera.
// ------------------------------------------------------------------

const TZ = 'Europe/Madrid'
// Miércoles 2 de diciembre de 2026, 20:00 en Madrid (19:00 UTC).
const AHORA = new Date('2026-12-02T19:00:00Z')

const perfiles = [
  { id: 'a1', name: 'Adulto', role: 'adulto' },
  { id: 'j1', name: 'Junior', role: 'junior' },
  { id: 'p1', name: 'Peque', role: 'peque' },
  { id: 'm1', name: 'Perro', role: 'mascota' }
]

const marca = (id, requested_at, extra = {}) => ({
  id,
  profile_id: 'j1',
  challenge_id: 'cama',
  status: 'aprobado',
  canal: 'nevera',
  praise: null,
  requested_at,
  resolved_at: requested_at,
  ...extra
})

describe('qué sale en la lista', () => {
  it('solo lo de la nevera, aprobado y sin elogio', () => {
    const completions = [
      marca('si', '2026-12-02T07:12:00Z'),
      marca('movil', '2026-12-02T07:13:00Z', { canal: null }),
      marca('pendiente', '2026-12-02T07:14:00Z', { status: 'pendiente' }),
      marca('con-elogio', '2026-12-02T07:15:00Z', { praise: 'Has hecho la cama sin que te lo pidan.' }),
      marca('elogio-en-blanco', '2026-12-02T07:16:00Z', { praise: '   ' }),
      marca('perro', '2026-12-02T07:17:00Z', { profile_id: 'm1', registrado_por: 'a1' }),
      marca('peque', '2026-12-02T07:18:00Z', { profile_id: 'p1' }),
      marca('de-nadie', '2026-12-02T07:19:00Z', { profile_id: 'borrado' })
    ]
    const ids = marcadoEnNevera({ completions, perfiles, ahora: AHORA, tz: TZ }).map((i) => i.completion.id)
    expect(ids.sort()).toEqual(['elogio-en-blanco', 'peque', 'si'])
  })

  it('de hoy y de ayer en la zona del gremio, lo más reciente primero', () => {
    const completions = [
      marca('anteayer', '2026-11-30T21:00:00Z'), // 22:00 del lunes 30
      marca('ayer-temprano', '2026-11-30T23:30:00Z'), // 0:30 del martes 1
      marca('ayer-tarde', '2026-12-01T18:00:00Z'),
      marca('hoy', '2026-12-02T07:05:00Z')
    ]
    const lista = marcadoEnNevera({ completions, perfiles, ahora: AHORA, tz: TZ })
    expect(lista.map((i) => [i.completion.id, i.dia])).toEqual([
      ['hoy', 'hoy'],
      ['ayer-tarde', 'ayer'],
      ['ayer-temprano', 'ayer']
    ])
    expect(lista[0].minutos).toBe(8 * 60 + 5)
  })

  it('el día que cambia la hora, ayer sigue siendo ayer', () => {
    // Domingo 25 de octubre de 2026: Madrid pasa de +2 a +1 y el día dura
    // 25 horas. A las 23:30, restar 24 horas a secas cae a las 0:30 del
    // MISMO domingo, y lo del sábado se quedaría fuera de la lista.
    const ahora = new Date('2026-10-25T22:30:00Z')
    const { hoy, ayer } = diasDeRepaso(ahora, TZ)
    expect(hoy).toBe(dayKey(new Date('2026-10-25T12:00:00Z'), TZ))
    expect(ayer).toBe(dayKey(new Date('2026-10-24T12:00:00Z'), TZ))

    const sabado = marca('sabado', '2026-10-24T10:00:00Z')
    expect(marcadoEnNevera({ completions: [sabado], perfiles, ahora, tz: TZ })[0].dia).toBe('ayer')
  })

  it('una fecha rota no tumba la lista', () => {
    const completions = [marca('rota', 'no es una fecha'), marca('hoy', '2026-12-02T07:05:00Z')]
    expect(marcadoEnNevera({ completions, perfiles, ahora: AHORA, tz: TZ }).map((i) => i.completion.id)).toEqual(['hoy'])
  })
})

describe('cómo se dice', () => {
  it('la hora con su artículo', () => {
    expect(textoCuando({ dia: 'hoy', minutos: 8 * 60 + 5 })).toBe('hoy a las 8:05')
    expect(textoCuando({ dia: 'ayer', minutos: 90 })).toBe('ayer a la 1:30')
    expect(textoCuando({ dia: 'ayer', minutos: 13 * 60 })).toBe('ayer a las 13:00')
  })

  it('un elogio a posteriori necesita palabras, y no demasiadas', () => {
    expect(revisarElogio('').ok).toBe(false)
    expect(revisarElogio('  ok ').ok).toBe(false)
    expect(revisarElogio('x'.repeat(241)).ok).toBe(false)
    expect(revisarElogio('  Has recogido la mesa entera.  ')).toEqual({ ok: true, texto: 'Has recogido la mesa entera.' })
  })
})

describe('elogiar después, en la demo', () => {
  beforeEach(() => {
    const memoria = new Map()
    globalThis.localStorage = {
      getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
      setItem: (k, v) => memoria.set(k, String(v)),
      removeItem: (k) => memoria.delete(k)
    }
  })

  async function demo() {
    const cliente = crearClienteDemo()
    await cliente.from('families').insert([{ id: 'f1', name: 'Prueba' }])
    await cliente.from('profiles').insert([
      { id: 'a1', family_id: 'f1', name: 'Adulto', role: 'adulto', species: null },
      { id: 'j1', family_id: 'f1', name: 'Junior', role: 'junior', species: null }
    ])
    await cliente.from('challenges').insert([
      { id: 'cama', family_id: 'f1', profile_id: 'j1', title: 'Cama', xp: 10, coins: 3 }
    ])
    return cliente
  }

  const leer = async (cliente) => (await cliente.from('completions').select('*')).data

  it('guarda el elogio en la marca, y una segunda vez no lo pisa', async () => {
    const cliente = await demo()
    const { id } = await marcarEnNevera({
      family: { id: 'f1' },
      perfil: { id: 'j1', role: 'junior' },
      reto: { id: 'cama', xp: 10, coins: 3 },
      cliente
    })

    const r = await elogiarDespues({ id, texto: ' Has hecho la cama sin que nadie te lo pida. ', cliente })
    expect(r).toEqual({ ok: true, mensaje: '' })
    const [c] = await leer(cliente)
    expect(c).toMatchObject({ praise: 'Has hecho la cama sin que nadie te lo pida.', status: 'aprobado', canal: 'nevera' })

    const otra = await elogiarDespues({ id, texto: 'Otro elogio encima.', cliente })
    expect(otra.ok).toBe(false)
    expect(otra.mensaje).toMatch(/ya tiene elogio/)
    expect((await leer(cliente))[0].praise).toBe('Has hecho la cama sin que nadie te lo pida.')
  })

  it('no escribe en lo que no viene de la nevera, ni sin palabras', async () => {
    const cliente = await demo()
    await cliente.from('completions').insert([
      { id: 'movil', family_id: 'f1', challenge_id: 'cama', profile_id: 'j1', xp: 10, coins: 3, status: 'aprobado' }
    ])
    expect((await elogiarDespues({ id: 'movil', texto: 'Muy bien hecho, de verdad.', cliente })).ok).toBe(false)
    expect((await leer(cliente))[0].praise).toBeNull()

    const sinTexto = await elogiarDespues({ id: 'movil', texto: '  ', cliente })
    expect(sinTexto.ok).toBe(false)
    expect(sinTexto.mensaje).toMatch(/palabra/)
  })
})
