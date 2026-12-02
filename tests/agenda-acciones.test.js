import { describe, it, expect, beforeEach } from 'vitest'
import { crearClienteDemo } from '../src/lib/fakeBackend'
import {
  filaDeEvento,
  filaDeColocacion,
  guardarEvento,
  colocarMision,
  quitarDeAgenda,
  ponerHoraHabitual
} from '../src/lib/accionesAgenda'

// ------------------------------------------------------------------
// Lo que viaja a la base desde los formularios del calendario.
//
// Las trampas que se comprueban:
//
//  · «sin hora» es null, no medianoche; y una duración sin hora no viaja;
//  · los días de la semana solo van en un evento semanal;
//  · editar un evento antiguo sin moverle el día se puede, igual que en
//    la base; moverlo fuera de rango, no.
// ------------------------------------------------------------------

beforeEach(() => {
  const memoria = new Map()
  globalThis.localStorage = {
    getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
    setItem: (k, v) => memoria.set(k, String(v)),
    removeItem: (k) => memoria.delete(k)
  }
})

const dentroDe = (n) => {
  const d = new Date(Date.now() + n * 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function demoSembrada() {
  const cliente = crearClienteDemo()
  await cliente.from('families').insert([{ id: 'f1', name: 'Prueba' }])
  await cliente.from('profiles').insert([{ id: 'j1', family_id: 'f1', name: 'Junior', role: 'junior', species: null }])
  await cliente.from('challenges').insert([{ id: 'ch1', family_id: 'f1', profile_id: 'j1', title: 'Baño', frequency: 'semanal' }])
  return cliente
}

const filas = async (cliente) => (await cliente.from('agenda').select('*')).data

describe('la fila de un evento', () => {
  it('sin hora es null, y la duración sin hora no viaja', () => {
    const f = filaDeEvento({ titulo: ' Cumple ', dia: '2026-12-20', hora: '', minutos: 60 })
    expect(f.hora).toBeNull()
    expect(f.minutos).toBeNull()
    expect(f.titulo).toBe('Cumple')
  })

  it('la hora va con ceros y la duración como número', () => {
    const f = filaDeEvento({ titulo: 'Natación', dia: '2026-12-20', hora: '7:05', minutos: '45' })
    expect(f.hora).toBe('07:05')
    expect(f.minutos).toBe(45)
  })

  it('los días solo en lo semanal, ordenados y sin repetir', () => {
    expect(filaDeEvento({ titulo: 'x', dia: '2026-12-20', repite: 'semanal', dias: [4, 2, 4] }).dias).toEqual([2, 4])
    expect(filaDeEvento({ titulo: 'x', dia: '2026-12-20', repite: 'no', dias: [2] }).dias).toBeNull()
  })

  it('sin participantes es todo el gremio', () => {
    expect(filaDeEvento({ titulo: 'x', dia: '2026-12-20', participantes: [] }).participantes).toBeNull()
  })

  it('el «hasta» solo en lo que se repite', () => {
    expect(filaDeEvento({ titulo: 'x', dia: '2026-12-20', hasta: '2027-01-01' }).hasta).toBeNull()
    expect(filaDeEvento({ titulo: 'x', dia: '2026-12-20', repite: 'semanal', hasta: '2027-01-01' }).hasta).toBe('2027-01-01')
  })

  it('una colocación sin hora va sin hora', () => {
    expect(filaDeColocacion({ challenge_id: 'c', profile_id: 'p', dia: '2026-12-20', hora: '' }).hora).toBeNull()
  })
})

describe('guardar en la demo', () => {
  it('crea un evento con su gremio y su autor', async () => {
    const cliente = await demoSembrada()
    const r = await guardarEvento({ familyId: 'f1', autorId: 'j1', datos: { titulo: 'Dentista', dia: dentroDe(3), hora: '17:30' }, cliente })
    expect(r.error).toBeNull()
    const [f] = await filas(cliente)
    expect(f).toMatchObject({ family_id: 'f1', created_by: 'j1', titulo: 'Dentista', hora: '17:30', repite: 'no' })
  })

  it('no manda a la base lo que el formulario ya sabe que está mal', async () => {
    const cliente = await demoSembrada()
    const r = await guardarEvento({ familyId: 'f1', datos: { titulo: '', dia: dentroDe(3) }, cliente })
    expect(r.mensaje).toBe('El evento necesita un título.')
    expect(await filas(cliente)).toHaveLength(0)
  })

  it('el formulario deja editar un evento viejo sin moverle el día', async () => {
    const cliente = await demoSembrada()
    // Una fila de hace un mes, como la dejaría un evento semanal antiguo.
    const viejo = { id: 'e1', family_id: 'f1', titulo: 'Natación', dia: dentroDe(-30), repite: 'semanal' }
    const r = await guardarEvento({ familyId: 'f1', anterior: viejo, datos: { ...viejo, titulo: 'Natación y waterpolo' }, cliente })
    expect(r.error).toBeNull()
  })

  it('pero no lo mueve fuera de rango', async () => {
    const cliente = await demoSembrada()
    const viejo = { id: 'e1', family_id: 'f1', titulo: 'Natación', dia: dentroDe(-30), repite: 'semanal' }
    const r = await guardarEvento({ familyId: 'f1', anterior: viejo, datos: { ...viejo, dia: dentroDe(-20) }, cliente })
    expect(r.mensaje).toContain('días atrás')
  })

  it('coloca una misión, la mueve y la quita', async () => {
    const cliente = await demoSembrada()
    await colocarMision({ familyId: 'f1', datos: { challenge_id: 'ch1', profile_id: 'j1', dia: dentroDe(2), hora: '11:00' }, cliente })
    const [f] = await filas(cliente)
    expect(f.hora).toBe('11:00')

    const r = await colocarMision({ familyId: 'f1', anterior: f, datos: { ...f, dia: dentroDe(4), hora: '' }, cliente })
    expect(r.error).toBeNull()
    const [movida] = await filas(cliente)
    expect(movida.dia).toBe(dentroDe(4))
    expect(movida.hora).toBeNull()

    await quitarDeAgenda({ id: f.id, cliente })
    expect(await filas(cliente)).toHaveLength(0)
  })

  it('la misma misión dos veces el mismo día se dice con palabras', async () => {
    const cliente = await demoSembrada()
    const datos = { challenge_id: 'ch1', profile_id: 'j1', dia: dentroDe(2) }
    await colocarMision({ familyId: 'f1', datos, cliente })
    const r = await colocarMision({ familyId: 'f1', datos, cliente })
    expect(r.mensaje).toBe('Esa misión ya está colocada ese día para esa persona.')
  })

  it('la hora habitual de una misión se pone y se quita', async () => {
    const cliente = await demoSembrada()
    await ponerHoraHabitual({ retoId: 'ch1', hora: '8:00', cliente })
    expect((await cliente.from('challenges').select('*')).data[0].hora).toBe('08:00')
    await ponerHoraHabitual({ retoId: 'ch1', hora: '', cliente })
    expect((await cliente.from('challenges').select('*')).data[0].hora).toBeNull()
    expect((await ponerHoraHabitual({ retoId: 'ch1', hora: '25:00', cliente })).mensaje).toBe('Esa hora no existe.')
  })
})
