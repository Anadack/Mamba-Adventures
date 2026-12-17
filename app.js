import { groups, activities, stays, plans, gallery } from './catalog.js'

const $ = (selector, root = document) => root.querySelector(selector)
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#${name}"/></svg>`
const photo = (name) => `assets/photos/${name}.webp`
const money = (n) => n.toLocaleString('fr-FR') + ' FCFA'
const pad = (num) => String(num).padStart(2, '0')
const catalog = [...activities, ...stays]
const find = (id) => catalog.find((a) => a.id === id)
const labelPrice = (item) =>
  item.price ? money(item.price) + ' / ' + (item.unit || 'personne') : 'Sur devis'
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const modal = $('#modal')
$$('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)))

// Le même lecteur suit la navigation et les fenêtres de détail.
const sound = $('.sound')
function initSound() {
  const AudioEngine = window.AudioContext || window.webkitAudioContext
  if (!AudioEngine) {
    sound.hidden = true
    return
  }
  const button = $('.sound-toggle')
  const volume = $('#volume')
  const info = $('#track-info')
  const key = 'mamba-ambiance'
  let context, gain, source
  let loading = false
  let failed = false
  let muted = false
  let level = Number(volume.value)
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (saved?.level > 0 && saved.level <= 100) level = Number(saved.level)
    muted = saved?.muted === true
  } catch {}

  function update() {
    const on = !muted && context?.state === 'running' && !failed
    const action = on ? 'Couper le son' : 'Activer l’ambiance sonore'
    button.setAttribute('aria-label', failed ? 'Réessayer la lecture' : action)
    button.setAttribute('aria-pressed', !!on)
    button.innerHTML = icon(on ? 'volume-2' : 'volume-x')
    const title = loading ? 'Chargement…' : 'Au fil du Nkam · 2 min'
    info.textContent = failed ? 'Son indisponible · Réessayer' : title
    volume.value = muted ? 0 : level
    $('#level').textContent = volume.value + ' %'
    volume.setAttribute('aria-valuetext', volume.value + ' %')
  }

  function adjust(save = false) {
    if (source) {
      const now = context.currentTime
      gain.gain.setTargetAtTime(muted ? 0 : level / 100, now, muted ? 0.018 : 0.08)
    }
    if (save) {
      try {
        localStorage.setItem(key, JSON.stringify({ level, muted }))
      } catch {}
    }
    update()
  }

  async function play() {
    if (muted || loading || source || context.state !== 'running') return
    loading = true
    failed = false
    update()
    try {
      const response = await fetch(sound.dataset.track)
      if (!response.ok) throw new Error('Audio')
      const buffer = await context.decodeAudioData(await response.arrayBuffer())
      const loop = context.createBufferSource()
      loop.buffer = buffer
      loop.loop = true
      loop.connect(gain)
      loop.start()
      source = loop
    } catch {
      failed = true
    } finally {
      loading = false
      adjust()
    }
  }

  async function start(resume) {
    try {
      if (!context) {
        context = new AudioEngine()
        gain = context.createGain()
        gain.gain.value = 0
        gain.connect(context.destination)
        context.onstatechange = () => {
          update()
          play()
        }
      }
      if (resume && context.state !== 'running') await context.resume()
      play()
    } catch {
      failed = true
    }
    update()
  }

  // Sur les navigateurs qui bloquent le démarrage automatique, attendre un geste.
  function unlock(e) {
    if (muted || failed || e.composedPath().includes(sound) || context?.state === 'running') return
    if (e.type === 'keydown' && !['Enter', ' '].includes(e.key)) return
    start(true)
  }
  document.addEventListener('click', unlock, true)
  document.addEventListener('keydown', unlock, true)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && source && !muted && context.state !== 'running') start(true)
  })
  sound.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || sound.classList.contains('collapsed')) return
    event.preventDefault()
    event.stopPropagation()
    button.focus({ preventScroll: true })
    sound.classList.add('collapsed')
  })
  sound.addEventListener('focusin', () => sound.classList.remove('collapsed'))
  sound.addEventListener('pointerenter', () => sound.classList.remove('collapsed'))
  button.addEventListener('click', () => {
    button.focus({ preventScroll: true })
    sound.classList.remove('collapsed')
    muted = button.getAttribute('aria-pressed') === 'true'
    if (!muted) start(true)
    adjust(true)
  })
  volume.addEventListener('input', () => {
    muted = !Number(volume.value)
    if (!muted) {
      level = Number(volume.value)
      start(true)
    }
    adjust(true)
  })
  if (!muted) start(false)
  else update()
}
initSound()

