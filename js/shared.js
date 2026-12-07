/* 333paul.com — code commun desktop + mobile
   Contenu : content/projects.json et content/infos.json (édités dans Pages CMS).
   Médias  : originaux dans Assets/, versions web générées dans web/ (voir scripts/optimize_media.py). */

const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const IS_MOBILE = document.documentElement.classList.contains('m');

/* Système de mouvement (validé) :
   ressort de base 300/34 (volet, aimants, isolation) · ressort signature 445/40 (vue 01 → 02)
   fondus 250 ms en --cubic · survols 250 ms en --soft · pression 150 ms en --close */
const MOTION = {
  baseK: 300, baseC: 34,
  sigK: 445, sigC: 40,
  fadeMs: 250,          // fondu d'une ligne / de l'email
  lnStep: 25,           // décalage entre deux lignes de la description
  introMs: 1500,        // description ouverte à l'arrivée
  dim: 0.05,            // opacité des images derrière la description
  emailHoldMs: 1600,    // durée d'affichage de « copied to clipboard »
};

/* ---------- Ressorts ---------- */
function springSampler(k, c) {
  const dt = 1 / 1000, xs = [0];
  let x = 0, v = 0, t = 0;
  while (t < 4) {
    const a = -k * (x - 1) - c * v; v += a * dt; x += v * dt; t += dt; xs.push(x);
    if (t > 0.05 && Math.abs(x - 1) < 0.0005 && Math.abs(v) < 0.01) break;
  }
  const dur = t * 1000;
  return { dur, at: ms => ms >= dur ? 1 : xs[Math.min(xs.length - 1, Math.round(ms))] };
}
function springEasing(k, c) {
  const s = springSampler(k, c), pts = [];
  for (let ms = 0; ms < s.dur; ms += 16) pts.push(+s.at(ms).toFixed(4));
  pts.push(1);
  return { easing: `linear(${pts.join(',')})`, dur: Math.round(s.dur) };
}
(function applyMotionVars() {
  const r = document.documentElement.style, e = springEasing(MOTION.baseK, MOTION.baseC);
  // linear() : Safari 17.2+, Firefox 112+, Chrome 113+ ; sinon courbe proche du ressort
  const ok = window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 1)');
  r.setProperty('--desc-ease', ok ? e.easing : 'cubic-bezier(0.22, 1, 0.36, 1)');
  r.setProperty('--desc-dur', e.dur + 'ms');
  r.setProperty('--ln-dur', MOTION.fadeMs + 'ms');
  r.setProperty('--dim', MOTION.dim);
})();

/* ---------- Ordre et tailles ---------- */
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
// orientation fixe par image ; taille tirée au hasard dans son orientation, jamais la même que la voisine
const SIZE_SETS = { P: ['S_P', 'M_P', 'L_P'], L: ['M_L', 'L_L'] };
const orientationOf = r => (r > 1 ? 'L' : 'P');
function pickSizes(list, prevSize, wrap) {
  let last = prevSize;
  list.forEach((it, i) => {
    // vidéos : toujours en 3:4, jamais rognées en carré (M_P)
    let opts = SIZE_SETS[orientationOf(it.ratio)].filter(s => s !== last && !(s === 'M_P' && isVideo(it.src)));
    if (wrap && i === list.length - 1) { const o2 = opts.filter(s => s !== list[0].size); if (o2.length) opts = o2; }
    it.size = opts[Math.random() * opts.length | 0];
    last = it.size;
  });
  return list;
}

/* ---------- Médias ---------- */
const isVideo = p => /\.(mp4|mov|webm)$/i.test(p);
// prévisualisation (raw.githack.com) : contenu et médias relus en direct sur la branche GitHub, sans cache
const BASE = /githack\.com$/.test(location.hostname)
  ? 'https://raw.githubusercontent.com/x333Paul/333Paul-Website/claude/project-thread-te81xy/' : '';
