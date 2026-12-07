/* 333Paul — prototype mobile : feed vertical infini, crantage, tap = isoler + nom du projet */

/* ---------- Tailles du composant IMG (mobile, Figma) ---------- */
const SIZES = {
  S_P: { w: 190, h: 254 }, M_P: { w: 288, h: 288 }, L_P: { w: 386, h: 515 },
  M_L: { w: 288, h: 192 }, L_L: { w: 386, h: 258 },
};

/* ---------- Réglages ---------- */
const GROUPS = [
  ['Texte', {
    fs: ['Taille de la description (px) — site actuel : 14', 12, 10, 16, 0.5],
  }],
  ['Feed', {
    startPct: ['Départ du feed (% de la hauteur)', 23, 15, 80, 1],
    magnet: ['Aimant en fin de défilement (0 = off)', 1, 0, 1, 1],
    magnetZone: ['Aimant : zone de capture (% de l\'image)', 35, 5, 50, 1],
    haptic: ['Retour haptique Android (ms, 0 = off)', 8, 0, 30, 1],
  }],
  ['Isolation (une image par geste)', {
    isoK: ['Passage : raideur du ressort', 300, 60, 900, 10],
    isoC: ['Passage : amorti', 34, 8, 70, 1],
    isoSwipe: ['Geste minimum (px)', 24, 8, 80, 1],
  }],
  ['Description', {
    dim: ['Opacité des images derrière (%)', 5, 0, 100, 1],
    descK: ['Volet : raideur', 300, 60, 900, 10],
    descC: ['Volet : amorti', 34, 8, 70, 1],
    lnStep: ['Cascade : délai entre lignes (ms)', 25, 0, 120, 5],
    lnDur: ['Cascade : durée d\'une ligne (ms)', 250, 0, 800, 10],
    introMs: ['Intro : temps ouverte (ms, 0 = pas d\'intro)', 1500, 0, 8000, 100],
  }],
];
const DEFAULTS = {};
GROUPS.forEach(([, g]) => Object.entries(g).forEach(([k, v]) => DEFAULTS[k] = v[1]));
const STORE = '333proto-m4';
let P = Object.assign({}, DEFAULTS, (() => { try { const v = JSON.parse(localStorage.getItem(STORE) || '{}'); Object.keys(v).forEach(k => { if (!(k in DEFAULTS)) delete v[k]; }); return v; } catch { return {}; } })());
if (P.introMs === 2600 || P.introMs === 1800) P.introMs = DEFAULTS.introMs;
if (P.descC === 32) P.descC = DEFAULTS.descC;   // un seul ressort de base : 300/34   // anciennes valeurs par défaut enregistrées : passe à 1,5 s
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(P)); } catch {} };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;

/* ---------- Ressort → easing CSS (volet) ---------- */
function springEasing(k, c) {
  let x = 0, v = 0, t = 0; const dt = 1 / 1000, pts = [0]; let next = 0.016;
  while (t < 4) { const a = -k * (x - 1) - c * v; v += a * dt; x += v * dt; t += dt;
    if (t >= next) { pts.push(+x.toFixed(4)); next += 0.016; }
    if (t > 0.05 && Math.abs(x - 1) < 0.0005 && Math.abs(v) < 0.01) break; }
  pts.push(1); return { easing: `linear(${pts.join(',')})`, dur: Math.round(t * 1000) };
}
function applyVars() {
  const e = springEasing(P.descK, P.descC);
  root.style.setProperty('--desc-ease', e.easing);
  root.style.setProperty('--desc-dur', e.dur + 'ms');
  root.style.setProperty('--dim', P.dim / 100);
  root.style.setProperty('--fs', P.fs + 'px');
  root.style.setProperty('--ln-dur', P.lnDur + 'ms');
  if (spacer) spacer.style.height = Math.round(innerHeight * P.startPct / 100) + 'px';
}

/* ---------- Retour haptique ----------
   Android : navigator.vibrate (après un premier tap sur la page).
   iOS : pas d'API ; l'astuce de l'interrupteur Safari ne marche que sur un vrai tap (et Apple l'a bloquée en iOS 26.5). */
