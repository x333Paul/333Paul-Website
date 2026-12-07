/* 333Paul — prototype des vues (flickering ⇄ carrousel) — v2
   Proto uniquement : l'ordre aléatoire et les tailles viendront du back-end. */

/* ---------- Tailles du composant IMG (desktop, Figma) ---------- */
const SIZES = {
  S_P: { w: 224, h: 300 }, M_P: { w: 348, h: 348 }, L_P: { w: 348, h: 464 },
  M_L: { w: 580, h: 386 }, L_L: { w: 688, h: 460 },
};
const REF_H = SIZES.L_P.h;  // carrousel : tout est ferré en haut sur le L portrait centré
const GAP = 2;

/* ---------- Réglages (panneau P) ---------- */
const GROUPS = [
  ['Vue 01', {
    flickerMs: ['Flickering (ms par image)', 100, 40, 800, 10],
    holdGap: ['Pad tenu : délai avant de relâcher (ms)', 120, 40, 600, 10],
    brakeMax: ['Reprise : ralentissement au départ (×)', 10, 1, 30, 1],
    brakeBack: ['Reprise : retour à la vitesse (ms)', 500, 50, 3000, 50],
  }],
  ['Description', {
    dim: ['Opacité des images quand elle est ouverte (%)', 5, 0, 100, 1],
    descK: ['Volet : raideur', 300, 60, 900, 10],
    descC: ['Volet : amorti', 34, 8, 70, 1],
    lnStep: ['Cascade : délai entre lignes (ms)', 25, 0, 120, 5],
    lnDur: ['Cascade : durée d\'une ligne (ms)', 250, 0, 800, 10],
    introMs: ['Intro : temps ouverte (ms)', 1500, 0, 8000, 100],
  }],
  ['Transition vue 01 ⇄ 02', {
    spreadMul: ['Écartement de départ (× bord d\'écran)', 1, 0.5, 4, 0.1],
    gatherK: ['Rapprochement : raideur', 445, 40, 1200, 5],
    gatherC: ['Rapprochement : amorti (bas = rebond)', 40, 4, 80, 1],
    minGap: ['Contact au rebond (px, négatif = chevauche)', 0, -40, 2, 1],
  }],
  ['Glissement vue 02', {
    snapK: ['Aimant : raideur', 300, 10, 1000, 5],
    snapC: ['Aimant : amorti', 34, 4, 80, 1],
    captureV: ['Aimant : vitesse de capture (px/s)', 700, 0, 3000, 50],
    idleMs: ['Aimant : délai si le geste s\'arrête net (ms)', 60, 0, 400, 10],
  }],
];
const DEFAULTS = {};
GROUPS.forEach(([, g]) => Object.entries(g).forEach(([k, v]) => DEFAULTS[k] = v[1]));
const STORE = '333proto-v5';
// reprend les réglages testés dans les versions précédentes (clés encore valables)
const loadPrev = () => { try {
  let v = JSON.parse(localStorage.getItem(STORE) || 'null');
  if (!v) { for (const k of ['333proto-v4', '333proto-v3']) { const o = JSON.parse(localStorage.getItem(k) || 'null'); if (o) { v = o; break; } } }
  v = v || {}; Object.keys(v).forEach(k => { if (!(k in DEFAULTS)) delete v[k]; }); return v;
} catch { return {}; } };
let P = Object.assign({}, DEFAULTS, loadPrev());
if (P.introMs === 2600 || P.introMs === 1800) P.introMs = DEFAULTS.introMs;
if (P.descC === 32) P.descC = DEFAULTS.descC;   // un seul ressort de base : 300/34   // anciennes valeurs par défaut enregistrées : passe à 1,5 s
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(P)); } catch {} };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Ressort ---------- */
// intégration pas à pas : x va de 0 vers 1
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

/* ---------- Données ---------- */
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
const SEQ = pickSizes(shuffle(IMAGES.map(im => ({ ...im }))), null, true);  // le carrousel boucle : la dernière ≠ la première
const N = SEQ.length, COPIES = 5, MID = 2 * N;

/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const body = document.body, stage = $('stage'), track = $('track'), pname = $('pname');
const info = $('info'), toggleBtn = $('toggle'), sym = $('sym');
const setView = v => body.dataset.view = v;
const view = () => body.dataset.view;

function makeMedia(item) {
  const d = document.createElement('div'), s = SIZES[item.size];
  d.className = 'media'; d.style.width = s.w + 'px'; d.style.height = s.h + 'px';
  const img = new Image(); img.src = (item.src || `assets/${item.id}.jpg`); img.alt = item.title; img.draggable = false;
  d.appendChild(img); return d;
}

