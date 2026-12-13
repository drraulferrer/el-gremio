import { describe, it, expect, beforeEach } from 'vitest'
import { crearClienteDemo } from '../src/lib/fakeBackend'
import { configurarZona } from '../src/lib/supabase'
import { fechaDeClave, TITULO_MAXIMO } from '../src/lib/calendario'
import { filaDeApunte, guardarApunte, tacharApunte, quitarDeAgenda } from '../src/lib/accionesAgenda'
import {
  CLASES,
  claseDe,
  conCambios,
  deCuando,
  notasPuestas,
  pendientesDeAntes,
  resumir,
  seHace,
  soltarCambios,
  TEXTO_DE_NOTA,
  textoDe
} from '../src/lib/apuntes'
import { cuentaAtras, eventosDeHoy, listaDePersona, proximosDias } from '../src/lib/tablero'

// ------------------------------------------------------------------
// Los apuntes de la nevera (docs/CALENDARIO.md, «Los apuntes»).
//
// Lo que no puede salir mal:
//
//  · una nota se queda puesta hasta que alguien la quita, aunque pasen
//    semanas, y la de otro día espera a su día;
//  · un recado sin hacer no desaparece a medianoche;
//  · una cita y un cumpleaños no se tachan, y lo de toda la casa no le
//    sale a nadie en su lista;
//  · el texto de una nota no se pierde, aunque en el mes salga cortado.
// ------------------------------------------------------------------

configurarZona('Europe/Madrid')

const HOY = '2026-12-13' // domingo
const fecha = fechaDeClave(HOY)
const a = (h, m = 0) => h * 60 + m

const ana = { id: 'ana', name: 'Ana', role: 'adulto' }
const leo = { id: 'leo', name: 'Leo', role: 'junior' }

const apunte = (id, clase, extra = {}) => ({
  id, clase, titulo: id, nota: null, dia: HOY, hora: null, repite: clase === 'cumple' ? 'anual' : 'no',
  participantes: null, challenge_id: null, hecho_at: null, created_at: '2026-12-13T09:00:00Z', ...extra
})
const base = { perfiles: [ana, leo], challenges: [], plan: [], agenda: [], completions: [], fecha }
const ids = (filas) => filas.map((f) => f.evento?.id || f.id)

describe('las clases', () => {
  it('son las seis que pidió la familia', () => {
    expect(CLASES.map((c) => c.id)).toEqual(['nota', 'cita', 'recado', 'llamada', 'tarea', 'cumple'])
  })

  it('se hacen un recado, una llamada, una tarea y una nota; una cita y un cumpleaños pasan', () => {
    expect(CLASES.filter((c) => seHace({ clase: c.id })).map((c) => c.id)).toEqual(['nota', 'recado', 'llamada', 'tarea'])
  })

  it('un evento de los del panel no tiene clase', () => {
    expect(claseDe({ titulo: 'Natación' })).toBeNull()
    expect(seHace({ titulo: 'Natación' })).toBe(false)
  })
})

describe('el texto', () => {
  it('una lista de varias líneas se lee en una', () => {
    expect(resumir('pan\nleche\n\n pilas ')).toBe('pan, leche, pilas')
    expect(resumir('Comprar:\npan\nleche')).toBe('Comprar: pan, leche')
  })

  it('lo largo se corta por palabras y nunca pasa del tope', () => {
    const r = resumir('palabra '.repeat(40))
    expect(r.length).toBeLessThanOrEqual(TITULO_MAXIMO)
    expect(r.endsWith('palabra…')).toBe(true)
  })

  it('no parte un emoji por la mitad', () => {
    const r = resumir('🎂'.repeat(100))
    expect(r.isWellFormed ? r.isWellFormed() : true).toBe(true)
    expect(r.length).toBeLessThanOrEqual(TITULO_MAXIMO)
  })
})

describe('la fila que viaja a la base', () => {
  it('una nota corta va solo en el título', () => {
    expect(filaDeApunte({ clase: 'nota', texto: ' Hay sopa ', dia: HOY })).toMatchObject({
      clase: 'nota', titulo: 'Hay sopa', nota: null, hora: null, participantes: null, repite: 'no', emoji: '📝'
    })
  })

  it('una larga o de varias líneas va entera en `nota` y resumida en el título', () => {
    const f = filaDeApunte({ clase: 'nota', texto: 'pan\nleche', dia: HOY })
    expect([f.titulo, f.nota]).toEqual(['pan, leche', 'pan\nleche'])
    expect(textoDe(f)).toBe('pan\nleche')
  })

  it('un cumpleaños vuelve cada año y no tiene hora', () => {
    expect(filaDeApunte({ clase: 'cumple', texto: 'Abuela', dia: HOY, hora: '10:00' })).toMatchObject({ repite: 'anual', hora: null })
  })

  it('un recado es de toda la casa: las caras elegidas antes no viajan', () => {
    expect(filaDeApunte({ clase: 'recado', texto: 'Pilas', dia: HOY, participantes: ['leo'] }).participantes).toBeNull()
    expect(filaDeApunte({ clase: 'cita', texto: 'Dentista', dia: HOY, participantes: ['leo'] }).participantes).toEqual(['leo'])
  })

  it('al pasar de recado hecho a cita deja de estar tachado', () => {
    expect(filaDeApunte({ clase: 'cita', texto: 'Dentista', dia: HOY })).toHaveProperty('hecho_at', null)
    expect(filaDeApunte({ clase: 'recado', texto: 'Pilas', dia: HOY })).not.toHaveProperty('hecho_at')
  })

  it('una clase que no existe no da fila', () => {
    expect(filaDeApunte({ clase: 'multa', texto: 'x', dia: HOY })).toBeNull()
  })
})