// Navigation
const header = $('#header')
const menu = $('#toggle')
const categories = $('#categories')
function toggleCategories(open) {
  categories.hidden = !open
  $('#nav-activities').setAttribute('aria-expanded', open)
}
function toggleMenu(open) {
  header.classList.toggle('open', open)
  menu.setAttribute('aria-expanded', open)
  menu.innerHTML = icon(open ? 'x' : 'menu')
  toggleCategories(false)
}
const anchors = [...$$('nav a'), $('#nav-activities')]
const sections = $$('main>section')
function setActive() {
  header.classList.toggle('scrolled', scrollY > 45)
  const id = sections
    .filter((el) => el.getBoundingClientRect().top <= Math.min(innerHeight * 0.34, 260))
    .at(-1)?.id
  for (const a of anchors) {
    const active = a.hash ? a.hash === '#' + id : id === 'activites'
    a.classList.toggle('active', active)
    if (active) a.setAttribute('aria-current', 'location')
    else a.removeAttribute('aria-current')
  }
}
setActive()
addEventListener('scroll', setActive, { passive: true })
menu.onclick = () => toggleMenu(!header.classList.contains('open'))
$('#nav-activities').onclick = () => toggleCategories(categories.hidden)
document.addEventListener('click', (e) => {
  if (!e.target.closest('.nav-group')) toggleCategories(false)
  if (
    !e.composedPath().includes(header) ||
    e.target.closest('header a,header [data-filter],.nav-actions [data-form],.fav-list')
  )
    toggleMenu(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') toggleMenu(false)
})
function jump(id) {
  if (location.hash !== '#' + id) location.hash = id
  else document.getElementById(id).scrollIntoView()
}

// Paysages de la page d’accueil
let slide = 0
const landscape = $('.landscapes')
const heroPlay = $('#hero-play')
const sources = [
  ['vallee', 'Randonnée à l’aube'],
  ['quad', 'Traversée en quad'],
  ['domaine', 'Projection du domaine'],
  ['lodge', 'Soirée au lodge'],
]
let heroTimer, heroPlaying, heroVisible = false
function scheduleHero() {
  clearTimeout(heroTimer)
  if (heroPlaying && heroVisible && !document.hidden && !modal.open) {
    heroTimer = setTimeout(() => changeSlide(1), 5000)
  }
}
function setHeroPlaying(enabled) {
  heroPlaying = enabled
  heroPlay.innerHTML = icon(enabled ? 'pause' : 'play')
  heroPlay.setAttribute('aria-label', (enabled ? 'Suspendre' : 'Lancer') + ' le défilement des paysages')
  $('#slide-num').setAttribute('aria-live', enabled ? 'off' : 'polite')
  scheduleHero()
}
heroPlay.addEventListener('click', () => setHeroPlaying(!heroPlaying))
reduced.addEventListener('change', () => setHeroPlaying(!reduced.matches))
document.addEventListener('visibilitychange', scheduleHero)
new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting
  scheduleHero()
}).observe(landscape)
setHeroPlaying(!reduced.matches)

async function changeSlide(by) {
  clearTimeout(heroTimer)
  slide = (slide + by + sources.length) % sources.length
  const [name, alt] = sources[slide]
  const num = slide
  let next = $('img:nth-child(1)', landscape)
  if (slide) {
    next = $('[data-name="' + name + '"]', landscape)
    if (!next) {
      next = new Image()
      next.dataset.name = name
      next.setAttribute('aria-hidden', 'true')
      next.src = photo(name)
      next.alt = alt
      landscape.append(next)
    }
  }
  try {
    await next.decode()
  } catch {
    // Garder le paysage actuel si le suivant ne se charge pas.
    if (num === slide) scheduleHero()
    return
  }
  if (num !== slide) return
  $$('img', landscape).forEach((i) => {
    i.classList.toggle('current', i === next)
    i.setAttribute('aria-hidden', i !== next)
  })
  $('#slide-num').textContent = pad(slide + 1)
  $('.counter i').style.width = ((slide + 1) * 100) / sources.length + '%'
  scheduleHero()
}
function swipe(el, cb) {
  let x, y
  el.addEventListener(
    'touchstart',
    (e) => {
      x = e.touches[0].clientX
      y = e.touches[0].clientY
    },
    { passive: true }
  )
  el.addEventListener(
    'touchend',
    (e) => {
      const dx = x - e.changedTouches[0].clientX
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(y - e.changedTouches[0].clientY)) cb(Math.sign(dx))
    },
    { passive: true }
  )
}
swipe($('.hero'), changeSlide)

