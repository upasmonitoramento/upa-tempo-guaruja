const test = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcrypt')
const User = require('../models/User')
const Attempt = require('../models/AuthAttempt')
const persistentLimit = require('../middlewares/persistentAuthLimit')
const authRouter = require('./auth')
const adminRouter = require('./admin')

const id = '692000000000000000000001'
const otherId = '692000000000000000000002'

async function listen(app, t) {
    const server = app.listen(0, '127.0.0.1')
    await new Promise(resolve => server.once('listening', resolve))
    t.after(() => new Promise(resolve => server.close(resolve)))
    return 'http://127.0.0.1:' + server.address().port
}

function ephemeralSecret(t) {
    const original = process.env.JWT_SECRET
    process.env.JWT_SECRET = 'only-for-local-auth-hardening-tests'
    t.after(() => { if (original === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = original })
}

test('limite persistente combina IP e email, resiste a nova instância, expira sem depender do TTL e falha fechado', async t => {
    ephemeralSecret(t)
    const rows = new Map(), subjects = [], now = Math.floor(Date.now() / 900000) * 900000 + 1000
    let currentTime = now, fail = false, race = true
    t.mock.method(Date, 'now', () => currentTime)
    t.mock.method(Attempt.collection, 'createIndex', async (keys, options) => {
        assert.deepEqual(keys, { expiresAt: 1 })
        assert.equal(options.expireAfterSeconds, 0)
    })
    t.mock.method(Attempt, 'findOneAndUpdate', async (query, update, options) => {
        if (fail) throw new Error('private-provider-detail')
        assert.match(query._id, /^[a-f\d]{64}$/)
        assert.ok(!query._id.includes('@') && !query._id.includes('192.0.2'))
        subjects.push(query._id)
        if (race && options.upsert) { race = false; rows.set(query._id, { attempts: 0 }); throw Object.assign(new Error('race'), { code: 11000 }) }
        const row = rows.get(query._id) || { attempts: 0 }
        row.attempts += update.$inc.attempts
        if (update.$setOnInsert) row.expiresAt = update.$setOnInsert.expiresAt
        rows.set(query._id, row)
        return row
    })
    const policy = { ipLimit: 10, emailLimit: 2 }
    const first = persistentLimit('test-login', policy), second = persistentLimit('test-login', policy)
    async function call(guard, email = 'admin@example.test', ip = '192.0.2.1') {
        let status = 200, continued = false, body, retry
        await guard({ ip, body: { email } }, {
            set(name, value) { if (name === 'Retry-After') retry = value },
            status(value) { status = value; return this }, json(value) { body = value }
        }, () => { continued = true })
        return { status, continued, body, retry }
    }
    assert.equal((await call(first)).continued, true)
    assert.equal((await call(second, ' ADMIN@EXAMPLE.TEST ', '192.0.2.2')).continued, true)
    const blocked = await call(second, 'admin@example.test', '192.0.2.3')
    assert.equal(blocked.status, 429, 'Changing IP must not reset the account window')
    assert.equal(blocked.continued, false)
    assert.ok(Number(blocked.retry) > 0)
    currentTime += 900000
    assert.equal((await call(first)).continued, true, 'Old TTL rows may remain without extending the block')
    const before = subjects.length
    fail = true
    const unavailable = await call(first)
    assert.equal(unavailable.status, 503)
    assert.equal(unavailable.continued, false)
    assert.ok(!JSON.stringify(unavailable.body).includes('private-provider-detail'))
    delete process.env.JWT_SECRET
    assert.equal((await call(first)).status, 503)
    assert.equal(subjects.length, before)
})

test('cadastro e perfil ignoram admin/id injetados; URL e JWT adulterados não concedem administração', async t => {
    ephemeralSecret(t)
    t.mock.method(Attempt.collection, 'createIndex', async () => 'auth_attempt_expiry')
    t.mock.method(Attempt, 'findOneAndUpdate', async () => ({ attempts: 1 }))
    let phase = 'registration', saved
    t.mock.method(User.prototype, 'save', async function () { saved = this; return this })
    const passwordHash = await bcrypt.hash('safe-local-password', 10)
    const current = new User({ _id: id, nome: 'QA', email: 'qa@example.test', cpf: '11144477735', senha: passwordHash, tipo: 'usuario', status: 'ativo', sessionVersion: 0 })
    t.mock.method(User, 'findOne', () => phase === 'registration' ? null : { select: async () => current })
    const readIds = []
    t.mock.method(User, 'findById', value => { readIds.push(String(value)); return { select: async () => current } })
    const app = express(); app.use(express.json()); app.use('/auth', authRouter); app.use('/admin', adminRouter)
    const origin = await listen(app, t)
    const post = (path, body, token) => fetch(origin + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) }, body: JSON.stringify(body) })
    const registration = await post('/auth/register', { nome: 'QA', email: 'qa@example.test', cpf: '11144477735', senha: 'safe-local-password', tipo: 'admin', status: 'ativo', _id: '6a1b0014d6afea9736eb1925', sessionVersion: 100 })
    assert.equal(registration.status, 200)
    assert.equal(saved.tipo, 'usuario')
    assert.notEqual(String(saved._id), '6a1b0014d6afea9736eb1925')
    assert.equal(saved.sessionVersion, 0)
    assert.equal(await bcrypt.compare('safe-local-password', saved.senha), true)
    assert.equal((await post('/auth/register', { nome: 'QA', email: { $ne: null }, cpf: '11144477735', senha: 'safe-local-password' })).status, 400)
    phase = 'login'
    const invalid = await post('/auth/login', { email: 'qa@example.test', senha: 'wrong' })
    assert.equal(invalid.status, 400)
    const login = await post('/auth/login', { email: 'qa@example.test', senha: 'safe-local-password' })
    assert.equal(login.status, 200)
    const session = await login.json()
    assert.equal(session.user.tipo, 'usuario')
    assert.equal(session.user.senha, undefined)
    assert.equal(session.user.sessionVersion, undefined)
    const claimedAdmin = jwt.sign({ id, tipo: 'admin' }, process.env.JWT_SECRET)
    for (const path of ['/admin/usuarios', '/admin/usuarios/' + otherId, '/admin/logs']) {
        assert.equal((await fetch(origin + path)).status, 401)
        assert.equal((await fetch(origin + path, { headers: { Authorization: claimedAdmin } })).status, 403)
    }
    assert.ok(!readIds.includes(otherId), 'Forbidden requests must not read another user')
    const forged = jwt.sign({ id: '6a1b0014d6afea9736eb1925', tipo: 'admin' }, 'different-key')
    assert.equal((await fetch(origin + '/admin/usuarios', { headers: { Authorization: forged } })).status, 401)
    const profile = await fetch(origin + '/auth/perfil', { headers: { Authorization: session.token } })
    assert.equal(profile.status, 200)
    const view = await profile.json()
    assert.equal(view.senha, undefined)
    assert.equal(view.sessionVersion, undefined)
    assert.equal(view._id, id)
    const serialized = JSON.parse(JSON.stringify(current))
    assert.equal(serialized.senha, undefined, 'Admin mutation responses must not expose password hashes')
    assert.equal(serialized.sessionVersion, undefined)
    t.mock.method(User, 'updateOne', async (query, update) => {
        assert.deepEqual(query, { _id: id })
        assert.deepEqual(update, { $inc: { sessionVersion: 1 } })
        current.sessionVersion += 1
        return { matchedCount: 1 }
    })
    assert.equal((await post('/auth/sair', {}, session.token)).status, 204)
    assert.equal((await fetch(origin + '/auth/perfil', { headers: { Authorization: session.token } })).status, 401, 'A copied token cannot be reused after logout')
    assert.equal((await post('/auth/sair', {})).status, 401)
})

