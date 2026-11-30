/* Shared osu!lazer-style effects: easings, UI sounds, TrianglesV2, the menu cursor
 * and screen-level sound/motion hooks. Timings follow ppy/osu (MIT); samples and
 * textures come from ppy/osu-resources (CC BY-NC 4.0), see "Credits and licences" in README.md.
 */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const body = document.body;

  /* ---------- Easing (osu-framework definitions) ---------- */
  const elastic = (t, k) => t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((k * t - .075) * (2 * Math.PI / .3)) + 1;
  const bounce = t => {
    if (t < 1 / 2.75) return 7.5625 * t * t;
    if (t < 2 / 2.75) return 7.5625 * (t -= 1.5 / 2.75) * t + .75;
    if (t < 2.5 / 2.75) return 7.5625 * (t -= 2.25 / 2.75) * t + .9375;
    return 7.5625 * (t -= 2.625 / 2.75) * t + .984375;
  };
  const E = {
    None: t => t, In: t => t * t, Out: t => 1 - (1 - t) ** 2, InQuint: t => t ** 5, InSine: t => 1 - Math.cos(t * Math.PI / 2),
    OutSine: t => Math.sin(t * Math.PI / 2), OutCubic: t => 1 - (1 - t) ** 3, OutQuart: t => 1 - (1 - t) ** 4, OutQuint: t => 1 - (1 - t) ** 5,
    OutPow10: t => 1 - (1 - t) ** 10, OutExpo: t => t === 1 ? 1 : 1 - 2 ** (-10 * t), InOutCubic: t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
    OutElastic: t => elastic(t, 1), OutElasticHalf: t => elastic(t, .5), OutElasticQuarter: t => elastic(t, .25), OutBounce: bounce
  };
  const linearOK = CSS.supports('animation-timing-function', 'linear(0, 1)');
  const cache = {};
  /** CSS easing string that reproduces a lazer easing exactly (sampled `linear()`). */
  function ease(name) {
    if (cache[name]) return cache[name];
    if (!linearOK) return cache[name] = name.startsWith('In') ? 'ease-in' : 'cubic-bezier(.22,1,.36,1)';
    const fn = E[name] || E.OutQuint, steps = /Elastic|Bounce/.test(name) ? 60 : 24;
    return cache[name] = `linear(${Array.from({ length: steps + 1 }, (_, i) => +fn(i / steps).toFixed(4)).join(',')})`;
  }
  function anim(node, frames, duration, easing = 'OutQuint', delay = 0, extra = {}) {
    if (!node?.animate) return null;
    return node.animate(frames, { duration: reduced.matches ? 1 : duration, delay: reduced.matches ? 0 : delay, easing: ease(easing), fill: 'both', ...extra });
  }
  const damp = (current, target, base, ms) => target + (current - target) * base ** ms;
  // Exact lazer curves for CSS transitions that cannot call JS.
  document.documentElement.style.setProperty('--elastic-quarter', ease('OutElasticQuarter'));
  document.documentElement.style.setProperty('--elastic-half', ease('OutElasticHalf'));

  /* ---------- Sound ---------- */
  const mp3 = new Set(['gameplay/pause-loop', 'gameplay/sectionpass', 'gameplay/sectionfail']);
  const buffers = new Map();
  let ctx = null, bus = null;
  function audio() {
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return null;
      ctx = new Ctx(); bus = ctx.createGain(); bus.connect(ctx.destination); applyVolume();
    }
    if (ctx.state === 'suspended' && navigator.userActivation?.hasBeenActive !== false) ctx.resume().catch(() => {});
    return ctx;
  }
  function applyVolume() { if (bus) bus.gain.value = Math.max(0, Math.min(1, window.osuSettings?.value?.effectVolume ?? .3)); }
  window.addEventListener('osu:settings-changed', applyVolume);
  function load(name) {
    if (!buffers.has(name)) buffers.set(name, fetch(`sfx/${name}.${mp3.has(name) ? 'mp3' : 'wav'}`).then(r => r.ok ? r.arrayBuffer() : null)
      .then(b => b && audio()?.decodeAudioData(b)).catch(() => null));
    return buffers.get(name);
  }
  const lastPlay = new Map();
  /** Plays a sample. `variance` is lazer's random pitch range (±). Returns a handle for loops. */
  async function play(name, { pitch = 1, variance = 0, volume = 1, loop = false, debounce = 0, pan = 0 } = {}) {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
    const now = performance.now();
    if (debounce && now - (lastPlay.get(name) || 0) < debounce) return null;
    lastPlay.set(name, now);
    const c = audio(); if (!c) return null;
    const buffer = await load(name); if (!buffer) return null;
    const src = c.createBufferSource(), gain = c.createGain();
    src.buffer = buffer; src.loop = loop; src.playbackRate.value = pitch - variance / 2 + Math.random() * variance;
    gain.gain.value = volume;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); src.connect(gain).connect(p).connect(bus); }
    else src.connect(gain).connect(bus);
    src.start();
    return { src, gain, stop(fade = 0) { const t = c.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + fade / 1000); src.stop(t + fade / 1000 + .01); } };
  }
  const preload = ['ui/default-hover', 'ui/default-select', 'ui/toolbar-hover', 'ui/toolbar-select', 'ui/cursor-tap', 'menu/button-hover',
    'menu/button-play-select', 'menu/button-default-select', 'menu/osu-logo-select', 'menu/osu-logo-swoosh', 'menu/back-to-logo',
    'menu/osu-logo-heartbeat', 'menu/osu-logo-downbeat', 'select/select-expand', 'select/select-difficulty', 'select/confirm-selection', 'select/leaderboard-score'];
  window.addEventListener('pointerdown', () => { audio(); preload.forEach(load); }, { once: true, capture: true });

  /* ---------- TrianglesV2 (outlined triangles rising), rendered with plain SVG/DOM ----------
   * Works in lazer units: `units` is the lazer DrawHeight of the host (512 for the logo,
   * 45 for a carousel panel), so size, speed and count match lazer at any CSS size. The host
   * element gets one <svg> with one <path>; each frame only that path's `d` is rewritten.
   * Layout size comes from a ResizeObserver, so beat/hover scaling never resets particles. */
  const TRI = 100, EQ = .866, BASE_VELOCITY = 50, SVG_NS = 'http://www.w3.org/2000/svg';
  const colourProbe = document.createElement('span');
  colourProbe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
  /** Any CSS colour with a multiplied alpha, as an rgba() string (resolved by the DOM). */
  function withAlpha(colour, alpha) {
    if (!colourProbe.isConnected) body.append(colourProbe);
    colourProbe.style.color = '#000'; colourProbe.style.color = colour;
    const m = getComputedStyle(colourProbe).color.match(/[\d.]+/g) || [0, 0, 0, 1];
    return `rgba(${m[0]},${m[1]},${m[2]},${(m[3] ?? 1) * alpha})`;
  }
  let gradientId = 0;
  const instances = new Set();
  class Triangles {
    constructor(host, { thickness = .02, scale = 1, spawn = 1, colours = ['#ffffff', '#ffffff'], alpha = 1, velocity = 1, units = null, horizontal = false } = {}) {
      Object.assign(this, { host, thickness, scale, spawn, colours, alpha, velocity, units, horizontal, parts: [], w: 0, h: 0, cw: 0, ch: 0, visible: false });
      const id = 'triGrad' + (++gradientId);
      host.innerHTML = `<svg xmlns="${SVG_NS}" width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true" style="display:block;overflow:hidden">`
        + `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1">`
        + `<stop offset="0" stop-color="${colours[0]}"/><stop offset="1" stop-color="${colours[1]}"/></linearGradient></defs>`
        // Thickness 1 (TrianglesV2 fully filled) draws solid triangles instead of outlines.
        + (thickness >= 1 ? `<path fill="url(#${id})" stroke="none" opacity="${alpha}"/></svg>` : `<path fill="none" stroke="url(#${id})" stroke-linejoin="miter" opacity="${alpha}"/></svg>`);
      this.svg = host.firstElementChild; this.path = this.svg.querySelector('path'); this.gradient = this.svg.querySelector('linearGradient');
      instances.add(this); byHost.set(host, this); sizer.observe(host); viewport.observe(host);
      this.overGameplay = !!host.closest('#pause-menu,#fail-menu'); // pause/fail buttons animate during gameplay
    }
    get unit() { return this.units ? this.h / this.units : 1; } // CSS px per lazer unit
    resize() {
      const w = this.cw, h = this.ch;
      if (!w || !h) return false;
      if (w !== this.w || h !== this.h) {
        const first = !this.w; this.w = w; this.h = h;
        this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        if (this.horizontal) { this.gradient.setAttribute('x2', w); this.gradient.setAttribute('y2', 0); } else this.gradient.setAttribute('y2', h);
        if (first) this.fill(true); else { const aim = this.aim(); if (this.parts.length > aim) this.parts.length = aim; }
      }
      return true;
    }
    aim() { return Math.max(1, Math.floor(this.w / this.unit * .02 * this.spawn)); }
    speed() { // speed multiplier ~ N(0.5, 0.16), clamped at 0.1
      const u1 = 1 - Math.random(), u2 = 1 - Math.random();
      return Math.max(.5 + .16 * Math.sqrt(-2 * Math.log(u1)) * Math.sin(2 * Math.PI * u2), .1);
    }
    fill(randomY) {
      const aim = this.aim(), maxOffset = TRI * this.scale * EQ * this.unit / this.h;
      while (this.parts.length < aim) this.parts.push({ x: Math.random(), y: randomY ? -maxOffset + Math.random() * (1 + maxOffset) : 1, s: this.speed() });
    }
    step(ms) {
      if (!this.resize()) return;
      const unit = this.unit, size = TRI * this.scale * unit;
      const moved = -(ms / 1000) * this.velocity * BASE_VELOCITY * unit / this.h;
      for (const p of this.parts) p.y += Math.max(.5, p.s) * moved;
      this.parts = this.parts.filter(p => p.y + size * EQ / this.h > 0);
      this.fill(false); this.draw();
    }
    draw() {
      const { w, h } = this, size = TRI * this.scale * this.unit, height = size * EQ;
      const line = this.thickness >= 1 ? 0 : Math.max(1, this.thickness * height), inset = line / 2; // lazer draws the border inside the quad
      let d = '';
      for (const p of this.parts) {
        const x = p.x * w, y = p.y * h;
        d += `M${(x).toFixed(1)} ${(y + inset * 2).toFixed(1)}L${(x + size / 2 - inset * 1.7).toFixed(1)} ${(y + height - inset).toFixed(1)}L${(x - size / 2 + inset * 1.7).toFixed(1)} ${(y + height - inset).toFixed(1)}Z`;
      }
      this.path.setAttribute('d', d); if (line) this.path.setAttribute('stroke-width', line.toFixed(2));
    }
    destroy() { instances.delete(this); sizer.unobserve(this.host); viewport.unobserve(this.host); byHost.delete(this.host); }
  }
  // Layout size comes from ResizeObserver (never read in the frame loop), and only
  // instances that are actually on screen are stepped/drawn.
  const byHost = new WeakMap();
  const sizer = new ResizeObserver(entries => { for (const e of entries) { const t = byHost.get(e.target); if (t) { t.cw = e.target.offsetWidth; t.ch = e.target.offsetHeight; } } });
  const viewport = new IntersectionObserver(entries => { for (const e of entries) { const t = byHost.get(e.target); if (t) t.visible = e.isIntersecting; } });
  let last = 0;
  function tick(now) {
    const ms = Math.min(50, now - (last || now)); last = now;
    if (!document.hidden) for (const t of instances) {
      if (!t.host.isConnected) { t.destroy(); continue; }
      if (!t.visible || (body.classList.contains('gaming') && !t.overGameplay)) continue;
      t.onUpdate?.(ms); t.step(reduced.matches ? 0 : ms);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  /* ---------- Menu cursor (MenuCursorContainer) ---------- */
  const finePointer = matchMedia('(pointer: fine)').matches;
  const cursor = document.createElement('div'); cursor.id = 'menuCursor'; cursor.setAttribute('aria-hidden', 'true');
  cursor.innerHTML = '<div class="menuCursorInner"><img src="assets/lazer/menu-cursor.png" alt=""><img class="additive" src="assets/lazer/menu-cursor-additive.png" alt=""></div>';
  const inner = cursor.firstElementChild, additive = inner.querySelector('.additive');
  let down = null, rotating = false, rotation = 0;
  if (finePointer) {
    body.append(cursor); body.classList.add('lazer-cursor');
    window.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      cursor.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; cursor.classList.add('visible');
      if (down) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y, dist = Math.hypot(dx, dy);
        if (!rotating && dist > 80) rotating = true;
        if (rotating && dist > 0) {
          let deg = Math.atan2(-dx, dy) * 180 / Math.PI + 24.3, diff = (deg - rotation) % 360;
          if (diff < -180) diff += 360; if (diff > 180) diff -= 360; rotation += diff;
          anim(inner, [{ rotate: rotation + 'deg', scale: .9 }], 120, 'OutQuint');
        }
      }
    }, { passive: true });
    document.addEventListener('mouseleave', () => cursor.classList.remove('visible'));
    window.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.pointerType !== 'mouse') return;
      down = { x: e.clientX, y: e.clientY }; rotating = false;
      anim(inner, [{ rotate: rotation + 'deg', scale: .9 }], 800, 'OutQuint'); anim(additive, [{ opacity: 0 }, { opacity: 1 }], 800, 'OutQuint');
      if (!body.classList.contains('gaming')) play('ui/cursor-tap', { variance: .02, pan: (e.clientX / innerWidth * 2 - 1) * .75 });
    });
    window.addEventListener('pointerup', e => {
      if (!down || e.pointerType !== 'mouse') return;
      const wasRotating = rotating; down = null; rotating = false;
      anim(additive, [{ opacity: 1 }, { opacity: 0 }], 500, 'OutQuint');
      if (wasRotating) { const dur = 400 * (.5 + Math.abs(rotation / 960)); rotation = 0; anim(inner, [{ rotate: '0deg', scale: 1 }], dur, 'OutElasticQuarter'); }
      else anim(inner, [{ rotate: rotation + 'deg', scale: 1 }], 500, 'OutElastic');
      if (!body.classList.contains('gaming')) play('ui/cursor-tap', { pitch: .8, volume: .8, variance: .02, pan: (e.clientX / innerWidth * 2 - 1) * .75 });
    });
  }

  /* ---------- Global hover / select sounds (HoverSounds / HoverClickSounds) ----------
   * Sample set per element follows the lazer component it imitates:
   *   Default  : footer buttons, back button, panels (hover only), leaderboard rows
   *   Button   : OsuButton / DialogButton (pause, fail, results, settings actions), beatmap cards
   *   ButtonSidebar : settings sidebar      TabSelect : filter/sort tabs      Toolbar : toolbar
   * Hover pitch varies ±1% (pitchVariation 0.02), select ±0.5% (0.01); hovers debounce 20 ms. */
  const interactive = 'button,[role=button],a[href],summary,.beatmapItem,.difficultyBox,.scoreEntry,input[type=checkbox],select';
  const quiet = el => body.classList.contains('gaming') && !el.closest('#pause-menu,#fail-menu') || el.disabled || el.closest('#game-area,#logoVisual,.menuBtn,#menuSettings,#startOverlay,#volumeOverlay');
  function sampleSet(el) {
    if (el.closest('#topBar,.shellToolbar')) return 'toolbar';
    if (el.closest('.settingsNav')) return 'button-sidebar';
    if (el.matches('#browseCategories button,#skinFilters button,.browseSort button,[role=tab]')) return 'tabselect';
    if (el.closest('.pause-menu-content,.resultsFooter,.browseCard,.skinCard,.sidePanel,#browseMore,#browseRetry,#skinMore')) return 'button';
    return 'default';
  }
  document.addEventListener('pointerover', e => {
    const el = e.target.closest?.(interactive);
    if (!el || el.contains(e.relatedTarget) || quiet(el)) return;
    const set = sampleSet(el);
    play(`ui/${set === 'tabselect' ? 'default' : set}-hover`, { variance: .02, debounce: 20 });
  });
  document.addEventListener('click', e => {
    const el = e.target.closest?.(interactive); if (!el || quiet(el)) return;
    let name = `ui/${sampleSet(el)}-select`;
    if (el.matches('.beatmapItem')) name = el.closest('.mapSet')?.classList.contains('selected') ? null : 'select/select-expand';
    else if (el.matches('.difficultyBox')) name = el.classList.contains('extended') ? 'select/confirm-selection' : 'select/select-difficulty';
    else if (el.id === 'localRandom') { play('select/random-spin'); setTimeout(() => play('select/select-random'), 260); name = null; }
    else if (el.id === 'localPlay') name = 'select/confirm-selection';
    else if (el.matches('.backButton')) name = null; // leaveSelection plays screen-back
    else if (el.matches('.resultsBack')) name = 'ui/screen-back';
    else if (el.matches('input[type=checkbox]')) name = el.checked ? 'ui/check-on' : 'ui/check-off';
    else if (el.matches('.scoreEntry')) name = null;
    else if (el.matches('.rulesetTab,.sortHeader')) name = null; // ruleset-select-* / dropdown-open are played by their owners
    if (name) play(name, { variance: .01 });
    if (el.matches('.beatmapItem,.difficultyBox')) {
      const flash = document.createElement('span'); flash.className = 'activationFlash'; el.append(flash);
      anim(flash, [{ opacity: .4 }, { opacity: 0 }], 1000, 'OutQuint')?.finished.then(() => flash.remove(), () => flash.remove());
    }
  }, true);
  // Slider notches (OsuSliderBar): debounced ticks whose pitch follows the value.
  document.addEventListener('input', e => {
    const el = e.target; if (!el.matches?.('input[type=range]') || el.id === 'musicSeek') return;
    const v = (el.value - el.min) / ((el.max - el.min) || 1);
    play('ui/notch-tick', { pitch: .95 + v * .2, variance: .02, volume: .5, debounce: 30 });
  });

  /* ---------- Generic button press feel (OsuButton): 0.9 over 4 s, elastic release ---------- */
  const pressable = '.selectionAction,.backButton,.resultsFooter button,.pause-menu-content button,.browseCard button,.skinCard button,#browseMore,#browseRetry,#skinMore,.sidePanel button';
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest?.(pressable); if (!el || e.button !== 0) return;
    anim(el, [{ scale: .9 }], 4000, 'OutQuint');
    const release = () => { anim(el, [{ scale: 1 }], 1000, 'OutElastic'); anim(el, [{ filter: 'brightness(1.6)' }, { filter: 'brightness(1)' }], 500, 'OutQuint'); };
    window.addEventListener('pointerup', release, { once: true });
  });

  /* ---------- Screen-level transitions keyed off body classes ---------- */
  let previous = new Set(body.classList);
  new MutationObserver(() => {
    const now = new Set(body.classList), added = c => now.has(c) && !previous.has(c), removed = c => !now.has(c) && previous.has(c);
    const shell = now.has('shell-open') ? (window.osuShell?.active || '') : '';
    if (shell !== (body.dataset.shell || '')) { body.dataset.shell = shell; offsetScreen(shell); }
    if (added('shell-open')) {
      play('ui/settings-pop-in');
      document.querySelectorAll('.sidePanel.open .settingsNav button').forEach((b, i) => anim(b, [{ opacity: 0 }, { opacity: 1 }], 500, 'OutQuint', 50 + i * 30));
    }
    if (removed('shell-open')) play('ui/overlay-pop-out');
    if (added('browse-open')) openWaves();
    if (removed('browse-open')) closeWaves();
    // Skin listing: same WaveOverlayContainer, pink colour scheme.
    if (added('skins-open')) openWaves('skinBrowser', 333);
    if (removed('skins-open')) closeWaves('skinBrowser', 333);
    if (added('view-beatmaps')) {
      play('select/metadata-wedge-pop-in');
      // ScreenFooterButton.AppearFromBottom: 100 px -> 0, 240 ms OutCubic, 30 ms per button.
      document.querySelectorAll('.bottomBar .selectionAction').forEach((b, i) => anim(b, [{ translate: '0 100px', opacity: 0 }, { translate: '0 0', opacity: 1 }], 240, 'OutCubic', i * 30, { fill: 'backwards' }));
    }
    previous = now;
  }).observe(body, { attributes: true, attributeFilter: ['class'] });

  /* OsuGame screen offset: SIDE_OVERLAY_OFFSET_RATIO 0.05 x the open side overlay's width
   * (settings 570 units -> right, notifications 320 units -> left); the toolbar stays put. */
  const offsets = new WeakMap();
  function offsetScreen(shell) {
    const units = shell === 'settings' ? 28.5 : shell === 'notifications' ? -16 : 0, px = units * innerHeight / 768;
    for (const child of document.getElementById('main')?.children || []) {
      if (child.id === 'topBar') continue;
      const from = getComputedStyle(child).translate, previous = offsets.get(child);
      previous?.cancel();
      const a = child.animate([{ translate: from === 'none' ? '0px 0px' : from }, { translate: `${px}px 0px` }], { duration: reduced.matches ? 1 : 350, easing: ease('OutQuint'), fill: 'forwards' });
      offsets.set(child, a);
    }
  }

  /* WaveOverlayContainer: four waves rise (800 ms OutSine), then the content (800 ms OutQuint). */
  function openWaves(id = 'onlineBrowser', hue = 200) {
    play('ui/wave-pop-in');
    const host = document.getElementById(id), panel = host?.querySelector('.browsePanel'); if (!host || !panel) return;
    host.querySelector('.waveStack')?.remove();
    panel.getAnimations().forEach(a => a.cancel());
    const stack = document.createElement('div'); stack.className = 'waveStack'; stack.setAttribute('aria-hidden', 'true');
    // FullscreenOverlay (Blue scheme, hue 200): Light4, Light3, Dark4, Dark3.
    const waves = [[13, -930, `hsl(${hue} 40% 50%)`], [-7, -560, `hsl(${hue} 40% 70%)`], [4, -390, `hsl(${hue} 20% 20%)`], [-2, -220, `hsl(${hue} 20% 25%)`]];
    const scale = innerHeight / 768;
    waves.forEach(([rot, final, colour], i) => {
      const w = document.createElement('div'); w.className = 'wave'; w.style.background = colour; stack.append(w);
      anim(w, [{ transform: `translateY(${innerHeight * 1.1}px) rotate(${rot}deg)` }, { transform: `translateY(${innerHeight + final * scale}px) rotate(${rot}deg)` }], 800, 'OutSine', i * 30);
      setTimeout(() => anim(w, [{ opacity: 1 }, { opacity: 0 }], 500, 'OutQuint'), 900);
    });
    host.insertBefore(stack, panel);
    anim(panel, [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], 800, 'OutQuint', 150);
    setTimeout(() => stack.remove(), 1500);
  }

  /* WaveOverlayContainer.PopOut: content sinks (500 ms In) while the waves drop (500 ms InSine). */
  function closeWaves(id = 'onlineBrowser', hue = 200) {
    play('ui/overlay-big-pop-out');
    const host = document.getElementById(id), panel = host?.querySelector('.browsePanel'); if (!host || !panel) return;
    host.querySelector('.waveStack')?.remove();
    panel.getAnimations().forEach(a => a.cancel());
    const stack = document.createElement('div'); stack.className = 'waveStack'; stack.setAttribute('aria-hidden', 'true');
    const waves = [[13, -930, `hsl(${hue} 40% 50%)`], [-7, -560, `hsl(${hue} 40% 70%)`], [4, -390, `hsl(${hue} 20% 20%)`], [-2, -220, `hsl(${hue} 20% 25%)`]];
    const scale = innerHeight / 768;
    for (const [rot, final, colour] of waves) {
      const w = document.createElement('div'); w.className = 'wave'; w.style.background = colour; stack.append(w);
      // Drop well past the bottom: the waves are 150% tall and rotated, so 110% left a corner showing.
      anim(w, [{ transform: `translateY(${innerHeight + final * scale}px) rotate(${rot}deg)` }, { transform: `translateY(${innerHeight * 1.9}px) rotate(${rot}deg)` }], 500, 'InSine', 0, { fill: 'forwards' });
    }
    host.insertBefore(stack, panel);
    const sink = anim(panel, [{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(100%)', opacity: 1 }], 500, 'In', 0, { fill: 'forwards' });
    const done = () => { stack.remove(); if (!host.classList.contains('open')) host.hidden = true; };
    if (sink) sink.finished.then(done, done); else done();
  }

  /* Leaderboard rows slide in from -20 px, staggered (BeatmapLeaderboardWedge). */
  const board = document.getElementById('leaderboardList');
  if (board) new MutationObserver(records => {
    if (!records.some(r => r.addedNodes.length)) return;
    const rows = [...board.children];
    board.style.setProperty('--rows', Math.min(rows.length, 12));
    rows.forEach((row, i) => {
      row.style.setProperty('--i', i);
      // Grade side TrianglesV2 (SpawnRatio 2, Velocity 0.7), transparent -> rank colour darkened.
      const right = row.querySelector('.entryRight');
      if (right && !right.querySelector('.rowTriangles')) {
        const host = document.createElement('span'); host.className = 'rowTriangles'; host.setAttribute('aria-hidden', 'true'); right.prepend(host);
        const rank = getComputedStyle(row).getPropertyValue('--rank').trim() || '#02b5c3';
        new Triangles(host, { spawn: 2, velocity: .7, units: 50, horizontal: true, colours: [withAlpha(rank, 0), withAlpha(`color-mix(in srgb, ${rank} 80%, #000)`, 1)] });
      }
      anim(row, [{ opacity: 0, left: '-20px' }, { opacity: 1, left: '0px' }], 300, 'OutQuint', i * 50);
      if (i < 8 && !row.classList.contains('placeholder')) setTimeout(() => play('select/leaderboard-score', { pitch: 1 + i * .05, volume: .5 }), i * 50);
    });
    const placeholder = board.querySelector('.placeholder');
    if (placeholder) { anim(placeholder, [{ scale: .8 }, { scale: 1 }], 900, 'OutQuint'); anim(placeholder, [{ opacity: 0 }, { opacity: 1 }], 300, 'OutQuint'); }
  }).observe(board, { childList: true });

  /* Notifications: slide from the right with a light flash (Notification.cs). */
  function watchHidden(id, onShow) {
    const el = document.getElementById(id); if (!el) return;
    new MutationObserver(() => { if (!el.hidden) onShow(el); }).observe(el, { attributes: true, attributeFilter: ['hidden'] });
  }
  const notify = el => {
    play(/error|failed/i.test(el.textContent) ? 'ui/notification-error' : 'ui/notification-default');
    anim(el, [{ boxShadow: 'inset 0 0 0 999px #ffffff40' }, { boxShadow: 'inset 0 0 0 999px #ffffff00' }], 2000, 'OutQuart');
  };
  watchHidden('starterStatus', notify); watchHidden('toast', notify);

  /* Pause: looping pause music fading in over 200 ms (GameplayMenuOverlay). */
  let pauseLoop = null;
  const pauseMenu = document.getElementById('pause-menu');
  if (pauseMenu) new MutationObserver(async () => {
    if (!pauseMenu.hidden && !pauseLoop) {
      const loop = pauseLoop = await play('gameplay/pause-loop', { loop: true, volume: 0 });
      if (loop && pauseLoop === loop) { const t = ctx.currentTime; loop.gain.gain.linearRampToValueAtTime(.8, t + .2); }
      if (loop && pauseMenu.hidden) { loop.stop(0); pauseLoop = null; }
    } else if (pauseMenu.hidden && pauseLoop) { pauseLoop.stop(200); pauseLoop = null; }
  }).observe(pauseMenu, { attributes: true, attributeFilter: ['hidden'] });

  /* Volume overlay: notch ticks as the value changes. */
  window.addEventListener('osu:volume-changed', e => play('ui/notch-tick', { pitch: .95 + e.detail.value * .2, volume: .5, debounce: 30 }));

  /* Difficulty panels carry TrianglesV2 (PanelBeatmap: ScaleAdjust 1.2, Thickness 0.01,
   * Velocity 0.3, vertical gradient star colour 25% -> 0) and a pulsing selection layer.
   * Only the selected set owns triangle layers; they are destroyed when the selection moves,
   * so scrolling/browsing never accumulates animated layers. */
  let decoratedSet = null, syncQueued = false;
  function undecorate(set) {
    set.querySelectorAll('.panelTriangles').forEach(c => { byHost.get(c)?.destroy(); c.remove(); });
    set.querySelectorAll('.panelPulse').forEach(n => n.remove());
  }
  function syncPanels() {
    syncQueued = false;
    const set = body.classList.contains('view-beatmaps') && !body.classList.contains('gaming') ? document.querySelector('.mapSet.selected') : null;
    if (decoratedSet && decoratedSet !== set) { undecorate(decoratedSet); decoratedSet = null; }
    if (!set) return;
    decoratedSet = set;
    const item = set.querySelector(':scope > .beatmapItem');
    if (item && !item.querySelector(':scope > .panelPulse')) item.append(Object.assign(document.createElement('span'), { className: 'panelPulse' }));
    for (const box of set.querySelectorAll('.difficultyBox')) {
      if (!box.querySelector(':scope > .panelPulse')) box.append(Object.assign(document.createElement('span'), { className: 'panelPulse' }));
      if (box.querySelector(':scope > .panelTriangles')) continue;
      const host = document.createElement('span'); host.className = 'panelTriangles'; host.setAttribute('aria-hidden', 'true'); box.prepend(host);
      const colour = getComputedStyle(box).getPropertyValue('--difficulty').trim() || '#66ccff';
      new Triangles(host, { thickness: .01, scale: 1.2, velocity: .3, units: 45, colours: [withAlpha(colour, .25), withAlpha(colour, 0)] });
    }
  }
  const queueSync = () => { if (!syncQueued) { syncQueued = true; requestAnimationFrame(syncPanels); } };
  const list = document.querySelector('.beatmapListContainer');
  if (list) new MutationObserver(records => {
    if (records.some(r => r.type === 'childList' || (r.target.classList?.contains('mapSet') && r.attributeName === 'class'))) queueSync();
  }).observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  new MutationObserver(queueSync).observe(body, { attributes: true, attributeFilter: ['class'] });

  /* Settings: mark the section nearest the top of the scroll area as current (SettingsSection dim). */
  let markQueued = false;
  function markSettings() {
    markQueued = false; const scroll = document.querySelector('.settingsScroll'); if (!scroll) return;
    const top = scroll.getBoundingClientRect().top; let current = null;
    for (const section of scroll.querySelectorAll('.settingsSection')) if (!current || section.getBoundingClientRect().top - top <= 80) current = section;
    scroll.classList.add('tracking');
    scroll.querySelectorAll('.settingsSection').forEach(section => section.classList.toggle('current', section === current));
  }
  const queueMark = () => { if (!markQueued) { markQueued = true; requestAnimationFrame(markSettings); } };
  document.addEventListener('scroll', e => { if (e.target.classList?.contains('settingsScroll')) queueMark(); }, { capture: true, passive: true });
  new MutationObserver(queueMark).observe(body, { attributes: true, attributeFilter: ['class'] });

  window.osuFx = { withAlpha, ease, anim, play, load, damp, Triangles, E, reduced };
})();
