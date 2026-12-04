/* Skin engine: osu! skin textures, skin.ini, combo colours and canvas-free tinting.
 *
 * Textures follow the osu! convention that a 128px (SD) hit circle spans one
 * circle diameter; "@2x" files are twice the pixel size for the same footprint.
 * Tinting is a multiply (as in osu!): the PNG is wrapped once in a tiny SVG
 * document with an feColorMatrix filter, so the browser rasterises it a single
 * time and gameplay only ever draws a plain cached image. */
(() => {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;

  const DEFAULT_COMBO = [[255, 192, 0], [0, 202, 0], [18, 124, 255], [242, 24, 57]];
  // Built-in lazer-web textures, sized in skin units (128 = circle diameter).
  const FOLLOWPOINT_SVG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="8"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect x="2" y="2.5" width="28" height="3" rx="1.5" fill="url(#g)"/></svg>');
  const BUILTIN = {
    hitcircle: ['assets/disc.png', 128, 128],
    hitcircleoverlay: ['assets/hitcircleoverlay.png', 128, 128],
    approachcircle: ['assets/approachcircle.png', 128, 128],
    reversearrow: ['assets/reversearrow.png', 36, 57.6],
    sliderb: ['assets/sliderb.png', 128, 128],
    sliderfollowcircle: ['assets/sliderfollowcircle.png', 207, 207],
    sliderscorepoint: ['assets/sliderscorepoint.png', 22.4, 22.4],
    followpoint: [FOLLOWPOINT_SVG, 32, 8],
    cursor: ['assets/cursor.png', 128, 128]
  };
  for (let n = 0; n <= 9; n++) BUILTIN['default-' + n] = [`assets/score-${n}.png`, 46, 38.4];

  const clampByte = value => Math.max(0, Math.min(255, Math.round(Number(value) || 0)));
  function parseColour(value) {
    const parts = String(value || '').split(',').map(part => part.trim()).filter(Boolean);
    if (parts.length < 3 || parts.slice(0, 3).some(part => !/^\d+(\.\d+)?$/.test(part))) return null;
    return parts.slice(0, 3).map(clampByte);
  }
  const truthy = (value, fallback) => value == null || value === '' ? fallback : !/^(0|false|no)$/i.test(String(value).trim());

  /* skin.ini: tolerant of a BOM, comments, odd casing and the "Colors" spelling. */
  function parseIni(text) {
    const raw = { general: {}, colours: {}, fonts: {} };
    let section = '';
    for (let line of String(text || '').replace(/^﻿/, '').split(/\r?\n/)) {
      line = line.replace(/\s*\/\/.*$/, '').trim();
      if (!line) continue;
      const header = line.match(/^\[(.+)\]$/);
      if (header) { section = header[1].trim().toLowerCase(); continue; }
      const at = line.indexOf(':');
      if (at < 0) continue;
      const key = line.slice(0, at).trim().toLowerCase(), value = line.slice(at + 1).trim();
      const target = section === 'general' ? raw.general : (section === 'colours' || section === 'colors') ? raw.colours : section === 'fonts' ? raw.fonts : null;
      if (target && !(key in target)) target[key] = value;
    }
    const combo = [];
    for (let n = 1; n <= 8; n++) { const colour = parseColour(raw.colours['combo' + n]); if (colour) combo.push(colour); }
    const g = raw.general, f = raw.fonts;
    const fontPrefix = (value, fallback) => String(value || fallback).replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase() || fallback;
    const number = (value, fallback) => value != null && String(value).trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : fallback;
    const prefix = fontPrefix(f.hitcircleprefix, 'default');
    return {
      name: g.name || '', author: g.author || '',
      combo,
      sliderBorder: parseColour(raw.colours.sliderborder),
      sliderTrack: parseColour(raw.colours.slidertrackoverride),
      sliderBall: parseColour(raw.colours.sliderball),
      allowSliderBallTint: truthy(g.allowsliderballtint, false),
      overlayAboveNumber: truthy(g.hitcircleoverlayabovenumber ?? g.hitcircleoverlayabovenumer, true),
      cursorRotate: truthy(g.cursorrotate, true),
      cursorExpand: truthy(g.cursorexpand, true),
      cursorCentre: truthy(g.cursorcentre, true),
      hitCirclePrefix: prefix,
      hitCircleOverlap: number(f.hitcircleoverlap, -2),
      scorePrefix: fontPrefix(f.scoreprefix, 'score'),
      scoreOverlap: number(f.scoreoverlap, 0),
      comboPrefix: fontPrefix(f.comboprefix, 'score'),
      comboOverlap: number(f.combooverlap, 0),
      inputOverlayText: parseColour(raw.colours.inputoverlaytext) || [0, 0, 0],
      animationFramerate: number(g.animationframerate, 0)
    };
  }

  /* PNG pixel size from the IHDR chunk (bytes 16-23), without decoding the image. */
  function pngSize(bytes) {
    const view = bytes instanceof DataView ? bytes : new DataView(bytes.buffer ? bytes.buffer : bytes, bytes.byteOffset || 0);
    if (view.byteLength < 24 || view.getUint32(0) !== 0x89504e47 || view.getUint32(12) !== 0x49484452) return null;
    return { w: view.getUint32(16), h: view.getUint32(20) };
  }

  /* Combo colours: beatmap (if allowed) > skin > lazer defaults. */
  function comboColours(beatmapCombo, skinCombo, useBeatmap = true) {
    if (useBeatmap && beatmapCombo?.length) return beatmapCombo;
    if (skinCombo?.length) return skinCombo;
    return DEFAULT_COMBO;
  }
  const comboIndex = (combo, count) => ((Number(combo) || 0) % count + count) % count;

  /* Gameplay files worth keeping from an .osk (osu!standard only). */
  const KEEP = /^((hitcircle|sliderstartcircle|sliderendcircle)(overlay)?|approachcircle|reversearrow|sliderb\d*(nd|spec)?|sliderfollowcircle(-\d+)?|sliderscorepoint|followpoint(-\d+)?|cursor(middle|trail)?|hit(0|50|100|300)(-\d+)?|lighting|spinner-[a-z0-9-]+|scorebar-(bg|colour|marker|ki|kidanger|kidanger2)(-\d+)?|inputoverlay-(background|key))(@2x)?\.png$/i;
  const OTHER_FONTS = /^(taiko|mania|fruit|pippidon|play|menu|ranking|selection|section|count|ready|go|lighting)/;
  function isGameplayFile(path) {
    const base = String(path).replace(/\\/g, '/').toLowerCase().split('/').pop();
    if (base === 'skin.ini' || KEEP.test(base)) return true;
    // Hit circle numbers ("<HitCirclePrefix>-N.png") may sit in a sub-folder; the
    // prefix is only known once skin.ini is read, so keep every other digit font.
    return /-(\d|comma|dot|percent|x)(@2x)?\.png$/.test(base) && !OTHER_FONTS.test(base);
  }

  /* Skin hitsounds (used when a beatmap has no custom sample of its own). */
  const SAMPLE = /^((normal|soft|drum)-(hitnormal|hitwhistle|hitfinish|hitclap|slidertick|sliderslide|sliderwhistle)|combobreak)\.(wav|ogg|mp3)$/i;
  const isSampleFile = path => SAMPLE.test(String(path).replace(/\\/g, '/').split('/').pop());
  const isSkinFile = path => isGameplayFile(path) || isSampleFile(path);

  /* skin.ini may be UTF-8 or (older skins) UTF-16 with a byte-order mark. */
  async function readText(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
    return new TextDecoder(encoding).decode(bytes);
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
  }

  class Skin {
    constructor(record) {
      this.id = record?.id || 'default';
      this.name = record?.name || 'Built-in';
      this.author = record?.author || '';
      this.builtin = !record;
      this.files = new Map();
      for (const [path, blob] of Object.entries(record?.files || {})) this.files.set(path.replace(/\\/g, '/').toLowerCase(), blob);
      this.ini = parseIni('');
      this.textures = new Map();
      this.tints = new Map();
      this.urls = [];
    }
    async init() {
      const iniPath = [...this.files.keys()].find(path => path.split('/').pop() === 'skin.ini');
      if (iniPath) this.ini = parseIni(await readText(this.files.get(iniPath)));
      if (!this.builtin && !this.name && this.ini.name) this.name = this.ini.name;
      if (!this.author && this.ini.author) this.author = this.ini.author;
      return this;
    }
    fileFor(name) {
      for (const candidate of [name + '@2x.png', name + '.png']) {
        const blob = this.files.get(candidate);
        if (blob) return { blob, hd: candidate.includes('@2x') };
      }
      return null;
    }
    /* Resolve a texture: skin file (HD first, optional animation frame 0) or the built-in default.
     * Returns { url, w, h, empty } where w/h are in skin units (128 = circle diameter). */
    async texture(name, { animated = false, builtin = true } = {}) {
      const key = name + (animated ? '#a' : '') + (builtin ? '' : '#nb');
      if (this.textures.has(key)) return this.textures.get(key);
      const task = (async () => {
        let file = null;
        if (animated) file = this.fileFor(name + '-0') || this.fileFor(name + '0');
        file ||= this.fileFor(name);
        if (file) {
          const head = new Uint8Array(await file.blob.slice(0, 24).arrayBuffer());
          const size = pngSize(head);
          if (!size || file.blob.size < 70 || size.w <= 1 && size.h <= 1) return { url: '', w: 0, h: 0, empty: true, blob: file.blob };
          const url = URL.createObjectURL(file.blob); this.urls.push(url);
          const div = file.hd ? 2 : 1;
          return { url, w: size.w / div, h: size.h / div, blob: file.blob, skinned: true };
        }
        const fallback = builtin && BUILTIN[name];
        if (!fallback) return null;
        return { url: fallback[0], w: fallback[1], h: fallback[2], builtin: true };
      })();
      this.textures.set(key, task);
      return task;
    }
    has(name) { return !!(this.fileFor(name) || this.fileFor(name + '-0') || this.fileFor(name + '0')); }
    numberTexture(digit) {
      const prefix = this.ini.hitCirclePrefix;
      return this.texture(this.fileFor(`${prefix}-${digit}`) ? `${prefix}-${digit}` : `default-${digit}`);
    }
    /* A multiply-tinted copy of a texture as a cached blob URL (no canvas). */
    async tinted(texture, rgb) {
      if (!texture || texture.empty || !texture.url) return texture;
      const key = texture.url + '|' + rgb.join(',');
      if (this.tints.has(key)) return this.tints.get(key);
      const task = (async () => {
        let blob = texture.blob;
        if (!blob) { const response = await fetch(texture.url); if (!response.ok) return texture; blob = await response.blob(); }
        const data = await blobToDataUrl(blob);
        const [r, g, b] = rgb.map(value => (value / 255).toFixed(4));
        // Pixel size of the source keeps the wrapped image sharp at any zoom.
        const px = /^data:image\/png/.test(data) ? pngSize(new Uint8Array(await blob.slice(0, 24).arrayBuffer())) : null;
        const w = px?.w || Math.round(texture.w * 2), h = px?.h || Math.round(texture.h * 2);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><filter id="t" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0"/></filter><image width="${w}" height="${h}" href="${data}" filter="url(#t)"/></svg>`;
        const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        this.urls.push(url);
        return { ...texture, url, tinted: true };
      })();
      this.tints.set(key, task);
      return task;
    }
    destroy() { for (const url of this.urls) URL.revokeObjectURL(url); this.urls = []; this.textures.clear(); this.tints.clear(); }
  }

  /* Warm the browser's decoded-image cache so the first hit does not stutter. */
  function decode(url) {
    if (!url || typeof Image === 'undefined') return Promise.resolve();
    const image = new Image(); image.src = url;
    return (image.decode ? image.decode() : Promise.resolve()).catch(() => {});
  }

  let current = new Skin(null);
  let loading = null;
  async function use(record) {
    const next = await new Skin(record || null).init();
    const previous = current; current = next;
    if (previous !== next) setTimeout(() => previous.destroy(), 2000);
    root.dispatchEvent?.(new CustomEvent('osu:skin-changed', { detail: { id: next.id, name: next.name } }));
    return next;
  }
  /* Load the skin chosen in settings (once), falling back to the default skin. */
  function ensure() {
    const id = root.osuSettings?.value?.skinId || 'default';
    if (current.id === id) return Promise.resolve(current);
    if (loading?.id === id) return loading.promise;
    const promise = (async () => {
      if (id === 'default') return use(null);
      const record = await root.osuMapStore?.getSkin?.(id).catch(() => null);
      return use(record || null);
    })().finally(() => { if (loading?.promise === promise) loading = null; });
    loading = { id, promise };
    return promise;
  }

  async function reload() {
    const id = root.osuSettings?.value?.skinId || 'default';
    const record = id === 'default' ? null : await root.osuMapStore?.getSkin?.(id).catch(() => null);
    return use(record || null);
  }

  root.osuSkin = { DEFAULT_COMBO, BUILTIN, parseIni, parseColour, pngSize, comboColours, comboIndex, isGameplayFile, isSampleFile, isSkinFile, readText, decode, use, ensure, reload, Skin, get current() { return current; } };
})();
