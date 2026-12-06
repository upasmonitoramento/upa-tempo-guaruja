// Browser regression for real HTML renderers; no real API, account or storage calls.
// Requires Chrome and playwright-core on NODE_PATH, like the other browser checks.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright-core')
const root = path.resolve(__dirname, '../..')
const html = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8')

function productionFunction(name) {
    const start = html.indexOf('        function ' + name + '(')
    assert.ok(start >= 0, 'Production function exists: ' + name)
    const end = html.slice(start + 1).search(/\n        (?:async )?function /)
    assert.ok(end >= 0, 'Function boundary exists: ' + name)
    return html.slice(start, start + 1 + end)
}

async function main() {
    const browser = await chromium.launch({ channel: 'chrome' })
    try {
        const page = await browser.newPage()
        await page.route('**/*', route => route.fulfill({ status: 404, body: '' }))
        await page.setContent('<div id="adminUsuarios"></div><div id="adminPatrocinadores"></div><div id="adminAreasAds"></div><div id="probe"></div>')
        const names = ['escapeHTML', 'midiaAnuncio', 'arquivoPublicoURL', 'fotoUsuario', 'tipoBadge', 'statusBadge', 'fotoPatrocinador', 'formatarCPF', 'formatarCNPJ', 'formatarDocumentoPatrocinador', 'formatarData', 'formatarDataCurta', 'posicaoAnuncioTexto', 'tamanhoPresetTexto', 'statusPatrocinadorBadge', 'statusAreaAdsBadge', 'anunciosSelecionadosArea', 'nomeAnuncioArea', 'previewAreaAds', 'renderizarUsuariosAdmin', 'renderizarPatrocinadoresAdmin', 'renderizarAreasAdsAdmin']
        await page.addScriptTag({ content: `const API = 'https://portal.example.test'; let usuariosPorPagina=10,usuariosPaginaAtual=1,patrocinadoresPorPagina=10,patrocinadoresPaginaAtual=1;` + names.map(productionFunction).join('\n') })
        const payload = '<img src=x onerror="window.__xss++">'
        await page.evaluate(payload => {
            window.__xss = 0
            const id = '692000000000000000000001'
            renderizarUsuariosAdmin([{ _id: id, nome: payload, email: payload, cpf: payload, tipo: 'usuario' }])
            renderizarPatrocinadoresAdmin([{ _id: id, empresaNome: payload, responsavelNome: payload, email: payload, tipoDocumentoResponsavel: 'cnpj', documentoResponsavel: payload, logo: 'https://media.example.test/logo.webp' }])
            renderizarAreasAdsAdmin([{ _id: id, nome: payload, posicao: payload, larguraPx: 220, alturaPx: 100, anunciosAtuais: [{ _id: id, nome: payload, patrocinador: { empresaNome: payload }, midia: 'https://media.example.test/a" onerror="window.__xss++', tipoMidia: 'imagem' }] }])
            const probe = document.getElementById('probe')
            probe.innerHTML = formatarCPF(payload) + formatarCNPJ(payload) + formatarDocumentoPatrocinador('unknown', payload) + tamanhoPresetTexto(payload)
        }, payload)
        // Trigger any inserted event handlers deterministically, without relying on network timing.
        await page.evaluate(() => document.querySelectorAll('img').forEach(img => img.dispatchEvent(new Event('error'))))
        assert.equal(await page.evaluate(() => window.__xss), 0, 'Stored text and preview URLs must not execute handlers')
        assert.equal(await page.locator('[onerror]').count(), 0, 'Data must not create inline event handlers')
        assert.equal(await page.locator('#probe img').count(), 0, 'Invalid document fields must remain text')
        assert.ok((await page.locator('#adminUsuarios').innerText()).includes(payload))
        assert.ok((await page.locator('#adminAreasAds').innerText()).includes(payload))
        const sources = await page.locator('img').evaluateAll(images => images.map(img => img.getAttribute('src')))
        assert.ok(sources.every(src => src === '/images/unit-placeholder.svg' || /^https:\/\//.test(src)))
        assert.equal(await page.evaluate(() => arquivoPublicoURL('https://user:password@media.example.test/a.png')), '/images/unit-placeholder.svg')
        assert.equal(await page.evaluate(() => arquivoPublicoURL('legacy-photo.jpg')), 'https://portal.example.test/uploads/legacy-photo.jpg')

        // These scripts are scoped IIFEs; load their actual URL validators without exposing app sessions.
        for (const filename of ['partner.js', 'partner-admin.js', 'comercial.js']) {
            const script = fs.readFileSync(path.join(root, 'frontend', filename), 'utf8')
            const validator = script.split('\n').find(line => line.includes(filename === 'comercial.js' ? 'const safeInvoice =' : 'const safeDestination ='))
            assert.ok(validator, filename + ' validates navigation URLs')
            const results = await page.evaluate(source => {
                const validate = new Function(source + '; return ' + (source.includes('safeInvoice') ? 'safeInvoice' : 'safeDestination'))()
                return ['javascript:window.__xss++', 'data:text/html,<script>alert(1)</script>', 'https://user:password@example.test/', 'https://example.test/path', 'https://www.asaas.com/i/example'].map(validate)
            }, validator)
            assert.deepEqual(results.slice(0, 3), ['', '', ''], filename + ' blocks executable or credential URLs')
            assert.equal(results[3], filename === 'comercial.js' ? '' : 'https://example.test/path')
            assert.equal(results[4], 'https://www.asaas.com/i/example')
        }
        console.log('XSS checks passed: user, sponsor, ad-space names, malformed documents, preview URLs and partner/payment links')
    } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
