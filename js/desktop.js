/* 333paul.com — desktop : vue 01 (flickering) ⇄ vue 02 (carrousel)
   Chargé par js/shared.js une fois le contenu lu (IMAGES, MOTION, ressorts, médias). */

/* ---------- Tailles du composant IMG (desktop, Figma) ---------- */
const BASE_SIZES = {
  S_P: { w: 224, h: 300 }, M_P: { w: 348, h: 348 }, L_P: { w: 348, h: 464 },
  M_L: { w: 580, h: 386 }, L_L: { w: 688, h: 460 },
};
// écrans bas (petit portable, téléphone à l'horizontale) : tout réduit d'un même facteur pour laisser
// la place à la description et au © ; au-delà de ~664 px de haut, tailles Figma exactes
const fitK = () => Math.max(0.4, Math.min(1, (innerHeight - 200) / 464, (innerWidth - 80) / 688));
const K = fitK();
const SIZES = Object.fromEntries(Object.entries(BASE_SIZES).map(([k, s]) => [k, { w: Math.round(s.w * K), h: Math.round(s.h * K) }]));
const REF_H = SIZES.L_P.h;  // carrousel : tout est ferré en haut sur le L portrait centré
const GAP = 2;

/* ---------- Réglages (valeurs validées) ---------- */
const P = {
  flickerMs: 100,                       // vue 01 : durée d'une image
  holdGap: 120, brakeMax: 10, brakeBack: 500,   // pad tenu = image tenue, puis reprise progressive
  spreadMul: 1, gatherK: MOTION.sigK, gatherC: MOTION.sigC, minGap: 0,   // transition vue 01 → 02
  snapK: MOTION.baseK, snapC: MOTION.baseC, captureV: 700, idleMs: 60,   // aimant du carrousel
};
const reduce = REDUCE;

/* ---------- Données ---------- */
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
  d.appendChild(mediaNode(item, s.w, { lazy: true })); return d;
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
  toggleBtn.setAttribute('aria-expanded', open); sym.textContent = open ? '−' : '+';
  lnTimers.forEach(clearTimeout); lnTimers = [];
  if (open) {
    // le volet se déploie, les lignes arrivent une à une de haut en bas
    info.dataset.open = 'true';
    if (document.documentElement.classList.contains('instant')) LINES.forEach(l => l.classList.add('on'));
    else LINES.forEach((l, i) => lnTimers.push(setTimeout(() => l.classList.add('on'), reduce ? 0 : i * MOTION.lnStep)));
  } else {
    // miroir : les lignes partent de bas en haut, puis le volet se replie
    const n = LINES.length, step = reduce ? 0 : MOTION.lnStep * 0.5;
    LINES.forEach((l, i) => lnTimers.push(setTimeout(() => l.classList.remove('on'), (n - 1 - i) * step)));
    lnTimers.push(setTimeout(() => info.dataset.open = 'false', reduce ? 0 : n * step * 0.6));
    const shut = parseFloat(document.documentElement.style.getPropertyValue('--desc-dur')) || 500;
    revealT = setTimeout(() => { body.dataset.desc = 'closed'; if (view() === 'flicker') startFlicker(); }, reduce ? 0 : n * step * 0.6 + shut * 0.7);
  }
  if (open && view() === 'flicker') stopFlicker();  // arrêt sur image ; reprise quand les images reviennent
}

/* ---------- Vue 01 : flickering ---------- */
let fi = 0, timer = null;
// un nœud par image, créé une fois : le flickering échange les nœuds (pas de rechargement)
const NODES = SEQ.map(it => mediaNode(it, SIZES[it.size].w));
const stageEl = document.createElement('div'); stageEl.className = 'media'; stage.appendChild(stageEl);
function showFlicker(i) {
  const it = SEQ[i], s = SIZES[it.size];
  stageEl.style.width = s.w + 'px'; stageEl.style.height = s.h + 'px';
  stageEl.replaceChildren(NODES[i]);
  if (NODES[i].tagName === 'VIDEO') NODES[i].play().catch(() => {});
}
// prochaine image déjà chargée (au premier chargement, on ne montre jamais un cadre vide)
function nextReady(i) {
  for (let k = 1; k <= N; k++) { const j = (i + k) % N; if (mediaReady(NODES[j])) return j; }
  return i;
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
      if (now - lastTick >= interval) { lastTick = now; const j = nextReady(fi); if (j !== fi) { fi = j; showFlicker(fi); } }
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
  updateHover();
}

/* Survol (souris seulement) : l'image sous le curseur se soulève de 8 px et donne son titre.
   Recalculé aussi quand le carrousel bouge sous un curseur immobile. */
