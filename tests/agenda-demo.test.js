import { describe, it, expect, beforeEach } from 'vitest'
import { crearClienteDemo } from '../src/lib/fakeBackend'

// ------------------------------------------------------------------
// La agenda en la demo: rechaza lo mismo que la base (migración 063).
//
// La trampa que este proyecto lleva persiguiendo desde el principio es
// probar en una demo más permisiva que producción y publicar otra cosa.
// Aquí se comprueban, en el espejo, las reglas que la base pone en
// `agenda`: misión O evento, el rango de fechas, una vez por día, y las
// formas que no tienen sentido.
// ------------------------------------------------------------------

beforeEach(() => {
  const memoria = new Map()
  globalThis.localStorage = {
    getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
    setItem: (k, v) => memoria.set(k, String(v)),
    removeItem: (k) => memoria.delete(k)
  }
})

// Fechas relativas a hoy: el rango se mide desde el día en que corre.
const dentroDe = (n) => {
  const d = new Date(Date.now() + n * 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function demoSembrada() {
  const demo = crearClienteDemo()
  await demo.from('families').insert([{ id: 'f1', name: 'Prueba' }])
  await demo.from('profiles').insert([{ id: 'j1', family_id: 'f1', name: 'Junior', role: 'junior', species: null }])
  await demo.from('challenges').insert([{ id: 'ch1', family_id: 'f1', profile_id: 'j1', title: 'Baño', frequency: 'semanal' }])
  return demo
}

const colocacion = (extra = {}) => ({ family_id: 'f1', challenge_id: 'ch1', profile_id: 'j1', dia: dentroDe(3), ...extra })
const evento = (extra = {}) => ({ family_id: 'f1', titulo: 'Dentista', dia: dentroDe(3), ...extra })

describe('lo que la demo acepta', () => {
  it('una misión colocada, con su repetición por defecto', async () => {
    const demo = await demoSembrada()
    const { error } = await demo.from('agenda').insert([colocacion({ hora: '11:00' })])
    expect(error).toBeNull()
    const { data } = await demo.from('agenda').select('*')
    expect(data[0].repite).toBe('no')
  })

  it('un evento semanal con sus días', async () => {
    const demo = await demoSembrada()
    const { error } = await demo.from('agenda').insert([evento({ hora: '17:30', minutos: 60, repite: 'semanal', dias: [2, 4] })])
    expect(error).toBeNull()
  })

  it('editar un evento sin moverle el día no vuelve a mirar el rango', async () => {
    const demo = await demoSembrada()
    await demo.from('agenda').insert([evento({ id: 'e1' })])
    const { error } = await demo.from('agenda').update({ titulo: 'Dentista de la peque' }).eq('id', 'e1')
    expect(error).toBeNull()
  })
})

describe('lo que la demo rechaza, como la base', () => {
  it('una fila que es misión y evento a la vez', async () => {
    const demo = await demoSembrada()
    const { error } = await demo.from('agenda').insert([colocacion({ titulo: 'Las dos cosas' })])
    expect(error?.message).toContain('agenda_mision_o_evento')
  })

  it('un evento sin título', async () => {
    const demo = await demoSembrada()
    const { error } = await demo.from('agenda').insert([{ family_id: 'f1', dia: dentroDe(3) }])
    expect(error?.message).toContain('agenda_mision_o_evento')
  })

  it('una misión colocada que se repite', async () => {
    const demo = await demoSembrada()
    const { error } = await demo.from('agenda').insert([colocacion({ repite: 'semanal' })])
    expect(error?.message).toContain('agenda_mision_o_evento')
  })

  it('más de una semana atrás o más de 400 días adelante', async () => {
    const demo = await demoSembrada()
    const atras = await demo.from('agenda').insert([evento({ dia: dentroDe(-9) })])
    const adelante = await demo.from('agenda').insert([evento({ dia: dentroDe(402) })])
    expect(atras.error?.message).toContain('agenda_fuera_de_rango')
    expect(adelante.error?.message).toContain('agenda_fuera_de_rango')
  })

  it('mover un evento fuera de rango', async () => {
    const demo = await demoSembrada()
    await demo.from('agenda').insert([evento({ id: 'e1' })])
    const { error } = await demo.from('agenda').update({ dia: dentroDe(500) }).eq('id', 'e1')
    expect(error?.message).toContain('agenda_fuera_de_rango')
  })

  it('la misma misión a la misma persona el mismo día, dos veces', async () => {
    const demo = await demoSembrada()
    await demo.from('agenda').insert([colocacion()])
    const { error } = await demo.from('agenda').insert([colocacion({ hora: '18:00' })])
    expect(error?.message).toContain('agenda_mision_una_vez')
  })

  it('una duración sin hora', async () => {
    const demo = await demoSembrada()
    const { error } = await demo.from('agenda').insert([evento({ minutos: 60 })])
    expect(error?.message).toContain('agenda_minutos_con_hora')
  })

  it('días de la semana en algo que no se repite cada semana', async () => {
    const demo = await demoSembrada()
    const { error } = await demo.from('agenda').insert([evento({ dias: [2] })])
    expect(error?.message).toContain('agenda_dias_solo_semanal')
  })

  it('un «hasta» antes de empezar', async () => {
    const demo = await demoSembrada()
    const { error } = await demo.from('agenda').insert([evento({ repite: 'semanal', hasta: dentroDe(1) })])
    expect(error?.message).toContain('agenda_hasta_tras_dia')
  })

  it('y lo rechazado no se guarda a medias', async () => {
    const demo = await demoSembrada()
    await demo.from('agenda').insert([evento(), colocacion({ titulo: 'mal' })])
    const { data } = await demo.from('agenda').select('*')
    expect(data).toHaveLength(0)
  })
})
