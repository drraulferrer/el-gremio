import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { configurarZona } from '../src/lib/supabase'
import { crearClienteDemo } from '../src/lib/fakeBackend'
import { fechaDeClave } from '../src/lib/calendario'
import {
  CLAVE_NEVERA,
  esNevera,
  ponerNevera,
  quitarNevera,
  columnasDelDia,
  esMarcable,
  preguntaDe,
  conMarcasPuestas,
  soltarLlegadas,
  esRebote,
  REBOTE_MS,
  quienesApuntan,
  minutosEnZona,
  textoReloj,
  dondeVaAhora
} from '../src/lib/nevera'
import { marcarEnNevera, deshacerEnNevera } from '../src/lib/accionesNevera'
import { olvidarTodo } from '../src/lib/gremios'

// ------------------------------------------------------------------
// La tablet de la nevera (docs/CALENDARIO.md, «El modo nevera»).
//
// Lo que no puede salir mal:
//
//  · la marca es del aparato y de UN gremio, y un almacén que lanza no
//    rompe nada;
//  · un evento de todos sale una vez, arriba, y no en cada columna;
//  · solo se marca hoy, solo misiones, y nunca lo pendiente de validar;
//  · lo marcado queda aprobado en el acto y con `canal = 'nevera'`; en la
//    columna de una mascota, con quién lo hizo.
// ------------------------------------------------------------------

function almacen() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k)
  }
}

const roto = {
  getItem: () => { throw new Error('privado') },
  setItem: () => { throw new Error('privado') },
  removeItem: () => { throw new Error('privado') }
}

describe('la marca del aparato', () => {
  it('es de un gremio: en otro, la tablet es normal', () => {
    const a = almacen()
    expect(esNevera('f1', a)).toBe(false)
    expect(ponerNevera('f1', a)).toBe(true)
    expect(esNevera('f1', a)).toBe(true)
    expect(esNevera('f2', a)).toBe(false)
    quitarNevera(a)
    expect(a.getItem(CLAVE_NEVERA)).toBeNull()
  })

  it('un almacén que lanza deja la tablet normal y no rompe', () => {
    expect(ponerNevera('f1', roto)).toBe(false)
    expect(esNevera('f1', roto)).toBe(false)
    expect(() => quitarNevera(roto)).not.toThrow()
  })

  it('cerrar sesión se lleva la marca, y solo lo suyo', () => {
    // gremios.js escribe la clave a mano para no importar el calendario:
    // si alguien la cambia aquí, que este test lo diga.
    expect(CLAVE_NEVERA).toBe('gremio_nevera')
    const m = new Map([[CLAVE_NEVERA, 'f1'], ['gremio_sonido', '1']])
    const a = {
      get length() { return m.size },
      key: (i) => [...m.keys()][i] ?? null,
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k)
    }
    olvidarTodo(a)
    expect(esNevera('f1', a)).toBe(false)
    expect(a.getItem('gremio_sonido')).toBe('1')
  })

  it('sin gremio no hay nevera', () => {
    expect(esNevera(null, almacen())).toBe(false)
    expect(ponerNevera(null, almacen())).toBe(false)
  })
})

describe('el día en columnas', () => {
  beforeEach(() => configurarZona('Europe/Madrid'))
  afterEach(() => configurarZona(null))

  const MIERCOLES = fechaDeClave('2026-12-2')
  const junior = { id: 'j', role: 'junior', name: 'Junior' }
  const adulto = { id: 'a', role: 'adulto', name: 'Adulto' }
  const retos = [
    { id: 'cama', title: 'Cama', frequency: 'diario', active: true, profile_id: 'j', hora: '08:00:00' },
    { id: 'bano', title: 'Baño', frequency: 'semanal', active: true, profile_id: 'j', hora: null }
  ]
  const agenda = [
    { id: 'cumple', titulo: 'Cumple', dia: '2026-12-02', repite: 'no', participantes: null, hora: null },
    { id: 'nata', titulo: 'Natación', dia: '2026-12-02', repite: 'no', participantes: ['j'], hora: '17:30:00' }
  ]

  it('un evento de todos va una vez arriba; uno con participantes, en su columna', () => {
    const { comunes, columnas } = columnasDelDia({ perfiles: [adulto, junior], challenges: retos, agenda, fecha: MIERCOLES })
    expect(comunes.map((i) => i.evento.id)).toEqual(['cumple'])
    const [delAdulto, delJunior] = columnas
    expect(delAdulto.perfil.id).toBe('a')
    expect(delAdulto.items).toHaveLength(0)
    expect(delJunior.items.map((i) => i.clave)).toEqual(['mision:cama:j', 'evento:nata'])
    expect(delJunior.cuandoSea.map((i) => i.reto.id)).toEqual(['bano'])
  })
})

