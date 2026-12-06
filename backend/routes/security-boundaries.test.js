const test = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const Anuncio = require('../models/Anuncio')
const AreaAds = require('../models/AreaAds')
const apiError = require('../middlewares/apiError')

async function serve(t, app) {
    const server = app.listen(0, '127.0.0.1')
    await new Promise(resolve => server.once('listening', resolve))
    t.after(() => new Promise(resolve => server.close(resolve)))
    return 'http://127.0.0.1:' + server.address().port
}

test('áreas privadas rejeitam visitante e usuário comum mesmo com papel admin no token', async t => {
    const old = process.env.JWT_SECRET, oldTest = process.env.PORTAL_COMERCIAL_TESTE, oldVercel = process.env.VERCEL_ENV
    process.env.JWT_SECRET = 'security-boundary-local-only'
    process.env.PORTAL_COMERCIAL_TESTE = '1'
    delete process.env.VERCEL_ENV
    t.after(() => {
        if (old === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = old
        if (oldTest === undefined) delete process.env.PORTAL_COMERCIAL_TESTE; else process.env.PORTAL_COMERCIAL_TESTE = oldTest
        if (oldVercel === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = oldVercel
    })
    t.mock.method(User, 'findById', () => ({ select: async () => ({ tipo: 'usuario', status: 'ativo' }) }))
    const app = express()
    app.use(express.json())
    for (const [prefix, file] of [['/admin/ajuda', 'ajuda'], ['/admin/parceiros', 'partnerAdmin'], ['/admin/avisos', 'avisos'], ['/admin', 'admin'], ['/cidades', 'cidades'], ['/anuncios', 'anuncios'], ['/areas-ads', 'areasAds'], ['/patrocinadores', 'patrocinadores'], ['/atendimento', 'atendimento'], ['/comercial', 'comercial']]) app.use(prefix, require('./' + file))
    app.use(apiError)
    const origin = await serve(t, app)
    const token = jwt.sign({ id: '692000000000000000000005', tipo: 'admin' }, process.env.JWT_SECRET)
    const paths = [['GET', '/admin/usuarios'], ['GET', '/admin/ajuda'], ['GET', '/admin/parceiros/revisoes'], ['GET', '/admin/avisos'], ['GET', '/cidades/admin'], ['POST', '/cidades/admin'], ['GET', '/anuncios'], ['POST', '/anuncios'], ['GET', '/areas-ads'], ['PUT', '/areas-ads/692000000000000000000007'], ['GET', '/patrocinadores'], ['POST', '/patrocinadores'], ['POST', '/atendimento'], ['PUT', '/atendimento/692000000000000000000007'], ['GET', '/comercial/painel']]
    for (const [method, path] of paths) {
        assert.equal((await fetch(origin + path, { method })).status, 401, method + ' ' + path)
        assert.equal((await fetch(origin + path, { method, headers: { Authorization: token } })).status, 403, 'Database role must decide: ' + path)
    }
})

test('consulta pública de espaços não grava configurações ou inicializa anúncios', async t => {
    t.mock.method(require('../services/cityCatalog'), 'cityBySlug', async () => ({ estado: 'published' }))
    for (const method of ['create', 'findOne', 'updateMany']) t.mock.method(AreaAds, method, () => assert.fail('A public GET must not initialize or change advertising configuration'))
    const query = { populate() { return this }, sort: async () => [] }
    t.mock.method(AreaAds, 'find', () => query)
    const app = express(); app.use('/areas-ads', require('./areasAds'))
    const origin = await serve(t, app)
    assert.equal((await fetch(origin + '/areas-ads/publicas?cidade=guaruja')).status, 200)
    assert.equal((await fetch(origin + '/areas-ads/publicas?cidade=santos')).status, 200)
})

test('falhas internas e JSON inválido não publicam dados de diagnóstico', async t => {
    const privateDiagnostic = 'mongodb://private-user:private-password@database.example.test/private-db'
    const app = express()
    app.use(express.json({ limit: '1kb' }))
    app.post('/body', (req, res) => res.json(req.body))
    app.get('/error', () => { throw new Error(privateDiagnostic) })
    t.mock.method(Anuncio, 'find', () => { throw new Error(privateDiagnostic) })
    app.use('/anuncios', require('./anuncios'))
    app.use(apiError)
    const origin = await serve(t, app)
    for (const path of ['/error', '/anuncios/publicos']) {
        const response = await fetch(origin + path)
        assert.equal(response.status, 500)
        const text = await response.text()
        assert.equal(text.includes(privateDiagnostic), false)
        assert.equal(text.includes('stack'), false)
        assert.match(text, /Não foi possível/)
    }
    const invalid = await fetch(origin + '/body', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"private":' })
    assert.equal(invalid.status, 400)
    assert.deepEqual(await invalid.json(), { erro: 'JSON inválido.' })
    const large = await fetch(origin + '/body', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: 'x'.repeat(2048) }) })
    assert.equal(large.status, 413)
    assert.deepEqual(await large.json(), { erro: 'Requisição muito grande.' })
})