// Catalogue et favoris
const favorites = new Set()
try {
  for (const id of JSON.parse(localStorage.getItem('mamba-favs') || '[]'))
    if (activities.some((a) => a.id === id)) favorites.add(id)
} catch {}
function renderFavorites() {
  const count = $('.fav-list b')
  count.hidden = !favorites.size
  count.textContent = favorites.size
  $$('[data-heart]').forEach((el) => {
    const id = el.dataset.heart,
      selected = favorites.has(id)
    el.setAttribute('aria-pressed', selected)
    el.setAttribute(
      'aria-label',
      (selected ? 'Retirer des favoris · ' : 'Ajouter aux favoris · ') + find(id).name
    )
  })
}
function heart(id) {
  return `<button class="round heart" data-heart="${id}">${icon('heart')}</button>`
}
function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id)
  else favorites.add(id)
  try {
    localStorage.setItem('mamba-favs', JSON.stringify([...favorites]))
  } catch {}
  if (modal.open && modal.dataset.view === 'favorites') showList('favorites')
  renderFavorites()
}
const filters = $('#filters'),
  cards = $('#cards'),
  expand = $('#see-all')
for (const [id, [name, glyph]] of Object.entries(groups)) {
  categories.insertAdjacentHTML('beforeend', `<button data-filter="${id}">${icon(glyph)}${name}</button>`)
  filters.insertAdjacentHTML('beforeend', `<button data-filter="${id}">${name}</button>`)
}
function renderCards(all = false, group = 'all') {
  cards.classList.toggle('all', all)
  filters.hidden = !all
  $$('[data-page]').forEach((b) => (b.hidden = all))
  expand.innerHTML = all ? 'Réduire ' + icon('minus') : 'Tout voir ' + icon('grid-2x2')
  expand.setAttribute('aria-expanded', all)
  $$('button', filters).forEach((el) => el.setAttribute('aria-pressed', el.dataset.filter === group))
  cards.innerHTML = activities
    .filter((a) => group === 'all' || group === a.group)
    .map(
      (a) => `
    <article class="card">
      <button class="cover" data-item="${a.id}">
        <img data-image="${a.img}" src="${photo(a.img)}" alt="" loading="lazy">
        <span class="tag">${icon(a.icon)} ${groups[a.group][0]}</span>
        <span class="card-title">${a.name} ${icon('arrow-up-right')}</span>
      </button>
      ${heart(a.id)}
    </article>`
    )
    .join('')
  cards.scrollLeft = 0
  renderFavorites()
}
expand.onclick = () => renderCards(filters.hidden)
function page(by) {
  const step = cards.children[1].offsetLeft - cards.children[0].offsetLeft
  const perPage = Math.round(cards.clientWidth / step)
  const end = cards.scrollWidth - cards.clientWidth
  const pos =
    by > 0 && cards.scrollLeft >= end - 2
      ? 0
      : by < 0 && cards.scrollLeft < 2
        ? end
        : cards.scrollLeft + step * by * perPage
  cards.scrollTo({ left: pos, behavior: reduced.matches ? 'auto' : 'smooth' })
}
renderCards()
$('#packages').innerHTML = stays
  .slice(0, 3)
  .map(
    (s) => `
  <button class="package" data-item="${s.id}">
    <img src="${photo(s.img)}" loading="lazy" alt="">
    <div><span class="tag">${icon('clock')}${s.duration}</span>
    <h3>${s.name}</h3><p>${s.intro}</p>
    <span class="price"><strong>${money(s.price)}</strong><small>/ ${s.unit}</small>${icon('arrow-up-right')}</span></div>
  </button>`
  )
  .join('')
$('#mosaic').innerHTML = gallery
  .slice(0, 5)
  .map(
    ([img, alt], i) =>
      `<button data-photo="${i}"><img loading="lazy" src="${photo(img)}" alt="${alt}">${icon('expand')}</button>`
  )
  .join('')

// Fenêtre commune aux fiches, au diaporama et aux demandes
const body = $('.dialog-body')
let previous = '',
  timer
