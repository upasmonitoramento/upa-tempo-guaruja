const test = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const sharp = require('sharp')
const { randomBytes } = require('node:crypto')
const { S3Client } = require('@aws-sdk/client-s3')
const { uploadFotoPerfil, uploadFotoAtendimento, uploadLogoPatrocinador, uploadMidiaAnuncio } = require('../middlewares/uploadSeguro')

test('uploads validam imagem real e removem metadados privados antes de enviar ao R2', async t => {
    Object.assign(process.env, { R2_BUCKET_NAME: 'test-bucket', R2_ENDPOINT: 'https://test.invalid', R2_ACCESS_KEY_ID: 'test', R2_SECRET_ACCESS_KEY: 'test', R2_PUBLIC_URL: 'https://media.example.test' })
    const uploads = []
    t.mock.method(S3Client.prototype, 'send', async command => {
        assert.equal(command.input.Bucket, 'test-bucket')
        uploads.push({ ...command.input, Body: Buffer.from(command.input.Body) })
        return {}
    })
    const app = express()
    for (const [path, middleware] of [['perfil', uploadFotoPerfil], ['atendimento', uploadFotoAtendimento], ['logo', uploadLogoPatrocinador], ['midia', uploadMidiaAnuncio]]) {
        app.post('/' + path, middleware, (req, res) => res.json({ url: req.file?.filename, type: req.file?.mimetype, bytes: req.file?.size }))
    }
    const server = app.listen(0, '127.0.0.1')
    await new Promise(resolve => server.once('listening', resolve))
    t.after(() => new Promise(resolve => server.close(resolve)))
    const base = `http://127.0.0.1:${server.address().port}`
    async function send(path, field, name, type, bytes) {
        const form = new FormData()
        form.append(field, new Blob([bytes], { type }), name)
        return fetch(base + path, { method: 'POST', body: form })
    }
    const png = await sharp({ create: { width: 80, height: 40, channels: 4, background: { r: 21, g: 84, b: 181, alpha: 0.3 } } }).png().toBuffer()
    assert.equal((await send('/perfil', 'foto', 'foto.html', 'text/html', '<script>test</script>')).status, 400)
    assert.equal((await send('/perfil', 'foto', 'foto.jpg', 'image/png', png)).status, 400)
    assert.equal((await send('/perfil', 'foto', 'foto.jpg', 'image/jpeg', png)).status, 400)
    assert.equal((await send('/perfil', 'foto', 'foto.png', 'image/png', '<script>disguised</script>')).status, 400)
    assert.equal((await send('/perfil', 'foto', 'foto.png', 'image/png', png.subarray(0, 40))).status, 400)
    assert.equal((await send('/perfil', 'foto', 'foto.jpg', 'image/jpeg', new Uint8Array(2 * 1024 * 1024 + 1))).status, 400)
    assert.equal((await send('/midia', 'midia', 'video.mp4', 'video/mp4', new Uint8Array(4 * 1024 * 1024 + 1))).status, 400)
    assert.equal((await send('/perfil', 'outroCampo', 'foto.png', 'image/png', png)).status, 400)
    const multiple = new FormData()
    multiple.append('foto', new Blob([png], { type: 'image/png' }), 'a.png')
    multiple.append('foto', new Blob([png], { type: 'image/png' }), 'b.png')
    assert.equal((await fetch(base + '/perfil', { method: 'POST', body: multiple })).status, 400)
    const huge = await sharp({ create: { width: 5001, height: 4000, channels: 3, background: '#1554b5' } }).png().toBuffer()
    const hugeResponse = await send('/perfil', 'foto', 'grande.png', 'image/png', huge)
    assert.equal(hugeResponse.status, 400)
    assert.match((await hugeResponse.json()).erro, /20 milhões/)
    // A small, low-quality JPEG can expand beyond the permitted storage size when normalized.
    const compressedNoise = await sharp(randomBytes(3200 * 2400 * 3), { raw: { width: 3200, height: 2400, channels: 3 } }).jpeg({ quality: 10 }).toBuffer()
    assert.ok(compressedNoise.length < 2 * 1024 * 1024)
    const expandedResponse = await send('/perfil', 'foto', 'ruido.jpg', 'image/jpeg', compressedNoise)
    assert.equal(expandedResponse.status, 400)
    assert.match((await expandedResponse.json()).erro, /imagem final excede 2 MB/)
    assert.equal(uploads.length, 0, 'Invalid files must be rejected before a storage request')

    const privateJpeg = await sharp({ create: { width: 24, height: 12, channels: 3, background: '#1554b5' } }).withMetadata({
        orientation: 6,
        exif: { IFD0: { Artist: 'Private test artist', ImageDescription: 'Private description' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '23/1 57/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '46/1 20/1 0/1' } }
    }).jpeg().toBuffer()
    assert.ok((await sharp(privateJpeg).metadata()).exif, 'The fixture must contain metadata before upload')
    let response = await send('/perfil', 'foto', 'foto.jpg', 'image/jpeg', privateJpeg)
    assert.equal(response.status, 200, await response.clone().text())
    const saved = await response.json()
    assert.match(saved.url, /^https:\/\/media\.example\.test\/perfis\/.+\.webp$/)
    assert.equal(saved.type, 'image/webp')
    assert.equal(saved.bytes, uploads[0].Body.length)
    const metadata = await sharp(uploads[0].Body).metadata()
    assert.deepEqual([metadata.width, metadata.height], [12, 24], 'Apply orientation without cropping or resizing')
    assert.equal(metadata.exif, undefined)
    assert.equal(metadata.icc, undefined)
    assert.equal(metadata.xmp, undefined)
    assert.equal(metadata.orientation, undefined)
    assert.equal(metadata.format, 'webp')
    assert.equal(uploads[0].ContentType, 'image/webp')
    assert.equal(uploads[0].Body.includes(Buffer.from('Private test artist')), false)

    for (const [path, field] of [['logo', 'logo'], ['atendimento', 'foto'], ['midia', 'midia']]) {
        response = await send('/' + path, field, 'arte.png', 'image/png', png)
        assert.equal(response.status, 200, await response.clone().text())
        const output = await sharp(uploads.at(-1).Body).metadata()
        assert.deepEqual([output.width, output.height], [80, 40])
        assert.equal(output.hasAlpha, true, 'Logo and artwork transparency must survive normalization')
        assert.equal(output.exif, undefined)
        assert.match(uploads.at(-1).Key, /\.webp$/)
    }
    const webm = require('./partner-video.fixture')
    response = await send('/midia', 'midia', 'video.webm', 'video/webm', webm)
    assert.equal(response.status, 200)
    assert.equal(uploads.at(-1).ContentType, 'video/webm')
    assert.deepEqual(uploads.at(-1).Body, webm, 'Video handling is unchanged by the image privacy fix')
    assert.match(uploads.at(-1).Key, /\.webm$/)

    const errors = []
    t.mock.method(console, 'error', (...args) => errors.push(args))
    t.mock.method(S3Client.prototype, 'send', async () => { throw Object.assign(new Error('provider details must remain private'), { buffer: png, request: { token: 'private-provider-token' } }) })
    const failedStorage = await send('/perfil', 'foto', 'foto.png', 'image/png', png)
    assert.equal(failedStorage.status, 500)
    assert.deepEqual(errors, [['Erro ao enviar arquivo para o Cloudflare R2:', 'Error']])
    assert.equal(JSON.stringify(await failedStorage.json()).includes('provider'), false)
})
