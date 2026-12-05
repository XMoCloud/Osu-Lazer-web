(() => {
  const mp = window.osuMultiplayer, fx = window.osuFx, profile = window.osuProfile;
  if (!mp) return;
  const sfx = (name, options) => fx?.play(name, options);
  const svg = path => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  const ICONS = {
    crown: svg('<path class="filled" d="M3 8.5 7.5 12 12 5l4.5 7L21 8.5 19 18H5z"/>'),
    lock: svg('<rect x="5.5" y="10.5" width="13" height="9.5" rx="1.6" class="filled"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
    kick: svg('<circle cx="9.5" cy="8" r="3.5"/><path d="M3.5 20c0-3.6 2.7-6 6-6s6 2.4 6 6M16.5 9.5l4 4m0-4-4 4"/>'),
    edit: svg('<path d="M15.5 4.5 19.5 8.5 9 19H5v-4z"/>'),
    remove: svg('<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8.5 12h7"/>'),
    download: svg('<path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5M5 19.5h14"/>'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    search: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'),
    chevron: svg('<path d="m6 9 6 6 6-6"/>'),
    check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    star: svg('<path class="filled" d="m12 3 2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z"/>'),
    ready: svg('<circle cx="12" cy="12" r="9" class="filled"/><path class="cut" d="m7.5 12.3 3 3 6-6.3"/>'),
    idle: svg('<circle cx="12" cy="12" r="9" class="filled"/><path class="cut" d="M7.5 12h9"/>'),
    loading: svg('<circle cx="12" cy="12" r="9" class="filled"/><path class="cut" d="M10 8v8m4-8v8"/>'),
    loaded: svg('<circle cx="12" cy="12" r="9" class="filled"/><circle class="cut" cx="12" cy="12" r="3"/>'),
    playing: svg('<circle cx="12" cy="12" r="9" class="filled"/><path class="cut filledCut" d="m10 8 6 4-6 4z"/>'),
    results: svg('<circle cx="12" cy="12" r="9" class="filled"/><path class="cut" d="M12 16.5v-9m-4 4 4-4 4 4"/>'),
    spectating: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3" class="filled"/>'),
    downloading: svg('<circle cx="12" cy="12" r="9" class="filled"/><path class="cut" d="M12 7.5v9m-4-4 4 4 4-4"/>'),
    unknown: svg('<path d="M9 9.2a3 3 0 1 1 4.2 2.8c-.8.4-1.2 1-1.2 1.8v.7M12 17.5v.5"/>'),
    'head-to-head': '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" stroke="none" d="M3 7l7 5-7 5z"/><path fill="#66ccff" stroke="none" d="M21 7l-7 5 7 5z"/></svg>',
    'team-versus': '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#ff66aa" stroke="none" d="M3 4l6.5 4L3 12zM21 4l-6.5 4L21 12z"/><path fill="#66ccff" stroke="none" d="M3 12l6.5 4L3 20zM21 12l-6.5 4L21 20z"/></svg>',
    user: svg('<circle cx="12" cy="8" r="4" class="filled"/><path class="filled" d="M4.5 20.5c0-4.2 3.3-7 7.5-7s7.5 2.8 7.5 7z"/>'),
    help: svg('<circle cx="12" cy="12" r="9" class="filled"/><path class="cut" d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.6v.2"/>'),
    back: svg('<circle cx="12" cy="12" r="9"/><path d="m13.5 8.5-3.5 3.5 3.5 3.5"/>'),
    link: svg('<path d="M14 5h5v5M19 5l-8 8M17 13.5V19H5V7h5.5"/>')
  };
  const STATE_TEXT = {
    ready: ['ready', 'ready', '#aadd00'], loading: ['loading', 'loading', '#ffcc22'], loaded: ['loaded', 'loaded', '#ffdd55'],
    playing: ['playing', 'playing', '#99eeff'], results: ['results', 'results', '#ddffff'], spectating: ['spectating', 'spectating', '#99eeff']
  };
  const AVAILABILITY_TEXT = { unknown: ['checking availability', 'unknown', '#ffe699'], missing: ['no map', 'idle', '#ed7787'], downloading: ['downloading map', 'downloading', '#66ccff'], importing: ['importing map', 'downloading', '#ffcc22'] };
  const TYPE_TEXT = { 'head-to-head': 'Head to head', 'team-versus': 'Team versus' };
  const QUEUE_TEXT = { 'host-only': 'Host only', 'all-players': 'All players', 'round-robin': 'All players (round robin)' };
  const AUTO_TEXT = { 0: 'Off', 10: '10 seconds', 30: '30 seconds', 60: '1 minute', 180: '3 minutes', 300: '5 minutes' };
  const COUNTDOWNS = [[10, '10 seconds'], [30, '30 seconds'], [60, '1 minute'], [120, '2 minutes']];
  const cover = setId => `https://assets.ppy.sh/beatmaps/${setId}/covers/cover.jpg`;
  const formatNumber = value => Math.round(Number(value) || 0).toLocaleString();

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function button(className, label, onClick) {
    const node = el('button', className);
    node.type = 'button';
    if (label != null) node.append(el('span', 'mpButtonLabel', label));
    if (onClick) node.addEventListener('click', onClick);
    return node;
  }
  function iconButton(className, icon, title, onClick) {
    const node = button(className, null, onClick);
    node.innerHTML = ICONS[icon];
    node.title = title;
    node.setAttribute('aria-label', title);
    return node;
  }
  function starPill(stars, small) {
    const pill = el('span', 'mpStarPill' + (small ? ' small' : ''));
    pill.innerHTML = ICONS.star;
    pill.append(Number.isFinite(stars) ? stars.toFixed(2) : '—');
    window.osuDifficulty?.apply(pill, Number.isFinite(stars) ? stars : 0);
    return pill;
  }
  function addTriangles(node, colours = ['#ffffff', '#ffffff']) {
    if (!fx?.Triangles) return node;
    const host = el('span', 'mpTriangles');
    host.setAttribute('aria-hidden', 'true');
    node.prepend(host);
    new fx.Triangles(host, { colours, velocity: .7, units: 60 });
    return node;
  }
  function avatar(user, className = 'mpAvatar') {
    const image = el('img', className);
    image.src = 'assets/pfp.png';
    image.alt = '';
    if (user?.name) image.title = user.name;
    return image;
  }

  const screen = el('section', 'mpScreen');
  screen.id = 'multiplayerScreen';
  screen.hidden = true;
  screen.setAttribute('aria-label', 'Multiplayer');
  screen.innerHTML = `
    <div class="mpBackdrop"></div>
    <div class="mpWaves" aria-hidden="true"></div>
    <div class="mpStage">
      <header class="mpHeader"><h1><span>Multiplayer</span><span class="mpHeaderPage">Lounge</span></h1></header>
      <div class="mpLounge">
        <div class="mpLoungeTop">
          <label class="mpSearch">${ICONS.search}<input type="search" placeholder="type to search" aria-label="Search rooms" autocomplete="off" spellcheck="false"></label>
        </div>
        <div class="mpLoungeControls">
          <div class="mpCreateHost"></div>
          <div class="mpFilters"></div>
        </div>
        <div class="mpRoomScroll"><div class="mpRoomList" role="list"></div><p class="mpEmpty"></p></div>
      </div>
      <div class="mpRoomView" hidden>
        <div class="mpRoomPanelHost"></div>
        <div class="mpRoomBody">
          <section class="mpColumn mpParticipants"><h2 class="mpSectionHeader">Participants <span class="mpSectionDetail"></span></h2><div class="mpParticipantList"></div></section>
          <section class="mpColumn mpQueue"><h2 class="mpSectionHeader">Beatmap queue</h2><div class="mpAddItemHost"></div><div class="mpQueueTabs" role="tablist"></div><div class="mpQueueList"></div></section>
          <section class="mpColumn mpChat"><h2 class="mpSectionHeader">Chat</h2><div class="mpChatBox"><div class="mpChatLog" role="log" aria-live="polite"></div><form class="mpChatForm"><input type="text" maxlength="300" placeholder="type message..." aria-label="Chat message" autocomplete="off"></form></div></section>
        </div>
        <div class="mpSettings" hidden></div>
        <footer class="mpFooter"><div class="mpFooterInner"></div></footer>
      </div>
    </div>`;
  const back = button('mpBack', null, () => goBack());
  back.innerHTML = `<span class="mpBackIcon">${ICONS.back}</span><span class="mpBackLabel">back</span>`;
  back.setAttribute('aria-label', 'Back');
  screen.append(back);
  document.body.append(screen);

  const $ = selector => screen.querySelector(selector);
  const stage = $('.mpStage'), headerPage = $('.mpHeaderPage'), userButton = document.getElementById('toolbarUser');
  let networkState = '';
  const lounge = $('.mpLounge'), roomList = $('.mpRoomList'), emptyText = $('.mpEmpty'), searchInput = $('.mpSearch input');
  const roomView = $('.mpRoomView'), panelHost = $('.mpRoomPanelHost'), participantList = $('.mpParticipantList'), participantCount = $('.mpParticipants .mpSectionDetail');
  const queueTabs = $('.mpQueueTabs'), queueList = $('.mpQueueList'), addItemHost = $('.mpAddItemHost'), chatLog = $('.mpChatLog'), chatForm = $('.mpChatForm'), chatInput = chatForm.querySelector('input');
  const settingsHost = $('.mpSettings'), footer = $('.mpFooter'), footerInner = $('.mpFooterInner');

  let visible = false, view = 'lounge', selectedId = null, busy = false, queueTab = 'queue', creating = null, picking = false;
  const filters = { query: '', privacy: 'all', inProgress: true, full: false, state: 'open' };
  const participated = new Set();
  try { JSON.parse(sessionStorage.getItem('osu:mpParticipated') || '[]').forEach(id => participated.add(id)); } catch {}
  const rememberRoom = id => { participated.add(id); try { sessionStorage.setItem('osu:mpParticipated', JSON.stringify([...participated].slice(-50))); } catch {} };

  const createButton = addTriangles(button('mpPurpleButton mpCreate', 'Create room', () => openCreation()));
  $('.mpCreateHost').append(createButton);

  function dropdown(caption, options, value, onChange) {
    const field = el('div', 'mpDropdown');
    const head = button('mpDropdownHead');
    head.setAttribute('aria-haspopup', 'listbox');
    head.innerHTML = `<span class="mpDropdownCaption"></span><span class="mpDropdownValue"></span>${ICONS.chevron}`;
    head.querySelector('.mpDropdownCaption').textContent = caption;
    const menu = el('ul', 'mpDropdownMenu');
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    const set = next => {
      value = next;
      head.querySelector('.mpDropdownValue').textContent = options.find(option => option[0] === next)?.[1] ?? '';
      menu.querySelectorAll('li').forEach(item => item.setAttribute('aria-selected', String(item.dataset.value === String(next))));
    };
    for (const [key, label] of options) {
      const item = el('li', '', label);
      item.dataset.value = String(key);
      item.setAttribute('role', 'option');
      item.addEventListener('click', () => { set(key); close(); sfx('ui/dropdown-close'); onChange?.(key); });
      menu.append(item);
    }
    const close = () => { menu.hidden = true; field.classList.remove('open'); };
    head.addEventListener('click', event => {
      event.stopPropagation();
      const opening = menu.hidden;
      document.querySelectorAll('.mpDropdownMenu').forEach(other => { other.hidden = true; other.parentElement.classList.remove('open'); });
      menu.hidden = !opening;
      field.classList.toggle('open', opening);
      sfx(opening ? 'ui/dropdown-open' : 'ui/dropdown-close');
    });
    field.append(head, menu);
    set(value);
    field.get = () => value;
    field.set = set;
    return field;
  }
  function checkbox(caption, hint, checked, onChange) {
    const label = el('label', 'mpCheck');
    const input = el('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.addEventListener('change', () => { sfx(input.checked ? 'ui/check-on' : 'ui/check-off'); onChange?.(input.checked); });
    const text = el('span', 'mpCheckText');
    text.append(el('span', 'mpCheckCaption', caption));
    if (hint) {
      const help = el('span', 'mpHelp');
      help.innerHTML = ICONS.help;
      help.title = hint;
      text.append(help);
    }
    label.append(text, input, el('span', 'mpSwitch'));
    label.input = input;
    return label;
  }
  document.addEventListener('click', () => document.querySelectorAll('.mpDropdownMenu').forEach(menu => { menu.hidden = true; menu.parentElement.classList.remove('open'); }));

  const fullFilter = checkbox('Show full rooms', "Some rooms may have an upper player limit set by the room's host.", filters.full, value => { filters.full = value; renderLounge(); });
  const progressFilter = checkbox('Show in-progress rooms', 'You can still join multiplayer rooms while they are in progress, and either spectate or wait for the next round.', filters.inProgress, value => { filters.inProgress = value; renderLounge(); });
  $('.mpFilters').append(
    fullFilter, progressFilter,
    dropdown('Privacy setting', [['all', 'All'], ['public', 'Public'], ['private', 'Private']], filters.privacy, value => { filters.privacy = value; renderLounge(); }),
    dropdown('State', [['open', 'Open'], ['participated', 'Participated'], ['owned', 'Owned']], filters.state, value => {
      filters.state = value;
      fullFilter.hidden = progressFilter.hidden = value !== 'open';
      renderLounge();
    })
  );
  let searchTimer = 0;
  searchInput.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { filters.query = searchInput.value.trim().toLowerCase(); renderLounge(); }, 200); });

  function setNetwork(state) {
    networkState = state;
    if (!userButton) return;
    if (state) userButton.dataset.network = state === 'online' ? 'online' : 'offline';
    else delete userButton.dataset.network;
    userButton.title = state === 'online' ? 'Connected to multiplayer' : state ? 'Not connected to multiplayer' : '';
  }

  function fuzzy(haystack, needle) {
    let index = 0;
    for (const char of needle) { index = haystack.indexOf(char, index); if (index < 0) return false; index++; }
    return true;
  }
  function visibleRooms() {
    return mp.rooms.filter(room => {
      if (filters.state === 'participated' && !participated.has(room.id)) return false;
      if (filters.state === 'owned' && room.host?.uid !== profile.id) return false;
      if (filters.privacy === 'public' && room.locked) return false;
      if (filters.privacy === 'private' && !room.locked) return false;
      if (filters.state === 'open' && !filters.inProgress && room.status !== 'open') return false;
      if (filters.state === 'open' && !filters.full && room.maxPlayers && room.count >= room.maxPlayers) return false;
      return !filters.query || filters.query.split(' ').filter(Boolean).every(term => fuzzy(room.name.toLowerCase(), term));
    }).sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || b.count - a.count || a.name.localeCompare(b.name));
  }

  function statusOf(room) {
    if (room.status !== 'open') return ['playing', 'Playing'];
    return room.locked ? ['private', 'Open (Private)'] : ['open', 'Open'];
  }
  function fillPanel(card, room, { large = false } = {}) {
    const item = room.item;
    const [status, statusLabel] = statusOf(room);
    card.dataset.status = status;
    card.replaceChildren();
    const art = el('div', 'mpCardCover');
    if (item?.setId) art.style.backgroundImage = `url("${cover(item.setId)}")`;
    const content = el('div', 'mpCardContent');
    const left = el('div', 'mpCardLeft'), top = el('div', 'mpCardTop'), pills = el('div', 'mpPills');
    pills.append(el('span', 'mpPill mpStatusPill', statusLabel));
    const name = el('div', 'mpCardName');
    name.append(el('span', '', room.name));
    top.append(pills, name);
    const playing = el('div', 'mpCardPlaying', 'Currently playing ');
    playing.append(el('span', 'mpCardBeatmap', item ? `${item.artist} - ${item.title}${item.creator ? ` (${item.creator})` : ''} [${item.version}]` : 'unknown beatmap'));
    top.append(playing);
    const bottom = el('div', 'mpCardBottom');
    bottom.append(el('span', 'mpPill mpDarkPill', TYPE_TEXT[room.type]), el('span', 'mpPill mpDarkPill', QUEUE_TEXT[room.queueMode]), el('span', 'mpPill mpDarkPill', `${room.playlistCount} ${room.playlistCount === 1 ? 'Beatmap' : 'Beatmaps'}`));
    if (room.starRange) {
      const range = el('span', 'mpStarRange');
      range.append(starPill(room.starRange[0], true));
      if (room.starRange[1] !== room.starRange[0]) range.append(starPill(room.starRange[1], true));
      bottom.append(range);
    }
    left.append(top, bottom);
    const right = el('div', 'mpCardRight');
    const people = el('div', 'mpCardPeople');
    const host = el('div', 'mpCardHost');
    const hostText = el('span', 'mpCardHostText', 'hosted by ');
    hostText.append(el('span', 'mpCardHostName', room.host?.name || 'unknown'));
    host.append(avatar(room.host), hostText);
    const count = el('span', 'mpCardCount');
    count.innerHTML = `${ICONS.user}<span>${room.count}${room.maxPlayers ? ' / ' + room.maxPlayers : ''}</span>`;
    const others = el('div', 'mpCardAvatars');
    for (const user of room.users.slice(0, large ? 8 : 4)) others.append(avatar(user, 'mpAvatar small'));
    people.append(host, count, others);
    const buttons = el('div', 'mpCardButtons');
    right.append(people, buttons);
    content.append(left, right);
    card.append(art, content);
    if (room.locked) {
      const corner = el('div', 'mpCardLock');
      corner.innerHTML = ICONS.lock;
      card.append(corner);
    }
    card.append(el('div', 'mpCardSelection'));
    return buttons;
  }

  function renderLounge() {
    if (view !== 'lounge') return;
    const rooms = visibleRooms();
    const ids = new Set(rooms.map(room => room.id));
    for (const card of [...roomList.children]) if (!ids.has(card.dataset.id)) card.remove();
    rooms.forEach((room, index) => {
      let card = roomList.querySelector(`.mpRoomCard[data-id="${CSS.escape(room.id)}"]`);
      const signature = JSON.stringify(room);
      if (!card) {
        card = el('div', 'mpRoomCard');
        card.dataset.id = room.id;
        card.tabIndex = 0;
        card.setAttribute('role', 'listitem');
        card.addEventListener('click', () => activateCard(card));
        card.addEventListener('keydown', event => { if (event.key === 'Enter') activateCard(card); });
        card.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') sfx('ui/default-hover', { variance: .02 }); });
        if (!fx?.reduced.matches) card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      }
      if (card.dataset.signature !== signature) { card.dataset.signature = signature; fillPanel(card, room); }
      card.classList.toggle('selected', room.id === selectedId);
      if (roomList.children[index] !== card) roomList.insertBefore(card, roomList.children[index] || null);
    });
    const all = mp.rooms.length;
    emptyText.textContent = !mp.online ? (networkState === 'connecting' ? 'Connecting to the multiplayer server…' : 'Could not reach the multiplayer server. Check your connection and try again.')
      : rooms.length ? '' : all ? 'No rooms match your filters.' : 'No rooms are open right now. Create one and invite your friends!';
    emptyText.hidden = !emptyText.textContent;
  }


  function activateCard(card) {
    const room = mp.rooms.find(entry => entry.id === card.dataset.id);
    if (!room || busy) return;
    if (selectedId !== room.id) {
      selectedId = room.id;
      sfx('ui/default-select');
      renderLounge();
      return;
    }
    if (room.locked) { showPasswordPopover(card, room); return; }
    sfx('ui/button-select');
    void join(room.id);
  }

  let popover = null;
  function closePopover() { popover?.remove(); popover = null; }
  function showPasswordPopover(card, room) {
    closePopover();
    popover = el('form', 'mpPopover mpPasswordPopover');
    popover.innerHTML = '<input type="password" placeholder="password" aria-label="Room password" autocomplete="off"><button type="submit" class="mpGreenButton"><span class="mpButtonLabel">Join room</span></button><p class="mpPopoverError" hidden></p>';
    const input = popover.querySelector('input'), error = popover.querySelector('.mpPopoverError');
    popover.addEventListener('submit', async event => {
      event.preventDefault();
      error.hidden = true;
      const result = await join(room.id, input.value);
      if (result) { error.textContent = result; error.hidden = false; sfx('ui/notification-error'); input.select(); popover.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 200 }); }
    });
    popover.addEventListener('click', event => event.stopPropagation());
    screen.append(popover);
    const rect = card.getBoundingClientRect();
    popover.style.left = Math.min(innerWidth - popover.offsetWidth - 12, rect.left + rect.width / 2 - popover.offsetWidth / 2) + 'px';
    popover.style.top = Math.min(innerHeight - popover.offsetHeight - 12, rect.bottom + 8) + 'px';
    input.focus();
  }
  screen.addEventListener('pointerdown', event => { if (popover && !popover.contains(event.target)) closePopover(); if (contextMenu && !contextMenu.contains(event.target)) closeContextMenu(); });

  const loadingLayer = el('div', 'mpLoading');
  loadingLayer.innerHTML = '<span class="mpSpinner"></span>';
  loadingLayer.hidden = true;
  screen.append(loadingLayer);
  function setBusy(value) { busy = value; loadingLayer.hidden = !value; }

  async function join(id, password) {
    setBusy(true);
    try {
      await mp.joinRoom(id, password);
      rememberRoom(id);
      closePopover();
      showRoom();
      return null;
    } catch (error) {
      if (!password) window.osuToast?.(error.message, true);
      if (/no longer available/.test(error.message)) mp.discover();
      return error.message;
    } finally { setBusy(false); }
  }

  const QUINT = 'cubic-bezier(.22, 1, .36, 1)';
  const reduced = () => Boolean(fx?.reduced.matches);
  let swapToken = 0;
  function transitionView(next) {
    const previous = view;
    view = next;
    headerPage.textContent = next === 'room' ? 'Room' : 'Lounge';
    const incoming = next === 'room' ? roomView : lounge, outgoing = next === 'room' ? lounge : roomView;
    const token = ++swapToken;
    incoming.getAnimations().forEach(animation => animation.cancel());
    incoming.hidden = false;
    if (reduced() || !previous || previous === next || outgoing.hidden) {
      outgoing.hidden = true;
      return;
    }
    incoming.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 800, easing: QUINT });
    outgoing.style.pointerEvents = 'none';
    outgoing.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: QUINT, fill: 'forwards' }).finished.catch(() => {}).then(() => {
      outgoing.style.pointerEvents = '';
      if (token !== swapToken) return;
      outgoing.getAnimations().forEach(animation => animation.cancel());
      outgoing.hidden = true;
    });
  }

  function showLounge() {
    creating = null;
    closeSettings();
    transitionView('lounge');
    lastItemKey = '';
    window.osuMenuAudio?.setMode('menu');
    if (window.osuMenuAudio && !window.osuMenuAudio.playing) window.osuMenuAudio.next(1);
    setNetwork(mp.online ? 'online' : 'connecting');
    renderLounge();
    mp.enterLobby().then(() => { setNetwork('online'); renderLounge(); }).catch(() => { setNetwork('error'); renderLounge(); });
    window.osuFocus(searchInput);
  }

  function showRoom() {
    transitionView('room');
    const id = mp.session?.id || '';
    if (chatLog.dataset.room !== id) {
      chatLog.dataset.room = id;
      chatLog.replaceChildren();
      for (const message of mp.session?.chat || []) appendChat(message);
      appendSystem(`Welcome to ${mp.session?.state?.name || 'the room'}!`);
    }
    renderRoom();
    playRoomTrack(true);
  }

  const session = () => mp.session;
  const me = () => session()?.user;
  const isHost = () => Boolean(session()?.isHost);

  function roomSummary(state) { return mp.summarize(state); }

  let changeSettingsButton = null;
  function renderPanel(state) {
    let card = panelHost.querySelector('.mpRoomCard');
    if (!card) { card = el('div', 'mpRoomCard mpRoomCardLarge'); panelHost.append(card); }
    const summary = roomSummary(state);
    const signature = JSON.stringify(summary) + isHost();
    if (card.dataset.signature === signature) return;
    card.dataset.signature = signature;
    const buttons = fillPanel(card, summary, { large: true });
    if (isHost()) {
      changeSettingsButton = addTriangles(button('mpShearedButton', 'Change settings', () => openSettings()));
      buttons.append(changeSettingsButton);
    }
  }

  function availabilityOf(item) {
    if (!item) return 'unknown';
    const map = window.osuLibrary?.maps.get(String(item.setId));
    if (map && (!item.bid || map.difficulties.some(diff => String(diff.bid) === String(item.bid)))) return 'available';
    if (window.osuDownloads?.isActive(item.setId)) return 'downloading';
    return 'missing';
  }
  const downloadProgress = new Map();
  let lastReport = { key: '', at: 0 };
  function syncAvailability() {
    const user = me();
    if (!user) return;
    const item = mp.currentItem(session().state);
    const availability = availabilityOf(item);
    const progress = downloadProgress.get(item?.setId) || 0;
    const shown = user.availability === availability && (availability !== 'downloading' || Math.abs(user.progress - progress) < .05);
    if (shown) return;
    const key = availability + ':' + Math.round(progress * 20);
    if (key === lastReport.key && performance.now() - lastReport.at < 1500) return;
    lastReport = { key, at: performance.now() };
    mp.setAvailability(availability, progress);
  }
  setInterval(() => { if (session()?.state && !picking) syncAvailability(); }, 2000);

  function renderParticipants(state) {
    participantCount.textContent = `(${state.users.length}${state.maxPlayers ? ' / ' + state.maxPlayers : ''})`;
    const ids = state.users.map(user => user.uid);
    for (const row of [...participantList.children]) if (!row.classList.contains('empty') && !ids.includes(row.dataset.uid)) row.remove();
    state.users.forEach((user, index) => {
      let row = participantList.querySelector(`[data-uid="${CSS.escape(user.uid)}"]`);
      if (!row) {
        row = el('div', 'mpParticipant');
        row.dataset.uid = user.uid;
        row.addEventListener('contextmenu', event => { event.preventDefault(); showUserMenu(event, row.dataset.uid); });
        row.addEventListener('click', event => { if (event.target.closest('.mpKick, .mpTeam')) return; if (isHost() && row.dataset.uid !== profile.id) showUserMenu(event, row.dataset.uid); });
        if (!fx?.reduced.matches) row.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
      }
      const signature = JSON.stringify([user, state.host, state.type, isHost()]);
      if (row.dataset.signature !== signature) {
        row.dataset.signature = signature;
        row.replaceChildren();
        const crown = el('span', 'mpCrown');
        crown.innerHTML = ICONS.crown;
        crown.style.visibility = user.uid === state.host ? 'visible' : 'hidden';
        row.append(crown);
        if (state.type === 'team-versus') {
          const team = button('mpTeam ' + (user.team ? 'blue' : 'red'), null, () => { if (user.uid === profile.id && state.status === 'open') { mp.setTeam(user.team ? 0 : 1); sfx('multiplayer/team-swap'); } });
          team.title = user.uid === profile.id ? 'Change team' : user.team ? 'Blue team' : 'Red team';
          team.disabled = user.uid !== profile.id;
          row.append(team);
        }
        const body = el('div', 'mpParticipantBody' + (user.uid === profile.id ? ' self' : ''));
        const art = el('div', 'mpParticipantCover');
        body.append(art, avatar(user), el('span', 'mpParticipantName', user.name));
        const stateBox = el('span', 'mpState');
        const busyState = STATE_TEXT[user.state];
        const info = busyState || (user.state === 'idle' && AVAILABILITY_TEXT[user.availability]);
        if (info) {
          stateBox.style.setProperty('--state', info[2]);
          stateBox.innerHTML = ICONS[info[1]];
          const label = el('span', 'mpStateLabel', info[0]);
          if (user.availability === 'downloading' && !busyState) label.style.setProperty('--progress', (user.progress * 100).toFixed(0) + '%');
          stateBox.append(label);
        }
        body.append(stateBox);
        row.append(body);
        const kick = iconButton('mpKick', 'kick', 'Kick', () => { mp.kick(user.uid); sfx('ui/button-select'); });
        kick.style.visibility = isHost() && user.uid !== profile.id ? 'visible' : 'hidden';
        row.append(kick);
      }
      if (participantList.children[index] !== row) participantList.insertBefore(row, participantList.children[index] || null);
    });
    const slots = state.maxPlayers ? Math.max(0, state.maxPlayers - state.users.length) : 0;
    const empty = participantList.querySelectorAll('.mpParticipant.empty');
    for (let i = empty.length; i < slots; i++) {
      const row = el('div', 'mpParticipant empty');
      row.dataset.uid = '';
      const body = el('div', 'mpParticipantBody');
      body.append(el('span', 'mpEmptySlot', '(empty slot)'));
      row.append(el('span', 'mpCrown'), body, el('span', 'mpKickSpacer'));
      participantList.append(row);
    }
    [...participantList.querySelectorAll('.mpParticipant.empty')].slice(slots).forEach(row => row.remove());
    participantList.querySelectorAll('.mpParticipant.empty').forEach(row => participantList.append(row));
  }

  let contextMenu = null;
  function closeContextMenu() { contextMenu?.remove(); contextMenu = null; }
  function showUserMenu(event, uid) {
    closeContextMenu();
    if (!isHost() || uid === profile.id) return;
    contextMenu = el('div', 'mpContextMenu');
    contextMenu.setAttribute('role', 'menu');
    const item = (label, danger, action) => {
      const entry = button('mpContextItem' + (danger ? ' danger' : ''), label, () => { closeContextMenu(); action(); });
      entry.setAttribute('role', 'menuitem');
      contextMenu.append(entry);
    };
    item('Give host', false, () => mp.transferHost(uid));
    item('Kick', true, () => mp.kick(uid));
    screen.append(contextMenu);
    contextMenu.style.left = Math.min(innerWidth - contextMenu.offsetWidth - 8, event.clientX) + 'px';
    contextMenu.style.top = Math.min(innerHeight - contextMenu.offsetHeight - 8, event.clientY) + 'px';
    sfx('ui/dropdown-open');
  }

  function canAdd(state) { return state.queueMode !== 'host-only' || isHost(); }
  function renderQueue(state) {
    addItemHost.replaceChildren();
    if (canAdd(state)) addItemHost.append(addTriangles(button('mpPurpleButton mpAddItem', 'Add item', () => void addItem())));
    const pending = state.playlist.filter(item => !item.expired), history = state.playlist.filter(item => item.expired).reverse();
    queueTabs.replaceChildren();
    for (const [key, label, count] of [['queue', 'Up next', pending.length], ['history', 'History', history.length]]) {
      const tab = button('mpQueueTab' + (queueTab === key ? ' active' : ''), count ? `${label} (${count})` : label, () => { queueTab = key; sfx('ui/tabselect-select'); renderQueue(session().state); });
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(queueTab === key));
      queueTabs.append(tab);
    }
    queueList.replaceChildren(...(queueTab === 'queue' ? pending : history).map(item => playlistItem(state, item)));
    if (!queueList.children.length) queueList.append(el('p', 'mpQueueEmpty', queueTab === 'queue' ? 'The queue is empty.' : 'Nothing has been played yet.'));
  }
  function playlistItem(state, item) {
    const current = item.id === state.itemId && !item.expired;
    const row = el('div', 'mpPlaylistItem' + (current ? ' current' : '') + (item.expired ? ' expired' : ''));
    const art = el('div', 'mpPlaylistCover');
    art.style.backgroundImage = `url("${cover(item.setId)}")`;
    const thumb = el('div', 'mpPlaylistThumb');
    thumb.style.backgroundImage = `url("${cover(item.setId)}")`;
    const ring = el('span', 'mpDifficultyRing');
    ring.style.setProperty('--difficulty', window.osuDifficulty?.colour(Number.isFinite(item.stars) ? item.stars : 0) || '#66ccff');
    ring.title = Number.isFinite(item.stars) ? `${item.stars.toFixed(2)} stars` : '';
    const owner = state.users.find(user => user.uid === item.owner) || { name: 'former player' };
    const info = el('div', 'mpPlaylistInfo');
    const line1 = el('div', 'mpPlaylistTitle');
    line1.append(el('span', 'mpPlaylistArtist', item.artist + ' - '), el('span', 'mpPlaylistSong', item.title), el('span', 'mpPlaylistVersion', ` [${item.version}]`));
    const line2 = el('div', 'mpPlaylistMeta', 'mapped by ');
    line2.append(el('span', 'mpPlaylistMapper', item.creator || 'unknown'));
    info.append(line1, line2);
    const buttons = el('div', 'mpPlaylistButtons');
    if (!item.expired) {
      const host = isHost(), mine = item.owner === profile.id;
      const availability = current ? availabilityOf(item) : null;
      if (current && availability === 'missing') buttons.append(iconButton('mpGrayButton', 'download', 'Download', () => download(item)));
      if (current && availability === 'downloading') buttons.append(el('span', 'mpDownloadProgress', Math.round((downloadProgress.get(item.setId) || 0) * 100) + '%'));
      const editable = state.status === 'open' && (mine || host);
      if (editable) buttons.append(iconButton('mpGrayButton', 'edit', 'Edit', () => void editItem(item)));
      if ((host || mine) && !current) buttons.append(iconButton('mpGrayButton danger', 'remove', 'Remove', () => mp.removeItem(item.id)));
    }
    const ownerAvatar = avatar(owner, 'mpPlaylistOwner');
    ownerAvatar.title = `added by ${owner.name}`;
    row.append(art, thumb, ring, info, buttons, ownerAvatar);
    return row;
  }

  async function chooseBeatmap() {
    if (picking) return null;
    picking = true;
    screen.hidden = true;
    document.body.classList.remove('view-multiplayer');
    window.osuMenu.resume();
    const result = await window.osuMenu.pickBeatmap();
    window.osuMenu.suspend();
    picking = false;
    clearMotion();
    screen.hidden = false;
    document.body.classList.add('view-multiplayer');
    void motion(true);
    playRoomTrack(true);
    if (!result) return null;
    const { map, diff } = result;
    if (!(Number(map.id) > 0)) { window.osuToast?.("This beatmap isn't on the osu! servers, so other players can't download it.", true); return null; }
    return { setId: map.id, bid: diff.bid, title: map.title, artist: map.artist, version: diff.name, creator: diff.creator || map.creator, stars: diff.stars, length: diff.length, bpm: map.bpm };
  }
  async function addItem() { const item = await chooseBeatmap(); if (item) mp.addItem(item); }
  async function editItem(existing) {
    const item = await chooseBeatmap();
    if (!item) return;
    mp.editItem({ ...item, id: existing.id });
  }
  function download(item) {
    if (!window.osuDownloads || window.osuDownloads.isActive(item.setId)) return;
    downloadProgress.set(item.setId, 0);
    window.osuDownloads.install(item.setId, { preferredBid: item.bid, onProgress: progress => { if (progress.fraction != null) downloadProgress.set(item.setId, progress.fraction); } })
      .then(() => { downloadProgress.delete(item.setId); refresh(); })
      .catch(error => { downloadProgress.delete(item.setId); if (error.name !== 'AbortError') window.osuToast?.('Could not download the beatmap. ' + error.message, true); refresh(); });
    refresh();
  }
  let refreshFrame = 0;
  function refresh() {
    if (refreshFrame) return;
    refreshFrame = requestAnimationFrame(() => { refreshFrame = 0; if (view === 'room' && session()?.state) renderRoom(); });
  }
  document.addEventListener('osu:download-progress', event => {
    const { id, fraction, state } = event.detail;
    if (fraction != null) downloadProgress.set(String(id), fraction);
    if (state === 'importing') downloadProgress.set(String(id), 1);
    if (visible) refresh();
  });
  document.addEventListener('osu:map-installed', () => { if (visible) { refresh(); if (view === 'room') playRoomTrack(false); } });

  function appendChat(message) {
    const line = el('div', 'mpChatLine' + (message.uid === profile.id ? ' self' : ''));
    const time = new Date(message.at);
    line.append(el('span', 'mpChatTime', time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })), el('span', 'mpChatName', message.name), el('span', 'mpChatText', message.text));
    const stick = chatLog.scrollTop + chatLog.clientHeight >= chatLog.scrollHeight - 30;
    chatLog.append(line);
    while (chatLog.children.length > 200) chatLog.firstChild.remove();
    if (stick) chatLog.scrollTop = chatLog.scrollHeight;
  }
  function appendSystem(text) {
    const line = el('div', 'mpChatLine system');
    line.append(el('span', 'mpChatText', text));
    chatLog.append(line);
    chatLog.scrollTop = chatLog.scrollHeight;
  }
  chatForm.addEventListener('submit', event => {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    if (/^\/roll\b/.test(text)) {
      const max = Math.max(2, Math.min(1e6, parseInt(text.split(/\s+/)[1], 10) || 100));
      mp.say(`rolled ${1 + Math.floor(Math.random() * max)} point(s) out of ${max}.`);
    } else mp.say(text);
    chatInput.value = '';
  });

  const spectateButton = addTriangles(button('mpFooterButton mpSpectate', 'Spectate', () => { const user = me(); if (user) mp.setSpectating(user.state !== 'spectating'); }));
  const readyButton = addTriangles(button('mpFooterButton mpReady', 'Ready', () => onReadyClick()));
  const countdownButton = iconButton('mpFooterButton mpCountdownButton', 'clock', 'Countdown settings', event => { event.stopPropagation(); toggleCountdownMenu(); });
  const startControl = el('div', 'mpStartControl');
  startControl.append(readyButton, countdownButton);
  footerInner.append(spectateButton, startControl);
  let countdownMenu = null;
  function toggleCountdownMenu() {
    if (countdownMenu) { countdownMenu.remove(); countdownMenu = null; return; }
    countdownMenu = el('div', 'mpPopover mpCountdownMenu');
    const s = session();
    if (s?.countdownEnd) countdownMenu.append(button('mpCountdownOption stop', 'Stop countdown', () => { mp.stopCountdown(); toggleCountdownMenu(); }));
    else for (const [seconds, label] of COUNTDOWNS) countdownMenu.append(button('mpCountdownOption', `Start match in ${label}`, () => { mp.startCountdown(seconds); toggleCountdownMenu(); }));
    countdownMenu.addEventListener('click', event => event.stopPropagation());
    screen.append(countdownMenu);
    const rect = countdownButton.getBoundingClientRect();
    countdownMenu.style.left = Math.max(8, Math.min(innerWidth - countdownMenu.offsetWidth - 8, rect.right - countdownMenu.offsetWidth)) + 'px';
    countdownMenu.style.top = rect.top - countdownMenu.offsetHeight - 8 + 'px';
  }
  document.addEventListener('click', () => { if (countdownMenu) { countdownMenu.remove(); countdownMenu = null; } });

  function onReadyClick() {
    const s = session(), state = s?.state, user = me();
    if (!state || !user) return;
    if (s.isHost) {
      if (state.status === 'open') {
        if ((user.state === 'ready' || user.state === 'spectating') && !s.countdownEnd) mp.startMatch();
        else mp.setReady(user.state !== 'ready');
      } else confirmAbort();
    } else if (state.status === 'open') mp.setReady(user.state !== 'ready');
  }
  function confirmAbort() {
    const dialog = el('div', 'mpDialog');
    dialog.setAttribute('role', 'alertdialog');
    const box = el('div', 'mpDialogBox');
    box.append(el('p', 'mpDialogTitle', 'Are you sure you want to abort the match?'));
    const close = () => dialog.remove();
    box.append(button('mpDialogButton danger', 'Yes, abort the match', () => { close(); mp.abortMatch(); }), button('mpDialogButton', 'No, keep playing', close));
    dialog.append(box);
    dialog.addEventListener('pointerdown', event => { if (event.target === dialog) close(); });
    screen.append(dialog);
    sfx('ui/overlay-pop-out', { pitch: 1.2 });
  }
  function countdownText() {
    const s = session();
    if (!s?.countdownEnd) return null;
    const left = Math.max(0, Math.ceil((s.countdownEnd - Date.now()) / 1000));
    return `Starting in ${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  }
  function renderFooter(state) {
    const s = session(), user = me();
    if (!user) return;
    const players = state.users.filter(entry => entry.state !== 'spectating');
    const ready = state.users.filter(entry => entry.state === 'ready').length;
    const countText = `(${ready} / ${players.length} ready)`;
    const countdown = countdownText();
    const available = user.availability === 'available';
    let text, colour;
    if (countdown) {
      text = user.state === 'ready' || user.state === 'spectating' ? `${countdown} ${countText}` : `Ready (${countdown.toLowerCase()})`;
      colour = user.state === 'ready' ? 'yellow' : 'green';
    } else if (user.state === 'ready' || user.state === 'spectating') {
      text = s.isHost ? `Start match ${countText}` : `Waiting for host... ${countText}`;
      colour = s.isHost ? 'green' : 'yellow';
    } else if (s.isHost && state.status !== 'open') { text = 'Abort the match'; colour = 'red'; }
    else { text = 'Ready'; colour = 'green'; }
    readyButton.querySelector('.mpButtonLabel').textContent = text;
    readyButton.dataset.colour = colour;
    let enabled = state.status !== 'closed';
    if (user.state === 'spectating') enabled = s.isHost && ready > 0 && !s.countdownEnd;
    if (!s.isHost) enabled &&= state.status === 'open';
    if (user.state !== 'ready' && user.state !== 'spectating' && state.status === 'open' && !available) enabled = false;
    readyButton.disabled = !enabled;
    countdownButton.hidden = !s.isHost || Boolean(state.autoStart) || state.status !== 'open' || !['idle', 'ready', 'spectating'].includes(user.state);
    spectateButton.querySelector('.mpButtonLabel').textContent = user.state === 'spectating' ? 'Stop spectating' : 'Spectate';
    spectateButton.dataset.active = String(user.state === 'spectating');
    spectateButton.disabled = state.status !== 'open' || !['idle', 'ready', 'spectating'].includes(user.state);
  }
  setInterval(() => { if (visible && view === 'room' && session()?.countdownEnd) { const state = session().state; if (state) renderFooter(state); } }, 250);

  function renderRoom() {
    const s = session(), state = s?.state;
    if (!state) return;
    renderPanel(state);
    renderParticipants(state);
    renderQueue(state);
    renderFooter(state);
    syncAvailability();
    if (settingsOpen && !creating && !isHost()) closeSettings();
  }

  let lastItemKey = '';
  function playRoomTrack(force) {
    const music = window.osuMenuAudio;
    const item = mp.currentItem(session()?.state);
    const available = Boolean(item) && availabilityOf(item) === 'available';
    const key = item ? `${item.setId}:${available}` : '';
    if (!force && key === lastItemKey) return;
    lastItemKey = key;
    if (!music) return;
    if (!available) { music.stop(); return; }
    music.setMode('selection');
    if (music.playing && String(music.current?.mapId) === String(item.setId)) return;
    music.playMap(item.setId, { seek: true, reason: 'selection' });
  }

  let settingsOpen = false, settingsForm = null;
  function settingsSection(title, ...children) {
    const section = el('div', 'mpSettingsSection');
    section.append(el('h3', '', title), ...children);
    return section;
  }
  function buildSettings(state, onSubmit) {
    const values = {
      name: state?.name || `${profile.name}'s awesome room`, password: '', type: state?.type || 'head-to-head',
      queueMode: state?.queueMode || 'host-only', autoStart: state?.autoStart || 0, maxPlayers: state?.maxPlayers || null, item: null
    };
    settingsHost.replaceChildren();
    const panel = el('div', 'mpSettingsPanel');
    settingsHost.append(panel);
    const scroll = el('div', 'mpSettingsScroll'), columns = el('div', 'mpSettingsColumns'), left = el('div', 'mpSettingsColumn'), right = el('div', 'mpSettingsColumn');
    const nameInput = el('input', 'mpTextBox');
    nameInput.maxLength = 100;
    nameInput.value = values.name;
    nameInput.setAttribute('aria-label', 'Room name');
    const typePicker = el('div', 'mpTypePicker'), typeLabel = el('span', 'mpTypeLabel');
    const setType = type => {
      values.type = type;
      typePicker.querySelectorAll('button').forEach(node => node.classList.toggle('selected', node.dataset.type === type));
      typeLabel.textContent = TYPE_TEXT[type];
    };
    for (const type of mp.TYPES) {
      const option = button('mpTypeOption', null, () => { setType(type); sfx('ui/tabselect-select'); });
      option.dataset.type = type;
      option.innerHTML = ICONS[type];
      option.title = TYPE_TEXT[type];
      typePicker.append(option);
    }
    setType(values.type);
    const typeBox = el('div', 'mpTypeBox');
    typeBox.append(typePicker, typeLabel);
    const queueDropdown = dropdown('', mp.QUEUES.map(mode => [mode, QUEUE_TEXT[mode]]), values.queueMode, value => { values.queueMode = value; });
    const autoDropdown = dropdown('', mp.AUTO_START.map(seconds => [seconds, AUTO_TEXT[seconds]]), values.autoStart, value => { values.autoStart = value; });
    left.append(settingsSection('Room name', nameInput), settingsSection('Game type', typeBox), settingsSection('Queue mode', queueDropdown), settingsSection('Auto start', autoDropdown));
    const slots = el('div', 'mpSlots');
    const slider = el('input', 'mpSlider');
    slider.type = 'range'; slider.min = 2; slider.max = 16; slider.value = values.maxPlayers || 16;
    slider.setAttribute('aria-label', 'Slot count');
    const sliderValue = el('span', 'mpSliderValue', slider.value);
    const sliderRow = el('label', 'mpSliderRow');
    const sliderText = el('span', 'mpSliderText');
    sliderText.append(el('span', 'mpSliderCaption', 'Slot count'), sliderValue);
    sliderRow.append(sliderText, slider);
    const paintSlider = () => { slider.style.setProperty('--fill', ((slider.value - 2) / 14 * 100) + '%'); sliderValue.textContent = slider.value; };
    paintSlider();
    const limited = checkbox('Limited slots', 'When enabled, total players allowed in a room will be limited. Unlimited when disabled.', Boolean(values.maxPlayers), value => { sliderRow.hidden = !value; });
    sliderRow.hidden = !values.maxPlayers;
    slider.addEventListener('input', () => { paintSlider(); sfx('ui/notch-tick', { variance: .05 }); });
    slots.append(limited, sliderRow);
    const passwordInput = el('input', 'mpTextBox');
    passwordInput.type = 'password'; passwordInput.maxLength = 40; passwordInput.autocomplete = 'new-password';
    passwordInput.placeholder = state?.passwordHash ? 'unchanged · type a new one or clear' : '';
    passwordInput.setAttribute('aria-label', 'Password');
    const autoSkip = checkbox('Automatically skip the beatmap intro', null, state ? state.autoSkip !== false : true);
    autoSkip.classList.add('mpCheckPlain');
    right.append(settingsSection('Player count', slots), settingsSection('Password (optional)', passwordInput), settingsSection('Other', autoSkip));
    columns.append(left, right);
    scroll.append(columns);
    let itemBox = null;
    if (!state) {
      itemBox = el('div', 'mpSettingsPlaylist');
      const preview = el('div', 'mpSettingsItem');
      const select = addTriangles(button('mpRoundedButton', 'Select beatmap', async () => {
        const item = await chooseBeatmap();
        if (item) { values.item = item; renderPreview(); }
        updateApply();
      }));
      const renderPreview = () => {
        preview.replaceChildren();
        if (values.item) preview.append(playlistItem({ itemId: null, users: [{ uid: profile.id, name: profile.name }], status: 'open' }, { ...values.item, id: 'preview', owner: profile.id, expired: true }));
      };
      itemBox.append(preview, select);
      scroll.append(itemBox);
    }
    const bar = el('div', 'mpSettingsBar');
    const apply = addTriangles(button('mpYellowButton mpApply', state ? 'Update' : 'Create', async () => {
      if (apply.disabled) return;
      error.hidden = true;
      apply.disabled = true;
      try {
        let password = passwordInput.value;
        if (state && !password && passwordInput.dataset.cleared !== 'true') password = undefined;
        await onSubmit({
          name: nameInput.value.trim(), password, type: values.type, queueMode: values.queueMode, autoStart: values.autoStart,
          maxPlayers: limited.input.checked ? Number(slider.value) : null, autoSkip: autoSkip.input.checked, item: values.item
        });
      } catch (failure) { error.textContent = failure.message; error.hidden = false; apply.disabled = false; }
    }));
    passwordInput.addEventListener('input', () => { passwordInput.dataset.cleared = String(!passwordInput.value); });
    const error = el('p', 'mpSettingsError');
    error.hidden = true;
    bar.append(apply, error);
    const updateApply = () => { apply.disabled = !nameInput.value.trim() || (!state && !values.item); };
    nameInput.addEventListener('input', updateApply);
    updateApply();
    panel.append(scroll, bar);
    return { focus: () => window.osuFocus(nameInput) };
  }
  function openSettings() {
    const state = session()?.state;
    if (!state || !isHost()) return;
    settingsForm = buildSettings(state, async values => { await mp.changeSettings(values); closeSettings(); });
    showSettings();
  }
  function showSettings() {
    settingsOpen = true;
    settingsHost.hidden = false;
    sfx('ui/settings-pop-in');
    const panel = settingsHost.querySelector('.mpSettingsPanel');
    if (!reduced() && panel) panel.animate([{ translate: '0 -100%' }, { translate: '0 0' }], { duration: 350, easing: QUINT });
    settingsForm?.focus();
  }
  function closeSettings() {
    if (!settingsOpen) return;
    settingsOpen = false;
    if (fx?.reduced.matches) { settingsHost.hidden = true; return; }
    const panel = settingsHost.querySelector('.mpSettingsPanel');
    if (!panel) { settingsHost.hidden = true; return; }
    panel.animate([{ translate: '0 0' }, { translate: '0 -100%' }], { duration: 350, easing: fx?.ease('InSine') || 'ease-in', fill: 'forwards' }).finished.catch(() => {}).then(() => { if (!settingsOpen) settingsHost.hidden = true; });
  }
  function openCreation() {
    if (busy) return;
    sfx('ui/button-select');
    creating = true;
    transitionView('room');
    panelHost.replaceChildren();
    footer.hidden = false;
    footer.classList.add('disabled');
    roomView.classList.add('creating');
    settingsForm = buildSettings(null, async values => {
      setBusy(true);
      try {
        await mp.createRoom(values, values.item);
        rememberRoom(mp.session.id);
        creating = null;
        roomView.classList.remove('creating');
        settingsOpen = false;
        settingsHost.hidden = true;
        footer.classList.remove('disabled');
        showRoom();
      } finally { setBusy(false); }
    });
    showSettings();
  }

  async function goBack() {
    if (busy) return;
    sfx('ui/screen-back');
    if (view === 'room') {
      if (settingsOpen && !creating) { closeSettings(); return; }
      roomView.classList.remove('creating');
      if (creating) { creating = null; settingsOpen = false; settingsHost.hidden = true; footer.classList.remove('disabled'); showLounge(); return; }
      mp.leave();
      showLounge();
      return;
    }
    close();
  }

  const WAVES = [['#654d8c', 13, -930, 'left'], ['#554075', -7, -560, 'right'], ['#44325e', 4, -390, 'left'], ['#392850', -2, -220, 'right']];
  const waveHost = $('.mpWaves');
  const waveNodes = WAVES.map(([colour, rotation, , side]) => {
    const wave = el('div', 'mpWave ' + side);
    wave.style.background = colour;
    wave.style.rotate = rotation + 'deg';
    waveHost.append(wave);
    return wave;
  });
  let waveFrame = 0;
  function trackWaves() {
    cancelAnimationFrame(waveFrame);
    const step = () => {
      const offset = stage.getBoundingClientRect().top - waveHost.getBoundingClientRect().top;
      waveHost.style.height = Math.max(0, offset) + 'px';
      if (stage.getAnimations().length) waveFrame = requestAnimationFrame(step);
    };
    step();
  }
  function motion(enter) {
    if (reduced()) { waveHost.style.height = '0px'; return Promise.resolve(); }
    const height = stage.offsetHeight, scale = height / 728;
    const jobs = waveNodes.map((wave, index) => {
      const top = `${WAVES[index][2] * scale}px`, bottom = `${height}px`;
      const frames = [{ translate: `0 ${bottom}` }, { translate: `0 ${top}` }];
      return fx.anim(wave, enter ? frames : frames.reverse(), enter ? 800 : 500, enter ? 'OutSine' : 'InSine', 0, { fill: 'forwards' })?.finished.catch(() => {});
    });
    const content = [{ translate: '0 200%' }, { translate: '0 0' }];
    jobs.push(fx.anim(stage, enter ? content : content.reverse(), enter ? 800 : 500, enter ? 'OutQuint' : 'In', 0, { fill: enter ? 'none' : 'forwards' })?.finished.catch(() => {}));
    const fade = [{ opacity: 0 }, { opacity: 1 }];
    jobs.push(fx.anim($('.mpBackdrop'), enter ? fade : fade.reverse(), enter ? 800 : 500, 'OutQuint', 0, { fill: 'forwards' })?.finished.catch(() => {}));
    const slide = [{ translate: '-100% 0' }, { translate: '0 0' }];
    jobs.push(fx.anim(back, enter ? slide : slide.reverse(), enter ? 600 : 300, enter ? 'OutQuint' : 'In', enter ? 200 : 0, { fill: enter ? 'backwards' : 'forwards' })?.finished.catch(() => {}));
    sfx(enter ? 'ui/wave-pop-in' : 'ui/overlay-big-pop-out');
    trackWaves();
    return Promise.all(jobs);
  }
  function clearMotion() { for (const node of screen.querySelectorAll('*')) node.getAnimations().forEach(animation => animation.cancel()); }

  async function open() {
    if (visible) return;
    visible = true;
    await window.osuLibrary?.ready;
    window.osuMusicPlayer?.close();
    window.osuMenu.suspend();
    clearMotion();
    view = null;
    lounge.hidden = roomView.hidden = true;
    screen.hidden = false;
    document.body.classList.add('view-multiplayer');
    document.getElementById('topBar').classList.add('active');
    if (mp.session) showRoom(); else showLounge();
    void motion(true);
  }
  async function close() {
    if (!visible) return;
    if (mp.session) mp.leave();
    closePopover(); closeContextMenu(); closeSettings();
    await motion(false);
    clearMotion();
    visible = false;
    screen.hidden = true;
    document.body.classList.add('mp-returning');
    document.body.classList.remove('view-multiplayer');
    setTimeout(() => document.body.classList.remove('mp-returning'), 450);
    setNetwork('');
    mp.leaveLobby();
    window.osuMenu.resume();
    window.osuMenu.setState('play');
    window.osuMenuAudio?.setMode('menu');
  }
  async function home() {
    if (window.osuMenu.picking) window.osuMenu.finishPick(null);
    await close();
  }

  document.addEventListener('keydown', event => {
    if (!visible || picking || document.body.classList.contains('gaming') || window.osuApp?.busy) return;
    if (event.key === 'Escape') {
      if (popover) { closePopover(); return; }
      if (contextMenu) { closeContextMenu(); return; }
      if (document.activeElement === chatInput && chatInput.value) { chatInput.value = ''; return; }
      event.preventDefault();
      void goBack();
    } else if (event.key === 'Enter' && view === 'room' && document.activeElement !== chatInput && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement?.tagName)) {
      event.preventDefault();
      chatInput.focus();
    }
  });

  mp.events.addEventListener('lobby', () => { if (visible && view === 'lounge') renderLounge(); });
  mp.events.addEventListener('connection', event => {
    setNetwork(event.detail.state);
    if (event.detail.state === 'reconnecting') window.osuToast?.('Connection lost. Reconnecting…', true);
    if (visible && view === 'lounge') renderLounge();
  });
  mp.events.addEventListener('room', () => {
    if (!visible || view !== 'room' || creating) return;
    renderRoom();
    playRoomTrack(false);
  });
  mp.events.addEventListener('chat', event => { if (visible && view === 'room') appendChat(event.detail); });
  mp.events.addEventListener('user-joined', event => { if (view === 'room') { sfx('multiplayer/player-joined'); appendSystem(`${event.detail.name} joined the room.`); } });
  mp.events.addEventListener('user-left', event => { if (view === 'room') { sfx('multiplayer/player-left'); appendSystem(`${event.detail.name} left the room.`); } });
  mp.events.addEventListener('host-changed', event => { if (view === 'room' && event.detail) { sfx('multiplayer/host-changed'); appendSystem(`${event.detail.name} is now the host.`); } });
  mp.events.addEventListener('kicked', () => { sfx('multiplayer/player-kicked'); window.osuToast?.('You were kicked from the room.', true); });
  mp.events.addEventListener('closed', event => {
    const reason = event.detail.reason;
    if (reason === 'lost') window.osuToast?.('Lost connection to the room.', true);
    if (reason === 'removed') window.osuToast?.('You are no longer in this room.', true);
    window.osuMultiplayerGame?.abandon();
    if (visible && view === 'room' && !creating) showLounge();
  });

  let lastReady = -1;
  mp.events.addEventListener('room', () => {
    const state = session()?.state;
    if (!state) return;
    const players = state.users.filter(user => user.state !== 'spectating');
    const ready = state.users.filter(user => user.state === 'ready').length;
    if (lastReady >= 0 && ready !== lastReady && state.status === 'open') sfx(ready > lastReady ? (ready === players.length ? 'multiplayer/player-ready-all' : 'multiplayer/player-ready') : 'multiplayer/player-unready');
    lastReady = ready;
  });
  let lastTick = -1;
  setInterval(() => {
    const s = session();
    if (!s?.countdownEnd || !visible) { lastTick = -1; return; }
    const left = Math.ceil((s.countdownEnd - Date.now()) / 1000);
    if (left === lastTick || left < 0) return;
    lastTick = left;
    if (left < 10) sfx('multiplayer/countdown-tick');
    if (left <= 3) sfx(left > 0 ? 'multiplayer/countdown-warn' : 'multiplayer/countdown-warn-final');
  }, 100);

  window.osuMultiplayerScreen = {
    open, close, home,
    get visible() { return visible; },
    hide() { screen.hidden = true; document.body.classList.remove('view-multiplayer'); },
    show() {
      window.osuMenu.suspend();
      clearMotion();
      view = null;
      lounge.hidden = roomView.hidden = true;
      screen.hidden = false;
      document.body.classList.add('view-multiplayer');
      document.getElementById('topBar').classList.add('active');
      if (mp.session) showRoom(); else showLounge();
      playRoomTrack(true);
      void motion(true);
    }
  };
})();