function show(view, content, mode = '') {
  clearTimeout(timer)
  modal.className = mode
  modal.dataset.view = view
  body.innerHTML = content
  if (!modal.open) {
    modal.append(sound)
    modal.showModal()
    scheduleHero()
  }
  body.scrollTop = 0
  $('.close').focus({ preventScroll: true })
}
modal.addEventListener('close', () => {
  scheduleHero()
  $('.nav-actions').prepend(sound)
  clearTimeout(timer)
  previous = ''
  body.replaceChildren()
})
modal.addEventListener('click', (e) => {
  if (e.target !== modal) return
  const r = modal.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close()
})
function title(category, name) {
  return `<div class="eyebrow">${category}</div><h2 id="modal-title">${name}</h2>`
}
function showItem(id) {
  const a = find(id)
  previous = modal.open ? modal.dataset.view : ''
  const prices = a.prices
    ?.map((s) => {
      const [key, val] = s.split('|')
      return `<li><span>${key}</span><b>${val}</b></li>`
    })
    .join('')
  show(
    'item',
    `
    <div class="detail-cover">
      <img src="${photo(a.img)}" alt="${a.name}">
      ${previous ? `<button class="round back" data-open="${previous}" aria-label="Retour">${icon('arrow-left')}</button>` : ''}
      ${a.group ? heart(a.id) : ''}
    </div>
    <div class="inside">
      ${title(a.group ? a.tag + ' · Phase ' + a.phase : a.duration, a.name)}
      <p class="lead">${a.intro}</p>
      ${a.details.map((d) => `<p>${d}</p>`).join('')}
      ${prices ? `<h3>Tarifs envisagés · FCFA</h3><ul class="rates">${prices}</ul>` : `<strong>${a.price ? 'Tarif indicatif · ' : ''}${labelPrice(a)}</strong>`}
      <p class="fine">Projet en développement. Programme, tarifs et visuels non contractuels.</p>
      <div class="actions"><button class="btn" data-form="visite" data-choice="${id}">Pré-réserver ${icon('arrow-up-right')}</button>
      <button class="text-btn" data-form="interet" data-choice="${id}">Ça m’intéresse ${icon('bell')}</button></div>
    </div>`
  )
  renderFavorites()
}
function showList(view) {
  const fav = view === 'favorites',
    packs = view === 'packages'
  const list = fav ? [...favorites].map(find) : packs ? stays : activities
  const head = fav ? 'Mes favoris' : packs ? 'Toutes les formules' : 'Tarifs par activité'
  const content = list
    .map(
      (a) => `
    <div class="row"><button data-item="${a.id}"><img loading="lazy" src="${photo(a.img)}" alt="">
      <span>${a.name}<small>${a.duration ? a.duration + ' · ' : a.price ? 'Dès ' : ''}${labelPrice(a)}</small></span>${icon('chevron-right')}</button>
      ${fav ? heart(a.id) : ''}</div>`
    )
    .join('')
  show(
    view,
    `<div class="inside">${title(fav ? 'Ma sélection' : 'Prix indicatifs', head)}
    ${!fav && !packs ? '<p>Entrée adulte 2 000 FCFA · enfant 1 500 FCFA. Consultez chaque fiche pour les variantes et options.</p>' : ''}
    ${fav && !list.length ? '<p>Utilisez le cœur sur une activité pour la retrouver ici sur cet appareil.</p><button class="btn" data-jump="activites">Explorer les activités</button>' : content}
    ${!fav ? `<p class="fine">Tarifs prévisionnels. Ouverture à confirmer.</p><button class="text-btn" data-open="${packs ? 'prices' : 'packages'}">${packs ? 'Tarifs par activité' : 'Voir les forfaits'} ${icon('arrow-right')}</button>` : ''}
    ${fav && list.length ? '<button class="btn" data-form="interet" data-choice="favoris">Signaler mon intérêt pour ma sélection</button>' : ''}
    </div>`
  )
  renderFavorites()
}

const story = [
  [
    'domaine',
    'Mamba Petit, Yabassi',
    'Près de la vallée du Nkam, au Cameroun, nous imaginons un parc de 10 hectares où se retrouver en pleine nature.',
  ],
  [
    'quad',
    'Sur la terre rouge',
    'Moto, quad et buggy. Des boucles d’initiation aux raids, chacun avancera à son rythme avec un guide.',
  ],
  [
    40,
    'Au fil de l’eau',
    'À pied ou en VTT, les sentiers mèneront vers les cascades, à l’écart du bruit des moteurs.',
  ],
  [
    10,
    'Une journée en famille',
    'Une matinée à la ferme, une halte aux jeux et une balade pour apprendre à observer la forêt.',
  ],
  [
    'lodge',
    'La nuit à Petit Mamba',
    'À terme, place à la table au feu de bois, aux soins du spa et aux premières nuits en chalet.',
  ],
  [
    'vallee',
    'Le projet commence ici',
    'L’ouverture reste à confirmer. Dites-nous ce qui vous attire ou rejoignez le projet comme partenaire.',
  ],
]
let media,
  index = 0,
  playing = false
