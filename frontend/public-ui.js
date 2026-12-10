/* Interface pública: sem dependências de animação e sem dados de pacientes. */
var portalPhotoAssets = []
var portalDataController = null
var portalCityGeneration = 0
var portalMapNotice = null
var portalAdStates = new Map()
var portalMapLoading = null
var portalReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
var portalSaveData = Boolean(navigator.connection && navigator.connection.saveData)
var portalFavorites = new Set()
var portalFavoritesOnly = false
var portalDetailReturn = 'home'
var portalLoginRequired = false
var portalAuthReturn = null

function portalMostrarAvisoSessao() {
    if (!portalLoginRequired) return
    let message = document.getElementById('portalSessionMessage')
    if (!message) {
        message = document.createElement('p')
        message.id = 'portalSessionMessage'
        message.className = 'session-login-notice'
        message.setAttribute('role', 'status')
        document.querySelector('#loginBox h2')?.after(message)
    }
    message.textContent = 'Sua sessão foi encerrada. Entre novamente para continuar com segurança.'
}

function portalSessaoExpirada(sentToken) {
    if (!sentToken || localStorage.getItem('token') !== sentToken) return false
    const view = document.body.dataset.portalView
    const protectedView = ['admin', 'profile', 'form'].includes(view)
    const section = document.querySelector('#adminHub [data-hub-section][aria-current="page"]')?.dataset.hubSection
    portalAuthReturn = protectedView ? { view, section: ['overview','cities','ads','team','notices','history','help'].includes(section) ? section : 'overview' } : null
    portalLoginRequired = true
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    window.dispatchEvent(new CustomEvent('portal:session-expired'))
    for (const id of ['perfilNome','perfilEmail','perfilCpf','perfilSenha','senha']) {
        const field = document.getElementById(id)
        if (field) field.value = ''
    }
    document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close())
    if (document.getElementById('modalAdmin')) fecharModalAdmin()
    atualizarInterfaceUsuario()
    if (protectedView) {
        mostrarLogin()
        portalMostrarAvisoSessao()
        document.getElementById('email')?.focus({ preventScroll: true })
    } else if (view === 'login') portalMostrarAvisoSessao()
    return true
}

async function portalFetch(input, init) {
    let sentToken = null
    try {
        const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, API)
        const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined))
        const candidate = headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
        if (url.origin === new URL(API).origin && candidate && candidate === localStorage.getItem('token') &&
            !/^\/auth\/(?:login|register|sair|solicitar-redefinicao|redefinir-senha)(?:\/|$)/.test(url.pathname) &&
            !/^\/parceiros(?:\/|$)/.test(url.pathname)) sentToken = candidate
    } catch { /* Invalid requests retain fetch's normal error behavior. */ }
    const response = await fetch(input, init)
    if (response.status === 401 && sentToken) portalSessaoExpirada(sentToken)
    return response
}

async function portalConcluirLogin() {
    const target = portalAuthReturn
    portalAuthReturn = null
    portalLoginRequired = false
    document.getElementById('portalSessionMessage')?.remove()
    if (!target) return false
    const role = getUser()?.tipo
    if (target.view === 'admin' && role === 'admin') await abrirPainelAdmin(target.section)
    else if (target.view === 'profile') await abrirPerfil()
    else if (target.view === 'form' && ['admin','funcionario'].includes(role)) mostrarForm()
    else abrirConta()
    return true
}
try {
    const ids = JSON.parse(localStorage.getItem('saude:favorite-unit-ids:v1') || '[]')
    if (Array.isArray(ids)) ids.filter(id => typeof id === 'string').forEach(id => portalFavorites.add(id))
} catch { /* Saved units are optional when storage is unavailable. */ }
var portalAdObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    entries.forEach(entry => {
        const state = portalAdStates.get(entry.target)
        if (!state) return
        state.visible = entry.isIntersecting
        atualizarAnuncioVisivel(state)
    })
}, { rootMargin: '0px' }) : null

