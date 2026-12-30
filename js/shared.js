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

/* ---------- Retours haptiques (phase de test) ----------
   Android (Chrome, Firefox…) : navigator.vibrate, partout : taps, images qui passent au scroll, ouverture…
     (le navigateur ne vibre qu'après un premier tap sur la page).
   iPhone (Safari 17.4+) : le web n'a qu'une seule vibration, celle de l'interrupteur <input switch>, et depuis
     iOS 26.5 elle ne part plus par script : il faut que le doigt tape l'interrupteur lui-même. On pose donc un
     interrupteur invisible sur les éléments tapables (principe de la librairie ios-haptics de tijnjh, MIT).
     Conséquence : sur iPhone, taps seulement (une seule intensité), rien pendant le défilement.
   Ordinateurs (trackpad du Mac compris) : aucun accès web au retour haptique.
   Réglages : 333paul.com/?haptics ouvre un panneau de test (voir js/haptics-lab.js), gardé dans ce navigateur. */
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const HAPTIC_DEFAULTS = {
  on: true,
  //          actif     Android : durée (ms) ou motif [vibre, pause, vibre…]
  scroll: { on: true,  ms: 6 },            // une image passe le centre (feed)
  snap:   { on: false, ms: 10 },           // l'aimant cale une image au centre (fin du geste)
  open:   { on: true,  ms: [8, 60, 14] },  // ouverture d'un projet (l'image s'agrandit)
  swipe:  { on: true,  ms: 8 },            // image suivante dans la vue projet
  edge:   { on: true,  ms: [5, 40, 5] },   // bout du projet : plus d'image de ce côté
  next:   { on: true,  ms: 12 },           // projet suivant
  close:  { on: true,  ms: 10 },           // fermeture du projet (×)
  info:   { on: true,  ms: 8 },            // + / − (description, panneau du projet)
  email:  { on: true,  ms: [8, 50, 8] },   // email copié
  grant:  { on: true,  ms: 850 },          // iPhone seulement : durée de la « fenêtre après le geste » (voir iosHaptic)
  drag:   { on: true,  ms: 120 },          // iPhone seulement : cran pendant le glissé dans un projet (durée pendant laquelle le doigt peut basculer l'interrupteur, voir mobile.js)
  dragAt: { on: true,  ms: 12 },           // iPhone seulement : distance du doigt (px) qui déclenche ce cran
};
const HAPTIC = (function () {
  const c = JSON.parse(JSON.stringify(HAPTIC_DEFAULTS));
  try { const s = JSON.parse(localStorage.getItem('haptics-v2') || 'null'); if (s) for (const k in s) c[k] = typeof c[k] === 'object' ? { ...c[k], ...s[k] } : s[k]; } catch {}
  return c;
})();
const hapticOn = kind => HAPTIC.on && !!(HAPTIC[kind] && HAPTIC[kind].on);
let hapticLog = null, iosTapT = -1e9;   // le panneau de test s'y branche pour afficher ce qui part
// Android : vibre (sur iPhone, ne fait rien : ce sont les interrupteurs posés par hapticTap qui vibrent)
function haptic(kind) {
  if (!hapticOn(kind)) return;
  if (IS_IOS) { iosHaptic(kind); return; }
  if (hapticLog) hapticLog(kind, navigator.vibrate ? 'vibrate' : 'none');
  if (!navigator.vibrate) return;
  try { navigator.vibrate(HAPTIC[kind].ms); } catch {}
}
/* iPhone, « fenêtre après le geste » (expérimental, appris sur le projet Danzo / librairie ios-vibrator-pro-max) :
   juste après un vrai geste du doigt (fin de toucher, clic), Safari laisse encore un clic par script sur
   l'interrupteur pendant un court instant. On en profite pour les vibrations qui suivent le geste :
   image suivante du projet, aimant, images qui passent pendant l'élan du scroll. Hors de cette fenêtre, rien.
   Selon la version d'iOS, Apple peut l'avoir fermée : dans ce cas il ne reste que les taps (hapticTap). */
