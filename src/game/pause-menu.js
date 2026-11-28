/* Pause / fail menus built like osu!lazer's GameplayMenuOverlay + DialogButton:
 * sheared colour bodies with TrianglesV2 (alpha 0.1, velocity 0.7), a hover glow,
 * keyboard selection (Up/Down + Enter) and the "Retry count / Song progress /
 * Accuracy" info line. Button actions stay owned by playback.js. */
(() => {
  const fx = window.osuFx;
  const menus = ['pause-menu', 'fail-menu'].map(id => document.getElementById(id)).filter(Boolean);
  let retries = 0;

  for (const menu of menus) {
    const content = menu.querySelector('.pause-menu-content');
    const buttons = [...content.querySelectorAll('button')];
    const holder = document.createElement('div'); holder.className = 'dialogButtons';
    content.insertBefore(holder, buttons[0]);
    for (const button of buttons) {
      const label = button.textContent.trim();
      button.innerHTML = '<span class="dialogGlow"></span><span class="dialogBody"><span class="triHost" aria-hidden="true"></span></span><span class="dialogLabel"></span>';
      button.querySelector('.dialogLabel').textContent = label;
      holder.append(button);
      button.addEventListener('mouseenter', () => select(menu, button));
      button.addEventListener('mouseleave', () => button.classList.remove('selected'));
      button.addEventListener('pointerdown', () => button.classList.add('pressed'));
      button.addEventListener('pointerup', () => button.classList.remove('pressed'));
      button.addEventListener('pointerleave', () => button.classList.remove('pressed'));
      // OnClick: additive flash + width bump to 1.05x over 100 ms.
      button.addEventListener('click', () => {
        const body = button.querySelector('.dialogBody');
        fx?.anim(body, [{ filter: 'brightness(1.25)', width: getComputedStyle(body).width }, { filter: 'brightness(1)', width: `calc(${button.classList.contains('selected') ? .9 : .8} * 105%)` }], 100, 'OutQuint', 0, { fill: 'none' });
        if (/retry/.test(button.id)) retries++;
        if (/quit/.test(button.id)) retries = 0;
      }, true);
    }
    const info = document.createElement('div'); info.className = 'playInfo'; content.append(info);
    new MutationObserver(() => { menu.hidden ? hide(menu) : show(menu); document.body.classList.toggle('menu-overlay', menus.some(m => !m.hidden)); }).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
  }

  function select(menu, button) {
    menu.querySelectorAll('button.selected').forEach(b => b !== button && b.classList.remove('selected'));
    button?.classList.add('selected');
  }

  const triangles = new Map();
  function show(menu) {
    const playback = window.playback;
    const position = (playback?.osu?.audio?.getPosition?.() || 0) * 1000;
    const progress = playback?.endTime ? Math.max(0, Math.min(100, Math.round(position / playback.endTime * 100))) : 0;
    const accuracy = ((playback?.scoreOverlay?.maxJudgeTotal ? playback.scoreOverlay.judgeTotal / playback.scoreOverlay.maxJudgeTotal : 1) * 100).toFixed(2);
    const info = menu.querySelector('.playInfo');
    info.replaceChildren();
    for (const [label, value] of [['Retry count', retries], ['Song progress', progress + '%'], ['Accuracy', accuracy + '%']]) {
      const line = document.createElement('div'); line.append(label + ': '); const b = document.createElement('b'); b.textContent = value; line.append(b); info.append(line);
    }
    menu.querySelectorAll('button').forEach(b => b.classList.remove('selected', 'pressed'));
    fx?.anim(menu, [{ opacity: 0 }, { opacity: 1 }], 200, 'In', 0, { fill: 'none' });
    if (fx && !triangles.has(menu)) triangles.set(menu, [...menu.querySelectorAll('.dialogBody .triHost')].map(host => new fx.Triangles(host, { velocity: .7, units: 80 })));
  }
  function hide(menu) { (triangles.get(menu) || []).forEach(t => t.destroy()); triangles.delete(menu); }

  // Keyboard selection (GameplayMenuOverlay: SelectPrevious / SelectNext / Select).
  document.addEventListener('keydown', e => {
    const menu = menus.find(m => !m.hidden); if (!menu) return;
    const buttons = [...menu.querySelectorAll('button')], current = buttons.findIndex(b => b.classList.contains('selected'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = current < 0 ? (e.key === 'ArrowDown' ? 0 : buttons.length - 1) : (current + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
      select(menu, buttons[next]); fx?.play('ui/button-hover', { variance: .02 });
    } else if ((e.key === 'Enter' || e.key === ' ') && current >= 0) { e.preventDefault(); buttons[current].click(); }
  });
  window.osuGameplayMenu = { resetRetries() { retries = 0; } };
})();