test('busca administrativa é literal e limitada; erros internos não são publicados', async t => {
    ephemeralSecret(t)
    t.mock.method(User, 'findById', () => ({ select: async () => ({ tipo: 'admin', status: 'ativo', sessionVersion: 0 }) }))
    const queries = []
    let fail = false
    t.mock.method(User, 'find', query => {
        if (fail) throw new Error('mongodb://private-connection-example')
        queries.push(query)
        return { select() { return this }, sort: async () => [] }
    })
    const app = express(); app.use(express.json(), adminRouter)
    const origin = await listen(app, t)
    const token = jwt.sign({ id, tipo: 'admin' }, process.env.JWT_SECRET)
    const call = path => fetch(origin + path, { headers: { Authorization: token } })
    assert.equal((await call('/usuarios?busca=' + encodeURIComponent('(a+)+$'))).status, 200)
    assert.equal(queries[0].$or[0].nome.$regex, '\\(a\\+\\)\\+\\$')
    assert.equal(queries[0].$or.length, 2, 'A search without document digits must not match every CPF')
    assert.equal((await call('/usuarios?busca=' + 'a'.repeat(161))).status, 400)
    assert.equal((await call('/usuarios?busca[$ne]=a')).status, 200, 'Simple query parser treats the operator as an unused key')
    assert.equal((await call('/usuarios/not-a-database-id')).status, 400)
    fail = true
    const error = await call('/usuarios')
    assert.equal(error.status, 500)
    assert.ok(!JSON.stringify(await error.json()).includes('mongodb:'))
})
