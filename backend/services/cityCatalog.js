const Cidade = require('../models/Cidade')
const Atendimento = require('../models/atendimento')
const bootstrap = require('../data/cities.json')
const slugValid = value => typeof value === 'string' && value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
const slugOf = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const object = row => row?.toObject ? row.toObject() : { ...row }
const cityQuery = slug => slug === 'guaruja' ? { $or: [{ cidade: 'guaruja' }, { cidade: { $exists: false } }, { cidade: null }] } : { cidade: slug }
function unitView(row, city) {
    const data = object(row)
    data.cidade = data.cidade || city || 'guaruja'
    data.statusCadastro = data.statusCadastro || 'ativo'
    data.atende24h = data.atende24h !== false
    data.tipoUnidade = data.tipoUnidade || 'upa'
    data.dataMode = data.dataMode || (data.cidade === 'guaruja' ? 'demo' : 'unavailable')
    if (!Array.isArray(data.esperaPorEspecialidade)) data.esperaPorEspecialidade = []
    if (data.dataMode === 'unavailable') Object.assign(data, { tempo_minutos: null, tempo_espera: null, esperaPorEspecialidade: [], status: 'desconhecido', medico: '', especialidade: '', medicosPlantao: [], data: null })
    return data
}
async function cityBySlug(slug) {
    if (!slugValid(slug)) return null
    const stored = await Cidade.findById(slug).lean()
    return stored || bootstrap.cities.find(city => city.slug === slug) || null
}
async function cities() {
    const stored = await Cidade.find({}).sort({ nome: 1 }).lean()
    const rows = new Map(bootstrap.cities.map(city => [city.slug, { ...city }]))
    stored.forEach(city => rows.set(city.slug, city))
    return [...rows.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}
async function units(slug, all = false) {
    const stored = await Atendimento.find(cityQuery(slug)).sort({ upa: 1 }).lean()
    const rows = new Map(bootstrap.units.filter(row => row.cidade === slug).map(row => [String(row._id), unitView(row, slug)]))
    stored.forEach(row => rows.set(String(row._id), unitView(row, slug)))
    return [...rows.values()].filter(row => all || row.statusCadastro === 'ativo' && row.atende24h && ['upa', 'pronto-socorro'].includes(row.tipoUnidade)).sort((a, b) => a.upa.localeCompare(b.upa, 'pt-BR'))
}
const seedUnit = (slug, id) => bootstrap.units.find(row => row.cidade === slug && String(row._id) === String(id))
function cityView(city, count) { return { slug: city.slug, nome: city.nome, uf: city.uf, estado: city.estado, quantidadeUnidades: count } }
function httpsURL(value) {
    if (typeof value !== 'string' || value.length > 2048) return false
    try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password } catch { return false }
}
function unitFields(body, existing = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(new Error('Dados inválidos.'), { status: 400 })
    const text = (key, max, required = false) => {
        const input = body[key] === undefined ? existing[key] : body[key]
        if (input !== undefined && input !== null && typeof input !== 'string') throw Object.assign(new Error('Confira o campo ' + key + '.'), { status: 400 })
        const value = String(input || '').trim()
        if (value.length > max || required && !value) throw Object.assign(new Error('Confira o campo ' + key + '.'), { status: 400 })
        return value
    }
    const data = { upa: text('upa', 180, true), endereco: text('endereco', 350, Boolean(existing.endereco) || !existing.upa), telefone: text('telefone', 50), fonteUrl: text('fonteUrl', 2048), foto: text('foto', 2048) }
    const get = (key, fallback) => body[key] === undefined ? existing[key] ?? fallback : body[key]
    data.tipoUnidade = get('tipoUnidade', 'upa')
    data.statusCadastro = get('statusCadastro', 'ativo')
    data.dataMode = get('dataMode', 'unavailable')
    data.atende24h = [true, 'true'].includes(get('atende24h', true))
    if (!data.atende24h || !['upa', 'pronto-socorro'].includes(data.tipoUnidade)) throw Object.assign(new Error('Cadastre somente UPA ou pronto-socorro com atendimento 24 horas.'), { status: 400 })
    if (!['ativo', 'inativo'].includes(data.statusCadastro) || !['unavailable', 'demo', 'manual'].includes(data.dataMode)) throw Object.assign(new Error('Situação ou origem dos dados inválida.'), { status: 400 })
    if (data.fonteUrl && !httpsURL(data.fonteUrl)) throw Object.assign(new Error('A fonte deve ser uma URL HTTPS válida.'), { status: 400 })
    if (data.foto && !httpsURL(data.foto) && !/^\/images\/[a-zA-Z0-9._-]+$/.test(data.foto)) throw Object.assign(new Error('A foto deve ser HTTPS ou uma imagem local do portal.'), { status: 400 })
    const lat = get('lat', null), lng = get('lng', null)
    if ((lat === null || lat === '') && (lng === null || lng === '')) { data.lat = null; data.lng = null }
    else {
        data.lat = Number(lat); data.lng = Number(lng)
        if (lat === null || lat === '' || lng === null || lng === '' || !Number.isFinite(data.lat) || !Number.isFinite(data.lng) || Math.abs(data.lat) > 90 || Math.abs(data.lng) > 180) throw Object.assign(new Error('Informe latitude e longitude válidas juntas, ou deixe ambas em branco.'), { status: 400 })
    }
    if (data.dataMode === 'unavailable') Object.assign(data, { tempo_minutos: null, tempo_espera: null, esperaPorEspecialidade: [], status: 'desconhecido', medico: '', especialidade: '', medicosPlantao: [], data: null })
    return data
}
module.exports = { slugValid, slugOf, cityQuery, unitView, cityBySlug, cities, units, seedUnit, cityView, unitFields, httpsURL }
