const DEFAULT_PATH = 'assets/legacy/';
const GLYPH_SUFFIX = { ',': 'comma', '.': 'dot', '%': 'percent', x: 'x' };
const PROPORTIONAL = new Set([',', '.', '%', 'x']);
const SCORE_CHARACTERS = '0123456789,.%', COMBO_CHARACTERS = '0123456789x', COUNT_CHARACTERS = '0123456789';
const DEFAULT_TEXTURES = new Set(['inputoverlay-background', 'inputoverlay-key', 'score-0', 'score-1', 'score-2', 'score-3', 'score-4', 'score-5', 'score-6', 'score-7', 'score-8', 'score-9', 'score-comma', 'score-dot', 'score-percent', 'score-x', 'scorebar-bg', 'scorebar-colour', 'scorebar-marker', 'scoreentry-0', 'scoreentry-1', 'scoreentry-2', 'scoreentry-3', 'scoreentry-4', 'scoreentry-5', 'scoreentry-6', 'scoreentry-7', 'scoreentry-8', 'scoreentry-9', 'scoreentry-comma', 'scoreentry-dot']);
const KEY_COLOURS = ['#ffde00', '#ffde00', '#f8009e', '#f8009e'];
const KEY_NAMES = ['K1', 'K2', 'M1', 'M2'];
const FULL_SCREEN_BAR = 1200, OVERLAY_EDGE = .25;

const ease = {
  out: t => 1 - (1 - t) ** 2,
  outQuint: t => 1 - (1 - t) ** 5,
  clamp: t => Math.min(1, Math.max(0, t))
};
const units = value => `calc(var(--u) * ${+value.toFixed(3)})`;

function element(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}
function image(className, texture) {
  const node = element('img', className);
  node.alt = ''; node.draggable = false; node.decoding = 'async';
  if (texture) place(node, texture);
  return node;
}
function place(node, texture) {
  if (node.dataset.url !== texture.url) { node.src = texture.url; node.dataset.url = texture.url; }
  node.style.width = units(texture.w); node.style.height = units(texture.h);
}

const defaults = new Map();
function defaultTexture(name) {
  if (!DEFAULT_TEXTURES.has(name)) return Promise.resolve(null);
  if (!defaults.has(name)) defaults.set(name, new Promise(resolve => {
    const url = `${DEFAULT_PATH}${name}@2x.png`, probe = new Image();
    probe.onload = () => resolve({ url, w: probe.naturalWidth / 2, h: probe.naturalHeight / 2 });
    probe.onerror = () => resolve(null);
    probe.src = url;
  }));
  return defaults.get(name);
}
async function skinTexture(skin, name) {
  if (!skin || skin.builtin) return null;
  const texture = await skin.texture(name, { builtin: false }).catch(() => null);
  return texture && !texture.empty && texture.url ? texture : null;
}
const texture = async (skin, name) => await skinTexture(skin, name) || defaultTexture(name);

async function font(skin, prefix, fallbackPrefix, characters) {
  const own = skin && !skin.builtin && skin.has(`${prefix}-0`);
  const glyphs = {};
  await Promise.all([...characters].map(async char => {
    const suffix = GLYPH_SUFFIX[char] || char;
    glyphs[char] = (own && await skinTexture(skin, `${prefix}-${suffix}`)) || await defaultTexture(`${fallbackPrefix}-${suffix}`);
  }));
  return glyphs;
}

