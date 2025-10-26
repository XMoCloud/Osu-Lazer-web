(function() {
  const audio = document.getElementById('bgm');
  const video = document.getElementById('introVideo');
  const startOverlay = document.getElementById('startOverlay');
  const whiteFade = document.getElementById('whiteFade');
  const main = document.getElementById('main');
  const logo = document.getElementById('logo');
  const logoStable = document.getElementById('logo-stable-sibling');
  const menuStrip = document.getElementById('menuStrip');
  const vizWrap = document.getElementById('vizWrap');
  const sfxOpen = document.getElementById('sfxOpen');
  const sfxBack = document.getElementById('sfxBack');
  const sfxHover = document.getElementById('sfxHover');
  const menuRight = document.querySelector('#menuStrip .menuRight');
  const topBar = document.getElementById('topBar');
  const songTitleEl = document.getElementById('songTitle');
  const ctrlPrev = document.getElementById('ctrlPrev');
  const ctrlToggle = document.getElementById('ctrlToggle');
  // We no longer rely on font icon node; we'll toggle class on ctrlToggle instead
  const ctrlNext = document.getElementById('ctrlNext');

  let audioReady = false;
  let videoReady = false;
  let rafId = 0;

  // Simple playlist model to support future imports
  const playlist = [
    { src: 'sounds/Trinagles.mp3', artist: 'cYsmix', title: 'Triangles' }
  ];
  let currentTrackIndex = 0;

  function updateSongTitle() {
    if (!songTitleEl) return;
    const t = playlist[currentTrackIndex];
    songTitleEl.textContent = `${t.artist} - ${t.title}`;
  }

  function setTrack(index, autoplay = true) {
    if (index < 0) index = (playlist.length + (index % playlist.length)) % playlist.length;
    if (playlist.length > 0) index = index % playlist.length;
    currentTrackIndex = index;
    const t = playlist[currentTrackIndex];
    const desired = t.src;
    // If different source, set it; comparing absolute vs relative, so set unconditionally
    audio.src = desired;
    // Reset kick detector state so beat resumes promptly
    prevSpec = null;
    fluxHistory = [];
    fluxSum = 0; fluxSumSq = 0;
    lastKickTime = -Infinity;
    kickPulse = 0;
    // Ensure audio context is running
    try { if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); } catch(e) {}
    updateSongTitle();
    if (autoplay) {
      try { audio.play(); } catch(e) {}
    }
    // Update toggle icon to stop if playing
    if (ctrlToggle) ctrlToggle.classList.toggle('paused', audio.paused);
  }

  // Web Audio analysis for real-time bass kick detection (bass-only, no BPM baseline)
  let audioCtx = null, analyser = null, freqData = null;
  // Spectral flux state (bass band only)
  let prevSpec = null;              // Float32Array storing previous normalized magnitudes (0..1)
  let fluxHistory = [];             // rolling window of past flux values
  let fluxSum = 0, fluxSumSq = 0;   // sums for mean/std without full recompute
  const fluxWindow = 48;            // ~0.8s at 60fps
  // Kick pulse envelope (raised on detected onsets, then decays)
  let kickPulse = 0;
  let lastKickTime = -Infinity;
  const kickConfig = {
    minHz: 55,
    maxHz: 130,
    thresholdK: 2.2,       // much higher threshold = less sensitive, subtle beat
    refractory: 0.16,      // slightly longer refractory to avoid double triggers
    decayPerSec: 7.5,      // quick return to normal
    amp: 0.03,             // much smaller scale-down for minimal movement
    gamma: 0.85            // smooth ease-out
  };

  // Visualizer configuration/state
  const viz = {
    halfBands: 48,           // mirrored values for a symmetrical ring (total bars = 96)
    minHz: 60,
    maxHz: 16000,
  barWidth: 2.4,           // wider bars since there are fewer of them
  minLen: 4.0,             // px - subtle idle length
  maxLen: 110.0,           // px primary range (extends well outside logo)
  extraLen: 20.0,          // gentle overshoot when signal exceeds 1
  rotSpeed: 18,            // deg/sec, slightly slower for smoother motion
    bars: [],                // {g, rect}
    vals: [],                // smoothed amplitudes [0..1]
    angle: 0,                // rotation angle (deg)
    svg: null,
    gRot: null,
    size: 0,                 // current wrap size in px (square)
    radius: 0                // base radius in px
  };

  // Hover spring state (bouncy on enter/leave)
  let hoverTarget = 0;   // 0 not hovered, 1 hovered
  let hoverX = 0;        // current hover amount
  let hoverV = 0;        // velocity for spring
  const spring = { k: 72, c: 4 }; // faster and bouncier

  // Menu open/close scale blending
  let menuTarget = 1.0;  // 1 normal, <1 when menu is open (logo shrinks)
  let menuScale = 1.0;
  let menuV = 0;
  const menuSpring = { k: 32, c: 5 };

  // Menu left shift for making space for buttons
  let menuShiftTarget = 0; // px
  let menuShiftX = 0;
  let menuShiftV = 0;
  const shiftSpring = { k: 28, c: 5 };

  function tryAutoplay() {
    // Reset to start and attempt to play both in sync
    if (!isFinite(audio.duration)) audio.currentTime = 0;
    if (!isFinite(video.duration)) video.currentTime = 0;
    const aPlay = audio.play();
    const vPlay = video.play();

    // Handle autoplay restrictions gracefully
    Promise.allSettled([aPlay, vPlay]).then(results => {
      const audioOK = results[0].status === 'fulfilled';
      const videoOK = results[1].status === 'fulfilled';
      if (!audioOK || !videoOK) {
        startOverlay.classList.add('active');
      }
    });
  }

  function begin() {
    startOverlay.classList.remove('active');
    tryAutoplay();
    // Prepare audio analysis on user gesture
    setupAudioAnalysis();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }

  function bothReady() {
    return audioReady && videoReady;
  }

  function setupAudioAnalysis() {
    if (audioCtx) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = audioCtx.createMediaElementSource(audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024; // smaller FFT for more responsive bins
      analyser.smoothingTimeConstant = 0.2; // very responsive for live feel
      // tap the audio into the analyser and route to output
      src.connect(analyser);
      src.connect(audioCtx.destination);
      freqData = new Uint8Array(analyser.frequencyBinCount);
    } catch (e) {
      console.warn('Audio analysis unavailable:', e);
    }
  }

  function updateBassKick(dt) {
    if (!analyser || !freqData) return;
    analyser.getByteFrequencyData(freqData);
    const sampleRate = audioCtx.sampleRate;
    const nyquist = sampleRate / 2;
    const binHz = nyquist / freqData.length;

    // Focus strictly on bass (kicks): ~45-150 Hz
    const minBin = Math.max(0, Math.floor(kickConfig.minHz / binHz));
    const maxBin = Math.min(freqData.length - 1, Math.floor(kickConfig.maxHz / binHz));

    // Prepare previous spectrum buffer
    if (!prevSpec || prevSpec.length !== freqData.length) {
      prevSpec = new Float32Array(freqData.length);
      for (let i = 0; i < prevSpec.length; i++) prevSpec[i] = 0;
    }

    // Spectral flux: sum of positive differences in the bass band
    let flux = 0;
    for (let i = minBin; i <= maxBin; i++) {
      const cur = freqData[i] / 255;       // normalize to 0..1
      const diff = cur - prevSpec[i];
      if (diff > 0) flux += diff;
      prevSpec[i] = cur;
    }

    // Adaptive threshold from recent history
    // Maintain rolling sums for mean/std
    fluxHistory.push(flux);
    fluxSum += flux;
    fluxSumSq += flux * flux;
    if (fluxHistory.length > fluxWindow) {
      const old = fluxHistory.shift();
      fluxSum -= old;
      fluxSumSq -= old * old;
    }
    const n = fluxHistory.length;
    const mean = n > 0 ? fluxSum / n : 0;
    const variance = Math.max(0, (n > 0 ? (fluxSumSq / n) - mean * mean : 0));
    const std = Math.sqrt(variance);
    const threshold = mean + kickConfig.thresholdK * std;

    // Refractory and trigger
    const now = audio.currentTime || 0;
    const canTrigger = (now - lastKickTime) >= kickConfig.refractory;
    if (canTrigger && flux > threshold && flux > 0.001) {
      lastKickTime = now;
      kickPulse = 1; // instant pop on detected kick
    } else {
      // Natural decay
      kickPulse = Math.max(0, kickPulse - kickConfig.decayPerSec * dt);
    }
  }

  // (Removed BPM-based updateBeat in favor of real-time bass detection)

  function updateSpring(dt, x, v, target, K, C) {
    // Simple damped spring integrator
    const a = -K * (x - target) - C * v;
    v += a * dt;
    x += v * dt;
    return [x, v];
  }

  function applyLogoTransform(scale, stableScale) {
    const tx = menuShiftX | 0; // integer px
    logo.style.transform = `translate3d(${tx}px,0,0) scale(${scale.toFixed(4)})`;
    if (logoStable) {
      logoStable.style.transform = `translate3d(${tx}px,0,0) scale(${stableScale.toFixed(4)})`;
    }
    // Visualizer translation/scale is applied in frame() based on menuScale/hoverScale
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    // Compute dt in seconds
    frame.prev = frame.prev || now;
    const dt = Math.min(0.05, (now - frame.prev) / 1000); // clamp dt
    frame.prev = now;

  updateBassKick(dt);

    // Hover spring towards hoverTarget with bounce
    [hoverX, hoverV] = updateSpring(dt, hoverX, hoverV, hoverTarget, spring.k, spring.c);
    const hoverScale = 1 + 0.22 * hoverX; // up to +22%, snappier

    // Menu scale spring
  [menuScale, menuV] = updateSpring(dt, menuScale, menuV, menuTarget, menuSpring.k, menuSpring.c);
  [menuShiftX, menuShiftV] = updateSpring(dt, menuShiftX, menuShiftV, menuShiftTarget, shiftSpring.k, shiftSpring.c);

    // Bass-only visual pulse: scale DOWN slightly and quickly, then ease back smoothly
    const pulse = Math.pow(Math.min(1, Math.max(0, kickPulse)), kickConfig.gamma);
    const beatScale = 1 - kickConfig.amp * pulse;
    const menuAndHoverScale = hoverScale * menuScale;
    const finalScale = beatScale * menuAndHoverScale;
    applyLogoTransform(finalScale, menuAndHoverScale);

    // Update visualizer rotation and bars
    updateVisualizer(dt);

    // Move and scale the visualizer with the logo's click-driven shrink and hover (but not beat)
    if (vizWrap) {
      const tx = menuShiftX | 0;
      const vizScale = (hoverScale * menuScale);
      vizWrap.style.transform = `translate(calc(-50% + ${tx}px), -50%) scale(${vizScale.toFixed(4)})`;
      vizWrap.style.transformOrigin = 'center center';
    }

    // Position the menu buttons so they touch the right side of the logo
    if (menuStrip.classList.contains('open') && menuRight && logoStable) {
      const stripRect = menuStrip.getBoundingClientRect();
      const logoRect = logoStable.getBoundingClientRect(); // Use the stable element
      // Shift left by a more aggressive amount to guarantee overlap
      const overlap = 12; 
      const left = Math.max(0, Math.round(logoRect.right - stripRect.left - overlap));
      menuRight.style.left = left + 'px';
    }
  }

  // Prepare: wait until both media are ready enough to start in sync
  audio.addEventListener('canplay', () => { audioReady = true; if (bothReady()) tryAutoplay(); }, { once: true });
  video.addEventListener('canplay', () => { videoReady = true; if (bothReady()) tryAutoplay(); }, { once: true });

  // If metadata already loaded (fast cache), mark ready
  if (audio.readyState >= 2) audioReady = true;
  if (video.readyState >= 2) videoReady = true;
  if (bothReady()) {
    // Attempt autoplay immediately on quick loads
    tryAutoplay();
  } else {
    // Fallback safety: attempt after a short delay
    setTimeout(() => { if (bothReady()) tryAutoplay(); }, 500);
  }

  // User gesture fallback: click anywhere on overlay to start
  startOverlay.addEventListener('click', begin);

  // When the intro video ends, fade to white quickly, then reveal main page
  video.addEventListener('ended', () => {
    whiteFade.classList.add('active');
    // After fade, hide intro and show main
    const done = () => {
      document.body.style.overflow = 'hidden';
      document.getElementById('intro').style.display = 'none';
      main.classList.add('active');
      // Remove the fade shortly after in case of lingering white layer
      setTimeout(() => { whiteFade.classList.remove('active'); }, 80);
      // Start analysis and rAF once main is visible
      setupAudioAnalysis();
      if (audioCtx && audioCtx.state === 'suspended') {
        const resume = () => { audioCtx.resume(); window.removeEventListener('click', resume); };
        window.addEventListener('click', resume);
      }
      // Build the circular audio visualizer around the logo
      buildVisualizer();
      layoutVisualizer();
      if (!rafId) rafId = requestAnimationFrame(frame);
    };
    // Wait for the CSS transition to finish
    whiteFade.addEventListener('transitionend', done, { once: true });
  });

  // Hover interactions for bouncy effect
  logo.addEventListener('mouseenter', () => { hoverTarget = 1; hoverV += 4; });
  logo.addEventListener('mouseleave', () => { hoverTarget = 0; hoverV -= 4; });

  // Menu open/close interactions
  function openMenu() {
    if (menuStrip.classList.contains('open')) return;
    menuStrip.classList.add('open');
    menuTarget = 0.68; // shrink logo while menu is open
    // Shift logo left to make space for right-side buttons
    const target = -Math.min(320, Math.round(window.innerWidth * 0.18));
    menuShiftTarget = target;
    // Play open SFX
    try { if (sfxOpen) { sfxOpen.currentTime = 0; sfxOpen.play(); } } catch(e) {}
    if (topBar) {
      updateSongTitle();
      topBar.classList.add('active');
    }
  }
  function closeMenu() {
    if (!menuStrip.classList.contains('open')) return;
    menuStrip.classList.remove('open');
    menuTarget = 1.0;
    menuShiftTarget = 0;
    // Clear hover state
    menuStrip.classList.remove('hover-play','hover-import');
    // Play back SFX
    try { if (sfxBack) { sfxBack.currentTime = 0; sfxBack.play(); } } catch(e) {}
    if (topBar) topBar.classList.remove('active');
  }
  // Flash the logo white briefly on click (inside the image only)
  logo.addEventListener('click', () => {
    // retrigger CSS animation
    logo.classList.remove('flash');
    void logo.offsetWidth; // force reflow
    logo.classList.add('flash');

    if (menuStrip.classList.contains('open')) closeMenu(); else openMenu();
  });
  // Cleanup class when animation ends (optional, keeps DOM tidy)
  logo.addEventListener('animationend', (e) => {
    if (e.animationName === 'logoFlash') {
      logo.classList.remove('flash');
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeMenu();
    }
  });

  // Recompute shift target on resize when menu is open
  window.addEventListener('resize', () => {
    if (menuStrip.classList.contains('open')) {
      menuShiftTarget = -Math.min(320, Math.round(window.innerWidth * 0.18));
    }
    layoutVisualizer();
  });

  // ---------- Circular Visualizer Implementation ----------
  function buildVisualizer() {
    if (!vizWrap) return;
    // Clear previous
    vizWrap.innerHTML = '';
    viz.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    viz.gRot = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    viz.svg.appendChild(viz.gRot);
    vizWrap.appendChild(viz.svg);

    // Create mirrored bars arranged in full circle
    viz.bars = [];
    viz.vals = new Array(viz.halfBands).fill(0);
    const totalBars = viz.halfBands * 2;
    for (let i = 0; i < totalBars; i++) {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('class', 'viz-bar');
      g.appendChild(r);
      viz.gRot.appendChild(g);
      viz.bars.push({ g, r });
    }
  }

  // ---------- Menu buttons interactions ----------
  (function setupMenuButtons(){
    const btnPlay = document.querySelector('#menuStrip .menuBtn.play');
    const btnImport = document.querySelector('#menuStrip .menuBtn.import');
    const btnExit = document.querySelector('#menuStrip .menuBtn.exit');
  if (!btnPlay || !btnImport || !btnExit) return;

    const enterPlay = () => {
      menuStrip.classList.add('hover-play');
      menuStrip.classList.remove('hover-import');
      try { if (sfxHover) { sfxHover.currentTime = 0; sfxHover.play(); } } catch(e) {}
    };
    const leavePlay = () => {
      menuStrip.classList.remove('hover-play');
    };
    const enterImport = () => {
      menuStrip.classList.add('hover-import');
      menuStrip.classList.remove('hover-play');
      try { if (sfxHover) { sfxHover.currentTime = 0; sfxHover.play(); } } catch(e) {}
    };
    const leaveImport = () => {
      menuStrip.classList.remove('hover-import');
    };

    btnPlay.addEventListener('mouseenter', enterPlay);
    btnPlay.addEventListener('mouseleave', leavePlay);
    btnImport.addEventListener('mouseenter', enterImport);
    btnImport.addEventListener('mouseleave', leaveImport);

    const enterExit = () => {
      menuStrip.classList.add('hover-exit');
      menuStrip.classList.remove('hover-play','hover-import');
      try { if (sfxHover) { sfxHover.currentTime = 0; sfxHover.play(); } } catch(e) {}
    };
    const leaveExit = () => {
      menuStrip.classList.remove('hover-exit');
    };
    btnExit.addEventListener('mouseenter', enterExit);
    btnExit.addEventListener('mouseleave', leaveExit);

    // Optional: Click handlers (stub)
    btnPlay.addEventListener('click', () => {
      // TODO: start game flow
    });
    btnImport.addEventListener('click', () => {
      // TODO: open file picker/import maps flow
    });
    btnExit.addEventListener('click', () => {
      // Exit flow: close menu, fade to black, play outro, then close tab
      closeMenu();
      const blackFade = document.getElementById('blackFade');
      const outro = document.getElementById('outro');
      const outroVideo = document.getElementById('outroVideo');
      try { audio.pause(); } catch (e) {}
      if (blackFade) blackFade.classList.add('active');

      const runOutro = () => {
        if (outro) outro.classList.add('active');
        if (blackFade) blackFade.classList.remove('active');
        if (outroVideo) {
          try {
            outroVideo.currentTime = 0;
            const p = outroVideo.play();
            if (p && typeof p.then === 'function') {
              p.catch(() => finishAndClose());
            }
            outroVideo.addEventListener('ended', finishAndClose, { once: true });
          } catch (e) {
            finishAndClose();
          }
        } else {
          finishAndClose();
        }
      };

      const finishAndClose = () => {
        try { window.close(); } catch(e) {}
        // Best-effort fallback for browsers that block window.close()
        try { window.open('', '_self'); window.close(); } catch(e) {}
      };

      // Wait for the black fade to complete before showing outro
      if (blackFade) {
        blackFade.addEventListener('transitionend', runOutro, { once: true });
      }
      // Safety timeout if transitionend doesn't fire
      setTimeout(runOutro, 260);
    });
  })();

  // ---------- Top bar controls ----------
  (function setupTopBar(){
    if (!topBar) return;
    updateSongTitle();
  const onPlay = () => { if (ctrlToggle) ctrlToggle.classList.remove('paused'); };
  const onPause = () => { if (ctrlToggle) ctrlToggle.classList.add('paused'); };
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);

    if (ctrlPrev) ctrlPrev.addEventListener('click', () => {
      const wasPlaying = !audio.paused;
      setTrack(currentTrackIndex - 1, wasPlaying);
    });
    if (ctrlNext) ctrlNext.addEventListener('click', () => {
      const wasPlaying = !audio.paused;
      setTrack(currentTrackIndex + 1, wasPlaying);
    });
    if (ctrlToggle) ctrlToggle.addEventListener('click', () => {
      if (audio.paused) {
        try { audio.play(); } catch(e) {}
      } else {
        audio.pause();
      }
    });
  })();

  // Initialize current song title on load
  updateSongTitle();

  function layoutVisualizer() {
    if (!vizWrap || !viz.svg) return;
    // Size the wrap slightly larger than the logo size
    const lw = logo.offsetWidth || 400;
    const size = Math.round(lw * 1.25);
    viz.size = size;
    vizWrap.style.width = `${size}px`;
    vizWrap.style.height = `${size}px`;

    // SVG viewBox and center
    viz.svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    const cx = size / 2, cy = size / 2;
    // Base radius inside the logo so bars emerge from behind the logo edge
    viz.radius = Math.round((lw / 2) * 0.72);

    // Position bars
    const totalBars = viz.halfBands * 2;
    const angleStep = 360 / totalBars;
    const w = viz.barWidth;
    for (let i = 0; i < totalBars; i++) {
      const { g, r } = viz.bars[i];
      const ang = i * angleStep;
      g.setAttribute('transform', `translate(${cx},${cy}) rotate(${ang}) translate(0, -${viz.radius})`);
      // Initialize tiny bar
      r.setAttribute('x', (-w / 2).toFixed(2));
      r.setAttribute('y', (-viz.minLen).toFixed(2));
      r.setAttribute('width', w.toFixed(2));
      r.setAttribute('height', viz.minLen.toFixed(2));
      // Rectangular bars (no rounded corners)
      r.setAttribute('rx', '0');
      r.setAttribute('ry', '0');
    }
  }

  function updateVisualizer(dt) {
    if (!viz.svg || !analyser || !freqData) return;
    
    // Get fresh frequency data for the visualizer - CRITICAL for real-time
    analyser.getByteFrequencyData(freqData);
    
    // Rotate group
    viz.angle = (viz.angle + viz.rotSpeed * dt) % 360;
    const size = viz.size;
    const cx = size / 2, cy = size / 2;
    viz.gRot.setAttribute('transform', `rotate(${viz.angle}, ${cx}, ${cy})`);

    // Direct mapping: divide frequency bins evenly across our halfBands (mirrored later)
    const hb = viz.halfBands;
    const binCount = freqData.length;

    for (let i = 0; i < hb; i++) {
      // Sample a proportional block of frequency bins for this bar
      let startBin = Math.floor((i / hb) * binCount);
      let endBin = Math.floor(((i + 1) / hb) * binCount);
      if (endBin <= startBin) endBin = Math.min(startBin + 1, binCount);

      // Get average amplitude in this frequency range
      let sum = 0;
      for (let b = startBin; b < endBin; b++) {
        sum += freqData[b];
      }
      const count = Math.max(1, endBin - startBin);
      const avg = sum / count;

      // Normalize and apply a noise floor to prevent constant bars
      let normalized = avg / 255.0;
      const noiseFloor = 0.1;
      if (normalized < noiseFloor) {
        normalized = 0;
      } else {
        normalized = (normalized - noiseFloor) / (1 - noiseFloor);
        normalized = Math.pow(normalized, 0.9) * 1.1;
      }

      // Light smoothing: keep fast attack but controlled decay
      const prev = viz.vals[i] || 0;
      const up = 0.55, down = 0.4; // slightly quicker than previous to keep bars lively
      const alpha = normalized > prev ? up : down;
      viz.vals[i] = prev + (normalized - prev) * alpha;
    }

    // Apply mirrored values to full circle bars
    const totalBars = hb * 2;
    for (let i = 0; i < totalBars; i++) {
      const idx = i % hb;
      const v = viz.vals[idx];
      const base = Math.min(1, Math.max(0, v));
      const extra = Math.max(0, v - 1);
      const len = viz.minLen + (viz.maxLen - viz.minLen) * base + viz.extraLen * extra;
      const { r } = viz.bars[i];
      r.setAttribute('y', (-len).toFixed(2));
      r.setAttribute('height', len.toFixed(2));
    }
  }

})();
