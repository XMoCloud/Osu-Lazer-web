/* Skins library: the o!rdr catalogue snapshot, partial .osk downloads, local
 * .osk import, storage and the active skin. No account or API secret.
 * The catalogue's own API only allows its site through CORS, so a one-off
 * snapshot (tools/fetch-skins.mjs -> data/skins.json) ships with the game;
 * the .osk files and previews themselves are served with CORS enabled. */
(() => {
  'use strict';
  const DL = 'https://dl.issou.best/ordr';
  const active = new Map();
  let queue = Promise.resolve();
  let catalogPromise = null;
  let installed = null; // Map id -> metadata

  const oskUrl = entry => entry.x || `${DL}/skins/${encodeURIComponent(entry.k)}.osk`;
  // Previews are stored under the .osk file name, which differs from the key for a few skins.
  const fileKey = entry => entry.x ? decodeURIComponent(entry.x.split('/').pop().replace(/\.osk$/i, '')) : entry.k;
  const preview = (entry, kind = 'grid') => `${DL}/skinpreview/${encodeURIComponent(fileKey(entry))}/${kind === 'high' ? 'high-res' : kind === 'low' ? 'low-res' : 'grid'}.webp`;
  const idFor = entry => 'ordr:' + entry.k;
  const HUD_VERSION = 1;

  function catalog() {
    return catalogPromise ||= fetch('data/skins.json').then(response => {
      if (!response.ok) throw new Error('The skin list could not be loaded.');
      return response.json();
    }).then(list => list.map(entry => ({ ...entry, id: idFor(entry) }))).catch(error => { catalogPromise = null; throw error; });
  }

  async function list() {
    if (!installed) installed = new Map((await window.osuMapStore.getAllSkins()).map(skin => [skin.id, skin]));
    return [...installed.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }
  const isInstalled = id => !!installed?.has(id);

  /* Archives often wrap everything in one top folder; strip it so paths match skin.ini's. */
  function normalise(files) {
    const paths = [...files.keys()].map(path => path.replace(/\\/g, '/'));
    const ini = paths.find(path => path.toLowerCase().endsWith('skin.ini'));
    const folder = ini && ini.includes('/') ? ini.slice(0, ini.lastIndexOf('/') + 1) : '';
    const out = {};
    let size = 0;
    for (const [path, blob] of files) {
      const clean = path.replace(/\\/g, '/');
      if (folder && !clean.startsWith(folder)) continue;
      out[clean.slice(folder.length).toLowerCase()] = blob;
      size += blob.size;
    }
    return { files: out, size };
  }

  async function save(record) {
    await window.osuMapStore.saveSkin(record);
    const { files, ...meta } = record;
    (installed ||= new Map()).set(record.id, meta);
    document.dispatchEvent(new CustomEvent('osu:skins-changed'));
    return meta;
  }

  function notify(id, name, progress, background = false) {
    document.dispatchEvent(new CustomEvent('osu:download-progress', { detail: { id, kind: 'skin', name, background, ...progress } }));
  }

  /* Download only the gameplay textures, skin.ini and hitsounds of an .osk. */
  function install(entry, { background = false } = {}) {
    const id = idFor(entry);
    if (active.has(id)) return active.get(id).promise;
    const controller = new AbortController();
    const promise = queue.catch(() => {}).then(async () => {
      if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      await list();
      if (installed.get(id)?.hud >= HUD_VERSION) return installed.get(id);
      notify(id, entry.n, { state: 'downloading', loaded: 0, total: 0 }, background);
      const raw = await window.zip.extract.remote(oskUrl(entry), window.osuSkin.isSkinFile, {
        signal: controller.signal,
        onProgress: progress => notify(id, entry.n, { state: 'downloading', ...progress }, background)
      });
      if (controller.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      notify(id, entry.n, { state: 'importing' }, background);
      const { files, size } = normalise(raw);
      if (!Object.keys(files).some(path => /\.png$/.test(path))) throw new Error('This skin has no osu!standard gameplay textures.');
      const meta = await save({ id, name: entry.n, author: entry.a, source: 'ordr', key: entry.k, hud: HUD_VERSION, installedAt: Date.now(), size, files });
      notify(id, entry.n, { state: 'installed' }, background);
      return meta;
    }).catch(error => {
      notify(id, entry.n, { state: error.name === 'AbortError' ? 'cancelled' : 'error', message: error.message }, background);
      throw error;
    }).finally(() => active.delete(id));
    active.set(id, { promise, controller });
    queue = promise;
    notify(id, entry.n, { state: 'queued' }, background);
    return promise;
  }

  /* Import a local .osk (or .zip) file. */
  async function importFile(file) {
    const raw = await window.zip.extract.local(file, window.osuSkin.isSkinFile);
    const { files, size } = normalise(raw);
    if (!Object.keys(files).some(path => /\.png$/.test(path))) throw new Error('No osu!standard skin textures were found in this file.');
    const iniBlob = files['skin.ini'];
    const ini = window.osuSkin.parseIni(iniBlob ? await window.osuSkin.readText(iniBlob) : '');
    const name = ini.name || file.name.replace(/\.(osk|zip)$/i, '') || 'Imported skin';
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'skin';
    return save({ id: `local:${slug}-${Date.now().toString(36)}`, name, author: ini.author || '', source: 'local', hud: HUD_VERSION, installedAt: Date.now(), size, files });
  }

  async function remove(id) {
    if (id === DEFAULT_ID) throw new Error('The default skin cannot be deleted.');
    await window.osuMapStore.deleteSkin(id);
    installed?.delete(id);
    if (window.osuSettings.value.skinId === id) await use(DEFAULT_ID);
    document.dispatchEvent(new CustomEvent('osu:skins-changed'));
  }

  async function use(id) {
    window.osuSettings.update({ skinId: id || 'default' });
    const skin = await window.osuSkin.ensure();
    document.dispatchEvent(new CustomEvent('osu:skins-changed'));
    upgradeActive().catch(() => {});
    return skin;
  }

  /* The default skin is FREEDOM DiVE (BTMC), fetched from o!rdr on first visit (the
   * catalogue's own files are not redistributed). Until it arrives, or if the active
   * skin is missing, gameplay falls back silently to the built-in textures. */
  const DEFAULT_KEY = 'FreedomDiveBTMC', DEFAULT_ID = 'ordr:' + DEFAULT_KEY;
  async function ensureDefault() {
    await list();
    const active = window.osuSettings.value.skinId;
    if (active !== DEFAULT_ID && installed.has(active)) return upgradeActive();
    if (active !== DEFAULT_ID) window.osuSettings.update({ skinId: DEFAULT_ID });
    if (!installed.has(DEFAULT_ID)) {
      const entry = (await catalog()).find(item => item.k === DEFAULT_KEY);
      if (entry) await install(entry, { background: true });
    }
    await window.osuSkin.ensure();
    document.dispatchEvent(new CustomEvent('osu:skins-changed'));
    await upgradeActive();
  }
  async function upgradeActive() {
    const meta = installed.get(window.osuSettings.value.skinId);
    if (!meta || meta.source !== 'ordr' || meta.hud >= HUD_VERSION) return;
    const entry = (await catalog()).find(item => item.k === meta.key);
    if (!entry) return;
    await install(entry, { background: true });
    if (window.osuSettings.value.skinId === meta.id) await reloadWhenIdle();
  }
  function reloadWhenIdle() {
    if (!window.osuApp?.busy) return window.osuSkin.reload();
    return new Promise(resolve => document.addEventListener('osu:scene-changed', function wait(event) {
      if (event.detail.scene !== 'menu') return;
      document.removeEventListener('osu:scene-changed', wait);
      resolve(window.osuSkin.reload());
    }));
  }
  const startDefault = () => setTimeout(() => ensureDefault().catch(error => console.warn('Default skin download failed; it will retry next visit.', error)), 1500);
  if (document.readyState === 'complete') startDefault(); else window.addEventListener('load', startDefault, { once: true });

  window.osuSkins = {
    catalog, list, install, importFile, remove, use, preview, isInstalled, idFor, ensureDefault,
    DEFAULT_ID: 'ordr:FreedomDiveBTMC',
    cancel: id => active.get(String(id))?.controller.abort(),
    isActive: id => active.has(String(id))
  };
})();
