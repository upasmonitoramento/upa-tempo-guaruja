// Keep parser, database and provider diagnostics out of public responses.
module.exports = (error, req, res, next) => {
    if (res.headersSent) return next(error)
    const status = error.type === 'entity.too.large' ? 413
        : error.type === 'entity.parse.failed' ? 400 : 500
    console.error('Falha de API:', status, error.name || 'Error')
    res.status(status).json({ erro: status === 413 ? 'Requisição muito grande.'
        : status === 400 ? 'JSON inválido.' : 'Não foi possível concluir. Tente novamente.' })
}
