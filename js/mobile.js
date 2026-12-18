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
  isoK: MOTION.baseK, isoC: MOTION.baseC, isoSwipe: 24,   // isolation : une image par geste
};
const reduce = REDUCE;
const root = document.documentElement;
function applyVars() { if (spacer) spacer.style.height = Math.round(innerHeight * P.startPct / 100) + 'px'; }

/* ---------- Retour haptique ----------
   haptic(kind) et hapticTap(el, kind) : voir js/shared.js (Android : partout ; iPhone : taps seulement). */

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
    if (data.project) hapticTap(d, 'open', () => !inProject() && !descOpen());
    d.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - lastTouchTap > 700) onImageTap(it); });
    d.addEventListener('touchstart', e => { const t = e.touches[0]; d._p = { x: t.clientX, y: t.clientY, t: performance.now() }; }, { passive: true });
    d.addEventListener('touchend', e => {
      // iPhone : on attend le clic, sinon l'image se cache avant lui et l'interrupteur haptique ne vibre pas
      const p0 = d._p; d._p = null; if (!p0 || IS_IOS) return; const t = e.changedTouches[0];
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
  haptic('open');
  openProject(it);
}

/* En isolation : le scroll natif est bloqué, chaque geste fait passer exactement une image,
   avec le même ressort que l'aimant du desktop (300/34). */
let anim = 0, animating = false;
function centerTarget(it) { const r = it.el.getBoundingClientRect(); return scrollY + r.top + r.height / 2 - innerHeight / 2; }
function springScroll(to, v0 = 0, K = P.isoK, C = P.isoC) {
  cancelAnimationFrame(anim);
  if (reduce) { scrollTo(0, to); return; }
  let x = scrollY, v = v0, last = performance.now(); animating = true;
  const step = now => {
    let dt = Math.min(0.032, (now - last) / 1000); last = now;
    while (dt > 0) { const h = Math.min(dt, 1 / 240); v += (-K * (x - to) - C * v) * h; x += v * h; dt -= h; }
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
function stepIso(dir) { if (!focus) return; haptic('scroll'); goTo(items.indexOf(focus) + dir); }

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
      if (centerIdx !== -1 && scrollY > 10) haptic('scroll');   // un « tac » à chaque image qui passe le centre
      centerIdx = c;
      if (focus && c >= 0 && !animating) setFocus(items[c]);
    }
  });
}, { passive: true });

/* Défilement natif (comme le site actuel) + aimant une fois le doigt levé :
   dès que l'élan ralentit (TUNE.magSpeed), ou au plus tard quand tout s'arrête (TUNE.magDelay),
   l'image la plus proche du centre s'y cale, en reprenant la vitesse du scroll (pas d'à-coup).
   Réglages dans le panneau de test (?haptics), valeurs par défaut dans TUNE_DEFAULTS (js/shared.js). */
let fingers = 0, idleT = 0, magnetBusy = false, liftT = -1e9, sv = 0, svY = scrollY, svT = performance.now();
addEventListener('touchstart', e => { fingers = e.touches.length; magnetBusy = false; if (animating && !focus) { cancelAnimationFrame(anim); animating = false; } }, { passive: true });
addEventListener('touchend', e => { fingers = e.touches.length; if (!fingers) liftT = performance.now(); armMagnet(); }, { passive: true });
addEventListener('scroll', () => {
  const now = performance.now(), dt = now - svT;
  if (dt > 0) sv = dt > 100 ? 0 : sv * 0.4 + (scrollY - svY) / dt * 0.6;   // vitesse du scroll (px/ms), lissée
  svY = scrollY; svT = now;
  armMagnet();
  // élan qui ralentit après un geste du doigt : l'aimant prend le relais tout de suite
  if (!fingers && !animating && TUNE.magSpeed > 0 && now - liftT < 2500 && Math.abs(sv) < TUNE.magSpeed) magnet(sv);
}, { passive: true });
function armMagnet() { clearTimeout(idleT); idleT = setTimeout(() => magnet(0), TUNE.magDelay); }
function magnet(v = 0) {
  if (inProject()) return;
  if (fingers || magnetBusy || focus || animating || descOpen() || scrollY < innerHeight * 0.15) return;
  const c = centered(); if (c < 0) return;
  const r = items[c].el.getBoundingClientRect(), off = r.top + r.height / 2 - innerHeight / 2;
  if (Math.abs(off) < 2 || Math.abs(off) > r.height * TUNE.magZone / 100) return;
  // élan dans le mauvais sens (l'image est derrière) : on part de zéro plutôt que de dépasser
  const v0 = Math.sign(v) === Math.sign(off) ? v * 1000 : 0;
  magnetBusy = true; liftT = -1e9; haptic('snap'); springScroll(scrollY + off, v0, TUNE.magK, TUNE.magC);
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
  if (!descOpen()) { if (focus) setFocus(null); }
  haptic('info');
  setOpen(!descOpen());
});
// iPhone : le « + » et la phrase de description (sans lien) vibrent au tap
hapticTap(toggleBtn, 'info'); hapticTap(info.querySelector(':scope > .t-main'), 'info');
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
   ses voisines du feed s'écartent (haut / bas), le projet se lit à l'horizontale image par image
   (un geste = une image, ressort 300/34), « n/n » puis « Next » et l'aperçu du projet suivant à droite. */
