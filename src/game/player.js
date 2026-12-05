import setPlayerActions from "./input.js";
import SliderMesh from "./slider-renderer.js";
import ScoreOverlay from "./hud/score.js";
import LoadingMenu from "./hud/loader.js";
import BreakOverlay from "./hud/break.js";
import Storyboard from "./storyboard.js";
import AudioEngine from "./audio.js";

"use strict";

    function clamp01(a) { return Math.min(1, Math.max(0, a)); }
    function repeatclamp(a) { a %= 2; return a > 1 ? 2 - a : a; }

    
    const FILL_ALPHA_CIRCLE = 0.7;        

    const SVG_NS = "http://www.w3.org/2000/svg";
    const XLINK_NS = "http://www.w3.org/1999/xlink";
    
    let cursorPortal = null, cursorNode = null, cursorMiddleNode = null;
    /* Cursor look; replaced by configureCursor() once the skin is prepared. */
    const cursorLook = { url: 'assets/cursor.png', size: 0, middle: null, trail: null, continuous: true, rotate: false, expand: true, centre: true, builtin: true, quality: 'high' };
    const trail = { pool: [], next: 0, lastX: NaN, lastY: NaN, lastEmit: 0, size: 0 };
    const DEFAULT_TRAIL = 'radial-gradient(circle, rgba(255,255,255,.95) 0 18%, rgba(170,210,255,.55) 34%, rgba(120,170,255,0) 68%)';

    function ensureCursorPortal() {
      if(document.body.classList.contains('results-visible'))return cursorPortal;
      if (cursorPortal) { cursorPortal.style.display = ''; return cursorPortal; }

      cursorPortal = document.createElement("div");
      cursorPortal.id='cursorPortal';
      Object.assign(cursorPortal.style, {
        position: "fixed",
        left: "0", top: "0",
        width: "100vw", height: "100vh",
        pointerEvents: "none",
        zIndex: "2147483647",
        isolation: "isolate",
        contain: "strict"
      });
      document.body.appendChild(cursorPortal);

      const img = new Image();
      img.id = "cursor";
      img.decoding = "async";
      img.alt = "";
      cursorNode = img;
      Object.assign(cursorNode.style, {
        position: "absolute", left: "0", top: "0",
        transform: "translate(-9999px, -9999px)",
        willChange: "transform", pointerEvents: "none", zIndex: "2", maxWidth: "none"
      });
      cursorMiddleNode = new Image();
      cursorMiddleNode.alt = "";
      Object.assign(cursorMiddleNode.style, { position: "absolute", left: "0", top: "0", transform: "translate(-9999px, -9999px)", pointerEvents: "none", zIndex: "3", maxWidth: "none", display: "none" });
      cursorPortal.append(cursorNode, cursorMiddleNode);
      applyCursorLook();
      return cursorPortal;
    }

    /* Use the prepared skin's cursor, cursormiddle and cursortrail (with skin.ini
     * CursorRotate / CursorExpand / CursorCentre) and the trail quality setting. */
    function configureCursor(textures, ini, builtin, quality) {
      cursorLook.builtin = builtin;
      cursorLook.url = textures.cursor?.url || 'assets/cursor.png';
      cursorLook.w = textures.cursor?.w || 128;
      cursorLook.h = textures.cursor?.h || 128;
      cursorLook.middle = textures.middle && !textures.middle.empty ? textures.middle : null;
      cursorLook.trail = textures.trail && !textures.trail.empty ? textures.trail : null;
      cursorLook.continuous = builtin || !!cursorLook.middle;
      cursorLook.rotate = !builtin && ini.cursorRotate;
      cursorLook.expand = builtin || ini.cursorExpand;
      cursorLook.centre = builtin || ini.cursorCentre;
      cursorLook.quality = quality || 'high';
      applyCursorLook();
    }

    function applyCursorLook() {
      if (!cursorNode) return;
      cursorNode.src = cursorLook.url;
      cursorMiddleNode.style.display = cursorLook.middle ? '' : 'none';
      if (cursorLook.middle) cursorMiddleNode.src = cursorLook.middle.url;
      cursorNode.dataset.scale = '';
      // Rebuild the trail pool: a fixed set of nodes moved with transform + opacity only.
      for (const node of trail.pool) node.el.remove();
      trail.pool = []; trail.next = 0; trail.lastX = trail.lastY = NaN;
      const count = cursorLook.quality === 'off' ? 0 : cursorLook.quality === 'low' ? (cursorLook.continuous ? 14 : 6) : (cursorLook.continuous ? 48 : 16);
      const background = cursorLook.trail ? `url("${cursorLook.trail.url}") center / 100% 100% no-repeat` : DEFAULT_TRAIL;
      for (let i = 0; i < count; i++) {
        const el = document.createElement('div');
        el.style.cssText = `position:absolute;left:0;top:0;pointer-events:none;opacity:0;z-index:1;background:${background}`;
        cursorPortal.insertBefore(el, cursorNode);
        trail.pool.push({ el, born: -1e9, alive: false, opacity: '0' });
      }
      trail.sized = false;
    }

    function pxHalf(node) {
      const ow = parseFloat(node.style.width) || node.width || 64;
      return ow / 2;
    }

    function osuToViewportPx(x, y, gfx) {
      return {
        x: gfx.xoffset + (x / 512) * gfx.width,
        y: gfx.yoffset + (y / 384) * gfx.height
      };
    }

    const MAX_CURSOR = 128, CURSOR_EXPAND = 1.3;
    const hardware = { key: '', normal: '', pressed: '', value: '', sources: new Map() };

    function readDataUrl(url) {
      if (!hardware.sources.has(url)) hardware.sources.set(url, fetch(url).then(response => response.blob()).then(blob => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      })));
      return hardware.sources.get(url);
    }
    function cursorImage(art, middle, w, h, scale) {
      const sw = w * scale, sh = h * scale;
      const bw = Math.min(MAX_CURSOR, Math.ceil(sw)), bh = Math.min(MAX_CURSOR, Math.ceil(sh));
      const hx = cursorLook.centre ? Math.round(bw / 2) : 0, hy = cursorLook.centre ? Math.round(bh / 2) : 0;
      const place = (href, iw, ih, x, y) => `<image href="${href}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${iw.toFixed(2)}" height="${ih.toFixed(2)}" preserveAspectRatio="none"/>`;
      let body = cursorLook.centre ? place(art, sw, sh, hx - sw / 2, hy - sh / 2) : place(art, sw, sh, 0, 0);
      if (middle) body += place(middle.href, middle.w, middle.h, hx - middle.w / 2, hy - middle.h / 2);
      if (sw > bw || sh > bh) {
        const r = Math.min(bw, bh) / (cursorLook.centre ? 2 : 1);
        body = `<defs><radialGradient id="f" gradientUnits="userSpaceOnUse" cx="${hx}" cy="${hy}" r="${r}"><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`
          + `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${bw}" height="${bh}"><rect width="${bw}" height="${bh}" fill="url(#f)"/></mask></defs><g mask="url(#m)">${body}</g>`;
      }
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${bw}" height="${bh}" viewBox="0 0 ${bw} ${bh}">${body}</svg>`;
      return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hx} ${hy}, auto`;
    }
    function prepareHardwareCursor(w, h, mw, mh) {
      const key = `${cursorLook.url}|${cursorLook.middle?.url || ''}|${w.toFixed(1)}x${h.toFixed(1)}|${cursorLook.centre}|${cursorLook.expand}`;
      if (hardware.key === key) return;
      hardware.key = key; hardware.normal = hardware.pressed = '';
      Promise.all([readDataUrl(cursorLook.url), cursorLook.middle ? readDataUrl(cursorLook.middle.url) : null]).then(([art, middleArt]) => {
        if (hardware.key !== key) return;
        const middle = middleArt && { href: middleArt, w: mw, h: mh };
        hardware.normal = cursorImage(art, middle, w, h, 1);
        hardware.pressed = cursorLook.expand ? cursorImage(art, middle, w, h, CURSOR_EXPAND) : hardware.normal;
      }).catch(() => {});
    }
    function setHardwareCursor(value) {
      if (hardware.value === value) return;
      hardware.value = value;
      const area = document.getElementById('game-area');
      if (value) area?.style.setProperty('--game-cursor', value); else area?.style.removeProperty('--game-cursor');
      cursorNode.style.visibility = cursorMiddleNode.style.visibility = value ? 'hidden' : '';
    }
    const usesHardwareCursor = game => game.hardwareCursor !== false && !cursorLook.rotate && (cursorLook.centre || !cursorLook.middle)
      && !document.pointerLockElement && !window.osuTouch?.() && !game.replay;

    let cursorScale = 1, cursorOrigin = '';
    function updateCursorPortal(game, gfx) {
      if (!cursorPortal || !cursorNode) return;
      const mul = Math.max(.5, Math.min(2, game.cursorSize || 1));
      // Built-in cursor keeps its tuned size; skin cursors follow osu! (1 SD px at 768p).
      const ui = window.innerHeight / 768;
      const w = cursorLook.builtin ? 64 * mul * 2.3 : cursorLook.w * ui * mul;
      const h = cursorLook.builtin ? w : cursorLook.h * ui * mul;
      if (cursorNode.dataset.scale !== `${w}x${h}`) {
        cursorNode.style.width = w + 'px'; cursorNode.style.height = h + 'px'; cursorNode.dataset.scale = `${w}x${h}`;
        if (cursorLook.middle) { cursorMiddleNode.style.width = cursorLook.middle.w * ui * mul + 'px'; cursorMiddleNode.style.height = cursorLook.middle.h * ui * mul + 'px'; }
        trail.size = cursorLook.trail ? cursorLook.trail.w * ui * mul : w * 0.42;
        trail.sizeH = cursorLook.trail ? cursorLook.trail.h * ui * mul : w * 0.42;
        trail.sized = false;
      }
      const p = osuToViewportPx(game.mouseX, game.mouseY, gfx);
      const now = performance.now();
      if (usesHardwareCursor(game)) prepareHardwareCursor(w, h, cursorLook.middle ? cursorLook.middle.w * ui * mul : 0, cursorLook.middle ? cursorLook.middle.h * ui * mul : 0);
      const hardwareCursor = usesHardwareCursor(game) && hardware.normal ? (cursorLook.expand && game.down ? hardware.pressed : hardware.normal) : '';
      setHardwareCursor(hardwareCursor);
      if (hardwareCursor) { updateTrail(p.x, p.y, now); return; }
      const target = cursorLook.expand && game.down ? CURSOR_EXPAND : 1;
      cursorScale += (target - cursorScale) * 0.35;
      if (Math.abs(target - cursorScale) < 0.002) cursorScale = target;
      const rot = cursorLook.rotate ? ` rotate(${((now / 10000) % 1 * 360).toFixed(1)}deg)` : '';
      const ox = cursorLook.centre ? w / 2 : 0, oy = cursorLook.centre ? h / 2 : 0;
      const origin = `${ox}px ${oy}px`;
      if (cursorOrigin !== origin) { cursorNode.style.transformOrigin = origin; cursorOrigin = origin; }
      cursorNode.style.transform = `translate3d(${(p.x - ox).toFixed(1)}px, ${(p.y - oy).toFixed(1)}px, 0)${rot} scale(${cursorScale.toFixed(3)})`;
      if (cursorLook.middle) {
        const mw = parseFloat(cursorMiddleNode.style.width) || 0, mh = parseFloat(cursorMiddleNode.style.height) || 0;
        cursorMiddleNode.style.transform = `translate3d(${(p.x - mw / 2).toFixed(1)}px, ${(p.y - mh / 2).toFixed(1)}px, 0)`;
      }
      updateTrail(p.x, p.y, now);
    }

    /* Continuous trail (lazer / skins with cursormiddle): sprites laid along the
     * path by distance so fast flicks stay smooth. Otherwise osu!'s classic
     * separate trail: one sprite per frame. */
    function updateTrail(x, y, now) {
      const pool = trail.pool;
      if (!pool.length) return;
      if (!trail.sized) {
        for (const node of pool) { node.el.style.width = trail.size + 'px'; node.el.style.height = trail.sizeH + 'px'; }
        trail.sized = true;
      }
      const emit = (ex, ey) => {
        const node = pool[trail.next]; trail.next = (trail.next + 1) % pool.length;
        node.born = now; node.alive = true;
        node.el.style.transform = `translate3d(${(ex - trail.size / 2).toFixed(1)}px, ${(ey - trail.sizeH / 2).toFixed(1)}px, 0)`;
      };
      const life = cursorLook.continuous ? 140 : 160;
      if (Number.isNaN(trail.lastX)) { trail.lastX = x; trail.lastY = y; }
      if (cursorLook.continuous) {
        const dx = x - trail.lastX, dy = y - trail.lastY, distance = Math.hypot(dx, dy);
        const spacing = Math.max(2, trail.size / 2.5);
        const steps = Math.min(Math.floor(distance / spacing), Math.ceil(pool.length / 3));
        for (let i = 1; i <= steps; i++) emit(trail.lastX + dx * i / steps, trail.lastY + dy * i / steps);
        if (steps) { trail.lastX = x; trail.lastY = y; }
      } else if (now - trail.lastEmit >= 16 && (x !== trail.lastX || y !== trail.lastY)) {
        emit(x, y); trail.lastEmit = now; trail.lastX = x; trail.lastY = y;
      }
      for (const node of pool) {
        if (!node.alive) continue;
        const a = 1 - (now - node.born) / life;
        const opacity = a <= 0 ? '0' : (a * (cursorLook.continuous ? 0.8 : 1)).toFixed(2);
        if (a <= 0) node.alive = false;
        if (node.opacity !== opacity) { node.el.style.opacity = opacity; node.opacity = opacity; }
      }
    }

    function svgEl(tag, attrs = {}, parent) {
      const e = document.createElementNS(SVG_NS, tag);
      e.setAttribute('focusable','false');
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(e);
      return e;
    }
    function setHref(img, url) {
      img.setAttributeNS(XLINK_NS, "xlink:href", url);
      img.setAttribute("href", url);
    }

    
    /* One playfield sprite. `size` is a number (square box) or { w, h } in osu!px.
     * width/height are written once; per-frame motion only rewrites `transform`
     * and `opacity`, so the cached raster (including pre-tinted skin textures)
     * is reused instead of re-laid out every frame. */
    function makeSpriteImage(parentGroup, url, x, y, size, opacity = 0) {
      const g = svgEl("g", {}, parentGroup);
      const img = svgEl("image", { preserveAspectRatio: "none" }, g);
      if (url) setHref(img, url);
      const w = Math.max(0.01, typeof size === 'number' ? size : size.w);
      const h = Math.max(0.01, typeof size === 'number' ? size : size.h);
      img.setAttribute("width", String(w));
      img.setAttribute("height", String(h));

      img._diam0 = w; img._w = w; img._h = h;
      img._scale = 1;
      img._alpha = opacity;
      img._x = x; img._y = y;
      img._rot = 0;

      function apply() {
        const s = Math.max(0, Number.isFinite(img._scale) ? img._scale : 0);
        const rot = img._rot ? ` rotate(${(img._rot * 180 / Math.PI).toFixed(2)})` : '';
        img.setAttribute("transform", `translate(${img._x.toFixed(2)} ${img._y.toFixed(2)})${rot} scale(${s.toFixed(4)}) translate(${-w / 2} ${-h / 2})`);
      }
      img._apply   = apply;
      img._setAlpha= (a) => { if (img._alpha !== a) { img._alpha = a; img.setAttribute('opacity', clamp01(a).toFixed(3)); } };
      img._setScale= (s) => { if (img._scale !== s) { img._scale = s; apply(); } };
      img._setXY   = (nx, ny) => { if (img._x !== nx || img._y !== ny) { img._x = nx; img._y = ny; apply(); } };
      img._setRot  = (r) => { if (img._rot !== r) { img._rot = r; apply(); } };
      img._setHref = (next) => { if (img._href !== next) { img._href = next; setHref(img, next); } };
      img._hide    = () => img._setAlpha(0);
      img._show    = () => img._setAlpha(1);

      img._href = url;
      img.setAttribute('opacity', clamp01(opacity).toFixed(3));
      apply();
      return { g, img };
    }
    /* Sprite from a skin texture ({ url, w, h } in skin units, 128 = one circle diameter). */
    function makeSkinSprite(parentGroup, tex, x, y, unit, opacity = 0) {
      if (!tex || tex.empty || !tex.url) return makeSpriteImage(parentGroup, '', x, y, 1, 0);
      return makeSpriteImage(parentGroup, tex.url, x, y, { w: tex.w * unit, h: tex.h * unit }, opacity);
    }

    
    function sendToBack(parent, node) {
      if (parent.firstChild) parent.insertBefore(node, parent.firstChild);
      else parent.appendChild(node);
    }

  function Playback(game, osu, track) {
      const self = this;
      window.playback = this;

      self.game = game; self.osu = osu; self.track = track;
      self.failed = false;
      self.destroyed = false;
      self.tutorial = Boolean(window.currentGameSession?.tutorial);
      self.noFail = self.tutorial || self.track.difficulty.HPDrainRate === 0;
      self.hitErrors = [];

      
      const host = document.getElementById("game-area") || document.body;
      host.style.position = "fixed";
      host.style.inset = '0';
      host.style.width = '100vw';
      host.style.height = '100vh';
      host.style.background = 'transparent';
      host.style.overflow = "visible";

      
      
      const bgLayer = document.createElement("div");
      Object.assign(bgLayer.style, {
        position: "absolute", inset: "0",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        backgroundSize: "cover",
        zIndex: "1", pointerEvents: "none"
      });
      host.appendChild(bgLayer);

      

      
      const svg = svgEl("svg", {
        id: "svg-layer", viewBox: "0 0 512 384", preserveAspectRatio: "xMidYMid meet"
      }, host);
      Object.assign(svg.style, { overflow: "visible", position: "absolute", zIndex: "3", pointerEvents: "none" });

      const world = svgEl("g", { id: "world" }, svg);

      
      const hud = document.createElement("div");
      Object.assign(hud.style, {
        position: "absolute", inset: "0", pointerEvents: "none", zIndex: "99998"
      });
      host.appendChild(hud);

      
      const gfx = (window.gfx = {});
      const touchOnly = matchMedia('(pointer: coarse)');
      const capturesMouse = () => self.game.cursorSensitivity !== 1 && !self.pointerLockDeclined && !touchOnly.matches && !self.game.replay;
      self.calcSize = function () {
        const W = game.window.innerWidth, H = game.window.innerHeight;
        let gw = W, gh = H;
        if (gw / 512 > gh / 384) gw = (gh / 384) * 512; else gh = (gw / 512) * 384;
        gw *= 0.8; gh *= 0.8;
        gfx.width = gw; gfx.height = gh;
        gfx.xoffset = (W - gw) / 2; gfx.yoffset = (H - gh) / 2;

        Object.assign(svg.style, { left: `${gfx.xoffset}px`, top: `${gfx.yoffset}px`, width: `${gw}px`, height: `${gh}px` });
        Object.assign(hud.style, { left: `${gfx.xoffset}px`, top: `${gfx.yoffset}px`, width: `${gw}px`, height: `${gh}px` });

        
        ensureCursorPortal();
        updateCursorPortal(self.game, gfx);
      };
      self.calcSize();

      
      self.started = false;
      
      self.upcomingHits = [];
      
      self.hits = track.hitObjects.map((o, objectIndex) => Object.assign({}, o, { objectIndex }));
      self.offset = 0;
      self.currentHitIndex = 0;
      
      self.nextHitToSpawn = 0;
      self.ended = false;
      self.audioReady = false;

   
      self.playbackRate = 1.0;
      self.endTime = Math.max(...self.hits.map(hit => hit.endTime)) + 1500;
      self.wait = Math.max(0, 1500 - self.hits[0].time);

      
      self.OD = track.difficulty.OverallDifficulty;
      self.CS = track.difficulty.CircleSize;
      self.AR = track.difficulty.ApproachRate;
      self.HP = track.difficulty.HPDrainRate;

      
      self.circleRadius = (109 - 9 * self.CS) / 2;
  

      self.MehTime   = 200 - 10 * self.OD;
      self.GoodTime  = 140 - 8  * self.OD;
      self.GreatTime =  80 - 6  * self.OD;
      self.approachTime       = (self.AR < 5) ? 1800 - 120 * self.AR : 1950 - 150 * self.AR;
      self.approachFadeInTime = Math.min(800, self.approachTime);
      self.approachScale = 3;

      
      for (let i = 0; i < self.hits.length; i++) {
        const hit = self.hits[i];
        hit.objectFadeInTime   = Math.min(400, self.approachTime);
        hit.circleFadeOutTime  = 100;
        hit.objectFadeOutOffset= self.MehTime;
        if (hit.type === "slider") {
          hit.fadeOutOffset   = hit.sliderTimeTotal;
          hit.fadeOutDuration = 300;
        }
      }

      
  self.loadingMenu  = new LoadingMenu({ width: window.innerWidth, height: window.innerHeight }, track);
  self.breakOverlay = new BreakOverlay({ width: window.innerWidth, height: window.innerHeight });
  
  self.scoreOverlay = new ScoreOverlay({ width: window.innerWidth, height: window.innerHeight }, self.HP, 1.0, self.endTime);

      
      self.loadingMenu._root.style.zIndex = "99990";
      self.breakOverlay._root.style.zIndex = "99990";
      self.scoreOverlay._root.style.zIndex = "99990";
      self.loadingMenu._root.style.pointerEvents = "none";
      self.breakOverlay._root.style.pointerEvents = "none";
      self.scoreOverlay._root.style.pointerEvents = "none";

      host.appendChild(self.loadingMenu._root);
      host.appendChild(self.scoreOverlay._root);
      self.breakOverlay.mount(host); 

      
      
      
      
      try {
        const br = self.breakOverlay._root;
        if (br && br.style) {
          br.style.position = 'fixed';
          br.style.left = '50%';
          br.style.top = '50%';
          br.style.transform = 'translate(-50%, -50%)';
          br.style.zIndex = '99990';
          br.style.pointerEvents = 'none';
        }
      } catch (e) {  }

      
      game.mouseX = 256; game.mouseY = 192;
      setPlayerActions(self);

      
      /* Skin textures, combo colours and pre-tinted copies, built once while the
       * loading screen is up so gameplay only swaps cached image URLs. */
      self.prepareSkin = async function (forced) {
        const osuSkin = window.osuSkin;
        const skin = self.skin = forced || await osuSkin.ensure();
        const ini = skin.ini;
        await self.scoreOverlay.useSkin(skin);
        self.skinUnit = (2 * self.circleRadius) / 128;
        self.fillAlpha = skin.builtin ? FILL_ALPHA_CIRCLE : 1;
        const colours = self.comboColours = osuSkin.comboColours(track.colours?.combo, ini.combo, self.game.beatmapColours !== false);
        const T = (name, options) => skin.texture(name, options);
        const tex = self.tex = {};
        [tex.circle, tex.overlay, tex.approach, tex.reverse, tex.ball, tex.follow, tex.tick, tex.followpoint] = await Promise.all([
          T('hitcircle'), T('hitcircleoverlay', { animated: true }), T('approachcircle'), T('reversearrow'),
          T('sliderb', { animated: true }), T('sliderfollowcircle', { animated: true }), T('sliderscorepoint'), T('followpoint', { animated: true })
        ]);
        tex.start = skin.has('sliderstartcircle') ? await T('sliderstartcircle') : tex.circle;
        tex.startOverlay = skin.has('sliderstartcircleoverlay') ? await T('sliderstartcircleoverlay', { animated: true }) : tex.overlay;
        tex.end = skin.has('sliderendcircle') ? await T('sliderendcircle') : null;
        tex.endOverlay = tex.end && skin.has('sliderendcircleoverlay') ? await T('sliderendcircleoverlay', { animated: true }) : null;
        tex.digits = await Promise.all(Array.from({ length: 10 }, (_, digit) => skin.numberTexture(digit)));
        tex.judgements = {};
        if (!skin.builtin) for (const points of [0, 50, 100, 300]) tex.judgements[points] = skin.has('hit' + points) ? await T('hit' + points, { animated: true, builtin: false }) : null;
        const ballSetting = self.game.sliderBallTint || 'skin';
        const tintBall = ballSetting === 'on' || (ballSetting === 'skin' && !skin.builtin && ini.allowSliderBallTint);
        if (!tintBall && ini.sliderBall && !skin.builtin) tex.ball = await skin.tinted(tex.ball, ini.sliderBall);
        self.tints = await Promise.all(colours.map(async rgb => {
          const circle = await skin.tinted(tex.circle, rgb);
          return {
            rgb, circle,
            start: tex.start === tex.circle ? circle : await skin.tinted(tex.start, rgb),
            end: tex.end ? await skin.tinted(tex.end, rgb) : null,
            approach: await skin.tinted(tex.approach, rgb),
            ball: tintBall ? await skin.tinted(tex.ball, rgb) : tex.ball
          };
        }));
        self.sliderStyle = {
          border: track.colours?.sliderBorder && self.game.beatmapColours !== false ? track.colours.sliderBorder : (ini.sliderBorder || [255, 255, 255]),
          track: track.colours?.sliderTrack && self.game.beatmapColours !== false ? track.colours.sliderTrack : ini.sliderTrack
        };
        // Spinner: osu! "new style" (bottom/top/middle/glow) or "old style" (circle/background).
        const spinnerNames = ['spinner-bottom', 'spinner-top', 'spinner-middle', 'spinner-middle2', 'spinner-glow', 'spinner-circle', 'spinner-background', 'spinner-approachcircle'];
        // lazer's rule: new style needs spinner-top and no spinner-background; a background means old style.
        const hasBackground = skin.has('spinner-background');
        self.spinnerStyle = skin.has('spinner-top') && !hasBackground ? 'new' : hasBackground || skin.has('spinner-circle') ? 'old' : 'builtin';
        tex.spinner = {};
        if (self.spinnerStyle !== 'builtin') {
          for (const name of spinnerNames) tex.spinner[name] = skin.has(name) ? await T(name, { builtin: false }) : null;
          if (tex.spinner['spinner-glow']) tex.spinner['spinner-glow'] = await skin.tinted(tex.spinner['spinner-glow'], [3, 151, 255]);
        }
        const urls = new Set();
        const collect = value => { if (value?.url) urls.add(value.url); };
        Object.values(tex).forEach(value => Array.isArray(value) ? value.forEach(collect) : value && typeof value === 'object' && !value.url ? Object.values(value).forEach(collect) : collect(value));
        self.tints.forEach(tint => Object.values(tint).forEach(collect));
        await Promise.all([...urls].map(osuSkin.decode));
        // Skin hitsounds: used when the beatmap has no custom sample of its own.
        // Blank (tiny) files are a skin's way of muting a sound.
        self.skinSamples = Object.create(null);
        const sampleFiles = [...skin.files.entries()].filter(([path]) => !path.includes('/') && osuSkin.isSampleFile(path));
        if (sampleFiles.length) {
          const key = path => path.replace(/\.(wav|ogg|mp3)$/, '');
          const usable = sampleFiles.filter(([, blob]) => blob.size > 64);
          for (const [path, blob] of sampleFiles) if (blob.size <= 64) self.skinSamples[key(path)] = silent;
          const urls = usable.map(([, blob]) => URL.createObjectURL(blob));
          const decoded = await AudioEngine.loadSfx(urls).catch(() => ({}));
          usable.forEach(([path], n) => { if (decoded[urls[n]]) self.skinSamples[key(path)] = decoded[urls[n]]; URL.revokeObjectURL(urls[n]); });
        }
        if (self.skinSamples.combobreak) { self.defaultComboBreak ??= self.game.sampleComboBreak; self.game.sampleComboBreak = self.skinSamples.combobreak; }
        const [cursor, middle, trailTex] = await Promise.all([T('cursor'), skin.has('cursormiddle') ? T('cursormiddle') : null, skin.has('cursortrail') ? T('cursortrail') : null]);
        ensureCursorPortal();
        configureCursor({ cursor, middle, trail: trailTex }, ini, skin.builtin, self.game.cursorTrail);
      };
      self.tintFor = hit => self.tints[window.osuSkin.comboIndex(hit.combo, self.tints.length)];

      self.storyboard = new Storyboard(self, host);
      self.osu.onready = async function () {
        if(self.destroyed)return;
        try { await self.prepareSkin(); }
        catch (error) {
          console.warn('Skin could not be prepared; using the default skin.', error);
          await self.prepareSkin(await window.osuSkin.use(null));
        }
        if(self.destroyed)return;
        await self.storyboard.load();
        if (self.destroyed) return;
        self.endTime = Math.max(self.endTime, self.storyboard.endTime);
        self.scoreOverlay.totalDurationMs = self.endTime; self.scoreOverlay.introEnd = self.hits[0]?.time || 0;
        self.loadingMenu.hide();
        self.audioReady = true;
        if(self.game.prepareGameplay)await self.game.prepareGameplay();
        if(self.destroyed)return;
        host.style.opacity='';
        if (self.onload) self.onload();
        self.start();

        
        ensureCursorPortal();
        updateCursorPortal(self.game, gfx);
      };
      /* Beatmap hitsounds (osu! legacy rules, as in lazer's LegacyBeatmapSkin):
       * bank   = hit object bank || timing point bank || [General] SampleSet
       * index  = hit object index || timing point index; 0 -> skin sample,
       *          1 -> "<bank>-<name>.wav" from the beatmap, n>1 -> "<bank>-<name><n>.wav"
       * a hit object filename replaces the whole sound; zero-byte files mean silence. */
      const BANKS = ['normal', 'normal', 'soft', 'drum'];
      const SAMPLE_FILE = /^(normal|soft|drum)-(hitnormal|hitwhistle|hitfinish|hitclap|slidertick|sliderslide|sliderwhistle)\d*\.(wav|ogg|mp3)$/i;
      const silent = { volume: 0, play() {} };
      self.customSamples = Object.create(null);
      self.mapSampleSet = ({ normal: 1, soft: 2, drum: 3 })[String(track.general?.SampleSet || '').toLowerCase()] || self.game.sampleSet;
      async function loadBeatmapSamples() {
        const collect = dir => dir.children.flatMap(c => c.directory ? collect(c) : [c]);
        const referenced = new Set(self.track.hitObjects.map(h => h.hitSample?.filename).filter(Boolean).map(f => f.toLowerCase()));
        const entries = collect(self.osu.zip).filter(e => SAMPLE_FILE.test(e.name) || referenced.has(e.name.toLowerCase()));
        const items = await Promise.all(entries.map(e => new Promise(resolve => e.getBlob('application/octet-stream', blob => resolve({ key: e.name.toLowerCase().replace(/\.(wav|ogg|mp3)$/, ''), file: e.name.toLowerCase(), blob })))));
        const decodable = items.filter(i => i.blob && i.blob.size > 64);
        for (const i of items) if (!i.blob || i.blob.size <= 64) { self.customSamples[i.key] = silent; self.customSamples[i.file] = silent; }
        const urls = decodable.map(i => URL.createObjectURL(i.blob));
        const map = await AudioEngine.loadSfx(urls);
        decodable.forEach((i, n) => { const sfx = map[urls[n]] || silent; self.customSamples[i.key] = sfx; self.customSamples[i.file] = sfx; URL.revokeObjectURL(urls[n]); });
      }
      // Slider body loops: sliderslide (+ sliderwhistle when the slider has a whistle) play
      // while the slider is being tracked, like lazer's DrawableSlider slidingSample.
      self.activeLoops = new Set();
      self.updateSliderLoops = function (hit, on, time) {
        if (on && !hit.loops) {
          while (self.curtimingid + 1 < self.track.timingPoints.length && self.track.timingPoints[self.curtimingid + 1].offset <= time) self.curtimingid++;
          while (self.curtimingid > 0 && self.track.timingPoints[self.curtimingid].offset > time) self.curtimingid--;
          const timing = self.track.timingPoints[self.curtimingid] || {};
          const volume = self.game.hitSoundVolume * (hit.hitSample.volume || timing.volume || 100) / 100;
          const bank = hit.hitSample.normalSet || timing.sampleSet || self.mapSampleSet;
          const addition = hit.hitSample.additionSet || bank, index = hit.hitSample.index || timing.sampleIndex || 0;
          hit.loops = [];
          for (const [set, name] of [[bank, 'sliderslide'], ...(hit.hitSound & 2 ? [[addition, 'sliderwhistle']] : [])]) {
            const sample = self.sampleFor(set, name, index);
            if (sample?.loop) { sample.volume = volume; hit.loops.push(sample.loop()); }
          }
          self.activeLoops.add(hit);
        } else if (!on && hit.loops) {
          hit.loops.forEach(loop => loop.stop()); hit.loops = null; self.activeLoops.delete(hit);
        }
      };
      self.stopSliderLoops = function () { for (const hit of self.activeLoops) self.updateSliderLoops(hit, false); };
      self.sampleFor = function (bankId, name, index) {
        if (index > 0) { const custom = self.customSamples[`${BANKS[bankId] || 'normal'}-${name}${index > 1 ? index : ''}`]; if (custom) return custom; }
        return self.skinSamples?.[`${BANKS[bankId] || 'normal'}-${name}`] || self.game.sample[bankId]?.[name] || self.game.sample[1][name];
      };
      self.load = function () {
        const timeout = new Promise(resolve => setTimeout(resolve, 8000));
        Promise.race([loadBeatmapSamples().catch(error => console.warn('Beatmap samples unavailable:', error)), timeout]).finally(() => self.osu.load_mp3(self.track));
      };

      
      self.game.paused = false;
      this.pause = function () {
        if (self.game.multiplayer) return self.showQuitMenu();
        self.stopSliderLoops?.();
        if (self.failed || self.ended || !self.audioReady || !self.started) return;
        if (self.osu.audio.pause()) {
          self.game.paused = true;
          if(document.pointerLockElement===host)document.exitPointerLock();
          self.storyboard.pause();
          self.game.K1down = self.game.K2down = self.game.M1down = self.game.M2down = self.game.down = false;
          self.game.releaseTouches?.();
          const menu = document.getElementById("pause-menu");
          if (menu) {
            menu.removeAttribute("hidden");
            const btnc = document.getElementById("pausebtn-continue");
            const btnr = document.getElementById("pausebtn-retry");
            const btnq = document.getElementById("pausebtn-quit");
            if (btnc) btnc.onclick = () => { self.resume(); btnc.onclick = btnr.onclick = btnq.onclick = null; };
            if (btnr) btnr.onclick = () => { self.game.paused = false; menu.setAttribute("hidden",""); self.retry(); };
            if (btnq) btnq.onclick = () => { self.game.paused = false; menu.setAttribute("hidden",""); self.quit(); };
          }
        }
      };
      this.showQuitMenu = function () {
        const menu = document.getElementById("pause-menu");
        if (!menu || self.ended || self.destroyed) return;
        const btnc = document.getElementById("pausebtn-continue"), btnr = document.getElementById("pausebtn-retry"), btnq = document.getElementById("pausebtn-quit");
        if (!menu.hidden) return btnc.click();
        if(document.pointerLockElement===host)document.exitPointerLock();
        btnr.hidden = true;
        menu.removeAttribute("hidden");
        const close = () => { menu.setAttribute("hidden", ""); btnr.hidden = false; btnc.onclick = btnq.onclick = null; };
        btnc.onclick = () => { close(); if(capturesMouse())host.requestPointerLock?.()?.catch?.(()=>{}); };
        btnq.onclick = () => { close(); self.quit(); };
      };
      this.resume = function () {
        if (self.game.multiplayer) return;
        if (self.failed || self.ended || !self.audioReady || self.destroyed) return;
        self.osu.audio.play();
        self.game.paused = false;
        if(capturesMouse())host.requestPointerLock?.()?.catch?.(()=>{});
        try { document.getElementById("pause-menu").setAttribute("hidden",""); } catch (e) {}
        ensureCursorPortal();
        updateCursorPortal(self.game, gfx);
      };
      this.fadeOutEasing = function (t) { if (t <= 0) return 1; if (t > 1) return 0; return 1 - Math.sin((t * Math.PI) / 2); };

      
      (function setBackgroundFromEvents() {
        
        const backgroundEvent = self.track.events?.find(event => event[0]?.trim() === '0');
        const bgName = backgroundEvent?.[2]?.replace(/^"|"$/g, '') || null;
        if (bgName) {
          const entry = self.osu.zip.getChildByName(bgName);
          if (entry) {
            const mime = /\.png$/i.test(bgName) ? "image/png" : (/\.webp$/i.test(bgName) ? "image/webp" : "image/jpeg");
            entry.getBlob(mime, function (blob) {
              const url = URL.createObjectURL(blob);
              
              try { if (self._bgObjectUrl && self._bgObjectUrl !== url) URL.revokeObjectURL(self._bgObjectUrl); } catch (e) {}
              self._bgObjectUrl = url;
              document.body.dataset.bgUrl = url;
              const fade = (typeof self.game?.backgroundDimRate === 'number') ? self.game.backgroundDimRate : 0.9;
              const effectiveFade = Math.min(Math.max(0, fade), 1); 
              document.body.style.backgroundImage = `linear-gradient(rgba(0,0,0,${effectiveFade}), rgba(0,0,0,${effectiveFade})), url("${url}")`;
              document.body.style.backgroundSize = 'cover';
              document.body.style.backgroundRepeat = 'no-repeat';
              document.body.style.backgroundPosition = 'center';
              
            }, function () {
            });
            return;
          }
        }
        
        try {
          document.body.style.backgroundImage = '';
          if (document.body && document.body.dataset) document.body.dataset.bgUrl = '';
        } catch (e) {  }
      })();

      
      function osuToCss(x, y) {
        return { left: (x / 512) * gfx.width, top:  (y / 384) * gfx.height };
      }

      function createJudge(x, y, finalTime) {
        const div = document.createElement("div");
        
        const diameterPx = (2 * self.circleRadius) * (gfx.height / 384);
        const fontPx = Math.max(9, Math.min(diameterPx * 0.18, 20)); 

        Object.assign(div.style, {
          position: "absolute",
          transform: "translate(-50%, -50%)",
          fontFamily: "Torus, Quicksand, sans-serif",
          fontWeight: "700",
          fontSize: `${Math.round(fontPx)}px`,
          lineHeight: "1",
          whiteSpace: "nowrap",
          color: "#fff",
          textShadow: "0 0 5px rgba(0,0,0,.6)",
          opacity: "0",
          pointerEvents: "none",
          zIndex: "99997",
          maxWidth: `${Math.round(diameterPx * 0.9)}px`,
          textAlign: "center"
        });

        div._x = x; div._y = y;
        div._points = -1;
        div._finalTime = finalTime;
        div._t0 = 0;

        const pos = osuToCss(x, y);
        div.style.left = `${pos.left}px`;
        div.style.top  = `${pos.top}px`;

        div._updatePos = () => {
          const p = osuToCss(div._x, div._y);
          div.style.left = `${p.left}px`;
          div.style.top  = `${p.top}px`;
        };

        hud.appendChild(div);
        return div;
      }

      function judgementText(points) {
        switch (points) { case 0: return "MISS"; case 50: return "MEH"; case 100: return "GOOD"; case 300: return "GREAT"; default: return ""; }
      }

      this.invokeJudgement = function (div, points, time, x, y) {
        if (!div) return;
        if (Number.isFinite(x) && Number.isFinite(y)) { div._x = x; div._y = y; div._updatePos(); }
        div._points = points; div._t0 = time;
        const sprite = self.tex?.judgements?.[points];
        if (sprite) {
          // Skin judgement art; a blank texture (common for hit300) shows nothing.
          div.textContent = '';
          if (!sprite.empty && sprite.url) {
            const img = document.createElement('img');
            const px = (gfx.height / 384) * 0.7;
            img.src = sprite.url; img.alt = ''; img.draggable = false;
            img.style.cssText = `display:block;width:${(sprite.w * px).toFixed(1)}px;height:${(sprite.h * px).toFixed(1)}px;max-width:none`;
            div.style.maxWidth = 'none';
            div.append(img);
          }
          div.style.opacity = '1';
          return;
        }
        div.textContent = judgementText(points);
        div.style.color = (points === 0) ? "#ed1121" : (points === 50) ? "#ffcc22" : (points === 100) ? "#88b300" : "#66ccff";
        div.style.opacity = "1";
      };

      this.updateJudgement = function (div, time) {
        if (!div) return;
        if (div._points < 0 && time >= div._finalTime) {
          self.scoreOverlay.hit(0, 300, time);
          self.invokeJudgement(div, 0, time, div._x, div._y);
          return;
        }
        if (div._points < 0) return;

        const t = time - div._t0;
        if (div._points === 0) {
          if (t > 800) { div.style.opacity = "0"; return; }
          const a = (t < 100) ? t / 100 : (t < 600) ? 1 : 1 - (t - 600) / 200;
          div.style.opacity = String(a);
          div._y = div._y + 100 * Math.pow(t / 800, 5) * (self.circleRadius / 60);
          div._updatePos();
        } else {
          if (t > 500) { div.style.opacity = "0"; return; }
          const a = (t < 100) ? t / 100 : 1 - (t - 100) / 400;
          div.style.opacity = String(a);
          const u = Math.min(1, Math.max(0, t / 250));
          div.style.letterSpacing = `${(2 * u).toFixed(2)}px`;
        }
      };

      
      function ensureContainer(hit) {
        if (!hit._container) {
          hit._container = svgEl("g", { class: "hitobj" }, world);
          sendToBack(world, hit._container); 
        }
        return hit._container;
      }

      
      /* Hit circle (also used for slider heads): tinted circle, number font and
       * overlay in osu! order, plus the tinted approach circle. */
      this.createHitCircle = function (hit) {
        ensureContainer(hit);
        hit.objects = hit.objects || [];
        hit.judgements = hit.judgements || [];
        const unit = self.skinUnit, tex = self.tex, tint = self.tintFor(hit);
        const head = hit.type === "slider";
        const c = hit._container;

        const base = makeSkinSprite(c, head ? tint.start : tint.circle, hit.x, hit.y, unit, 0);
        hit.base = base.img; hit.objects.push(base.g);
        const overlayTex = head ? tex.startOverlay : tex.overlay;
        let over = null;
        if (!self.skin.ini.overlayAboveNumber) { over = makeSkinSprite(c, overlayTex, hit.x, hit.y, unit, 0); hit.objects.push(over.g); }

        // Number font: "<HitCirclePrefix>-N", digits spaced by HitCircleOverlap.
        hit.numbers = [];
        const digits = String(hit.index + 1).split('').map(Number);
        const scale = self.skin.builtin ? 1 : 0.8, overlap = self.skin.ini.hitCircleOverlap * scale;
        const widths = digits.map(d => (tex.digits[d]?.w || 0) * scale);
        let x = -(widths.reduce((a, b) => a + b, 0) - overlap * (digits.length - 1)) / 2;
        digits.forEach((d, i) => {
          const t = tex.digits[d];
          const dx = (x + widths[i] / 2) * unit; x += widths[i] - overlap;
          const n = makeSkinSprite(c, t && { ...t, w: t.w * scale, h: t.h * scale }, hit.x + dx, hit.y, unit, 0);
          n.img._dx = dx; hit.numbers.push(n.img); hit.objects.push(n.g);
        });

        if (!over) { over = makeSkinSprite(c, overlayTex, hit.x, hit.y, unit, 0); hit.objects.push(over.g); }
        hit.circle = over.img;

        const appr = makeSkinSprite(c, tint.approach, hit.x, hit.y, unit, 0);
        hit.approach = appr.img; hit.objects.push(appr.g);

        hit.judgements.push(createJudge(hit.x, hit.y, hit.time + self.MehTime));
      };

      this.createSlider = function (hit) {
        ensureContainer(hit);
        hit.lastrep = 0;
        hit.nexttick = 0;
        const unit = self.skinUnit, tex = self.tex, tint = self.tintFor(hit), c = hit._container;

        hit.body = new SliderMesh(hit.curve, self.circleRadius, { track: self.sliderStyle.track || tint.rgb, border: self.sliderStyle.border, bodyAlpha: 0.7 }, c);
        hit.body.alpha = 0;
        if (self.game.snakingSliders !== false) hit.body.progress = 0;
        hit.objects = hit.objects || [];
        hit.objects.push(hit.body.g);

        const points = hit.curve.curve, last = points[points.length - 1];
        // Tail circle: only skins that ship sliderendcircle draw one (as in osu!).
        if (tex.end) {
          const end = makeSkinSprite(c, tint.end, last.x, last.y, unit, 0);
          hit.tail = [end.img]; hit.objects.push(end.g);
          if (tex.endOverlay) { const o = makeSkinSprite(c, tex.endOverlay, last.x, last.y, unit, 0); hit.tail.push(o.img); hit.objects.push(o.g); }
        }

        if (hit.repeat > 1) {
          const prev = points[Math.max(0, points.length - 2)];
          const ra = makeSkinSprite(c, tex.reverse, last.x, last.y, unit, 0);
          ra.img._setRot(Math.atan2(prev.y - last.y, prev.x - last.x));
          hit.reverse = ra.img; hit.objects.push(ra.g);
        }
        if (hit.repeat > 2) {
          const p = points[0], next = points[Math.min(points.length - 1, 1)];
          const rb = makeSkinSprite(c, tex.reverse, p.x, p.y, unit, 0);
          rb.img._setRot(Math.atan2(next.y - p.y, next.x - p.x));
          hit.reverse_b = rb.img; hit.objects.push(rb.g);
        }

        hit.ticks = [];
        const interval = hit.timing.trueMillisecondsPerBeat / self.track.difficulty.SliderTickRate;
        if (interval > 0) {
          for (let span = 0; span < hit.repeat; span++) {
            for (let elapsed = interval; elapsed < hit.sliderTime - 10; elapsed += interval) {
              const fraction = elapsed / hit.sliderTime;
              const at = hit.curve.pointAt(span % 2 ? 1 - fraction : fraction);
              const sprite = makeSkinSprite(c, tex.tick, at.x, at.y, unit, 0);
              hit.objects.push(sprite.g);
              hit.ticks.push({ time: hit.time + span * hit.sliderTime + elapsed, sprite: sprite.img, scored: false });
            }
          }
        }

        const follow = makeSkinSprite(c, tex.follow, hit.x, hit.y, unit, 0);
        const ball   = makeSkinSprite(c, tint.ball, hit.x, hit.y, unit, 0);
        hit.follow = follow.img; hit.followSize = 1;
        hit.ball   = ball.img;
        hit.objects.push(follow.g, ball.g);

        self.createHitCircle(hit);

        for (let i = 1; i <= hit.repeat; ++i) {
          const x = (i % 2 === 1) ? last.x : hit.x;
          const y = (i % 2 === 1) ? last.y : hit.y;
          hit.judgements.push(createJudge(x, y, hit.time + i * hit.sliderTime));
        }
        // osu!stable slider rules: head/repeats/tail/ticks are parts; one judgement at the end.
        for (const judge of hit.judgements) judge._finalTime = Infinity;
        hit.parts = { hit: 0, total: 0 };
      };

      this.createSpinner = function (hit) {
        ensureContainer(hit);
        hit.approachTime = self.approachTime + 300;
        hit.x = 256; hit.y = 192;
        hit.rotation = 0; hit.rotationProgress = 0; hit.clicked = false;

        const spinRequiredPerSec = (self.OD < 5 ? 3 + 0.4 * self.OD : 2.5 + 0.5 * self.OD) * 0.7;
        hit.rotationRequired = 2 * Math.PI * spinRequiredPerSec * (hit.endTime - hit.time) / 1000;
        hit.judgements = hit.judgements || [];
        hit.judgements.push(createJudge(hit.x, hit.y, hit.endTime + 233));

        if (self.spinnerStyle !== 'builtin') {
          // Skin spinner textures are authored in 640x480 space; osu! draws them at 0.625.
          const S = self.tex.spinner, unit = 0.625, c = hit._container;
          const part = name => S[name] ? makeSkinSprite(c, S[name], hit.x, hit.y, unit, 0).img : null;
          hit.skinParts = self.spinnerStyle === 'new'
            ? { glow: part('spinner-glow'), bottom: part('spinner-bottom'), top: part('spinner-top'), middle2: part('spinner-middle2'), middle: part('spinner-middle'), approach: part('spinner-approachcircle') }
            : { background: S['spinner-background'] ? makeSkinSprite(c, S['spinner-background'], hit.x, hit.y, 1, 0).img : null, circle: part('spinner-circle'), approach: part('spinner-approachcircle') };
          return;
        }
        function make(name, diamMul) {
          return makeSpriteImage(hit._container, `assets/${name}`, hit.x, hit.y, diamMul * 2 * self.circleRadius, 0);
        }
        const baseObj = make("spinnerbase.png", 7.0);
        hit.base = baseObj.img;
        sendToBack(hit._container, baseObj.g);
        hit.progress = make("spinnerprogress.png", 7.0).img;
        hit.top = make("spinnertop.png", 1.0).img;
      };

      /* Follow points between consecutive objects of one combo (osu! spacing rules). */
      function createFollowPoints(hit) {
        const index = hit.objectIndex;
        const prev = index > 0 ? self.hits[index - 1] : null;
        if (!prev || prev.type === 'spinner' || hit.type === 'spinner' || prev.combo !== hit.combo || !self.tex.followpoint?.url) return;
        const end = prev.type === 'slider' ? prev.curve.pointAt(prev.repeat % 2) : prev;
        const startTime = prev.type === 'slider' ? prev.time + prev.sliderTimeTotal : prev.time;
        const dx = hit.x - end.x, dy = hit.y - end.y, distance = Math.hypot(dx, dy), duration = hit.time - startTime;
        const spacing = 32;
        if (distance < spacing * 1.5 || duration <= 0) return;
        const g = svgEl("g", { class: "followpoints" });
        hit._container.insertBefore(g, hit._container.firstChild);
        // Follow points keep a fixed playfield size (osu! does not scale them by circle size).
        const unit = self.skin.builtin ? 1 : 0.5;
        const angle = Math.atan2(dy, dx);
        hit.followPoints = [];
        for (let d = spacing * 1.5; d < distance - spacing; d += spacing) {
          const f = d / distance;
          const sprite = makeSkinSprite(g, self.tex.followpoint, end.x + dx * f, end.y + dy * f, unit, 0);
          sprite.img._setRot(angle);
          hit.followPoints.push({ img: sprite.img, time: startTime + f * duration });
        }
      }
      function updateFollowPoints(hit, time) {
        if (!hit.followPoints) return;
        const fadeIn = hit.objectFadeInTime || 400;
        for (const point of hit.followPoints) {
          const appear = point.time - self.approachTime;
          const a = time < appear ? 0 : time < appear + fadeIn ? (time - appear) / fadeIn : time < point.time ? 1 : 1 - (time - point.time) / fadeIn;
          point.img._setAlpha(clamp01(a));
        }
        if (time > hit.time + fadeIn) { hit.followPoints.forEach(point => point.img._setAlpha(0)); hit.followPoints = null; }
      }

      
      this.populateHit = function (hit) {
        
        if (hit.isSpawned) return;

        self.currentHitIndex += 1;
        hit.hitIndex = self.currentHitIndex;
        hit.objects = [];
        hit.judgements = [];
        hit.score = -1;
        if (hit.type === "circle")  self.createHitCircle(hit);
        if (hit.type === "slider")  self.createSlider(hit);
        if (hit.type === "spinner") self.createSpinner(hit);
        createFollowPoints(hit);

        
        hit.isSpawned = true;
      };

      
      self.curtimingid = 0;
      this.playTicksound = function (hit, time) {
        while (self.curtimingid + 1 < self.track.timingPoints.length && self.track.timingPoints[self.curtimingid + 1].offset <= time) self.curtimingid++;
        while (self.curtimingid > 0 && self.track.timingPoints[self.curtimingid].offset > time) self.curtimingid--;
        const timing = self.track.timingPoints[self.curtimingid];
        const volume = self.game.hitSoundVolume * (hit.hitSample.volume || timing.volume) / 100;
        const bank = hit.hitSample.normalSet || timing.sampleSet || self.mapSampleSet;
        const tick = self.sampleFor(bank, 'slidertick', hit.hitSample.index || timing.sampleIndex);
        tick.volume = volume; tick.play();
      };
      this.playHitsound = function (hit, id, time) {
        self.storyboard.trigger('HitSound', time);
        while (self.curtimingid + 1 < self.track.timingPoints.length && self.track.timingPoints[self.curtimingid + 1].offset <= time) self.curtimingid++;
        while (self.curtimingid > 0 && self.track.timingPoints[self.curtimingid].offset > time) self.curtimingid--;
        const timing = self.track.timingPoints[self.curtimingid];
        const volume = self.game.hitSoundVolume * (hit.hitSample.volume || timing.volume) / 100;
        const defSet = timing.sampleSet || self.mapSampleSet;
        const index = hit.hitSample.index || timing.sampleIndex || 0;
        function play(sample) { sample.volume = volume; sample.play(); }
        function playHit(bitmask, normalSet, additionSet) {
          const filename = hit.type !== 'slider' || id === 0 ? hit.hitSample.filename : '';
          const override = filename && self.customSamples[filename.toLowerCase()];
          if (override) { play(override); return; }
          play(self.sampleFor(normalSet, 'hitnormal', index));
          if (bitmask & 2) play(self.sampleFor(additionSet, 'hitwhistle', index));
          if (bitmask & 4) play(self.sampleFor(additionSet, 'hitfinish', index));
          if (bitmask & 8) play(self.sampleFor(additionSet, 'hitclap', index));
        }
        if (hit.type === "circle" || hit.type === "spinner") {
          const toplay = hit.hitSound;
          const normalSet = hit.hitSample.normalSet || defSet;
          const additionSet = hit.hitSample.additionSet || normalSet;
          playHit(toplay, normalSet, additionSet);
        }
        if (hit.type === "slider") {
          const toplay = hit.edgeHitsounds[id];
          const normalSet = hit.edgeSets[id].normalSet || defSet;
          const additionSet = hit.edgeSets[id].additionSet || normalSet;
          playHit(toplay, normalSet, additionSet);
        }
      };

      // Highest reachable combo: circles + spinners + every slider head, tick, repeat and tail.
      let maxCombo = 0;
      self.maxPossibleCombo = function () {
        if (maxCombo) return maxCombo;
        for (const hit of self.hits) {
          if (hit.type !== 'slider') { maxCombo++; continue; }
          const interval = hit.timing.trueMillisecondsPerBeat / self.track.difficulty.SliderTickRate;
          let ticks = 0;
          if (interval > 0) for (let elapsed = interval; elapsed < hit.sliderTime - 10; elapsed += interval) ticks++;
          maxCombo += 1 + ticks * hit.repeat + hit.repeat;
        }
        return maxCombo;
      };
      function sliderPart(hit, ok, value, time, breaks, tick = false) {
        hit.parts.total++; if (ok) hit.parts.hit++;
        self.scoreOverlay.part(ok ? value : 0, time, breaks, tick);
      }
      // Final slider judgement from the share of parts hit (300 all, 100 >= half, 50 any, else miss).
      function finishSlider(hit, time, x, y) {
        if (hit.finished) return; hit.finished = true;
        const ratio = hit.parts.total ? hit.parts.hit / hit.parts.total : 0;
        const result = ratio >= 1 ? 300 : ratio >= .5 ? 100 : ratio > 0 ? 50 : 0;
        self.scoreOverlay.hit(result, 300, time, { noCombo: true });
        self.invokeJudgement(hit.judgements[hit.judgements.length - 1], result, time, x, y);
      }
      this.hitSuccess = function (hit, points, time) {
        if (self.game.paused || self.failed || self.ended || hit.score >= 0) return;
        if (hit.type === "slider") {
          if (points > 0) { self.hitErrors.push(time - hit.time); self.playHitsound(hit, 0, hit.time); }
          hit.score = points; hit.clickTime = time;
          sliderPart(hit, points > 0, 30, time, true);
          return;
        }
        if (hit.type !== 'spinner' && points > 0) self.hitErrors.push(time - hit.time);
        self.scoreOverlay.hit(points, 300, time);
        if (points > 0) {
          if (hit.type === "spinner") self.playHitsound(hit, 0, hit.endTime);
          else self.playHitsound(hit, 0, hit.time);
          if (hit.type === "slider") hit.judgements[hit.judgements.length - 1]._defaultScore = 50;
        }
        hit.score = points; hit.clickTime = time;

        
        let jx = hit.x, jy = hit.y;
        if (hit.type === "slider" && hit.ball) { jx = hit.ball._x; jy = hit.ball._y; }
        self.invokeJudgement(hit.judgements[0], points, time, jx, jy);
      };

      
      
      let waitinghitid = 0;

      this.updateUpcoming = function (time) {
        
        while (waitinghitid < self.hits.length && self.hits[waitinghitid].endTime < time) waitinghitid++;

        
        for (let i = self.upcomingHits.length - 1; i >= 0; i--) {
          const hit = self.upcomingHits[i];
          const diff = hit.time - time;
          let despawn = -1500;
          if (hit.type === "slider") despawn -= hit.sliderTimeTotal;
          if (hit.type === "spinner") despawn -= (hit.endTime - hit.time);
          if (diff < despawn) {
            self.upcomingHits.splice(i, 1); 
            if (hit.loops) self.updateSliderLoops(hit, false);
            try { hit._container?.remove(); } catch (e) {} 
            (hit.judgements || []).forEach(j => { try { j.remove(); } catch (e) {} }); 
            hit.destroyed = true;
          }
        }

        
        
        
        const spawnTimeWindow = time + 3000;
        while (self.nextHitToSpawn < self.hits.length) {
          const hit = self.hits[self.nextHitToSpawn];

          
          let appearTime;
          if (hit.type === "spinner") {
            
            appearTime = hit.time - (self.approachTime + 300);
          } else {
            
            appearTime = hit.time - self.approachTime;
          }

          if (appearTime < spawnTimeWindow) {
            
            self.populateHit(hit); 
            self.upcomingHits.push(hit); 
            self.nextHitToSpawn++; 
          } else {
            
            break;
          }
        }
      };

      
      this.updateHitCircle = function (hit, time) {
        const diff = hit.time - time;

        
        const fullAppear = self.approachTime - self.approachFadeInTime;
        if (diff <= self.approachTime && diff > 0) {
          const mul = (diff / self.approachTime) * self.approachScale + 1; 
          hit.approach._setScale(Math.max(1, mul));
        } else {
          hit.approach._setScale(1);
        }
        if (diff <= self.approachTime && diff > fullAppear) {
          hit.approach._setAlpha((self.approachTime - diff) / self.approachFadeInTime);
        } else if (diff <= fullAppear && diff > 0) {
          hit.approach._setAlpha(1);
        }

        
        const noteFull = self.approachTime - hit.objectFadeInTime;
        const setCircleAlpha = (a) => {
          const aa = Math.max(0, Math.min(1, a));
          hit.base._setAlpha(aa * self.fillAlpha); 
          hit.circle._setAlpha(aa);                    
          for (let i = 0; i < (hit.numbers || []).length; i++) hit.numbers[i]._setAlpha(aa);
        };
        if (diff <= self.approachTime && diff > noteFull) {
          setCircleAlpha((self.approachTime - diff) / hit.objectFadeInTime);
        } else if (diff <= noteFull) {
          if (-diff > hit.objectFadeOutOffset) {
            const ta = -diff - hit.objectFadeOutOffset;
            setCircleAlpha(clamp01(1 - ta / hit.circleFadeOutTime));
            hit.approach._setAlpha(clamp01(1 - ta / 50));
          } else setCircleAlpha(1);
        }

        
        // Hit: circle and overlay expand to 1.4x while fading out (osu! default), numbers vanish.
        if (hit.score > 0 && hit.clickTime != null) {
          const ta = time - hit.clickTime;
          if (ta >= 0 && ta < 240) {
            const t = ta / 240, s = 1 + 0.4 * (1 - (1 - t) * (1 - t)), a = 1 - t;
            hit.base._setScale(s); hit.circle._setScale(s);
            hit.base._setAlpha(a * self.fillAlpha); hit.circle._setAlpha(a);
          } else { hit.base._setAlpha(0); hit.circle._setAlpha(0); }
          for (let i = 0; i < hit.numbers.length; i++) hit.numbers[i]._setAlpha(0);
          hit.approach._setAlpha(0);
        }

        this.updateJudgement(hit.judgements[0], time);
      };

      this.updateSlider = function (hit, time) {
        this.updateHitCircle(hit, time);

        const noteFull = self.approachTime - hit.objectFadeInTime;
        const diff = hit.time - time;

        const setBodyAlpha = (a) => {
          const aa = Math.max(0, Math.min(1, a));
          
          hit.body.alpha = aa;
          if (hit.reverse && hit.body.progress >= 1)  hit.reverse._setAlpha(aa);
          if (hit.tail) for (const part of hit.tail) part._setAlpha(hit.body.progress >= 1 ? aa : 0);
          
        };
        // Snaking: the body draws itself over the first third of the approach (lazer).
        if (hit.body.progress < 1) hit.body.progress = (self.approachTime - diff) / (self.approachTime / 3);
        if (diff <= self.approachTime && diff > noteFull) {
          setBodyAlpha((self.approachTime - diff) / hit.objectFadeInTime);
        } else if (diff <= noteFull) {
          if (-diff > hit.fadeOutOffset) {
            const t = clamp01((-diff - hit.fadeOutOffset) / hit.fadeOutDuration);
            setBodyAlpha(1 - t * (2 - t));
          } else {
            setBodyAlpha(1);
          }
        }

        
        function resizeFollow(dir) {
          if (!hit.followLasttime) hit.followLasttime = time;
          if (!hit.followLinearSize) hit.followLinearSize = 1;
          const dt = Math.max(0, time - hit.followLasttime);
          hit.followLinearSize = Math.max(1, Math.min(2, hit.followLinearSize + dt * dir));
          hit.followSize = hit.followLinearSize;
          hit.followLasttime = time;
        }

        if (hit.score < 0 && -diff > self.MehTime && !self.game.paused) { hit.score = 0; sliderPart(hit, false, 30, time, true); }
        if (-diff >= 0 && -diff <= hit.fadeOutDuration + hit.sliderTimeTotal) {
          let t = -diff / hit.sliderTime;
          hit.currentRepeat = Math.min(Math.ceil(t), hit.repeat);

          let atEnd = false;
          if (Math.floor(t) > hit.lastrep) {
            hit.lastrep = Math.floor(t);
            if (hit.lastrep > 0 && hit.lastrep <= hit.repeat) atEnd = true;
          }
          t = repeatclamp(Math.min(t, hit.repeat));

          const at = hit.curve.pointAt(t);
          hit.follow._setXY(at.x, at.y);
          hit.ball._setXY(at.x, at.y);
          // The ball faces its direction of travel along the path.
          const span = Math.floor(Math.min(-diff / hit.sliderTime, hit.repeat - 1e-6));
          const ahead = hit.curve.pointAt(Math.min(1, t + 0.01)), behind = hit.curve.pointAt(Math.max(0, t - 0.01));
          hit.ball._setRot(Math.atan2(ahead.y - behind.y, ahead.x - behind.x) + (span % 2 ? Math.PI : 0));

          if (hit.base._alpha > 0 && hit.score <= 0) {
            hit.base._setXY(at.x, at.y);
            hit.circle._setXY(at.x, at.y);
            for (let i = 0; i < hit.numbers.length; ++i) hit.numbers[i]._setXY(at.x + hit.numbers[i]._dx, at.y);
            hit.approach._setXY(at.x, at.y);
          }

          
          const dx = game.mouseX - at.x, dy = game.mouseY - at.y;
          const followPx = hit.followSize * self.circleRadius;
          let isfollowing = dx * dx + dy * dy <= followPx * followPx;
          const predict = game.mouse(self.realtime);
          const dx1 = predict.x - at.x, dy1 = predict.y - at.y;
          isfollowing |= dx1 * dx1 + dy1 * dy1 <= (followPx + predict.r) * (followPx + predict.r);
          const activated = (self.game.down && isfollowing) || hit.followSize > 1.01;
          self.updateSliderLoops(hit, !self.game.paused && self.game.down && isfollowing && -diff <= hit.sliderTimeTotal, time);
          for (const tick of hit.ticks) {
            if (tick.scored) continue;
            tick.sprite._setAlpha(time >= hit.time - self.approachTime && time < tick.time ? .8 : 0);
            if (time >= tick.time) {
              tick.scored = true;
              sliderPart(hit, activated, 10, tick.time, true, true);
              if (activated) self.playTicksound(hit, tick.time);
            }
          }
          
          if (activated && !hit.activatedOnce) hit.activatedOnce = true;

          if (atEnd) {
            const isTail = hit.lastrep === hit.repeat;
            sliderPart(hit, activated, 30, time, !isTail); // a dropped tail costs accuracy, not combo
            if (isTail) { self.scoreOverlay.sliderEnds.total++; if (activated) self.scoreOverlay.sliderEnds.hit++; }
            if (activated) self.playHitsound(hit, hit.lastrep, hit.time + hit.lastrep * hit.sliderTime);
            if (isTail) finishSlider(hit, time, at.x, at.y);
          }

          
          if (-diff >= 0 && -diff <= hit.sliderTimeTotal) {
            hit.ball._setAlpha(1);
            const fs = Math.max(1, hit.followSize);
            hit.follow._setAlpha(clamp01(fs - 1));
            if (self.game.down && isfollowing) resizeFollow( 1 / 100);
            else                                 resizeFollow(-1 / 100);
            hit.follow._setScale(fs / 2);
          }
          const timeAfter = -diff - hit.sliderTimeTotal;
          if (timeAfter > 0) {
            resizeFollow(-1 / 100);
            hit.follow._setScale(hit.followSize / 2);
            hit.follow._setAlpha(clamp01(hit.followSize - 1));
            hit.ball._setAlpha(self.fadeOutEasing(timeAfter / 100));
            hit.ball._setScale(1 + 0.15 * timeAfter / 100);
          }

          if (hit.repeat > 1) {
            const A = hit.repeat - (hit.repeat % 2);
            const B = hit.repeat - 1 + (hit.repeat % 2);
            if (hit.reverse)  hit.reverse._setAlpha(hit.currentRepeat < A ? 1 : 0);
            
            
            if (hit.reverse_b) {
              const showSecond = (hit.currentRepeat < B) && !!hit.activatedOnce;
              hit.reverse_b._setAlpha(showSecond ? 1 : 0);
            }
          }
        }

        for (let i = 0; i < hit.judgements.length; i++) this.updateJudgement(hit.judgements[i], time);
      };

      /* Skin spinner: top spins with the player, bottom at a third of the speed,
       * the glow fills with completion and the approach circle closes in. */
      function updateSkinnedSpinner(hit, time, alpha) {
        const P = hit.skinParts;
        const done = clamp01(hit.rotationProgress / hit.rotationRequired);
        const elapsed = clamp01((time - hit.time) / Math.max(1, hit.endTime - hit.time));
        for (const key of ['background', 'bottom', 'top', 'middle2', 'middle', 'circle']) P[key]?._setAlpha(alpha);
        P.glow?._setAlpha(alpha * done);
        P.top?._setRot(hit.rotation);
        P.bottom?._setRot(hit.rotation / 3);
        P.circle?._setRot(hit.rotation);
        P.middle?._setScale(0.8 + 0.2 * done);
        if (P.approach) { P.approach._setAlpha(time >= hit.time && time <= hit.endTime ? alpha : 0); P.approach._setScale(Math.max(0.01, 1.86 * (1 - elapsed))); }
      }

      this.updateSpinner = function (hit, time) {
        let alpha = 0;
        const appearTime = hit.time - 500;
        if (time >= appearTime) {
          if (time <= hit.endTime) {
            
            const fadeInDuration = 300;
            const fadeProgress = (time - appearTime) / fadeInDuration;
            alpha = Math.min(1, fadeProgress);
          } else {
            alpha = clamp01(1 - (time - hit.endTime) / 150);
          }
        }
        if (!hit.skinParts) { hit.top._setAlpha(alpha); hit.progress._setAlpha(alpha); hit.base._setAlpha(alpha); }

        if (time >= hit.time && time <= hit.endTime) {
          if (self.game.down) {
            const xr = self.game.mouseX - hit.x;
            const yr = self.game.mouseY - hit.y;
            const ang = Math.atan2(yr, xr);
            if (!hit.clicked) hit.clicked = true;
            else {
              let d = ang - hit.lastAngle;
              if (d > Math.PI) d -= Math.PI * 2;
              if (d < -Math.PI) d += Math.PI * 2;
              hit.rotation += d;
              hit.rotationProgress += Math.abs(d);
            }
            hit.lastAngle = ang;
          } else hit.clicked = false;
        }

        if (hit.skinParts) updateSkinnedSpinner(hit, time, alpha);
        if (time < hit.endTime) {
          if (!hit.skinParts) {
            hit.top._setRot(hit.rotation / 2);
            const prog = clamp01((time - hit.time) / (hit.endTime - hit.time));
            hit.progress._setScale(0.13 + 0.87 * prog);
          }
        } else {
          if (hit.score < 0) {
            const prog = hit.rotationProgress / hit.rotationRequired;
            let points = 0;
            if      (prog >= 1)   points = 300;
            else if (prog >= 0.9) points = 100;
            else if (prog >= 0.75)points = 50;
            self.hitSuccess(hit, points, hit.endTime);
          }
        }

        this.updateJudgement(hit.judgements[0], time);
      };

      
      this.updateHitObjects = function (time) {
        
        self.updateUpcoming(time);
        
        
        for (let i = self.upcomingHits.length - 1; i >= 0; i--) {
          const hit = self.upcomingHits[i];
          if (hit.type === "circle")  self.updateHitCircle(hit, time);
          if (hit.type === "slider")  self.updateSlider(hit, time);
          if (hit.type === "spinner") self.updateSpinner(hit, time);
          if (hit.followPoints) updateFollowPoints(hit, time);
        }
      };

      
      this.updateBackground = function (time) {
        let fade = self.game.backgroundDimRate; 
        if (time < -self.wait) fade *= Math.max(0, 1 - (-self.wait - time) / 800);
        fade = Math.max(0, Math.min(1, fade));

        
        const bgUrl = document.body?.dataset?.bgUrl;
        const effectiveFade = Math.min(Math.max(0, fade), 1);
        const key = `${bgUrl || ''}:${effectiveFade}`;
        if (self._backgroundKey === key) return;
        self._backgroundKey = key;
        try {
          if (bgUrl) {
            document.body.style.backgroundImage = `linear-gradient(rgba(0,0,0,${effectiveFade}), rgba(0,0,0,${effectiveFade})), url('${bgUrl}')`;
          } else {
            document.body.style.backgroundImage = `linear-gradient(rgba(0,0,0,${effectiveFade}), rgba(0,0,0,${effectiveFade}))`;
          }
          document.body.style.backgroundSize = 'cover';
          document.body.style.backgroundRepeat = 'no-repeat';
          document.body.style.backgroundPosition = 'center';
        } catch (e) {  }
      };

      this.render = function () {
        this.realtime = Date.now();
        let time;
        if (this.audioReady) time = self.osu.audio.getPosition() * 1000 + self.offset;

        if (typeof time !== "undefined" && self.started && !self.game.paused && !self.ended) {
          const nextapproachtime =
            (waitinghitid < self.hits.length &&
             self.hits[waitinghitid].time - (self.hits[waitinghitid].approachTime || self.approachTime) > time)
              ? self.hits[waitinghitid].time - (self.hits[waitinghitid].approachTime || self.approachTime)
              : -1;
          if (!self.tutorial) self.breakOverlay.countdown(nextapproachtime, time);
          self.updateBackground(time);
          self.updateHitObjects(time);
          self.storyboard.update(time);
          self.scoreOverlay.update(time);
          self.game.updatePlayerActions(time);

          
          if (self.game.multiplayer && !self.noFail && self.scoreOverlay?.HP <= 0) {
            self.scoreOverlay.HP = 0;
            if (!self.multiplayerFailed) {
              self.multiplayerFailed = true;
              window.osuFx?.play('gameplay/failsound', { volume: .6 });
              document.dispatchEvent(new CustomEvent('osu:multiplayer-failed'));
            }
          } else if (!self.noFail && !self.game.paused &&
              self.scoreOverlay &&
              typeof self.scoreOverlay.HP !== "undefined" &&
              self.scoreOverlay.HP <= 0) {
            self.game.paused = true;
            self.failed = true;
            self.stopSliderLoops?.();
            if(document.pointerLockElement===host)document.exitPointerLock();
            self.storyboard.pause();
            
            // osu!lazer FailAnimationContainer: 2.5 s low-pass + slowdown, falling objects, red flash.
            const fx = window.osuFx, area = document.getElementById("game-area"), track = self.osu?.audio;
            const animateFail = fx && !fx.reduced.matches;
            const clearFail = () => { area?.getAnimations().forEach(a => a.cancel()); area?.querySelectorAll('.hitobj').forEach(o => o.getAnimations().forEach(a => a.cancel())); document.querySelector('.failFlash')?.remove(); };
            if (animateFail && track?.source && track.audio) {
              try {
                const ac = track.audio, t = ac.currentTime, src = track.source, lp = ac.createBiquadFilter();
                lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(20000, ac.sampleRate / 2), t); lp.frequency.exponentialRampToValueAtTime(300, t + 2.5);
                src.disconnect(); src.connect(lp); lp.connect(track.gain);
                src.playbackRate.setValueAtTime(src.playbackRate.value, t); src.playbackRate.linearRampToValueAtTime(.05, t + 2.5);
              } catch (_) { track.pause?.(); }
            } else track?.pause?.();
            fx?.play('gameplay/failsound');
            if (animateFail && area) {
              fx.anim(area, [{ scale: 1, rotate: '0deg', filter: 'grayscale(0) brightness(1)' }, { scale: .85, rotate: '1deg', filter: 'grayscale(1) brightness(.6)' }], 2500, 'OutQuart');
              const red = document.createElement('div'); red.className = 'failFlash'; document.body.append(red);
              red.animate([{ opacity: .6 }, { opacity: 0 }], { duration: 1000, fill: 'forwards' });
              area.querySelectorAll('.hitobj').forEach(o => { o.style.transformBox = 'fill-box'; o.style.transformOrigin = 'center';
                o.animate([{ translate: '0 0', rotate: '0deg', scale: 1, opacity: 1 }, { translate: '0 400px', rotate: (Math.random() * 90 - 45) + 'deg', scale: .5, opacity: 0 }], { duration: 2500, fill: 'forwards' }); });
            }
            const fm = document.getElementById("fail-menu");
            if (fm) setTimeout(() => {
              if (self.destroyed) return;
              track?.pause?.();
              fm.removeAttribute("hidden");
              fm.style.zIndex = "99995";
              fm.style.pointerEvents = "auto";
              const btnr = document.getElementById("failbtn-retry");
              const btnq = document.getElementById("failbtn-quit");
              if (btnr) btnr.onclick = function () {
                clearFail(); fm.setAttribute("hidden", ""); btnr.onclick = btnq.onclick = null; self.retry();
              };
              if (btnq) btnq.onclick = function () {
                clearFail();
                try { fm.setAttribute("hidden", ""); } catch (e) {}
                try { document.getElementById("pause-menu").setAttribute("hidden", ""); } catch (e) {}
                try { self.game.paused = false; self.osu?.audio?.pause?.(); } catch (e) {}
                self.quit();
              };
            }, animateFail ? 2500 : 0);
          }
        } else if (!self.audioReady) {
          self.updateBackground(-100000);
        }

        
        ensureCursorPortal();
        updateCursorPortal(self.game, gfx);

        self.loadingMenu.update(Date.now());

        
        if (time > self.endTime) {
          if (!self.ended) {
            self.ended = true; self.stopSliderLoops?.();
            self.pause = function () {};
            self.scoreOverlay.visible = false;
            
            
            self.storyboard.pause();
            self.scoreOverlay.showSummary(self.track.metadata, self.hitErrors, self.retry, self.quit)
              .catch(() => {});
          }
          
          try {
            const bgUrl = document.body?.dataset?.bgUrl;
            if (bgUrl) {
              document.body.style.backgroundImage = `linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0)), url('${bgUrl}')`;
            } else {
              document.body.style.backgroundImage = `linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0))`;
            }
          } catch (e) {  }
        }
      };

      
      this.start = function () {
        if (self.destroyed) return;
        const needsCapture=capturesMouse() && document.pointerLockElement!==host;
        if (self.game.multiplayer) {
          const context = self.osu.audio.audio;
          if (context.state === 'suspended') {
            context.resume().catch(() => {});
            host.addEventListener('pointerdown', () => context.resume().catch(() => {}), { once: true });
          }
          if (needsCapture) host.addEventListener('pointerdown', () => { if (!self.destroyed && capturesMouse()) host.requestPointerLock?.()?.catch?.(() => {}); }, { once: true });
        } else if (self.osu.audio.audio.state === 'suspended' || needsCapture) {
          if (!host.querySelector('.game-start-prompt')) {
            const prompt = document.createElement('button');
            prompt.className = 'game-start-prompt';
            const keys=[self.game.K1code||'KeyZ',self.game.K2code||'KeyX'].map(code=>code.replace(/^Key|^Digit/g,'')).join(' / ');
            prompt.textContent = touchOnly.matches
              ? `${self.tutorial?'Tap to start the tutorial':'Tap to start'} · Tap the circles, hold on sliders and spin with your finger`
              : `${self.tutorial?'Click to start the tutorial':'Click to start'} · Aim with your mouse, tap ${keys}${self.game.allowMouseButton?' or click':''}`;
            host.appendChild(prompt);
            prompt.onclick = async () => {
              if(needsCapture){try{if(!host.requestPointerLock)throw new Error('Mouse capture unavailable');await host.requestPointerLock();}catch{self.pointerLockDeclined=true;self.game.cursorSensitivity=1;window.osuToast?.('Mouse capture is unavailable. Normal cursor movement is active.',true);}}
              await self.osu.audio.audio.resume();prompt.remove();self.start();
            };
          }
          return;
        }
        self.started = true;
        self.osu.audio.gain.gain.value = self.game.musicVolume;
        self.osu.audio.playbackRate = self.playbackRate;
        const replayStart = self.game.replay?.seekTo?.();
        if (replayStart != null) {
          const posoffsetMs = self.osu.audio.posoffset || 0;
          self.osu.audio.position = (replayStart + posoffsetMs) / 1000;
          self.osu.audio.play(0);
          return;
        }
        try {
          if (self.hits && self.hits.length > 0) {
            const firstHitMs = Number(self.hits[0].time) || 0;
            if (!self.tutorial && firstHitMs > 5000 && self.game.autoSkip !== false) {
              const desiredStartMs = Math.max(0, firstHitMs - 5000);
              
              
              
              const posoffsetMs = (self.osu.audio && self.osu.audio.posoffset) ? self.osu.audio.posoffset : 0;
              const desiredInternalSec = desiredStartMs / 1000 + posoffsetMs / 1000;
              
              self.osu.audio.position = desiredInternalSec;
              self.osu.audio.play(0);
              return;
            }
          }
        } catch (e) {  }

        
        self.osu.audio.play(800 + self.wait);
      };
      this.retry = function () {
        document.dispatchEvent(new CustomEvent('osu:results-retry'));
        if (!self.game.paused) { self.osu.audio.pause(); self.game.paused = true; }
        self.destroy();
        window.osuSettings?.applyToGame(self.game);
        document.body.classList.remove('results-visible');
        document.getElementById('results-overlay')?.remove();
        window.osuShell?.close();
        self.constructor(self.game, self.osu, self.track);
        self.storyboard.load().then(() => {
          if (self.destroyed) return;
          self.endTime = Math.max(self.endTime, self.storyboard.endTime);
          self.scoreOverlay.totalDurationMs = self.endTime; self.scoreOverlay.introEnd = self.hits[0]?.time || 0;
          self.loadingMenu.hide();
          self.audioReady = true;
          self.start();
        });
      };
      this.quit = function () {
        if(window.osuApp)return window.osuApp.quit();
        try { self.osu?.audio?.pause?.(); } catch (e) {}
        try { self.destroy(); } catch (e) {}
        if (window.quitGame) window.quitGame();
      };
      this.destroy = function () {
        self.destroyed = true;
        self.stopSliderLoops?.();
        if(document.pointerLockElement===host)document.exitPointerLock();
        self.osu?.audio?.pause?.();
        self.storyboard.destroy();
        if (self.defaultComboBreak) self.game.sampleComboBreak = self.defaultComboBreak;
        // A fail animation fills forwards (grayscale + dim) on the shared #game-area;
        // clear it so the next map does not start grey after "fail -> quit".
        try { host.getAnimations().forEach(a => a.cancel()); document.querySelectorAll('.failFlash').forEach(node => node.remove()); } catch (e) {}
        window.removeEventListener('blur', onBlur);
        document.removeEventListener('pointerlockchange',onPointerLockChange);
        try { self.breakOverlay._root.remove(); } catch (e) {}
        try { self.scoreOverlay.destroy(); } catch (e) {}
        try { self.loadingMenu._root.remove(); } catch (e) {}
        try { svg.remove(); } catch (e) {}
        try { hud.remove(); } catch (e) {}
        
        try { host.querySelectorAll(':scope > div').forEach(n => n.remove()); } catch (e) {}
        try {
          if (self._bgObjectUrl) { try { URL.revokeObjectURL(self._bgObjectUrl); } catch (e) {} self._bgObjectUrl = null; }
        } catch (e) {}
        try {
          
          const url = document.body?.dataset?.bgUrl;
          if (url && (!self._bgObjectUrl || self._bgObjectUrl !== url)) {
            try { URL.revokeObjectURL(url); } catch (e) {}
          }
          document.body.style.backgroundImage = '';
          if (document.body && document.body.dataset) delete document.body.dataset.bgUrl;
        } catch (e) {}
        window.onresize = null;
        self.game.cleanupPlayerActions();
        if (cursorPortal) cursorPortal.style.display = 'none';
        if (cursorNode) setHardwareCursor('');
        self.render = function () {};
      };

      
      let landscape = innerWidth > innerHeight;
      window.onresize = function () {
        const rotated = landscape !== innerWidth > innerHeight;
        landscape = innerWidth > innerHeight;
        if (self.audioReady && !self.game.multiplayer && (rotated || !touchOnly.matches)) self.pause();
        self.calcSize();
        self.scoreOverlay.resize({ width: window.innerWidth, height: window.innerHeight });
        self.loadingMenu.resize({ width: window.innerWidth, height: window.innerHeight });
        self.breakOverlay.resize({ width: window.innerWidth, height: window.innerHeight });

        ensureCursorPortal();
        updateCursorPortal(self.game, gfx);
      };
      const onBlur = () => { if (self.audioReady && !self.game.multiplayer) self.pause(); };
      const onPointerLockChange=()=>{if(!document.pointerLockElement&&self.started&&!self.game.paused&&!self.ended&&!self.failed&&!self.destroyed&&!self.game.multiplayer&&capturesMouse())self.pause();};
      document.addEventListener('pointerlockchange',onPointerLockChange);
      window.addEventListener('blur', onBlur);
  }

export default Playback;

