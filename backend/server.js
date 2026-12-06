if (process.env.PORTAL_COMERCIAL_LOCAL !== "1") {
    require("dotenv").config({ path: require("path").join(__dirname, ".env") })
}
const conectarBanco = require("./db")

const express = require("express")
const cors = require("cors")
const helmet = require("helmet")
const rateLimit = require("express-rate-limit")
const path = require("path")

const app = express()

// ==========================================
// CONFIGURAÇÃO PARA RAILWAY / PROXY
// ==========================================
// Necessário para o express-rate-limit funcionar corretamente em hospedagens como Railway
app.set("trust proxy", 1)

// ==========================================
// SEGURANÇA BÁSICA
// ==========================================
app.use(cors({ exposedHeaders: ["X-Portal-Commercial-Mode"] }))

app.use(helmet({
    contentSecurityPolicy: process.env.PORTAL_COMERCIAL_LOCAL === "1" ? false : undefined,
    crossOriginResourcePolicy: {
        policy: "cross-origin"
    }
}))

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    message: {
        erro: "Muitas requisições. Tente novamente em alguns minutos."
    }
})

app.use(limiter)

// ==========================================
// CONFIGURAÇÕES
// ==========================================
app.use(express.json({ limit: '100kb', strict: true }))

if ((require.main === module || process.env.PORTAL_COMERCIAL_LOCAL === "1") && process.env.PORTAL_COMERCIAL_TESTE === "1") {
    app.use(express.static(path.join(__dirname, "..", "frontend")))
}

app.use(async (req, res, next) => {
    try {
        await conectarBanco()
        next()
    } catch (erro) {
        console.error("Falha de conexão com MongoDB:", erro.name)
        res.status(503).json({ erro: "Banco de dados temporariamente indisponível." })
    }
})

// liberar acesso às imagens/vídeos da pasta uploads
app.use("/uploads", express.static(path.join(__dirname, "uploads")))

// ==========================================
// ROTAS
// ==========================================
const authRoutes = require("./routes/auth")
app.use("/auth", authRoutes)
app.use('/parceiros', require('./routes/parceiros'))
app.use('/admin/parceiros', require('./routes/partnerAdmin'))

const atendimentoRoutes = require("./routes/atendimento")
app.use("/atendimento", atendimentoRoutes)
app.use("/cidades", require("./routes/cidades"))

const adminRoutes = require("./routes/admin")
app.use("/admin/avisos", require("./routes/avisos"))
app.use("/admin/ajuda", require("./routes/ajuda"))
app.use("/admin", adminRoutes)

const patrocinadoresRoutes = require("./routes/patrocinadores")
app.use("/patrocinadores", patrocinadoresRoutes)

const anunciosRoutes = require("./routes/anuncios")
app.use("/anuncios", anunciosRoutes)

const areasAdsRoutes = require("./routes/areasAds")
app.use("/areas-ads", areasAdsRoutes)
app.use("/comercial", require("./routes/comercial"))

// ==========================================
// ROTA TESTE
// ==========================================
app.get("/", (req, res) => {
    res.send("API rodando")
})

app.use(require('./middlewares/apiError'))

// ==========================================
// SUBIR SERVIDOR
// ==========================================
const PORT = process.env.PORT || 3000

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Servidor rodando na porta ${PORT}`)
    })
}

module.exports = app