function schedule() {
  clearTimeout(timer)
  if (playing) timer = setTimeout(() => move(1), 6000)
}
function move(by) {
  index = (index + by + media.length) % media.length
  const storyMode = media === story
  const [img, name, description] = media[index]
  const last = storyMode && index === media.length - 1
  if (last) playing = false
  const frame = $('.frame')
  frame.innerHTML = `<img src="${photo(img)}" alt="${name}">`
  $('#modal-title').textContent = name
  $('.caption p').textContent = description || ''
  $('.media-num').textContent = pad(index + 1) + ' / ' + pad(media.length)
  $('.finale').hidden = !last
  if (storyMode) {
    $('.frame').classList.toggle('paused', !playing)
    $('[data-play]').innerHTML = icon(playing ? 'pause' : 'play')
    $('[data-play]').setAttribute('aria-label', playing ? 'Pause' : 'Lecture')
  }
  schedule()
}
function showMedia(view, start = 0) {
  media = view === 'story' ? story : view === 'plans' ? plans : gallery
  playing = media === story && !reduced.matches
  index = start
  show(
    view,
    `
    <div class="frame"></div>
    <div class="media-label">${media === plans ? 'Plans de principe · à valider' : 'Projections du projet · IA'}</div>
    <div class="caption"><h2 id="modal-title" aria-live="polite"></h2><p></p>
      <button class="btn finale" data-form="interet" hidden>Suivre le lancement ${icon('bell')}</button>
    </div>
    <div class="media-tools">
      <span class="media-num"></span>
      <button class="round" data-move="-1" aria-label="Image précédente">${icon('arrow-left')}</button>
      ${media === story ? '<button class="round" data-play></button>' : ''}
      <button class="round" data-move="1" aria-label="Image suivante">${icon('arrow-right')}</button>
    </div>`,
    'media ' + view
  )
  move(0)
  swipe($('.frame'), move)
}
modal.addEventListener('keydown', (e) => {
  if (!modal.classList.contains('media') || sound.contains(e.target)) return
  if (e.key === 'ArrowRight') move(1)
  if (e.key === 'ArrowLeft') move(-1)
})

const zones = [
  ['Pistes et arène', 18, 22, ['moto', 'quad', 'course', 'fitness']],
  ['Forêt et rivière', 50, 21, ['rando', 'foret', 'vtt', 'pirogue']],
  ['Petit Mamba', 85, 17, ['lodge', 'camp', 'romance', 'spa']],
  ['Sanctuaire', 70, 46, ['faune']],
  ['Ferme', 84, 73, ['ferme']],
  ['Aire de jeux', 48, 75, ['jeux', 'anniv']],
  ['Accueil et table', 20, 60, ['lounge', 'events']],
]
let zone = 0
function showZone(current) {
  zone = current
  const [name, , , ids] = zones[zone]
  $$('.pin').forEach((el, i) => el.setAttribute('aria-pressed', i === zone))
  $('#zone-name').textContent = pad(zone + 1) + ' · ' + name
  $('#zone-items').innerHTML = ids
    .map(
      (id) =>
        `<button data-item="${id}">${icon(find(id).icon)}${find(id).name} ${icon('arrow-up-right')}</button>`
    )
    .join('')
}
function explore() {
  show(
    'explore',
    `<div class="inside">
    ${title('Illustration du projet · IA', 'Le futur domaine')}
    <div class="map-grid">
      <div class="map-visual">
        <img src="${photo('parc')}" alt="Plan illustré du domaine avec sept zones imaginées autour de la forêt">
        ${zones.map(([name], i) => `<button aria-label="${name}" class="pin" data-zone="${i}">${i + 1}</button>`).join('')}
      </div>
      <div class="map-info">
        <p>Choisissez un numéro sur le plan pour découvrir les activités prévues.</p>
        <h3 id="zone-name" aria-live="polite"></h3>
        <div id="zone-items"></div>
        <a class="text-btn map-link" href="${$('.location').href}" target="_blank" rel="noopener noreferrer">${icon('map-pin')} Voir sur Google Maps</a>
        <button class="text-btn" data-open="plans">Plans techniques ${icon('arrow-up-right')}</button>
      </div>
    </div>
    <p class="fine">Plan d’ambiance sans échelle. Les emplacements, les distances et les accès restent à valider.</p>
  </div>`,
    'explore'
  )
  $$('.pin').forEach((el, i) => {
    el.style.left = zones[i][1] + '%'
    el.style.top = zones[i][2] + '%'
  })
  showZone(zone)
}

