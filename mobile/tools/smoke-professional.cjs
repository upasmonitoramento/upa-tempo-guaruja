// Local fixtures and accessibility checks. Never submits data to production.
const http = require('node:http'),
    fs = require('node:fs'),
    path = require('node:path'),
    assert = require('node:assert/strict')
const { chromium } = require('playwright-core'),
    axe = require('axe-core')
const dir = path.resolve(__dirname, '../../frontend'),
    out = path.resolve(__dirname, '../../../tmp/professional-review'),
    catalog = require('../../backend/data/cities.json'),
    help = require('../../backend/data/admin-help.json')
fs.mkdirSync(out, { recursive: true })
const mime = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.json': 'application/json',
}
const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname,
        f = path.resolve(
            dir,
            '.' + (pathname === '/' ? '/index.html' : pathname),
        )
    if (!f.startsWith(dir + path.sep)) return res.writeHead(403).end()
    try {
        res.writeHead(200, {
            'Content-Type': mime[path.extname(f)] || 'application/octet-stream',
        }).end(fs.readFileSync(f))
    } catch {
        res.writeHead(404).end()
    }
})
;(async () => {
    await new Promise((r) => server.listen(0, '127.0.0.1', r))
    const origin = 'http://127.0.0.1:' + server.address().port,
        browser = await chromium.launch({ channel: 'chrome' }),
        reports = []
    async function scan(page, name, scope) {
        await page.addScriptTag({ content: axe.source })
        const result = await page.evaluate(
            async (scope) =>
                axe.run(scope || document, {
                    runOnly: {
                        type: 'tag',
                        values: [
                            'wcag2a',
                            'wcag2aa',
                            'wcag21a',
                            'wcag21aa',
                            'wcag22aa',
                        ],
                    },
                }),
            scope,
        )
        reports.push({
            name,
            violations: result.violations.map((v) => ({
                id: v.id,
                impact: v.impact,
                help: v.help,
                nodes: v.nodes.map((n) => ({
                    target: n.target,
                    summary: n.failureSummary,
                })),
            })),
            incomplete: result.incomplete.map((v) => v.id),
        })
        return result.violations
    }
    try {
        for (const width of [390, 1440]) {
            const context = await browser.newContext({
                    viewport: { width, height: 900 },
                    serviceWorkers: 'block',
                    reducedMotion: 'reduce',
                }),
                page = await context.newPage(),
                errors = []
            page.setDefaultTimeout(10000)
            page.on('pageerror', (e) => errors.push(e.message))
            const user = {
                _id: '692000000000000000000001',
                nome: 'Administrador de exemplo',
                email: 'admin@example.test',
                cpf: '00000000000',
                tipo: 'admin',
                status: 'ativo',
            }
            await context.route('**/*', (route) => {
                const req = route.request(),
                    u = new URL(req.url()),
                    p = u.pathname,
                    headers = {
                        'Access-Control-Allow-Origin': '*',
                        'Access-Control-Allow-Headers':
                            'authorization,content-type',
                        'Access-Control-Allow-Methods': 'GET,OPTIONS',
                    }
                const json = (body) => route.fulfill({ json: body, headers })
                if (req.method() === 'OPTIONS')
                    return route.fulfill({ status: 204, headers })
                if (p === '/cidades' || p === '/cidades/admin')
                    return json(
                        catalog.cities.map((c) => ({
                            ...c,
                            quantidadeUnidades: c.slug === 'santos' ? 3 : 0,
                            unidadesSemDados: c.slug === 'santos' ? 3 : 0,
                        })),
                    )
                if (p === '/atendimento')
                    return json(
                        catalog.units.filter((u) => u.cidade === 'santos'),
                    )
                if (p === '/admin/avisos/publico') return json(null)
                if (p === '/auth/perfil') return json(user)
                if (p === '/admin/ajuda') return json(help)
                if (['/anuncios/publicos', '/areas-ads/publicas'].includes(p))
                    return json([])
                if (u.origin === origin) return route.continue()
                return json([])
            })
            for (const file of [
                'sobre.html',
                'privacidade.html',
                'termos.html',
                'acessibilidade.html',
                'contato.html',
            ]) {
                await page.goto(origin + '/' + file)
                assert.equal(await page.locator('h1').count(), 1)
                assert.equal(
                    (await page
                        .locator(
                            'a[href^="mailto:upasmonitoramento@gmail.com"]',
                        )
                        .count()) > 0,
                    true,
                )
                assert.ok(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth <=
                            innerWidth + 1,
                    ),
                )
                await scan(page, width + ' ' + file)
            }
            await page.goto(origin)
            await page.locator('#conectaSplash').waitFor({ state: 'detached' })
            await page.locator('[data-city=santos]').waitFor()
            await scan(page, width + ' city selection')
            await page.screenshot({
                path: path.join(out, 'entry-' + width + '.png'),
            })
            await page.locator('[data-city=santos]').click()
            await page
                .getByRole('heading', { name: 'Saúde de Santos', exact: true })
                .waitFor()
            await scan(page, width + ' Santos home')
            assert.ok(
                !(await page.locator('#cardsContainer').innerText()).includes(
                    '0 min',
                ),
            )
            await page.evaluate(() => {
                localStorage.setItem(
                    'user',
                    JSON.stringify({
                        id: 'qa',
                        cpf: '00000000000',
                        nome: 'QA',
                        tipo: 'admin',
                    }),
                )
                getUser()
            })
            assert.equal(
                await page.evaluate(
                    () => JSON.parse(localStorage.getItem('user')).cpf,
                ),
                undefined,
                'Legacy CPF must be removed from storage',
            )
            await page.evaluate((user) => {
                salvarUsuarioLocal(user)
                localStorage.setItem('token', 'fixture-admin')
            }, user)
            await page.evaluate(() => abrirPerfil())
            assert.equal(
                await page.locator('#perfilCpf').inputValue(),
                '000.000.000-00',
                'Authenticated profile must still display its CPF',
            )
            assert.equal(
                await page.evaluate(
                    () => JSON.parse(localStorage.getItem('user')).cpf,
                ),
                undefined,
            )
            await page.evaluate(() => abrirPainelAdmin())
            await page
                .locator('#adminHub')
                .getByRole('heading', { name: 'Visão geral', exact: true })
                .waitFor()
            if (width < 760)
                await page
                    .locator('#adminHub')
                    .getByRole('button', { name: 'Mais', exact: true })
                    .click()
            await page
                .locator('#adminHub')
                .getByRole('button', { name: 'Ajuda', exact: true })
                .click()
            await page
                .getByLabel('O que você quer fazer?', { exact: true })
                .waitFor()
            await page
                .getByLabel('O que você quer fazer?', { exact: true })
                .fill('cortesia')
            assert.ok((await page.locator('.admin-help-article').count()) > 0)
            await page.locator('.admin-help-article summary').first().focus()
            await page.keyboard.press('Enter')
            assert.equal(
                (await page
                    .locator('.admin-help-article')
                    .first()
                    .getAttribute('open')) !== null,
                true,
            )
            await scan(page, width + ' admin help', '#adminHub')
            await page.screenshot({
                path: path.join(out, 'help-' + width + '.png'),
                fullPage: true,
            })
            assert.deepEqual(errors, [])
            await context.close()
            console.log(
                width +
                    'px: legal pages, keyboard help, profile and CPF minimization verified',
            )
        }
        fs.writeFileSync(
            path.join(out, 'axe-report.json'),
            JSON.stringify({ version: axe.version, reports }, null, 2),
        )
        const failures = reports.filter((r) => r.violations.length)
        console.log('Axe WCAG checks:', JSON.stringify(failures))
        assert.equal(
            failures.length,
            0,
            'Review the accessibility report before publication',
        )
    } finally {
        await browser.close()
        await new Promise((r) => server.close(r))
    }
})().catch((e) => {
    console.error(e)
    server.close()
    process.exitCode = 1
})