describe('qué se marca', () => {
  const hoy = new Date()
  const mision = { tipo: 'mision', reto: { id: 'c', active: true }, estado: null }

  it('una misión de hoy sin hacer, sí', () => {
    expect(esMarcable(mision, hoy, hoy)).toBe(true)
  })

  it('ni otro día, ni un evento, ni lo hecho, ni lo pendiente de validar', () => {
    const manana = new Date(hoy.getTime() + 86400000)
    expect(esMarcable(mision, manana, hoy)).toBe(false)
    expect(esMarcable({ tipo: 'evento', estado: null }, hoy, hoy)).toBe(false)
    expect(esMarcable({ ...mision, estado: 'aprobada' }, hoy, hoy)).toBe(false)
    expect(esMarcable({ ...mision, estado: 'pendiente' }, hoy, hoy)).toBe(false)
  })

  it('una en pausa solo si un adulto la colocó ese día', () => {
    const pausada = { ...mision, reto: { id: 'c', active: false } }
    expect(esMarcable(pausada, hoy, hoy)).toBe(false)
    expect(esMarcable({ ...pausada, colocada: true }, hoy, hoy)).toBe(true)
  })

  it('a una persona se le pregunta si fue ella; a una mascota, quién', () => {
    expect(preguntaDe({ role: 'junior' })).toBe('tu')
    expect(preguntaDe({ role: 'mascota' })).toBe('quien')
    const todos = [{ id: 'a', role: 'adulto' }, { id: 'm', role: 'mascota' }, { id: 'p', role: 'peque' }]
    expect(quienesApuntan(todos).map((p) => p.id)).toEqual(['a', 'p'])
  })
})

describe('el doble toque', () => {
  it('no marca la tarea que sube debajo del dedo, y después se puede seguir', () => {
    expect(esRebote(1_000_300, 1_000_000)).toBe(true)
    expect(esRebote(1_000_000 + REBOTE_MS, 1_000_000)).toBe(false)
    expect(esRebote(1_000_000, 0)).toBe(false)
  })

  it('si el reloj del aparato retrocede, no se queda sorda', () => {
    expect(esRebote(1_000, 1_000_000)).toBe(false)
  })
})

describe('las marcas puestas aquí', () => {
  const puesta = (id) => new Map([['mision:cama:leo', { id, challenge_id: 'cama', profile_id: 'leo', status: 'aprobado' }]])

  it('cuentan mientras la base no las devuelve, y después mandan los datos', () => {
    expect(conMarcasPuestas([{ id: 'c1' }], puesta('puesta:x')).map((c) => c.id)).toEqual(['puesta:x', 'c1'])
    const llegada = [{ id: 'c2' }, { id: 'c1' }]
    expect(conMarcasPuestas(llegada, puesta('c2'))).toBe(llegada)
  })

  it('una que ya llegó se suelta: si un adulto la deshace, no vuelve a salir hecha', () => {
    const quedan = soltarLlegadas(puesta('c2'), [{ id: 'c2' }])
    expect(quedan.size).toBe(0)
    expect(conMarcasPuestas([], quedan)).toEqual([])
    const viva = puesta('puesta:x')
    expect(soltarLlegadas(viva, [])).toBe(viva)
  })
})