function openView(view) {
  if (view === 'explore') return explore()
  if (['gallery', 'story', 'plans'].includes(view)) return showMedia(view)
  if (view === 'finance')
    return show(
      view,
      `<div class="inside">
    ${title('Partenariats', 'Financer le projet')}
    <p class="lead">Notre objectif de lancement est de 24 millions de FCFA, dont 18 millions de financements extérieurs envisagés.</p>
    <p>Nous cherchons des partenaires pour les études et les infrastructures, l’équipement sportif, les circuits touristiques, la formation et la restauration locale.</p>
    <h3>Budget envisagé en FCFA</h3>
    <ul class="rates"><li>Études et autorisations <b>1,5 M</b></li><li>Lancement du parc <b>22,5 M</b></li><li>Sport, événements et spa <b>17 M</b></li><li>Hébergements et faune <b>30 M</b></li><li>Programme global <b>71 M</b></li></ul>
    <p>Estimations préliminaires hors acquisition du terrain et travaux routiers lourds. Chaque étape dépendra de la demande, des études et des autorisations. L’extension du spa représente 5 M FCFA dans la deuxième phase.</p>
    <p class="fine">Ces hypothèses ne constituent pas une offre de placement. Aucun rendement garanti. Tout investissement nécessitera une étude et un contrat validé.</p>
    <div class="actions">
    <button class="btn" data-form="partenaire">Échanger sur le projet ${icon('arrow-up-right')}</button>
    <a class="text-btn" download="Presentation-Mamba.pdf" href="assets/presentation.pdf">Présentation PDF ${icon('download')}</a>
    </div></div>`
    )
  if (view === 'privacy')
    return show(
      view,
      `<div class="inside">
    ${title('Mamba Forest Adventures', 'Données personnelles')}
    <p>Vos réglages audio et vos favoris restent dans votre navigateur. Retirez une activité de vos favoris avec le bouton en forme de cœur. Aucune inscription n’est nécessaire pour explorer le site.</p>
    <p>Vos demandes sont destinées à mambaaventures@gmail.com. Le site en ligne conserve votre nom, votre e-mail et le contenu du formulaire et les transmet par e-mail à l’équipe du projet pour qu’elle puisse vous répondre. Les demandes sont conservées au maximum douze mois. Aucune donnée bancaire n’est demandée.</p>
    <p>Pour retirer votre accord, demander une copie, une correction ou la suppression de vos informations, utilisez l’adresse e-mail de votre demande et indiquez sa référence dans le message.</p>
    <button class="btn" data-form="donnees">Contacter l’équipe ${icon('mail')}</button></div>`
    )
  showList(view)
}

