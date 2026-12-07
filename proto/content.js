/* Lit le contenu édité dans Pages CMS (content/*.json) et remplace les données du proto.
   Sans accès aux fichiers (ouverture locale), le proto garde data.js et le texte écrit en dur. */
(function () {
  function get(url) {
    try { const x = new XMLHttpRequest(); x.open('GET', url, false); x.send(); if (x.status === 200 || (x.status === 0 && x.responseText)) return JSON.parse(x.responseText); } catch (e) {}
    return null;
  }
  // dans le dépôt, le proto est dans /proto et le contenu à la racine ; dans l'artifact, tout est au même niveau
  // prévisualisation (raw.githack) : le service garde longtemps les fichiers en cache, donc le contenu
  // est relu directement sur GitHub à chaque chargement, pour voir tout de suite ce qui est enregistré dans Pages CMS
  const RAW = 'https://raw.githubusercontent.com/x333Paul/333Paul-Website/claude/project-thread-te81xy/';
  const bust = '?t=' + Date.now();
  let base, projects = null, infos;
  if (/githack\.com$/.test(location.hostname)) { base = RAW; projects = get(RAW + 'content/projects.json' + bust); }
  if (!projects) { base = '../'; projects = get('../content/projects.json'); }
  if (!projects) { base = ''; projects = get('content/projects.json'); }
  infos = get(base + 'content/infos.json' + (base === RAW ? bust : ''));
  const resolve = p => {
    if (!p || /^https?:/.test(p)) return p;
    p = p.replace(/^\//, '');
    if (base) return base + p;
    return p.replace(/^Assets\//, 'assets/');      // artifact : copies allégées des images
  };

  if (projects && Array.isArray(projects.projects)) {
    const list = [];
    projects.projects.filter(pr => pr.visible !== false).forEach(pr => (pr.images || []).forEach((im, k) => {
      if (!im || !im.image) return;
      list.push({ id: (pr.title + '-' + k), title: (im.title && im.title.trim()) || pr.title, src: resolve(im.image), ratio: im.orientation === 'paysage' ? 1.5 : 0.75 });
    }));
    if (list.length) IMAGES = list;
  }

  if (infos) {
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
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
})();