const MPV = { pad: 8, gap: 2, below: 62, peek: 28, endDelay: 2500, swipe: 24 };
const inProject = () => (body.dataset.view || '').endsWith('project');
const pfeed = document.createElement('div'); pfeed.className = 'pfeed'; pfeed.setAttribute('aria-label', 'Project images'); document.getElementById('main').appendChild(pfeed);
const proj = document.createElement('aside'); proj.className = 'info proj'; proj.id = 'proj'; proj.dataset.open = 'true'; body.appendChild(proj);
const pnav = document.createElement('div'); pnav.className = 'pnav';
pnav.innerHTML = '<div class="slot"><p class="t-sub pcount" id="pcount" aria-live="polite" aria-atomic="true"></p><button class="t-sub pnext" id="pnext" tabindex="-1">Next</button></div>'
  + '<button class="t-main pclose" id="pclose" aria-label="Close project">×</button>';
document.getElementById('main').appendChild(pnav);
const pcount = $('pcount'), pnext = $('pnext'), pclose = $('pclose');

let pv = null, pvBusy = false, pushed = false, pIntro = 0;
// retour arrière (×, geste du navigateur) : c'est nous qui replaçons le feed, pas le navigateur
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

/* Panneau : titre, description, crédits ; tap = ouvrir / replier (ouvert : images à 5 %) */
function buildPanel(project) {
  const e = esc; let more = '';
  if (project.description) more += `<div class="group"><p class="t-main ln">${e(project.description).replace(/\n/g, '<br>')}</p></div>`;
  project.credits.forEach(c => {
    more += `<div class="group"><p class="t-main ln">${e(c.role)}</p><p class="t-sub">${c.names.map(nm => nm.url
      ? `<a class="ln" href="${e(nm.url)}" target="_blank" rel="noopener">· ${e(nm.name)}</a>`
      : `<span class="ln">· ${e(nm.name)}</span>`).join('')}</p></div>`;
  });
  proj.innerHTML = `<p class="t-main ln ptitle" role="heading" aria-level="2" tabindex="-1">${e(project.title)}</p><div class="more" id="pmore"><div class="more-inner">${more}</div></div>`
    + (more ? `<button class="toggle t-main" id="ptoggle" aria-expanded="false" aria-controls="pmore" aria-label="Project details"><span class="sym">+</span></button>` : '');
  proj.dataset.open = 'false'; body.dataset.pdesc = 'closed';
  const pm = $('pmore'); if (pm) pm.inert = true;
  const canTap = () => inProject() && !pvBusy;
  hapticTap($('ptoggle'), 'info', canTap); hapticTap(proj.querySelector('.ptitle'), 'info', canTap);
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
  e.stopPropagation(); if (inProject() && !pvBusy) { haptic('info'); setPanelOpen(proj.dataset.open !== 'true'); }
});

/* Feed du projet : carrousel HORIZONTAL (l'inverse du desktop, maquette RETRAVAIL MOBILE).
   Images pleine largeur (pad 8), calées en haut sous le titre, écart 2 comme le carrousel de la vue 02.
   Après la dernière image, la 1re image du projet suivant dépasse à droite : elle fait partie du carrousel. */
