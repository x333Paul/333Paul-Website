/* 333paul.com — mobile : feed vertical infini, aimant doux, tap = isoler + nom du projet
   Chargé par js/shared.js une fois le contenu lu (IMAGES, MOTION, ressorts, médias). */

/* ---------- Tailles du composant IMG (mobile, Figma) ---------- */
const SIZES = {
  S_P: { w: 190, h: 254 }, M_P: { w: 288, h: 288 }, L_P: { w: 386, h: 515 },
  M_L: { w: 288, h: 192 }, L_L: { w: 386, h: 258 },
};

/* ---------- Réglages (valeurs validées) ---------- */
const P = {
  startPct: 23,                    // le feed démarre à 23 % de la hauteur (place pour la description)
  magnetZone: 35,                  // aimant : capture si l'image est à moins de 35 % de sa hauteur du centre
  haptic: 8,                       // vibration Android à chaque image qui passe le centre (ms)
  isoK: MOTION.baseK, isoC: MOTION.baseC, isoSwipe: 24,   // isolation : une image par geste
};
const reduce = REDUCE;
const root = document.documentElement;
function applyVars() { if (spacer) spacer.style.height = Math.round(innerHeight * P.startPct / 100) + 'px'; }

/* ---------- Retour haptique ----------
   Android seulement (navigator.vibrate, après un premier tap). iOS n'offre aucune vibration au web. */
function tick() { if (navigator.vibrate) { try { navigator.vibrate(P.haptic); } catch {} } }
const tapHaptic = tick;

/* ---------- Données ---------- */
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
  // même ordre à chaque tour : avant de revoir une image, on a vu toutes les autres (seules les tailles changent)
  const batch = ORDER.map(im => ({ ...im }));
  pickSizes(batch, lastSize, false);                       // orientation fixe, taille ≠ voisine
  lastSize = batch[batch.length - 1].size; lastId = batch[batch.length - 1].id;
  batch.forEach(data => {
    const s = SIZES[data.size], k = scale();
    const d = document.createElement('div');
    d.className = 'media';
    d.style.width = Math.round(s.w * k) + 'px'; d.style.height = Math.round(s.h * k) + 'px';
    d.appendChild(mediaNode(data, s.w * k, { lazy: true })); feed.appendChild(d);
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
// Tap sur une image : ouvre son projet (vue projet). Les images « filler » ne réagissent pas.
// (L'ancien mode « isoler une image » n'est plus déclenché ; son code reste ci-dessous, inactif.)
function onImageTap(it) {
  if (inProject()) return;
  if (descOpen()) { closeDesc(); return; }
  if (!it.data.project) return;
  tapHaptic();
  openProject(it);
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
    if (inProject()) return;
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
  if (inProject()) return;
  if (fingers || magnetBusy || focus || animating || descOpen() || scrollY < innerHeight * 0.15) return;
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
    else LINES.forEach((l, i) => lnTimers.push(setTimeout(() => l.classList.add('on'), reduce ? 0 : i * MOTION.lnStep)));
  } else {
    const n = LINES.length, step = reduce ? 0 : MOTION.lnStep * 0.5;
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
  if (e.target.closest('.info') || inProject()) return;
  if (descOpen()) { closeDesc(); return; }         // tap dans le vide : referme
  if (focus) setFocus(null);                       // tap dans le vide : sort de l'isolement
});
let introTimer = 0;

/* ---------- Démarrage ---------- */
applyVars();
addEventListener('resize', applyVars);
scrollTo(0, 0);
if (MOTION.introMs > 0) {
  // à l'arrivée, la description est déjà dépliée (sans animation), puis se replie seule
  root.classList.add('instant'); setOpen(true);
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('instant')));
  introTimer = setTimeout(() => setOpen(false), MOTION.introMs);
}

/* ---------- Vue projet (mobile) ----------
   Même principe que le desktop : tap sur une image d'un projet → elle grandit à pleine largeur,
   ses voisines du feed s'écartent (haut / bas), le projet se lit image par image (un geste = une image,
   ressort 300/34), « n/n » puis « Next » et l'aperçu du projet suivant en bas. */
