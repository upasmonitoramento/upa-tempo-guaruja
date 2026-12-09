const mongoose = require("mongoose")

const MedicoPlantaoSchema = new mongoose.Schema({
    nome: {
        type: String,
        default: ""
    },

    especialidade: {
        type: String,
        default: "Clínico Geral"
    }
}, {
    _id: false
})

const EsperaEspecialidadeSchema = new mongoose.Schema({
    especialidade: { type: String, required: true, trim: true, maxlength: 120 },
    tempo_minutos: {
        type: Number,
        default: null,
        min: 0,
        max: 1440,
        validate: { validator: value => value === null || Number.isInteger(value), message: 'Informe minutos inteiros entre 0 e 1440.' }
    }
}, { _id: false })

const AtendimentoSchema = new mongoose.Schema({
    cidade: { type: String, default: 'guaruja', index: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
    telefone: { type: String, maxlength: 50 },
    tipoUnidade: { type: String, enum: ['upa', 'pronto-socorro'], default: 'upa' },
    atende24h: { type: Boolean, default: true },
    statusCadastro: { type: String, enum: ['ativo', 'inativo'], default: 'ativo' },
    dataMode: { type: String, enum: ['unavailable', 'demo', 'manual'] },
    fonteUrl: String,
    verificadoEm: String,

    upa: {
        type: String,
        required: true
    },

    endereco: String,

    // Campos antigos mantidos para compatibilidade
    medico: String,
    especialidade: String,

    // Novo formato: vários médicos de plantão
    medicosPlantao: {
        type: [MedicoPlantaoSchema],
        default: []
    },

    esperaPorEspecialidade: {
        type: [EsperaEspecialidadeSchema],
        default: [],
        validate: { validator: value => value.length <= 20, message: 'Informe até 20 especialidades.' }
    },

    tempo_espera: String,

    tempo_minutos: {
        type: Number,
        default: null
    },

    status: {
        type: String,
        enum: ["normal", "lotado", "critico", "desconhecido"],
        default: "desconhecido"
    },

    foto: String,

    lat: Number,
    lng: Number,

    data: {
        type: Date,
        default: Date.now
    }

}, {
    timestamps: true
})

AtendimentoSchema.index({ cidade: 1, statusCadastro: 1, upa: 1 })

module.exports = mongoose.model("Atendimento", AtendimentoSchema)