let iosGrantT = -1e9, iosSw = null;
if (IS_IOS) ['touchend', 'click'].forEach(t => addEventListener(t, e => { if (e.isTrusted) iosGrantT = performance.now(); }, { capture: true, passive: true }));
function iosPulse() {
  if (!iosSw) {
    const l = document.createElement('label'); iosSw = document.createElement('input');
    iosSw.type = 'checkbox'; iosSw.setAttribute('switch', ''); iosSw.tabIndex = -1; iosSw.style.display = 'none';
    l.setAttribute('aria-hidden', 'true'); l.style.cssText = 'position:fixed;width:1px;height:1px;left:0;top:0;opacity:0;pointer-events:none';
    const stop = e => e.stopPropagation();   // ces clics par script ne doivent jamais atteindre le site (fermer la description…)
    l.addEventListener('click', stop); iosSw.addEventListener('click', stop);
    l.appendChild(iosSw); document.body.appendChild(l); iosSw._l = l;
  }
  iosSw._l.click();
}
function iosHaptic(kind) {
  const now = performance.now();
  if (now - iosTapT < 800) return;                                   // le tap lui-même a déjà vibré
  if (!HAPTIC.grant || !HAPTIC.grant.on || now - iosGrantT > HAPTIC.grant.ms) { if (hapticLog) hapticLog(kind, 'none'); return; }
  // un motif [vibre, pause, vibre…] devient autant de « tac » (une seule intensité sur iPhone)
  const m = [].concat(HAPTIC[kind].ms); let t = 0;
  m.forEach((d, i) => { if (i % 2 === 0) { if (t) setTimeout(iosPulse, t); else iosPulse(); } t += d; });
  if (hapticLog) hapticLog(kind, 'grant');
}
// iPhone : interrupteur invisible par-dessus el ; le tap du doigt le bascule (= la vibration), puis le clic
// continue normalement vers el. `when` dit, au moment du toucher, si ce tap doit vibrer.
function hapticTap(el, kind, when) {
  if (!IS_IOS || !el || el.querySelector(':scope > [data-haptic]')) return;
  const label = document.createElement('label'), sw = document.createElement('input');
  label.setAttribute('data-haptic', kind); label.setAttribute('aria-hidden', 'true');
  label.style.cssText = 'position:absolute;inset:0;touch-action:manipulation;-webkit-tap-highlight-color:transparent;z-index:1';
  sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1;
  // jamais sous le doigt (sinon Safari bloque le défilement qui démarre dessus)
  sw.style.cssText = 'position:absolute;width:1px;height:1px;margin:0;visibility:hidden';
  sw.addEventListener('click', e => e.stopPropagation());   // le clic recopié sur l'interrupteur ne repart pas vers el
  label.addEventListener('touchstart', () => {
    const ok = hapticOn(kind) && (!when || when());
    sw.disabled = !ok;
    if (ok) { iosTapT = performance.now(); if (hapticLog) hapticLog(kind, 'ios'); }
  }, { passive: true });
  label.appendChild(sw);
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  el.appendChild(label);
}
if (/[?&]haptics\b/.test(location.search) || localStorage.getItem('haptics-lab')) {
  addEventListener('DOMContentLoaded', () => { const s = document.createElement('script'); s.src = 'js/haptics-lab.js'; document.body.appendChild(s); });
}

/* ---------- Molette crantée ----------
   Souris à crans (Windows surtout) : un cran = une image, sans passer par le scroll libre.
   Pad (Mac, Windows) et molettes libres / haute résolution gardent le scroll libre + aimant.
   Renvoie +1 / -1 pour un cran, 0 sinon. Le type d'appareil est retenu jusqu'au prochain indice contraire. */
