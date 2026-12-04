(() => {
  const AMOUNT = .02, FOLLOW = 100;
  const body = document.body, main = document.getElementById('main');
  const layers = ['#beatmapBrowser .pageBackground', '#menuBackground', '#menuCover'].map(selector => document.querySelector(selector)).filter(Boolean);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!layers.length) return;
  let pointerX = innerWidth / 2, pointerY = innerHeight / 2, x = 0, y = 0, frame = 0, last = 0;
  const active = () => !reduced.matches && !body.classList.contains('gaming') && !body.classList.contains('exiting')
    && (body.classList.contains('view-beatmaps') || main?.classList.contains('active'));
  const damp = value => Math.sign(value) * (1 - .999 ** Math.abs(value));

  function tick(now) {
    const elapsed = Math.min(FOLLOW, now - (last || now - 16)); last = now;
    const targetX = -damp(pointerX - innerWidth / 2) * innerWidth / 2 * AMOUNT;
    const targetY = -damp(pointerY - innerHeight / 2) * innerHeight / 2 * AMOUNT;
    const progress = 1 - (1 - elapsed / FOLLOW) ** 5;
    x += (targetX - x) * progress; y += (targetY - y) * progress;
    const offset = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
    for (const layer of layers) layer.style.translate = offset;
    frame = active() && Math.abs(targetX - x) + Math.abs(targetY - y) > .05 ? requestAnimationFrame(tick) : 0;
    if (!frame) last = 0;
  }
  const wake = () => { if (!frame && active()) frame = requestAnimationFrame(tick); };
  addEventListener('pointermove', event => { pointerX = event.clientX; pointerY = event.clientY; wake(); }, { passive: true });
  const observer = new MutationObserver(wake);
  observer.observe(body, { attributes: true, attributeFilter: ['class'] });
  if (main) observer.observe(main, { attributes: true, attributeFilter: ['class'] });
})();