// ligne haute commune : une image 3:4 (la plus haute) est centrée entre le titre du projet et le © ;
// les autres formats s'alignent sur ce même haut (maquette). Jamais sous le « + » du panneau.
function topLineP(W) {
  const t = proj.querySelector('.ptitle'), tg = proj.querySelector('.toggle'), f = document.querySelector('.foot');
  const a = t ? t.getBoundingClientRect().bottom : proj.getBoundingClientRect().top + 20;
  const b = f ? f.getBoundingClientRect().top : innerHeight - 24;
  const h = Math.round(W * 4 / 3), min = tg ? tg.getBoundingClientRect().bottom : a + 16;
  return Math.round(Math.max(min, a + (b - a - h) / 2));
}
function layoutFeed(order, withPeek) {
  const W = Math.round(Math.min(innerWidth, 402 * 1.15) - MPV.pad * 2), top = topLineP(W);
  const hs = order.map(im => Math.round(W / im.ratio));
  const xs = order.map((_, i) => MPV.pad + i * (W + MPV.gap));
  const ts = xs.map(x => x - MPV.pad);
  const last = ts[ts.length - 1];
  return { W, hs, xs, ts, top, endS: withPeek ? last + MPV.peek + MPV.gap - MPV.pad : last, peekX: MPV.pad + order.length * (W + MPV.gap) };
}
function placeEl(d, x, y, w, h) { Object.assign(d.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); }
function buildFeed(project, order) {
  const layer = document.createElement('div'); layer.className = 'layer';
  const np = PROJECTS.length > 1 ? PROJECTS[(project.index + 1) % PROJECTS.length] : null;
  const L = layoutFeed(order, !!np);
  const els = order.map((im, i) => {
    const d = document.createElement('div'); d.className = 'media';
    placeEl(d, L.xs[i], L.top, L.W, L.hs[i]);
    d.appendChild(mediaNode(im, L.W));   // tout le projet se charge : le geste suivant ne tombe jamais sur une image vide
    layer.appendChild(d); return d;
  });
  let peekEl = null;
  if (np) {
    const im = np.images[0];
    peekEl = document.createElement('div'); peekEl.className = 'media ppeek';
    placeEl(peekEl, L.peekX, L.top, L.W, Math.round(L.W / im.ratio));
    peekEl.appendChild(mediaNode(im, L.W, { lazy: true })); layer.appendChild(peekEl);
    peekEl.addEventListener('click', e => { e.stopPropagation(); if (pv && pv.end) goNext(); });
    hapticTap(peekEl, 'next', () => !!(pv && pv.end && !pvBusy));
  }
  pfeed.appendChild(layer);
  return { project, order, layer, els, peekEl, L, s: 0, v: 0, idx: 0, end: false };
}
function renderFeed(f = pv) {
  f.layer.style.transform = `translate3d(${-f.s}px, 0, 0)`;
  if (f !== pv) return;
  const ts = f.L.ts; let best = 0;
  ts.forEach((t, i) => { if (Math.abs(t - f.s) < Math.abs(ts[best] - f.s)) best = i; });
  f.idx = best;
  const end = f.peekEl && f.s > ts[ts.length - 1] + (f.L.endS - ts[ts.length - 1]) / 2;
  if (end !== f.end) { f.end = end; body.classList.toggle('pend', end); pnext.tabIndex = end ? 0 : -1; }
  pcount.textContent = `${f.idx + 1}/${ts.length}`;
}
const fs = { raf: 0, last: 0, target: 0 };
let endTimer = 0;
function feedToS(target, v0 = 0) {
  return new Promise(res => {
    fs.target = target; pv.v = v0; cancelAnimationFrame(fs.raf); clearTimeout(endTimer); fs.last = performance.now();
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
const feedTo = i => feedToS(pv.L.ts[Math.max(0, Math.min(pv.L.ts.length - 1, i))]);
const showEnd = () => { if (pv && pv.peekEl && !pv.end && !pvBusy) feedToS(pv.L.endS); };
function settled() {
  clearTimeout(endTimer);
  if (pv && body.dataset.view === 'project' && pv.idx === pv.L.ts.length - 1 && !pv.end && pv.peekEl) endTimer = setTimeout(showEnd, MPV.endDelay);
}
const nextProject = () => PROJECTS.length > 1 && pv ? PROJECTS[(pv.project.index + 1) % PROJECTS.length] : null;
function stepFeed(dir) {
  if (!pv || pvBusy || body.dataset.view !== 'project') return;
  if (proj.dataset.open === 'true') { setPanelOpen(false); return; }
  const last = pv.L.ts.length - 1;
  if (dir > 0 && pv.end) { goNext(); return; }
  if (dir > 0 && pv.idx === last) { if (pv.peekEl) haptic('swipe'); showEnd(); return; }
  if (dir < 0 && pv.end) { haptic('swipe'); feedTo(last); return; }
  const to = Math.max(0, Math.min(last, pv.idx + dir));
  haptic(to !== pv.idx ? 'swipe' : 'edge');
  feedTo(to);
}
// gestes : le carrousel suit le doigt à l'horizontale, puis une image par geste (ressort de base 300/34)
const pt = { x0: null, y0: 0, s0: 0, axis: null };

/* iPhone : cran pendant le glissé (expérimental, repris de la librairie ios-vibrator-pro-max du projet Danzo).
   Safari ne vibre que si le doigt bascule lui-même un interrupteur. Pendant un glissé dans le projet, un interrupteur
   invisible est posé sous le doigt ; quand le glissé passe le seuil qui change d'image, on le place en travers
   du trajet du doigt, qui le bascule : « tac ». Hors de ces instants, il est écarté du trajet (aucune bascule). */
const hd = IS_IOS ? (() => {
  const wrap = document.createElement('div'), clip = document.createElement('div'), sw = document.createElement('input');
  wrap.className = 'hdrag'; wrap.setAttribute('aria-hidden', 'true');
  sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.tabIndex = -1;
  sw.style.cssText = 'all:revert;position:absolute;width:100%;height:100%;top:50%;left:50%;transform:translate(-50%,-50%);touch-action:none;margin:0';
  clip.appendChild(sw); wrap.appendChild(clip); document.getElementById('main').appendChild(wrap);
  const st = { x0: 0, y0: 0, x: 0, y: 0, until: 0, flip: false, on: false, over: false };
  const rest = () => { clip.style.cssText = 'position:absolute;inset:0;overflow:hidden;opacity:0'; sw.checked = false; };
  const place = () => {
    const vib = performance.now() < st.until, s = 0.4, h = 31 * s, w = 70 * s;
    const ang = (Math.atan2(st.y - st.y0, st.x - st.x0) * 180 / Math.PI + 360) % 360;
    const left = (vib ? st.x0 : st.x) - w / 2, top = (vib ? st.y0 : st.y) - h / 2;
    clip.style.cssText = `position:absolute;overflow:hidden;opacity:0;left:0;top:0;width:${w}px;height:${h}px;`
      + `direction:${!vib || st.flip ? 'rtl' : 'ltr'};transform:translate(${left}px,${top}px) rotate(${ang}deg) translateX(${vib ? 0 : 50}px)`;
  };
  rest();
  sw.addEventListener('click', e => e.stopPropagation());
  wrap.addEventListener('touchstart', e => {
    const t = e.touches[0]; st.x0 = st.x = t.clientX; st.y0 = st.y = t.clientY; st.until = 0; st.over = false; st.on = hapticOn('drag');
    sw.disabled = !st.on;
  }, { passive: true });
  wrap.addEventListener('touchmove', e => {
    if (!st.on) return;
    const t = e.touches[0]; st.x = t.clientX; st.y = t.clientY; st.flip = !st.flip;
    // seuil qui change d'image franchi (dans un sens ou dans l'autre) : un cran
    const over = Math.abs(st.x - st.x0) >= MPV.swipe;
    if (over !== st.over) { st.over = over; st.until = performance.now() + HAPTIC.drag.ms; iosTapT = performance.now(); if (hapticLog) hapticLog('drag', 'ios'); }
    place();
  }, { passive: true });
  wrap.addEventListener('touchend', e => {
    const t = e.changedTouches[0], moved = Math.hypot(t.clientX - st.x0, t.clientY - st.y0) > 10;
    // tap sur l'aperçu du projet suivant (la couche le recouvre) : on le transmet
    let peek = false;
    if (!moved && pv && pv.end && pv.peekEl) { const b = pv.peekEl.getBoundingClientRect(); peek = t.clientX >= b.left && t.clientX <= b.right && t.clientY >= b.top && t.clientY <= b.bottom; }
    if (peek) goNext();
    // simple tap ailleurs : pas de « tac » (l'interrupteur est désactivé le temps du clic)
    else if (!moved) { sw.disabled = true; setTimeout(() => { sw.disabled = false; }); }
    rest(); requestAnimationFrame(rest);
  }, { passive: true });
  wrap.addEventListener('touchcancel', rest, { passive: true });
  return { wrap, sw };
})() : null;

addEventListener('touchstart', e => {
  if (!inProject() || pvBusy || e.target.closest('.proj, .pnav')) return;
  cancelAnimationFrame(fs.raf); fs.raf = 0; clearTimeout(endTimer);
  pt.x0 = e.touches[0].clientX; pt.y0 = e.touches[0].clientY; pt.s0 = pv.s; pt.axis = null;
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!inProject()) return;
  // la page derrière ne bouge jamais (sur l'interrupteur iPhone, Safari bloque déjà le scroll, et le laisser suivre le doigt)
  if (!hd || e.target !== hd.sw) e.preventDefault();
  if (pt.x0 === null || pvBusy || proj.dataset.open === 'true') return;
  const dx = pt.x0 - e.touches[0].clientX, dy = pt.y0 - e.touches[0].clientY;
  if (!pt.axis && Math.hypot(dx, dy) > 6) pt.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
  if (pt.axis !== 'x') return;
  pv.s = Math.max(0, Math.min(pv.L.endS, pt.s0 + dx));
  renderFeed();
}, { passive: false });
addEventListener('touchend', e => {
  if (!inProject() || pt.x0 === null) return;
  const dx = pt.x0 - e.changedTouches[0].clientX, axis = pt.axis; pt.x0 = null;
  if (pvBusy) return;
  const wasEnd = pt.s0 > pv.L.ts[pv.L.ts.length - 1] + 1;
  const from = wasEnd ? -1 : pv.L.ts.indexOf(pv.L.ts.reduce((a, b) => Math.abs(b - pt.s0) < Math.abs(a - pt.s0) ? b : a));
  if (axis !== 'x' || Math.abs(dx) < MPV.swipe) { feedToS(pt.s0); return; }
  if (proj.dataset.open === 'true') { setPanelOpen(false); return; }
  const last = pv.L.ts.length - 1;
  if (wasEnd) { if (dx > 0) goNext(); else { haptic('swipe'); feedTo(last); } return; }
  if (dx > 0 && from === last) { if (pv.peekEl) { haptic('swipe'); feedToS(pv.L.endS); } else { haptic('edge'); feedTo(last); } return; }
  const to = Math.max(0, Math.min(last, from + (dx > 0 ? 1 : -1)));
  haptic(to !== from ? 'swipe' : 'edge');
  feedTo(to);
}, { passive: true });
// molette / pad (aperçu sur ordi) : un cran par geste
let pwIdle = 0, pwArmed = true;
addEventListener('wheel', e => {
  if (!inProject()) return;
  e.preventDefault();
  clearTimeout(pwIdle); pwIdle = setTimeout(() => { pwArmed = true; }, 180);
  const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  if (pwArmed && Math.abs(d) > 4) { pwArmed = false; stepFeed(d > 0 ? 1 : -1); }
}, { passive: false });
addEventListener('keydown', e => {
  if (!inProject()) return;
  if (e.key === 'Escape') requestClose();
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); stepFeed(1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); stepFeed(-1); }
});

