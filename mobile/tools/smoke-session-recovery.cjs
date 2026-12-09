// Session recovery with local browser fixtures only. No real credentials or API requests.
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs/promises')
const path = require('node:path')
const { chromium } = require('playwright-core')

const repo = path.resolve(__dirname, '../..')
const photos = require('../../frontend/images/units.json')
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' }
const admin = { _id: '692000000000000000000001', nome: 'Admin fictício QA', email: 'admin@example.test', tipo: 'admin', status: 'ativo' }
const cities = [{ slug: 'guaruja', nome: 'Guarujá', uf: 'SP', estado: 'published', quantidadeUnidades: 1, unidadesSemDados: 0 }]

async function serve(directory) {
    const root = await fs.realpath(directory)
    const server = http.createServer(async (request, response) => {
        const pathname = new URL(request.url, 'http://localhost').pathname
        const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname))
        if (!file.startsWith(root + path.sep)) return response.writeHead(403).end()
        try { response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(await fs.readFile(file)) }
        catch { response.writeHead(404).end() }
    })
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    return { server, origin: 'http://127.0.0.1:' + server.address().port }
}

async function session(page, kind, token, user = admin) {
    await page.evaluate(({ kind, token, user }) => {
        if (kind === 'native') {
            if (token) { portalSession.set('token', token); salvarUsuarioLocal(user) }
            else { portalSession.delete('token'); portalSession.delete('user') }
        } else if (token) { localStorage.setItem('token', token); salvarUsuarioLocal(user) }
        else { localStorage.removeItem('token'); localStorage.removeItem('user') }
        atualizarInterfaceUsuario()
    }, { kind, token, user })
}

async function currentSession(page, kind) {
    return page.evaluate(kind => ({ token: kind === 'native' ? portalSession.get('token') || null : localStorage.getItem('token'), user: getUser() }), kind)
}

async function setup(browser, kind, origin, width, startupInvalid = false) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    const errors = [], dialogs = [], calls = []
    const control = { failures: new Map(), startupInvalid, loginRole: 'admin', issued: 0, pending: null }
    page.on('pageerror', error => errors.push(error.message))
    page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.accept() })
    await page.addInitScript(({ kind, user }) => {
        window.qaSessionExpiredEvents = 0
        window.addEventListener('portal:session-expired', () => window.qaSessionExpiredEvents++)
        if (kind === 'web') { localStorage.setItem('token', 'old-fixture-token'); localStorage.setItem('user', JSON.stringify(user)) }
    }, { kind, user: admin })
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS', 'Access-Control-Expose-Headers': 'X-Portal-Commercial-Mode', 'X-Portal-Commercial-Mode': 'preparation' }
    await context.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url()), p = url.pathname
        const json = (data, status = 200) => route.fulfill({ status, json: data, headers })
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
        const api = /^\/(?:auth|admin|cidades|comercial|parceiros|anuncios|areas-ads|patrocinadores|atendimento)(?:\/|$)/.test(p)
        if (api) {
            calls.push({ path: p, method: request.method(), token: request.headers().authorization })
            if (url.searchParams.has('delayed')) {
                return new Promise(resolve => { control.pending = async () => { await json({ erro: 'Token inválido' }, 401); resolve() } })
            }
            if (control.failures.has(p)) {
                const failure = control.failures.get(p)
                if (failure === 'network') return route.abort('failed')
                return json({ erro: failure === 401 ? 'Token inválido' : failure === 403 ? 'Sem permissão' : 'Serviço indisponível' }, failure)
            }
            if (p === '/auth/perfil') return control.startupInvalid ? json({ erro: 'Token inválido' }, 401) : json({ ...admin, tipo: control.loginRole })
            if (p === '/auth/login') {
                const body = request.postDataJSON()
                assert.equal(body.email, 'admin@example.test')
                assert.equal(body.senha, 'local-fixture-password')
                return json({ token: 'fresh-fixture-' + ++control.issued, user: { ...admin, tipo: control.loginRole } })
            }
            if (p === '/auth/sair') return route.fulfill({ status: 204, headers })
            if (p === '/cidades' || p === '/cidades/admin' || p === '/admin/parceiros/cidades') return json(cities)
            if (p === '/atendimento') return json([{ _id: photos[0].id, upa: photos[0].name, cidade: 'guaruja', endereco: 'Endereço fictício QA', foto: photos[0].originalURL, tempo_minutos: 20, tempo_espera: '20 min', medicosPlantao: [] }])
            if (p === '/admin/avisos/publico') return json(null)
            if (p === '/admin/parceiros/revisoes' || p === '/admin/parceiros/empresas') return json({ items: [], next: null })
            if (p === '/admin/ajuda') return json(require('../../backend/data/admin-help.json'))
            return json([])
        }
        if (url.origin === origin) return route.continue()
        return json([])
    })
    await page.goto(origin)
    await page.locator('#conectaSplash').waitFor({ state: 'detached' })
    await page.locator('[data-city="guaruja"]').waitFor()
    if (kind === 'native') {
        await session(page, kind, 'old-fixture-token')
        if (startupInvalid) await page.evaluate(() => sincronizarPerfilSessao())
    }
    return { context, page, control, errors, dialogs, calls }
}