function iosTick() {
  // un interrupteur natif créé, basculé puis retiré (méthode des librairies ios-haptics / web-haptics)
  const l = document.createElement('label'), i = document.createElement('input');
  i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
  l.className = 'hap';
  l.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0.01;overflow:hidden;pointer-events:none';
  l.addEventListener('click', e => e.stopPropagation());   // ce clic ne doit jamais atteindre la page (c'était le bug du re-tap sur iPhone)
  l.appendChild(i); document.body.appendChild(l);
  try { l.click(); } catch {}
  setTimeout(() => l.remove(), 50);
}
function tick() { if (P.haptic > 0 && navigator.vibrate) { try { navigator.vibrate(P.haptic); } catch {} } }
function tapHaptic() { if (P.haptic <= 0) return; if (navigator.vibrate) tick(); else iosTick(); }

/* ---------- Données ---------- */
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
const ORDER = shuffle(IMAGES.slice());   // tiré une fois par chargement
let lastSize = null, lastId = null, lastTouchTap = -1e9;

/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const body = document.body, feed = $('feed'), pname = $('pname');
const info = $('info'), toggleBtn = $('toggle'), sym = $('sym');
body.dataset.view = 'feed';
const spacer = document.createElement('div'); spacer.className = 'spacer'; feed.appendChild(spacer);

const scale = () => Math.min(1, (innerWidth - 16) / 386);
const items = [];
function appendBatch() {
  // ordre aléatoire à chaque tour (le vrai site randomisera côté code)
  // même ordre à chaque tour : avant de revoir une image, on a vu toutes les autres (seules les tailles changent)
  const batch = ORDER.map(im => ({ ...im }));
  pickSizes(batch, lastSize, false);                       // orientation fixe, taille ≠ voisine
  lastSize = batch[batch.length - 1].size; lastId = batch[batch.length - 1].id;
  batch.forEach(data => {
    const s = SIZES[data.size], k = scale();
    const d = document.createElement('div');
    d.className = 'media';
    d.style.width = Math.round(s.w * k) + 'px'; d.style.height = Math.round(s.h * k) + 'px';
    const img = new Image(); img.src = (data.src || `assets/${data.id}.jpg`); img.alt = data.title; img.loading = 'lazy'; img.draggable = false;
    d.appendChild(img); feed.appendChild(d);
    const it = { el: d, data }; items.push(it);
    d.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - lastTouchTap > 700) onImageTap(it); });
    d.addEventListener('touchstart', e => { const t = e.touches[0]; d._p = { x: t.clientX, y: t.clientY, t: performance.now() }; }, { passive: true });
    d.addEventListener('touchend', e => {
      const p0 = d._p; d._p = null; if (!p0) return; const t = e.changedTouches[0];
      if (Math.hypot(t.clientX - p0.x, t.clientY - p0.y) < 10 && performance.now() - p0.t < 500) { lastTouchTap = performance.now(); onImageTap(it); }
    }, { passive: true });
  });
}
appendBatch(); appendBatch();

/* ---------- Isoler une image ---------- */
let focus = null;
function setFocus(it) {
  if (focus) focus.el.classList.remove('focus');
  focus = it;
  if (it) { it.el.classList.add('focus'); pname.textContent = it.data.title; }
  body.classList.toggle('isolated', !!it);
}
function onImageTap(it) {
  if (descOpen()) { closeDesc(); return; }
  tapHaptic();
  if (focus) { setFocus(null); return; }           // nouveau tap sur une image : sortie de l'isolement
  goTo(items.indexOf(it));
}

/* En isolation : le scroll natif est bloqué, chaque geste fait passer exactement une image,
   avec le même ressort que l'aimant du desktop (300/34). */
