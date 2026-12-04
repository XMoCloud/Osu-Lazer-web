(() => {
  const HOLD = 200, body = document.body;
  const root = document.createElement('div');
  root.className = 'holdForMenu';
  root.innerHTML = '<span class="holdForMenuText">hold for menu</span>'
    + '<button class="holdForMenuButton" type="button" aria-label="Hold for menu">'
    + '<svg class="holdForMenuProgress" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="28.5" pathLength="1"/></svg>'
    + '<svg class="holdForMenuIcon" viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 3.5 9 9m0-9-9 9"/></svg></button>';
  body.append(root);
  const button = root.querySelector('button'), ring = root.querySelector('.holdForMenuProgress circle'), icon = root.querySelector('.holdForMenuIcon'), text = root.querySelector('.holdForMenuText');
  let progress = 0, holding = false, frame = 0, last = 0;

  function render() {
    ring.style.strokeDashoffset = 1 - progress;
    icon.style.scale = 1 + progress * .2;
    root.classList.toggle('engaged', holding || progress > 0);
  }
  function step(now) {
    const elapsed = now - (last || now); last = now;
    progress = holding ? Math.min(1, progress + elapsed / HOLD) : Math.max(0, progress - elapsed / HOLD);
    render();
    if (holding && progress >= 1) {
      holding = false; progress = 0; render();
      window.playback?.pause();
    }
    frame = holding || progress > 0 ? requestAnimationFrame(step) : 0;
    if (!frame) last = 0;
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(step); };
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    holding = true; wake();
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, () => { holding = false; wake(); });
  button.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); window.playback?.pause(); } });

  document.addEventListener('osu:scene-changed', event => {
    if (event.detail.scene !== 'playing') return;
    text.getAnimations().forEach(animation => animation.cancel());
    if (!window.osuTouch()) return;
    text.animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .8 }, { opacity: 0 }], { duration: 2500, easing: 'ease-out' });
  });
})();
