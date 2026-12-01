const mongoose = require('mongoose')
const schema = new mongoose.Schema({
    _id: { type: String, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
    slug: { type: String, required: true, immutable: true, unique: true },
    nome: { type: String, required: true, maxlength: 100 },
    uf: { type: String, required: true, minlength: 2, maxlength: 2 },
    estado: { type: String, enum: ['draft', 'published'], default: 'draft' }
}, { timestamps: true })
module.exports = mongoose.models.Cidade || mongoose.model('Cidade', schema)
