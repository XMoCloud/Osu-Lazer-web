/* Skin listing overlay: browse the bundled o!rdr catalogue, preview, download,
 * and switch skins. Mirrors the beatmap listing (beatmap-listing.js). */
(() => {
  const root = document.getElementById('skinBrowser');
  if (!root) return;
  const results = document.getElementById('skinResults');
  const input = document.getElementById('skinSearch');
  const message = document.getElementById('skinMessage');
  const more = document.getElementById('skinMore');
  const lightbox = document.getElementById('skinLightbox');
  const PAGE = 24;
  const states = new Map();
  let filter = 'all', sort = 'popular', shown = 0, matches = [], catalog = null, debounce, focusBefore;

  const el = (tag, name, text) => { const node = document.createElement(tag); if (name) node.className = name; if (text != null) node.textContent = text; return node; };
  const activeId = () => window.osuSettings.value.skinId;
  const author = name => name && !/^unknown$/i.test(String(name).trim()) ? String(name).trim() : '';
  const compact = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);

  const sorters = {
    popular: (a, b) => (b.u || 0) - (a.u || 0),
    name: (a, b) => a.n.localeCompare(b.n),
    author: (a, b) => a.a.localeCompare(b.a) || a.n.localeCompare(b.n),
    newest: (a, b) => (b.i || 0) - (a.i || 0)
  };

  async function entries() {
    catalog ||= await window.osuSkins.catalog();
    const installed = await window.osuSkins.list();
    // Imported .osk files are not in the catalogue; list them with the installed ones.
    const local = installed.filter(skin => skin.source === 'local').map(skin => ({ id: skin.id, n: skin.name, a: skin.author || 'Imported', u: 0, i: skin.installedAt, local: true }));
    const all = catalog.concat(local);
    return filter === 'installed' ? all.filter(entry => window.osuSkins.isInstalled(entry.id)) : all;
  }

  function actionLabel(entry, state) {
    if (state && ['queued', 'downloading', 'importing'].includes(state.state)) {
      if (state.state === 'importing') return 'Saving…';
      return state.fraction != null ? `${Math.round(state.fraction * 100)}% · Cancel` : 'Cancel';
    }
    if (activeId() === entry.id) return 'In use';
    if (window.osuSkins.isInstalled(entry.id)) return 'Use';
    return state?.state === 'error' ? 'Retry' : '↓ Download';
  }

  function updateCard(id, state = states.get(id)) {
    const node = results.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (!node) return;
    const entry = node._entry;
    const busy = !!state && ['queued', 'downloading', 'importing'].includes(state.state);
    const installed = window.osuSkins.isInstalled(id), active = activeId() === id;
    node.classList.toggle('busy', busy);
    node.classList.toggle('installed', installed && !busy);
    node.classList.toggle('active', active);
    node.querySelector('.skinBadge').hidden = !active;
    const button = node.querySelector('.skinAction');
    button.textContent = actionLabel(entry, state);
    button.disabled = state?.state === 'importing';
    button.setAttribute('aria-label', `${button.textContent}: ${entry.n}`);
    const progress = node.querySelector('progress');
    progress.hidden = !busy;
    if (state?.fraction != null) progress.value = state.fraction; else progress.removeAttribute('value');
  }

  function card(entry) {
    const node = el('article', 'skinCard');
    node.dataset.id = entry.id; node._entry = entry;
    const thumb = el('button', 'skinThumb'); thumb.type = 'button'; thumb.setAttribute('aria-label', 'View a larger preview of ' + entry.n);
    const image = el('img'); image.alt = ''; image.loading = 'lazy'; image.decoding = 'async';
    if (entry.local) { thumb.disabled = true; thumb.style.background = `linear-gradient(135deg, hsl(${[...entry.n].reduce((h, c) => h + c.charCodeAt(0), 0) % 360} 45% 35%), #111)`; }
    else { image.src = window.osuSkins.preview(entry, 'grid'); image.onerror = () => { image.remove(); }; thumb.append(image); thumb.onclick = () => openLightbox(entry); }
    const info = el('div', 'skinInfo');
    const text = el('div', 'skinText');
    const name = el('h2', 'skinName', entry.n); name.title = entry.n;
    text.append(name, el('div', 'skinAuthor', author(entry.a) ? 'by ' + author(entry.a) : ' '), el('div', 'skinUses', entry.local ? 'Imported from a file' : `${compact(entry.u || 0)} plays on o!rdr`));
    const action = el('button', 'skinAction'); action.type = 'button';
    action.onclick = () => act(entry);
    info.append(text, action);
    const progress = el('progress'); progress.max = 1; progress.hidden = true;
    const badge = el('span', 'skinBadge', 'IN USE'); badge.hidden = true;
    node.append(thumb, info, progress, badge);
    return node;
  }

  async function act(entry) {
    const id = entry.id;
    if (window.osuSkins.isActive(id)) { window.osuSkins.cancel(id); return; }
    if (activeId() === id) return;
    if (window.osuSkins.isInstalled(id)) { await window.osuSkins.use(id); window.osuToast?.(`${entry.n} is now your skin.`); refreshCards(); return; }
    try { await window.osuSkins.install(entry); }
    catch (error) { if (error.name !== 'AbortError') window.osuToast?.(error.message + ' You can retry the download.', true); }
  }

  function refreshCards() { for (const node of results.children) updateCard(node.dataset.id); }

  function renderMore() {
    const slice = matches.slice(shown, shown + PAGE);
    const fragment = document.createDocumentFragment();
    for (const entry of slice) fragment.append(card(entry));
    results.append(fragment);
    for (const entry of slice) updateCard(entry.id);
    shown += slice.length;
    more.hidden = shown >= matches.length;
  }

  async function render() {
    try {
      message.textContent = catalog ? '' : 'Loading skins…';
      const list = await entries();
      const query = input.value.trim().toLowerCase();
      matches = list.filter(entry => !query || entry.n.toLowerCase().includes(query) || entry.a.toLowerCase().includes(query) || entry.k?.toLowerCase().includes(query)).sort(sorters[sort]);
      results.replaceChildren(); shown = 0;
      message.textContent = matches.length ? '' : filter === 'installed' ? 'No skins installed yet. Download one, or import an .osk file from Settings.' : 'No skins match your search.';
      renderMore();
    } catch (error) { message.textContent = error.message; more.hidden = true; }
  }

  function openLightbox(entry) {
    const img = lightbox.querySelector('img');
    img.src = window.osuSkins.preview(entry, 'high'); img.alt = 'In-game preview of ' + entry.n;
    lightbox.hidden = false;
    lightbox.querySelector('button').focus({ preventScroll: true });
  }
  function closeLightbox() { lightbox.hidden = true; lightbox.querySelector('img').removeAttribute('src'); }
  lightbox.onclick = closeLightbox;

  function open() {
    if (root.classList.contains('open')) return;
    window.osuBrowse?.close?.();
    focusBefore = document.activeElement;
    root.hidden = false;
    document.body.classList.add('skins-open');
    document.getElementById('main').inert = true;
    requestAnimationFrame(() => root.classList.add('open'));
    input.focus({ preventScroll: true });
    render();
  }
  function close() {
    if (root.hidden) return;
    clearTimeout(debounce); closeLightbox();
    root.classList.remove('open');
    document.body.classList.remove('skins-open');
    document.getElementById('main').inert = false;
    // ui/fx.js runs the wave pop-out and hides the overlay; this is only a fallback.
    setTimeout(() => { if (!root.classList.contains('open')) root.hidden = true; }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700);
    focusBefore?.focus?.({ preventScroll: true });
  }

  document.getElementById('skinBrowseClose').onclick = close;
  root.querySelector('[data-close-skins]').onclick = close;
  document.getElementById('skinSearchForm').onsubmit = event => { event.preventDefault(); clearTimeout(debounce); render(); };
  input.oninput = () => { clearTimeout(debounce); debounce = setTimeout(render, 200); };
  document.getElementById('skinFilters').onclick = event => {
    const button = event.target.closest('[data-filter]'); if (!button) return;
    filter = button.dataset.filter;
    root.querySelectorAll('[data-filter]').forEach(node => node.classList.toggle('active', node === button));
    render();
  };
  document.getElementById('skinSort').onclick = event => {
    const button = event.target.closest('[data-sort]'); if (!button) return;
    sort = button.dataset.sort;
    root.querySelectorAll('#skinSort [data-sort]').forEach(node => node.classList.toggle('active', node === button));
    render();
  };
  more.onclick = renderMore;
  // Keep loading as the list scrolls (cheap: one observer on the button).
  new IntersectionObserver(items => { if (items.some(item => item.isIntersecting) && !more.hidden && root.classList.contains('open')) renderMore(); }, { root: root.querySelector('.browseScroll'), rootMargin: '400px' }).observe(more);
  document.addEventListener('osu:download-progress', event => {
    if (event.detail.kind !== 'skin') return;
    states.set(event.detail.id, event.detail);
    updateCard(event.detail.id);
  });
  document.addEventListener('osu:skins-changed', refreshCards);
  document.addEventListener('keydown', event => {
    if (!root.classList.contains('open')) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); if (!lightbox.hidden) closeLightbox(); else close(); return; }
    if (event.key === 'Tab') {
      const scope = lightbox.hidden ? root : lightbox;
      const nodes = [...scope.querySelectorAll('button:not([disabled]),input,a[href]')].filter(node => !node.hidden && node.getClientRects().length);
      if (!nodes.length) return;
      if (event.shiftKey && document.activeElement === nodes[0]) { event.preventDefault(); nodes.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === nodes.at(-1)) { event.preventDefault(); nodes[0].focus(); }
    }
  }, true);
  document.getElementById('toolbarSkins')?.addEventListener('click', open);
  window.osuSkinBrowser = { open, close };
})();
