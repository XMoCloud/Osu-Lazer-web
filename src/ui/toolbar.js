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
    '#toolbarSettings': ['settings', 'change the way lazer! behaves', 'Ctrl+O'],
    '#toolbarListing': ['beatmap listing', 'browse for new beatmaps', 'Ctrl+B'],
    '#toolbarSkins': ['skin listing', 'browse for new skins'],
    '#musicToggle': ['now playing', 'manage the currently playing track', 'F6'],
    '#toolbarUser': ['profile', 'change the name other players see'],
    '#notificationToggle': ['notifications', "waiting for 'ya"],
    '.rulesetTab[data-ruleset=osu]': ['lazer!', 'play some lazer!', 'Ctrl+1'],
    '.rulesetTab[data-ruleset=taiko]': ['lazer!taiko', 'play some lazer!taiko', 'Ctrl+2'],
    '.rulesetTab[data-ruleset=fruits]': ['lazer!catch', 'play some lazer!catch', 'Ctrl+3'],
    '.rulesetTab[data-ruleset=mania]': ['lazer!mania', 'play some lazer!mania', 'Ctrl+4']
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
  if (fx && host) new fx.Triangles(host, { colours: ['#282828', '#141414'], velocity: .4, units: 56, scale: .9, spawn: 1.3, thickness: 1 });
  const line = document.createElement('span'); line.className = 'rulesetLine'; selector.append(line);
  const placeLine = () => { const tab = selector.querySelector('.rulesetTab.selected'); if (tab) line.style.translate = tab.offsetLeft + 'px 0'; };
  placeLine();
  const names = { osu: 'lazer!', taiko: 'lazer!taiko', fruits: 'lazer!catch', mania: 'lazer!mania' };
  function pick(ruleset) {
    fx?.play('ui/ruleset-select-' + ruleset);
    if (ruleset === 'osu') return;
    window.osuToast?.(`${names[ruleset]} is coming soon! Only lazer! can be played for now.`);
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

  const volumeBar = bar.querySelector('.volumeBar');
  if (volumeBar) {
    let contract = 0;
    const show = value => volumeBar.style.setProperty('--volume', value);
    show(window.osuVolume?.value ?? .15);
    window.addEventListener('osu:volume-changed', event => {
      show(event.detail.value);
      volumeBar.classList.add('expanded');
      clearTimeout(contract); contract = setTimeout(() => volumeBar.classList.remove('expanded'), 1000);
    });
  }

  const clock = document.getElementById('toolbarClock');
  if (clock) {
    const MODES = ['analog', 'full', 'runtime', 'digital'];
    const launched = Date.now(), pad = n => String(n).padStart(2, '0');
    const hands = Object.fromEntries([...clock.querySelectorAll('.clockHand')].map(hand => [hand.dataset.hand, { node: hand, angle: null }]));
    const elastic = fx ? fx.ease('OutElastic') : 'ease-out';
    const time = clock.querySelector('#clock'), running = clock.querySelector('#clockRunning');
    let mode = 'full';
    try { mode = MODES.includes(localStorage.getItem('osu:clock-mode')) ? localStorage.getItem('osu:clock-mode') : 'full'; } catch {}
    clock.dataset.mode = mode;
    const turn = (hand, fraction) => {
      const target = fraction * 360 - 90;
      if (hand.angle === null) hand.angle = target;
      else { let delta = (target - hand.angle) % 360; if (delta < -180) delta += 360; hand.angle += delta; }
      hand.node.style.transform = `translate(11px, 11px) rotate(${hand.angle}deg)`;
    };
    const update = () => {
      const now = new Date(), seconds = now.getSeconds(), minutes = now.getMinutes() + seconds / 60, hours = (now.getHours() % 12 + minutes / 60) / 12;
      turn(hands.second, seconds / 60); turn(hands.minute, minutes / 60); turn(hands.hour, hours);
      time.textContent = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
      const up = Math.floor((Date.now() - launched) / 1000);
      running.textContent = `running ${pad(Math.floor(up / 3600))}:${pad(Math.floor(up / 60) % 60)}:${pad(up % 60)}`;
    };
    update();
    requestAnimationFrame(() => { for (const hand of Object.values(hands)) hand.node.style.transition = `transform 320ms ${elastic}`; });
    setTimeout(() => { update(); setInterval(update, 1000); }, 1000 - Date.now() % 1000);
    clock.addEventListener('click', () => {
      mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length]; clock.dataset.mode = mode;
      try { localStorage.setItem('osu:clock-mode', mode); } catch {}
    });
  }
})();
