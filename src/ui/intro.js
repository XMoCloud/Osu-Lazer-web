(() => {
  const intro = document.getElementById('intro'), music = document.getElementById('bgm');
  const WORDS = [[200, 'wel'], [400, 'welcome'], [700, 'welcome to'], [900, 'welcome to lazer!']];
  const TRACK_OFFSET = 390, GLITCH = 1060, RULESETS = 1450, RULESETS_2 = 1650, RULESETS_3 = 1850, LOGO = 2080, LOGO_LENGTH = 920, END = LOGO + LOGO_LENGTH, PREWARM = 1450;
  const TRIANGLE_INTERVAL = 22, TRIANGLE_LIFE = 120, TRIANGLE_POOL = Math.ceil(TRIANGLE_LIFE / TRIANGLE_INTERVAL) + 1;
  const REVEAL = {
    highlight: {
      ringOuter: [.039, .043, .051, .067, .09, .133, .22, .384, .549, .718, .847],
      ringInner: [.02, .024, .027, .027, .031, .031, .031, .035, .035, .035, .039],
      oOuter: [.02, .027, .039, .043, .063, .086, .122, .255, .463, .667, .847],
      oInner: [.161, .161, .161, .161, .161, .161, .161, .161, .161, .161, .161],
      s: [.02, .02, .02, .02, .027, .043, .059, .086, .216, .553, .847],
      u: [.02, .02, .024, .027, .027, .039, .051, .098, .204, .545, .788],
      bar: [.02, .02, .02, .02, .02, .024, .051, .086, .2, .541, .827],
      dot: [.02, .02, .02, .027, .035, .039, .047, .082, .2, .518, .8]
    },
    background: {
      ringOuter: [.118, .141, .173, .208, .275, .349, .439, .569, .686, .827, .949],
      ringInner: [.02, .024, .035, .039, .051, .059, .067, .078, .09, .102, .118],
      oOuter: [.129, .149, .204, .271, .341, .447, .514, .651, .725, .82, .929],
      oInner: [.016, .016, .02, .02, .031, .059, .075, .086, .094, .106, .114],
      s: [.02, .039, .067, .106, .137, .216, .325, .471, .624, .761, .929],
      u: [.02, .035, .068, .102, .141, .208, .307, .459, .616, .737, .929],
      bar: [.02, .047, .067, .102, .133, .18, .302, .443, .616, .769, .929],
      dot: [.02, .039, .067, .098, .145, .231, .318, .51, .639, .769, .914]
    }
  };
  const SVG = 'http://www.w3.org/2000/svg';
  const inQuad = t => t * t, inQuint = t => t ** 5, clamp = t => Math.min(1, Math.max(0, t));

  const stage = document.createElement('div');
  stage.className = 'introStage'; stage.hidden = true; stage.setAttribute('aria-hidden', 'true');
  stage.innerHTML = '<svg class="introTriangles"></svg><div class="introWelcome"></div>'
    + '<div class="introRulesets"><div class="introRulesetFlow"></div></div><div class="introLogo"></div>';
  intro.append(stage);
  const triangleHost = stage.querySelector('.introTriangles'), welcome = stage.querySelector('.introWelcome');
  const rulesets = stage.querySelector('.introRulesets'), flow = stage.querySelector('.introRulesetFlow'), logoHost = stage.querySelector('.introLogo');
  for (const icon of document.querySelectorAll('#topBar .rulesetTab svg')) flow.append(icon.cloneNode(true));
  const triangles = Array.from({ length: TRIANGLE_POOL }, () => triangleHost.appendChild(document.createElementNS(SVG, 'path')));

  const strokes = [];
  const logoReady = fetch('assets/lazer/intro-logo.svg').then(response => {
    if (!response.ok) throw new Error(`Intro logo request failed (${response.status}).`);
    return response.text();
  }).then(text => {
    const source = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    const shapes = [...source.querySelectorAll('[data-profile]')].filter(shape => REVEAL.highlight[shape.getAttribute('data-profile')]);
    if (!shapes.length) throw new Error('Intro logo has no drawable outlines.');
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', source.getAttribute('viewBox'));
    for (const layer of ['highlight', 'background']) {
      const group = svg.appendChild(document.createElementNS(SVG, 'g'));
      group.setAttribute('class', layer);
      for (const shape of shapes) {
        const copy = group.appendChild(document.importNode(shape, true));
        copy.setAttribute('pathLength', '1');
        strokes.push({ node: copy, curve: REVEAL[layer][shape.getAttribute('data-profile')] });
      }
    }
    logoHost.append(svg);
  }).catch(error => console.warn(error));

  function revealed(curve, progress) {
    if (progress < curve[0]) return 0;
    let i = 0;
    while (i < 10 && progress >= curve[i + 1]) i++;
    return i === 10 ? 1 : (i + (progress - curve[i]) / (curve[i + 1] - curve[i])) / 10;
  }
  function random(seed) {
    let a = seed * 2654435761 >>> 0;
    return () => { a = a + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  let unit = 1, areaWidth = 0, areaHeight = 0, logoSize = 0;
  function measure() {
    unit = Math.min(innerWidth / 1024, innerHeight / 768);
    areaWidth = innerWidth * .4; areaHeight = innerHeight * .16;
    triangleHost.setAttribute('viewBox', `0 0 ${areaWidth} ${areaHeight}`);
    stage.style.setProperty('--u', unit + 'px');
  }
  function measureLogo() {
    const menuLogo = document.getElementById('logoVisual')?.offsetWidth || Math.min(Math.min(innerWidth, innerHeight) * .68, 740);
    logoSize = menuLogo * .85 * (966 / 1024) / (.4 * (966 / 969.8));
    logoHost.style.width = logoHost.style.height = logoSize + 'px';
  }

  function triangle(index) {
    const next = random(index + 1), x = next() * areaWidth, y = next() * areaHeight, outline = next() < .5, size = (next() + .2) * 80 * unit;
    const outer = `M${x + size / 2} ${y}L${x} ${y + size}L${x + size} ${y + size}Z`;
    if (!outline || size <= 5 * unit) return outer;
    const inset = 2.5 * unit, inner = size - 5 * unit, ix = x + inset, iy = y + inset;
    return outer + `M${ix + inner / 2} ${iy}L${ix} ${iy + inner}L${ix + inner} ${iy + inner}Z`;
  }
  function renderTriangles(t) {
    const active = t >= GLITCH && t < RULESETS;
    triangleHost.style.display = active ? '' : 'none';
    if (!active) return;
    const newest = Math.floor((t - GLITCH) / TRIANGLE_INTERVAL);
    triangles.forEach((node, slot) => {
      const index = newest - slot, age = t - (GLITCH + index * TRIANGLE_INTERVAL);
      if (index < 0 || age >= TRIANGLE_LIFE) { node.style.display = 'none'; return; }
      if (node.dataset.index !== String(index)) { node.dataset.index = index; node.setAttribute('d', triangle(index)); }
      node.style.display = ''; node.style.opacity = 1 - age / TRIANGLE_LIFE;
    });
  }
  function renderWelcome(t) {
    const word = WORDS.findLast(([at]) => t >= at);
    const visible = word && t < RULESETS;
    welcome.style.display = visible ? '' : 'none';
    if (!visible) return;
    if (welcome.textContent !== word[1]) welcome.textContent = word[1];
    const spacing = (t < WORDS[3][0] ? 5 : 5 + 45 * clamp((t - WORDS[3][0]) / 5000)) * unit;
    welcome.style.letterSpacing = spacing + 'px';
    welcome.style.marginRight = -spacing + 'px';
  }
  function renderRulesets(t) {
    const visible = t >= RULESETS && t < LOGO;
    rulesets.style.display = visible ? '' : 'none';
    if (!visible) return;
    const outer = t < RULESETS_3 ? 1 - .2 * (t - RULESETS) / 1000 : .92 + .38 * clamp((t - RULESETS_3) / 1000);
    const [scale, spacing] = t < RULESETS_2 ? [1, 200] : t < RULESETS_3 ? [2, 30] : [4, 10];
    flow.style.gap = spacing * unit + 'px';
    rulesets.style.transform = `translate(-50%, -50%) scale(${outer * scale})`;
  }
  function renderLogo(t) {
    const visible = t >= LOGO && t < END && strokes.length > 0;
    logoHost.style.display = visible ? '' : 'none';
    if (!visible) return;
    const elapsed = t - LOGO, shrinkStart = LOGO_LENGTH * .7;
    const container = 1.2 - .2 * inQuad(clamp(elapsed / LOGO_LENGTH));
    const logo = elapsed < shrinkStart ? 1.2 : 1.2 - .8 * inQuint(clamp((elapsed - shrinkStart) / (LOGO_LENGTH * .3)));
    logoHost.style.transform = `translate(-50%, -50%) scale(${container * logo})`;
    const progress = elapsed / LOGO_LENGTH;
    for (const stroke of strokes) stroke.node.style.strokeDashoffset = 1 - revealed(stroke.curve, progress);
  }

  let frame = 0, started = 0, offset = null, callbacks = null, prewarmed = false, measuredLogo = false;
  function now() {
    const wall = performance.now();
    if (!music.paused && music.currentTime > 0) {
      const target = wall - music.currentTime * 1000;
      offset = offset === null || Math.abs(target - offset) > 40 ? target : offset + (target - offset) * .1;
    }
    const context = window.osuMenuAudio?.context, latency = ((context?.outputLatency || 0) + (context?.baseLatency || 0)) * 1000;
    return wall - (offset ?? started) - TRACK_OFFSET - latency;
  }
  function tick() {
    frame = 0;
    const t = now();
    if (!prewarmed && t >= PREWARM) { prewarmed = true; callbacks?.onPrewarm?.(); }
    if (!measuredLogo && t >= LOGO) { measuredLogo = true; measureLogo(); }
    if (t >= END) { const done = callbacks?.onEnd; stop(); done?.(); return; }
    renderWelcome(t); renderTriangles(t); renderRulesets(t); renderLogo(t);
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    cancelAnimationFrame(frame); frame = 0; callbacks = null;
    stage.hidden = true;
    removeEventListener('resize', measure);
  }
  async function play(options = {}) {
    stop();
    await logoReady;
    callbacks = options; started = performance.now(); offset = null; prewarmed = false; measuredLogo = false;
    measure(); addEventListener('resize', measure);
    stage.hidden = false;
    tick();
  }
  window.osuIntro = { play, stop, get running() { return callbacks !== null; } };
})();
