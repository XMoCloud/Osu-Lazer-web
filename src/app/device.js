(() => {
  const MIN_HEIGHT = 680;
  const root = document.documentElement, meta = document.querySelector('meta[name=viewport]');
  const landscape = matchMedia('(orientation: landscape)'), coarse = matchMedia('(pointer: coarse)');

  let applied = '';
  function fit() {
    const short = Math.min(screen.width, screen.height), long = Math.max(screen.width, screen.height);
    const scale = landscape.matches && short < MIN_HEIGHT ? short / MIN_HEIGHT : 1;
    const content = scale < 1
      ? `width=${Math.round(long / scale)}, initial-scale=${scale.toFixed(4)}, minimum-scale=${scale.toFixed(4)}, maximum-scale=${scale.toFixed(4)}, user-scalable=no, viewport-fit=cover`
      : 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
    if (content === applied) return;
    applied = content;
    meta.setAttribute('content', content);
  }
  fit();
  landscape.addEventListener('change', fit);

  const setTouch = active => { if (root.classList.contains('touch-active') !== active) root.classList.toggle('touch-active', active); };
  setTouch(coarse.matches);
  addEventListener('pointerdown', event => setTouch(event.pointerType !== 'mouse'), { capture: true, passive: true });
  addEventListener('pointermove', event => { if (event.pointerType === 'mouse' && (event.movementX || event.movementY)) setTouch(false); }, { passive: true });

  window.osuTouch = () => root.classList.contains('touch-active');
  window.osuFocus = (element, options = { preventScroll: true }) => { if (element && !window.osuTouch()) element.focus(options); };
  window.osuLandscape = async () => {
    if (!coarse.matches) return;
    try {
      if (!document.fullscreenElement) await root.requestFullscreen?.({ navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape');
    } catch {}
  };
  addEventListener('DOMContentLoaded', () => document.getElementById('rotateScreen')?.addEventListener('click', window.osuLandscape));
})();
