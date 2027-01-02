/* 333paul.com — desktop : vue 01 (flickering) ⇄ vue 02 (carrousel)
   Chargé par js/shared.js une fois le contenu lu (IMAGES, MOTION, ressorts, médias). */

/* ---------- Tailles du composant IMG (desktop, Figma) ---------- */
const BASE_SIZES = {
  S_P: { w: 224, h: 300 }, M_P: { w: 348, h: 348 }, L_P: { w: 348, h: 464 },
  M_L: { w: 580, h: 386 }, L_L: { w: 688, h: 460 },
};
// écrans bas (petit portable, téléphone à l'horizontale) : tout réduit d'un même facteur pour laisser
// la place à la description et au © ; au-delà de ~664 px de haut, tailles Figma exactes
// grands écrans (décision Paul) : au-delà de 1080 px de haut, tout grandit progressivement, jusqu'à +30 % à 1440 px
const bigK = () => 1 + 0.3 * Math.max(0, Math.min(1, (innerHeight - 1080) / 360));
const fitK = () => Math.max(0.4, Math.min(bigK(), (innerHeight - 200) / 464, (innerWidth - 80) / 688));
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
// ordre tiré une fois par chargement puis répété à l'identique ; les tailles, elles, sont retirées à chaque tour
const SEQ = shuffle(IMAGES.map(im => ({ ...im })));
const N = SEQ.length;
const LAPS = new Map();   // tour → tailles des N images (tour 0 = celui du flickering)
function lapSizes(L) {
  if (LAPS.has(L)) return LAPS.get(L);
  const tmp = SEQ.map(it => ({ allowed: it.allowed }));
  if (L === 0) pickSizes(tmp, null, true);
  else if (L > 0) pickSizes(tmp, lapSizes(L - 1)[N - 1], false);
  else { tmp.reverse(); pickSizes(tmp, lapSizes(L + 1)[0], false); tmp.reverse(); }   // tour de gauche : sa fin ≠ début du tour suivant
  const out = tmp.map(t => t.size); LAPS.set(L, out); return out;
}

