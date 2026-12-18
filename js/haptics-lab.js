/* 333paul.com — panneau de test des retours haptiques (phase de test, invisible pour les visiteurs)
   Ouvrir : 333paul.com/?haptics (le panneau reste ensuite dans ce navigateur) · le retirer : bouton « Quitter ».
   Les réglages sont gardés dans ce navigateur (localStorage « haptics ») ; « Copier » les met dans le presse-papier
   pour les envoyer et les figer dans HAPTIC_DEFAULTS (js/shared.js). */
(function () {
  if (/[?&]haptics=off\b/.test(location.search)) { localStorage.removeItem('haptics-lab'); return; }
  localStorage.setItem('haptics-lab', '1');

  const NAMES = {
    scroll: 'Scroll : image qui passe', snap: 'Scroll : aimant qui cale', open: 'Ouverture projet',
    swipe: 'Projet : image suivante', edge: 'Projet : bout atteint', next: 'Projet suivant',
    close: 'Fermeture ×', info: '+ / −', email: 'Email copié',
    grant: 'iPhone : fenêtre après le geste (ms)', drag: 'iPhone : cran pendant le glissé (ms)',
  };
  const device = IS_IOS ? 'iPhone : taps à coup sûr. Le reste (scroll, image suivante…) seulement juste après le geste du doigt, si ton iOS le permet (« fenêtre après le geste »). Une seule intensité : un motif 8,60,14 = deux tac.'
    : navigator.vibrate ? 'Android : tout est actif, durées en ms (motif : 8,60,14 = vibre, pause, vibre).'
    : 'Pas de vibration possible sur cet appareil (ordinateur, trackpad compris). Le journal montre ce qui partirait.';

  const save = () => localStorage.setItem('haptics', JSON.stringify(HAPTIC));
  const fmt = ms => Array.isArray(ms) ? ms.join(',') : String(ms);
  const parse = v => { const a = String(v).split(/[^0-9]+/).filter(Boolean).map(Number).map(n => Math.min(n, 400)); return a.length > 1 ? a : (a[0] || 0); };

  const css = document.createElement('style');
  css.textContent = `
  .hlab { position: fixed; z-index: 1000; right: 10px; bottom: calc(env(safe-area-inset-bottom, 0px) + 10px);
    font: 500 11px/1.3 "AvantGarde", "Helvetica Neue", Arial, sans-serif; color: #333;
    background: rgba(255,255,255,.96); border-radius: 12px; box-shadow: 0 2px 16px rgba(0,0,0,.14);
    width: min(320px, calc(100vw - 20px)); max-height: 55dvh; overflow: auto; overscroll-behavior: contain;
    -webkit-user-select: none; user-select: none; touch-action: pan-y; }
  .hlab.min { width: auto; }
  .hlab.min .hb { display: none; }
  .hlab .hh { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 10px 12px; cursor: pointer; }
  .hlab .hb { padding: 0 12px 12px; }
  .hlab .dev { color: #999; margin-bottom: 8px; }
  .hlab .row { display: grid; grid-template-columns: auto 1fr 58px 44px; gap: 8px; align-items: center; padding: 5px 0; border-top: 1px solid #eee; }
  .hlab input[type=text] { font: inherit; width: 100%; padding: 4px 6px; border: 1px solid #ddd; border-radius: 6px; background: #fff; color: #333; }
  .hlab button { font: inherit; color: #333; background: #f2f2f2; border: 0; border-radius: 6px; padding: 6px 8px; cursor: pointer; position: relative; }
  .hlab .sec { margin-top: 12px; padding-bottom: 4px; }
  .hlab .tune { grid-template-columns: 1fr 58px; }
  .hlab .acts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
  .hlab .log { color: #999; margin-top: 8px; min-height: 1.3em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hlab .log b { color: #333; font-weight: 500; }
  .hlab .dot { width: 8px; height: 8px; border-radius: 50%; background: #ddd; transition: background 200ms; flex: none; }
  .hlab .dot.hit { background: #333; transition: none; }`;
  document.head.appendChild(css);

  const box = document.createElement('div');
  box.className = 'hlab' + (localStorage.getItem('haptics-lab-open') ? '' : ' min');   // replié par défaut : il ne cache pas le site
  box.innerHTML = `<div class="hh"><span>Haptique · test</span><label><input type="checkbox" id="hlabOn"> actif</label><span class="dot" id="hlabDot"></span></div>
    <div class="hb"><p class="dev">${device}</p><div id="hlabRows"></div><p class="sec">Aimant (accueil mobile)</p><div id="hlabTune"></div>
    <div class="acts"><button id="hlabCopy">Copier les réglages</button><button id="hlabReset">Réinitialiser</button><button id="hlabQuit">Quitter le test</button></div>
    <p class="log" id="hlabLog">Journal : rien pour l'instant.</p></div>`;
  document.body.appendChild(box);
  // le panneau ne parle pas au site (pas de fermeture de description, pas de geste de projet…)
  ['click', 'touchstart', 'touchend', 'touchmove', 'wheel', 'keydown'].forEach(t => box.addEventListener(t, e => e.stopPropagation(), { passive: true }));

  const $ = id => document.getElementById(id);
  const master = $('hlabOn'); master.checked = HAPTIC.on;
  master.addEventListener('change', () => { HAPTIC.on = master.checked; save(); });
  box.querySelector('.hh').addEventListener('click', e => {
    if (e.target.closest('label')) return;
    box.classList.toggle('min'); localStorage[box.classList.contains('min') ? 'removeItem' : 'setItem']('haptics-lab-open', '1');
  });

  function rows() {
    $('hlabRows').innerHTML = Object.keys(NAMES).filter(k => IS_IOS || (k !== 'grant' && k !== 'drag')).map(k => `<div class="row" data-k="${k}">
      <input type="checkbox"${HAPTIC[k].on ? ' checked' : ''}><span>${NAMES[k]}</span>
      <input type="text" inputmode="numeric" value="${fmt(HAPTIC[k].ms)}">${k === 'grant' || k === 'drag' ? '<span></span>' : '<button>Test</button>'}</div>`).join('');
    $('hlabRows').querySelectorAll('.row').forEach(r => {
      const k = r.dataset.k, [cb, ms] = r.querySelectorAll('input'), bt = r.querySelector('button');
      cb.addEventListener('change', () => { HAPTIC[k].on = cb.checked; save(); });
      ms.addEventListener('change', () => { HAPTIC[k].ms = k === 'grant' || k === 'drag' ? Math.min(3000, parseInt(ms.value, 10) || 0) : parse(ms.value); ms.value = fmt(HAPTIC[k].ms); save(); });
      if (!bt) return;
      bt.addEventListener('click', () => haptic(k));
      hapticTap(bt, k);   // iPhone : le tap sur Test vibre à coup sûr (un seul tac)
    });
  }
  rows();

  const TNAMES = { magZone: 'Zone de capture (% de l’image)', magSpeed: 'Reprend l’élan sous (px/ms, 0 = à l’arrêt)',
    magDelay: 'Sinon, après (ms sans scroll)', magK: 'Ressort : raideur', magC: 'Ressort : amortissement' };
  const saveTune = () => localStorage.setItem('tune', JSON.stringify(TUNE));
  function tuneRows() {
    $('hlabTune').innerHTML = Object.keys(TNAMES).map(k => `<div class="row tune" data-k="${k}"><span>${TNAMES[k]}</span><input type="text" inputmode="decimal" value="${TUNE[k]}"></div>`).join('');
    $('hlabTune').querySelectorAll('.row').forEach(r => {
      const k = r.dataset.k, inp = r.querySelector('input');
      inp.addEventListener('change', () => { const v = parseFloat(String(inp.value).replace(',', '.')); if (isFinite(v) && v >= 0) TUNE[k] = v; inp.value = TUNE[k]; saveTune(); });
    });
  }
  tuneRows();

  $('hlabCopy').addEventListener('click', () => {
    const txt = JSON.stringify({ haptics: HAPTIC, aimant: TUNE });
    try { navigator.clipboard.writeText(txt).then(() => note('Réglages copiés.'), () => prompt('Réglages :', txt)); } catch { prompt('Réglages :', txt); }
  });
  $('hlabReset').addEventListener('click', () => {
    localStorage.removeItem('haptics'); localStorage.removeItem('tune');
    Object.keys(HAPTIC_DEFAULTS).forEach(k => { HAPTIC[k] = JSON.parse(JSON.stringify(HAPTIC_DEFAULTS[k])); });
    Object.assign(TUNE, TUNE_DEFAULTS);
    master.checked = HAPTIC.on; rows(); tuneRows(); note('Réglages d\u2019origine.');
  });
  $('hlabQuit').addEventListener('click', () => { localStorage.removeItem('haptics-lab'); box.remove(); css.remove(); hapticLog = null; });

  const log = $('hlabLog'), dot = $('hlabDot');
  function note(t) { log.textContent = t; }
  let dotT = 0;
  hapticLog = (kind, how) => {
    log.innerHTML = `<b>${NAMES[kind] || kind}</b> · ${how === 'ios' ? 'tap sur interrupteur (iPhone)' : how === 'grant' ? 'fenêtre après le geste (iPhone)' : how === 'none' ? 'rien' : 'vibrate ' + fmt(HAPTIC[kind].ms)} · ${new Date().toLocaleTimeString()}`;
    if (how !== 'none') dot.classList.add('hit'); clearTimeout(dotT); dotT = setTimeout(() => dot.classList.remove('hit'), 120);
  };
})();