/* ---------- Description : volet ---------- */
function applyDescEasing() {
  const e = springEasing(P.descK, P.descC);
  document.documentElement.style.setProperty('--desc-ease', e.easing);
  document.documentElement.style.setProperty('--desc-dur', e.dur + 'ms');
}
let descState = false, lnTimers = [];
const descOpen = () => descState;
const LINES = [...info.querySelectorAll('.ln')];
let revealT = 0;
function setOpen(open) {
  descState = open; clearTimeout(revealT);
  // fermeture en 2 temps : la description se replie d'abord, puis les images reviennent à 100 %
  body.dataset.desc = open ? 'open' : 'closing';
  document.getElementById('more').inert = !open;   // fermée : ses liens invisibles ne prennent plus le focus clavier
  toggleBtn.setAttribute('aria-expanded', open); sym.textContent = open ? '−' : '+';
  document.documentElement.style.setProperty('--ln-dur', P.lnDur + 'ms');
  lnTimers.forEach(clearTimeout); lnTimers = [];
  if (open) {
    // le volet se déploie, les lignes arrivent une à une de haut en bas
    info.dataset.open = 'true';
    if (document.documentElement.classList.contains('instant')) LINES.forEach(l => l.classList.add('on'));
    else LINES.forEach((l, i) => lnTimers.push(setTimeout(() => l.classList.add('on'), reduce ? 0 : i * P.lnStep)));
  } else {
    // miroir : les lignes partent de bas en haut, puis le volet se replie
    const n = LINES.length, step = reduce ? 0 : P.lnStep * 0.5;
    LINES.forEach((l, i) => lnTimers.push(setTimeout(() => l.classList.remove('on'), (n - 1 - i) * step)));
    lnTimers.push(setTimeout(() => info.dataset.open = 'false', reduce ? 0 : n * step * 0.6));
    const shut = parseFloat(document.documentElement.style.getPropertyValue('--desc-dur')) || 500;
    revealT = setTimeout(() => { body.dataset.desc = 'closed'; if (view() === 'flicker') startFlicker(); }, reduce ? 0 : n * step * 0.6 + shut * 0.7);
  }
  if (open && view() === 'flicker') stopFlicker();  // arrêt sur image ; reprise quand les images reviennent
}
const applyDim = () => document.documentElement.style.setProperty('--dim', P.dim / 100);

/* ---------- Vue 01 : flickering ---------- */
let fi = 0, timer = null;
const stageEl = makeMedia(SEQ[0]); stage.appendChild(stageEl);
function showFlicker(i) {
  const it = SEQ[i], s = SIZES[it.size];
  stageEl.style.width = s.w + 'px'; stageEl.style.height = s.h + 'px';
  stageEl.firstChild.src = (it.src || `assets/${it.id}.jpg`); stageEl.firstChild.alt = it.title;
}
// Frein : tant que le pad (ou la molette) bouge, on reste sur la même image — comme un pouce posé sur une story.
// Au relâché, le flickering repart en reprenant progressivement sa vitesse.
let brake = 0, lastTick = 0, lastBrakeT = 0, lastWheel = -1e9;
function startFlicker() {
  stopFlicker(); setView('flicker');
  if (reduce || descOpen()) return;
  lastTick = lastBrakeT = performance.now();
  const loop = now => {
    const holding = now - lastWheel < P.holdGap;
    if (holding) { brake = 1; lastTick = now; }
    else {
      brake *= Math.exp(-(now - lastBrakeT) / P.brakeBack);
      const interval = P.flickerMs * (1 + (P.brakeMax - 1) * brake);
      if (now - lastTick >= interval) { lastTick = now; fi = (fi + 1) % N; showFlicker(fi); }
    }
    lastBrakeT = now;
    timer = requestAnimationFrame(loop);
  };
  timer = requestAnimationFrame(loop);
}
function stopFlicker() { cancelAnimationFrame(timer); timer = null; }
addEventListener('wheel', e => {
  if (view() !== 'flicker' || descOpen()) return;
  e.preventDefault();
  lastWheel = performance.now();
}, { passive: false });
SEQ.forEach(it => { const i = new Image(); i.src = (it.src || `assets/${it.id}.jpg`); });

