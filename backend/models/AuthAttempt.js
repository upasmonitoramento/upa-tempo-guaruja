const mongoose = require('mongoose')

// Keys are HMAC digests of the scope, subject and time window, never raw emails/IPs.
const schema = new mongoose.Schema({
    _id: String,
    attempts: { type: Number, required: true },
    expiresAt: { type: Date, required: true }
}, { versionKey: false })
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'auth_attempt_expiry' })

module.exports = mongoose.model('AuthAttempt', schema)
