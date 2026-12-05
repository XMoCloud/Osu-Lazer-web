(() => {
  const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
  const ROOT = 'lazerweb/v1';
  const LOBBY = ROOT + '/lobby';
  const roomTopic = id => `${ROOT}/room/${id}`;
  const goneTopic = id => `${ROOT}/room/${id}/gone`;
  const LISTING_INTERVAL = 15000, LISTING_EXPIRY = 45000, HOST_GRACE = 5000, JOIN_TIMEOUT = 7000, LOAD_TIMEOUT = 30000;
  const MAX_MESSAGE = 64000, MAX_CHAT = 300;
  const TYPES = ['head-to-head', 'team-versus'], QUEUES = ['host-only', 'all-players', 'round-robin'], AUTO_START = [0, 10, 30, 60, 180, 300];
  const profile = window.osuProfile;
  const events = new EventTarget();
  const emit = (type, detail) => events.dispatchEvent(new CustomEvent(type, { detail }));
  const token = (size = 8) => Array.from(crypto.getRandomValues(new Uint8Array(size)), byte => (byte % 36).toString(36)).join('');
  const clone = value => JSON.parse(JSON.stringify(value));
  const clean = (value, max) => String(value ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);

  async function hashPassword(roomId, password) {
    if (!password) return '';
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(roomId + ':' + password));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function openLink(will) {
    let lastError;
    for (const url of BROKERS) {
      try { return await new window.osuMqtt(url, { will, keepAlive: 60 }).connect(); }
      catch (error) { lastError = error; }
    }
    throw lastError || new Error('No multiplayer server is reachable.');
  }

  function sanitizeItem(item, owner) {
    if (!item || !(Number(item.setId) > 0)) return null;
    return {
      id: token(6), owner,
      setId: String(Number(item.setId)), bid: item.bid ? String(item.bid) : '',
      title: clean(item.title, 200) || 'Unknown', artist: clean(item.artist, 200), version: clean(item.version, 120),
      creator: clean(item.creator, 60), stars: Number.isFinite(Number(item.stars)) ? Number(item.stars) : null,
      length: Number(item.length) || 0, bpm: Number(item.bpm) || 0, expired: false, playedAt: 0
    };
  }

  const currentItem = state => state?.playlist.find(item => item.id === state.itemId) || null;
  const queued = state => state.playlist.filter(item => !item.expired);

  function orderQueue(state) {
    const pending = queued(state);
    if (state.queueMode === 'round-robin') {
      const owners = [], byOwner = new Map();
      for (const item of pending) { if (!byOwner.has(item.owner)) { byOwner.set(item.owner, []); owners.push(item.owner); } byOwner.get(item.owner).push(item); }
      const played = owner => state.playlist.filter(item => item.expired && item.owner === owner).length;
      owners.sort((a, b) => played(a) - played(b));
      const ordered = [];
      for (let round = 0; ordered.length < pending.length; round++) for (const owner of owners) { const item = byOwner.get(owner)[round]; if (item) ordered.push(item); }
      state.playlist = [...state.playlist.filter(item => item.expired), ...ordered];
    }
    state.itemId = queued(state)[0]?.id || state.playlist.at(-1)?.id || null;
  }

  function summarize(state) {
    const item = currentItem(state);
    const stars = queued(state).map(entry => entry.stars).filter(Number.isFinite);
    const host = state.users.find(user => user.uid === state.host);
    return {
      id: state.id, name: state.name, locked: Boolean(state.passwordHash), status: state.status, type: state.type, queueMode: state.queueMode,
      host: host ? { uid: host.uid, name: host.name } : null, users: state.users.slice(0, 16).map(user => ({ uid: user.uid, name: user.name })),
      count: state.users.length, maxPlayers: state.maxPlayers, playlistCount: queued(state).length,
      starRange: stars.length ? [Math.min(...stars), Math.max(...stars)] : null,
      item: item && { setId: item.setId, bid: item.bid, title: item.title, artist: item.artist, version: item.version, stars: item.stars, creator: item.creator }
    };
  }

  const lobby = { link: null, rooms: new Map(), connecting: null, timer: 0, retry: 0, attempts: 0, wanted: false };
  let session = null;

  function lobbyRooms() {
    const now = Date.now();
    return [...lobby.rooms.values()].filter(entry => now - entry.seen < LISTING_EXPIRY && !(entry.hostGoneAt && now - entry.hostGoneAt > HOST_GRACE)).map(entry => entry.room);
  }
  function lobbyChanged() { emit('lobby', lobbyRooms()); }

  function onLobbyMessage(topic, data) {
    if (topic === LOBBY) {
      if (data.t === 'listing' && data.room?.id) { lobby.rooms.set(data.room.id, { room: data.room, seen: Date.now(), hostGoneAt: 0 }); lobbyChanged(); }
      else if (data.t === 'closed' && data.id) { lobby.rooms.delete(data.id); lobbyChanged(); }
      return;
    }
    const match = topic.match(/\/room\/([^/]+)\/gone$/);
    const entry = match && lobby.rooms.get(match[1]);
    if (!entry || entry.room.host?.uid !== data.uid) return;
    if (entry.room.count <= 1) lobby.rooms.delete(match[1]);
    else entry.hostGoneAt = Date.now();
    lobbyChanged();
    setTimeout(lobbyChanged, HOST_GRACE + 50);
  }

  function attach(link, handler) {
    link.addEventListener('message', event => {
      const { topic, payload } = event.detail;
      if (!payload || payload.length > MAX_MESSAGE) return;
      let data;
      try { data = JSON.parse(payload); } catch { return; }
      if (data && typeof data === 'object') handler(topic, data);
    });
  }

  async function enterLobby() {
    lobby.wanted = true;
    clearTimeout(lobby.retry);
    if (lobby.link?.connected) { discover(); return; }
    lobby.connecting ||= (async () => {
      const link = await openLink(null);
      if (!lobby.wanted) { link.close(); return; }
      lobby.attempts = 0;
      attach(link, onLobbyMessage);
      link.addEventListener('close', () => {
        if (lobby.link !== link) return;
        lobby.link = null;
        emit('connection', { state: 'reconnecting' });
        reconnectLobby();
      });
      link.subscribe(LOBBY);
      link.subscribe(`${ROOT}/room/+/gone`);
      lobby.link = link;
      emit('connection', { state: 'online' });
      discover();
      clearInterval(lobby.timer);
      lobby.timer = setInterval(lobbyChanged, 5000);
    })().catch(error => { reconnectLobby(); throw error; }).finally(() => { lobby.connecting = null; });
    return lobby.connecting;
  }
  function reconnectLobby() {
    if (!lobby.wanted || session) return;
    clearTimeout(lobby.retry);
    const delay = Math.min(15000, 1000 * 2 ** Math.min(4, lobby.attempts++ || 0));
    lobby.retry = setTimeout(() => enterLobby().catch(() => emit('connection', { state: 'error' })), delay);
  }
  function discover() { lobby.link?.publish(LOBBY, JSON.stringify({ t: 'discover', from: profile.id })); }
  function leaveLobby() { lobby.wanted = false; clearTimeout(lobby.retry); clearInterval(lobby.timer); lobby.link?.close(); lobby.link = null; }
  function wake() {
    if (document.hidden) return;
    if (lobby.wanted && !session && !lobby.link?.connected && !lobby.connecting) { lobby.attempts = 0; enterLobby().catch(() => {}); }
    if (session && !session.closed && !session.link?.connected) session.lost();
  }
  document.addEventListener('visibilitychange', wake);
  addEventListener('online', wake);

  class Session {
    constructor(id) {
      this.id = id; this.state = null; this.link = null; this.closed = false; this.timers = new Map();
      this.listingTimer = 0; this.heartbeat = 0; this.joinWaiter = null; this.countdownEnd = 0;
      this.loadingSince = 0; this.chat = []; this.scores = new Map();
    }
    get me() { return profile.id; }
    get isHost() { return this.state?.host === this.me; }
    get user() { return this.state?.users.find(user => user.uid === this.me) || null; }
    async open() {
      const link = await openLink({ topic: goneTopic(this.id), payload: JSON.stringify({ uid: this.me }) });
      this.link = link;
      attach(link, (topic, data) => this.receive(topic, data));
      link.addEventListener('close', () => this.lost());
      link.subscribe(roomTopic(this.id));
      link.subscribe(goneTopic(this.id));
      link.subscribe(LOBBY);
    }
    send(data) { this.link?.publish(roomTopic(this.id), JSON.stringify({ ...data, from: this.me })); }
    async lost() {
      if (this.closed || this.reconnecting) return;
      this.reconnecting = true;
      emit('connection', { state: 'reconnecting' });
      for (let attempt = 0; attempt < 8 && !this.closed; attempt++) {
        await new Promise(resolve => setTimeout(resolve, Math.min(10000, 1000 + attempt * 2000)));
        if (this.closed) break;
        try {
          await this.open();
          if (this.isHost && this.state.users.length === 1) this.commit();
          else await this.join(this.state?.passwordHash || '');
          this.reconnecting = false;
          emit('connection', { state: 'online' });
          return;
        } catch {}
      }
      this.reconnecting = false;
      this.close('lost');
    }
    takeOver() {
      const state = this.state;
      this.startHeartbeat();
      if (this.countdownEnd) this.startCountdown(Math.max(0, this.countdownEnd - Date.now()) / 1000);
      if (state.status === 'loading') this.timers.set('load', setTimeout(() => this.beginGameplay(true), LOAD_TIMEOUT));
    }
    receive(topic, data) {
      if (this.closed) return;
      if (topic === LOBBY) { if (data.t === 'discover' && this.isHost) this.announce(); return; }
      if (topic === goneTopic(this.id)) { if (data.uid && data.uid !== this.me) this.departed(data.uid, 'left'); return; }
      const from = typeof data.from === 'string' ? data.from : '';
      switch (data.t) {
        case 'state': if (from !== this.me) this.adopt(data.state, from); break;
        case 'join': if (this.isHost && from !== this.me) this.admit(from, data); break;
        case 'deny': if (data.to === this.me) this.joinWaiter?.reject(new Error(data.reason || 'Could not join this room.')); break;
        case 'req': if (this.isHost) this.apply(from, data); break;
        case 'leave': if (from !== this.me) this.departed(from, 'left'); break;
        case 'kick': if (data.uid === this.me && from === this.state?.host) { emit('kicked'); this.close('kicked'); } break;
        case 'chat': this.addChat({ uid: from, name: clean(data.name, 15), text: clean(data.text, MAX_CHAT), at: Date.now() }); break;
        case 'score': if (data.match === this.state?.match?.id) { this.scores.set(from, { ...data, at: Date.now() }); emit('scores', this.scores); } break;
        case 'frames': if (data.match === this.state?.match?.id && Array.isArray(data.f)) emit('frames', { uid: from, frames: data.f }); break;
      }
    }
    adopt(state, from) {
      const previous = this.state;
      if (!state || state.id !== this.id || !Array.isArray(state.users) || !Array.isArray(state.playlist)) return;
      if (from !== state.host && from !== previous?.host) return;
      if (previous && state.rev <= previous.rev) return;
      this.state = state;
      this.countdownEnd = state.countdown ? Date.now() + state.countdown.remaining : 0;
      if (this.joinWaiter && state.users.some(user => user.uid === this.me)) this.joinWaiter.resolve();
      if (previous && previous.users.some(user => user.uid === this.me) && !state.users.some(user => user.uid === this.me)) { this.close('removed'); return; }
      if (previous && previous.host !== this.me && state.host === this.me) this.takeOver();
      this.changed();
    }
    changed() {
      const state = this.state, previous = this.snapshot;
      this.snapshot = clone(state);
      if (previous) {
        const before = new Set(previous.users.map(user => user.uid)), after = new Set(state.users.map(user => user.uid));
        for (const user of state.users) if (!before.has(user.uid)) emit('user-joined', user);
        for (const user of previous.users) if (!after.has(user.uid)) emit('user-left', user);
        if (previous.host !== state.host) emit('host-changed', state.users.find(user => user.uid === state.host));
        if (previous.match?.id !== state.match?.id && state.match) this.scores.clear();
      }
      emit('room', state);
    }
    async join(passwordHash) {
      const joined = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('This room is no longer available.')), JOIN_TIMEOUT);
        this.joinWaiter = { resolve: () => { clearTimeout(timer); resolve(); }, reject: error => { clearTimeout(timer); reject(error); } };
      });
      this.send({ t: 'join', name: profile.name, passwordHash });
      try { await joined; } finally { this.joinWaiter = null; }
      this.startHeartbeat();
    }
    host(state) {
      this.state = state;
      this.commit();
      this.startHeartbeat();
    }
    startHeartbeat() {
      clearInterval(this.heartbeat);
      this.heartbeat = setInterval(() => { if (this.isHost) { this.announce(); this.broadcast(); } }, LISTING_INTERVAL);
    }
    broadcast() {
      const state = clone(this.state);
      if (this.countdownEnd) state.countdown = { remaining: Math.max(0, this.countdownEnd - Date.now()) };
      this.send({ t: 'state', state });
    }
    announce() { this.link?.publish(LOBBY, JSON.stringify({ t: 'listing', room: summarize(this.state), from: this.me })); }
    commit() {
      this.state.rev++;
      this.state.countdown = this.countdownEnd ? { remaining: Math.max(0, this.countdownEnd - Date.now()) } : null;
      this.broadcast();
      clearTimeout(this.listingTimer);
      this.listingTimer = setTimeout(() => this.announce(), 250);
      this.changed();
    }
    admit(uid, data) {
      const state = this.state, existing = state.users.find(user => user.uid === uid);
      const deny = reason => this.send({ t: 'deny', to: uid, reason });
      if (!existing) {
        if (state.kicked.includes(uid)) return deny('You were kicked from this room.');
        if (state.passwordHash && data.passwordHash !== state.passwordHash) return deny('The password is incorrect.');
        if (state.maxPlayers && state.users.length >= state.maxPlayers) return deny('This room is full.');
        state.users.push({ uid, name: clean(data.name, 15) || 'Player', state: 'idle', team: this.balancedTeam(), availability: 'unknown', progress: 0 });
      } else {
        existing.name = clean(data.name, 15) || existing.name;
        if (!['idle', 'ready', 'spectating'].includes(existing.state) && !state.match?.players.includes(uid)) existing.state = 'idle';
      }
      this.commit();
    }
    balancedTeam() {
      const red = this.state.users.filter(user => user.team === 0).length, blue = this.state.users.filter(user => user.team === 1).length;
      return red <= blue ? 0 : 1;
    }
    departed(uid, reason) {
      const state = this.state;
      if (!state || !state.users.some(user => user.uid === uid)) return;
      if (state.host === uid) {
        const next = state.users.find(user => user.uid !== uid);
        if (next?.uid !== this.me) return;
        state.host = this.me;
        this.takeOver();
      }
      if (!this.isHost) return;
      state.users = state.users.filter(user => user.uid !== uid);
      if (state.match) state.match.players = state.match.players.filter(player => player !== uid);
      if (reason === 'kicked' && !state.kicked.includes(uid)) state.kicked.push(uid);
      this.settleMatch();
      this.commit();
    }
    apply(uid, data) {
      const state = this.state, user = state.users.find(entry => entry.uid === uid);
      if (!user) return;
      const host = uid === state.host;
      switch (data.a) {
        case 'ready':
          if (state.status !== 'open' || !['idle', 'ready', 'spectating'].includes(user.state)) return;
          if (data.v && user.availability !== 'available') return;
          user.state = data.v ? 'ready' : 'idle';
          if (data.v && state.autoStart && !this.countdownEnd) this.startCountdown(state.autoStart);
          if (!state.users.some(entry => entry.state === 'ready') && state.autoStart) this.stopCountdown();
          break;
        case 'spectate':
          if (state.status !== 'open') return;
          user.state = data.v ? 'spectating' : 'idle';
          break;
        case 'availability':
          user.availability = ['unknown', 'missing', 'downloading', 'importing', 'available'].includes(data.v) ? data.v : 'unknown';
          user.progress = Math.max(0, Math.min(1, Number(data.progress) || 0));
          if (user.availability !== 'available' && user.state === 'ready') user.state = 'idle';
          break;
        case 'team':
          if (state.type !== 'team-versus' || state.status !== 'open') return;
          user.team = data.v ? 1 : 0;
          break;
        case 'loaded':
          if (state.status === 'loading' && user.state === 'loading') user.state = 'loaded';
          this.checkLoaded();
          break;
        case 'finished':
          if (!state.match || !state.match.players.includes(uid) || data.match !== state.match.id) return;
          user.state = 'results';
          state.match.results[uid] = sanitizeResult(data.result, user);
          this.settleMatch();
          break;
        case 'quit':
          if (state.match?.players.includes(uid) && ['loading', 'loaded', 'playing'].includes(user.state)) {
            user.state = 'idle';
            state.match.quit.push(uid);
            this.settleMatch();
          }
          break;
        case 'idle':
          if (user.state === 'results' || (user.state === 'spectating' && state.status === 'open')) user.state = 'idle';
          break;
        case 'add': {
          if (state.queueMode === 'host-only' && !host) return;
          const item = sanitizeItem(data.item, uid);
          if (!item || queued(state).filter(entry => entry.owner === uid).length >= (host ? 50 : 3)) return;
          const before = state.itemId;
          state.playlist.push(item);
          orderQueue(state);
          if (state.itemId !== before) this.resetAvailability();
          break;
        }
        case 'edit': {
          const target = state.playlist.find(entry => entry.id === data.item?.id && !entry.expired);
          const item = sanitizeItem(data.item, uid);
          if (!target || !item || (target.owner !== uid && !host) || (state.status !== 'open' && target.id === state.itemId)) return;
          Object.assign(target, { ...item, id: target.id, owner: target.owner });
          if (target.id === state.itemId) this.resetAvailability();
          break;
        }
        case 'remove': {
          const target = state.playlist.find(entry => entry.id === data.id && !entry.expired);
          if (!target || (target.owner !== uid && !host) || target.id === state.itemId || queued(state).length <= 1) return;
          state.playlist = state.playlist.filter(entry => entry !== target);
          const before = state.itemId;
          orderQueue(state);
          if (state.itemId !== before) this.resetAvailability();
          break;
        }
        default: return;
      }
      this.commit();
    }
    resetAvailability() { for (const user of this.state.users) if (user.state === 'ready') user.state = 'idle'; }
    request(action, value, extra = {}) {
      const data = { t: 'req', a: action, v: value, ...extra };
      if (this.isHost) this.apply(this.me, data);
      else this.send(data);
    }
    startCountdown(seconds) {
      this.countdownEnd = Date.now() + seconds * 1000;
      clearTimeout(this.timers.get('countdown'));
      this.timers.set('countdown', setTimeout(() => { this.countdownEnd = 0; this.startMatch(); }, seconds * 1000));
    }
    stopCountdown() { clearTimeout(this.timers.get('countdown')); this.countdownEnd = 0; }
    startMatch() {
      const state = this.state;
      if (!this.isHost || state.status !== 'open') return;
      const item = currentItem(state);
      const players = state.users.filter(user => user.state === 'ready' && user.availability === 'available').map(user => user.uid);
      this.stopCountdown();
      if (!item || !players.length) { this.commit(); return; }
      state.status = 'loading';
      state.match = { id: token(8), itemId: item.id, players, spectators: state.users.filter(user => user.state === 'spectating').map(user => user.uid), results: {}, quit: [], type: state.type, teams: Object.fromEntries(state.users.map(user => [user.uid, user.team])) };
      for (const user of state.users) if (players.includes(user.uid)) user.state = 'loading';
      clearTimeout(this.timers.get('load'));
      this.timers.set('load', setTimeout(() => this.beginGameplay(true), LOAD_TIMEOUT));
      this.commit();
    }
    checkLoaded() {
      const state = this.state;
      if (state.status === 'loading' && state.match.players.every(uid => state.users.find(user => user.uid === uid)?.state !== 'loading')) this.beginGameplay(false);
    }
    beginGameplay(timedOut) {
      const state = this.state;
      clearTimeout(this.timers.get('load'));
      if (!this.isHost || state.status !== 'loading') return;
      for (const user of state.users) {
        if (!state.match.players.includes(user.uid)) continue;
        if (user.state === 'loaded') user.state = 'playing';
        else if (timedOut) { user.state = 'idle'; state.match.quit.push(user.uid); }
      }
      state.match.players = state.match.players.filter(uid => !state.match.quit.includes(uid));
      state.status = 'playing';
      if (!timedOut) this.settleMatch();
      else { this.settleMatch(); this.commit(); }
    }
    settleMatch() {
      const state = this.state;
      if (!state.match || state.status === 'open') return;
      if (state.status === 'loading') { this.checkLoaded(); return; }
      const active = state.users.some(user => state.match.players.includes(user.uid) && ['loading', 'loaded', 'playing'].includes(user.state));
      if (active) return;
      state.status = 'open';
      const item = currentItem(state);
      if (item) {
        item.expired = true; item.playedAt = Date.now();
        if (!queued(state).length) state.playlist.push({ ...clone(item), id: token(6), expired: false, playedAt: 0 });
      }
      orderQueue(state);
      this.resetAvailability();
      if (state.playlist.length > 60) state.playlist = state.playlist.slice(-60);
    }
    addChat(message) {
      if (!message.text) return;
      this.chat.push(message);
      if (this.chat.length > 200) this.chat.shift();
      emit('chat', message);
    }
    say(text) {
      text = clean(text, MAX_CHAT);
      if (!text) return;
      this.link?.publish(roomTopic(this.id), JSON.stringify({ t: 'chat', from: this.me, name: profile.name, text }));
    }
    close(reason) {
      if (this.closed) return;
      this.closed = true;
      clearInterval(this.heartbeat); clearTimeout(this.listingTimer);
      for (const timer of this.timers.values()) clearTimeout(timer);
      if (this.link?.connected && reason === 'leave') {
        if (this.isHost && this.state?.users.length <= 1) this.link.publish(LOBBY, JSON.stringify({ t: 'closed', id: this.id, from: this.me }));
        this.send({ t: 'leave' });
      }
      const link = this.link;
      setTimeout(() => link?.close(), 150);
      if (session === this) session = null;
      emit('closed', { reason, room: this.id });
    }
  }

  function sanitizeResult(result, user) {
    const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
    const counts = result?.counts || {};
    return {
      uid: user.uid, player: user.name, team: user.team,
      score: number(result?.score), accuracy: number(result?.accuracy), combo: number(result?.combo), maxPossibleCombo: number(result?.maxPossibleCombo),
      rank: ['SS', 'S', 'A', 'B', 'C', 'D', 'F'].includes(result?.rank) ? result.rank : 'D', fullCombo: Boolean(result?.fullCombo), failed: Boolean(result?.failed),
      counts: { great: number(counts.great), good: number(counts.good), meh: number(counts.meh), miss: number(counts.miss) },
      sliderTicks: result?.sliderTicks && { hit: number(result.sliderTicks.hit), total: number(result.sliderTicks.total) },
      sliderEnds: result?.sliderEnds && { hit: number(result.sliderEnds.hit), total: number(result.sliderEnds.total) },
      timestamp: Date.now()
    };
  }

  async function createRoom(settings, item) {
    if (session) session.close('leave');
    const id = token(8);
    const next = new Session(id);
    await next.open();
    const first = sanitizeItem(item, profile.id);
    if (!first) { next.close('leave'); throw new Error('Pick a beatmap for the room first.'); }
    const state = {
      id, rev: 0, host: profile.id, status: 'open',
      name: clean(settings.name, 100) || `${profile.name}'s room`, passwordHash: await hashPassword(id, settings.password),
      type: TYPES.includes(settings.type) ? settings.type : 'head-to-head', queueMode: QUEUES.includes(settings.queueMode) ? settings.queueMode : 'host-only',
      autoStart: AUTO_START.includes(Number(settings.autoStart)) ? Number(settings.autoStart) : 0, autoSkip: Boolean(settings.autoSkip),
      maxPlayers: settings.maxPlayers ? Math.max(2, Math.min(16, Number(settings.maxPlayers))) : null,
      users: [{ uid: profile.id, name: profile.name, state: 'idle', team: 0, availability: 'unknown', progress: 0 }],
      playlist: [first], itemId: first.id, match: null, kicked: [], countdown: null
    };
    session = next;
    leaveLobby();
    next.host(state);
    return next;
  }

  async function joinRoom(id, password) {
    if (session?.id === id) return session;
    if (session) session.close('leave');
    const next = new Session(id);
    await next.open();
    try { await next.join(await hashPassword(id, password)); }
    catch (error) { next.closed = true; next.link?.close(); throw error; }
    session = next;
    leaveLobby();
    return next;
  }

  async function changeSettings(settings) {
    const current = session;
    if (!current?.isHost) return;
    const state = current.state;
    state.name = clean(settings.name, 100) || state.name;
    if (settings.password !== undefined) state.passwordHash = await hashPassword(state.id, settings.password);
    if (TYPES.includes(settings.type)) state.type = settings.type;
    if (QUEUES.includes(settings.queueMode) && settings.queueMode !== state.queueMode) { state.queueMode = settings.queueMode; orderQueue(state); }
    if (AUTO_START.includes(Number(settings.autoStart))) { state.autoStart = Number(settings.autoStart); if (!state.autoStart) current.stopCountdown(); }
    state.autoSkip = Boolean(settings.autoSkip);
    state.maxPlayers = settings.maxPlayers ? Math.max(Math.max(2, state.users.length), Math.min(16, Number(settings.maxPlayers))) : null;
    current.commit();
  }

  const host = action => (...args) => { if (session?.isHost) action(session, ...args); };
  window.osuMultiplayer = {
    events, currentItem, summarize, TYPES, QUEUES, AUTO_START,
    get session() { return session; },
    get rooms() { return lobbyRooms(); },
    get online() { return Boolean(lobby.link?.connected || session?.link?.connected); },
    enterLobby, leaveLobby, discover, createRoom, joinRoom, changeSettings,
    leave() { session?.close('leave'); },
    setReady(value) { session?.request('ready', Boolean(value)); },
    setSpectating(value) { session?.request('spectate', Boolean(value)); },
    setTeam(team) { session?.request('team', team); },
    setAvailability(state, progress = 0) { session?.request('availability', state, { progress }); },
    addItem(item) { session?.request('add', null, { item }); },
    editItem(item) { session?.request('edit', null, { item }); },
    removeItem(id) { session?.request('remove', null, { id }); },
    loaded() { session?.request('loaded'); },
    finished(result) { session?.request('finished', null, { match: session.state?.match?.id, result }); },
    quitMatch() { session?.request('quit'); },
    backToRoom() { session?.request('idle'); },
    say(text) { session?.say(text); },
    sendScore(data) { if (session?.state?.match) session.send({ t: 'score', match: session.state.match.id, ...data }); },
    sendFrames(frames) { if (session?.state?.match && frames.length) session.send({ t: 'frames', match: session.state.match.id, f: frames }); },
    startMatch: host(current => current.startMatch()),
    abortMatch: host(current => {
      const state = current.state;
      if (state.status === 'open') return;
      clearTimeout(current.timers.get('load'));
      for (const user of state.users) if (['loading', 'loaded', 'playing'].includes(user.state)) user.state = 'idle';
      state.status = 'open';
      state.match.aborted = true;
      current.commit();
    }),
    startCountdown: host((current, seconds) => { current.startCountdown(seconds); current.commit(); }),
    stopCountdown: host(current => { current.stopCountdown(); current.commit(); }),
    transferHost: host((current, uid) => {
      if (!current.state.users.some(user => user.uid === uid) || uid === current.me) return;
      current.stopCountdown();
      clearTimeout(current.timers.get('load'));
      current.state.host = uid;
      current.commit();
    }),
    kick: host((current, uid) => {
      if (uid === current.me) return;
      current.send({ t: 'kick', uid });
      current.departed(uid, 'kicked');
    })
  };
  addEventListener('pagehide', () => { session?.close('leave'); leaveLobby(); });
  document.addEventListener('osu:profile-changed', () => {
    if (!session?.state || session.closed) return;
    const data = { name: profile.name, passwordHash: session.state.passwordHash };
    if (session.isHost) session.admit(session.me, data);
    else session.send({ t: 'join', ...data });
  });
})();