describe('los post-its del tablero', () => {
  it('salen desde su día y se quedan hasta que alguien los quita', () => {
    const agenda = [
      apunte('vieja', 'nota', { dia: '2026-10-01' }),
      apunte('hoy', 'nota'),
      apunte('mañana', 'nota', { dia: '2026-12-14' }),
      apunte('quitada', 'nota', { hecho_at: '2026-12-13T10:00:00Z' }),
      apunte('pilas', 'recado')
    ]
    expect(ids(notasPuestas(agenda, fecha))).toEqual(['hoy', 'vieja'])
  })

  it('en el mismo día, la última escrita va primero', () => {
    const agenda = [apunte('a', 'nota'), apunte('b', 'nota', { created_at: '2026-12-13T11:00:00Z' })]
    expect(ids(notasPuestas(agenda, fecha))).toEqual(['b', 'a'])
  })

  it('una nota no sale además en la lista de hoy', () => {
    expect(eventosDeHoy({ ...base, agenda: [apunte('n', 'nota')] }, a(10)).filas).toEqual([])
  })
})

describe('lo que queda por hacer', () => {
  it('un recado de otro día sigue en el tablero una semana', () => {
    const agenda = [
      apunte('ayer', 'recado', { dia: '2026-12-12' }),
      apunte('hace ocho', 'llamada', { dia: '2026-12-05' }),
      apunte('hecho', 'tarea', { dia: '2026-12-12', hecho_at: '2026-12-12T10:00:00Z' }),
      apunte('cita pasada', 'cita', { dia: '2026-12-12' })
    ]
    expect(ids(pendientesDeAntes(agenda, fecha))).toEqual(['ayer'])
    const hoy = eventosDeHoy({ ...base, agenda }, a(10))
    expect(hoy.filas.map((f) => [f.evento.id, f.cuando])).toEqual([['ayer', 'atrasado']])
  })

  it('se dice de cuándo es', () => {
    expect(deCuando('2026-12-12', fecha)).toBe('De ayer')
    expect(deCuando('2026-12-08', fecha)).toBe('Del martes')
  })

  it('a una cita se le pasa la hora; una llamada sin hacer sigue pendiente', () => {
    const agenda = [apunte('dentista', 'cita', { hora: '09:00' }), apunte('taller', 'llamada', { hora: '09:00' })]
    const hoy = eventosDeHoy({ ...base, agenda }, a(12))
    expect(ids(hoy.antes)).toEqual(['dentista'])
    expect(hoy.filas.map((f) => [f.evento.id, f.cuando])).toEqual([['taller', 'pendiente']])
  })

  it('lo tachado se va de las filas y se cuenta aparte', () => {
    const hoy = eventosDeHoy({ ...base, agenda: [apunte('pilas', 'recado', { hecho_at: '2026-12-13T10:00:00Z' })] }, a(12))
    expect([hoy.filas, ids(hoy.hechos)]).toEqual([[], ['pilas']])
  })

  it('no le sale a nadie en su lista, porque no es de nadie', () => {
    const agenda = [apunte('pilas', 'recado'), apunte('dentista', 'cita', { participantes: ['leo'] })]
    expect(ids(listaDePersona({ ...base, agenda, perfil: leo }).citas)).toEqual(['dentista'])
  })
})

describe('lo que viene', () => {
  it('la cuenta atrás es de un cumpleaños, no de un recado', () => {
    const agenda = [apunte('pilas', 'recado', { dia: '2026-12-15' }), apunte('abuela', 'cumple', { dia: '2026-12-20' })]
    expect(cuentaAtras({ agenda, fecha }).evento.id).toBe('abuela')
  })

  it('en «Estos días» salen los recados, y las notas no', () => {
    const agenda = [apunte('pilas', 'recado', { dia: '2026-12-15' }), apunte('n', 'nota', { dia: '2026-12-15' })]
    expect(proximosDias({ ...base, agenda }, null).map((d) => d.item.evento.id)).toEqual(['pilas'])
  })
})