let anim = 0, animating = false;
function centerTarget(it) { const r = it.el.getBoundingClientRect(); return scrollY + r.top + r.height / 2 - innerHeight / 2; }
function springScroll(to) {
  cancelAnimationFrame(anim);
  if (reduce) { scrollTo(0, to); return; }
  let x = scrollY, v = 0, last = performance.now(); animating = true;
  const step = now => {
    let dt = Math.min(0.032, (now - last) / 1000); last = now;
    while (dt > 0) { const h = Math.min(dt, 1 / 240); v += (-P.isoK * (x - to) - P.isoC * v) * h; x += v * h; dt -= h; }
    scrollTo(0, x);
    if (Math.abs(x - to) < 0.5 && Math.abs(v) < 5) { scrollTo(0, to); animating = false; return; }
    anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
}
function goTo(i) {
  const it = items[i]; if (!it) return;
  if (i > items.length - 6) appendBatch();
  setFocus(it); centerIdx = i;
  springScroll(centerTarget(it));
}
function stepIso(dir) { if (!focus) return; tick(); goTo(items.indexOf(focus) + dir); }

let isoY = null;
addEventListener('touchstart', e => { isoY = e.touches[0].clientY; }, { passive: true });
document.addEventListener('touchmove', e => { if (focus && !descOpen()) e.preventDefault(); }, { passive: false });
addEventListener('touchend', e => {
  if (!focus || descOpen() || isoY === null) return;
  const dy = isoY - e.changedTouches[0].clientY; isoY = null;
  if (Math.abs(dy) >= P.isoSwipe) stepIso(dy > 0 ? 1 : -1);
}, { passive: true });
// molette / pad (aperçu sur ordi) : un cran par geste, la traîne d'inertie est ignorée
let wheelIdle = 0, wheelArmed = true;
addEventListener('wheel', e => {
  if (!focus || descOpen()) return;
  e.preventDefault();
  clearTimeout(wheelIdle); wheelIdle = setTimeout(() => { wheelArmed = true; }, 180);
  if (wheelArmed && Math.abs(e.deltaY) > 4) { wheelArmed = false; stepIso(e.deltaY > 0 ? 1 : -1); }
}, { passive: false });
addEventListener('keydown', e => {
  if (!focus) return;
  if (e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); stepIso(1); }
  if (e.key === 'ArrowUp') { e.preventDefault(); stepIso(-1); }
  if (e.key === 'Escape') setFocus(null);
});

/* ---------- Scroll : infini + cran (haptique) ---------- */
let centerIdx = -1, ticking = false;
function centered() {
  const cy = innerHeight / 2; let best = -1, bd = 1e9;
  for (let i = 0; i < items.length; i++) {
    const r = items[i].el.getBoundingClientRect();
    if (r.bottom < -400) continue; if (r.top > innerHeight + 400) break;
    const d = Math.abs(r.top + r.height / 2 - cy); if (d < bd) { bd = d; best = i; }
  }
  return best;
}
addEventListener('scroll', () => {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    if (scrollY + innerHeight * 3 > document.documentElement.scrollHeight) appendBatch();
    const c = centered();
    if (c !== centerIdx) {
      if (centerIdx !== -1 && scrollY > 10) tick();   // un « tac » à chaque image qui passe le centre
      centerIdx = c;
      if (focus && c >= 0 && !animating) setFocus(items[c]);
    }
  });
}, { passive: true });

/* Défilement natif (comme le site actuel) + aimant doux une fois le geste fini :
   si une image est proche du centre quand tout s'arrête, elle s'y cale. */
let fingers = 0, idleT = 0, magnetBusy = false;
addEventListener('touchstart', e => { fingers = e.touches.length; magnetBusy = false; if (animating && !focus) { cancelAnimationFrame(anim); animating = false; } }, { passive: true });
addEventListener('touchend', e => { fingers = e.touches.length; armMagnet(); }, { passive: true });
addEventListener('scroll', armMagnet, { passive: true });
function armMagnet() { clearTimeout(idleT); idleT = setTimeout(magnet, 140); }
function magnet() {
  if (!P.magnet || fingers || magnetBusy || focus || animating || descOpen() || scrollY < innerHeight * 0.15) return;
  const c = centered(); if (c < 0) return;
  const r = items[c].el.getBoundingClientRect(), off = r.top + r.height / 2 - innerHeight / 2;
  if (Math.abs(off) < 2 || Math.abs(off) > r.height * P.magnetZone / 100) return;
  magnetBusy = true; springScroll(scrollY + off);   // même ressort que l'isolation (300/34), identique sur tous les téléphones
  setTimeout(() => { magnetBusy = false; }, 500);
}

