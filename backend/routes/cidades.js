const express = require('express')
const Cidade = require('../models/Cidade')
const Atendimento = require('../models/atendimento')
const User = require('../models/User')
const auth = require('../middlewares/auth')
const role = require('../middlewares/role')
const catalog = require('../services/cityCatalog')
const router = express.Router()
const ufValid = new Set(['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'])
const idValid = value => /^[a-f\d]{24}$/i.test(String(value || ''))
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
async function listing(all) {
    const cities = await catalog.cities()
    return Promise.all(cities.filter(row => all || row.estado === 'published').map(async row => { const units = await catalog.units(row.slug); return { ...catalog.cityView(row, units.length), ...(all ? { unidadesSemDados: units.filter(u => u.dataMode === 'unavailable').length } : {}) } }))
}
router.get('/', async (req, res) => res.json(await listing(false)))
router.use('/admin', auth, role('admin'))
router.get('/admin', async (req, res) => res.json(await listing(true)))
function cityInput(body, existing) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(new Error('Dados inválidos.'), { status: 400 })
    const nome = body.nome === undefined ? existing?.nome : typeof body.nome === 'string' ? body.nome.trim() : ''
    const uf = body.uf === undefined ? existing?.uf : typeof body.uf === 'string' ? body.uf.toUpperCase().trim() : ''
    const estado = body.estado ?? existing?.estado ?? 'draft'
    if (!nome || nome.length > 100 || !ufValid.has(uf) || !['draft', 'published'].includes(estado)) throw Object.assign(new Error('Confira nome, UF e situação da cidade.'), { status: 400 })
    return { nome, uf, estado }
}
router.post('/admin', async (req, res) => {
    const data = cityInput(req.body)
    const slug = req.body.slug === undefined ? catalog.slugOf(data.nome) : req.body.slug
    if (!catalog.slugValid(slug)) return res.status(400).json({ erro: 'Use um identificador com letras minúsculas, números e hífen.' })
    if (await catalog.cityBySlug(slug)) return res.status(409).json({ erro: 'Esta cidade já está cadastrada.' })
    if (data.estado !== 'draft') return res.status(409).json({ erro: 'Crie a cidade em preparação; cadastre as unidades antes de publicar.' })
    await Cidade.create({ _id: slug, slug, ...data })
    res.status(201).json(catalog.cityView({ slug, ...data }, 0))
})
router.put('/admin/:slug', async (req, res) => {
    const city = await catalog.cityBySlug(req.params.slug)
    if (!city) return res.status(404).json({ erro: 'Cidade não encontrada.' })
    if (req.body.slug !== undefined && req.body.slug !== city.slug) return res.status(400).json({ erro: 'O identificador da cidade não pode ser alterado.' })
    const data = cityInput(req.body, city)
    const count = (await catalog.units(city.slug)).length
    if (data.estado === 'published' && !count) return res.status(409).json({ erro: 'Cadastre ao menos uma unidade 24h ativa antes de publicar.' })
    await Cidade.findOneAndUpdate({ _id: city.slug }, { $set: data, $setOnInsert: { slug: city.slug } }, { upsert: true, runValidators: true })
    res.json(catalog.cityView({ slug: city.slug, ...data }, count))
})
router.use('/admin/:slug/unidades', async (req, res, next) => {
    const city = await catalog.cityBySlug(req.params.slug)
    if (!city) return res.status(404).json({ erro: 'Cidade não encontrada.' })
    req.city = city
    next()
})
router.get('/admin/:slug/unidades', async (req, res) => res.json(await catalog.units(req.city.slug, true)))
router.post('/admin/:slug/unidades', async (req, res) => {
    if (req.body.cidade !== undefined && req.body.cidade !== req.city.slug) return res.status(400).json({ erro: 'A unidade deve pertencer à cidade selecionada.' })
    const data = catalog.unitFields(req.body)
    const row = await Atendimento.create({ ...data, cidade: req.city.slug })
    res.status(201).json(catalog.unitView(row, req.city.slug))
})
router.put('/admin/:slug/unidades/:id', async (req, res) => {
    if (!idValid(req.params.id)) return res.status(404).json({ erro: 'Unidade não encontrada.' })
    if (req.body.cidade !== undefined && req.body.cidade !== req.city.slug) return res.status(400).json({ erro: 'Não é permitido mover a unidade entre cidades.' })
    const stored = await Atendimento.findById(req.params.id).lean()
    if (stored && (stored.cidade || 'guaruja') !== req.city.slug) return res.status(404).json({ erro: 'Unidade não encontrada nesta cidade.' })
    const existing = stored || catalog.seedUnit(req.city.slug, req.params.id)
    if (!existing) return res.status(404).json({ erro: 'Unidade não encontrada.' })
    const data = catalog.unitFields(req.body, catalog.unitView(existing, req.city.slug))
    const row = await Atendimento.findOneAndUpdate({ _id: req.params.id }, { $set: { ...data, cidade: req.city.slug } }, { upsert: !stored, runValidators: true, returnDocument: 'after' })
    res.json(catalog.unitView(row, req.city.slug))
})
// Optional staff assignments, deliberately separate from role promotion.
router.put('/admin/equipe/:id', async (req, res) => {
    if (!idValid(req.params.id)) return res.status(404).json({ erro: 'Funcionário não encontrado.' })
    const member = await User.findById(req.params.id)
    if (!member || member.tipo !== 'funcionario') return res.status(409).json({ erro: 'Os vínculos são destinados a contas de funcionário.' })
    const cities = req.body.cidadesPermitidas, units = req.body.unidadesPermitidas ?? []
    if (!Array.isArray(cities) || cities.length > 100 || !cities.every(catalog.slugValid) || !Array.isArray(units) || units.length > 500 || !units.every(idValid)) return res.status(400).json({ erro: 'Confira cidades e unidades permitidas.' })
    for (const city of cities) if (!await catalog.cityBySlug(city)) return res.status(400).json({ erro: 'Cidade não cadastrada.' })
    if (units.length) {
        const allowed = new Set((await Promise.all(cities.map(city => catalog.units(city, true)))).flat().map(row => String(row._id)))
        if (!units.every(id => allowed.has(id))) return res.status(400).json({ erro: 'A unidade deve pertencer a uma das cidades permitidas.' })
    }
    await User.updateOne({ _id: member._id, tipo: 'funcionario' }, { $set: { cidadesPermitidas: [...new Set(cities)], unidadesPermitidas: [...new Set(units)] } })
    res.json({ msg: 'Vínculos de trabalho atualizados.' })
})
router.use((error, req, res, next) => {
    console.error('Cadastro de cidades:', error.name)
    res.status(error.code === 11000 ? 409 : error.status || 503).json({ erro: error.code === 11000 ? 'Este cadastro já existe. Atualize a lista.' : error.status ? error.message : 'Não foi possível concluir. Tente novamente.' })
})
module.exports = router
