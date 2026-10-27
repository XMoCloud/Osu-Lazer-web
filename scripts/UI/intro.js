(() => {
  const audio = window.osuMenuAudio;
  const intro = document.getElementById('intro');
  const video = document.getElementById('introVideo');
  const start = document.getElementById('startOverlay');
  const main = document.getElementById('main');
  const logo = document.getElementById('logo');
  const visual = document.getElementById('logoVisual');
  const strip = document.getElementById('menuStrip');
  const top = document.getElementById('topBar');
  let revealed = false, menuOpen = false, selecting = false, frameId = 0, previous = 0;
  let hover = 0, hoverVelocity = 0, hoverTarget = 0, press = 1, pressVelocity = 0, pressTarget = 1;
  let size = 1, sizeVelocity = 0, shiftX = 0, shiftY = 0, logoWidth = 500, width = innerWidth, height = innerHeight;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sfx = id => { const sound = document.getElementById(id); if (sound) { sound.currentTime = 0; sound.play().catch(() => {}); } };
  function measure() {
    width = innerWidth; height = innerHeight;
    logoWidth = visual.offsetWidth;
  }
  function spring(x, velocity, target, dt, stiffness = 140, damping = 17) {
    velocity += ((target - x) * stiffness - velocity * damping) * dt;
    return [x + velocity * dt, velocity];
  }
  function frame(now) {
    frameId = 0;
    if (document.hidden || !revealed) return;
    const dt = Math.min(.032, (now - (previous || now)) / 1000);
    previous = now;
    [hover, hoverVelocity] = spring(hover, hoverVelocity, hoverTarget, dt, 110, 15);
    [press, pressVelocity] = spring(press, pressVelocity, pressTarget, dt, 180, 14);
    const menuScale = width <= 600 ? .46 : .47;
    const menuShift = Math.min(310,width*.16);
    const targetSize = selecting ? .34 : menuOpen ? menuScale : 1;
    [size, sizeVelocity] = spring(size, sizeVelocity, targetSize, dt, 90, 17);
    const targetX = selecting ? width / 2 - logoWidth * .34 * .35 : menuOpen ? -menuShift : 0;
    const targetY = selecting ? height / 2 - logoWidth * .34 * .4 : menuOpen ? 28 : 0;
    const damping = 1 - Math.exp(-dt * 11);
    shiftX += (targetX - shiftX) * damping;
    shiftY += (targetY - shiftY) * damping;
    const beat = window.osuVisualizer?.update(now, dt) || 0;
    const energy = Math.max(0,(window.osuVisualizer?.peak || 0)-.4);
    const scale = reduced.matches ? targetSize : size * (1 + hover * .1) * press * (1 - .024 * beat) * (1-energy*.04);
    visual.style.transform = `translate(-50%, -50%) translate(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px) scale(${scale.toFixed(4)})`;
    // The strip follows the settled menu position, not every heartbeat.
    strip.style.setProperty('--settings-content-width','150px');
    strip.style.setProperty('--menu-start', `${Math.round(width / 2 - menuShift + logoWidth * menuScale * .4)}px`);
    strip.style.setProperty('--settings-width',`${Math.round(logoWidth*menuScale*.7+150)}px`);
    strip.style.setProperty('--settings-start',`${Math.round(width/2-menuShift-logoWidth*menuScale*.43-150)}px`);
    frameId = requestAnimationFrame(frame);
  }
  function loop() { if (!frameId && revealed && !document.hidden) { previous = 0; frameId = requestAnimationFrame(frame); } }
  function setMenu(open) {
    menuOpen = open;
    strip.classList.toggle('open', open);
    strip.inert = !open;
    document.body.classList.toggle('menu-open', open);
    top.classList.toggle('active', open || selecting);
  }
  function reveal() {
    if (revealed) return;
    revealed = true;
    video.pause();
    intro.hidden = true;
    start.classList.remove('active');
    main.classList.add('active');
    measure(); loop();
    document.dispatchEvent(new CustomEvent('osu:menu-ready'));
  }
  async function openSelection() {
    reveal();
    window.osuBrowse?.close();
    selecting = true;
    setMenu(false);
    document.getElementById('beatmapBrowser').hidden = false;
    document.body.classList.add('view-beatmaps');
    top.classList.add('active');
    await window.osuLibrary.ready;
    await window.osuLibrary.restore();
  }
  function leaveSelection() {
    selecting = false;
    document.body.classList.remove('view-beatmaps');
    document.getElementById('beatmapBrowser').hidden = true;
    setMenu(true);
    sfx('sfxBack');
  }
  let starting = false;
  async function begin() {
    if (starting) return;
    starting = true;
    audio.connect();
    await audio.playTrack(audio.defaultTrack, { seek: false });
    start.classList.remove('active');
    try { await video.play(); } catch { reveal(); }
  }
  window.osuMenu = { openSelection, leaveSelection, reveal, get selecting() { return selecting; } };
  const returning = sessionStorage.getItem('osu:autoOpenBeatmaps') === '1';
  sessionStorage.removeItem('osu:autoOpenBeatmaps');
  if (returning) {
    // Never start the intro on a return navigation, including its hidden audio.
    video.pause(); video.removeAttribute('src'); video.load();
    reveal();
    window.addEventListener('DOMContentLoaded', openSelection, { once: true });
  } else {
    start.classList.add('active');
    start.addEventListener('click', begin, { once: true });
    start.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') begin(); });
  }
  video.addEventListener('ended', reveal, { once: true });
  video.addEventListener('error', () => { if (starting) reveal(); }, { once: true });
  logo.addEventListener('mouseenter', () => { if (!selecting) hoverTarget = 1; });
  logo.addEventListener('mouseleave', () => { hoverTarget = 0; pressTarget = 1; });
  logo.addEventListener('pointerdown', event => { event.preventDefault(); pressTarget = .93; });
  window.addEventListener('pointerup', () => { pressTarget = 1; });
  logo.addEventListener('click', () => {
    audio.connect();
    if (selecting) return leaveSelection();
    setMenu(!menuOpen);
    pressVelocity += 1;
    sfx(menuOpen ? 'sfxOpen' : 'sfxBack');
    if (!reduced.matches) {
      const ripple = document.getElementById('logoRipple');
      ripple.animate([{ transform: 'scale(1)', opacity: .4 }, { transform: 'scale(1.12)', opacity: 0 }], { duration: 650, easing: 'cubic-bezier(.22,1,.36,1)' });
      logo.animate([{ filter: 'brightness(1.4)' }, { filter: 'brightness(1)' }], { duration: 500, easing: 'ease-out' });
    }
  });
  logo.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); logo.click(); } });
  document.querySelector('.menuBtn.play').onclick = () => { sfx('sfxPlayClick'); openSelection(); };
  const picker = document.getElementById('importPicker');
  document.querySelector('.menuBtn.import').onclick = () => picker.click();
  picker.onchange = () => { if (picker.files.length) window.importFiles(picker.files); picker.value = ''; };
  document.querySelector('.menuBtn.browse').onclick = () => window.osuBrowse.open();
  document.querySelector('.menuBtn.exit').onclick = () => {
    audio.audio.pause();
    const outro = document.getElementById('outro');
    outro.hidden = false; outro.classList.add('active');
    const clip = document.getElementById('outroVideo');
    const finish = () => { outro.hidden = true; outro.classList.remove('active'); setMenu(true); window.osuToast('Thanks for playing! You can close this tab, or play another map.'); };
    clip.onended = finish;
    clip.play().catch(finish);
  };
  for (const button of document.querySelectorAll('.menuBtn')) button.addEventListener('mouseenter', () => sfx('sfxHover'));
  document.querySelector('.backButton').onclick = leaveSelection;
  document.getElementById('localRandom').onclick = () => window.osuLibrary.random();
  document.getElementById('localBrowse').onclick = () => window.osuBrowse.open();
  document.getElementById('localOptions').onclick = event => window.osuShell.openSettings(event.currentTarget);
  for(const [id,icon] of [['localOptions','settings'],['localRandom','shuffle'],['localBrowse','folder'],['localPlay','play']]) document.getElementById(id).querySelector('.actionIcon').innerHTML=window.osuIcons[icon];
  document.getElementById('localPlay').onclick = () => window.osuLibrary.playSelection();
  document.getElementById('ctrlPrev').onclick = () => audio.next(-1);
  document.getElementById('ctrlNext').onclick = () => audio.next(1);
  document.getElementById('ctrlToggle').onclick = () => audio.toggle();
  document.getElementById('menuHome').onclick = () => { window.osuMusicPlayer.close(); if(selecting)leaveSelection();else setMenu(!menuOpen); };
  document.addEventListener('osu:beat',event=>{
    if(reduced.matches)return;
    const ripple=document.getElementById('logoBeatRipple');
    ripple.getAnimations().forEach(animation=>animation.cancel());
    const strength=event.detail.amplitude;
    ripple.animate([{opacity:strength*.18,transform:'scale(1)'},{opacity:0,transform:`scale(${1+.06*strength})`}],{duration:event.detail.length,easing:'cubic-bezier(.22,1,.36,1)'});
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || document.body.classList.contains('browse-open') || document.body.classList.contains('shell-open') || document.body.classList.contains('results-visible')) return;
    if (!revealed) { if (starting) reveal(); return; }
    if (selecting) leaveSelection(); else setMenu(!menuOpen);
  });
  document.addEventListener('visibilitychange', () => { document.body.classList.toggle('page-hidden',document.hidden); if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; } else loop(); });
  window.addEventListener('resize', measure);
  const updateClock = () => { document.getElementById('clock').textContent = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' }); };
  updateClock(); setInterval(updateClock, 1000);
  window.addEventListener('pagehide', () => cancelAnimationFrame(frameId));
})();