class GlyphText {
  constructor(className, glyphs, overlap, fixedWidth) {
    this.node = element('div', 'hudText ' + className);
    this.glyphs = glyphs; this.overlap = overlap;
    this.cell = fixedWidth ? glyphs['5']?.w || 0 : 0;
    this.height = Math.max(0, ...[...'0123456789'].map(char => glyphs[char]?.h || 0));
    this.node.style.height = units(this.height);
    this.images = []; this.text = null; this.width = 0;
  }
  set(text) {
    if (text === this.text) return;
    this.text = text;
    let width = 0;
    [...text].forEach((char, index) => {
      const glyph = this.glyphs[char];
      const node = this.images[index] ||= this.node.appendChild(image('hudGlyph'));
      node.hidden = !glyph;
      if (!glyph) return;
      place(node, glyph);
      const cell = this.cell && !PROPORTIONAL.has(char) ? this.cell : glyph.w;
      const gap = index < text.length - 1 ? -this.overlap : 0;
      node.style.marginLeft = units((cell - glyph.w) / 2);
      node.style.marginRight = units((cell - glyph.w) / 2 + gap);
      width += cell + gap;
    });
    for (let index = text.length; index < this.images.length; index++) this.images[index].hidden = true;
    this.width = width;
  }
}

class Rolling {
  constructor(value, duration, easing) { this.from = this.to = this.value = value; this.duration = duration; this.easing = easing; this.start = 0; }
  set(value, now, duration = this.duration) {
    if (value === this.to) return;
    this.from = this.value; this.to = value; this.start = now; this.length = duration;
  }
  update(now) {
    const progress = this.length ? ease.clamp((now - this.start) / this.length) : 1;
    this.value = this.from + (this.to - this.from) * this.easing(progress);
    return this.value;
  }
}

export default class LegacyHud {
  constructor(state) {
    this.state = state;
    this.root = element('div', 'legacyHud');
    this.root.innerHTML = `<svg class="hudFilters" aria-hidden="true"><filter id="hudDanger" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"/></filter><filter id="hudKeyText" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"/></filter>${KEY_COLOURS.filter((c, i) => i % 2 === 0).map((colour, i) => {
      const [r, g, b] = [1, 3, 5].map(at => (parseInt(colour.slice(at, at + 2), 16) / 255).toFixed(3));
      return `<filter id="hudKey${i}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0"/></filter>`;
    }).join('')}</svg>`;
    this.danger = this.root.querySelector('#hudDanger feColorMatrix');
    this.ready = false; this.frame = 0; this.last = 0; this.loadToken = 0; this.overlay = null; this.field = { width: innerWidth, height: innerHeight };
    this.health = { shown: 0, width: 0, stepAt: 0, intro: true, flash: false };
    this.combo = { value: 0, rolling: null, pending: 0 };
    this.keys = { down: [false, false, false, false], counts: [0, 0, 0, 0] };
    this.score = new Rolling(0, 1000, ease.out);
    this.accuracy = new Rolling(1, 375, ease.out);
    this.tick = this.tick.bind(this);
  }

  async load(skin) {
    const token = ++this.loadToken;
    const ini = skin?.ini || {};
    const [bg, marker, ki, kiDanger, kiDanger2, scoreFont, comboFont, entryFont, keyBackground, keyTexture] = await Promise.all([
      texture(skin, 'scorebar-bg'), skinTexture(skin, 'scorebar-marker'), skinTexture(skin, 'scorebar-ki'), skinTexture(skin, 'scorebar-kidanger'), skinTexture(skin, 'scorebar-kidanger2'),
      font(skin, ini.scorePrefix || 'score', 'score', SCORE_CHARACTERS), font(skin, ini.comboPrefix || 'score', 'score', COMBO_CHARACTERS), font(skin, 'scoreentry', 'scoreentry', COUNT_CHARACTERS),
      texture(skin, 'inputoverlay-background'), texture(skin, 'inputoverlay-key')
    ]);
    const ownBar = skin && !skin.builtin && skin.has('scorebar-bg');
    const newStyle = ownBar ? Boolean(marker) : true;
    const frames = [];
    if (ownBar && skin.has('scorebar-colour-0')) {
      for (let n = 0; n < 60; n++) { const frame = await skinTexture(skin, `scorebar-colour-${n}`); if (!frame) break; frames.push(frame); }
    }
    if (!frames.length) frames.push(ownBar ? await skinTexture(skin, 'scorebar-colour') || await defaultTexture('scorebar-colour') : await defaultTexture('scorebar-colour'));
    const defaultMarker = newStyle && !marker ? await defaultTexture('scorebar-marker') : null;
    if (token !== this.loadToken) return;
    this.ready = false;
    for (const child of [...this.root.children]) if (!child.classList.contains('hudFilters')) child.remove();
    this.buildHealth(bg, frames, newStyle ? marker || defaultMarker : null, { ki, kiDanger: kiDanger || ki, kiDanger2: kiDanger2 || kiDanger || ki }, ini.animationFramerate);
    this.buildScore(scoreFont, ini.scoreOverlap ?? 0);
    this.buildCombo(comboFont, ini.comboOverlap ?? 0);
    this.buildKeys(keyBackground, keyTexture, entryFont, ini.inputOverlayText || [0, 0, 0]);
    this.resize(this.field);
    this.ready = true;
  }