/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const body = document.body, stage = $('stage'), track = $('track'), pname = $('pname');
const info = $('info'), toggleBtn = $('toggle'), sym = $('sym');
const setView = v => body.dataset.view = v;
const view = () => body.dataset.view;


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
let flickLap = 0;   // tour dont le flickering reprend les tailles (celui de l'image d'où l'on revient)
// un nœud par image, créé une fois : le flickering échange les nœuds (pas de rechargement)
const NODES = SEQ.map((it, i) => mediaNode(it, SIZES[lapSizes(0)[i]].w, { lazy: i > 2 }));   // les 3 premières d'abord
const stageEl = document.createElement('div'); stageEl.className = 'media'; stage.appendChild(stageEl);
function showFlicker(i) {
  const s = SIZES[lapSizes(flickLap)[i]];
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
// Piste infinie construite à la demande des deux côtés : chaque tour garde le même ordre
// mais retire ses tailles (taille principale + tailles secondaires du CMS).
const items = [];     // triées par x
let pos = 0;          // translateX de la piste
let gi = 0;           // image la plus proche du centre
function makeCard(data, sizeKey) {
  const s = SIZES[sizeKey], c = document.createElement('div');
  c.className = 'card' + (data.project ? ' openable' : '');
  c.style.width = s.w + 'px'; c.style.height = s.h + 'px';
  if (data.project) {   // dépliant : deux pages derrière la couverture, remplies au premier survol
    c.style.setProperty('--s1', ((s.w - 16) / s.w).toFixed(4));
    const p = document.createElement('div'); p.className = 'page p1'; c.appendChild(p);
  }
  const m = document.createElement('div'); m.className = 'media';
  m.appendChild(mediaNode(data, s.w, { lazy: true })); c.appendChild(m);
  return c;
}
function makeItem(lap, k, x) {
  const data = SEQ[k], size = lapSizes(lap)[k], s = SIZES[size];
  const el = makeCard(data, size);
  const it = { el, x, w: s.w, h: s.h, data, lap, k };
  el._item = it; el.style.left = x + 'px'; track.appendChild(el);
  return it;
}
function addRight() {
  const last = items[items.length - 1];
  if (!last) { items.push(makeItem(0, 0, 0)); return; }
  const k = (last.k + 1) % N, lap = k === 0 ? last.lap + 1 : last.lap;
  items.push(makeItem(lap, k, last.x + last.w + GAP));
}
function addLeft() {
  const first = items[0];
  const k = (first.k - 1 + N) % N, lap = first.k === 0 ? first.lap - 1 : first.lap;
  const w = SIZES[lapSizes(lap)[k]].w;
  items.unshift(makeItem(lap, k, first.x - w - GAP)); gi++;
}
function ensure() {
  if (!items.length) addRight();
  const left = -pos - innerWidth * 1.5, right = -pos + innerWidth * 2.5;
  while (items[items.length - 1].x < right) addRight();
  while (items[0].x > left) addLeft();
}
// l'image (tour, rang) en la créant si besoin
function itemAt(lap, k) {
  if (!items.length) addRight();
  while (items[items.length - 1].lap < lap || (items[items.length - 1].lap === lap && items[items.length - 1].k < k)) addRight();
  while (items[0].lap > lap || (items[0].lap === lap && items[0].k > k)) addLeft();
  return items.findIndex(it => it.lap === lap && it.k === k);
}
const topLine = () => Math.round(innerHeight / 2 - REF_H / 2);
const posFor = i => innerWidth / 2 - (items[i].x + items[i].w / 2);
function nearest() { return nearestAt(innerWidth / 2 - pos); }
function render() {
  ensure();
  gi = nearest();
  track.style.transform = `translate3d(${pos}px, ${topLine()}px, 0)`;
  updateHover();
}

/* Survol (souris seulement) : l'image sous le curseur se soulève de 8 px et donne son titre.
   Recalculé aussi quand le carrousel bouge sous un curseur immobile. */
const CAN_HOVER = matchMedia('(hover: hover) and (pointer: fine)').matches;
let mouse = null, hovered = null;
function updateHover() {
  let h = null;
  // pas de survol pendant que le carrousel bouge (molette, aimant, glissé) : il revient quand tout est posé
  if (CAN_HOVER && mouse && view() === 'carousel' && !descOpen() && drag.id === null && !carMoving) {
    const y = mouse.y - topLine() + (hovered ? 8 : 0);
    const cx = mouse.x - pos;
    const i = nearestAt(cx), it = items[i];
    if (it && cx >= it.x && cx <= it.x + it.w && y >= 0 && y <= it.h) h = it;
  }
  if (h !== hovered) {
    if (hovered) hovered.el.classList.remove('lift');
    hovered = h;
    if (h) { fillPages(h); h.el.classList.add('lift'); }
  }
  const cur = hovered || items[gi];
  pname.textContent = cur ? cur.data.title : '';
}
// page du dépliant = l'image qui suit dans la vue projet
function fillPages(it) {
  if (!it.data.project || it.el._filled) return;
  it.el._filled = true;
  const order = projectOrder(it.data), pages = it.el.querySelectorAll('.page');
  if (order[1]) pages[0].appendChild(mediaNode(order[1], it.w)); else pages[0].remove();
}
function nearestAt(cx) {
  let lo = 0, hi = items.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (items[m].x + items[m].w + GAP / 2 < cx) lo = m + 1; else hi = m; }
  return lo;
}
addEventListener('mousemove', e => { mouse = { x: e.clientX, y: e.clientY }; if (view() === 'carousel') updateHover(); });
document.addEventListener('mouseleave', () => { mouse = null; updateHover(); });

