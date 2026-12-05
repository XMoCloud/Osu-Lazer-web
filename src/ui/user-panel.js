(() => {
  const button = document.getElementById('toolbarUser');
  if (!button) return;
  const profile = window.osuProfile, fx = window.osuFx;
  const panel = document.createElement('section');
  panel.id = 'userPanel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Your profile');
  panel.hidden = true;
  panel.innerHTML = `
    <header class="userPanelHeader"><img src="assets/pfp.png" alt=""><div><span class="userPanelName"></span><span class="userPanelStatus">Online</span></div></header>
    <form class="userPanelForm" novalidate>
      <label for="userPanelInput">Username</label>
      <input id="userPanelInput" type="text" maxlength="15" autocomplete="nickname" spellcheck="false" placeholder="username">
      <p class="userPanelHint">This is the name other players see in multiplayer rooms and on your scores.</p>
      <p class="userPanelError" role="alert" hidden></p>
      <button type="submit">Save</button>
    </form>`;
  document.body.append(panel);
  const input = panel.querySelector('input'), error = panel.querySelector('.userPanelError'), nameLabel = panel.querySelector('.userPanelName');

  function render() {
    button.querySelector('.name').textContent = profile.name;
    nameLabel.textContent = profile.name;
    document.querySelectorAll('.resultPlayer').forEach(node => { node.textContent = profile.name; });
  }
  function place() {
    const rect = button.getBoundingClientRect();
    panel.style.top = rect.bottom + 8 + 'px';
    panel.style.right = Math.max(8, innerWidth - rect.right) + 'px';
  }
  function open() {
    window.osuMusicPlayer?.close();
    input.value = profile.name;
    error.hidden = true;
    place();
    panel.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    fx?.play('ui/overlay-pop-out', { pitch: 1.2 });
    window.osuFocus(input);
    input.select();
  }
  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  }
  button.addEventListener('click', event => { event.stopPropagation(); panel.hidden ? open() : close(); });
  panel.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const result = profile.rename(input.value);
    if (result.error) {
      error.textContent = result.error;
      error.hidden = false;
      fx?.play('ui/notification-error');
      return;
    }
    fx?.play('ui/default-select');
    close();
    window.osuToast?.(`You are now known as ${result.name}.`);
  });
  input.addEventListener('input', () => { error.hidden = true; });
  document.addEventListener('pointerdown', event => { if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) { event.stopImmediatePropagation(); close(); button.focus(); } }, true);
  addEventListener('resize', () => { if (!panel.hidden) place(); });
  document.addEventListener('osu:profile-changed', render);
  document.addEventListener('osu:scene-changed', close);
  render();
  window.osuUserPanel = { open, close };
})();