  buildHealth(bg, frames, marker, ki, framerate) {
    const node = element('div', 'hudHealth'), fill = frames[0];
    const position = marker ? { x: 12, y: 12.48 } : { x: 4.8, y: 16 };
    const clip = element('div', 'hudHealthFill');
    clip.style.left = units(position.x); clip.style.top = units(position.y); clip.style.height = units(fill.h);
    const colour = image('hudHealthColour', fill);
    clip.append(colour);
    const markerNode = image('hudHealthMarker'), explode = image('hudHealthMarker explode');
    this.overlay = bg.w >= FULL_SCREEN_BAR ? this.buildOverlay(bg) : null;
    if (!this.overlay) node.append(image('hudHealthBg', bg));
    node.append(clip, markerNode, explode);
    this.root.append(node);
    this.healthParts = { node, clip, colour, marker: markerNode, explode, frames, frameLength: framerate > 0 ? 1000 / framerate : 1000 / frames.length, position, fill, ki, newStyle: Boolean(marker) };
    if (marker) { place(markerNode, marker); place(explode, marker); }
  }

  buildOverlay(bg) {
    const node = element('div', 'hudOverlay'), edge = bg.w * OVERLAY_EDGE;
    node.style.height = units(bg.h);
    const part = (side, offset) => {
      const holder = element('div', 'hudOverlayPart ' + side), picture = image('hudOverlayImage', bg);
      holder.style.width = units(edge);
      picture.style.left = units(-offset);
      holder.append(picture); node.append(holder);
      return { holder, picture };
    };
    const left = part('left', 0), middle = part('middle', edge), right = part('right', bg.w - edge);
    left.picture.classList.add('withoutLeaderboard');
    middle.holder.style.left = units(edge);
    this.root.append(node);
    return { bg, edge, middle };
  }
  stretchOverlay(widthInUnits) {
    const { bg, edge, middle } = this.overlay, span = bg.w - 2 * edge, room = Math.max(0, widthInUnits - 2 * edge), scale = room / span;
    middle.holder.hidden = room <= 0;
    middle.holder.style.width = units(room);
    middle.picture.style.width = units(bg.w * scale);
    middle.picture.style.left = units(-edge * scale);
  }

  buildScore(glyphs, overlap) {
    this.scoreText = new GlyphText('hudScore', glyphs, overlap, true);
    this.accuracyText = new GlyphText('hudAccuracy', glyphs, overlap, true);
    this.pie = element('div', 'hudPie');
    this.pie.innerHTML = '<span class="hudPieFill"></span><span class="hudPieDot"></span>';
    this.root.append(this.scoreText.node, this.accuracyText.node, this.pie);
    this.scoreText.set('00000000'); this.accuracyText.set('100.00%');
    this.layoutScore();
  }
  layoutScore() {
    const top = this.scoreText.height * .96 + 9;
    this.accuracyText.node.style.top = units(top);
    const centre = top + this.accuracyText.height * .576 / 2;
    this.pie.style.top = units(centre);
    this.pie.style.right = units(this.accuracyText.width * .576 + 18);
  }

