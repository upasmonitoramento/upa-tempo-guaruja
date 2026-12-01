const test = require("node:test")
const assert = require("node:assert/strict")
const express = require("express")
const jwt = require("jsonwebtoken")
const mongoose = require("mongoose")
const router = require("./comercial")
const User = require("../models/User")

test("protege o piloto comercial e exige aceite antes de cobrar", async () => {
    const app = express()
    app.use(express.json(), router)
    const server = app.listen(0, "127.0.0.1")
    await new Promise(resolve => server.once("listening", resolve))
    const base = "http://127.0.0.1:" + server.address().port
    const originalUser = User.findById
    const model = mongoose.model("CommercialPartnership")
    const originalFind = model.findOne
    try {
        delete process.env.PORTAL_COMERCIAL_TESTE
        assert.equal((await fetch(base + "/painel")).status, 404)
        process.env.PORTAL_COMERCIAL_TESTE = "1"
        process.env.JWT_SECRET = "segredo-efemero-do-teste"
        process.env.ASAAS_SANDBOX_API_KEY = "chave-ficticia-sem-rede"
        assert.equal((await fetch(base + "/painel")).status, 401)
        const id = "692000000000000000000001"
        const headers = { Authorization: jwt.sign({ id, tipo: "admin" }, process.env.JWT_SECRET) }
        User.findById = () => ({ select: async () => ({ tipo: "funcionario", status: "ativo" }) })
        assert.equal((await fetch(base + "/painel", { headers })).status, 403)
        User.findById = () => ({ select: async () => ({ tipo: "admin", status: "ativo" }) })
        model.findOne = async filter => {
            assert.deepEqual(filter.accepted, { $ne: null })
            return null
        }
        const response = await fetch(base + "/propostas/" + id + "/pix", { method: "POST", headers })
        assert.equal(response.status, 409)
        assert.match((await response.json()).erro, /aceita/)
        assert.equal((await fetch(base + "/asaas/webhook", { method: "POST" })).status, 401)
    } finally {
        User.findById = originalUser
        model.findOne = originalFind
        await new Promise(resolve => server.close(resolve))
    }
})

