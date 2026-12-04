(() => {
  const AMOUNT = .02, FOLLOW = 100, SHIFT_DURATION = 350;
  const body = document.body, main = document.getElementById('main');
  const layers = [['#beatmapBrowser .pageBackground', false], ['#menuBackground', true], ['#menuCover', true]]
    .map(([selector, shifts]) => ({ node: document.querySelector(selector), shifts })).filter(layer => layer.node);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!layers.length) return;
  let pointerX = innerWidth / 2, pointerY = innerHeight / 2, x = 0, y = 0, frame = 0, last = 0;
  const shift = { from: 0, to: 0, value: 0, start: 0 };
  const active = () => !reduced.matches && !body.classList.contains('gaming') && !body.classList.contains('exiting')
    && (body.classList.contains('view-beatmaps') || main?.classList.contains('active'));
  const damp = value => Math.sign(value) * (1 - .999 ** Math.abs(value));

  function tick(now) {
    const elapsed = Math.min(FOLLOW, now - (last || now - 16)); last = now;
    const parallax = active();
    const targetX = parallax ? -damp(pointerX - innerWidth / 2) * innerWidth / 2 * AMOUNT : x;
    const targetY = parallax ? -damp(pointerY - innerHeight / 2) * innerHeight / 2 * AMOUNT : y;
    const progress = 1 - (1 - elapsed / FOLLOW) ** 5;
    x += (targetX - x) * progress; y += (targetY - y) * progress;
    const shiftProgress = reduced.matches ? 1 : Math.min(1, (now - shift.start) / SHIFT_DURATION);
    shift.value = shift.from + (shift.to - shift.from) * (1 - (1 - shiftProgress) ** 5);
    for (const layer of layers) layer.node.style.translate = `${(x + (layer.shifts ? shift.value : 0)).toFixed(2)}px ${y.toFixed(2)}px`;
    const settling = Math.abs(targetX - x) + Math.abs(targetY - y) > .05 || shiftProgress < 1;
    frame = settling ? requestAnimationFrame(tick) : 0;
    if (!frame) last = 0;
  }
  const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
  addEventListener('pointermove', event => { pointerX = event.clientX; pointerY = event.clientY; if (active()) wake(); }, { passive: true });
  const observer = new MutationObserver(() => { if (active()) wake(); });
  observer.observe(body, { attributes: true, attributeFilter: ['class'] });
  if (main) observer.observe(main, { attributes: true, attributeFilter: ['class'] });

  window.osuParallax = {
    offset(px) {
      shift.from = shift.value; shift.to = px; shift.start = performance.now();
      wake();
    }
  };
})();