  buildCombo(glyphs, overlap) {
    const node = element('div', 'hudCombo');
    this.comboText = new GlyphText('hudComboCount', glyphs, overlap, false);
    this.comboPop = new GlyphText('hudComboPop', glyphs, overlap, false);
    node.append(this.comboPop.node, this.comboText.node);
    this.comboText.set('0x'); this.comboPop.set('0x');
    const origin = `${units(3)} ${units(this.comboText.height * .625 + 9)}`;
    this.comboPop.node.style.transformOrigin = origin;
    this.comboText.node.style.transformOrigin = `0 ${units(this.comboText.height * .625 + 9)}`;
    this.root.append(node);
  }

  buildKeys(background, key, glyphs, textColour) {
    const node = element('div', 'hudKeys');
    const backdrop = image('hudKeysBackground', background);
    node.append(backdrop);
    const [r, g, b] = textColour.map(value => (value / 255).toFixed(3));
    this.root.querySelector('#hudKeyText feColorMatrix').setAttribute('values', `${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0`);
    this.keyNodes = KEY_NAMES.map((name, index) => {
      const holder = element('div', 'hudKey');
      holder.style.top = units(7.35 + index * 47.2);
      const sprite = image('hudKeySprite', key);
      const label = element('span', 'hudKeyName'); label.textContent = name;
      label.style.color = `rgb(${textColour.join(',')})`;
      const count = new GlyphText('hudKeyCount', glyphs, 1, false);
      holder.append(sprite, label, count.node);
      node.append(holder);
      return { holder, sprite, label, count, filter: `url(#hudKey${index < 2 ? 0 : 1})` };
    });
    this.keysNode = node;
    this.root.append(node);
  }

  resize(field) {
    this.field = field;
    const unit = Math.min(field.width / 1024, field.height / 768);
    this.root.style.setProperty('--u', unit + 'px');
    if (this.overlay) this.stretchOverlay(field.width / unit);
  }

  hit(result) { if (result > 0) this.health.flash = true; }

  start() { if (!this.frame) this.frame = requestAnimationFrame(this.tick); }
  stop() { cancelAnimationFrame(this.frame); this.frame = 0; }

  tick(now) {
    this.frame = requestAnimationFrame(this.tick);
    if (!this.ready) return;
    const elapsed = Math.min(200, this.last ? now - this.last : 16); this.last = now;
    this.renderHealth(now, elapsed);
    this.renderScore(now);
    this.renderCombo(now);
    this.renderKeys();
  }

  renderHealth(now, elapsed) {
    const parts = this.healthParts, health = this.health, actual = Math.max(0, Math.min(1, this.state.HP));
    if (health.intro) {
      if (now >= health.stepAt) {
        health.stepAt = now + 150;
        health.shown = Math.min(actual, health.shown + .05);
        this.flash(parts, health.shown);
        if (health.shown >= actual) health.intro = false;
      }
    } else {
      if (actual > health.shown + .001) this.bulge(parts);
      health.shown = actual;
      if (health.flash) this.flash(parts, actual);
    }
    health.flash = false;
    const target = health.shown * parts.fill.w;
    health.width += (target - health.width) * ease.outQuint(elapsed / 200);
    parts.clip.style.width = units(health.width);
    if (parts.frames.length > 1) place(parts.colour, parts.frames[Math.floor(now / parts.frameLength) % parts.frames.length]);
    const hp = health.shown, x = parts.position.x + health.width;
    parts.marker.style.left = parts.explode.style.left = units(x);
    parts.marker.style.top = parts.explode.style.top = units(parts.position.y + (parts.newStyle ? parts.fill.h / 2 : 0));
    if (parts.newStyle) {
      const tint = hp >= .5 ? '' : hp >= .2 ? `brightness(${((hp - .2) / .3).toFixed(3)})` : 'url(#hudDanger)';
      if (hp < .2) this.danger.setAttribute('values', `${((.2 - hp) / .2).toFixed(3)} 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0`);
      parts.colour.style.filter = parts.marker.style.filter = tint;
      parts.marker.classList.toggle('additive', hp >= .5);
    } else {
      const ki = hp >= .5 ? parts.ki.ki : hp >= .2 ? parts.ki.kiDanger : parts.ki.kiDanger2;
      parts.marker.hidden = !ki;
      if (ki) { place(parts.marker, ki); place(parts.explode, ki); }
    }
  }
  bulge(parts) {
    parts.marker.animate([{ scale: 1.2 }, { scale: .8 }], { duration: 150, fill: 'forwards' });
  }
  flash(parts, hp) {
    if (parts.marker.hidden) return;
    this.bulge(parts);
    const epic = hp >= .5;
    parts.explode.classList.toggle('additive', epic);
    parts.explode.animate([{ scale: 1, opacity: 1 }, { scale: epic ? 2 : 1.6, opacity: 0 }], { duration: 120, easing: 'cubic-bezier(.33,1,.68,1)', fill: 'forwards' });
  }

