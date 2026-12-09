const test = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const jwt = require('jsonwebtoken')
const Atendimento = require('../models/atendimento')
const User = require('../models/User')
const catalog = require('../services/cityCatalog')
const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value))
const userId = '692000000000000000000031'
const unitId = '692000000000000000000032'
const otherUnitId = '692000000000000000000033'
const initialWaits = [{ especialidade: 'Clínico Geral', tempo_minutos: 45 }]

test('tempos por especialidade persistem separados, aceitam zero e vazio, e mantêm valores em atualização parcial', async t => {
    const previousSecret = process.env.JWT_SECRET
    process.env.JWT_SECRET = 'specialty-waits-local-test-only'
    t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret })
    const rows = new Map([
        [unitId, { _id: unitId, cidade: 'guaruja', upa: 'UPA fictícia', endereco: 'Rua de teste', dataMode: 'manual', tempo_minutos: 45, tempo_espera: '45 min', status: 'lotado', esperaPorEspecialidade: clone(initialWaits) }],
        [otherUnitId, { _id: otherUnitId, cidade: 'santos', upa: 'UPA fictícia Santos', endereco: 'Rua de teste', dataMode: 'unavailable', esperaPorEspecialidade: clone(initialWaits) }]
    ])
    let currentRole = 'funcionario', writes = 0
    const query = value => ({ select() { return this }, sort() { return this }, lean: async () => clone(value), then(resolve, reject) { return Promise.resolve(value).then(resolve, reject) } })
    t.mock.method(User, 'findById', () => query({ _id: userId, tipo: currentRole, status: 'ativo', cidadesPermitidas: ['guaruja'], unidadesPermitidas: [unitId] }))
    t.mock.method(Atendimento, 'findById', id => query(rows.get(String(id)) || null))
    t.mock.method(Atendimento, 'find', filter => {
        const city = filter.$or ? 'guaruja' : filter.cidade
        return query([...rows.values()].filter(row => row.cidade === city))
    })
    t.mock.method(Atendimento, 'findOneAndUpdate', async (filter, update) => {
        writes++
        const row = { ...rows.get(String(filter._id)), ...clone(update.$set) }
        rows.set(String(filter._id), row)
        return clone(row)
    })
    t.mock.method(catalog, 'cityBySlug', async slug => ['guaruja', 'santos'].includes(slug) ? { slug, estado: 'published' } : null)
    const app = express(); app.use(express.json()); app.use('/atendimento', require('./atendimento'))
    const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve))
    t.after(() => new Promise(resolve => server.close(resolve)))
    const origin = 'http://127.0.0.1:' + server.address().port
    const token = jwt.sign({ id: userId, tipo: 'admin' }, process.env.JWT_SECRET)
    const put = (body, id = unitId, auth = true) => fetch(origin + '/atendimento/' + id, {
        method: 'PUT', headers: { ...(auth ? { Authorization: token } : {}), ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
        body: body instanceof FormData ? body : JSON.stringify(body)
    })
    assert.equal((await put({ esperaPorEspecialidade: [] }, unitId, false)).status, 401)
    currentRole = 'usuario'
    assert.equal((await put({ esperaPorEspecialidade: [] })).status, 403)
    currentRole = 'funcionario'
    assert.equal((await put({ esperaPorEspecialidade: [] }, otherUnitId)).status, 403)
    assert.equal(writes, 0, 'Forbidden requests must not write any wait data')

    const submitted = [
        { especialidade: ' clinica medica ', tempo_minutos: 0, status: 'admin' },
        { especialidade: 'Pediatra', tempo_minutos: 32 },
        { especialidade: 'Dentista', tempo_minutos: '' },
        { especialidade: 'Psiquiatra' }
    ]
    const response = await put({ esperaPorEspecialidade: submitted })
    assert.equal(response.status, 200)
    let unit = (await response.json()).atendimento
    const expected = [
        { especialidade: 'Clínico Geral', tempo_minutos: 0 },
        { especialidade: 'Pediatria', tempo_minutos: 32 },
        { especialidade: 'Odontologia', tempo_minutos: null },
        { especialidade: 'Psiquiatria', tempo_minutos: null }
    ]
    assert.deepEqual(unit.esperaPorEspecialidade, expected)
    assert.equal(unit.tempo_minutos, 45, 'Specialty data must not overwrite the separate general time')
    assert.equal(unit.tempo_espera, '45 min')
    assert.equal((await put({ tempo_minutos: 60 })).status, 200)
    assert.deepEqual(rows.get(unitId).esperaPorEspecialidade, expected, 'An older client must not erase specialty data')
    assert.equal((await put({ medico: 'Profissional de exemplo' })).status, 200)
    assert.deepEqual(rows.get(unitId).esperaPorEspecialidade, expected)

    const form = new FormData()
    form.append('esperaPorEspecialidade', JSON.stringify([{ especialidade: 'Ortopedista', tempo_minutos: 1440 }]))
    assert.equal((await put(form)).status, 200)
    assert.deepEqual(rows.get(unitId).esperaPorEspecialidade, [{ especialidade: 'Ortopedia', tempo_minutos: 1440 }])
    const publicUnits = await (await fetch(origin + '/atendimento?cidade=guaruja')).json()
    assert.deepEqual(publicUnits.find(row => row._id === unitId).esperaPorEspecialidade, rows.get(unitId).esperaPorEspecialidade)
    const hidden = await (await fetch(origin + '/atendimento?cidade=santos')).json()
    assert.deepEqual(hidden.find(row => row._id === otherUnitId).esperaPorEspecialidade, [], 'Unavailable data must hide old waits in public reads')
    assert.equal((await put({ dataMode: 'unavailable' })).status, 200)
    assert.deepEqual(rows.get(unitId).esperaPorEspecialidade, [])
    assert.equal(rows.get(unitId).tempo_minutos, null)
    assert.equal((await put({ esperaPorEspecialidade: [] })).status, 200)
    assert.deepEqual(rows.get(unitId).esperaPorEspecialidade, [], 'Explicit empty list clears specialty values')

    const valid = { especialidade: 'Pediatria', tempo_minutos: 15 }
    const invalid = [null, {}, 'not-json', [null], [[]], [{ especialidade: ' ' }], [{ especialidade: 'a'.repeat(121), tempo_minutos: 15 }],
        [{ ...valid, tempo_minutos: -1 }], [{ ...valid, tempo_minutos: 1441 }], [{ ...valid, tempo_minutos: 1.5 }],
        [{ ...valid, tempo_minutos: true }], [{ ...valid, tempo_minutos: '15' }], [{ ...valid, tempo_minutos: { $gt: 0 } }],
        [valid, { especialidade: ' pediatra ', tempo_minutos: 20 }],
        [{ especialidade: 'Clínico Geral', tempo_minutos: 1 }, { especialidade: 'CLINICA MEDICA', tempo_minutos: 2 }],
        [{ especialidade: 'Dentista', tempo_minutos: 1 }, { especialidade: 'Odontologia', tempo_minutos: 2 }],
        Array.from({ length: 21 }, (_, i) => ({ especialidade: 'Especialidade ' + i, tempo_minutos: 1 }))]
    for (const value of invalid) {
        const before = writes
        const result = await put({ esperaPorEspecialidade: value })
        assert.equal(result.status, 400, 'Invalid specialty list must be rejected: ' + JSON.stringify(value))
        assert.equal(writes, before, 'Reject invalid data before writing')
    }
    currentRole = 'admin'
    assert.equal((await put({ telefone: '123' })).status, 200)
    assert.deepEqual(rows.get(unitId).esperaPorEspecialidade, [], 'Structural admin update must not invent specialty values')
})

test('modelo e projeção mantêm tempos por especialidade sem IDs e ocultam informações indisponíveis', async () => {
    const value = new Atendimento({ upa: 'UPA fictícia', esperaPorEspecialidade: [{ especialidade: 'Pediatria', tempo_minutos: 0 }, { especialidade: 'Odontologia', tempo_minutos: null }] })
    await value.validate()
    const serialized = value.toObject()
    assert.ok(serialized.esperaPorEspecialidade.every(row => row._id === undefined))
    assert.equal(new Atendimento({ upa: 'UPA legado' }).esperaPorEspecialidade.length, 0)
    const invalid = new Atendimento({ upa: 'UPA fictícia', esperaPorEspecialidade: [{ especialidade: 'Pediatria', tempo_minutos: 3.5 }] })
    await assert.rejects(invalid.validate(), /minutos inteiros/)
    assert.deepEqual(catalog.unitView({ dataMode: 'unavailable', esperaPorEspecialidade: initialWaits }).esperaPorEspecialidade, [])
    assert.deepEqual(catalog.unitFields({ upa: 'UPA fictícia', endereco: 'Rua de teste', dataMode: 'unavailable', esperaPorEspecialidade: initialWaits }).esperaPorEspecialidade, [])
})