for (const production of [false, true]) test(`proposta, aceite e Pix simulado em ${production ? "produção" : "sandbox"}`, async t => {
    t.mock.method(require('../services/cityCatalog'), 'cityBySlug', async slug => ['guaruja','santos'].includes(slug) ? { slug, estado: 'published' } : null)
    process.env.PORTAL_COMERCIAL_TESTE = "1"
    process.env.JWT_SECRET = "segredo-local-do-teste"
    process.env.ASAAS_SANDBOX_API_KEY = "chave-de-teste"
    process.env.ASAAS_SANDBOX_WEBHOOK_TOKEN = "token-de-teste"
    if (production) {
        process.env.VERCEL_ENV = "production"
        process.env.ASAAS_API_KEY = "chave-producao-ficticia"
        process.env.ASAAS_WEBHOOK_TOKEN = "token-producao-ficticio"
        t.after(() => {
            delete process.env.VERCEL_ENV
            delete process.env.ASAAS_API_KEY
            delete process.env.ASAAS_WEBHOOK_TOKEN
            delete process.env.PORTAL_COMERCIAL_PRODUCAO
        })
    }
    const id = "692000000000000000000002"
    const model = mongoose.model("CommercialPartnership")
    let row
    let charges = 0
    let providerStatus = "PENDING"
    t.mock.method(User, "findById", () => ({ select: async () => ({ tipo: "admin", status: "ativo" }) }))
    t.mock.method(model, "create", async values => { row = { ...values, id } })
    t.mock.method(model, "findOne", filter => {
        if (filter.tokenHash) {
            return { select: async () => row?.tokenHash === filter.tokenHash ? { cents: row.cents, accepted: row.accepted } : null }
        }
        if (filter.paymentId) return row?.paymentId === filter.paymentId ? row : null
        return row?.id === filter._id && row.accepted ? row : null
    })
    t.mock.method(model, "updateOne", async (filter, update) => {
        if (filter.tokenHash && (filter.tokenHash !== row.tokenHash || filter.email !== row.email || row.accepted)) {
            return { modifiedCount: 0 }
        }
        if (filter.paymentAttempt === null && row.paymentAttempt) return { modifiedCount: 0 }
        Object.assign(row, update.$set)
        return { modifiedCount: 1 }
    })
    const payment = () => ({
        id: "pay_simulado", customer: "cus_simulado", externalReference: id,
        billingType: "PIX", value: 250, status: providerStatus,
        invoiceUrl: production ? "https://www.asaas.com/i/simulado" : "https://sandbox.asaas.com/i/simulado"
    })
    const localFetch = fetch
    t.mock.method(global, "fetch", async (url, options) => {
        assert.equal(new URL(url).origin, production ? "https://api.asaas.com" : "https://api-sandbox.asaas.com")
        assert.equal(options.headers.access_token, production ? process.env.ASAAS_API_KEY : process.env.ASAAS_SANDBOX_API_KEY)
        if (url.endsWith("/customers")) return Response.json({ id: "cus_simulado" })
        if (url.endsWith("/payments") && options.method === "POST") {
            charges++
            assert.equal(JSON.parse(options.body).externalReference, id)
            return Response.json(payment())
        }
        assert.match(url, /\/payments\/pay_simulado$/)
        return Response.json(payment())
    })
    const app = express()
    app.use(express.json(), router)
    const server = app.listen(0, "127.0.0.1")
    await new Promise(resolve => server.once("listening", resolve))
    t.after(() => new Promise(resolve => server.close(resolve)))
    const url = "http://127.0.0.1:" + server.address().port
    const headers = { Authorization: jwt.sign({ id }, process.env.JWT_SECRET), "Content-Type": "application/json" }
    const post = (path, body, requestHeaders = headers) => localFetch(url + path, {
        method: "POST", headers: requestHeaders, body: JSON.stringify(body)
    })
    const date = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
    if (production) {
        assert.equal((await localFetch(url + "/painel")).status, 401)
        t.mock.method(model, "find", () => ({ select: () => ({ sort: () => ({ limit: () => ({ lean: async () => [] }) }) }) }))
        const preparation = await localFetch(url + "/painel", { headers })
        assert.equal(preparation.status, 200)
        assert.equal(preparation.headers.get("X-Portal-Commercial-Mode"), "preparation")
        assert.deepEqual(await preparation.json(), [])
        assert.equal((await post("/propostas/" + id + "/pix", {})).status, 404)
        assert.equal(charges, 0)
        process.env.PORTAL_COMERCIAL_PRODUCAO = "1"
    }
    const created = await post("/propostas", { company: "Empresa fictícia", email: "teste@example.test",
        packageName: "Regional", cities: ["Guarujá"], positions: ["card"], start: date, end: date, due: date, cents: 25000 })
    assert.equal(created.status, 201)
    assert.equal(created.headers.get("X-Portal-Commercial-Mode"), production ? "production" : "sandbox")
    const token = (await created.json()).path.split("#")[1]
    const agreement = { email: "teste@example.test", representative: "Representante fictício", document: "00000000000", accepted: true }
    assert.equal((await post("/propostas/" + id + "/pix", {})).status, 409)
    assert.equal((await post("/aceite/" + token, { ...agreement, email: "outro@example.test" })).status, 409)
    assert.equal((await post("/aceite/" + token, agreement)).status, 200)
    assert.equal((await post("/aceite/" + token, agreement)).status, 409)
    assert.equal((await post("/propostas/" + id + "/pix", {})).status, 200)
    assert.equal(row.paymentStatus, "PENDING")
    assert.equal(row.paymentUrl, payment().invoiceUrl)
    const webhook = () => post("/asaas/webhook", { payment: { id: row.paymentId, status: "RECEIVED" } }, {
        "Content-Type": "application/json", "asaas-access-token": production ? process.env.ASAAS_WEBHOOK_TOKEN : process.env.ASAAS_SANDBOX_WEBHOOK_TOKEN
    })
    assert.equal((await webhook()).status, 200)
    assert.equal(row.paymentStatus, "PENDING")
    providerStatus = "RECEIVED"
    assert.equal((await webhook()).status, 200)
    assert.equal(row.paymentStatus, "RECEIVED")
    providerStatus = "REFUNDED"
    assert.equal((await webhook()).status, 200)
    assert.equal(row.paymentStatus, "REFUNDED")
    assert.equal((await post("/propostas/" + id + "/pix", {})).status, 200)
    assert.equal(charges, 1)
})

test('nova proposta usa 14/28 dias, não cobra e rejeita cidades indisponíveis', async t => {
    t.mock.method(require('../services/cityCatalog'), 'cityBySlug', async slug => ['guaruja','santos'].includes(slug) ? { slug, estado: 'published' } : null)
    delete process.env.VERCEL_ENV
    process.env.PORTAL_COMERCIAL_TESTE = '1'; process.env.JWT_SECRET = 'quote-local-test'
    const model = mongoose.model('CommercialPartnership')
    let created = []
    t.mock.method(User, 'findById', () => ({ select: async () => ({ tipo: 'admin', status: 'ativo' }) }))
    t.mock.method(model, 'create', async values => { created.push(values) })
    const localFetch = fetch
    t.mock.method(global, 'fetch', () => assert.fail('Creating a proposal must not contact a payment provider'))
    const app = express(); app.use(express.json(), router)
    const server = app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r))
    t.after(() => new Promise(r => server.close(r)))
    const body = { company: 'Empresa QA', email: 'quote@example.test', packageName: 'Mensal', cities: ['Guarujá'], positions: ['card'], cents: 500, durationDays: 28, due: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) }
    const post = values => localFetch('http://127.0.0.1:' + server.address().port + '/propostas', { method: 'POST', headers: { Authorization: jwt.sign({ id: '692000000000000000000001' }, process.env.JWT_SECRET), 'Content-Type': 'application/json' }, body: JSON.stringify(values) })
    assert.equal((await post(body)).status, 201)
    assert.equal(created[0].durationDays, 28)
    assert.equal((Date.parse(created[0].end) - Date.parse(created[0].start)) / 86400000, 27)
    assert.equal((await post({ ...body, durationDays: 15 })).status, 400)
    assert.equal((await post({ ...body, cities: ['Cidade ainda indisponível'] })).status, 400)
    assert.equal(created.length, 1)
    assert.equal((await post({ ...body, cities: ['Santos'] })).status, 201)
    assert.deepEqual(created[1].cities, ['santos'])
    assert.equal(created.length, 2)
})