  renderScore(now) {
    const state = this.state;
    this.score.set(Math.round(state.score), now);
    this.accuracy.set(state.maxJudgeTotal ? state.judgeTotal / state.maxJudgeTotal : 1, now);
    this.scoreText.set(String(Math.round(this.score.update(now))).padStart(8, '0'));
    const before = this.accuracyText.width;
    this.accuracyText.set((this.accuracy.update(now) * 100).toFixed(2) + '%');
    if (this.accuracyText.width !== before) this.layoutScore();
    const time = state.time ?? 0, intro = state.introEnd || 0, end = state.totalDurationMs || 0;
    const introPhase = time < intro;
    const progress = introPhase ? 1 - ease.clamp(time / Math.max(1, intro)) : ease.clamp((time - intro) / Math.max(1, end - intro));
    this.pie.classList.toggle('intro', introPhase);
    this.pie.style.setProperty('--progress', (progress * 360).toFixed(1) + 'deg');
  }

  renderCombo(now) {
    const combo = this.combo, value = this.state.combo;
    if (value !== combo.value) {
      const previous = combo.value; combo.value = value;
      if (value === 0) {
        combo.rolling = { from: combo.shown ?? previous, start: now, length: Math.abs(previous) * 20 };
      } else if (value === previous + 1) {
        combo.rolling = null;
        this.comboPop.set(value + 'x');
        this.comboPop.node.getAnimations().forEach(animation => animation.cancel());
        this.comboPop.node.animate([{ scale: 1.56, opacity: .6 }, { scale: 1, opacity: 0 }], { duration: 300, fill: 'forwards' });
        clearTimeout(combo.pending);
        combo.pending = setTimeout(() => {
          combo.shown = value;
          this.comboText.set(value + 'x');
          this.comboText.node.animate([{ scale: 1, easing: 'ease-in' }, { scale: 1.1, offset: .5, easing: 'ease-out' }, { scale: 1 }], { duration: 100 });
        }, 160);
      } else {
        combo.rolling = null; clearTimeout(combo.pending);
        combo.shown = value; this.comboText.set(value + 'x');
      }
    }
    if (combo.rolling) {
      const { from, start, length } = combo.rolling, progress = length ? ease.clamp((now - start) / length) : 1;
      combo.shown = Math.round(from * (1 - progress));
      this.comboText.set(combo.shown + 'x');
      if (progress >= 1) combo.rolling = null;
    }
  }

  renderKeys() {
    const game = window.game, visible = game?.keyOverlay !== false;
    this.keysNode.hidden = !visible;
    if (!visible || !game) return;
    const pressed = [game.K1down || game.T1down, game.K2down || game.T2down, game.M1down, game.M2down].map(Boolean);
    pressed.forEach((down, index) => {
      if (down === this.keys.down[index]) return;
      this.keys.down[index] = down;
      const key = this.keyNodes[index];
      if (down) {
        this.keys.counts[index]++;
        key.count.set(String(this.keys.counts[index]));
        key.label.classList.add('used');
        key.count.node.classList.add('used');
      }
      key.holder.classList.toggle('active', down);
      key.sprite.style.filter = down ? key.filter : '';
    });
  }

  destroy() {
    this.stop();
    clearTimeout(this.combo.pending);
    this.root.remove();
  }
}