/* Transitions : l'image grandit (ou revient) avec le ressort signature 445/40 ;
   les voisines du feed vertical s'écartent vers le haut et le bas, hors écran,
   pendant qu'un fond blanc se pose : rien du feed ne reste visible derrière le projet */
const pback = document.createElement('div'); pback.className = 'pback'; pfeed.appendChild(pback);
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
  const L = pv.L, el = pv.els[idx], cr = it.el.getBoundingClientRect();
  const from = { x: cr.left + pv.s, y: cr.top, w: cr.width, h: cr.height };
  const to = { x: L.xs[idx], y: L.top, w: L.W, h: L.hs[idx] };
  const nb = neighbours(it);
  const sUp = Math.max(innerHeight / 2, cr.top + 4), sDn = Math.max(innerHeight / 2, innerHeight - cr.bottom + 4);
  const others = [...pv.els, pv.peekEl].filter(d => d && d !== el);
  others.forEach(d => { d.style.transition = 'none'; d.style.opacity = 0; }); el.style.zIndex = 2;
  await springRun(MOTION.sigK, MOTION.sigC, x => {
    const k = dir > 0 ? x : 1 - x;
    placeEl(el, lerp(from.x, to.x, k), lerp(from.y, to.y, k), lerp(from.w, to.w, k), lerp(from.h, to.h, k));
    pback.style.opacity = Math.max(0, Math.min(1, k));
    nb.forEach(({ it: n, s }) => n.el.style.transform = `translate3d(0,${(s < 0 ? -sUp : sDn) * Math.max(0, k)}px,0)`);
  }, { instant });
  el.style.zIndex = '';
  if (dir > 0) others.forEach(d => { d.style.transition = ''; d.style.opacity = ''; });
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
  body.dataset.view = 'to-project';   // pas de verrou overflow : les gestes sont bloqués par touchmove, la page garde sa hauteur (Safari ne bouge pas ses barres)
  it.el.style.visibility = 'hidden';
  if (!pushed && location.hash !== '#' + project.slug) { history.pushState({ p: project.slug }, '', '#' + project.slug); pushed = true; }
  setTimeout(() => panelLines(true, true), instant || reduce ? 0 : 150);
  await animateOpenClose(it, +1, { instant });
  body.dataset.view = 'project'; pvBusy = false; settled(); projectA11y(true);
}
async function closeProject() {
  if (pvBusy || !pv) return;
  pvBusy = true; cancelAnimationFrame(fs.raf); clearTimeout(endTimer); clearTimeout(pIntro);
  if (pv.end) { pv.s = pv.L.ts[pv.L.ts.length - 1]; }
  const idx = pv.idx, id = pv.order[idx].id;
  let it = pv.from;
  if (!it || it.data.id !== id) {
    // la même image dans le feed, au plus près d'où l'on vient ; le feed se recale derrière le fond blanc
    // pour qu'elle soit au même endroit que l'image d'origine (pas de saut visible)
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
  // les voisines qui vont réapparaître sont chargées avant que le fond blanc ne parte
  const nb = neighbours(it).filter(n => n.r.bottom > -40 && n.r.top < innerHeight + 40);
  nb.forEach(n => n.it.el.querySelectorAll('img').forEach(im => { im.loading = 'eager'; }));
  await Promise.all(nb.map(n => loaded(n.it.el.querySelector('img, video'), 900)));
  body.dataset.view = 'from-project'; body.dataset.pdesc = 'closed'; body.classList.remove('pend');
  panelLines(false, true);
  await animateOpenClose(it, -1, { idx });
  items.forEach(n => n.el.style.transform = '');
  it.el.style.visibility = '';
  pv.layer.remove(); pv = null; pback.style.opacity = 0;
  body.dataset.view = 'feed'; pvBusy = false; projectA11y(false);
}
function requestClose() {
  if (!pv || pvBusy) return;
  if (pushed) history.back(); else { history.replaceState(null, '', location.pathname + location.search); closeProject(); }
}
addEventListener('popstate', () => { pushed = false; if (pv && !location.hash) closeProject(); });
// projet suivant : son image, qui dépasse à droite, vient prendre la place et chasse l'ancien projet par la gauche
async function goNext() {
  const np = nextProject();
  if (!np || pvBusy || !pv || !pv.peekEl) return;
  pvBusy = true; cancelAnimationFrame(fs.raf); clearTimeout(endTimer); haptic('next');
  const old = pv, s0 = old.s, s1 = old.L.peekX - MPV.pad;
  const nv = buildFeed(np, np.images.slice()); nv.from = null; nv.origin = old.origin;
  seedFrom(nv.els[0], old.peekEl);
  nv.layer.style.visibility = 'hidden';
  body.classList.remove('pend'); body.classList.add('pswap'); pnext.tabIndex = -1;
  history.replaceState({ p: np.slug }, '', '#' + np.slug);
  const out = panelLines(false, true);
  const run = springRun(MOTION.sigK, MOTION.sigC, k => { old.s = lerp(s0, s1, k); renderFeed(old); });
  await out;
  buildPanel(np); panelLines(true, true);
  await run;
  pv = nv; renderFeed(); nv.layer.style.visibility = ''; old.layer.remove();
  body.classList.remove('pswap');
  pvBusy = false; settled();
}
pclose.addEventListener('click', e => { e.stopPropagation(); if (pv && !pvBusy) haptic('close'); requestClose(); });
pnext.addEventListener('click', e => { e.stopPropagation(); goNext(); });
hapticTap(pclose, 'close', () => !!(pv && !pvBusy)); hapticTap(pnext, 'next', () => !!(pv && pv.end && !pvBusy));
addEventListener('resize', () => {
  if (!pv || pvBusy) return;
  const end = pv.end;
  pv.L = layoutFeed(pv.order, !!pv.peekEl);
  pv.els.forEach((d, i) => placeEl(d, pv.L.xs[i], pv.L.top, pv.L.W, pv.L.hs[i]));
  if (pv.peekEl) placeEl(pv.peekEl, pv.L.peekX, pv.L.top, pv.L.W, Math.round(pv.L.W / nextProject().images[0].ratio));
  pv.s = end ? pv.L.endS : pv.L.ts[pv.idx]; renderFeed();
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