const MPV = { pad: 8, below: 62, peek: 28, endDelay: 2500, swipe: 24 };
const inProject = () => (body.dataset.view || '').endsWith('project');
const pfeed = document.createElement('div'); pfeed.className = 'pfeed'; body.appendChild(pfeed);
const proj = document.createElement('aside'); proj.className = 'info proj'; proj.id = 'proj'; proj.dataset.open = 'true'; body.appendChild(proj);
const pnav = document.createElement('div'); pnav.className = 'pnav';
pnav.innerHTML = '<div class="slot"><p class="t-sub pcount" id="pcount"></p><button class="t-sub pnext" id="pnext" tabindex="-1">Next</button></div>'
  + '<button class="t-main pclose" id="pclose" aria-label="Close project">×</button>';
body.appendChild(pnav);
const pcount = $('pcount'), pnext = $('pnext'), pclose = $('pclose');
const peek = document.createElement('div'); peek.className = 'peek'; body.appendChild(peek);
root.style.setProperty('--peek', MPV.peek + 'px');

let pv = null, pvBusy = false, pushed = false, pIntro = 0;

/* Panneau : titre, description, crédits ; tap = ouvrir / replier (ouvert : images à 5 %) */
function buildPanel(project) {
  const e = esc; let more = '';
  if (project.description) more += `<div class="group"><p class="t-main ln">${e(project.description).replace(/\n/g, '<br>')}</p></div>`;
  project.credits.forEach(c => {
    more += `<div class="group"><p class="t-main ln">${e(c.role)}</p><p class="t-sub">${c.names.map(nm => nm.url
      ? `<a class="ln" href="${e(nm.url)}" target="_blank" rel="noopener">· ${e(nm.name)}</a>`
      : `<span class="ln">· ${e(nm.name)}</span>`).join('')}</p></div>`;
  });
  proj.innerHTML = `<p class="t-main ln ptitle">${e(project.title)}</p><div class="more" id="pmore"><div class="more-inner">${more}</div></div>`
    + (more ? `<button class="toggle t-main" id="ptoggle" aria-expanded="false" aria-controls="pmore" aria-label="Project details"><span class="sym">+</span></button>` : '');
  proj.dataset.open = 'false'; body.dataset.pdesc = 'closed';
  const pm = $('pmore'); if (pm) pm.inert = true;
}
let pLn = [];
function panelLines(on, all) {
  pLn.forEach(clearTimeout); pLn = [];
  const lines = [...proj.querySelectorAll(all ? '.ln' : '.more .ln')], extra = [...proj.querySelectorAll('.toggle')];
  return new Promise(res => {
    if (on) {
      lines.forEach((l, i) => pLn.push(setTimeout(() => l.classList.add('on'), reduce ? 0 : i * MOTION.lnStep)));
      extra.forEach(x => x.classList.add('on'));
      pLn.push(setTimeout(res, reduce ? 0 : lines.length * MOTION.lnStep + MOTION.fadeMs));
    } else {
      const step = reduce ? 0 : MOTION.lnStep * 0.5, n = lines.length;
      lines.forEach((l, i) => pLn.push(setTimeout(() => l.classList.remove('on'), (n - 1 - i) * step)));
      if (all) extra.forEach(x => x.classList.remove('on'));
      pLn.push(setTimeout(res, reduce ? 0 : n * step + MOTION.fadeMs));
    }
  });
}
function setPanelOpen(open) {
  const t = $('ptoggle'); if (!t) return;
  clearTimeout(pIntro);
  t.setAttribute('aria-expanded', open); t.querySelector('.sym').textContent = open ? '−' : '+';
  $('pmore').inert = !open;
  if (open) { proj.dataset.open = 'true'; body.dataset.pdesc = 'open'; panelLines(true); }
  else {
    const n = proj.querySelectorAll('.more .ln').length; panelLines(false);
    setTimeout(() => proj.dataset.open = 'false', reduce ? 0 : n * MOTION.lnStep * 0.3);
    setTimeout(() => { if (proj.dataset.open === 'false') body.dataset.pdesc = 'closed'; }, reduce ? 0 : 350);
  }
}
proj.addEventListener('click', e => {
  if (e.target.closest('a')) return;
  e.stopPropagation(); if (inProject() && !pvBusy) { tapHaptic(); setPanelOpen(proj.dataset.open !== 'true'); }
});

