/* Authenticated administrator tutorials. Article text is fetched from the protected API. */
(() => {
    'use strict'
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
    const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
    let requestGeneration = 0
    window.renderAdminHelp = async container => {
        const generation = ++requestGeneration
        const view = document.createElement('section')
        view.className = 'admin-help'
        view.setAttribute('aria-labelledby', 'adminHelpHeading')
        view.innerHTML = '<h2 id="adminHelpHeading">Como podemos ajudar?</h2><p class="admin-help-loading" role="status">Carregando os tutoriais…</p>'
        container.replaceChildren(view)
        const current = () => generation === requestGeneration && view.isConnected && container.contains(view)
        try {
            const response = await portalFetch(API + '/admin/ajuda', {
                headers: { Authorization: localStorage.getItem('token') || '' },
                cache: 'no-store', signal: AbortSignal.timeout(20000)
            })
            const data = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(data.erro || (response.status === 401 ? 'Entre novamente com sua conta administradora para abrir a ajuda.' : response.status === 403 ? 'Esta ajuda é exclusiva de administradores.' : 'Não foi possível carregar os tutoriais. Tente novamente.'))
            if (!current()) return
            const articles = Array.isArray(data.articles) ? data.articles.filter(article => article && typeof article.id === 'string' && typeof article.title === 'string' && typeof article.category === 'string' && Array.isArray(article.steps)) : []
            const categories = [...new Set(articles.map(article => article.category))]
            let selected = '', query = ''
            const icon = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>'
            view.innerHTML = `<header class="admin-help-heading"><h2 id="adminHelpHeading">Como podemos ajudar?</h2><p>Busque uma dúvida ou escolha um assunto. Os tutoriais mostram os passos do painel atual.</p></header><form class="admin-help-search" role="search"><label for="adminHelpSearch">O que você quer fazer?</label><div>${icon}<input id="adminHelpSearch" type="search" maxlength="120" autocomplete="off" placeholder="Ex.: cadastrar cidade, anunciar, liberar acesso"><button type="button" data-help-clear>Limpar</button></div></form><div class="admin-help-filters" role="group" aria-label="Assuntos da ajuda"><button type="button" data-help-category="" aria-pressed="true">Todos os assuntos</button>${categories.map(category => `<button type="button" data-help-category="${esc(category)}" aria-pressed="false">${esc(category)}</button>`).join('')}</div><p class="admin-help-result-count" role="status" aria-live="polite" aria-atomic="true"></p><div class="admin-help-results"></div><aside class="admin-help-support"><h3>A dúvida continua?</h3><p>Escreva para <a href="mailto:upasmonitoramento@gmail.com?subject=Ajuda%20com%20o%20painel%20Conecta%20Sa%C3%BAde">upasmonitoramento@gmail.com</a> com a área, a cidade, os passos e a mensagem de erro. Oculte dados pessoais de terceiros nas capturas. Não envie senhas, chaves, códigos privados ou informações de pacientes.</p><small>Ajuda por tutoriais e email. Esta área não é um chatbot de IA nem um canal de emergência médica.</small></aside><p class="admin-help-version">Tutoriais revisados em ${esc(data.updatedAt ? String(data.updatedAt).split('-').reverse().join('/') : 'data não informada')}.</p>`
            const input = view.querySelector('input'), results = view.querySelector('.admin-help-results'), count = view.querySelector('.admin-help-result-count')
            function renderResults() {
                const terms = normalize(query).split(/\s+/).filter(Boolean)
                const rows = articles.filter(article => (!selected || article.category === selected) && terms.every(term => normalize([article.title, article.summary, article.category, ...(article.keywords || []), ...article.steps, ...(article.notes || [])].join(' ')).includes(term)))
                count.textContent = `${rows.length} ${rows.length === 1 ? 'tutorial encontrado' : 'tutoriais encontrados'}.`
                results.innerHTML = rows.length ? rows.map(article => `<details class="admin-help-article"><summary><span><small>${esc(article.category)}</small><strong>${esc(article.title)}</strong></span><span class="admin-help-chevron" aria-hidden="true">⌄</span></summary><div class="admin-help-article-body"><p>${esc(article.summary || '')}</p><ol>${article.steps.map(step => `<li>${esc(step)}</li>`).join('')}</ol>${article.notes?.length ? `<div class="admin-help-notes">${article.notes.map(note => `<p>${esc(note)}</p>`).join('')}</div>` : ''}</div></details>`).join('') : '<div class="admin-help-empty"><h3>Nenhum tutorial encontrado</h3><p>Tente uma palavra mais simples, como “cidade”, “cortesia”, “senha” ou “aviso”, ou use Limpar para ver os assuntos novamente.</p></div>'
                view.querySelectorAll('[data-help-category]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.helpCategory === selected)))
            }
            view.querySelector('form').onsubmit = event => event.preventDefault()
            input.oninput = () => { query = input.value; renderResults() }
            view.querySelector('[data-help-clear]').onclick = () => { query = ''; selected = ''; input.value = ''; renderResults(); view.querySelector('.admin-help-filters').scrollLeft = 0; input.focus() }
            view.querySelectorAll('[data-help-category]').forEach(button => button.onclick = () => { selected = button.dataset.helpCategory; renderResults() })
            renderResults()
        } catch (error) {
            if (!current()) return
            view.innerHTML = `<h2 id="adminHelpHeading">Ajuda indisponível</h2><p role="alert">${esc(error.message)}</p><button type="button" data-help-retry>Tentar novamente</button>`
            view.querySelector('[data-help-retry]').onclick = () => window.renderAdminHelp(container)
        }
    }
})()
