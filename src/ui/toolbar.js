/* Toolbar details from osu!lazer's Toolbar:
 * - ToolbarButton tooltips: lowercase title + description (+ key binding chip) under the button,
 *   left-aligned on the left side and right-aligned on the right side, fading 100 ms.
 * - ToolbarRulesetSelector: the four ruleset tabs over slow dark grey TrianglesV2; picking one
 *   plays its ruleset-select sample. Only osu! is playable here, so the others post a notification.
 * The hover shadow under the bar (ToolbarBackground gradient) is pure CSS (#topBar::after). */
(() => {
  const bar = document.getElementById('topBar'); if (!bar) return;
  const fx = window.osuFx;

  const TIPS = {
    '#menuHome': ['home', 'return to the main menu'],
    '#toolbarSettings': ['settings', 'change the way osu! behaves', 'Ctrl+O'],
    '#toolbarListing': ['beatmap listing', 'browse for new beatmaps', 'Ctrl+B'],
    '#toolbarSkins': ['skin listing', 'browse for new skins'],
    '#musicToggle': ['now playing', 'manage the currently playing track', 'F6'],
    '#notificationToggle': ['notifications', "waiting for 'ya"],
    '.rulesetTab[data-ruleset=osu]': ['osu!', 'play some osu!', 'Ctrl+1'],
    '.rulesetTab[data-ruleset=taiko]': ['osu!taiko', 'play some osu!taiko', 'Ctrl+2'],
    '.rulesetTab[data-ruleset=fruits]': ['osu!catch', 'play some osu!catch', 'Ctrl+3'],
    '.rulesetTab[data-ruleset=mania]': ['osu!mania', 'play some osu!mania', 'Ctrl+4']
  };
  const tip = document.createElement('div');
  tip.id = 'toolbarTooltip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  tip.innerHTML = '<div class="tipTitle"></div><div class="tipSub"><span class="tipText"></span><kbd class="tipKey"></kbd></div>';
  document.body.append(tip);
  let current = null, fade = null;

  function tipFor(el) { for (const [selector, data] of Object.entries(TIPS)) if (el.matches(selector)) return data; return null; }
  function show(el) {
    const data = tipFor(el); if (!data) return;
    current = el;
    const [title, sub, key] = data;
    tip.querySelector('.tipTitle').textContent = title;
    tip.querySelector('.tipText').textContent = sub;
    const kbd = tip.querySelector('.tipKey'); kbd.textContent = key || ''; kbd.hidden = !key;
    const r = el.getBoundingClientRect(), barBottom = bar.getBoundingClientRect().bottom;
    const right = r.left + r.width / 2 > innerWidth / 2;
    tip.classList.toggle('right', right);
    tip.style.top = barBottom + 4 + 'px';
    tip.style.left = right ? 'auto' : Math.max(8, r.left) + 'px';
    tip.style.right = right ? Math.max(8, innerWidth - r.right) + 'px' : 'auto';
    tip.hidden = false;
    fade?.cancel();
    fade = tip.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 100, fill: 'forwards' });
  }
  function hide(el) {
    if (el && el !== current) return;
    current = null;
    fade?.cancel();
    fade = tip.animate([{ opacity: getComputedStyle(tip).opacity }, { opacity: 0 }], { duration: 100, fill: 'forwards' });
    fade.onfinish = () => { if (!current) tip.hidden = true; };
  }
  bar.addEventListener('pointerover', event => {
    const el = event.target.closest('button'); if (!el || !bar.contains(el) || el === current || el.contains(event.relatedTarget)) return;
    if (tipFor(el)) show(el); else if (current) hide();
  });
  bar.addEventListener('pointerout', event => {
    const el = event.target.closest('button'); if (!el || el.contains(event.relatedTarget)) return;
    hide(el);
  });
  bar.addEventListener('pointerdown', () => current && hide());
  // The key chips are real bindings (Ctrl+N is left out: browsers reserve it for a new window).
  document.addEventListener('keydown', event => {
    if (event.altKey || event.shiftKey || event.metaKey || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || document.body.classList.contains('gaming')) return;
    const id = event.ctrlKey ? { o: 'toolbarSettings', b: 'toolbarListing' }[event.key.toLowerCase()] : event.key === 'F6' ? 'musicToggle' : null;
    const button = id && document.getElementById(id);
    if (!button || button.offsetParent === null) return;
    event.preventDefault(); button.click();
  });
  window.addEventListener('blur', () => current && hide());

  /* Ruleset selector. */
  const selector = bar.querySelector('.rulesetSelector'); if (!selector) return;
  const host = selector.querySelector('.rulesetTriangles');
  if (fx && host) new fx.Triangles(host, { colours: ['#262626', '#1c1c1c'], velocity: .4, units: 56, scale: .9, spawn: 1.3, thickness: 1 });
  const names = { osu: 'osu!', taiko: 'osu!taiko', fruits: 'osu!catch', mania: 'osu!mania' };
  function pick(ruleset) {
    fx?.play('ui/ruleset-select-' + ruleset);
    if (ruleset === 'osu') return;
    window.osuToast?.(`${names[ruleset]} is coming soon! Only osu! can be played for now.`);
  }
  selector.addEventListener('click', event => {
    const tab = event.target.closest('.rulesetTab'); if (tab) pick(tab.dataset.ruleset);
  });
  // Ctrl+1..4 like lazer's ruleset key bindings.
  document.addEventListener('keydown', event => {
    if (!event.ctrlKey || event.altKey || event.shiftKey || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || document.body.classList.contains('gaming')) return;
    const ruleset = ['osu', 'taiko', 'fruits', 'mania'][Number(event.key) - 1];
    if (!ruleset) return;
    event.preventDefault(); pick(ruleset);
  });
})();