const CAN_HOVER = matchMedia('(hover: hover) and (pointer: fine)').matches;
let mouse = null, hovered = null;
function updateHover() {
  let h = null;
  if (CAN_HOVER && mouse && view() === 'carousel' && !descOpen() && drag.id === null) {
    const y = mouse.y - topLine() + (hovered ? 8 : 0);
    const cx = mouse.x - pos;
    const i = nearestAt(cx), it = items[i];
    if (it && cx >= it.x && cx <= it.x + it.w && y >= 0 && y <= it.h) h = it;
  }
  if (h !== hovered) {
    if (hovered) hovered.el.classList.remove('lift');
    hovered = h;
    if (h) h.el.classList.add('lift');
  }
  pname.textContent = (hovered || items[gi]).data.title;
}
function nearestAt(cx) {
  let lo = 0, hi = items.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (items[m].x + items[m].w + GAP / 2 < cx) lo = m + 1; else hi = m; }
  return lo;
}
addEventListener('mousemove', e => { mouse = { x: e.clientX, y: e.clientY }; if (view() === 'carousel') updateHover(); });
document.addEventListener('mouseleave', () => { mouse = null; updateHover(); });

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
  setView('carousel'); busy = false; updateHover();
}
async function toFlicker() {
  if (busy) return; busy = true;
  stopSnap(); clearTimeout(wheelTimer);
  pos = posFor(gi); render();        // recale l'image centrale
  setView('to-flicker'); updateHover();
  await runGather(gi, -1);
  fi = gi - MID; showFlicker(fi);
  busy = false; startFlicker();
}

/* ---------- Entrées ---------- */
document.addEventListener('click', e => {
  if (swallowClick) { swallowClick = false; return; }
  if (e.target.closest('.info')) return;
  if (descOpen()) { clearTimeout(introTimer); setOpen(false); return; }   // clic dans le vide : referme (sans signifiant)
  const v = view();
  if (v === 'flicker' && e.target.closest('.stage .media')) toCarousel();
  else if (v === 'carousel') toFlicker();   // clic sur une image ou dans le blanc
});
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input')) return;
  const v = view();
  if (descOpen() && e.key !== 'Escape') return;
  if (e.code === 'Space' && e.target.closest && e.target.closest('a, button')) return;   // Espace sur un lien/bouton : son action à lui
  if (e.code === 'Space') { e.preventDefault(); v === 'flicker' ? toCarousel() : v === 'carousel' && toFlicker(); }
  if (e.key === 'Escape') { if (descOpen()) setOpen(false); else if (v === 'carousel') toFlicker(); }
  if (v === 'carousel' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    stopSnap(); snapTo(gi + (e.key === 'ArrowRight' ? 1 : -1));
  }
  if (v === 'flicker' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) toCarousel();
});
let resizeT = 0;
addEventListener('resize', () => {
  if (view() === 'carousel') { pos = posFor(gi); render(); }
  // la hauteur de fenêtre change franchement le facteur de taille : on recharge une fois le redimensionnement fini
  clearTimeout(resizeT); resizeT = setTimeout(() => { if (Math.abs(fitK() - K) > 0.05) location.reload(); }, 400);
});

/* ---------- Tactile et souris : glisser le carrousel (iPad, téléphone à l'horizontale, écran tactile) ---------- */
const drag = { id: null, x0: 0, x: 0, t: 0, v: 0, moved: false };
let swallowClick = false;
addEventListener('pointerdown', e => {
  if (view() !== 'carousel' || descOpen() || busy || e.button > 0 || e.target.closest('.info')) return;
  drag.id = e.pointerId; drag.x0 = drag.x = e.clientX; drag.t = performance.now(); drag.v = 0; drag.moved = false;
});
addEventListener('pointermove', e => {
  if (e.pointerId !== drag.id) return;
  const now = performance.now(), dx = e.clientX - drag.x, dt = Math.max(1, now - drag.t);
  if (!drag.moved && Math.abs(e.clientX - drag.x0) < 6) return;
  if (!drag.moved) { drag.moved = true; stopSnap(); clearTimeout(wheelTimer); }
  drag.v = 0.7 * (dx / dt * 1000) + 0.3 * drag.v; drag.x = e.clientX; drag.t = now;
  pos += dx; render();
});
const endDrag = e => {
  if (e.pointerId !== drag.id) return; drag.id = null;
  if (!drag.moved) return;
  swallowClick = true; setTimeout(() => { swallowClick = false; }, 0);   // un glissé n'est pas un clic
  const v = performance.now() - drag.t > 80 ? 0 : drag.v;              // doigt arrêté avant de lâcher : pas d'élan
  snapTo(nearestAhead(v * 1.5), v);
};
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);

/* ---------- Intro ---------- */
let introTimer = setTimeout(() => setOpen(false), MOTION.introMs);
toggleBtn.addEventListener('click', e => { clearTimeout(introTimer); setOpen(!descOpen()); });
/* ---------- Démarrage ---------- */
showFlicker(fi);
// à l'arrivée, la description est déjà dépliée (sans animation), puis se replie seule après introMs
document.documentElement.classList.add('instant');
setOpen(true);
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('instant')));
startFlicker();
