const test = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const Partnership = require('../models/CommercialPartnership')
const payments = require('../services/commercialPayments')
const commercial = require('./comercial')

function configure(t) {
    const values = { VERCEL_ENV: undefined, PORTAL_COMERCIAL_TESTE: '1', JWT_SECRET: 'payment-security-only-test-secret', ASAAS_SANDBOX_API_KEY: 'not-a-real-api-key', ASAAS_SANDBOX_WEBHOOK_TOKEN: 'not-a-real-webhook-token' }
    for (const [key, value] of Object.entries(values)) {
        const previous = process.env[key]
        if (value === undefined) delete process.env[key]
        else process.env[key] = value
        t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
    }
}
async function serverFor(t, router, prefix = '') {
    const app = express()
    app.use(express.json())
    app.use(prefix || '/', router)
    const server = app.listen(0, '127.0.0.1')
    await new Promise(resolve => server.once('listening', resolve))
    t.after(() => new Promise(resolve => server.close(resolve)))
    return 'http://127.0.0.1:' + server.address().port
}

test('preço e gratuidade não são liberados por visitante, parceiro ou papel adulterado', async t => {
    configure(t)
    let role = 'usuario', writes = 0
    t.mock.method(User, 'findById', () => ({ select: async () => ({ tipo: role, status: 'ativo', sessionVersion: 0 }) }))
    t.mock.method(Partnership, 'create', async () => { writes++; assert.fail('Unprivileged requests must not create a campaign') })
    const localFetch = fetch
    t.mock.method(global, 'fetch', () => assert.fail('Unprivileged requests must not contact Asaas'))
    const origin = await serverFor(t, commercial)
    const body = { company: 'QA', email: 'qa@example.test', cents: -500, fundingType: 'courtesy', paymentStatus: 'RECEIVED', confirmed: true }
    const post = (path, token) => localFetch(origin + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) }, body: JSON.stringify(body) })
    const claimedAdmin = jwt.sign({ id: '692000000000000000000005', tipo: 'admin' }, process.env.JWT_SECRET)
    for (const path of ['/propostas', '/propostas/692000000000000000000006/pix']) {
        assert.equal((await post(path)).status, 401)
        assert.equal((await post(path, claimedAdmin)).status, 403, 'Current database role must defeat a forged or outdated admin claim')
        role = 'funcionario'
        assert.equal((await post(path, claimedAdmin)).status, 403)
        role = 'usuario'
        const partner = jwt.sign({ sub: '692000000000000000000007', aud: 'conecta-partner' }, process.env.JWT_SECRET)
        assert.equal((await post(path, partner)).status, 401)
    }
    const adminRouter = require('./partnerAdmin')
    const adminOrigin = await serverFor(t, adminRouter)
    assert.equal((await localFetch(adminOrigin + '/cortesias', { method: 'POST', headers: { Authorization: claimedAdmin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status, 403)
    assert.equal(writes, 0)
})

test('proposta rejeita valores negativos, fracionários, texto e excesso; campos de pagamento são ignorados', async t => {
    configure(t)
    t.mock.method(User, 'findById', () => ({ select: async () => ({ tipo: 'admin', status: 'ativo' }) }))
    t.mock.method(require('../services/cityCatalog'), 'cityBySlug', async () => ({ estado: 'published' }))
    const created = []
    t.mock.method(Partnership, 'create', async values => { created.push(values) })
    const localFetch = fetch
    t.mock.method(global, 'fetch', () => assert.fail('A proposal never creates a payment'))
    const origin = await serverFor(t, commercial)
    const token = jwt.sign({ id: '692000000000000000000005' }, process.env.JWT_SECRET)
    const body = { company: 'QA fictícia', email: 'qa@example.test', packageName: 'Duas semanas', cities: ['guaruja'], positions: ['card'], durationDays: 14, due: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) }
    const post = values => localFetch(origin + '/propostas', { method: 'POST', headers: { Authorization: token, 'Content-Type': 'application/json' }, body: JSON.stringify(values) })
    for (const cents of [-500, -1, 0, 499, 500.5, '500', 10000001, Number.MAX_SAFE_INTEGER, null, { $gt: 0 }]) {
        assert.equal((await post({ ...body, cents })).status, 400, 'Invalid cents: ' + JSON.stringify(cents))
    }
    assert.equal(created.length, 0)
    assert.equal((await post({ ...body, cents: 25000, paymentStatus: 'RECEIVED', fundingType: 'courtesy', courtesyGrantedBy: 'attacker', paymentId: 'pay_fake', publishedRevision: 1 })).status, 201)
    assert.equal(created[0].cents, 25000)
    for (const key of ['paymentStatus', 'fundingType', 'courtesyGrantedBy', 'paymentId', 'publishedRevision']) assert.equal(created[0][key], undefined)
})

test('código de proposta fora do formato é rejeitado sem consultar ou alterar o banco', async t => {
    configure(t)
    t.mock.method(Partnership, 'findOne', () => assert.fail('Malformed token must not query the database'))
    t.mock.method(Partnership, 'updateOne', () => assert.fail('Malformed token must not update the database'))
    const origin = await serverFor(t, commercial)
    for (const code of ['123456', 'a'.repeat(63), 'a'.repeat(65), 'g'.repeat(64)]) {
        assert.equal((await fetch(origin + '/aceite/' + code)).status, 404)
        assert.equal((await fetch(origin + '/aceite/' + code, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 404)
    }
})

test('Pix recebido exige identidade, cliente, valor e tipo exatos da proposta no Asaas', async t => {
    configure(t)
    let writes = 0
    t.mock.method(Partnership, 'updateOne', async () => { writes++; return { modifiedCount: 1 } })
    const campaign = { id: '692000000000000000000008', customerId: 'cus_known', paymentId: 'pay_known', cents: 25000, paymentStatus: 'PENDING' }
    const payment = { id: 'pay_known', customer: 'cus_known', externalReference: campaign.id, billingType: 'PIX', value: 250, status: 'RECEIVED', invoiceUrl: 'https://sandbox.asaas.com/i/qa' }
    for (const override of [{ id: 'pay_other' }, { customer: 'cus_other' }, { externalReference: '692000000000000000000009' }, { value: 249.99 }, { value: -250 }, { billingType: 'CREDIT_CARD' }]) {
        await assert.rejects(payments.refresh({ ...campaign }, { ...payment, ...override }), /não corresponde/)
    }
    assert.equal(writes, 0)
    const local = { ...campaign }
    await payments.refresh(local, payment)
    assert.equal(local.paymentStatus, 'RECEIVED')
    assert.equal(writes, 1)
    await assert.rejects(payments.refresh({ ...campaign, fundingType: 'courtesy' }, payment), /Cortesia/)
})

test('webhook falso não consulta o Asaas; repetição e status do corpo não simulam pagamento ou nova cobrança', async t => {
    configure(t)
    const campaign = { id: '692000000000000000000008', customerId: 'cus_known', paymentId: 'pay_known', cents: 25000, paymentStatus: 'PENDING' }
    let providerCalls = 0, databaseWrites = 0, providerStatus = 'PENDING'
    t.mock.method(Partnership, 'findOne', async filter => filter.paymentId === campaign.paymentId ? campaign : null)
    t.mock.method(Partnership, 'updateOne', async (filter, update) => { databaseWrites++; Object.assign(campaign, update.$set); return { modifiedCount: 1 } })
    t.mock.method(require('../config/recoveryEmail'), 'configured', () => false)
    const localFetch = fetch
    t.mock.method(global, 'fetch', async (url, options) => {
        providerCalls++
        assert.equal(url, 'https://api-sandbox.asaas.com/v3/payments/pay_known')
        assert.equal(options.method, 'GET', 'Webhook may only check the known payment; it cannot create a new charge')
        return Response.json({ id: 'pay_known', customer: 'cus_known', externalReference: campaign.id, billingType: 'PIX', value: 250, status: providerStatus })
    })
    const origin = await serverFor(t, commercial)
    const notify = secret => localFetch(origin + '/asaas/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(secret ? { 'asaas-access-token': secret } : {}) }, body: JSON.stringify({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_known', status: 'RECEIVED', value: 0 } }) })
    assert.equal((await notify()).status, 401)
    assert.equal((await notify('wrong-secret')).status, 401)
    assert.equal(providerCalls, 0)
    assert.equal(databaseWrites, 0)
    const secret = process.env.ASAAS_SANDBOX_WEBHOOK_TOKEN
    for (let i = 0; i < 3; i++) assert.equal((await notify(secret)).status, 200)
    assert.equal(campaign.paymentStatus, 'PENDING')
    providerStatus = 'RECEIVED'
    assert.equal((await notify(secret)).status, 200)
    assert.equal(campaign.paymentStatus, 'RECEIVED')
    providerStatus = 'REFUNDED'
    for (let i = 0; i < 3; i++) assert.equal((await notify(secret)).status, 200)
    assert.equal(campaign.paymentStatus, 'REFUNDED', 'Replayed RECEIVED payload cannot override the current provider status')
})
