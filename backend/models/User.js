const mongoose = require("mongoose")
const { isOwner } = require("../config/owner")

const UserSchema = new mongoose.Schema({
    cidadesPermitidas: { type: [String], default: undefined },
    unidadesPermitidas: { type: [mongoose.Schema.Types.ObjectId], default: undefined },


    nome: String,

    email: {
        type: String,
        unique: true
    },

    senha: { type: String, select: false },
    sessionVersion: { type: Number, default: 0, select: false },

    cpf: {
        type: String,
        unique: true
    },

    foto: String,

    data_nascimento: Date,

    tipo: {
        type: String,
        default: "usuario" // usuario | funcionario | admin
    },

    // 🔥 CONTROLE ADMINISTRATIVO
    status: {
        type: String,
        default: "ativo" // ativo | suspenso | banido | removido
    },

    suspensoAte: Date,

    banidoEm: Date,

    removidoEm: Date

}, {
    timestamps: true,
    toJSON: { transform(document, value) {
        delete value.senha
        delete value.sessionVersion
        return value
    } }
})

UserSchema.pre("validate", function () {
    if (isOwner(this._id)) {
        this.tipo = "admin"
        this.status = "ativo"
        this.suspensoAte = null
        this.banidoEm = null
        this.removidoEm = null
    }
})

module.exports = mongoose.model("User", UserSchema)