/* Aimant : scroll libre, ressort seulement à la fin */
const snap = { target: 0, v: 0, raf: 0, last: 0, item: null };
let carMoving = false;
function settle() { carMoving = false; updateHover(); }
function snapTo(i, v0 = 0) {
  carMoving = true;
  snap.item = items[i]; snap.target = posFor(i); snap.v = v0;
  cancelAnimationFrame(snap.raf); snap.last = performance.now();
  const step = now => {
    const dt = Math.min(0.032, (now - snap.last) / 1000); snap.last = now;
    if (reduce) { pos = snap.target; snap.raf = 0; render(); settle(); return; }
    // sous-pas pour la stabilité
    for (let s = 0; s < 4; s++) {
      const a = -P.snapK * (pos - snap.target) - P.snapC * snap.v;
      snap.v += a * dt / 4; pos += snap.v * dt / 4;
    }
    render();
    if (Math.abs(pos - snap.target) < 0.3 && Math.abs(snap.v) < 5) { pos = snap.target; snap.raf = 0; render(); settle(); return; }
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
  // molette crantée : chaque cran vise l'image suivante (ou précédente) de la cible en cours, la vitesse est gardée
  const n = wheelNotch(e);
  if (n) {
    clearTimeout(wheelTimer); captured = false; wheelV = 0; peakV = 0;
    const from = snap.raf && snap.item ? items.indexOf(snap.item) : gi;
    const to = Math.max(gi - 3, Math.min(gi + 3, from + n));   // une rotation rapide ne file pas trop loin devant
    snapTo(to, snap.raf ? snap.v : 0); return;
  }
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
  stopSnap(); carMoving = true; pos -= d; render();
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
  const out = [], p = pos;   // positions actuelles (vue 01 → 02 : pos est déjà calé sur center)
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
  pos = 0; pos = posFor(itemAt(flickLap, fi)); render();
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
  fi = items[gi].k; flickLap = items[gi].lap; showFlicker(fi);
  busy = false; startFlicker();
}

/* ---------- Vue 03 : projet (feed vertical) ----------
   Clic sur une image d'un projet en vue 02 : la couverture grandit jusqu'à la largeur commune (456),
   les voisines du carrousel sortent sur les côtés, le feed se déplie dessous.
   Ordre : l'image cliquée d'abord, puis les autres dans l'ordre du CMS. */
const PV = {
  baseW: 456, baseGap: 128,     // Figma : largeur commune, écart entre deux images
  peek: 16,                     // aperçu du projet suivant : hauteur visible en bas
  peekGap: 24,                  // écart minimum entre la dernière image et l'aperçu
  endDelay: 2500,               // à la dernière image : « Next » + aperçu après ce délai sans geste
  pageDim: [0.7, 0.45],         // (CSS) opacité des pages du dépliant
};

const pvW = () => Math.max(200, Math.min(Math.round(PV.baseW * bigK()), Math.round((innerHeight - 192) * 3 / 4)));

/* DOM de la vue projet */
const pfeed = document.createElement('div'); pfeed.className = 'pfeed'; pfeed.setAttribute('aria-label', 'Project images'); document.getElementById('main').appendChild(pfeed);
const proj = document.createElement('aside'); proj.className = 'info proj'; proj.id = 'proj'; proj.dataset.open = 'true';
body.appendChild(proj);
const pnav = document.createElement('div'); pnav.className = 'pnav';
pnav.innerHTML = '<button class="t-main pclose" id="pclose" aria-label="Close project">×</button>';
document.getElementById('main').appendChild(pnav);
const pcount = $('pcount'), pnext = $('pnext'), pclose = $('pclose');
const peek = document.createElement('div'); peek.className = 'peek'; body.appendChild(peek);

let pv = null;          // projet ouvert
let pvBusy = false, pushed = false;

function buildPanel(project, n) {
  const e = esc;
  let more = '';
  if (project.description) more += `<div class="group"><p class="t-main ln">${e(project.description).replace(/\n/g, '<br>')}</p></div>`;
  project.credits.forEach(c => {
    more += `<div class="group"><p class="t-main ln">${e(c.role)}</p><p class="t-sub">${c.names.map(nm => nm.url
      ? `<a class="ln" href="${e(nm.url)}" target="_blank" rel="noopener">· ${e(nm.name)}</a>`
      : `<span class="ln">· ${e(nm.name)}</span>`).join('')}</p></div>`;
  });
  const hasMore = !!more;
  proj.innerHTML = `<p class="t-main ln ptitle" role="heading" aria-level="2" tabindex="-1">${e(project.title)}</p>`
    + `<div class="more" id="pmore"><div class="more-inner">${more}</div></div>`
    + (hasMore ? `<button class="toggle t-main" id="ptoggle" aria-expanded="true" aria-controls="pmore" aria-label="Project details"><span class="sym">−</span></button>` : '');
  proj.dataset.open = 'true';
  const t = $('ptoggle');
  if (t) t.addEventListener('click', e => { e.stopPropagation(); setPanelOpen(proj.dataset.open !== 'true'); });
}
let pLnTimers = [];
function panelLines(on, { all = false } = {}) {
  pLnTimers.forEach(clearTimeout); pLnTimers = [];
  const lines = [...proj.querySelectorAll(all || on ? '.ln' : '.more .ln')];
  const extra = [...proj.querySelectorAll('.toggle')];
  return new Promise(res => {
    if (on) {
      lines.forEach((l, i) => pLnTimers.push(setTimeout(() => l.classList.add('on'), reduce ? 0 : i * MOTION.lnStep)));
      extra.forEach(x => x.classList.add('on'));
      pLnTimers.push(setTimeout(res, reduce ? 0 : lines.length * MOTION.lnStep + MOTION.fadeMs));
    } else {
      const step = reduce ? 0 : MOTION.lnStep * 0.5, n = lines.length;
      lines.forEach((l, i) => pLnTimers.push(setTimeout(() => l.classList.remove('on'), (n - 1 - i) * step)));
      if (all) extra.forEach(x => x.classList.remove('on'));
      pLnTimers.push(setTimeout(res, reduce ? 0 : n * step + MOTION.fadeMs));
    }
  });
}
function setPanelOpen(open) {
  const t = $('ptoggle'); if (!t) return;
  t.setAttribute('aria-expanded', open); t.querySelector('.sym').textContent = open ? '−' : '+';
  $('pmore').inert = !open;
  if (open) { proj.dataset.open = 'true'; panelLines(true); }
  else { const n = proj.querySelectorAll('.more .ln').length; panelLines(false); setTimeout(() => proj.dataset.open = 'false', reduce ? 0 : n * MOTION.lnStep * 0.3); }
}

/* Feed : mise en page */
function layoutFeed(order) {
  const H = innerHeight, W = pvW(), G = Math.round(PV.baseGap * W / PV.baseW);
  const hs = order.map(im => Math.round(W / im.ratio));
  const ys = [], ts = [];
  let y = Math.round((H - hs[0]) / 2);
  hs.forEach((h, i) => {
    ys.push(y); ts.push(y + h / 2 - H / 2);
    // la 2e image commence toujours sous le bas de l'écran (pas d'aperçu sous la 1re, quel que soit son ratio)
    const gap = i === 0 ? Math.max(G, Math.ceil((H - h) / 2) + 16) : G;
    y += h + gap;
  });
  return { W, hs, ys, ts, left: Math.round((innerWidth - W) / 2) };
}
function buildFeed(project, order) {
  const layer = document.createElement('div'); layer.className = 'layer';
  const L = layoutFeed(order);
  const els = order.map((im, i) => {
    const d = document.createElement('div'); d.className = 'media';
    Object.assign(d.style, { left: L.left + 'px', top: L.ys[i] + 'px', width: L.W + 'px', height: L.hs[i] + 'px' });
    d.appendChild(mediaNode(im, L.W, { lazy: i > 2 }));
    layer.appendChild(d); return d;
  });
  pfeed.appendChild(layer);
  return { project, order, layer, els, L, s: 0, v: 0, idx: 0, end: false, drawn: 0, push: -1 };
}
function relayout() {
  if (!pv) return;
  pv.L = layoutFeed(pv.order);
  pv.els.forEach((d, i) => Object.assign(d.style, { left: pv.L.left + 'px', top: pv.L.ys[i] + 'px', width: pv.L.W + 'px', height: pv.L.hs[i] + 'px' }));
  pv.s = pv.L.ts[pv.idx]; renderFeed(); setPeek(pv.end);
}
function renderFeed() {
  pv.layer.style.transform = `translate3d(0, ${-pv.s}px, 0)`;
  const ts = pv.L.ts; let best = 0;
  ts.forEach((t, i) => { if (Math.abs(t - pv.s) < Math.abs(ts[best] - pv.s)) best = i; });
  pv.idx = best;
  // dès qu'on remonte depuis la dernière image : « Next » et l'aperçu s'effacent, retour à « n/n »
  if (pv.end && pv.s < pv.drawn && pv.s < ts[ts.length - 1] - 2) hideEnd();
  pv.drawn = pv.s;
  pushPeek();
  const txt = `${pv.idx + 1}/${ts.length}`;
  pcount.textContent = txt;
}

/* Feed : aimant (mêmes valeurs que le carrousel : scroll libre, ressort 300/34 à la fin) */
const fsnap = { target: 0, raf: 0, last: 0, i: 0 };
let endTimer = 0;
function feedSnapTo(i, v0 = 0) {
  return new Promise(res => {
    i = Math.max(0, Math.min(pv.L.ts.length - 1, i));
    fsnap.i = i; fsnap.target = pv.L.ts[i]; pv.v = v0;
    cancelAnimationFrame(fsnap.raf); fsnap.last = performance.now(); clearTimeout(endTimer);
    const done = () => { pv.s = fsnap.target; renderFeed(); fsnap.raf = 0; settled(); res(); };
    const step = now => {
      const dt = Math.min(0.032, (now - fsnap.last) / 1000); fsnap.last = now;
      if (reduce) return done();
      const sMax = pv.L.ts[pv.L.ts.length - 1];
      for (let s = 0; s < 4; s++) {
        const a = -P.snapK * (pv.s - fsnap.target) - P.snapC * pv.v;
        pv.v += a * dt / 4; pv.s += pv.v * dt / 4;
        if (pv.s < 0 || pv.s > sMax) { pv.s = Math.max(0, Math.min(sMax, pv.s)); pv.v = 0; }   // jamais au-delà des bords
      }
      renderFeed();
      if (Math.abs(pv.s - fsnap.target) < 0.3 && Math.abs(pv.v) < 5) return done();
      fsnap.raf = requestAnimationFrame(step);
    };
    fsnap.raf = requestAnimationFrame(step);
  });
}
function feedStop() { cancelAnimationFrame(fsnap.raf); fsnap.raf = 0; clearTimeout(endTimer); }
function feedAhead(v) {
  const p = pv.s - v * 0.08, ts = pv.L.ts; let best = 0;
  ts.forEach((t, i) => { if (Math.abs(t - p) < Math.abs(ts[best] - p)) best = i; });
  return best;
}
// posé sur la dernière image : « n/n » reste un instant, puis « Next » et l'aperçu montent d'eux-mêmes
function settled() {
  clearTimeout(endTimer);
  if (pv && view() === 'project' && pv.idx === pv.L.ts.length - 1 && !pv.end) endTimer = setTimeout(showEnd, PV.endDelay);
}
function nextProject() { return PROJECTS.length > 1 && pv ? PROJECTS[(pv.project.index + 1) % PROJECTS.length] : null; }
function setPeek(on) {
  const np = nextProject();
  if (!np) return;
  const W = pv.L.W, im = np.images[0], h = Math.round(W / im.ratio);
  if (peek._id !== im.id) {
    peek._id = im.id; peek.innerHTML = '';
    const m = document.createElement('div'); m.className = 'media'; m.appendChild(mediaNode(im, W)); peek.appendChild(m);
  }
  Object.assign(peek.style, { width: W + 'px', height: h + 'px', left: Math.round((innerWidth - W) / 2) + 'px' });
  peek.classList.toggle('on', on);
}
// l'aperçu ne touche jamais la dernière image : si elle descend vers lui, elle le repousse sous l'écran
function pushPeek() {
  const last = pv.L.ts.length - 1, bottom = pv.L.ys[last] + pv.L.hs[last] - pv.s;
  const push = Math.round(Math.max(0, Math.min(PV.peek + PV.peekGap, bottom + PV.peekGap - (innerHeight - PV.peek))));
  if (push !== pv.push) { pv.push = push; peek.style.marginTop = push + 'px'; }
}
function showEnd() {
  if (!pv || pv.end || !nextProject()) return;
  pv.end = true; clearTimeout(endTimer);
  body.classList.add('pend'); pnext.tabIndex = 0;
  setPeek(true);
}
function hideEnd() {
  if (!pv || !pv.end) return;
  pv.end = false; body.classList.remove('pend'); pnext.tabIndex = -1;
  peek.classList.remove('on');
}

let fWheelT = 0, fWheelV = 0, fPeak = 0, fCaptured = false, fLastAbs = 0, fIdle = 0;
addEventListener('wheel', e => {
  if (!view().endsWith('project')) return;
  e.preventDefault();
  if (view() !== 'project' || pvBusy) return;
  const d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 16 : 1);
  const now = performance.now(), dt = Math.max(8, now - fWheelT); fWheelT = now;
  // molette crantée : un cran = une image ; posé sur la dernière, un cran de plus fait venir « Next »
  const n = wheelNotch(e);
  if (n) {
    clearTimeout(fIdle); fCaptured = false; fWheelV = 0; fPeak = 0;
    const lastI = pv.L.ts.length - 1, moving = !!fsnap.raf;
    const from = moving ? fsnap.i : pv.idx;
    if (n > 0 && !moving && pv.idx === lastI && pv.s >= pv.L.ts[lastI] - 1) { showEnd(); return; }
    const to = Math.max(0, Math.min(lastI, Math.max(pv.idx - 3, Math.min(pv.idx + 3, from + n))));
    if (to !== from || !moving) feedSnapTo(to, moving ? pv.v : 0);
    return;
  }
  if (fCaptured) {
    if (dt < 120 && Math.abs(d) <= fLastAbs * 1.15 + 1) { fLastAbs = Math.abs(d); return; }
    fCaptured = false; fWheelV = 0; fPeak = 0;
  }
  fLastAbs = Math.abs(d);
  const last = pv.L.ts.length - 1, sMax = pv.L.ts[last];
  // nouveau geste vers le bas posé sur la dernière image : « Next » et l'aperçu arrivent tout de suite
  if (d > 0 && pv.idx === last && !fsnap.raf && pv.s >= sMax - 1) { showEnd(); fCaptured = true; return; }
  fWheelV = 0.6 * fWheelV + 0.4 * (d / dt * 1000);
  fPeak = Math.max(fPeak * 0.97, Math.abs(fWheelV));
  clearTimeout(fIdle); clearTimeout(endTimer);
  if (fPeak > P.captureV && Math.abs(fWheelV) < P.captureV && dt < 60) {
    fPeak = 0; fCaptured = true; feedSnapTo(feedAhead(-fWheelV), fWheelV); return;
  }
  feedStop();
  pv.s = Math.max(0, Math.min(sMax, pv.s + d));   // bloqué aux bords : rien ne bouge au-dessus de la 1re image
  renderFeed();
  fIdle = setTimeout(() => { fPeak = 0; feedSnapTo(feedAhead(-fWheelV), fWheelV); fWheelV = 0; }, P.idleMs);
}, { passive: false });