async function expectLogin(page, kind) {
    await page.waitForFunction(() => document.body.dataset.portalView === 'login')
    await page.locator('#portalSessionMessage').waitFor({ state: 'visible' })
    assert.match(await page.locator('#portalSessionMessage').innerText(), /sessão|entr[ae]/i)
    assert.equal((await currentSession(page, kind)).token, null)
    assert.equal((await currentSession(page, kind)).user, null)
    assert.equal(await page.locator('#adminHub').isVisible(), false)
    assert.equal(await page.locator('#portalSessionMessage').count(), 1)
}

async function login(page) {
    await page.locator('#email').fill('admin@example.test')
    await page.locator('#senha').fill('local-fixture-password')
    await page.locator('#loginBox').getByRole('button', { name: 'Entrar', exact: true }).click()
}

async function privateRequest(page, path, header = true) {
    return page.evaluate(async ({ path, header }) => {
        const token = typeof portalSession === 'undefined' ? localStorage.getItem('token') : portalSession.get('token')
        try { const response = await portalFetch(API + path, { headers: header ? { Authorization: token } : {} }); return response.status }
        catch { return 'network' }
    }, { path, header })
}

async function run(browser, kind, origin, width) {
    // The first render must discard stale cached identity without interrupting public entry.
    const startup = await setup(browser, kind, origin, width, true)
    try {
        await startup.page.waitForFunction(kind => !(kind === 'native' ? portalSession.get('token') : localStorage.getItem('token')), kind)
        assert.equal(await startup.page.locator('body').getAttribute('data-portal-view'), 'cities')
        assert.equal((await currentSession(startup.page, kind)).user, null)
        assert.deepEqual(startup.errors, [])
    } finally { await startup.context.close() }

    const { context, page, control, errors, dialogs } = await setup(browser, kind, origin, width)
    try {
        await page.locator('[data-city="guaruja"]').click()
        await page.locator('.unit-card').first().waitFor()
        for (const [section, heading] of [['publicidade', 'Publicidade'], ['cidades', 'Cidades e unidades']]) {
            control.failures.set('/cidades/admin', 401)
            await page.evaluate(section => abrirPainelAdmin(section), section)
            await expectLogin(page, kind)
            control.failures.clear()
            await login(page)
            await page.locator('#adminHub').getByRole('heading', { name: heading, exact: true }).waitFor()
            if (section === 'publicidade') await page.locator('#adminHub').getByRole('heading', { name: 'Revisão de campanhas', exact: true }).waitFor()
            else await page.locator('#adminHub').getByRole('button', { name: 'Nova cidade', exact: true }).waitFor()
            assert.equal(await page.locator('body').getAttribute('data-portal-view'), 'admin')
            assert.match((await currentSession(page, kind)).token, /^fresh-fixture-/)
        }

        const tokenBefore = (await currentSession(page, kind)).token
        for (const failure of [403, 503, 'network']) {
            control.failures.set('/admin/logs', failure)
            assert.equal(await privateRequest(page, '/admin/logs'), failure)
            assert.equal((await currentSession(page, kind)).token, tokenBefore)
            assert.equal(await page.locator('body').getAttribute('data-portal-view'), 'admin')
        }
        control.failures.clear()

        // Unauthenticated, partner and login requests must not expire the team's session.
        for (const p of ['/admin/logs', '/parceiros/conta', '/auth/login', '/auth/sair']) control.failures.set(p, 401)
        assert.equal(await privateRequest(page, '/admin/logs', false), 401)
        for (const p of ['/parceiros/conta', '/auth/login', '/auth/sair']) assert.equal(await privateRequest(page, p), 401)
        assert.equal((await currentSession(page, kind)).token, tokenBefore)
        control.failures.clear()

        // A request captured before a new login must not invalidate that newer login.
        const delayed = privateRequest(page, '/admin/logs?delayed=1')
        const deadline = Date.now() + 10000
        while (!control.pending && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5))
        assert.ok(control.pending, 'The delayed request must reach the fixture')
        await session(page, kind, 'newer-fixture-token')
        await control.pending()
        assert.equal(await delayed, 401)
        assert.equal((await currentSession(page, kind)).token, 'newer-fixture-token')

        // Parallel failures emit one expiry event and one login notice.
        const before = await page.evaluate(() => window.qaSessionExpiredEvents)
        control.failures.set('/admin/logs', 401)
        control.failures.set('/admin/usuarios', 401)
        await page.evaluate(async kind => {
            const token = kind === 'native' ? portalSession.get('token') : localStorage.getItem('token')
            await Promise.all(['/admin/logs', '/admin/usuarios'].map(p => portalFetch(API + p, { headers: { Authorization: token } })))
        }, kind)
        await expectLogin(page, kind)
        assert.equal(await page.evaluate(() => window.qaSessionExpiredEvents), before + 1)
        assert.equal(dialogs.some(message => /Token inválido|Token não enviado/i.test(message)), false)

        // A fresh login as a downgraded account must not reopen administration.
        control.failures.clear(); control.loginRole = 'usuario'
        await login(page)
        await page.waitForFunction(() => document.body.dataset.portalView === 'account')
        assert.equal(await page.locator('#adminHub').isVisible(), false)
        assert.equal((await currentSession(page, kind)).user.tipo, 'usuario')

        // Explicit sign-out handles an already-invalid token without an expiry detour.
        await session(page, kind, 'logout-fixture-token')
        control.failures.set('/auth/sair', 401)
        const beforeLogout = await page.evaluate(() => window.qaSessionExpiredEvents)
        await page.evaluate(() => logout())
        assert.equal((await currentSession(page, kind)).token, null)
        assert.equal(await page.locator('body').getAttribute('data-portal-view'), 'home')
        assert.equal(await page.evaluate(() => window.qaSessionExpiredEvents), beforeLogout)
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
        assert.deepEqual(errors, [])
        console.log(`${kind} ${width}px: stale startup, admin login return, one expiry notice, token race, preserved 403/503/network and logout verified`)
    } finally { await context.close() }
}

;(async () => {
    const browser = await chromium.launch({ channel: 'chrome' })
    try {
        for (const [kind, directory, widths] of [['web', 'frontend', [390, 1440]], ['native', 'mobile/public', [390]]]) {
            const { server, origin } = await serve(path.join(repo, directory))
            try { for (const width of widths) await run(browser, kind, origin, width) }
            finally { await new Promise(resolve => server.close(resolve)) }
        }
    } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
