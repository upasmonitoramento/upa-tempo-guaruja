const express = require('express')
const multer = require('multer')
const Atendimento = require('../models/atendimento')
const User = require('../models/User')
const auth = require('../middlewares/auth')
const role = require('../middlewares/role')
const { uploadFotoAtendimento } = require('../middlewares/uploadSeguro')
const catalog = require('../services/cityCatalog')
const router = express.Router()
const staffFields = multer({ limits: { fields: 20, fieldSize: 40000 } }).none()
const idValid = value => /^[a-f\d]{24}$/i.test(String(value || ''))
const structural = ['cidade','upa','endereco','telefone','tipoUnidade','atende24h','statusCadastro','fonteUrl','foto','lat','lng']
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
router.get('/', async (req, res) => {
    const slug = req.query.cidade || 'guaruja'
    const city = await catalog.cityBySlug(slug)
    if (!city || city.estado !== 'published') return res.status(400).json({ erro: 'Cidade indisponível.' })
    res.json(await catalog.units(slug))
})
function specialtyWaitRows(input) {
    const invalid = message => Object.assign(new Error(message), { status: 400 })
    let rows = input
    if (typeof rows === 'string') {
        try { rows = JSON.parse(rows) } catch { throw invalid('Lista de tempos por especialidade inválida.') }
    }
    if (!Array.isArray(rows) || rows.length > 20) throw invalid('Informe uma lista com até 20 especialidades.')
    const seen = new Set()
    return rows.map(row => {
        if (!row || typeof row !== 'object' || Array.isArray(row) || typeof row.especialidade !== 'string') throw invalid('Confira as especialidades e seus tempos de espera.')
        let label = row.especialidade.trim().replace(/\s+/g, ' ')
        if (!label || label.length > 120) throw invalid('Informe uma especialidade com até 120 caracteres.')
        let key = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
        const canonical = [
            [/^(?:clinico(?: geral)?|clinica(?: geral| medica)?|medicina geral)$/, 'Clínico Geral'],
            [/^(?:pediatria|pediatra|medicina infantil)$/, 'Pediatria'],
            [/^(?:odontologia|dentista|odontologo|cirurgiao[ -]dentista|atendimento odontologico)$/, 'Odontologia'],
            [/^ortoped(?:ia|ista)$/, 'Ortopedia'],
            [/^psiquiatr(?:ia|a)$/, 'Psiquiatria']
        ].find(([pattern]) => pattern.test(key))
        if (canonical) { label = canonical[1]; key = label.toLocaleLowerCase('pt-BR') }
        if (seen.has(key)) throw invalid('Informe cada especialidade uma única vez.')
        seen.add(key)
        const raw = row.tempo_minutos
        const minutes = raw == null || typeof raw === 'string' && raw.trim() === '' ? null : raw
        if (minutes !== null && (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440)) throw invalid('O tempo por especialidade deve ter minutos inteiros entre 0 e 1440, ou ficar sem informação.')
        return { especialidade: label, tempo_minutos: minutes }
    })
}
function operational(body, existing = {}) {
    const data = {}
    let touched = false
    if (body.dataMode !== undefined) {
        if (!['unavailable', 'demo', 'manual'].includes(body.dataMode)) throw Object.assign(new Error('Origem dos dados inválida.'), { status: 400 })
        data.dataMode = body.dataMode; touched = true
    }
    if (body.tempo_minutos !== undefined || body.tempo_espera !== undefined) {
        const raw = body.tempo_minutos !== undefined ? body.tempo_minutos : body.tempo_espera
        if (raw === null || raw === '') { data.tempo_minutos = null; data.tempo_espera = null; data.status = 'desconhecido' }
        else {
            if (typeof raw !== 'number' && (typeof raw !== 'string' || !/^\d+\s*(?:min)?$/.test(raw.trim()))) throw Object.assign(new Error('Informe o tempo em minutos inteiros, ou deixe sem informação.'), { status: 400 })
            const minutes = typeof raw === 'number' ? raw : Number(raw.trim().replace(/\s*min$/, ''))
            if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) throw Object.assign(new Error('Tempo deve estar entre 0 e 1440 minutos.'), { status: 400 })
            data.tempo_minutos = minutes; data.tempo_espera = `${minutes} min`; data.status = minutes <= 25 ? 'normal' : minutes < 70 ? 'lotado' : 'critico'
        }
        touched = true
    }
    if (body.esperaPorEspecialidade !== undefined) {
        data.esperaPorEspecialidade = specialtyWaitRows(body.esperaPorEspecialidade)
        touched = true
    }
    if (body.medicosPlantao !== undefined) {
        let doctors = body.medicosPlantao
        if (typeof doctors === 'string') { try { doctors = JSON.parse(doctors) } catch { throw Object.assign(new Error('Lista de médicos inválida.'), { status: 400 }) } }
        if (!Array.isArray(doctors) || doctors.length > 100) throw Object.assign(new Error('Lista de médicos inválida.'), { status: 400 })
        data.medicosPlantao = doctors.map(item => {
            if (!item || typeof item.nome !== 'string' || !item.nome.trim() || item.nome.length > 160 || item.especialidade !== undefined && (typeof item.especialidade !== 'string' || item.especialidade.length > 120)) throw Object.assign(new Error('Confira nomes e especialidades dos médicos.'), { status: 400 })
            return { nome: item.nome.trim(), especialidade: item.especialidade?.trim() || 'Clínico Geral' }
        })
        data.medico = data.medicosPlantao.map(item => item.nome).join(', ')
        data.especialidade = data.medicosPlantao.map(item => item.especialidade).join(', ')
        touched = true
    } else {
        for (const key of ['medico','especialidade']) if (body[key] !== undefined) {
            if (typeof body[key] !== 'string' || body[key].length > 2000) throw Object.assign(new Error('Confira a equipe informada.'), { status: 400 })
            data[key] = body[key].trim(); touched = true
        }
    }
    if (touched) {
        data.dataMode = data.dataMode || 'manual'
        data.data = new Date()
        if (data.dataMode === 'unavailable') Object.assign(data, { tempo_minutos: null, tempo_espera: null, esperaPorEspecialidade: [], status: 'desconhecido', medico: '', especialidade: '', medicosPlantao: [], data: null })
    }
    return data
}
function uploadByRole(req, res, next) {
    if (req.user.tipo === 'admin') return uploadFotoAtendimento(req, res, next)
    return staffFields(req, res, error => error ? res.status(400).json({ erro: 'Funcionários atualizam atendimento; imagens são gerenciadas pela administração.' }) : next())
}
router.post('/', auth, role('admin'), uploadFotoAtendimento, async (req, res) => {
    const slug = req.body.cidade || 'guaruja'
    if (!await catalog.cityBySlug(slug)) return res.status(400).json({ erro: 'Selecione uma cidade cadastrada.' })
    const data = catalog.unitFields({ ...req.body, ...(req.file ? { foto: req.file.filename } : {}) })
    const row = await Atendimento.create({ ...data, ...operational(req.body), cidade: slug })
    res.status(201).json({ msg: 'Unidade cadastrada com sucesso.', atendimento: catalog.unitView(row, slug) })
})
router.put('/:id', auth, role('funcionario','admin'), uploadByRole, async (req, res) => {
    if (!idValid(req.params.id)) return res.status(404).json({ erro: 'Atendimento não encontrado.' })
    const stored = await Atendimento.findById(req.params.id).lean()
    const seed = !stored ? require('../data/cities.json').units.find(row => row._id === req.params.id) : null
    const existing = stored || seed
    if (!existing) return res.status(404).json({ erro: 'Atendimento não encontrado.' })
    const city = existing.cidade || 'guaruja'
    const view = catalog.unitView(existing, city)
    if (req.body.cidade !== undefined && req.body.cidade !== city) return res.status(400).json({ erro: 'Não é permitido mover uma unidade entre cidades.' })
    let changes = {}
    if (req.user.tipo === 'funcionario') {
        const scope = await User.findById(req.user.id).select('cidadesPermitidas unidadesPermitidas').lean()
        if (!scope) return res.status(403).json({ erro: 'Não foi possível validar seu vínculo de trabalho.' })
        const cities = Array.isArray(scope?.cidadesPermitidas) ? scope.cidadesPermitidas : ['guaruja']
        const unitIds = scope?.unidadesPermitidas || []
        if (!cities.includes(city) || unitIds.length && !unitIds.some(id => String(id) === String(existing._id))) return res.status(403).json({ erro: 'Seu vínculo não permite atualizar esta unidade.' })
        for (const key of structural) if (req.body[key] !== undefined && String(req.body[key] ?? '') !== String(view[key] ?? '')) return res.status(403).json({ erro: 'O cadastro da unidade é gerenciado pela administração.' })
    } else {
        changes = catalog.unitFields({ ...req.body, ...(req.file ? { foto: req.file.filename } : {}) }, view)
    }
    changes = { ...changes, ...operational(req.body, view), cidade: city }
    const insert = seed ? Object.fromEntries(Object.entries(seed).filter(([key]) => key !== '_id' && !Object.hasOwn(changes, key))) : null
    const row = await Atendimento.findOneAndUpdate({ _id: req.params.id }, { $set: changes, ...(!stored ? { $setOnInsert: insert } : {}) }, { upsert: !stored, runValidators: true, returnDocument: 'after' })
    res.json({ msg: 'Atendimento atualizado com sucesso.', atendimento: catalog.unitView(row, city) })
})
router.use((error, req, res, next) => {
    console.error('Atendimento:', error.name)
    res.status(error.status || 503).json({ erro: error.status ? error.message : 'Não foi possível concluir. Tente novamente.' })
})
module.exports = router