describe('tachar sin esperar a la base', () => {
  const agenda = [apunte('pilas', 'recado')]

  it('lo tachado se pinta en el acto, sin tocar la agenda que llegó', () => {
    const nueva = conCambios(agenda, new Map([['pilas', '2026-12-13T10:00:00Z']]))
    expect(nueva[0].hecho_at).toBeTruthy()
    expect(agenda[0].hecho_at).toBeNull()
  })

  it('el cambio se suelta cuando la base lo devuelve, o cuando la fila ya no está', () => {
    const cambios = new Map([['pilas', '2026-12-13T10:00:00Z'], ['borrada', null]])
    expect([...soltarCambios(cambios, agenda).keys()]).toEqual(['pilas'])
    expect(soltarCambios(cambios, [{ ...agenda[0], hecho_at: '2026-12-13T10:00:01+00:00' }]).size).toBe(0)
  })

  it('sin cambios devuelve el mismo mapa, para no repintar en balde', () => {
    const cambios = new Map([['pilas', '2026-12-13T10:00:00Z']])
    expect(soltarCambios(cambios, agenda)).toBe(cambios)
  })
})

// ------------------------------------------------------------------
// Contra la demo, que rechaza lo mismo que la base
// ------------------------------------------------------------------

const dentroDe = (n) => {
  const d = new Date(Date.now() + n * 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function demoSembrada() {
  const cliente = crearClienteDemo()
  await cliente.from('families').insert([{ id: 'f1', name: 'Prueba' }])
  await cliente.from('profiles').insert([{ id: 'j1', family_id: 'f1', name: 'Junior', role: 'junior', species: null }])
  return cliente
}
const filas = async (cliente) => (await cliente.from('agenda').select('*')).data

describe('guardar, tachar y borrar', () => {
  beforeEach(() => {
    const memoria = new Map()
    globalThis.localStorage = {
      getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
      setItem: (k, v) => memoria.set(k, String(v)),
      removeItem: (k) => memoria.delete(k)
    }
  })

  it('las seis clases se guardan', async () => {
    const cliente = await demoSembrada()
    for (const c of CLASES) {
      const r = await guardarApunte({ familyId: 'f1', datos: { clase: c.id, texto: c.nombre, dia: dentroDe(2), hora: '10:00' }, cliente })
      expect(r.error, c.id).toBeNull()
    }
    expect(await filas(cliente)).toHaveLength(CLASES.length)
  })

  it('un apunte se tacha, se recupera y se borra', async () => {
    const cliente = await demoSembrada()
    await guardarApunte({ familyId: 'f1', datos: { clase: 'recado', texto: 'Pilas', dia: dentroDe(0) }, cliente })
    const [{ id }] = await filas(cliente)
    expect((await tacharApunte({ id, hechoAt: new Date().toISOString(), cliente })).error).toBeNull()
    expect((await filas(cliente))[0].hecho_at).toBeTruthy()
    expect((await tacharApunte({ id, hechoAt: null, cliente })).error).toBeNull()
    expect((await filas(cliente))[0].hecho_at).toBeNull()
    await quitarDeAgenda({ id, cliente })
    expect(await filas(cliente)).toHaveLength(0)
  })

  it('cambiar una nota de hace meses no obliga a moverla de día', async () => {
    const cliente = await demoSembrada()
    const vieja = apunte('n1', 'nota', { family_id: 'f1', dia: dentroDe(-90) })
    const r = await guardarApunte({ familyId: 'f1', anterior: vieja, datos: { clase: 'nota', texto: 'Otra cosa', dia: vieja.dia }, cliente })
    expect(r.error).toBeNull()
  })

  it('sin texto, sin clase o demasiado largo se dice con palabras', async () => {
    const cliente = await demoSembrada()
    const con = (datos) => guardarApunte({ familyId: 'f1', datos: { clase: 'nota', dia: dentroDe(0), ...datos }, cliente })
    expect((await con({ texto: '  ' })).mensaje).toBe('Falta escribir qué.')
    expect((await con({ texto: 'x', clase: 'multa' })).mensaje).toContain('Falta decir qué es')
    expect((await con({ texto: 'x'.repeat(TEXTO_DE_NOTA + 1) })).mensaje).toContain(String(TEXTO_DE_NOTA))
    expect(await filas(cliente)).toHaveLength(0)
  })

  it('una cita no se puede tachar, ni colar una clase inventada', async () => {
    const cliente = await demoSembrada()
    await guardarApunte({ familyId: 'f1', datos: { clase: 'cita', texto: 'Dentista', dia: dentroDe(1) }, cliente })
    const [{ id }] = await filas(cliente)
    expect((await tacharApunte({ id, hechoAt: new Date().toISOString(), cliente })).error.message).toContain('agenda_hecho_con_clase')
    const { error } = await cliente.from('agenda').insert([{ family_id: 'f1', titulo: 'x', dia: dentroDe(1), clase: 'multa' }])
    expect(error.message).toContain('agenda_clase_check')
  })
})
