(() => {
  const mp = window.osuMultiplayer, profile = window.osuProfile;
  if (!mp) return;
  const SCORE_INTERVAL = 500, FRAME_INTERVAL = 200, SPECTATE_DELAY = 1500, FRAME_WAIT = 10000;
  let active = null;

  const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; };
  const formatNumber = value => Math.round(Number(value) || 0).toLocaleString();

  const board = el('aside', 'mpGameBoard');
  board.setAttribute('aria-label', 'Multiplayer leaderboard');
  board.hidden = true;
  const teamBar = el('div', 'mpTeamScore');
  teamBar.hidden = true;
  teamBar.innerHTML = '<span class="red"></span><div class="mpTeamBars"><i class="red"></i><i class="blue"></i></div><span class="blue"></span>';
  const waiting = el('div', 'mpWaiting', 'Waiting for other players…');
  waiting.hidden = true;
  const failedNotice = el('div', 'mpFailedNotice');
  failedNotice.setAttribute('role', 'status');
  failedNotice.hidden = true;
  const spectatingLabel = el('div', 'mpSpectatingLabel');
  spectatingLabel.hidden = true;
  document.body.append(board, teamBar, waiting, spectatingLabel, failedNotice);
  let failedTimer = 0;
  document.addEventListener('osu:multiplayer-failed', () => {
    if (!active) return;
    failedNotice.replaceChildren(el('strong', '', active.spectating ? `${active.spectating.name} failed` : 'Failed'), el('span', '', active.spectating ? 'they can keep playing' : 'you can keep playing'));
    failedNotice.hidden = false;
    failedNotice.getAnimations().forEach(animation => animation.cancel());
    failedNotice.animate([{ opacity: 0, translate: '-50% -8px' }, { opacity: 1, translate: '-50% 0' }], { duration: 300, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    clearTimeout(failedTimer);
    failedTimer = setTimeout(() => failedNotice.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600 }).finished.then(() => { failedNotice.hidden = true; }), 3500);
    renderBoard();
  });

  function liveScore() {
    const overlay = window.playback?.scoreOverlay;
    if (!overlay) return null;
    return { score: Math.round(overlay.score || 0), combo: overlay.combo || 0, accuracy: overlay.maxJudgeTotal ? overlay.judgeTotal / overlay.maxJudgeTotal * 100 : 100, failed: Boolean(window.playback?.multiplayerFailed) };
  }

  function standings() {
    const state = mp.session?.state, match = state?.match;
    if (!match || !active || match.id !== active.matchId) return [];
    const scores = mp.session.scores;
    return active.players.map(uid => {
      const user = state.users.find(entry => entry.uid === uid);
      const final = match.results[uid];
      const live = uid === profile.id ? liveScore() : scores.get(uid);
      const source = final || live || {};
      return {
        uid, name: user?.name || active.names[uid] || 'Player', team: match.teams?.[uid] ?? 0,
        score: Number(source.score) || 0, combo: Number(source.combo) || 0, accuracy: Number(source.accuracy) || 100, failed: Boolean(source.failed),
        quit: match.quit?.includes(uid) || (!user && !final), self: uid === profile.id
      };
    }).sort((a, b) => b.score - a.score);
  }

  function renderBoard() {
    if (!active || !document.body.classList.contains('gaming')) { board.hidden = true; teamBar.hidden = true; return; }
    const list = standings();
    board.hidden = list.length < 2;
    const teams = active.type === 'team-versus';
    board.classList.toggle('teams', teams);
    for (const node of [...board.children]) if (!list.some(entry => entry.uid === node.dataset.uid)) node.remove();
    list.forEach((entry, index) => {
      let row = board.querySelector(`[data-uid="${CSS.escape(entry.uid)}"]`);
      if (!row) {
        row = el('div', 'mpBoardRow');
        row.dataset.uid = entry.uid;
        row.innerHTML = '<span class="mpBoardRank"></span><img class="mpBoardAvatar" src="assets/pfp.png" alt=""><div class="mpBoardText"><span class="mpBoardName"></span><span class="mpBoardScore"></span><span class="mpBoardDetails"><span class="mpBoardFailed">FAILED</span><span class="mpBoardAccuracy"></span><span class="mpBoardCombo"></span></span></div>';
        board.append(row);
      }
      row.classList.toggle('self', entry.self);
      row.classList.toggle('quit', entry.quit);
      row.classList.toggle('failed', entry.failed && !entry.quit);
      row.dataset.team = teams ? (entry.team ? 'blue' : 'red') : '';
      row.querySelector('.mpBoardRank').textContent = entry.quit ? '-' : '#' + (index + 1);
      row.querySelector('.mpBoardName').textContent = entry.name;
      row.querySelector('.mpBoardScore').textContent = formatNumber(entry.score);
      row.querySelector('.mpBoardAccuracy').textContent = entry.accuracy.toFixed(2) + '%';
      row.querySelector('.mpBoardCombo').textContent = entry.combo + 'x';
      row.style.order = index;
    });
    teamBar.hidden = !teams;
    if (teams) {
      const totals = [0, 0];
      for (const entry of list) totals[entry.team ? 1 : 0] += entry.score;
      const all = totals[0] + totals[1] || 1;
      teamBar.querySelector('span.red').textContent = formatNumber(totals[0]);
      teamBar.querySelector('span.blue').textContent = formatNumber(totals[1]);
      teamBar.querySelector('i.red').style.width = (totals[0] / all * 100) + '%';
      teamBar.querySelector('i.blue').style.width = (totals[1] / all * 100) + '%';
      teamBar.classList.toggle('redLeads', totals[0] > totals[1]);
      teamBar.classList.toggle('blueLeads', totals[1] > totals[0]);
    }
  }

  function results() {
    const state = mp.session?.state, match = state?.match;
    if (!match || !active || match.id !== active.matchId) return [];
    return Object.values(match.results).map(result => ({ ...result, pfp: 'assets/pfp.png', self: result.uid === profile.id }));
  }
  function teams() {
    if (active?.type !== 'team-versus') return null;
    const totals = { red: 0, blue: 0 };
    for (const entry of results()) totals[entry.team ? 'blue' : 'red'] += entry.score;
    return totals;
  }

  let resultListener = null, lastSpectated = null;
  const matchApi = {
    get spectating() { return active?.spectating || null; },
    finished(summary) {
      if (!active || active.finished) return;
      active.finished = true;
      if (!active.spectating) mp.finished(summary);
    },
    results,
    teams,
    onResults(callback) { resultListener = callback; },
    offResults() { resultListener = null; }
  };

  function findLocal(item) {
    const map = window.osuLibrary?.maps.get(String(item.setId));
    const diff = map?.difficulties.find(entry => item.bid ? String(entry.bid) === String(item.bid) : entry.name === item.version);
    return map && diff ? { map, diff } : null;
  }

  function spectateTarget(state) {
    const players = state.match.players;
    return players.includes(state.host) ? state.host : players[0];
  }

  const recorder = { frames: [], last: null };
  function record() {
    const playback = window.playback, game = window.game;
    if (!active || active.spectating || active.finished || !playback?.started || playback.ended) return;
    const t = Math.round(playback.osu.audio.getPosition() * 1000);
    const keys = (game.K1down || game.M1down || game.T1down ? 1 : 0) | (game.K2down || game.M2down || game.T2down ? 2 : 0);
    const last = recorder.last;
    if (last && last[3] === keys && t - last[0] < 16) return;
    const frame = [t, Math.round(game.mouseX * 10) / 10, Math.round(game.mouseY * 10) / 10, keys];
    recorder.frames.push(frame);
    recorder.last = frame;
  }
  function flushFrames() {
    if (!active || active.spectating || !recorder.frames.length) return;
    const watchers = mp.session?.state?.match?.spectators?.length;
    const frames = recorder.frames.splice(0);
    if (watchers) mp.sendFrames(frames);
  }

  function begin(state, spectating) {
    const match = state.match, item = state.playlist.find(entry => entry.id === match.itemId);
    const local = item && findLocal(item);
    if (!local) {
      if (!spectating) mp.quitMatch();
      window.osuToast?.(spectating ? 'Download this beatmap to spectate the match.' : 'You need to download this beatmap before you can play it.', true);
      return;
    }
    let release = null;
    const target = spectating ? spectateTarget(state) : null;
    const names = Object.fromEntries(state.users.map(user => [user.uid, user.name]));
    active = {
      matchId: match.id, players: [...match.players], type: match.type, finished: false, started: false, names,
      spectating: target ? { uid: target, name: names[target] || 'Player' } : null,
      replay: target ? { frames: [], seekTo() { const last = this.frames.at(-1); return last ? Math.max(0, last[0] - SPECTATE_DELAY) : null; } } : null,
      gate: new Promise(resolve => { release = resolve; }), release: value => release?.(value)
    };
    recorder.frames.length = 0;
    recorder.last = null;
    window.osuMultiplayerMatch = matchApi;
    window.osuMultiplayerScreen.hide();
    window.osuFx?.play('select/confirm-selection');
    void window.osuApp.play(local.map, local.diff, {
      replay: active.replay,
      multiplayer: {
        autoSkip: state.autoSkip !== false,
        ready: () => {
          if (active.spectating) {
            spectatingLabel.textContent = `Spectating ${active.spectating.name}`;
            spectatingLabel.hidden = false;
          } else {
            window.game.onInputFrame = record;
            mp.loaded();
          }
          waiting.hidden = false;
          waiting.textContent = active.spectating ? `Waiting for ${active.spectating.name} to start…` : 'Waiting for other players…';
          if (active.started) startSpectating();
          return active.gate.then(value => { waiting.hidden = true; return value; });
        },
        exit: async () => {
          const state = mp.session?.state, me = mp.session?.user;
          if (me && ['loading', 'loaded', 'playing'].includes(me.state)) mp.quitMatch();
          else if (me?.state === 'results') mp.backToRoom();
          finish();
          if (window.osuMultiplayerScreen.visible) window.osuMultiplayerScreen.show();
          return state;
        }
      }
    });
  }

  function startSpectating() {
    const current = active;
    if (!current?.spectating || current.watching) return;
    current.watching = true;
    const deadline = performance.now() + FRAME_WAIT;
    const poll = () => {
      if (active !== current) return;
      if (current.replay.frames.length || performance.now() > deadline) current.release(true);
      else setTimeout(poll, 100);
    };
    poll();
  }

  function finish() {
    clearInterval(timer);
    clearInterval(frameTimer);
    timer = frameTimer = 0;
    if (window.game) window.game.onInputFrame = null;
    spectatingLabel.hidden = true;
    failedNotice.hidden = true;
    active?.release(false);
    active = null;
    waiting.hidden = true;
    window.osuMultiplayerMatch = null;
    resultListener = null;
    renderBoard();
  }

  let timer = 0, frameTimer = 0;
  function tick() {
    if (!active) return;
    const playing = window.osuApp?.phase === 'playing' && !active.finished && !active.spectating;
    if (playing) { const score = liveScore(); if (score) mp.sendScore(score); }
    renderBoard();
  }

  mp.events.addEventListener('room', event => {
    const state = event.detail, match = state.match, me = state.users.find(user => user.uid === profile.id);
    if (!me) return;
    if (!active && state.status === 'loading' && match?.players.includes(profile.id) && me.state === 'loading' && window.osuApp?.phase === 'menu') begin(state, false);
    if (!active && ['loading', 'playing'].includes(state.status) && match?.spectators?.includes(profile.id) && me.state === 'spectating' && match.id !== lastSpectated && window.osuApp?.phase === 'menu') { lastSpectated = match.id; begin(state, true); }
    if (!active || match?.id !== active.matchId) {
      if (active && (!match || match.aborted)) abort();
      return;
    }
    if (match.aborted) { abort(); return; }
    if (state.status === 'playing' && !active.started) {
      active.started = true;
      if (active.spectating) startSpectating();
      else {
        active.release(true);
        frameTimer = setInterval(flushFrames, FRAME_INTERVAL);
      }
      if (!timer) timer = setInterval(tick, SCORE_INTERVAL);
    }
    if (!active.spectating && !match.players.includes(profile.id) && !active.finished) { abort(); return; }
    resultListener?.(results());
    renderBoard();
  });
  mp.events.addEventListener('scores', renderBoard);
  mp.events.addEventListener('frames', event => {
    if (!active?.spectating || event.detail.uid !== active.spectating.uid) return;
    const frames = active.replay.frames, last = frames.at(-1)?.[0] ?? -Infinity;
    for (const frame of event.detail.frames) if (Array.isArray(frame) && frame.length === 4 && frame.every(Number.isFinite) && frame[0] >= last) frames.push(frame);
  });

  function abort() {
    if (!active) return;
    const wasActive = active;
    finish();
    if (window.osuApp?.busy && !wasActive.finished) {
      window.osuToast?.('The match was aborted.', true);
      void window.osuApp.quit();
    }
  }

  window.osuMultiplayerGame = {
    abandon() {
      if (!active) return;
      finish();
      if (window.osuApp?.busy) void window.osuApp.quit();
    }
  };
})();