/* ---------- Vue 02 : carrousel ---------- */
const items = [];
let copyW = 0;
(function build() {
  let x = 0;
  for (let c = 0; c < COPIES; c++) SEQ.forEach((data, k) => {
    const el = makeMedia(data), s = SIZES[data.size];
    el.style.left = x + 'px'; track.appendChild(el);
    items.push({ el, x, w: s.w, h: s.h, data, gi: c * N + k });
    x += s.w + GAP;
  });
  copyW = x / COPIES;
})();
const topLine = () => Math.round(innerHeight / 2 - REF_H / 2);
const posFor = i => innerWidth / 2 - (items[i].x + items[i].w / 2);
let pos = 0;          // translateX de la piste
let gi = MID;         // image la plus proche du centre
function nearest() {
  const cx = innerWidth / 2 - pos;
  let lo = 0, hi = items.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (items[m].x + items[m].w + GAP / 2 < cx) lo = m + 1; else hi = m; }
  return lo;
}
function render() {
  // infini : on reste dans la copie du milieu
  let g = nearest();
  if (g < MID) { pos -= copyW; snap.target -= copyW; g += N; }
  else if (g >= MID + N) { pos += copyW; snap.target += copyW; g -= N; }
  gi = g;
  track.style.transform = `translate3d(${pos}px, ${topLine()}px, 0)`;
  pname.textContent = items[gi].data.title;
}

/* Aimant : scroll libre, ressort seulement à la fin */
const snap = { target: 0, v: 0, raf: 0, last: 0 };
function snapTo(i, v0 = 0) {
  snap.target = posFor(i); snap.v = v0;
  cancelAnimationFrame(snap.raf); snap.last = performance.now();
  const step = now => {
    const dt = Math.min(0.032, (now - snap.last) / 1000); snap.last = now;
    if (reduce) { pos = snap.target; render(); return; }
    // sous-pas pour la stabilité
    for (let s = 0; s < 4; s++) {
      const a = -P.snapK * (pos - snap.target) - P.snapC * snap.v;
      snap.v += a * dt / 4; pos += snap.v * dt / 4;
    }
    render();
    if (Math.abs(pos - snap.target) < 0.3 && Math.abs(snap.v) < 5) { pos = snap.target; render(); return; }
    snap.raf = requestAnimationFrame(step);
  };
  snap.raf = requestAnimationFrame(step);
}
function stopSnap() { cancelAnimationFrame(snap.raf); snap.raf = 0; }

let wheelTimer = 0, wheelV = 0, wheelT = 0, peakV = 0, captured = false, lastAbs = 0;
addEventListener('wheel', e => {
  if (view() !== 'carousel') return;
  e.preventDefault();
  if (descOpen()) return;                 // arrière-plan inactif pendant la lecture
  const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 16 : 1);
  const now = performance.now(), dt = Math.max(8, now - wheelT); wheelT = now;
  // après la capture, on ignore la traîne d'inertie du pad (sinon elle se bat avec l'aimant)
  if (captured) {
    if (dt < 120 && Math.abs(d) <= lastAbs * 1.15 + 1) { lastAbs = Math.abs(d); return; }
    captured = false; wheelV = 0; peakV = 0;
  }
  lastAbs = Math.abs(d);
  wheelV = 0.6 * wheelV + 0.4 * (-d / dt * 1000);
  peakV = Math.max(peakV * 0.97, Math.abs(wheelV));
  clearTimeout(wheelTimer);
  // libre tant que le geste est rapide ; dès que l'inertie retombe sous le seuil, l'aimant prend la main
  if (peakV > P.captureV && Math.abs(wheelV) < P.captureV && dt < 60) {
    peakV = 0; captured = true; snapTo(nearestAhead(wheelV), wheelV); return;
  }
  stopSnap(); pos -= d; render();
  wheelTimer = setTimeout(() => { peakV = 0; snapTo(nearestAhead(wheelV), wheelV); wheelV = 0; }, P.idleMs);
}, { passive: false });
// cible : l'image où l'élan nous amène (projection courte de la vitesse)
function nearestAhead(v) {
  const save = pos; pos += v * 0.08; const i = nearest(); pos = save; return i;
}

