(() => {
  const DECAY = .01, LINE = 40, WHEEL_SCALE = 1.1;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const states = new WeakMap();

  function state(element) {
    let entry = states.get(element);
    if (!entry) {
      entry = { current: element.scrollTop, target: element.scrollTop, frame: 0, last: 0, written: element.scrollTop };
      states.set(element, entry);
    }
    return entry;
  }
  const limit = element => Math.max(0, element.scrollHeight - element.clientHeight);

  function step(element, entry, now) {
    if (Math.abs(element.scrollTop - entry.written) > 2) { entry.frame = 0; return; }
    const elapsed = Math.min(64, now - (entry.last || now)); entry.last = now;
    entry.current = entry.target + (entry.current - entry.target) * Math.exp(-DECAY * elapsed);
    if (Math.abs(entry.target - entry.current) < .5) entry.current = entry.target;
    element.scrollTop = entry.current;
    entry.written = element.scrollTop;
    entry.frame = entry.current === entry.target ? 0 : requestAnimationFrame(time => step(element, entry, time));
  }

  function to(element, top) {
    if (!element) return;
    const entry = state(element);
    if (!entry.frame) { entry.current = element.scrollTop; entry.written = element.scrollTop; entry.last = 0; }
    entry.target = Math.min(limit(element), Math.max(0, top));
    if (reduced.matches) { element.scrollTop = entry.current = entry.target; entry.written = element.scrollTop; return; }
    if (!entry.frame) entry.frame = requestAnimationFrame(time => step(element, entry, time));
  }

  function canScrollInside(node, root, delta) {
    for (; node && node !== root; node = node.parentElement) {
      if (node.scrollHeight <= node.clientHeight) continue;
      const overflow = getComputedStyle(node).overflowY;
      if (overflow !== 'auto' && overflow !== 'scroll') continue;
      if (delta < 0 ? node.scrollTop > 0 : node.scrollTop < node.scrollHeight - node.clientHeight - 1) return true;
    }
    return false;
  }

  function attach(element) {
    if (!element || element.dataset.smoothScroll) return;
    element.dataset.smoothScroll = '';
    element.addEventListener('wheel', event => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const delta = event.deltaY * (event.deltaMode === 1 ? LINE : event.deltaMode === 2 ? element.clientHeight : WHEEL_SCALE);
      if (canScrollInside(event.target, element, delta)) return;
      event.preventDefault();
      const entry = state(element);
      to(element, (entry.frame ? entry.target : element.scrollTop) + delta);
    }, { passive: false });
  }

  window.osuSmoothScroll = { attach, to };
  for (const selector of ['.settingsScroll', '.notificationsPanel', '.browseScroll', '.beatmapListContainer']) document.querySelectorAll(selector).forEach(attach);
})();