/* ---------- Description : volet + cascade ---------- */
let descState = false, lnTimers = [];
const descOpen = () => descState;
const LINES = [...info.querySelectorAll('.ln')];
let revealT = 0;
function setOpen(open) {
  descState = open; clearTimeout(revealT);
  // fermeture en 2 temps : la description se replie d'abord, puis les images reviennent à 100 %
  body.dataset.desc = open ? 'open' : 'closing';
  document.getElementById('more').inert = !open;   // fermée : ses liens invisibles ne prennent plus le focus clavier
  body.classList.toggle('locked', open);           // pas d'interaction avec l'arrière-plan
  toggleBtn.setAttribute('aria-expanded', open); sym.textContent = open ? '−' : '+';
  lnTimers.forEach(clearTimeout); lnTimers = [];
  if (open) {
    info.dataset.open = 'true';
    if (root.classList.contains('instant')) LINES.forEach(l => l.classList.add('on'));
    else LINES.forEach((l, i) => lnTimers.push(setTimeout(() => l.classList.add('on'), reduce ? 0 : i * P.lnStep)));
  } else {
    const n = LINES.length, step = reduce ? 0 : P.lnStep * 0.5;
    LINES.forEach((l, i) => lnTimers.push(setTimeout(() => l.classList.remove('on'), (n - 1 - i) * step)));
    lnTimers.push(setTimeout(() => info.dataset.open = 'false', reduce ? 0 : n * step * 0.6));
    const shut = parseFloat(document.documentElement.style.getPropertyValue('--desc-dur')) || 500;
    revealT = setTimeout(() => { body.dataset.desc = 'closed'; }, reduce ? 0 : n * step * 0.6 + shut * 0.7);
  }
}
function closeDesc() { clearTimeout(introTimer); setOpen(false); }
info.addEventListener('click', e => {
  if (e.target.closest('a')) return;               // les liens restent cliquables
  e.stopPropagation(); clearTimeout(introTimer);
  if (!descOpen()) { if (focus) setFocus(null); tapHaptic(); }
  setOpen(!descOpen());
});
document.addEventListener('click', e => {
  if (e.target.closest('.tune, .tune-btn, .info')) return;
  if (descOpen()) { closeDesc(); return; }         // tap dans le vide : referme
  if (focus) setFocus(null);                       // tap dans le vide : sort de l'isolement
});
$('email').addEventListener('click', e => {
  e.preventDefault(); e.stopPropagation();
  const a = e.currentTarget;
  if (a.classList.contains('copied')) return;          // pas de nouveau clic ni de survol pendant le message
  try { navigator.clipboard.writeText(a.dataset.email || 'bonjour@333paul.com').catch(() => {}); } catch {}
  // même vocabulaire que la description : le mot part en fondu, le nouveau arrive (courbe --cubic, durée d'une ligne)
  const D = reduce ? 0 : P.lnDur;
  const swap = (text, done) => { a.classList.add('out'); setTimeout(() => { a.textContent = text; a.classList.remove('out'); if (done) done(); }, D); };
  a.setAttribute('aria-live', 'polite');   // lu par les lecteurs d'écran
  a.classList.add('copied'); swap('copied to clipboard');
  clearTimeout(a._t); a._t = setTimeout(() => swap('Email', () => a.classList.remove('copied')), D + 1600);
});
let introTimer = 0;

/* ---------- Panneau de réglages ---------- */
function buildTune() {
  const b = $('tuneBody'); b.innerHTML = '';
  GROUPS.forEach(([title, g]) => {
    const h = document.createElement('div'); h.className = 'tune-group'; h.textContent = title; b.appendChild(h);
    Object.entries(g).forEach(([k, [label, , min, max, step]]) => {
      const l = document.createElement('label');
      l.innerHTML = `<span></span><output></output><input type="range" min="${min}" max="${max}" step="${step}">`;
      l.querySelector('span').textContent = label;
      const inp = l.querySelector('input'), out = l.querySelector('output');
      inp.value = P[k]; out.textContent = P[k];
      inp.addEventListener('input', () => { P[k] = +inp.value; out.textContent = P[k]; save(); applyVars(); if (k === 'haptic') tick(); });
      b.appendChild(l);
    });
  });
}
$('tuneBtn').addEventListener('click', e => { e.stopPropagation(); $('tune').hidden = !$('tune').hidden; });
$('tune').addEventListener('click', e => e.stopPropagation());
$('tuneReset').addEventListener('click', () => { P = Object.assign({}, DEFAULTS); save(); buildTune(); applyVars(); });
document.querySelector('.tune-foot').textContent = 'Tap sur une image : isoler + nom · en isolation, un geste = une image · tap à nouveau : retour · tap sur la description : ouvrir';

/* ---------- Démarrage ---------- */
buildTune(); applyVars();
addEventListener('resize', applyVars);
scrollTo(0, 0);
if (P.introMs > 0) {
  // à l'arrivée, la description est déjà dépliée (sans animation), puis se replie seule
  root.classList.add('instant'); setOpen(true);
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('instant')));
  introTimer = setTimeout(() => setOpen(false), P.introMs);
}