/* ---------- Transition : carrousel éclaté → rapproché ---------- */
let busy = false;
function rankedItems(center) {
  // voisines visibles une fois rapprochées (+1 de marge de chaque côté)
  const out = [], p = posFor(center);
  for (const dir of [-1, 1]) {
    for (let r = 1; r < N; r++) {
      const it = items[center + dir * r]; if (!it) break;
      out.push({ it, s: dir * r });
      const l = it.x + p, rr = l + it.w;
      if (rr < -200 || l > innerWidth + 200) break;
    }
  }
  return out;
}
function runGather(center, dir) {
  // dir = +1 : on rapproche (vue 01 → 02) ; -1 : on écarte (02 → 01)
  // départ : carrousel éclaté, voisines juste hors écran, chaque image centrée verticalement (comme la vue 01)
  return new Promise(resolve => {
    const sp = springSampler(P.gatherK, P.gatherC);
    const c = items[center];
    const startGap = (innerWidth / 2 - c.w / 2) * P.spreadMul;
    const all = [{ it: c, s: 0 }, ...rankedItems(center)];
    const t0 = performance.now();
    const frame = now => {
      const t = reduce ? sp.dur : now - t0;
      const x = sp.at(t), k = dir > 0 ? x : 1 - x;   // k = 1 : rapproché
      const g = GAP + (startGap - GAP) * (1 - k);
      const extra = (g >= GAP ? g : gapSoft(g)) - GAP;
      all.forEach(({ it, s }) => {
        const dy = (REF_H / 2 - it.h / 2) * (1 - k);
        it.el.style.transform = `translate3d(${s * extra}px,${dy}px,0)`;
      });
      if (t < sp.dur) requestAnimationFrame(frame);
      else { all.forEach(({ it }) => it.el.style.transform = ''); resolve(); }
    };
    requestAnimationFrame(frame);
  });
}
function gapSoft(g) {
  const room = GAP - P.minGap;
  return GAP - room * Math.tanh((GAP - g) / Math.max(room, 0.01));
}
async function toCarousel() {
  if (busy || descOpen()) return; busy = true;
  stopFlicker();
  pos = posFor(MID + fi); render();
  setView('to-carousel');
  await runGather(gi, +1);
  setView('carousel'); busy = false;
}
async function toFlicker() {
  if (busy) return; busy = true;
  stopSnap(); clearTimeout(wheelTimer);
  pos = posFor(gi); render();        // recale l'image centrale
  setView('to-flicker');
  await runGather(gi, -1);
  fi = gi - MID; showFlicker(fi);
  busy = false; startFlicker();
}

/* ---------- Entrées ---------- */
document.addEventListener('click', e => {
  if (e.target.closest('.tune') || e.target.closest('.info')) return;
  if (descOpen()) { clearTimeout(introTimer); setOpen(false); return; }   // clic dans le vide : referme (sans signifiant)
  const v = view();
  if (v === 'flicker' && e.target.closest('.stage .media')) toCarousel();
  else if (v === 'carousel') toFlicker();   // clic sur une image ou dans le blanc
});
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input')) return;
  const v = view();
  if (e.key === 'p' || e.key === 'P') { $('tune').hidden = !$('tune').hidden; return; }
  if (descOpen() && e.key !== 'Escape') return;
  if (e.code === 'Space') { e.preventDefault(); v === 'flicker' ? toCarousel() : v === 'carousel' && toFlicker(); }
  if (e.key === 'Escape') { if (descOpen()) setOpen(false); else if (v === 'carousel') toFlicker(); }
  if (v === 'carousel' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    stopSnap(); snapTo(gi + (e.key === 'ArrowRight' ? 1 : -1));
  }
  if (v === 'flicker' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) toCarousel();
});
addEventListener('resize', () => { if (view() === 'carousel') { pos = posFor(gi); render(); } });

/* ---------- Intro ---------- */
let introTimer = setTimeout(() => setOpen(false), P.introMs);
toggleBtn.addEventListener('click', e => { clearTimeout(introTimer); setOpen(!descOpen()); });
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
      inp.addEventListener('input', () => {
        P[k] = +inp.value; out.textContent = P[k]; save();
        if (k === 'flickerMs' && view() === 'flicker' && !descOpen()) startFlicker();
        if (k === 'descK' || k === 'descC') applyDescEasing();
        if (k === 'dim') applyDim();
        if (k === 'lnDur') document.documentElement.style.setProperty('--ln-dur', P.lnDur + 'ms');
      });
      b.appendChild(l);
    });
  });
}
$('tuneReset').addEventListener('click', () => {
  P = Object.assign({}, DEFAULTS); save(); buildTune(); applyDescEasing(); applyDim();
  if (view() === 'flicker' && !descOpen()) startFlicker();
});

/* ---------- Démarrage ---------- */
buildTune(); applyDescEasing(); applyDim();
showFlicker(fi);
// à l'arrivée, la description est déjà dépliée (sans animation), puis se replie seule après introMs
document.documentElement.classList.add('instant');
setOpen(true);
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('instant')));
startFlicker();