let wheelKind = 'smooth', wheelLastT = 0;
function wheelNotch(e) {
  const now = performance.now(), gap = now - wheelLastT; wheelLastT = now;
  const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX, a = Math.abs(d);
  if (!a) return 0;
  if (e.deltaMode) wheelKind = 'notch';                          // Firefox, en lignes
  else if (a < 30) wheelKind = 'smooth';                         // petits pas : pad ou molette libre (un cran fait toujours 33 px ou plus)
  else if (gap > 120) wheelKind = a >= 40 ? 'notch' : 'smooth';  // début de geste par un grand saut : souris (un pad démarre toujours doucement)
  return wheelKind === 'notch' ? Math.sign(d) : 0;               // sinon, même appareil que l'évènement d'avant
}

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
// Tailles (Pages CMS) : une taille principale (toujours utilisée dans la vue projet, où elle donne le ratio)
// + des tailles secondaires possibles dans le carrousel. À chaque tour, une taille est tirée parmi elles,
// jamais la même que la voisine.
const SIZE_KEYS = ['S_P', 'M_P', 'L_P', 'M_L', 'L_L'];
const SIZE_RATIO = { S_P: 3 / 4, L_P: 3 / 4, M_P: 1, M_L: 3 / 2, L_L: 3 / 2 };   // largeur / hauteur
function pickSizes(list, prevSize, wrap) {
  let last = prevSize;
  list.forEach((it, i) => {
    let opts = it.allowed.filter(s => s !== last);
    if (wrap && i === list.length - 1) { const o2 = opts.filter(s => s !== list[0].size); if (o2.length) opts = o2; }
    if (!opts.length) opts = it.allowed;          // une seule taille possible : tant pis pour la règle des voisines
    it.size = opts[Math.random() * opts.length | 0];
    last = it.size;
  });
  return list;
}

/* ---------- Médias ---------- */
const isVideo = p => /\.(mp4|mov|webm)$/i.test(p);
// prévisualisation (raw.githack.com) : contenu et médias relus en direct sur la branche GitHub, sans cache
// (la branche ou le commit est lu dans l'adresse githack : …/x333Paul/333Paul-Website/<branche ou commit>/index.html)
const BASE = /githack\.com$/.test(location.hostname)
  ? 'https://raw.githubusercontent.com/' + location.pathname.split('/').slice(1, -1).join('/') + '/' : '';