const offline = document.documentElement.hasAttribute('data-offline') || location.protocol === 'file:'
const contact = $('.contacts a[href^="mailto:"]').href
const formNames = {
  visite: 'Pré-réserver',
  interet: 'Suivre le lancement',
  partenaire: 'Devenir partenaire',
  donnees: 'Mes données',
}
const types = { visite: 'Visite', interet: 'Intérêt', partenaire: 'Partenariat' }
function form(type, choice = '') {
  const item = find(choice)
  const visit = type === 'visite',
    partner = type === 'partenaire',
    privacy = type === 'donnees'
  const options = (arr) => arr.map((a) => `<option value="${a.id}">${a.name}</option>`).join('')
  const desc = visit
    ? 'Renseignez vos souhaits de visite. L’ouverture reste à confirmer. Cette demande gratuite ne garantit aucune place.'
    : partner
      ? 'Proposez une collaboration à l’équipe de Mamba Forest Adventures.'
      : 'Indiquez ce qui vous intéresse pour être recontacté lors du lancement.'
  show(
    'form',
    `<div class="inside">
    ${title('Mamba Forest Adventures', formNames[type])}
    ${
      privacy
        ? ''
        : `<div class="switch">${Object.entries(types)
            .map(([k, v]) => `<button data-switch="${k}" aria-pressed="${k === type}">${v}</button>`)
            .join('')}</div>
    <p class="form-intro">${desc}</p>`
    }
    <form>
      <input type="hidden" name="type" value="${type}">
      ${
        partner
          ? `<label>Type de partenariat<select name="choice">
        <option>Financement ou investissement</option><option>Équipements et infrastructures</option><option>Tourisme et hébergement</option><option>Production et restauration locales</option><option>Sport et formation</option><option>Environnement et éducation</option><option>Autre collaboration</option>
      </select></label>`
          : privacy
            ? '<input type="hidden" name="choice" value="Données personnelles">'
            : `
      <label>${visit ? 'Activité ou formule' : 'Mon intérêt'}<select name="choice">
        <option value="parc">${visit ? 'Visite du parc à la carte' : 'Toute l’actualité du parc'}</option>
        ${favorites.size ? '<option value="favoris">Ma sélection de favoris</option>' : ''}
        <optgroup label="Forfaits et séjours">${options(stays)}</optgroup>
        <optgroup label="Activités">${options(activities)}</optgroup>
      </select></label>
      <p class="fine" id="selection" hidden></p>`
      }
      ${
        visit
          ? `<div class="fields">
        <label>Date souhaitée (facultatif)<input type="date" name="date" min="${new Date(Date.now() + 3600000).toISOString().slice(0, 10)}" max="2099-12-31"></label>
        <label><span id="units">Personnes</span><input name="count" type="number" min="1" max="500" required value="1"></label>
        </div><output id="estimate" hidden></output>`
          : ''
      }
      <div class="fields">
        <label>Nom complet<input required name="name" autocomplete="name" minlength="2" maxlength="100" placeholder="Votre nom"></label>
        <label>Adresse e-mail<input required type="email" name="email" autocomplete="email" maxlength="254" placeholder="vous@exemple.com"></label>
      </div>
      <label>Message ${partner || privacy ? '' : '(facultatif)'}<textarea name="message" rows="3" maxlength="1500" ${partner || privacy ? 'required' : ''} placeholder="${partner ? 'Votre organisation et votre proposition' : privacy ? 'Votre demande et sa référence' : 'Vos questions ou vos envies…'}"></textarea></label>
      <label class="consent"><input type="checkbox" required name="consent">J’accepte que l’équipe conserve ces informations pendant 12 mois maximum pour traiter ma demande et me recontacter.</label>
      <p class="fine">${offline ? 'Un e-mail sera préparé. Confirmez son envoi dans votre messagerie.' : 'Votre demande sera adressée à l’équipe de Mamba.'} <a class="mail-option" href="${contact}">mambaaventures@gmail.com</a></p>
      <p role="alert" hidden></p>
      <a class="text-btn mail-option" id="alternative" hidden>Envoyer par ma messagerie ${icon('mail')}</a>
      <button class="btn" type="submit">${offline ? 'Préparer mon e-mail' : 'Envoyer ma demande'} ${icon('send')}</button>
    </form></div>`
  )
  const f = $('form', modal)
  const { choice: select, count } = f.elements
  if (!partner && !privacy) {
    if (item || choice === 'favoris') select.value = choice
    function update() {
      const current = find(select.value)
      const favoritesChosen = select.value === 'favoris'
      $('#selection').hidden = !favoritesChosen
      $('#selection').textContent = favoritesChosen
        ? [...favorites].map((id) => find(id).name).join(' · ')
        : ''
      if (!visit) return
      $('#units').textContent =
        { famille: 'Familles', couple: 'Couples', chalet: 'Chalets', groupe: 'Groupes', pilote: 'Pilotes' }[
          current?.unit
        ] || 'Personnes'
      const estimate = $('#estimate')
      estimate.hidden = !current?.price || !count.validity.valid
      estimate.textContent = estimate.hidden
        ? ''
        : 'Estimation indicative dès ' + money(current.price * Number(count.value)) + ' · hors options'
    }
    update()
    select.onchange = update
    if (visit) count.oninput = update
  }
  $$('[data-switch]').forEach(
    (b) =>
      (b.onclick = () => {
        if (b.getAttribute('aria-pressed') === 'true') return
        const values = new FormData(f)
        form(b.dataset.switch, select.value)
        for (const key of ['name', 'email', 'message']) $('form', modal).elements[key].value = values.get(key)
      })
  )
  f.onsubmit = submit
}

function summary(data) {
  const choice =
    find(data.choice)?.name ||
    $('#selection')?.textContent ||
    (data.choice === 'parc' ? 'Mamba Forest Adventures' : data.choice)
  return [
    formNames[data.type],
    data.name,
    data.email,
    choice,
    data.date && 'Date souhaitée · ' + data.date,
    data.count && $('#units').textContent + ' · ' + data.count,
    $('#estimate')?.textContent,
    data.message,
    data.type === 'visite' && 'Demande sans engagement. Aucune place confirmée.',
  ]
    .filter(Boolean)
    .join('\n')
}