describe('la hora', () => {
  it('se lee en la zona del gremio, no en la del aparato', () => {
    const instante = new Date('2026-12-02T08:05:00Z')
    expect(minutosEnZona(instante, 'Europe/Madrid')).toBe(9 * 60 + 5)
    expect(minutosEnZona(instante, 'America/New_York')).toBe(3 * 60 + 5)
    expect(textoReloj(9 * 60 + 5)).toBe('9:05')
  })

  it('una zona que no existe cae a la del aparato sin lanzar', () => {
    expect(() => minutosEnZona(new Date(), 'Marte/Olympus')).not.toThrow()
  })

  it('la línea de ahora va tras lo sin hora y lo ya empezado', () => {
    const items = [{ minutos: null }, { minutos: 480 }, { minutos: 600 }, { minutos: 1050 }]
    expect(dondeVaAhora(items, 300)).toBe(1)
    expect(dondeVaAhora(items, 610)).toBe(3)
    expect(dondeVaAhora(items, 1200)).toBe(4)
    expect(dondeVaAhora([], 600)).toBe(0)
  })
})

describe('marcar en la demo', () => {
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
      { id: 'j1', family_id: 'f1', name: 'Junior', role: 'junior', species: null },
      { id: 'm1', family_id: 'f1', name: 'Perro', role: 'mascota', species: 'perro' }
    ])
    await cliente.from('challenges').insert([
      { id: 'cama', family_id: 'f1', profile_id: 'j1', title: 'Cama', xp: 10, coins: 3 },
      { id: 'paseo', family_id: 'f1', profile_id: 'm1', title: 'Paseo', xp: 20, coins: 4 }
    ])
    return cliente
  }

  const familia = { id: 'f1' }
  const leer = async (cliente, tabla) => (await cliente.from(tabla).select('*')).data

  it('cuenta en el acto, con su canal, y suma al perfil', async () => {
    const cliente = await demo()
    const reto = { id: 'cama', xp: 10, coins: 3 }
    const r = await marcarEnNevera({ family: familia, perfil: { id: 'j1', role: 'junior' }, reto, cliente })
    expect(r.ok).toBe(true)
    const [c] = await leer(cliente, 'completions')
    expect(c).toMatchObject({ id: r.id, status: 'aprobado', canal: 'nevera', profile_id: 'j1', xp: 10 })
    expect(c.registrado_por).toBeUndefined()
    const junior = (await leer(cliente, 'profiles')).find((p) => p.id === 'j1')
    expect(junior).toMatchObject({ xp: 10, coins: 3 })
  })

  it('en la columna de la mascota hace falta quién, y se guarda', async () => {
    const cliente = await demo()
    const reto = { id: 'paseo', xp: 20, coins: 4 }
    const perro = { id: 'm1', role: 'mascota' }

    const sinQuien = await marcarEnNevera({ family: familia, perfil: perro, reto, cliente })
    expect(sinQuien.mensaje).toBe('Falta decir quién lo ha hecho.')
    expect(await leer(cliente, 'completions')).toHaveLength(0)

    const r = await marcarEnNevera({ family: familia, perfil: perro, reto, quien: { id: 'a1' }, cliente })
    expect(r.ok).toBe(true)
    const [c] = await leer(cliente, 'completions')
    expect(c).toMatchObject({ profile_id: 'm1', registrado_por: 'a1', canal: 'nevera', status: 'aprobado' })
  })

  it('deshacer borra la marca y devuelve lo sumado', async () => {
    const cliente = await demo()
    const reto = { id: 'cama', xp: 10, coins: 3 }
    const { id } = await marcarEnNevera({ family: familia, perfil: { id: 'j1', role: 'junior' }, reto, cliente })
    expect((await deshacerEnNevera({ id, cliente })).ok).toBe(true)
    expect(await leer(cliente, 'completions')).toHaveLength(0)
    expect((await leer(cliente, 'profiles')).find((p) => p.id === 'j1')).toMatchObject({ xp: 0, coins: 0 })
    expect((await deshacerEnNevera({ id, cliente })).mensaje).toBe('Esa marca ya no está.')
  })
})
