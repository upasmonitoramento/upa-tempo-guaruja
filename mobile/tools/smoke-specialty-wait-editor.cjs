// Local editor round-trip. All API requests use fixtures; no real accounts or data.
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs/promises')
const path = require('node:path')
const { chromium } = require('playwright-core')

const repo = path.resolve(__dirname, '../..')
const photos = require('../../frontend/images/units.json')
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' }

async function serve(directory) {
    const root = await fs.realpath(directory)
    const server = http.createServer(async (req, res) => {
        const name = new URL(req.url, 'http://localhost').pathname
        const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name))
        if (!file.startsWith(root + path.sep)) return res.writeHead(403).end()
        try { res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(await fs.readFile(file)) }
        catch { res.writeHead(404).end() }
    })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    return { server, origin: 'http://127.0.0.1:' + server.address().port }
}

async function check(browser, kind, origin, width) {
    const context = await browser.newContext({ viewport: { width, height: 950 }, reducedMotion: 'reduce', serviceWorkers: 'block' })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const errors = [], dialogs = [], saves = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.accept() })
    const user = { _id: '692000000000000000000001', nome: 'Equipe QA', tipo: 'admin', status: 'ativo' }
    const units = photos.slice(0, 2).map((photo, index) => ({
        _id: photo.id, upa: photo.name, cidade: 'guaruja', dataMode: 'manual', foto: photo.originalURL,
        endereco: 'Endereço de teste', tempo_minutos: index ? 45 : 0, tempo_espera: index ? '45 min' : '0 min',
        medicosPlantao: index ? [{ nome: 'Equipe B', especialidade: 'Clínico Geral' }] : [
            { nome: 'Clínico QA', especialidade: 'Clínico Geral' },
            { nome: 'Pediatra QA', especialidade: 'Pediatria' },
            { nome: 'Dentista QA', especialidade: 'Odontologia' }
        ],
        esperaPorEspecialidade: index ? [] : [
            { especialidade: 'Clínico Geral', tempo_minutos: 15 },
            { especialidade: 'Pediatria', tempo_minutos: 0 },
            { especialidade: 'Odontologia', tempo_minutos: null },
            { especialidade: 'Dermatologia', tempo_minutos: 30 }
        ]
    }))
    await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url()), p = url.pathname
        const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,PUT,OPTIONS' }
        const json = value => route.fulfill({ json: value, headers })
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
        if (p === '/cidades') return json([{ slug: 'guaruja', nome: 'Guarujá', uf: 'SP', estado: 'published' }])
        if (p === '/atendimento') return json(units)
        if (p.startsWith('/atendimento/') && request.method() === 'PUT') {
            const form = await new Request('http://localhost', { method: 'PUT', headers: request.headers(), body: request.postDataBuffer() }).formData()
            const values = Object.fromEntries(form.entries())
            saves.push(values)
            const unit = units.find(item => String(item._id) === p.split('/')[2])
            unit.tempo_minutos = values.tempo_minutos === '' ? null : Number(values.tempo_minutos)
            unit.tempo_espera = values.tempo_espera || null
            unit.medicosPlantao = JSON.parse(values.medicosPlantao)
            unit.esperaPorEspecialidade = JSON.parse(values.esperaPorEspecialidade)
            return json({ msg: 'Atualizado', atendimento: unit })
        }
        if (p === '/auth/perfil') return json(user)
        if (p === '/admin/avisos/publico') return json(null)
        if (['/anuncios/publicos', '/areas-ads/publicas'].includes(p)) return json([])
        if (url.origin === origin) return route.continue()
        return json([])
    })
    try {
        await page.goto(origin)
        await page.locator('#conectaSplash').waitFor({ state: 'detached' })
        await page.locator('[data-city=guaruja]').click()
        await page.locator('.unit-card').first().waitFor()
        await page.evaluate(user => {
            salvarUsuarioLocal(user)
            if (typeof portalSession !== 'undefined') portalSession.set('token', 'fixture-token')
            else localStorage.setItem('token', 'fixture-token')
            atualizarInterfaceUsuario()
            mostrarForm()
        }, user)
        const form = page.locator('#formulario')
        await form.waitFor({ state: 'visible' })
        await form.locator('#upa').selectOption(units[0]._id)
        assert.equal(await form.locator('#tempo').inputValue(), '0', 'General zero must not disappear')
        assert.deepEqual(await form.locator('.tempoEspecialidadeMinutos').evaluateAll(inputs => inputs.map(input => input.value)), ['15', '0', '', '30'])
        assert.equal(await form.locator('.tempoEspecialidadeNome').last().inputValue(), 'Dermatologia', 'Unknown stored specialty must remain editable')

        await form.locator('.tempoEspecialidadeNome').nth(2).selectOption('Clínico Geral')
        await form.getByRole('button', { name: 'Salvar', exact: true }).click()
        assert.equal(saves.length, 0, 'Duplicate specialty must not send a request')
        assert.match(dialogs.at(-1), /apenas uma vez/)
        await form.locator('.tempoEspecialidadeNome').nth(2).selectOption('Odontologia')
        await form.locator('.tempoEspecialidadeMinutos').first().fill('1.5')
        await form.getByRole('button', { name: 'Salvar', exact: true }).click()
        assert.equal(saves.length, 0, 'Fractional minutes must not send a request')
        assert.match(dialogs.at(-1), /inteiros/)
        await form.locator('.tempoEspecialidadeMinutos').first().fill('15')
        await form.locator('#tempo').fill('')
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Editor must fit the viewport')
        await form.getByRole('button', { name: 'Salvar', exact: true }).click()
        await page.waitForFunction(() => document.body.dataset.portalView === 'home')
        assert.equal(saves.length, 1)
        assert.equal(saves[0].tempo_minutos, '', 'Missing general wait must stay missing')
        assert.deepEqual(JSON.parse(saves[0].esperaPorEspecialidade).map(item => item.tempo_minutos), [15, 0, null, 30])

        await page.evaluate(() => mostrarForm())
        await form.locator('#upa').selectOption(units[0]._id)
        assert.equal(await form.locator('#tempo').inputValue(), '')
        assert.deepEqual(await form.locator('.tempoEspecialidadeMinutos').evaluateAll(inputs => inputs.map(input => input.value)), ['15', '0', '', '30'])
        await form.locator('#upa').selectOption(units[1]._id)
        assert.equal(await form.locator('#tempo').inputValue(), '45')
        assert.deepEqual(await form.locator('.tempoEspecialidadeMinutos').evaluateAll(inputs => inputs.map(input => input.value)), [''], 'Changing unit must not carry another specialty wait')
        await form.locator('.medicoNomePlantao').fill('')
        await form.locator('.tempoEspecialidadeMinutos').fill('25')
        await form.locator('#tempo').fill('')
        await form.getByRole('button', { name: 'Salvar', exact: true }).click()
        await page.waitForFunction(() => document.body.dataset.portalView === 'home')
        assert.equal(saves.length, 2)
        assert.deepEqual(JSON.parse(saves[1].medicosPlantao), [], 'A specialty wait does not require a fictitious professional name')
        assert.deepEqual(JSON.parse(saves[1].esperaPorEspecialidade), [{ especialidade: 'Clínico Geral', tempo_minutos: 25 }])
        assert.deepEqual(errors, [])
        console.log(`${kind} ${width}px: editor zero/null, specialty round-trip, unknown values, duplicate validation, unit switching and waits without doctor names OK`)
    } finally { await context.close() }
}

;(async () => {
    const browser = await chromium.launch({ channel: 'chrome' })
    try {
        for (const [kind, directory, widths] of [['web', 'frontend', [320, 390, 1440]], ['native', 'mobile/public', [390]]]) {
            const { server, origin } = await serve(path.join(repo, directory))
            try { for (const width of widths) await check(browser, kind, origin, width) }
            finally { await new Promise(resolve => server.close(resolve)) }
        }
    } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