function emailLink(data, recap) {
  return (
    contact +
    '?subject=' +
    encodeURIComponent('Mamba · ' + formNames[data.type]) +
    '&body=' +
    encodeURIComponent(recap.replaceAll('\n', '\r\n'))
  )
}

async function submit(e) {
  e.preventDefault()
  const f = e.currentTarget,
    submitBtn = $('[type=submit]', f),
    error = $('[role=alert]', f)
  if (submitBtn.disabled) return
  const data = Object.fromEntries(new FormData(f))
  if (data.choice === 'favoris') data.favorites = [...favorites]
  const details = summary(data)
  if (offline) {
    show(
      'draft',
      `<div class="inside">
      ${title('Version hors ligne', 'Votre e-mail est prêt')}
      <p>Ouvrez votre messagerie et confirmez l’envoi à <strong>mambaaventures@gmail.com</strong>. Aucune demande n’a encore été transmise.</p>
      <div class="actions">
        <a class="btn" href="${emailLink(data, details)}">Ouvrir ma messagerie ${icon('mail')}</a>
        <a class="text-btn" download="Mamba-brouillon.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(details)}">Télécharger le brouillon ${icon('download')}</a>
      </div>
    </div>`
    )
    return
  }
  $('#alternative', f).hidden = true
  submitBtn.disabled = true
  submitBtn.textContent = 'Envoi en cours…'
  error.hidden = true
  try {
    const response = await fetch('/api/demandes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error(String(response.status))
    const { reference, notification } = await response.json()
    if (!reference) throw new Error()
    if (!f.isConnected) return
    const recap = details + '\nRéférence ' + reference
    const pending = notification !== 'accepted'
    show(
      'sent',
      `<div class="inside">
      ${title('Référence ' + reference, 'Demande enregistrée')}
      <p>${data.type === 'visite' ? 'Votre souhait de visite est enregistré. Il ne s’agit pas d’un billet. Aucun paiement n’a été effectué.' : 'Merci. L’équipe pourra vous répondre à l’adresse indiquée.'}</p>
      ${
        pending
          ? `<p>L’envoi automatique à l’équipe est en attente. Vous pouvez aussi envoyer votre récapitulatif directement.</p>
      <a class="text-btn mail-option" href="${emailLink(data, recap)}">Écrire à Mamba ${icon('mail')}</a>`
          : ''
      }
      <div class="actions"><button class="btn" data-close>Terminer ${icon('check')}</button>
      <a class="text-btn" download="Mamba-${reference}.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(recap)}">Mon récapitulatif ${icon('download')}</a></div>
    </div>`
    )
  } catch (err) {
    error.textContent =
      err.message === '400'
        ? 'Vérifiez votre nom, votre e-mail et les informations saisies.'
        : err.message === '429'
          ? 'Trop de demandes rapprochées. Réessayez un peu plus tard.'
          : 'Enregistrement non confirmé. Vérifiez la connexion au serveur puis réessayez.'
    if (!f.isConnected) return
    if (!['400', '429'].includes(err.message)) {
      const fallback = $('#alternative', f)
      fallback.href = emailLink(data, details)
      fallback.hidden = false
      f.oninput = () => {
        fallback.hidden = true
      }
    }
    error.hidden = false
    submitBtn.disabled = false
    submitBtn.textContent = 'Réessayer'
  }
}

document.addEventListener('click', (e) => {
  const button = e.target.closest('button')
  if (!button) return
  const d = button.dataset
  if (d.zone !== undefined) showZone(+d.zone)
  if (d.slide) changeSlide(+d.slide)
  if (d.page) page(+d.page)
  if (d.filter) {
    renderCards(true, d.filter)
    if (categories.contains(button)) jump('activites')
  }
  if (d.jump) {
    modal.close()
    jump(d.jump)
  }
  if (d.heart) toggleFavorite(d.heart)
  if (d.item) showItem(d.item)
  if (d.open) openView(d.open)
  if (d.form) form(d.form, d.choice)
  if (d.close !== undefined) modal.close()
  if (d.photo !== undefined) showMedia('gallery', +d.photo)
  if (d.move) move(+d.move)
  if (d.play !== undefined) {
    playing = !playing
    if (playing && index === media.length - 1) move(1)
    else {
      $('.frame').classList.toggle('paused', !playing)
      button.innerHTML = icon(playing ? 'pause' : 'play')
      button.setAttribute('aria-label', playing ? 'Pause' : 'Lecture')
      schedule()
    }
  }
})