function portalIcon(name) {
    const paths = {
        arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
        back: '<path d="m14 6-6 6 6 6"/>',
        pin: '<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        team: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>',
        heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
        map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
        home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
        account: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
        edit: '<path d="m15 4 5 5M4 20l4-1 13-13-4-4L4 15Z"/>',
        grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
        help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4m0 3h.01"/>',
        campaign: '<path d="M3 10h5l12-5v14L8 14H3zM8 14l2 7h4l-2-6"/>',
        logout: '<path d="M10 4H4v16h6m-1-8h12m-4-4 4 4-4 4"/>'
    }
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.arrow}</svg>`
}

function portalSetView(view) {
    document.body.dataset.portalView = view
    const account = document.getElementById('portalAccount')
    if (account) account.style.display = view === 'account' ? 'block' : 'none'
    const active = view === 'detail' ? portalDetailReturn : ['home','map','favorites'].includes(view) ? view : 'account'
    document.querySelectorAll('[data-destination]').forEach(button => {
        if (button.dataset.destination === active) button.setAttribute('aria-current', 'page')
        else button.removeAttribute('aria-current')
    })
}

function portalShowFavorites() {
    mostrarLista(true)
    document.getElementById('unidadesTitulo')?.focus({ preventScroll:true })
}

function portalFavoritesHeader(count) {
    const city = escapeHTML(portalCityName())
    const total = count === 1 ? '1 unidade salva' : `${count} unidades salvas`
    return `<header class="favorites-heading">
        <span class="favorites-heading-icon">${portalIcon('heart')}</span>
        <div><h1 id="unidadesTitulo" tabindex="-1">Favoritas</h1><p>Suas unidades salvas em ${city}.</p></div>
        ${count ? `<span class="favorites-heading-count">${total}</span>` : ''}
    </header>`
}

function portalFavoritesEmpty() {
    return `<section class="favorites-empty" aria-labelledby="favoritesEmptyTitle">
        <h2 id="favoritesEmptyTitle">Nenhuma unidade favorita nesta cidade</h2>
        <p>Para salvar uma unidade neste aparelho, toque no coração na tela de detalhes.</p>
        <button type="button" onclick="mostrarLista()">Explorar unidades ${portalIcon('arrow')}</button>
    </section>`
}

function portalToggleFavorite(id, button) {
    id = String(id)
    if (portalFavorites.has(id)) portalFavorites.delete(id)
    else portalFavorites.add(id)
    let persisted = true
    try { localStorage.setItem('saude:favorite-unit-ids:v1', JSON.stringify([...portalFavorites])) } catch { persisted = false }
    const selected = portalFavorites.has(id)
    button.setAttribute('aria-pressed', String(selected))
    button.setAttribute('aria-label', selected ? 'Remover dos favoritos' : 'Favoritar unidade')
    let feedback = document.getElementById('favoriteFeedback')
    if (!feedback) {
        feedback = document.createElement('p')
        feedback.id = 'favoriteFeedback'
        feedback.setAttribute('role','status')
        document.querySelector('.detail-topline').after(feedback)
    }
    feedback.textContent = selected ? (persisted ? 'Unidade salva nos favoritos.' : 'Salva nesta visita. O navegador não permitiu guardar neste aparelho.') : 'Unidade removida dos favoritos.'
}

function portalBackToUnits() {
    if (portalDetailReturn === 'map') { mostrarMapa(); return }
    if (portalDetailReturn === 'favorites') { portalShowFavorites(); return }
    mostrarLista()
    document.getElementById('unidadesTitulo')?.focus({ preventScroll:true })
}

function portalAccountIdentity() {
    const panel = document.getElementById('portalAccount')
    if (!panel) return
    const user = getUser()
    panel.querySelector('.account-name').textContent = user?.nome || 'Sua conta no Portal'
    panel.querySelector('.account-subtitle').textContent = user?.email || 'Consulte as unidades sem precisar entrar.'
    panel.querySelector('#accountAvatar').src = user?.foto ? fotoUsuario(user) : '/app-icon-192-v3.png'
    panel.querySelector('#accountLogin').hidden = Boolean(user)
    panel.querySelector('[data-profile]').hidden = !user
    panel.querySelector('[data-logout]').hidden = !user
    panel.querySelector('.account-status').textContent = user?.tipo === 'admin' ? 'Administração e equipe' : user?.tipo === 'funcionario' ? 'Área da equipe' : 'Preferências e acesso'
}

function abrirConta() {
    limparTimersAds()
    fecharMenuUsuario()
    for (const id of ['lista','map','formulario','login','perfil','adminPanel']) document.getElementById(id).style.display = 'none'
    portalSetView('account')
    portalAccountIdentity()
    portalScrollTop()
}

function portalInitNavigation() {
    document.body.dataset.portalView = 'home'
    const nav = document.createElement('nav')
    nav.id = 'portalBottomNav'
    nav.className = 'portal-bottom-nav'
    nav.setAttribute('aria-label', 'Navegação principal')
    nav.innerHTML = [['home','home','Início'],['map','map','Mapa'],['favorites','heart','Favoritas'],['account','account','Conta']].map(([destination,icon,label]) => `<button type="button" data-destination="${destination}">${portalIcon(icon)}<span>${label}</span></button>`).join('')
    document.body.append(nav)
    nav.addEventListener('click', event => {
        const button = event.target.closest('[data-destination]')
        if (!button) return
        ;({ home:mostrarLista, map:mostrarMapa, favorites:portalShowFavorites, account:abrirConta })[button.dataset.destination]()
    })
    const panel = document.createElement('section')
    panel.id = 'portalAccount'
    panel.className = 'account-shell'
    panel.style.display = 'none'
    panel.setAttribute('aria-labelledby','accountTitle')
    panel.innerHTML = `<header class="account-identity"><img id="accountAvatar" src="/app-icon-192-v3.png" width="56" height="56" alt=""><div><h1 id="accountTitle" class="account-name"></h1><p class="account-subtitle"></p></div></header><p class="account-status"></p><div class="account-links"><button id="accountLogin" type="button" onclick="mostrarLogin()">${portalIcon('account')}<span>Entrar na minha conta</span>${portalIcon('arrow')}</button><button type="button" data-profile onclick="abrirPerfil()">${portalIcon('account')}<span>Meu perfil</span>${portalIcon('arrow')}</button></div><div class="account-section"><h2>Neste aparelho</h2><div class="account-links"><button type="button" onclick="portalShowFavorites()">${portalIcon('heart')}<span>Unidades favoritas</span>${portalIcon('arrow')}</button></div></div><div class="account-section"><h2>Parcerias</h2><div class="account-links"><button type="button" onclick="location.href='/parceiro.html'">${portalIcon('campaign')}<span>Portal do parceiro</span>${portalIcon('arrow')}</button></div></div><div class="account-links account-session"><button type="button" data-logout onclick="logout()">${portalIcon('logout')}<span>Sair da conta</span>${portalIcon('arrow')}</button></div>`
    document.getElementById('lista').before(panel)
    const actions = panel.querySelector('.account-links')
    for (const [id,icon,label] of [['btnCadastrar','edit','Atualizar atendimento'],['btnPainelAdmin','grid','Administração'],['btnComercial','campaign','Publicidade']]) {
        const button = document.getElementById(id)
        button.innerHTML = `${portalIcon(icon)}<span>${label}</span>${portalIcon('arrow')}`
        actions.append(button)
    }
    const desktop = document.createElement('button')
    desktop.id = 'desktopFavorites'
    desktop.dataset.destination = 'favorites'
    desktop.innerHTML = `${portalIcon('heart')}<span>Favoritas</span>`
    desktop.onclick = portalShowFavorites
    document.querySelector('.topbar-buttons').insertBefore(desktop, document.getElementById('menuUsuarioArea'))
    document.querySelector('#menuUsuarioArea > button').onclick = abrirConta
    const guestAccount = document.getElementById('btnLoginTopo')
    guestAccount.textContent = 'Conta'
    guestAccount.onclick = abrirConta
    guestAccount.dataset.destination = 'account'
    document.querySelector('#menuUsuarioArea > button').dataset.destination = 'account'
    document.querySelector('.topbar-buttons > button[onclick="mostrarLista()"]').dataset.destination = 'home'
    document.querySelector('.topbar-buttons > button[onclick="mostrarMapa()"]').dataset.destination = 'map'
    portalSetView('home')
    portalAccountIdentity()
}

function portalScrollTop() {
    window.scrollTo({ top: 0, behavior: portalReducedMotion.matches ? 'instant' : 'smooth' })
}

function portalDataMode(u) {
    if (['unavailable','demo','manual'].includes(u?.dataMode)) return u.dataMode
    return !u?.cidade || u.cidade === 'guaruja' ? 'demo' : 'unavailable'
}

function portalCityName() {
    return typeof conectaCidadeAtual === 'function' ? conectaCidadeAtual().nome : 'Guarujá'
}

function portalCoordinates(u) {
    if (!u || u.lat == null || u.lng == null || u.lat === '' || u.lng === '') return null
    const lat = Number(u.lat), lng = Number(u.lng)
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0) ? [lat,lng] : null
}

function portalRouteURL(u) {
    const coords = portalCoordinates(u)
    const address = String(u?.endereco || (u?.cidade === 'guaruja' || !u?.cidade ? enderecoDaUnidade(u) : '') || '').trim()
    const destination = coords ? coords.join(',') : address && address !== 'Endereço ainda não cadastrado' ? address : ''
    return destination ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(destination) : ''
}

function portalPhoneMarkup(u) {
    const explicit = Array.isArray(u.telefone) ? u.telefone : u.telefone ? [u.telefone] : []
    const phones = explicit.length ? explicit : (!u.cidade || u.cidade === 'guaruja') ? telefoneDaUnidade(u) : []
    if (!phones.length) return '<p class="data-note">Telefone não informado.</p>'
    return '<div class="detalhe-telefone-box"><div>TELEFONE</div><div>' + phones.map(phone => {
        const digits = String(phone).replace(/\D/g,'')
        return digits.length >= 10 && digits.length <= 13 ? `<a href="tel:${digits.startsWith('55') && digits.length > 11 ? '+' : '+55'}${digits}">${escapeHTML(phone)}</a>` : `<span>${escapeHTML(phone)}</span>`
    }).join('') + '</div></div>'
}

function portalResetCity() {
    portalCityGeneration++
    clearTimeout(conectaNoticeTimer)
    conectaNoticeGeneration++
    document.getElementById('conectaNotice')?.remove()
    portalDataController?.abort()
    portalAdObserver?.disconnect()
    portalAdStates.forEach(state => { clearTimeout(state.timer); state.element.querySelectorAll('video').forEach(video => video.pause()) })
    portalAdStates.clear()
    unidades = []; portalPhotoAssets = []; anunciosPublicosCache = []; areasAdsPublicasCache = []
    portalFavoritesOnly = false; filtroAtendimentoAtual = 'todos'; portalDetailReturn = 'home'
    document.getElementById('barraUpasMobile')?.replaceChildren()
    document.querySelectorAll('#adRodape1,#adRodape2').forEach(el => { el.classList.add('vazio'); el.classList.remove('tem-ads'); el.replaceChildren() })
    if (map) { map.remove(); map = null; markersLayer = null; portalMapNotice = null }
    document.getElementById('map')?.replaceChildren()
}

function portalTempo(u) {
    if (portalDataMode(u) === 'unavailable') return 'Não informado'
    const text = String(u.tempo_espera || '').trim()
    if (text && text !== '-') return text
    return Number.isFinite(u.tempo_minutos) ? (u.tempo_minutos === 0 ? '0 min' : formatarTempo(u.tempo_minutos)) : 'Não informado'
}

function minutosDaUnidade(u) {
    if (!u || portalDataMode(u) === 'unavailable') return NaN
    const text = String(u.tempo_espera || '').trim()
    const hours = text.match(/(\d+)\s*h/i)
    const minutes = text.match(/(\d+)\s*min/i)
    if (hours || minutes) return Number(hours?.[1] || 0) * 60 + Number(minutes?.[1] || 0)
    if (typeof u.tempo_minutos === 'number' && Number.isFinite(u.tempo_minutos)) return u.tempo_minutos
    return /^\d+$/.test(text) ? Number(text) : NaN
}

function portalMedicos(u) {
    if (portalDataMode(u) === 'unavailable') return []
    return medicosDaUnidade(u).filter(m => m.nome && !/enfermagem/i.test(m.especialidade || ''))
}

function portalEspecialidade(value) {
    const categories = [
        { key: 'clinical', label: 'Clínico geral', matches: /^(?:clinico(?: geral)?|clinica(?: geral| medica)?|medicina geral)$/ },
        { key: 'pediatrics', label: 'Pediatria', matches: /^(?:pediatria|pediatra|medicina infantil)$/ },
        { key: 'dentistry', label: 'Odontologia', matches: /^(?:odontologia|dentista|odontologo|cirurgiao[ -]dentista|atendimento odontologico)$/ },
        { key: 'orthopedics', label: 'Ortopedia', matches: /^ortoped(?:ia|ista)$/ },
        { key: 'psychiatry', label: 'Psiquiatria', matches: /^psiquiatr(?:ia|a)$/ }
    ]
    const label = String(value || '').trim().replace(/\s+/g, ' ')
    const normalized = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
    if (!normalized || normalized === '-' || /enfermagem|nao informad[ao]/.test(normalized)) return null
    const category = categories.find(item => item.matches.test(normalized))
    return category ? { id: category.key, label: category.label } : { id: normalized, label }
}

function portalEspecialidades(u) {
    if (portalDataMode(u) === 'unavailable') return []
    const found = new Map()
    const waits = Array.isArray(u?.esperaPorEspecialidade) ? u.esperaPorEspecialidade : []
    for (const professional of [...medicosDaUnidade(u), ...waits]) {
        for (const value of String(professional?.especialidade || '').split(/[,;|/]/)) {
            const category = portalEspecialidade(value)
            if (category && !found.has(category.id)) found.set(category.id, category)
        }
    }
    return [...found.values()]
}

function portalTemposEspecialidade(u, simulate = false) {
    if (simulate && portalWaitPreview()) {
        const specialties = portalEspecialidades(u)
        if (!specialties.some(item => item.id === 'clinical')) {
            specialties.unshift({ id: 'clinical', label: 'Clínico geral' })
        }
        const examples = [18, 35, 55, 82, 105]
        const offset = Array.from(String(u._id || u.upa || '')).reduce((sum, char) => sum + char.charCodeAt(0), 0)
        return specialties.map((item, index) => ({
            ...item,
            minutes: item.id === 'clinical' && /enseada/i.test(u.upa || '') ? 45 : examples[(offset + index) % examples.length]
        }))
    }
    const times = new Map()
    for (const wait of Array.isArray(u?.esperaPorEspecialidade) ? u.esperaPorEspecialidade : []) {
        const specialty = portalEspecialidade(wait?.especialidade)
        const minutes = wait?.tempo_minutos
        if (specialty && !times.has(specialty.id)) times.set(specialty.id, Number.isInteger(minutes) && minutes >= 0 && minutes <= 1440 ? minutes : null)
    }
    return portalEspecialidades(u).map(specialty => ({ ...specialty, minutes: times.get(specialty.id) ?? null }))
}

function portalUnitHasWaitBand(u, band) {
    return portalTemposEspecialidade(u, true).some(item => item.minutes !== null && statusPorTempoMinutos(item.minutes) === band)
}

function portalEspecialidadesMarkup(u) {
    const waits = portalTemposEspecialidade(u, true)
    if (!waits.length) return '<p class="wait-specialty-empty">Especialidades ainda não informadas.</p>'
    return `<ul class="wait-specialty-list">
        ${waits.map(({ label, minutes }) => {
            const band = minutes === null ? '' : statusPorTempoMinutos(minutes)
            const wait = minutes === null ? 'Não informado' : minutes === 0 ? '0 min' : formatarTempo(minutes)
            return `<li class="specialty-item">
                <span class="wait-specialty-name${band ? '' : ' is-unavailable'}">${band ? `<span class="specialty-dot specialty-wait-${band}" aria-hidden="true"></span>` : ''}<span>${escapeHTML(label)}</span></span>
                <strong class="wait-specialty-value${band ? '' : ' is-unavailable'}">${escapeHTML(wait)}</strong>
            </li>`
        }).join('')}
    </ul>`
}

function htmlTemposEspecialidade(u) {
    return `<section class="detail-specialty-waits" aria-labelledby="temposEspecialidadesTitulo">
        <h2 id="temposEspecialidadesTitulo">Tempo de espera por especialidade</h2>
        ${portalEspecialidadesMarkup(u)}
    </section>`
}

function portalAtualizacao(u) {
    const date = new Date(u.observadoEm || u.data || u.updatedAt || '')
    if (!Number.isFinite(date.getTime())) return 'Data não informada'
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) + ' · ' + date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function portalPhoto(u, first = false, detail = false) {
    const asset = portalPhotoAssets.find(item => item.id === u._id && item.originalURL === u.foto)
    const fallback = typeof u.foto === 'string' && /^\/images\/[\w.-]+$/.test(u.foto) ? u.foto : fotoUnidade(u)
    const src = asset ? asset.variants[detail ? asset.variants.length - 1 : 0].url : fallback
    const srcset = asset ? `srcset="${asset.variants.map(v => `${escapeHTML(v.url)} ${v.width}w`).join(', ')}" sizes="${detail ? '(min-width: 900px) 42vw, 100vw' : '(min-width: 1200px) 320px, (min-width: 640px) 45vw, 100vw'}"` : ''
    const alt = src === '/images/unit-placeholder.svg' ? '' : `Fachada de ${nomeCurtoUPA(u)}`
    return `<img class="unit-card-photo" src="${escapeHTML(src)}" ${srcset} alt="${escapeHTML(alt)}" width="960" height="640" loading="${first || detail ? 'eager' : 'lazy'}" decoding="async" ${first ? 'fetchpriority="high"' : ''} onerror="this.onerror=null;this.removeAttribute('srcset');this.alt='';this.src='/images/unit-placeholder.svg'">`
}

function portalAdSlot(id, number, className = '', attributes = '') {
    return `<div id="${id}" class="ads-slot vazio ${className}" ${attributes}><div class="ads-placeholder"><span class="ads-numero-slot">${number}</span></div></div>`
}

function portalHomeHero(selected) {
    const ranges = [
        ['normal', 'Até 25 min'],
        ['lotado', '26 a 69 min'],
        ['critico', '70 min ou mais']
    ]
    const hasWait = ranges.some(([band]) => unidades.some(u => portalUnitHasWaitBand(u, band)))
    return `<section class="classic-health-hero" aria-labelledby="unidadesTitulo">
        <p class="classic-hero-eyebrow">${portalWaitPreview() ? 'Simulação · tempos fictícios' : 'Urgência e emergência · 24 horas'}</p>
        <h1 id="unidadesTitulo" tabindex="-1">Saúde de ${escapeHTML(portalCityName())}</h1>
        <p class="classic-hero-copy">${hasWait ? 'Compare os tempos de espera por especialidade.' : 'Consulte as unidades e veja as faixas de espera.'}</p>
        <div class="city-wait-key" role="group" aria-label="${hasWait ? 'Filtrar unidades com especialidade nesta faixa de espera' : 'Legenda das faixas de espera'}">
            ${ranges.map(([band, label]) => hasWait
                ? `<button type="button" class="city-wait-chip" data-band="${band}" aria-label="${label}" title="${label}" aria-pressed="${band === selected}" onclick="filtrarAtendimentos('${band}')"></button>`
                : `<span class="city-wait-chip" data-band="${band}" role="img" aria-label="${label}" title="${label}"></span>`).join('')}
            ${selected === 'todos' ? '' : '<button type="button" class="city-wait-clear" onclick="filtrarAtendimentos(\'todos\')">Limpar filtro</button>'}
        </div>
    </section>`
}

function portalWaitPreview() {
    return new URLSearchParams(window.location.search).get('demonstracao') === '1'
}

function carregarLista() {
    limparTimersAds()
    const selected = filtroAtendimentoAtual || 'todos'
    const filtered = ordenarUnidades(unidades.filter(u => (!portalFavoritesOnly || portalFavorites.has(String(u._id))) && (selected === 'todos' || portalUnitHasWaitBand(u, selected))))
    renderizarBarraUpasMobile()
    document.getElementById('lista').innerHTML = `
        <div class="page-shell">
            <div class="health-layout">
                <aside class="ads-side ads-lateral-coluna" aria-label="Publicidade lateral esquerda">${[1,2,3,4].map((n,i) => portalAdSlot(`adLateralEsquerda${i+1}`, n, 'ads-slot-lateral-pequeno')).join('')}</aside>
                <section class="health-main" aria-labelledby="unidadesTitulo">
                    ${portalFavoritesOnly ? portalFavoritesHeader(filtered.length) : portalHomeHero(selected)}
                    <div id="cardsContainer" class="unit-grid${portalFavoritesOnly ? ' favorites-grid' : ''}">${filtered.length ? filtered.map((u,i) => {
                        const index = ordenarUnidades(unidades).findIndex(item => item._id === u._id)
                        const slot = 11 + index % 5
                        const cardId = index < 5 ? `adCard${slot}` : `adCard${slot}-${u._id}`
                        const mode = portalDataMode(u)
                        return `<article id="card-upa-${escapeHTML(u._id)}" class="unit-card">
                            <div class="unit-card-media">${portalPhoto(u,i === 0)}</div>
                            <div class="unit-card-content">
                            <div class="unit-card-meta"><p class="unit-card-kicker">Atendimento 24h</p>${portalWaitPreview() ? '<span class="unit-demo-label">Tempos simulados</span>' : mode === 'demo' ? '<span class="unit-demo-label">Demonstração</span>' : ''}</div>
                            <h2 class="unit-card-title">${escapeHTML(nomeCurtoUPA(u))}</h2>
                            <div class="unit-card-metrics"><p class="unit-card-wait-heading">Espera por especialidade</p>${portalEspecialidadesMarkup(u)}</div>
                            <button type="button" class="unit-card-action" aria-label="Ver detalhes de ${escapeHTML(nomeCurtoUPA(u))}" onclick="verDetalhesPorId('${escapeHTML(u._id)}')"><span>Ver detalhes</span><span class="unit-card-action-icon" aria-hidden="true">${portalIcon('arrow')}</span></button>
                            ${portalAdSlot(cardId,slot,'ads-slot-card',`data-card-ad="${slot}"`)}</div></article>`
                    }).join('') : portalFavoritesOnly ? portalFavoritesEmpty() : '<div class="empty-state"><h3>Nenhuma unidade nesta faixa</h3><p>Escolha outro filtro para continuar.</p><button class="button-secondary" onclick="filtrarAtendimentos(\'todos\')">Mostrar todas</button></div>'}</div>
                    ${portalAdSlot('adBannerInferior',17,'ads-slot-banner')}
                </section>
                <aside class="ads-side ads-lateral-coluna" aria-label="Publicidade lateral direita">${[5,6,7,8].map((n,i) => portalAdSlot(`adLateralDireita${i+1}`, n, 'ads-slot-lateral-pequeno')).join('')}</aside>
            </div>
        </div>`
    iniciarCarrosseisAds()
}

function htmlMedicosDetalhe(u) {
    const staff = portalDataMode(u) === 'unavailable' ? [] : medicosDaUnidade(u)
    if (!staff.length) return '<p class="data-note">Equipe ainda não informada.</p>'
    return staff.map(m => `<div class="staff-item"><span class="staff-avatar" aria-hidden="true">${portalIcon('team')}</span><div><strong>${escapeHTML(m.nome || 'Nome não informado')}</strong><span>${escapeHTML(m.especialidade || 'Especialidade não informada')}</span><small>Horário do plantão não informado</small></div></div>`).join('')
}

function verDetalhes(u) {
    const mode = portalDataMode(u), route = portalRouteURL(u)
    portalDetailReturn = document.body.dataset.portalView === 'map' ? 'map' : portalFavoritesOnly ? 'favorites' : 'home'
    portalSetView('detail')
    limparTimersAds()
    fecharMenuUsuario()
    for (const id of ['map','formulario','login','perfil','adminPanel']) document.getElementById(id).style.display = 'none'
    document.getElementById('lista').style.display = 'block'
    document.getElementById('lista').innerHTML = `<div class="page-shell unit-detail">
        <div class="detail-topline detail-toolbar"><button class="detail-back" aria-label="Voltar para unidades" onclick="portalBackToUnits()">${portalIcon('back')}</button><span class="detail-context-title">${escapeHTML(nomeCurtoUPA(u))}</span><button type="button" class="detail-favorite" aria-label="${portalFavorites.has(String(u._id)) ? 'Remover dos favoritos' : 'Favoritar unidade'}" aria-pressed="${portalFavorites.has(String(u._id))}" onclick="portalToggleFavorite('${escapeHTML(u._id)}',this)">${portalIcon('heart')}</button></div>
        <article class="detail-grid"><div class="detail-media">${portalPhoto(u,false,true)}</div><div class="detail-body">
            <p class="detail-example-label">${portalWaitPreview() ? '<span class="unit-demo-label">Tempos simulados</span>' : mode === 'demo' ? '<span class="unit-demo-label">Demonstração</span>' : 'Atendimento 24h'}</p><h1 class="detail-title">${escapeHTML(nomeCurtoUPA(u))}</h1><p class="detail-address">${portalIcon('pin')}${escapeHTML(enderecoDaUnidade(u))}</p>
            ${htmlTemposEspecialidade(u)}
            <div class="detail-contact">${portalPhoneMarkup(u)}</div>
            <div class="detail-actions">${route ? `<a class="button-primary" href="${escapeHTML(route)}" target="_blank" rel="noopener">${portalIcon('map')} Abrir rota</a>` : '<span class="data-note">Endereço para rota não informado.</span>'}<button class="button-secondary" onclick="mostrarMapa()">Ver todas no mapa</button></div>
        </div></article>
        <section class="detail-staff" aria-labelledby="plantaoTitulo"><div class="section-heading"><h2 id="plantaoTitulo" class="section-title">Plantão cadastrado</h2></div><div class="staff-list">${htmlMedicosDetalhe(u)}</div></section>
        <p class="data-note">${mode === 'manual' ? 'Atualização manual: ' + escapeHTML(portalAtualizacao(u)) + '. ' : ''}Confirme as informações diretamente com a unidade.${u.fonteUrl && /^https:\/\//i.test(u.fonteUrl) ? ` <a href="${escapeHTML(u.fonteUrl)}" target="_blank" rel="noopener">Consultar fonte oficial</a>` : ''}</p>
        ${portalAdSlot('adDetalheUpa',16,'ads-slot-banner')}
    </div>`
    const config = anunciosDaArea('ADS_16')
    renderizarCarrosselAds('adDetalheUpa',config.anuncios,'PUBLICIDADE',0,{...config,numero:16})
    portalScrollTop()
}

async function carregarDados() {
    portalDataController?.abort()
    const requestCity = conectaCidade || 'guaruja', generation = portalCityGeneration
    const controller = new AbortController()
    portalDataController = controller
    const timeout = setTimeout(() => controller.abort(),15000)
    try {
        const [response, photos] = await Promise.all([fetch(`${API}/atendimento?cidade=${encodeURIComponent(requestCity)}`,{cache:'no-store',signal:controller.signal}),fetch('/images/units.json',{cache:'no-store',signal:controller.signal}).then(r => r.ok ? r.json() : []).catch(() => [])])
        if (!response.ok) throw new Error(`Atendimento HTTP ${response.status}`)
        let data = await response.json()
        if (!Array.isArray(data)) throw new Error('Resposta de atendimento inválida')
        if (portalDataController !== controller || generation !== portalCityGeneration || controller.signal.aborted || requestCity !== (conectaCidade || 'guaruja')) return
        data = data.filter(unit => unit && (unit.cidade || 'guaruja') === requestCity && unit.statusCadastro !== 'inativo')
        unidades = data
        portalPhotoAssets = Array.isArray(photos) ? photos : []
        carregarLista()
        preencherSelectUPA()
        if (map) atualizarMapa()
        Promise.allSettled([carregarAnunciosPublicos(),carregarAreasAdsPublicas()]).then(() => {
            if (generation !== portalCityGeneration || requestCity !== (conectaCidade || 'guaruja')) return
            portalIniciarRodape()
            if (document.getElementById('cardsContainer')) iniciarCarrosseisAds()
            else if (document.getElementById('adDetalheUpa')) { const c=anunciosDaArea('ADS_16');renderizarCarrosselAds('adDetalheUpa',c.anuncios,'PUBLICIDADE',0,{...c,numero:16}) }
        })
    } catch (error) {
        if (portalDataController !== controller || generation !== portalCityGeneration || requestCity !== (conectaCidade || 'guaruja')) return
        console.error('Não foi possível carregar as unidades:',error.name)
        document.getElementById('lista').innerHTML = '<div class="page-shell empty-state" role="status"><h1>Não conseguimos carregar as unidades</h1><p>Verifique sua conexão e tente novamente. As informações de atendimento precisam de internet.</p><button class="button-primary" onclick="carregarDados()">Tentar novamente</button></div>'
    } finally {clearTimeout(timeout)}
}

function limparTimersAds() {
    if (portalAdObserver) portalAdObserver.disconnect()
    portalAdStates.forEach((s,el) => {
        clearTimeout(s.timer)
        el.querySelectorAll('video').forEach(v=>v.pause())
        if (el.isConnected && ['adRodape1','adRodape2'].includes(el.id)) {
            s.visible=false
            if(portalAdObserver)portalAdObserver.observe(el)
            else {s.visible=true;atualizarAnuncioVisivel(s)}
        } else portalAdStates.delete(el)
    })
}

function portalStartCardAds() {
    document.querySelectorAll('[data-card-ad]').forEach(el => {
        const number = Number(el.dataset.cardAd), config = anunciosDaArea('ADS_' + String(number).padStart(2,'0'))
        renderizarCarrosselAds(el.id,config.anuncios,`<span class="ads-numero-slot">${number}</span>`,0,{...config,numero:number})
    })
}

function portalIniciarRodape() {
    for(const [id,code,number] of [['adRodape1','ADS_09',9],['adRodape2','ADS_10',10]]){
        const config=anunciosDaArea(code)
        renderizarCarrosselAds(id,config.anuncios,`<span class="ads-numero-slot">${number}</span>`,0,{...config,numero:number})
    }
}

function criarMidiaAnuncioPublico(a) {
    const src=escapeHTML(midiaAnuncio(a)),name=escapeHTML(a.nome||'Publicidade')
    return a.tipoMidia==='video' ? `<video class="ad-midia-publica" src="${src}" preload="none" muted loop playsinline controls aria-label="${name}"></video>` : `<img class="ad-midia-publica" src="${src}" alt="${name}" loading="lazy" decoding="async">`
}

function atualizarAnuncioVisivel(s) {
    clearTimeout(s.timer)
    if (!s.element.isConnected || !s.visible || document.hidden || !s.element.getClientRects().length) {s.element.querySelectorAll('video').forEach(v=>v.pause());return}
    const now = Date.now()
    const active = s.anuncios.filter(a => (!a.dataInicio || +new Date(a.dataInicio) <= now) && (!a.dataFim || +new Date(a.dataFim) > now))
    if (!active.length) { renderizarCarrosselAds(s.element.id, [], s.empty, 0, s.options); return }
    if (active.length !== s.anuncios.length) { s.anuncios = active; s.index = 0; s.mounted = false }
    if (!s.mounted) {
        const a=s.anuncios[s.index%s.anuncios.length],link=linkSeguroAnuncio(a.linkDestino)
        const content=`<span class="ad-etiqueta-publicidade">Publicidade</span>${criarMidiaAnuncioPublico(a)}`
        s.element.innerHTML=link?`<a class="ad-link-publico" href="${escapeHTML(link)}" target="_blank" rel="noopener sponsored" title="${escapeHTML(a.nome||'Publicidade')}">${content}</a>`:`<div class="ad-link-publico">${content}</div>`
        s.mounted=true
    }
    const video=s.element.querySelector('video')
    if(video&&!portalSaveData&&!portalReducedMotion.matches)video.play().catch(()=>{})
    const rotate = s.anuncios.length > 1 && s.options.rotacionar !== false && !portalSaveData && !portalReducedMotion.matches
    const a = s.anuncios[s.index % s.anuncios.length]
    const rotation = rotate ? Math.max(5, Number(a.tempoExibicaoSegundos || s.options.tempoTrocaSegundos) || 6) * 1000 : Infinity
    const expiry = Math.min(...s.anuncios.map(item => item.dataFim ? +new Date(item.dataFim) - now : Infinity))
    const delay = Math.min(rotation, expiry, 86400000)
    if (Number.isFinite(rotation) || Number.isFinite(expiry)) s.timer = setTimeout(() => {
        if (rotate && delay >= rotation) s.index++
        s.mounted = false
        atualizarAnuncioVisivel(s)
    }, Math.max(50, delay))
}

function renderizarCarrosselAds(elementId,anuncios,textoVazio='PUBLICIDADE',indiceInicial=0,opcoes={}) {
    const el=document.getElementById(elementId)
    if(!el)return
    const old=portalAdStates.get(el)
    if(old){clearTimeout(old.timer);portalAdStates.delete(el);portalAdObserver?.unobserve(el)}
    if(!Array.isArray(anuncios)||!anuncios.length){el.classList.add('vazio');el.classList.remove('tem-ads');el.innerHTML=`<div class="ads-placeholder">${textoVazio}</div>`;return}
    el.classList.remove('vazio');el.classList.add('tem-ads')
    const state={element:el,anuncios,index:indiceInicial,options:opcoes,empty:textoVazio,visible:!portalAdObserver,mounted:false,timer:null}
    portalAdStates.set(el,state)
    if(portalAdObserver)portalAdObserver.observe(el);else atualizarAnuncioVisivel(state)
}

document.addEventListener('visibilitychange',()=>portalAdStates.forEach(atualizarAnuncioVisivel))
portalReducedMotion.addEventListener('change',()=>portalAdStates.forEach(atualizarAnuncioVisivel))

async function carregarMapa() {
    if(!window.L){
        if(!portalMapLoading)portalMapLoading=new Promise((resolve,reject)=>{
            const css=document.createElement('link');css.rel='stylesheet';css.href='/vendor/leaflet/leaflet.css';document.head.appendChild(css)
            const script=document.createElement('script');script.src='/vendor/leaflet/leaflet.js';script.onload=resolve;script.onerror=reject;document.head.appendChild(script)
        }).catch(error=>{portalMapLoading=null;throw error})
        await portalMapLoading
    }
    if(!map){
        map=L.map('map').setView(conectaCidade === 'santos' ? [-23.96,-46.33] : [-23.97,-46.25],12)
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map)
        markersLayer=L.layerGroup().addTo(map)
        const notice=L.control({position:'topright'})
        notice.onAdd=()=>{const el=L.DomUtil.create('div','map-demo-note');portalMapNotice=el;return el}
        notice.addTo(map)
    }
    atualizarMapa()
    if (portalMapNotice) portalMapNotice.textContent = 'Unidades 24h'
    const points = unidades.map(portalCoordinates).filter(Boolean)
    if (points.length) map.fitBounds(points,{padding:[30,30],maxZoom:14})
    requestAnimationFrame(()=>map.invalidateSize())
}

async function mostrarMapa() {
    portalSetView('map')
    limparTimersAds();fecharMenuUsuario()
    for(const id of ['lista','formulario','login','perfil','adminPanel'])document.getElementById(id).style.display='none'
    document.getElementById('map').style.display='block'
    try{await carregarMapa()}catch{document.getElementById('map').innerHTML='<div class="empty-state"><h2>Mapa indisponível</h2><p>Você pode consultar endereços e rotas nos detalhes das unidades.</p><button class="button-primary" onclick="mostrarLista()">Ver unidades</button></div>'}
}

async function sincronizarPerfilSessao() {
    const token = localStorage.getItem('token')
    if (!token) return
    try {
        const response = await portalFetch(`${API}/auth/perfil`, { headers: { Authorization: token } })
        if (!response.ok || token !== localStorage.getItem('token')) return
        const user = await response.json()
        if (token !== localStorage.getItem('token')) return
        salvarUsuarioLocal(user)
        atualizarInterfaceUsuario()
    } catch { /* Keep the existing session view while offline. */ }
}

portalInitNavigation()
sincronizarPerfilSessao()
atualizarInterfaceUsuario()
document.getElementById('portalSkipLink')?.addEventListener('click', event => {
    event.preventDefault()
    const view = document.body.dataset.portalView
    const target = view === 'cities' ? document.getElementById('conectaCitiesTitle') : view === 'admin' ? document.querySelector('#adminHub .hub-content') : view === 'account' ? document.getElementById('portalAccount') : view === 'profile' ? document.getElementById('perfil') : view === 'login' ? document.getElementById('email') : view === 'map' ? document.getElementById('map') : document.getElementById('lista')
    if (target) { if (!target.hasAttribute('tabindex')) target.tabIndex = -1; target.focus(); target.scrollIntoView({block:'start',behavior:'instant'}) }
})
document.addEventListener('DOMContentLoaded', () => conectaStart(), { once:true })