function cardRect(it, lifted) {
  return { x: it.x + pos, y: topLine() - (lifted ? 8 : 0), w: it.w, h: it.h };
}
// Vue 02 ⇄ 03 : l'image grandit (ou rapetisse) seule ; les voisines s'écartent exactement comme
// pour le retour à la vue 01 (même ressort 445/40, juste hors écran) ; le reste du feed n'est pas animé.
async function animateOpenClose(card, dir, { instant = false, idx = 0 } = {}) {
  const L = pv.L, el = pv.els[idx], off = pv.s;
  const cr = cardRect(card, dir > 0 && card.el.classList.contains('lift'));
  const from = { x: cr.x, y: cr.y + off, w: cr.w, h: cr.h };        // dans le repère du feed
  const to = { x: L.left, y: L.ys[idx], w: L.W, h: L.hs[idx] };
  const nb = rankedItems(items.indexOf(card));
  // écart de base = celui de la vue 01 ; si l'image cliquée n'est pas au centre, chaque côté s'écarte
  // au moins assez pour que sa première voisine sorte de l'écran
  const base = (innerWidth / 2 - card.w / 2) * P.spreadMul - GAP;
  const n1 = sd => nb.find(n => n.s === sd);
  const L1 = n1(-1), R1 = n1(1);
  const spreadL = Math.max(base, L1 ? L1.it.x + pos + L1.it.w + GAP : 0);
  const spreadR = Math.max(base, R1 ? innerWidth - (R1.it.x + pos) + GAP : 0);
  const others = pv.els.filter(d => d !== el);
  others.forEach(d => d.style.visibility = 'hidden');
  el.style.zIndex = 2;
  await springRun(P.gatherK, P.gatherC, x => {
    const k = dir > 0 ? x : 1 - x;
    Object.assign(el.style, { left: lerp(from.x, to.x, k) + 'px', top: lerp(from.y, to.y, k) + 'px', width: lerp(from.w, to.w, k) + 'px', height: lerp(from.h, to.h, k) + 'px' });
    nb.forEach(({ it, s }) => it.el.style.transform = `translate3d(${s * (s < 0 ? spreadL : spreadR) * Math.max(0, k)}px,0,0)`);
  }, { instant });
  el.style.zIndex = '';
  if (dir > 0) others.forEach(d => d.style.visibility = '');
}
async function openProject(card, { instant = false } = {}) {
  if (pvBusy || pv || busy || !card.data.project) return;
  pvBusy = true;
  stopSnap(); clearTimeout(wheelTimer);
  const project = card.data.project, order = projectOrder(card.data);
  pv = buildFeed(project, order); pv.from = card; pv.origin = card;
  seedFrom(pv.els[0], card.el.querySelector(':scope > .media'));
  buildPanel(project, order.length); renderFeed();
  setView('to-project');
  card.el.style.visibility = 'hidden';
  if (hovered) { hovered.el.classList.remove('lift'); hovered = null; }
  if (!pushed && location.hash !== '#' + project.slug) { history.pushState({ p: project.slug }, '', '#' + project.slug); pushed = true; }
  else if (location.hash !== '#' + project.slug) history.replaceState({ p: project.slug }, '', '#' + project.slug);
  setTimeout(() => panelLines(true, { all: true }), instant || reduce ? 0 : 150);
  await animateOpenClose(card, +1, { instant });
  setView('project'); pvBusy = false; settled(); projectA11y(true);
  setPeek(false);   // l'aperçu du projet suivant se charge déjà, caché
}
// Fermer : l'image affichée retourne à sa place dans le carrousel (pas forcément celle d'où l'on vient)
async function closeProject() {
  if (pvBusy || !pv) return;
  pvBusy = true; feedStop(); hideEnd();
  const idx = pv.idx, id = pv.order[idx].id;
  let card = pv.from;
  if (!card || card.data.id !== id) {
    const k = SEQ.findIndex(it => it.id === id), lap = items[gi] ? items[gi].lap : 0;
    // la même image la plus proche de là où l'on était dans le carrousel
    const cands = [lap - 1, lap, lap + 1].map(L => itemAt(L, k));
    const ref = items.indexOf(pv.origin || items[gi]);
    const ci = cands.reduce((a, b) => Math.abs(b - ref) < Math.abs(a - ref) ? b : a);
    card = items[ci];
    if (pv.origin) pv.origin.el.style.visibility = '';   // la carte d'où l'on était parti réapparaît
    items.forEach(it => it.el.style.transform = '');
    pos = posFor(items.indexOf(card)); render();
    card.el.style.visibility = 'hidden';
  }
  setView('from-project'); updateHover();   // le titre de l'image du centre revient avec le ©
  panelLines(false, { all: true });
  await animateOpenClose(card, -1, { idx });
  await loaded(card.el.querySelector(':scope > .media > img, :scope > .media > video'), 800);
  items.forEach(it => it.el.style.transform = '');
  card.el.style.visibility = '';
  pv.layer.remove(); pv = null; peek.classList.remove('on');
  setView('carousel'); pvBusy = false; updateHover(); projectA11y(false);
}
// fermeture demandée par l'interface (×, Échap) : si on a ajouté une entrée d'historique, on la consomme
function requestClose() {
  if (!pv || pvBusy) return;
  if (pushed) history.back();      // → popstate → closeProject()
  else { history.replaceState(null, '', location.pathname + location.search); closeProject(); }
}
addEventListener('popstate', () => {
  pushed = false;
  if (pv && !location.hash) closeProject();
});
async function goNext() {
  const np = nextProject();
  if (!np || pvBusy || !pv) return;
  pvBusy = true; feedStop();
  const old = pv, H = innerHeight;
  const peekTop = H - PV.peek + old.push;
  const nv = buildFeed(np, np.images.slice()); nv.from = null; nv.origin = old.origin;
  seedFrom(nv.els[0], peek.querySelector('.media'));
  const dy = peekTop - nv.L.ys[0];
  // l'ancienne dernière image est chassée hors de l'écran par le haut, quel que soit le ratio de la nouvelle
  const li = old.L.ts.length - 1, oldBottom = old.L.ys[li] + old.L.hs[li] - old.s;
  const dyOld = Math.max(dy, oldBottom + 24);
  nv.layer.style.transform = `translate3d(0, ${dy}px, 0)`;
  peek.classList.add('instant-off'); peek.classList.remove('on'); peek.style.visibility = 'hidden';
  body.classList.remove('pend'); body.classList.add('pswap'); pnext.tabIndex = -1;
  history.replaceState({ p: np.slug }, '', '#' + np.slug);
  const out = panelLines(false, { all: true });
  const anim = springRun(P.gatherK, P.gatherC, k => {
    old.layer.style.transform = `translate3d(0, ${-old.s - dyOld * k}px, 0)`;
    nv.layer.style.transform = `translate3d(0, ${dy * (1 - k)}px, 0)`;
  });
  await out;
  pv = nv; buildPanel(np, nv.order.length); renderFeed(); panelLines(true, { all: true });
  await anim;
  old.layer.remove();
  peek.style.visibility = ''; peek.classList.remove('instant-off');
  body.classList.remove('pswap');
  pvBusy = false; settled(); setPeek(false);
}
pclose.addEventListener('click', e => { e.stopPropagation(); requestClose(); });
pnext.addEventListener('click', e => { e.stopPropagation(); goNext(); });
peek.addEventListener('click', e => { e.stopPropagation(); if (pv && pv.end) goNext(); });