const local = p => BASE + String(p || '').replace(/^\//, '');      // chemins relatifs : marche sur 333paul.com comme en prévisualisation
const stem = p => local(p).split('/').pop().replace(/\.[^.]+$/, '');
// version web générée par scripts/optimize_media.py ; si elle n'existe pas encore, on retombe sur l'original
function mediaNode(item, cssW, { lazy = false } = {}) {
  if (isVideo(item.src)) {
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.preload = lazy ? 'metadata' : 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.poster = `${BASE}web/${stem(item.src)}-poster.webp`;   // si la lecture auto est bloquée (iPhone en économie d'énergie…)
    v.src = `${BASE}web/${stem(item.src)}-1080.mp4`;
    v.addEventListener('error', () => { if (!v.dataset.fb) { v.dataset.fb = 1; v.src = local(item.src); } }, { once: true });
    v.setAttribute('aria-label', item.title);
    return v;
  }
  const img = new Image();
  img.alt = item.title; img.draggable = false; img.decoding = 'async';
  if (lazy) img.loading = 'lazy';
  if (/\.gif$/i.test(item.src)) { img.src = local(item.src); return img; }
  const s = stem(item.src);
  img.sizes = Math.round(cssW) + 'px';
  img.srcset = `${BASE}web/${s}-800.webp 800w, ${BASE}web/${s}-1600.webp 1600w`;
  img.src = `${BASE}web/${s}-1600.webp`;
  img.addEventListener('error', () => { if (!img.dataset.fb) { img.dataset.fb = 1; img.removeAttribute('srcset'); img.src = local(item.src); } });
  return img;
}
const mediaReady = n => n.tagName === 'VIDEO' ? n.readyState >= 2 : (n.complete && n.naturalWidth > 0);

/* ---------- Contenu ---------- */
let IMAGES = [];
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function getJSON(url) {
  const r = await fetch(BASE ? `${BASE}${url}?t=${Date.now()}` : url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}
function toImages(projects) {
  const list = [];
  (projects.projects || []).filter(p => p.visible !== false).forEach(p => (p.images || []).forEach((im, k) => {
    if (!im || !im.image) return;
    list.push({ id: `${p.title}-${k}`, title: (im.title && im.title.trim()) || p.title, src: im.image, ratio: im.orientation === 'paysage' ? 1.5 : 0.75 });
  }));
  return list;
}
function renderInfo(infos) {
  const link = (url, text, cls) => url
    ? `<a${cls ? ` class="${cls}"` : ''} href="${esc(url)}" target="_blank" rel="noopener">${text}</a>`
    : `<span${cls ? ` class="${cls}"` : ''}>${text}</span>`;
  const desc = document.querySelector('#info > .t-main');
  if (desc && infos.description) desc.innerHTML = esc(infos.description).replace(/\n/g, '<br>');
  const groups = [];
  if ((infos.previously || []).length) groups.push(`<div class="group"><p class="t-main ln">Previously at</p><p class="t-sub">${
    infos.previously.map(p => link(p.url, `· ${esc(p.name)}${p.role ? ` (${esc(p.role)})` : ''}`, 'ln')).join('')}</p></div>`);
  const c = infos.contact || {};
  const contact = (c.links || []).map(l => link(l.url, esc(l.label)));
  if (c.email) contact.push(`<a href="#" id="email" role="button" data-email="${esc(c.email)}">Email</a>`);
  if (contact.length) groups.push(`<div class="group"><p class="t-main ln">Contact</p><p class="t-sub ln">${contact.join(', ')}</p></div>`);
  if ((infos.clients || []).length) groups.push(`<div class="group"><p class="t-main ln">Clients &amp; Collaborations</p><p class="t-sub">${
    infos.clients.map(cl => link(cl.url, `· ${esc(cl.name)}`, 'ln')).join('')}</p></div>`);
  const inner = document.querySelector('#more .more-inner');
  if (inner && groups.length) inner.innerHTML = groups.join('');
}

/* ---------- Email : copie, avec le même fondu que la description ---------- */
function bindEmail() {
  const a = document.getElementById('email'); if (!a) return;
  a.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation();
    if (a.classList.contains('copied')) return;          // ni nouveau clic ni survol pendant le message
    try { navigator.clipboard.writeText(a.dataset.email || '').catch(() => {}); } catch {}
    const D = REDUCE ? 0 : MOTION.fadeMs;
    const swap = (text, done) => { a.classList.add('out'); setTimeout(() => { a.textContent = text; a.classList.remove('out'); if (done) done(); }, D); };
    a.setAttribute('aria-live', 'polite');
    a.classList.add('copied'); swap('copied to clipboard');
    clearTimeout(a._t); a._t = setTimeout(() => swap('Email', () => a.classList.remove('copied')), D + MOTION.emailHoldMs);
  });
}

/* ---------- Démarrage ---------- */
(async function boot() {
  document.getElementById('year').textContent = new Date().getFullYear();
  try {
    const [projects, infos] = await Promise.all([getJSON('content/projects.json'), getJSON('content/infos.json')]);
    IMAGES = toImages(projects);
    renderInfo(infos);
  } catch (e) { console.error(e); }
  bindEmail();
  const s = document.createElement('script');
  s.src = IS_MOBILE ? 'js/mobile.js' : 'js/desktop.js';
  document.body.appendChild(s);
  // passage d'un côté à l'autre du seuil mobile/desktop (fenêtre redimensionnée) : on recharge la bonne version
  matchMedia('(max-width: 768px)').addEventListener('change', () => location.reload());
})();
