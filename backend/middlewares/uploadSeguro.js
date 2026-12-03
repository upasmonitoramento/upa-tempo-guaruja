const multer = require("multer")
const path = require("path")
const sharp = require("sharp")

const { uploadArquivoR2 } = require("../config/r2")

const MAX_IMAGE_PIXELS = 20000000

async function normalizarImagem(file, limiteMB) {
    if (!file.mimetype.startsWith("image/")) return
    const expected = { ".jpg": "jpeg", ".jpeg": "jpeg", ".png": "png", ".webp": "webp" }[path.extname(file.originalname || "").toLowerCase()]
    const bytes = file.buffer
    const signatureMatches = Buffer.isBuffer(bytes) && (
        expected === "jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ||
        expected === "png" && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
        expected === "webp" && bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP"
    )
    if (!signatureMatches) throw Object.assign(new Error("A imagem não corresponde ao formato informado. Exporte novamente em JPG, PNG ou WEBP."), { status: 400 })
    const options = { limitInputPixels: MAX_IMAGE_PIXELS, animated: false, failOn: "warning" }
    let converted
    try {
        const metadata = await sharp(file.buffer, options).metadata()
        if (!expected || metadata.format !== expected) {
            throw new Error("A imagem não corresponde ao formato informado. Exporte novamente em JPG, PNG ou WEBP.")
        }
        if (!metadata.width || !metadata.height || metadata.width * metadata.height > MAX_IMAGE_PIXELS) {
            throw new Error("A imagem deve ter no máximo 20 milhões de pixels.")
        }
        if (metadata.pages > 1) throw new Error("Use uma imagem estática. Para animação em anúncio, envie um vídeo permitido.")
        // Sharp strips metadata by default. Rotate applies EXIF orientation before it is removed.
        converted = await sharp(file.buffer, options).rotate().webp({ quality: 85, effort: 4 }).toBuffer()
    } catch (error) {
        const message = /formato informado|20 milhões|imagem estática/.test(error.message) ? error.message
            : /pixel limit/i.test(error.message) ? "A imagem deve ter no máximo 20 milhões de pixels."
            : "Não foi possível ler a imagem. Exporte novamente em JPG, PNG ou WEBP."
        throw Object.assign(new Error(message), { status: 400 })
    }
    if (converted.length > limiteMB * 1024 * 1024) {
        throw Object.assign(new Error(`A imagem final excede ${limiteMB} MB. Simplifique ou reduza a resolução e envie novamente.`), { status: 400 })
    }
    file.buffer = converted
    file.size = converted.length
    file.originalname = "imagem.webp"
    file.mimetype = "image/webp"
}

// ==========================================
// TIPOS PERMITIDOS
// ==========================================
const imagensPermitidas = {
    ".jpg": ["image/jpeg"],
    ".jpeg": ["image/jpeg"],
    ".png": ["image/png"],
    ".webp": ["image/webp"]
}

const midiasAnuncioPermitidas = {
    ".jpg": ["image/jpeg"],
    ".jpeg": ["image/jpeg"],
    ".png": ["image/png"],
    ".webp": ["image/webp"],
    ".mp4": ["video/mp4"],
    ".webm": ["video/webm"]
}

// ==========================================
// FILTRO DE ARQUIVO
// ==========================================
function criarFiltro(tiposPermitidos, mensagemFormatos) {
    return (req, file, cb) => {
        const extensao = path.extname(file.originalname || "").toLowerCase()
        const mimetype = file.mimetype

        const tiposDaExtensao = tiposPermitidos[extensao]

        if (!tiposDaExtensao) {
            return cb(new Error(`Formato de arquivo não permitido. Use ${mensagemFormatos}.`))
        }

        if (!tiposDaExtensao.includes(mimetype)) {
            return cb(new Error("Tipo de arquivo inválido ou suspeito."))
        }

        cb(null, true)
    }
}

// ==========================================
// CRIA UPLOAD SEGURO COM CLOUDFLARE R2
// ==========================================
function criarUploadSeguro({ prefixo, pasta, limiteMB, tiposPermitidos, mensagemFormatos }) {
    const upload = multer({
        storage: multer.memoryStorage(),

        limits: {
            fileSize: limiteMB * 1024 * 1024
        },

        fileFilter: criarFiltro(tiposPermitidos, mensagemFormatos)
    })

    return (campo) => {
        return (req, res, next) => {
            upload.single(campo)(req, res, async (err) => {
                if (err) {
                    if (err.code === "LIMIT_FILE_SIZE") {
                        return res.status(400).json({
                            erro: `Arquivo muito grande. O limite é ${limiteMB} MB.`
                        })
                    }

                    return res.status(400).json({
                        erro: err.message || "Erro ao enviar arquivo."
                    })
                }

                try {
                    if (req.file) {
                        await normalizarImagem(req.file, limiteMB)
                        const enviado = await uploadArquivoR2(req.file, {
                            pasta,
                            prefixo
                        })

                        // Mantém compatibilidade com as rotas antigas.
                        // Onde o sistema usa req.file.filename, agora receberá a URL pública do R2.
                        req.file.filename = enviado.url
                        req.file.r2Url = enviado.url
                        req.file.r2Key = enviado.key
                    }

                    next()
                } catch (erroUpload) {
                    if (erroUpload.status === 400) return res.status(400).json({ erro: erroUpload.message })
                    // Do not log buffers, file metadata, credentials or provider request details.
                    console.error("Erro ao enviar arquivo para o Cloudflare R2:", erroUpload.name)

                    return res.status(500).json({
                        erro: "Erro ao enviar arquivo para o armazenamento. Tente novamente."
                    })
                }
            })
        }
    }
}

// ==========================================
// EXPORTA UPLOADS PRONTOS
// ==========================================
const uploadFotoPerfil = criarUploadSeguro({
    prefixo: "perfil",
    pasta: "perfis",
    limiteMB: 2,
    tiposPermitidos: imagensPermitidas,
    mensagemFormatos: "JPG, JPEG, PNG ou WEBP"
})("foto")

const uploadFotoAtendimento = criarUploadSeguro({
    prefixo: "atendimento",
    pasta: "atendimentos",
    limiteMB: 4,
    tiposPermitidos: imagensPermitidas,
    mensagemFormatos: "JPG, JPEG, PNG ou WEBP"
})("foto")

const uploadLogoPatrocinador = criarUploadSeguro({
    prefixo: "patrocinador",
    pasta: "patrocinadores",
    limiteMB: 3,
    tiposPermitidos: imagensPermitidas,
    mensagemFormatos: "JPG, JPEG, PNG ou WEBP"
})("logo")

const uploadMidiaAnuncio = criarUploadSeguro({
    prefixo: "anuncio",
    pasta: "anuncios",
    limiteMB: 4,
    tiposPermitidos: midiasAnuncioPermitidas,
    mensagemFormatos: "JPG, JPEG, PNG, WEBP, MP4 ou WEBM"
})("midia")

module.exports = {
    uploadFotoPerfil,
    uploadFotoAtendimento,
    uploadLogoPatrocinador,
    uploadMidiaAnuncio
}