/* ---------- Entrées ---------- */
document.addEventListener('click', e => {
  if (swallowClick) { swallowClick = false; return; }
  if (e.target.closest('.info')) return;
  if (descOpen()) { clearTimeout(introTimer); setOpen(false); return; }   // clic dans le vide : referme (sans signifiant)
  const v = view();
  if (v.endsWith('project')) return;        // vue 03 : on ne sort que par le ×, Échap ou le retour du navigateur
  if (v === 'flicker' && e.target.closest('.stage .media')) toCarousel();
  else if (v === 'carousel') {
    // image d'un projet : ouvre le projet ; image libre (filler) ou blanc : retour à la vue 01
    const card = e.target.closest('.card.openable');
    if (busy) return;   // le carrousel est encore en train d'arriver
    if (card && card._item) openProject(card._item); else toFlicker();
  }
});
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input')) return;
  const v = view();
  if (v.endsWith('project')) { projectKeys(e); return; }
  if (descOpen() && e.key !== 'Escape') return;
  if (e.code === 'Space' && e.target.closest && e.target.closest('a, button')) return;   // Espace sur un lien/bouton : son action à lui
  if (e.code === 'Space') { e.preventDefault(); v === 'flicker' ? toCarousel() : v === 'carousel' && toFlicker(); }
  if (e.key === 'Escape') { if (descOpen()) setOpen(false); else if (v === 'carousel') toFlicker(); }
  if (v === 'carousel' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    stopSnap(); snapTo(gi + (e.key === 'ArrowRight' ? 1 : -1));
  }
  if (v === 'flicker' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) toCarousel();
  if (v === 'carousel' && e.key === 'Enter' && !(e.target.closest && e.target.closest('a, button')) && items[gi] && items[gi].data.project) openProject(items[gi]);
});
function projectKeys(e) {
  if (view() !== 'project' || pvBusy) return;
  if (e.key === 'Escape') { e.preventDefault(); requestClose(); return; }
  if (e.target.closest && e.target.closest('a, button') && (e.code === 'Space' || e.key === 'Enter')) return;
  const last = pv.L.ts.length - 1;
  if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.code === 'Space' || e.key === 'PageDown') {
    e.preventDefault();
    if (pv.idx < last) feedSnapTo(pv.idx + 1); else if (!pv.end) showEnd(); else goNext();
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
    e.preventDefault(); feedSnapTo(pv.idx - 1);
  }
}
let resizeT = 0;
addEventListener('resize', () => {
  if (view() === 'carousel') { pos = posFor(gi); render(); }
  if (view() === 'project') relayout();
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
  if (!drag.moved) { drag.moved = true; carMoving = true; stopSnap(); clearTimeout(wheelTimer); }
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
// La description reste ouverte au moins introMs depuis l'arrivée sur la page, et jusqu'à ce que la
// première image soit affichée derrière (au plus 4 s) ; puis elle se replie seule et le flickering démarre.
// Un clic avant que le site soit prêt est retenu : la description se replie dès que possible.
let introTimer = 0;
(async () => {
  const t0 = performance.now();
  await loaded(NODES[fi], Math.max(0, 4000 - t0));
  // (au moins 400 ms avec l'image visible derrière avant le repli)
  const wait = window.__earlyClick ? 0 : Math.max(MOTION.introMs - performance.now(), 400);
  introTimer = setTimeout(() => { if (descOpen() && view() === 'flicker') setOpen(false); }, Math.max(0, wait));
})();
toggleBtn.addEventListener('click', e => { clearTimeout(introTimer); setOpen(!descOpen()); });
/* ---------- Démarrage ---------- */
showFlicker(fi);
// à l'arrivée, la description est déjà dépliée (sans animation), puis se replie seule après introMs
document.documentElement.classList.add('instant');
setOpen(true);
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('instant')));
startFlicker();

// lien direct vers un projet (333paul.com/#feldman) : on arrive dans la vue 03, sans l'intro
(function bootHash() {
  const p = PROJECTS.find(pr => '#' + pr.slug === location.hash);
  if (!p) return;
  clearTimeout(introTimer); stopFlicker();
  document.documentElement.classList.add('instant');
  setOpen(false); clearTimeout(revealT); body.dataset.desc = 'closed';
  const idx = itemAt(0, SEQ.findIndex(it => it.id === p.images[0].id));
  pos = posFor(idx); render(); setView('carousel');
  openProject(items[idx], { instant: true });
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('instant')));
})();
