/* Main menu beat effects after osu!lazer's OsuLogo, MenuSideFlashes, KiaiMenuFountains
 * and SongTicker. Beat events come from visualizer.js (`osu:beat`).
 */
(() => {
  const fx = window.osuFx, body = document.body, main = document.getElementById('main');
  const visual = document.getElementById('logoVisual'), logo = document.getElementById('logo');
  if (!fx || !visual || !logo) return;
  const EARLY = 60, menuVisible = () => !body.classList.contains('gaming') && !body.classList.contains('view-beatmaps') && main.classList.contains('active');

  /* Logo face: pink gradient disc + TrianglesV2 + additive flash, under lazer's white logo texture. */
  const face = document.createElement('div'); face.className = 'logoFace'; face.setAttribute('aria-hidden', 'true');
  face.innerHTML = '<span class="triHost"></span><div class="logoFlash"></div>';
  visual.insertBefore(face, logo);
  for (const img of [logo, document.getElementById('logoRipple'), document.getElementById('logoBeatRipple')]) if (img) img.src = 'assets/lazer/logo.png';
  const flash = face.querySelector('.logoFlash');
  // OsuLogo: TrianglesV2 { Thickness 0.009, ScaleAdjust 3, SpawnRatio 1.4 } on the 512-unit logo (texture loaded at half scale).
  const triangles = new fx.Triangles(face.querySelector('.triHost'), { thickness: .009, scale: 3, spawn: 1.4, units: 512, colours: ['#ff66ab', '#b6346f'], velocity: .5 });
  const PAUSED = .5;
  triangles.onUpdate = ms => {
    const audio = window.osuMenuAudio, kiai = window.osuVisualizer?.kiai;
    triangles.velocity = audio?.playing ? fx.damp(triangles.velocity, PAUSED * (kiai ? 4 : 2), .995, ms) : fx.damp(triangles.velocity, PAUSED, .9, ms);
  };

  /* Click flash: 0.4 → 0 over 1500 ms OutExpo (OsuLogo.OnClick). */
  logo.addEventListener('click', () => fx.anim(flash, [{ opacity: .4 }, { opacity: 0 }], 1500, 'OutExpo'));

  /* Side flashes (MenuSideFlashes): additive blue bars, alpha from amplitude. */
  const sides = ['left', 'right'].map(side => { const d = document.createElement('div'); d.className = 'sideFlash ' + side; d.setAttribute('aria-hidden', 'true'); main.append(d); return d; });
  const DEAD = .25, ALPHA_MUL = (1 - DEAD) / .55, KIAI_MUL = (1 - DEAD * .95) / .8;
  function sideFlash(node, beatLength, kiai, amp) {
    const alpha = Math.min(1, Math.max(.1, .1 + (amp - DEAD) / (kiai ? KIAI_MUL : ALPHA_MUL)));
    const a = node.animate([{ opacity: 0 }, { opacity: alpha }], { duration: 65, easing: 'ease-out', fill: 'forwards' });
    a.onfinish = () => node.animate([{ opacity: alpha }, { opacity: 0 }], { duration: beatLength, easing: 'ease-in', fill: 'forwards' });
  }

  
  const fountainLayer = document.createElement('div'); fountainLayer.className = 'starFountains'; fountainLayer.setAttribute('aria-hidden', 'true'); main.append(fountainLayer);
  const pool = [], POOL_MAX = 320;
  let particles = [], spewers = [], fountainFrame = 0;
  const rnd = v => (Math.random() * 2 - 1) * v;
  function starNode() {
    const node = pool.pop() || Object.assign(document.createElement('img'), { src: 'assets/lazer/fountain-star.png', alt: '' });
    if (!node.isConnected) fountainLayer.append(node);
    node.style.display = ''; return node;
  }
  function shoot() {
    const dir = Math.floor(Math.random() * 3) - 1, t = performance.now();
    spewers = [{ x: 250, dir: dir === 0 ? 0 : dir === -1 ? 1 : -1, start: t }, { x: -250, dir: dir === 0 ? 0 : dir === -1 ? -1 : 1, start: t }];
    fx.play('menu/osu-logo-swoosh', { volume: .4 });
    if (!fountainFrame) fountainFrame = requestAnimationFrame(fountainLoop);
  }
  let lastSpawn = 0;
  function fountainLoop(now) {
    const W = innerWidth, H = innerHeight, k = H / 768;
    if (now - lastSpawn > 1000 / 240) {
      const count = Math.min(6, Math.floor((now - lastSpawn) / (1000 / 240))); lastSpawn = now;
      for (const s of spewers) if (now - s.start < 800) for (let i = 0; i < count && particles.length < POOL_MAX; i++) {
        particles.push({ node: starNode(), x0: s.x < 0 ? W + s.x * k : s.x * k, y0: H + 50 * k, born: now, life: 300 + Math.random() * 700,
          vx: (s.dir * 500 * (1 - 2 * (now - s.start) / 800) + rnd(60)) * k, vy: (-1400 + rnd(100)) * k, a0: rnd(4), a1: rnd(2), s1: 2.2 + rnd(.4) });
      }
    }
    particles = particles.filter(p => {
      if (now - p.born < p.life) return true;
      p.node.style.display = 'none'; pool.push(p.node); return false;
    });
    for (const p of particles) {
      const t = (now - p.born) / 1000, prog = (now - p.born) / p.life;
      const x = p.x0 + p.vx * t, y = p.y0 + p.vy * t + .5 * 800 * k * t * t, scale = (1 + (p.s1 - 1) * prog) * .5 * k;
      p.node.style.opacity = (1 - prog).toFixed(3);
      p.node.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(p.a0 + (p.a1 - p.a0) * prog).toFixed(3)}rad) scale(${scale.toFixed(3)})`;
    }
    fountainFrame = particles.length || spewers.some(s => now - s.start < 800) ? requestAnimationFrame(fountainLoop) : 0;
  }

  /* Beat handling: heartbeat samples, logo flash in kiai, side flashes, triangle kicks, fountains. */
  let hovered = false, wasKiai = false;
  logo.addEventListener('mouseenter', () => { hovered = true; });
  logo.addEventListener('mouseleave', () => { hovered = false; });
  document.addEventListener('osu:beat', e => {
    const { length, amplitude: amp = .5, kiai, index = 0 } = e.detail, beatLength = Math.max(1, length || 500);
    const downbeat = index % 4 === 0;
    if (kiai && !wasKiai && menuVisible() && !fx.reduced.matches) shoot();
    wasKiai = kiai;
    setTimeout(() => { triangles.velocity += amp * (kiai ? 6 : 3); }, EARLY);
    if (body.classList.contains('gaming')) return;
    if (hovered && !body.classList.contains('view-beatmaps')) {
      if (downbeat) fx.play('menu/osu-logo-downbeat');
      else fx.play('menu/osu-logo-heartbeat', { pitch: 1, variance: .1 });
    }
    if (kiai) {
      const a = flash.animate([{ opacity: 0 }, { opacity: .2 * amp }], { duration: EARLY, easing: 'ease-out', fill: 'forwards' });
      a.onfinish = () => flash.animate([{ opacity: .2 * amp }, { opacity: 0 }], { duration: beatLength, fill: 'forwards' });
      fx.anim(document.getElementById('logoSpectrum'), [{ opacity: Math.min(1, .5 * 1.8 * amp) }, { opacity: '' }], beatLength, 'None');
    }
    if (menuVisible() && !fx.reduced.matches) {
      if (kiai ? index % 2 === 0 : downbeat) sideFlash(sides[0], beatLength, kiai, amp);
      if (kiai ? index % 2 === 1 : downbeat) sideFlash(sides[1], beatLength, kiai, amp);
    }
    // Panel.PulsatingBox: selected/expanded panels flash 0.4 -> 0.8 (40 ms) -> 0.4 (beat, min 250 ms).
    // Set panels (depth 1) flash every 2 beats in 4/4, difficulties every beat.
    if (body.classList.contains('view-beatmaps')) {
      let len = beatLength; while (len < 250) len *= 2;
      const pulse = node => {
        const a = node.animate([{ opacity: .4 }, { opacity: .8 }], { duration: 40, easing: 'ease-out', fill: 'forwards' });
        a.onfinish = () => node.animate([{ opacity: .8 }, { opacity: .4 }], { duration: len, easing: fx.ease('Out'), fill: 'forwards' });
      };
      if (index % 2 === 0) document.querySelectorAll('.mapSet.selected > .beatmapItem > .panelPulse').forEach(pulse);
      document.querySelectorAll('.mapSet.selected .difficultyBox.extended > .panelPulse').forEach(pulse);
    }
  });

  /* Beatmap background on the main menu (fan addition, not a lazer feature): the menu starts on
   * the default triangles background; once a beatmap track plays, its cover cross-fades in
   * (800 ms) and follows every later track change. Two layers alternate so the old cover stays
   * under the new one until it is fully opaque; the image is decoded before the fade starts. */
  const coverLayers = [...document.querySelectorAll('#menuCover > span')];
  let coverFront = 0, coverUrl = '', coverToken = 0;
  async function showCover(url) {
    if (!url || url === coverUrl || coverLayers.length < 2) return;
    coverUrl = url; const token = ++coverToken;
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { return; }
    if (token !== coverToken) return;
    const next = coverLayers[1 - coverFront], prev = coverLayers[coverFront];
    next.style.backgroundImage = `url("${url}")`;
    next.style.zIndex = 1; prev.style.zIndex = 0;
    document.getElementById('menuCover').classList.add('active');
    const a = fx.anim(next, [{ opacity: 0 }, { opacity: 1 }], fx.reduced.matches ? 0 : 800, 'OutQuint', 0, { fill: 'forwards' });
    coverFront = 1 - coverFront;
    const done = () => { if (token === coverToken) { prev.getAnimations().forEach(x => x.cancel()); prev.style.opacity = 0; } };
    a?.finished ? a.finished.then(done, () => {}) : done();
  }
  document.addEventListener('osu:track-changed', e => { const t = e.detail; if (t && !t.intro && t.mapId != null && t.cover) showCover(t.cover); });

  /* Song ticker (SongTicker): fade in 400 ms, hold 4 s, fade out 800 ms. */
  const ticker = document.createElement('div'); ticker.id = 'songTicker'; ticker.setAttribute('aria-live', 'polite');
  ticker.innerHTML = '<div class="tickerTitle"></div><div class="tickerArtist"></div>'; main.append(ticker);
  document.addEventListener('osu:track-changed', e => {
    const t = e.detail; if (!t?.title || t.reason === 'intro' || !menuVisible()) return;
    ticker.querySelector('.tickerTitle').textContent = t.title; ticker.querySelector('.tickerArtist').textContent = t.artist || '';
    ticker.getAnimations().forEach(a => a.cancel());
    ticker.animate([{ opacity: 0, offset: 0 }, { opacity: 1, offset: 400 / 5200 }, { opacity: 1, offset: 4400 / 5200 }, { opacity: 0, offset: 1 }], { duration: 5200, fill: 'forwards' });
  });
})();