const local = p => BASE + String(p || '').replace(/^\//, '');      // chemins relatifs : marche sur 333paul.com comme en prévisualisation
const stem = p => local(p).split('/').pop().replace(/\.[^.]+$/, '');
// version web générée par scripts/optimize_media.py ; si elle n'existe pas encore, on retombe sur l'original
// miniature floutée (web/placeholders.json) : posée en fond de l'image, elle remplace le gris le temps du chargement
let PH = {};
const phOf = src => { const p = PH[stem(src).replace(/^.*\//, '')]; return p && p.d; };
function withPlaceholder(n, src) {
  const d = phOf(src);
  if (d) n.style.background = `center / cover no-repeat url("${d}")`;
}
// lazy : l'image ne passe qu'après celles de l'écran (priorité basse), mais elle se charge quand même tout de suite :
// en défilant, on ne tombe jamais sur une image vide
function mediaNode(item, cssW, { lazy = false } = {}) {
  if (isVideo(item.src)) {
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.preload = lazy ? 'metadata' : 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.poster = `${BASE}web/${stem(item.src)}-poster.webp`;   // si la lecture auto est bloquée (iPhone en économie d'énergie…)
    v.src = `${BASE}web/${stem(item.src)}-1080.mp4`;
    v.addEventListener('error', () => { if (!v.dataset.fb) { v.dataset.fb = 1; v.src = local(item.src); } }, { once: true });
    v.setAttribute('aria-label', item.title);
    withPlaceholder(v, item.src);
    return v;
  }
  const img = new Image();
  img.alt = item.title; img.draggable = false; img.decoding = 'async';
  if (lazy) img.fetchPriority = 'low';
  withPlaceholder(img, item.src);
  if (/\.gif$/i.test(item.src)) { img.src = local(item.src); return img; }
  const s = stem(item.src);
  // densité plafonnée à 2× : sur un écran 3× la différence ne se voit pas sur des photos, le poids si (≈ ×2)
  img.sizes = Math.round(cssW * Math.min(1, 2 / (devicePixelRatio || 1))) + 'px';
  img.srcset = `${BASE}web/${s}-800.webp 800w, ${BASE}web/${s}-1200.webp 1200w, ${BASE}web/${s}-1600.webp 1600w`;
  img.src = `${BASE}web/${s}-1600.webp`;
  img.addEventListener('error', () => { if (!img.dataset.fb) { img.dataset.fb = 1; img.removeAttribute('srcset'); img.src = local(item.src); } });
  return img;
}
const mediaReady = n => n.tagName === 'VIDEO' ? n.readyState >= 2 : (n.complete && n.naturalWidth > 0);


/* ---------- Vue projet : outils communs desktop + mobile ---------- */
/* TEST (place de la numérotation) : ?num=a → « n/n » puis « Next » au-dessus du © ;
   ?num=b → à la place du ©, qui revient en sortant du projet ; sans paramètre : à côté du « × » */
const NUM = (new URLSearchParams(location.search).get('num') || '').toLowerCase();
function placeCount(pnav) {
  if (NUM !== 'a' && NUM !== 'b') return;
  document.documentElement.classList.add('num-' + NUM);
  const copy = document.querySelector('.foot > .t-light'), slot = pnav.querySelector('.slot');
  const wrap = document.createElement('div'); wrap.className = 'copy';
  copy.replaceWith(wrap); wrap.append(copy, slot);
}
function projectOrder(data) {
  const imgs = data.project.images, first = imgs.find(im => im.id === data.id) || imgs[0];
  return [first, ...imgs.filter(im => im !== first)];
}

/* Accessibilité de la vue projet : derrière elle, rien ne prend le focus ni n'est lu ;
   le focus va sur le titre du projet (lu par les lecteurs d'écran), puis revient à la page à la fermeture */
function projectA11y(on) {
  ['info', 'stage', 'trackWrap', 'feed'].forEach(id => { const el = document.getElementById(id); if (el) el.inert = on; });
  if (on) { const t = document.querySelector('.proj .ptitle'); if (t) t.focus({ preventScroll: true }); }
  else if (document.activeElement && document.activeElement.closest('.proj, .pnav, .foot')) document.activeElement.blur();
}

/* Animation pilotée par un ressort : fn(k) avec k de 0 à 1 (dépassement compris) */
function springRun(k, c, fn, { instant = false } = {}) {
  return new Promise(res => {
    const sp = springSampler(k, c), t0 = performance.now();
    fn(0);
    const frame = now => {
      const t = REDUCE || instant ? sp.dur : now - t0;
      fn(sp.at(t));
      if (t < sp.dur) requestAnimationFrame(frame); else { fn(1); res(); }
    };
    requestAnimationFrame(frame);
  });
}

const lerp = (a, b, k) => a + (b - a) * k;
// Couverture déjà chargée : on la reprend telle quelle (pas de clignotement pendant le zoom),
// puis la version à la bonne taille la remplace dès qu'elle est prête.
function seedFrom(target, srcMedia) {
  const n = srcMedia && srcMedia.querySelector('img');
  const hi = target.firstChild;
  if (!n || !mediaReady(n) || !hi || hi.tagName !== 'IMG') return;
  const tmp = new Image(); tmp.src = n.currentSrc || n.src; tmp.alt = n.alt; tmp.draggable = false;
  target.replaceChild(tmp, hi);
  (hi.decode ? hi.decode() : Promise.reject()).then(() => { if (tmp.parentNode === target) target.replaceChild(hi, tmp); }).catch(() => {
    hi.addEventListener('load', () => { if (tmp.parentNode === target) target.replaceChild(hi, tmp); }, { once: true });
  });
}

const loaded = (n, ms) => !n || mediaReady(n) ? Promise.resolve() : Promise.race([
  new Promise(r => { n.addEventListener('load', r, { once: true }); n.addEventListener('loadeddata', r, { once: true }); n.addEventListener('error', r, { once: true }); }),
  new Promise(r => setTimeout(r, ms)),
]);

/* ---------- Contenu ---------- */
let IMAGES = [];
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function getJSON(url) {
  const r = await fetch(BASE ? `${BASE}${url}?t=${Date.now()}` : url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}
const slugify = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// ancien format (orientation seule) toléré : portrait = L_P (+ S_P, M_P), paysage = L_L (+ M_L)
function sizesOf(im) {
  const vid = isVideo(im.image);
  let size = SIZE_KEYS.includes(im.size) ? im.size : (im.orientation === 'paysage' ? 'L_L' : 'L_P');
  let more = Array.isArray(im.sizes) ? im.sizes : (typeof im.sizes === 'string' && im.sizes ? [im.sizes] : null);
  if (!more) more = im.orientation === 'paysage' ? ['M_L'] : (vid ? ['S_P'] : ['S_P', 'M_P']);
  const allowed = [...new Set([size, ...more.filter(k => SIZE_KEYS.includes(k))])];
  return { size, allowed, ratio: SIZE_RATIO[size] };
}
let PROJECTS = [];
function toImages(content) {
  const list = [];
  PROJECTS = [];
  (content.projects || []).filter(p => p.visible !== false).forEach(p => {
    const proj = {
      title: p.title || '', slug: slugify(p.title), description: (p.description || '').trim(),
      // crédits : noms avec lien facultatif (l'ancien format, simple texte, reste lu)
      credits: (p.credits || []).filter(c => c && c.role).map(c => ({ role: c.role,
        names: (Array.isArray(c.names) ? c.names : [c.names]).filter(Boolean)
          .map(n => typeof n === 'string' ? { name: n, url: '' } : { name: n.name || '', url: (n.url || '').trim() }).filter(n => n.name) })),
      images: [],
    };
    (p.images || []).forEach((im, k) => {
      if (!im || !im.image) return;
      const it = { id: `${p.title}-${k}`, title: (im.title && im.title.trim()) || p.title, src: im.image, ...sizesOf(im) };
      // « Vue projet » décochée sur le projet : ses images sont des fillers (pas cliquables)
      if (p.project_view !== false && im.in_project !== false) { it.project = proj; proj.images.push(it); }
      list.push(it);
    });
    if (proj.images.length) { proj.index = PROJECTS.length; PROJECTS.push(proj); }
  });
  (content.fillers || []).forEach((im, k) => {
    if (!im || !im.image) return;
    list.push({ id: `filler-${k}`, title: (im.title || '').trim(), src: im.image, ...sizesOf(im) });
  });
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
  // description déjà ouverte à l'arrivée (posée dans le HTML) : les nouvelles lignes arrivent visibles
  if (document.getElementById('info').dataset.open === 'true') document.querySelectorAll('#info .ln').forEach(l => l.classList.add('on'));
}

/* ---------- Email : copie, avec le même fondu que la description ---------- */
function bindEmail() {
  const a = document.getElementById('email'); if (!a) return;
  const tapEmail = () => hapticTap(a, 'email', () => !a.classList.contains('copied'));   // iPhone (le texte remplacé l'efface : reposé à chaque fois)
  tapEmail();
  a.addEventListener('click', e => {
    // tap sur l'interrupteur iPhone : ne pas annuler le clic, sinon l'interrupteur ne bascule pas (pas de vibration) ;
    // c'est lui qui reçoit le clic, le lien « # » ne s'ouvre donc pas
    if (!e.target.closest('[data-haptic]')) e.preventDefault();
    e.stopPropagation();
    if (a.classList.contains('copied')) return;          // ni nouveau clic ni survol pendant le message
    haptic('email');
    try { navigator.clipboard.writeText(a.dataset.email || '').catch(() => {}); } catch {}
    const D = REDUCE ? 0 : MOTION.fadeMs;
    const swap = (text, done) => { a.classList.add('out'); setTimeout(() => { a.textContent = text; tapEmail(); a.classList.remove('out'); if (done) done(); }, D); };
    a.setAttribute('aria-live', 'polite');
    a.classList.add('copied'); swap('copied to clipboard');
    clearTimeout(a._t); a._t = setTimeout(() => swap('Email', () => a.classList.remove('copied')), D + MOTION.emailHoldMs);
  });
}

/* ---------- Démarrage ---------- */
(async function boot() {
  document.getElementById('year').textContent = new Date().getFullYear();
  try {
    const [projects, infos, ph] = await Promise.all([getJSON('content/projects.json'), getJSON('content/infos.json'),
      getJSON('web/placeholders.json').catch(() => ({}))]);
    PH = ph;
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
