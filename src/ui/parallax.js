(() => {
  const AMOUNT = .02, FOLLOW = 100;
  const body = document.body, background = document.querySelector('#beatmapBrowser .pageBackground');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!background) return;
  let pointerX = innerWidth / 2, pointerY = innerHeight / 2, x = 0, y = 0, frame = 0, last = 0;
  const active = () => body.classList.contains('view-beatmaps') && !body.classList.contains('gaming') && !reduced.matches;
  const damp = value => Math.sign(value) * (1 - .999 ** Math.abs(value));

  function tick(now) {
    const elapsed = Math.min(FOLLOW, now - (last || now - 16)); last = now;
    const targetX = -damp(pointerX - innerWidth / 2) * innerWidth / 2 * AMOUNT;
    const targetY = -damp(pointerY - innerHeight / 2) * innerHeight / 2 * AMOUNT;
    const progress = 1 - (1 - elapsed / FOLLOW) ** 5;
    x += (targetX - x) * progress; y += (targetY - y) * progress;
    background.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
    frame = active() && Math.abs(targetX - x) + Math.abs(targetY - y) > .05 ? requestAnimationFrame(tick) : 0;
    if (!frame) last = 0;
  }
  const wake = () => { if (!frame && active()) frame = requestAnimationFrame(tick); };
  addEventListener('pointermove', event => { pointerX = event.clientX; pointerY = event.clientY; wake(); }, { passive: true });
  new MutationObserver(wake).observe(body, { attributes: true, attributeFilter: ['class'] });
})();
