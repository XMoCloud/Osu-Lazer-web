/* Song select star rating range (lazer FilterControl.DifficultyRangeSlider), plain DOM.
 * Range 0-10 in 0.1 steps; the upper nub at 10 means "no limit" (shown as ∞). Nubs take the
 * star-spectrum colour of their value; outside the range is dimmed, inside is outlined. */
(() => {
  const range = document.getElementById('starRange'); if (!range) return;
  const nubs = { min: range.querySelector('[data-bound=min]'), max: range.querySelector('[data-bound=max]') };
  const values = { min: 0, max: 10 };
  const step = v => Math.round(Math.max(0, Math.min(10, v)) * 10) / 10;

  function render() {
    const { min, max } = values;
    range.style.setProperty('--lo', min / 10);
    range.style.setProperty('--hi', max / 10);
    for (const [bound, node] of Object.entries(nubs)) {
      const v = values[bound], infinite = bound === 'max' && v >= 10;
      node.textContent = infinite ? '∞' : v.toFixed(1);
      node.setAttribute('aria-valuenow', String(v));
      node.setAttribute('aria-valuetext', infinite ? 'No limit' : v.toFixed(1) + ' stars');
      // Gray4 once the spectrum turns black (lazer fades to gray between 7.5 and 8 stars).
      const colour = infinite || v >= 8 ? '#343434' : window.osuDifficulty?.colour(Math.max(.1, v)) || '#4290fb';
      node.style.setProperty('--nub-colour', colour);
      node.classList.toggle('dark', infinite || v >= 6.5);
    }
    window.osuLibrary?.setStarRange(min, max);
  }
  function set(bound, value) {
    value = step(value);
    if (bound === 'min') value = Math.min(value, values.max); else value = Math.max(value, values.min);
    if (value === values[bound]) return;
    values[bound] = value; render();
    window.osuFx?.play('ui/notch-tick', { pitch: .95 + value / 50, variance: .02, volume: .5, debounce: 30 });
  }
  function valueAt(clientX) {
    const r = range.getBoundingClientRect(), nubWidth = nubs.min.offsetWidth;
    return (clientX - r.left - nubWidth / 2) / Math.max(1, r.width - nubWidth) * 10;
  }
  for (const [bound, node] of Object.entries(nubs)) {
    node.addEventListener('pointerdown', event => {
      event.preventDefault(); node.setPointerCapture(event.pointerId); node.classList.add('dragging');
      const move = e => set(bound, valueAt(e.clientX));
      const up = () => { node.classList.remove('dragging'); node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up); };
      node.addEventListener('pointermove', move); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
    });
    node.addEventListener('keydown', event => {
      const delta = { ArrowLeft: -.1, ArrowDown: -.1, ArrowRight: .1, ArrowUp: .1, PageDown: -1, PageUp: 1 }[event.key];
      if (delta == null) return;
      event.preventDefault(); event.stopPropagation(); set(bound, values[bound] + delta);
    });
  }
  // Clicking the track moves the nearer nub there.
  range.addEventListener('pointerdown', event => {
    if (event.target.closest('.starNub')) return;
    const v = valueAt(event.clientX);
    set(Math.abs(v - values.min) <= Math.abs(v - values.max) ? 'min' : 'max', v);
  });
  // Deferred scripts that provide osuLibrary / osuDifficulty run before DOMContentLoaded.
  document.addEventListener('DOMContentLoaded', render, { once: true });
})();

/* Sort dropdown (lazer ShearedDropdown<SortMode>): opens a sheared list under the header,
 * hover/selection highlights, keyboard Up/Down/Enter/Escape, dropdown open/close samples. */
(() => {
  const control = document.getElementById('sortControl'); if (!control) return;
  const header = control.querySelector('.sortHeader'), menu = control.querySelector('.sortMenu'), valueText = control.querySelector('.sortValueText');
  const fx = () => window.osuFx;
  let active = -1;
  function build() {
    const lib = window.osuLibrary; if (!lib?.sorts) return;
    const entries = Object.entries(lib.sorts);
    menu.replaceChildren(...entries.map(([mode, label], i) => {
      const li = document.createElement('li');
      li.role = 'option'; li.dataset.mode = mode; li.textContent = label; li.style.setProperty('--i', i);
      li.setAttribute('aria-selected', String(mode === lib.sortMode));
      li.addEventListener('pointerenter', () => highlight(i));
      li.addEventListener('click', event => { event.stopPropagation(); choose(mode); });
      return li;
    }));
    menu.style.setProperty('--rows', entries.length - 1);
    valueText.textContent = lib.sorts[lib.sortMode];
  }
  function highlight(i) {
    const items = [...menu.children]; if (!items.length) return;
    active = (i + items.length) % items.length;
    items.forEach((li, n) => li.classList.toggle('active', n === active));
    fx()?.play('ui/default-hover', { variance: .02, debounce: 40 });
  }
  function open() {
    if (!menu.hidden) return;
    build(); menu.hidden = false; control.classList.add('open'); header.setAttribute('aria-expanded', 'true');
    active = [...menu.children].findIndex(li => li.getAttribute('aria-selected') === 'true');
    [...menu.children].forEach((li, n) => li.classList.toggle('active', n === active));
    fx()?.play('ui/dropdown-open');
    fx()?.anim(menu, [{ opacity: 0, transform: 'scaleY(.6)' }, { opacity: 1, transform: 'scaleY(1)' }], 300, 'OutQuint', 0, { fill: 'none' });
  }
  function close(silent) {
    if (menu.hidden) return;
    menu.hidden = true; control.classList.remove('open'); header.setAttribute('aria-expanded', 'false');
    if (!silent) fx()?.play('ui/dropdown-close');
  }
  function choose(mode) {
    window.osuLibrary?.setSort(mode);
    valueText.textContent = window.osuLibrary?.sorts[mode] || valueText.textContent;
    fx()?.play('ui/default-select');
    close(true);
  }
  header.addEventListener('click', () => (menu.hidden ? open() : close()));
  document.addEventListener('pointerdown', event => { if (!control.contains(event.target)) close(); });
  control.addEventListener('keydown', event => {
    if (menu.hidden) { if (event.key === 'ArrowDown' && document.activeElement === header) { event.preventDefault(); event.stopPropagation(); open(); } return; }
    const keys = { ArrowDown: 1, ArrowUp: -1 };
    if (event.key in keys) highlight(active + keys[event.key]);
    else if (event.key === 'Enter' || event.key === ' ') { const li = menu.children[active]; if (li) choose(li.dataset.mode); }
    else if (event.key === 'Escape') { close(); header.focus(); }
    else return;
    event.preventDefault(); event.stopPropagation();
  });
  // Escape on the song select itself also closes it first.
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) { event.preventDefault(); event.stopImmediatePropagation(); close(); } }, true);
  document.addEventListener('DOMContentLoaded', build, { once: true });
  document.addEventListener('osu:sort-changed', build);
})();
