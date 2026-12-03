const test = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const router = require('./ajuda')

test('ajuda exige sessão administradora atual e não concede acesso por papel antigo do token', async t => {
    const oldSecret = process.env.JWT_SECRET
    process.env.JWT_SECRET = 'admin-help-test-only-secret'
    t.after(() => { if (oldSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = oldSecret })
    let current = { tipo: 'funcionario', status: 'ativo', sessionVersion: 0 }
    t.mock.method(User, 'findById', () => ({ select: async () => current }))
    const app = express(); app.use('/admin/ajuda', router)
    const server = app.listen(0, '127.0.0.1')
    await new Promise(resolve => server.once('listening', resolve))
    t.after(() => new Promise(resolve => server.close(resolve)))
    const url = 'http://127.0.0.1:' + server.address().port + '/admin/ajuda'
    const token = payload => jwt.sign(payload, process.env.JWT_SECRET)
    const call = value => fetch(url, { headers: value ? { Authorization: value } : {} })
    const claimedAdmin = token({ id: '692000000000000000000001', tipo: 'admin', sessionVersion: 0 })
    assert.equal((await call()).status, 401)
    assert.equal((await call('invalid')).status, 401)
    assert.equal((await call(claimedAdmin)).status, 403)
    current = { ...current, tipo: 'admin' }
    const response = await call(claimedAdmin)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const help = await response.json()
    assert.ok(help.articles.length >= 10)
    assert.equal(new Set(help.articles.map(article => article.id)).size, help.articles.length)
    for (const article of help.articles) {
        assert.ok(article.title && article.category && article.summary)
        assert.ok(Array.isArray(article.steps) && article.steps.length >= 3)
    }
    assert.ok(help.articles.some(article => article.id === 'cortesia'))
    assert.ok(help.articles.some(article => article.id === 'privacidade-solicitacao'))
    current.status = 'banido'
    assert.equal((await call(claimedAdmin)).status, 403)
    current = { tipo: 'admin', status: 'ativo', sessionVersion: 1 }
    assert.equal((await call(claimedAdmin)).status, 401)
    assert.equal((await call(token({ id: '692000000000000000000001', aud: 'conecta-partner' }))).status, 401)
    current = null
    assert.equal((await call(claimedAdmin)).status, 401)
})