/* Feed du projet */
function topLineP() { return Math.round(proj.getBoundingClientRect().top + 8 + MPV.below); }
function layoutFeed(order) {
  const H = innerHeight, W = Math.round(Math.min(innerWidth, 402 * 1.15) - MPV.pad * 2), top = topLineP();
  const hs = order.map(im => Math.round(W / im.ratio));
  // écart : une image 3:4 ne laisse pas voir la suivante ; un carré ou un paysage, si (comme sur desktop)
  // … et l'image précédente est toujours entièrement sortie par le haut
  const G = Math.max(24, top + 8, Math.ceil(H - top - W * 4 / 3) + 8);
  const ys = [], ts = [];
  let y = top;
  hs.forEach((h, i) => {
    ys.push(y); ts.push(y - top);
    y += h + (i === 0 ? Math.max(G, H - top - h + 8) : G);   // la 2e image commence toujours sous l'écran
  });
  return { W, hs, ys, ts, left: MPV.pad };
}
function buildFeed(project, order) {
  const layer = document.createElement('div'); layer.className = 'layer';
  const L = layoutFeed(order);
  const els = order.map((im, i) => {
    const d = document.createElement('div'); d.className = 'media';
    Object.assign(d.style, { left: L.left + 'px', top: L.ys[i] + 'px', width: L.W + 'px', height: L.hs[i] + 'px' });
    d.appendChild(mediaNode(im, L.W, { lazy: i > 2 })); layer.appendChild(d); return d;
  });
  pfeed.appendChild(layer);
  return { project, order, layer, els, L, s: 0, v: 0, idx: 0, end: false };
}
function renderFeed() {
  pv.layer.style.transform = `translate3d(0, ${-pv.s}px, 0)`;
  const ts = pv.L.ts; let best = 0;
  ts.forEach((t, i) => { if (Math.abs(t - pv.s) < Math.abs(ts[best] - pv.s)) best = i; });
  if (best !== pv.idx) { pv.idx = best; if (best !== ts.length - 1) hideEnd(); }
  pcount.textContent = `${pv.idx + 1}/${ts.length}`;
}
const fs = { raf: 0, last: 0, target: 0 };
let endTimer = 0;
function feedTo(i, v0 = 0) {
  return new Promise(res => {
    i = Math.max(0, Math.min(pv.L.ts.length - 1, i));
    fs.target = pv.L.ts[i]; pv.v = v0; cancelAnimationFrame(fs.raf); clearTimeout(endTimer); fs.last = performance.now();
    const done = () => { pv.s = fs.target; renderFeed(); fs.raf = 0; settled(); res(); };
    const step = now => {
      let dt = Math.min(0.032, (now - fs.last) / 1000); fs.last = now;
      if (reduce) return done();
      while (dt > 0) { const h = Math.min(dt, 1 / 240); pv.v += (-MOTION.baseK * (pv.s - fs.target) - MOTION.baseC * pv.v) * h; pv.s += pv.v * h; dt -= h; }
      renderFeed();
      if (Math.abs(pv.s - fs.target) < 0.5 && Math.abs(pv.v) < 5) return done();
      fs.raf = requestAnimationFrame(step);
    };
    fs.raf = requestAnimationFrame(step);
  });
}
function settled() {
  clearTimeout(endTimer);
  if (pv && body.dataset.view === 'project' && pv.idx === pv.L.ts.length - 1 && !pv.end) endTimer = setTimeout(showEnd, MPV.endDelay);
}
const nextProject = () => PROJECTS.length > 1 && pv ? PROJECTS[(pv.project.index + 1) % PROJECTS.length] : null;
function setPeek(on) {
  const np = nextProject(); if (!np) return;
  const W = pv.L.W, im = np.images[0], h = Math.round(W / im.ratio);
  if (peek._id !== im.id) {
    peek._id = im.id; peek.innerHTML = '';
    const m = document.createElement('div'); m.className = 'media'; m.appendChild(mediaNode(im, W)); peek.appendChild(m);
  }
  Object.assign(peek.style, { width: W + 'px', height: h + 'px', left: MPV.pad + 'px' });
  peek.classList.toggle('on', on);
}
function showEnd() {
  if (!pv || pv.end || !nextProject()) return;
  pv.end = true; clearTimeout(endTimer); body.classList.add('pend'); pnext.tabIndex = 0; setPeek(true);
}
function hideEnd() {
  if (!pv || !pv.end) return;
  pv.end = false; body.classList.remove('pend'); pnext.tabIndex = -1; peek.classList.remove('on');
}
function stepFeed(dir) {
  if (!pv || pvBusy || body.dataset.view !== 'project') return;
  if (proj.dataset.open === 'true') { setPanelOpen(false); return; }
  const last = pv.L.ts.length - 1;
  if (dir > 0 && pv.idx === last) { if (!pv.end) showEnd(); return; }
  if (dir < 0 && pv.end) { hideEnd(); return; }
  const to = Math.max(0, Math.min(last, pv.idx + dir));
  if (to !== pv.idx) tick();
  feedTo(to);
}
// gestes : le feed suit le doigt, puis une image par geste (ressort de base 300/34)
const pt = { y0: null, s0: 0, y: 0, t: 0 };
addEventListener('touchstart', e => {
  if (!inProject() || pvBusy || e.target.closest('.proj, .pnav')) return;
  cancelAnimationFrame(fs.raf); fs.raf = 0; clearTimeout(endTimer);
  pt.y0 = pt.y = e.touches[0].clientY; pt.s0 = pv.s; pt.t = performance.now();
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!inProject()) return;
  e.preventDefault();
  if (pt.y0 === null || pvBusy || proj.dataset.open === 'true') return;
  const sMax = pv.L.ts[pv.L.ts.length - 1];
  pv.s = Math.max(0, Math.min(sMax, pt.s0 + (pt.y0 - e.touches[0].clientY)));
  renderFeed();
}, { passive: false });
addEventListener('touchend', e => {
  if (!inProject() || pt.y0 === null) return;
  const dy = pt.y0 - e.changedTouches[0].clientY; pt.y0 = null;
  if (pvBusy) return;
  const from = pv.L.ts.indexOf(pv.L.ts.reduce((a, b) => Math.abs(b - pt.s0) < Math.abs(a - pt.s0) ? b : a));
  if (Math.abs(dy) < MPV.swipe) { feedTo(from); return; }
  if (proj.dataset.open === 'true') { setPanelOpen(false); return; }
  const last = pv.L.ts.length - 1;
  if (dy > 0 && from === last) { feedTo(last); showEnd(); return; }
  if (dy < 0 && from === last && pv.end) hideEnd();
  const to = Math.max(0, Math.min(last, from + (dy > 0 ? 1 : -1)));
  if (to !== from) tick();
  feedTo(to);
}, { passive: true });
// molette / pad (aperçu sur ordi) : un cran par geste
let pwIdle = 0, pwArmed = true;
addEventListener('wheel', e => {
  if (!inProject()) return;
  e.preventDefault();
  clearTimeout(pwIdle); pwIdle = setTimeout(() => { pwArmed = true; }, 180);
  if (pwArmed && Math.abs(e.deltaY) > 4) { pwArmed = false; stepFeed(e.deltaY > 0 ? 1 : -1); }
}, { passive: false });
addEventListener('keydown', e => {
  if (!inProject()) return;
  if (e.key === 'Escape') requestClose();
  if (e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); if (pv && pv.end) goNext(); else stepFeed(1); }
  if (e.key === 'ArrowUp') { e.preventDefault(); stepFeed(-1); }
});

