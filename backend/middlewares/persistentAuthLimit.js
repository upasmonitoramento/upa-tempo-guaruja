const crypto = require('node:crypto')
const Attempt = require('../models/AuthAttempt')
const { ipKeyGenerator } = require('express-rate-limit')

let indexReady
async function ensureExpiryIndex() {
    // Production deliberately disables autoIndex. Provision only this new TTL index.
    if (!indexReady) indexReady = Attempt.collection.createIndex(
        { expiresAt: 1 }, { expireAfterSeconds: 0, name: 'auth_attempt_expiry' }
    )
    try { await indexReady } catch (error) { indexReady = undefined; throw error }
}

const emailSubject = req => typeof req.body?.email === 'string' && req.body.email.length <= 160
    ? req.body.email.trim().toLowerCase() : null
const ipSubject = req => ipKeyGenerator(req.ip || req.socket?.remoteAddress || 'unknown')

function persistentAuthLimit(scope, { ipLimit, emailLimit, windowMs = 15 * 60000 }) {
    return async (req, res, next) => {
        if (!process.env.JWT_SECRET) return res.status(503).json({ erro: 'Autenticação temporariamente indisponível.' })
        const now = Date.now(), bucket = Math.floor(now / windowMs)
        const expiresAt = new Date((bucket + 2) * windowMs)
        const rules = [[ipSubject(req), ipLimit, 'ip'], [emailSubject(req), emailLimit, 'email']]
        try {
            await ensureExpiryIndex()
            for (const [subject, limit, kind] of rules) {
                if (!subject || !limit) continue
                const key = crypto.createHmac('sha256', process.env.JWT_SECRET)
                    .update(JSON.stringify([scope, kind, subject, bucket])).digest('hex')
                const update = { $inc: { attempts: 1 }, $setOnInsert: { expiresAt } }
                let row
                try {
                    row = await Attempt.findOneAndUpdate({ _id: key }, update, { upsert: true, returnDocument: 'after' })
                } catch (error) {
                    // An upsert race cannot make another instance's limit disappear.
                    if (error.code !== 11000) throw error
                    row = await Attempt.findOneAndUpdate({ _id: key }, { $inc: { attempts: 1 } }, { returnDocument: 'after' })
                }
                if (!row || !Number.isFinite(row.attempts)) throw new Error('Unavailable authentication counter')
                if (row.attempts > limit) {
                    res.set('Retry-After', String(Math.max(1, Math.ceil(((bucket + 1) * windowMs - now) / 1000))))
                    return res.status(429).json({ erro: 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.' })
                }
            }
            next()
        } catch (error) {
            console.error('Limite de autenticação indisponível:', error.name)
            res.status(503).json({ erro: 'Não foi possível validar o acesso agora. Tente novamente mais tarde.' })
        }
    }
}

module.exports = persistentAuthLimit