/* Transitions : l'image grandit (ou revient) avec le ressort signature 445/40 ;
   les voisines du feed s'écartent vers le haut et le bas, juste hors écran */
function neighbours(it) {
  const i = items.indexOf(it), out = [];
  for (const dir of [-1, 1]) for (let r = 1; r < 40; r++) {
    const n = items[i + dir * r]; if (!n) break;
    const b = n.el.getBoundingClientRect(); out.push({ it: n, s: dir * r, r: b });
    if (b.bottom < -200 || b.top > innerHeight + 200) break;
  }
  return out;
}
async function animateOpenClose(it, dir, { idx = 0, instant = false } = {}) {
  const L = pv.L, el = pv.els[idx], off = pv.s, cr = it.el.getBoundingClientRect();
  const from = { x: cr.left, y: cr.top + off, w: cr.width, h: cr.height };
  const to = { x: L.left, y: L.ys[idx], w: L.W, h: L.hs[idx] };
  const nb = neighbours(it), up = nb.find(n => n.s === -1), dn = nb.find(n => n.s === 1);
  const base = innerHeight / 2 - cr.height / 2;
  const sUp = Math.max(base, up ? up.r.bottom + 2 : 0), sDn = Math.max(base, dn ? innerHeight - dn.r.top + 2 : 0);
  const others = pv.els.filter(d => d !== el);
  others.forEach(d => d.style.visibility = 'hidden'); el.style.zIndex = 2;
  await springRun(MOTION.sigK, MOTION.sigC, x => {
    const k = dir > 0 ? x : 1 - x;
    Object.assign(el.style, { left: lerp(from.x, to.x, k) + 'px', top: lerp(from.y, to.y, k) + 'px', width: lerp(from.w, to.w, k) + 'px', height: lerp(from.h, to.h, k) + 'px' });
    nb.forEach(({ it: n, s }) => n.el.style.transform = `translate3d(0,${s * (s < 0 ? sUp : sDn) * Math.max(0, k)}px,0)`);
  }, { instant });
  el.style.zIndex = '';
  if (dir > 0) others.forEach(d => d.style.visibility = '');
}
async function openProject(it, { instant = false } = {}) {
  if (pvBusy || pv || !it.data.project) return;
  pvBusy = true;
  cancelAnimationFrame(anim); animating = false;
  const project = it.data.project, order = projectOrder(it.data);
  buildPanel(project);
  pv = buildFeed(project, order); pv.from = it; pv.origin = it;
  seedFrom(pv.els[0], it.el);
  renderFeed();
  body.dataset.view = 'to-project'; body.classList.add('locked');
  it.el.style.visibility = 'hidden';
  if (!pushed && location.hash !== '#' + project.slug) { history.pushState({ p: project.slug }, '', '#' + project.slug); pushed = true; }
  setTimeout(() => panelLines(true, true), instant || reduce ? 0 : 150);
  await animateOpenClose(it, +1, { instant });
  body.dataset.view = 'project'; pvBusy = false; settled(); setPeek(false);
}
async function closeProject() {
  if (pvBusy || !pv) return;
  pvBusy = true; cancelAnimationFrame(fs.raf); clearTimeout(endTimer); clearTimeout(pIntro); hideEnd();
  const idx = pv.idx, id = pv.order[idx].id;
  let it = pv.from;
  if (!it || it.data.id !== id) {
    // la même image dans le feed, au plus près d'où l'on vient ; le feed se recale pour qu'elle soit au même endroit
    const ref = items.indexOf(pv.origin);
    let best = null;
    items.forEach((n, i) => { if (n.data.id === id && (!best || Math.abs(i - ref) < Math.abs(items.indexOf(best) - ref))) best = n; });
    if (!best) { appendBatch(); items.forEach(n => { if (!best && n.data.id === id) best = n; }); }
    const refTop = pv.origin.el.getBoundingClientRect().top;
    pv.origin.el.style.visibility = '';
    items.forEach(n => n.el.style.transform = '');
    scrollTo(0, scrollY + best.el.getBoundingClientRect().top - refTop);
    it = best; it.el.style.visibility = 'hidden';
  }
  body.dataset.view = 'from-project'; body.dataset.pdesc = 'closed';
  panelLines(false, true);
  await animateOpenClose(it, -1, { idx });
  await loaded(it.el.querySelector('img, video'), 800);
  items.forEach(n => n.el.style.transform = '');
  it.el.style.visibility = '';
  pv.layer.remove(); pv = null; peek.classList.remove('on');
  body.dataset.view = 'feed'; body.classList.remove('locked'); pvBusy = false;
}
function requestClose() {
  if (!pv || pvBusy) return;
  if (pushed) history.back(); else { history.replaceState(null, '', location.pathname + location.search); closeProject(); }
}
addEventListener('popstate', () => { pushed = false; if (pv && !location.hash) closeProject(); });
async function goNext() {
  const np = nextProject();
  if (!np || pvBusy || !pv) return;
  pvBusy = true; cancelAnimationFrame(fs.raf); clearTimeout(endTimer); tapHaptic();
  const old = pv, peekTop = innerHeight - MPV.peek;
  const nv = buildFeed(np, np.images.slice()); nv.from = null; nv.origin = old.origin;
  seedFrom(nv.els[0], peek.querySelector('.media'));
  const dy = peekTop - nv.L.ys[0];
  const li = old.L.ts.length - 1, oldBottom = old.L.ys[li] + old.L.hs[li] - old.s;
  const dyOld = Math.max(dy, oldBottom + 24);   // l'ancienne image est chassée par le haut
  nv.layer.style.transform = `translate3d(0, ${dy}px, 0)`;
  peek.classList.add('instant-off'); peek.classList.remove('on'); peek.style.visibility = 'hidden';
  body.classList.remove('pend'); body.classList.add('pswap'); pnext.tabIndex = -1;
  history.replaceState({ p: np.slug }, '', '#' + np.slug);
  const out = panelLines(false, true);
  const anim2 = springRun(MOTION.sigK, MOTION.sigC, k => {
    old.layer.style.transform = `translate3d(0, ${-old.s - dyOld * k}px, 0)`;
    nv.layer.style.transform = `translate3d(0, ${dy * (1 - k)}px, 0)`;
  });
  await out;
  pv = nv; buildPanel(np); renderFeed(); panelLines(true, true);
  await anim2;
  old.layer.remove();
  peek.style.visibility = ''; peek.classList.remove('instant-off'); body.classList.remove('pswap');
  pvBusy = false; settled(); setPeek(false);
}
pclose.addEventListener('click', e => { e.stopPropagation(); tapHaptic(); requestClose(); });
pnext.addEventListener('click', e => { e.stopPropagation(); goNext(); });
peek.addEventListener('click', e => { e.stopPropagation(); if (pv && pv.end) goNext(); });
addEventListener('resize', () => {
  if (!pv || pvBusy) return;
  pv.L = layoutFeed(pv.order);
  pv.els.forEach((d, i) => Object.assign(d.style, { left: pv.L.left + 'px', top: pv.L.ys[i] + 'px', width: pv.L.W + 'px', height: pv.L.hs[i] + 'px' }));
  pv.s = pv.L.ts[pv.idx]; renderFeed(); if (pv.end) setPeek(true);
});
// lien direct (333paul.com/#feldman) : on arrive dans le projet
(function bootHash() {
  const p = PROJECTS.find(pr => '#' + pr.slug === location.hash);
  if (!p) return;
  clearTimeout(introTimer); root.classList.add('instant'); setOpen(false); clearTimeout(revealT); body.dataset.desc = 'closed';
  const it = items.find(n => n.data.id === p.images[0].id) || items.find(n => n.data.project === p);
  if (it) { scrollTo(0, scrollY + it.el.getBoundingClientRect().top - innerHeight * 0.25); openProject(it, { instant: true }); }
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('instant')));
})();
