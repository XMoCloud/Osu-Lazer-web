export default (function () {
  const TRACKING_LOCK_IN = 100;
  const TOUCH_ACTIONS = ['T1down', 'T2down'];
  const MOVE_EVENT = 'onpointerrawupdate' in globalThis ? 'pointerrawupdate' : 'mousemove';
  let playback;

  function safeNowMs(pb) {
    try {
      return pb?.osu?.audio?.getPosition ? Math.floor(pb.osu.audio.getPosition() * 1000) : null;
    } catch (e) {
      return null;
    }
  }

  const playing = pb => pb.audioReady && pb.started && !pb.game.paused && !pb.ended && !pb.failed;

  function checkClickdown(time) {
    if (!playback || !playing(playback)) return;
    const now = time ?? safeNowMs(playback);
    if (now == null) return;

    const click = { x: playback.game.mouseX, y: playback.game.mouseY, time: now };
    let hit = playback.upcomingHits.find(inUpcoming(click));

    if (!hit && playback.game.mouse) {
      const predicted = playback.game.mouse(time == null ? Date.now() : playback.game.mouseTime);
      predicted.time = click.time;
      hit = playback.upcomingHits.find(inUpcoming_grace(predicted));
    }

    if (hit && (hit.type === "circle" || hit.type === "slider")) {
      const diff = Math.abs(click.time - hit.time);
      let points = 50;
      if (diff < playback.GoodTime) points = 100;
      if (diff < playback.GreatTime) points = 300;
      playback.hitSuccess(hit, points, click.time);
    }
  }

  function inUpcoming(click) {
    return (hit) => {
      const dx = click.x - hit.x;
      const dy = click.y - hit.y;
      const radiusSq = playback.circleRadius * playback.circleRadius;
      return (hit.type === 'circle' || hit.type === 'slider') && hit.score < 0 && dx * dx + dy * dy < radiusSq && Math.abs(click.time - hit.time) < playback.MehTime;
    };
  }

  function inUpcoming_grace(predicted) {
    return (hit) => {
      const dx = predicted.x - hit.x;
      const dy = predicted.y - hit.y;
      const r = predicted.r + playback.circleRadius;
      return (hit.type === 'circle' || hit.type === 'slider') && hit.score < 0 && dx * dx + dy * dy < r * r && Math.abs(predicted.time - hit.time) < playback.MehTime;
    };
  }

  function updateDownState(pb) {
    const game = pb.game;
    game.down = game.K1down || game.K2down || game.M1down || game.M2down || game.T1down || game.T2down;
    game.onInputFrame?.();
  }

  const toPlayfield = (x, y) => ({ x: ((x - gfx.xoffset) / gfx.width) * 512, y: ((y - gfx.yoffset) / gfx.height) * 384 });

  function updateMousePosition(e, pb, movehistory) {
    if(globalThis.document?.pointerLockElement && !pb.game.paused && pb.started){
      const sensitivity=pb.game.cursorSensitivity||1;
      if(e.type===MOVE_EVENT){
        pb.game.mouseX=Math.max(0,Math.min(512,pb.game.mouseX+(e.movementX||0)*sensitivity*512/gfx.width));
        pb.game.mouseY=Math.max(0,Math.min(384,pb.game.mouseY+(e.movementY||0)*sensitivity*384/gfx.height));
      }
    }else{
      const point = toPlayfield(e.clientX, e.clientY);
      pb.game.mouseX = point.x;
      pb.game.mouseY = point.y;
    }
    movehistory.unshift({ x: pb.game.mouseX, y: pb.game.mouseY, t: Date.now() });
    if (movehistory.length > 10) movehistory.pop();
    pb.game.onInputFrame?.();
  }

  function replayInput(pb, movehistory) {
    const game = pb.game, replay = game.replay;
    let cursor = 0, primed = false;
    game.updatePlayerActions = time => {
      const frames = replay.frames, now = time - (pb.offset || 0);
      if (!primed) {
        primed = true;
        while (cursor < frames.length && frames[cursor][0] < now - 50) cursor++;
        if (cursor > 0) { const [, x, y, keys] = frames[cursor - 1]; game.mouseX = x; game.mouseY = y; game.K1down = Boolean(keys & 1); game.K2down = Boolean(keys & 2); updateDownState(pb); }
      }
      while (cursor < frames.length && frames[cursor][0] <= now) {
        const [t, x, y, keys] = frames[cursor++];
        game.mouseX = x; game.mouseY = y; game.mouseTime = Date.now();
        movehistory.unshift({ x, y, t: game.mouseTime });
        if (movehistory.length > 10) movehistory.pop();
        const k1 = Boolean(keys & 1), k2 = Boolean(keys & 2), pressed = (k1 && !game.K1down) || (k2 && !game.K2down);
        game.K1down = k1; game.K2down = k2;
        updateDownState(pb);
        if (pressed) checkClickdown(t);
      }
    };
  }

  const playerActions = function (pb) {
    playback = pb;
    pb.game.K1down = pb.game.K2down = pb.game.M1down = pb.game.M2down = pb.game.T1down = pb.game.T2down = pb.game.down = false;

    pb.auto = {
      currentObject: null,
      curid: 0,
      lastx: pb.game.mouseX,
      lasty: pb.game.mouseY,
      lasttime: 0,
    };

    const movehistory = [{ x: 256, y: 192, t: Date.now() }];
    if (pb.game.replay) replayInput(pb, movehistory);

    pb.game.mouse = function (t) {
      const m = movehistory;
      let i = 0;
      while (i < m.length - 1 && m[0].t - m[i].t < 40 && t - m[i].t < 100) i++;

      const velocity = i === 0 || m[0].t === m[i].t
        ? { x: 0, y: 0 }
        : { x: (m[0].x - m[i].x) / (m[0].t - m[i].t), y: (m[0].y - m[i].y) / (m[0].t - m[i].t) };

      const dt = Math.min(t - m[0].t + window.currentFrameInterval, 40);
      return {
        x: m[0].x + velocity.x * dt,
        y: m[0].y + velocity.y * dt,
        r: Math.hypot(velocity.x, velocity.y) * Math.max(t - m[0].t, window.currentFrameInterval),
      };
    };

    let lastTouch = -Infinity;
    const fromTouch = e => e.sourceCapabilities?.firesTouchEvents || performance.now() - lastTouch < 1000;

    const mousemoveCallback = (e) => {
      if (pb.autopilot || (e.pointerType && e.pointerType !== 'mouse') || fromTouch(e)) return;
      updateMousePosition(e, pb, movehistory);
    };

    const mousedownCallback = (e) => {
      if (!playing(pb) || fromTouch(e)) return;
      updateMousePosition(e, pb, movehistory);
      if (e.button === 0) {
        if (pb.game.M1down) return;
        pb.game.M1down = true;
      } else if (e.button === 2) {
        if (pb.game.M2down) return;
        pb.game.M2down = true;
      } else return;

      e.preventDefault();
      e.stopPropagation();
      updateDownState(pb);
      checkClickdown();
    };

    const mouseupCallback = (e) => {
      if (fromTouch(e)) return;
      updateMousePosition(e, pb, movehistory);
      if (e.button === 0) pb.game.M1down = false;
      else if (e.button === 2) pb.game.M2down = false;
      else return;

      e.preventDefault();
      e.stopPropagation();
      updateDownState(pb);
    };

    const touches = new Map();
    let tracking = null;
    const taps = !pb.relax;

    function judgeableAt(point) {
      const now = safeNowMs(pb);
      return now != null && pb.upcomingHits.some(inUpcoming({ ...point, time: now }));
    }
    function release(touch) {
      if (!touch.action) return;
      pb.game[touch.action] = false;
      touch.action = null;
      updateDownState(pb);
    }
    function track(touch) {
      if (touch.direct || !tracking || (!tracking.direct && tracking.travelled < TRACKING_LOCK_IN)) { tracking = touch; return; }
      release(tracking);
    }
    function moveTo(touch, e) {
      if (touch !== tracking || pb.autopilot) return;
      updateMousePosition(e, pb, movehistory);
    }
    const isTouch = e => e.pointerType === 'touch' || e.pointerType === 'pen';
    const onControl = e => e.target.closest?.('button, a, input, .holdForMenu');

    const touchdownCallback = (e) => {
      if (!isTouch(e)) return;
      lastTouch = performance.now();
      if (!playing(pb) || onControl(e)) return;
      e.preventDefault();
      const tracked = [...touches.values()];
      const action = tracked.some(t => t.action === 'T1down') ? 'T2down' : 'T1down';
      const pressing = taps && tracked.every(t => t.action !== action);
      const touch = { action: pressing ? action : null, direct: judgeableAt(toPlayfield(e.clientX, e.clientY)), travelled: 0, x: e.clientX, y: e.clientY };
      track(touch);
      touches.set(e.pointerId, touch);
      moveTo(touch, e);
      if (!pressing) return;
      pb.game[action] = true;
      updateDownState(pb);
      checkClickdown();
    };

    const touchmoveCallback = (e) => {
      const touch = touches.get(e.pointerId);
      if (!touch) return;
      lastTouch = performance.now();
      touch.travelled += Math.hypot(e.clientX - touch.x, e.clientY - touch.y);
      touch.x = e.clientX; touch.y = e.clientY;
      moveTo(touch, e);
    };

    const touchupCallback = (e) => {
      const touch = touches.get(e.pointerId);
      if (!touch) return;
      lastTouch = performance.now();
      release(touch);
      if (tracking === touch) tracking = null;
      touches.delete(e.pointerId);
    };

    const releaseTouches = () => {
      for (const touch of touches.values()) release(touch);
      touches.clear();
      tracking = null;
      for (const action of TOUCH_ACTIONS) pb.game[action] = false;
      updateDownState(pb);
    };

    const pauseKeydownCallback = (e) => {
      const isEsc = e.key === "Escape" || e.code === "Escape" || e.keyCode === 27;
      if (!isEsc) return;
      if (e.repeat || !pb.audioReady || pb.ended || pb.failed) return;
      e.preventDefault();
      e.stopPropagation();
      pb.game.paused ? pb.resume() : pb.pause();
    };

    const keydownCallback = (e) => {
      if (!playing(pb)) return;
      if (pb.game.K1code ? e.code === pb.game.K1code : e.keyCode === pb.game.K1keycode) {
        if (pb.game.K1down) return;
        pb.game.K1down = true;
      } else if (pb.game.K2code ? e.code === pb.game.K2code : e.keyCode === pb.game.K2keycode) {
        if (pb.game.K2down) return;
        pb.game.K2down = true;
      } else return;

      e.preventDefault();
      e.stopPropagation();
      updateDownState(pb);
      checkClickdown();
    };

    const keyupCallback = (e) => {
      if (pb.game.K1code ? e.code === pb.game.K1code : e.keyCode === pb.game.K1keycode) pb.game.K1down = false;
      else if (pb.game.K2code ? e.code === pb.game.K2code : e.keyCode === pb.game.K2keycode) pb.game.K2down = false;
      else return;

      e.preventDefault();
      e.stopPropagation();
      updateDownState(pb);
    };

    const win = pb.game.window;
    const listeners = [];
    const listen = (type, callback, options) => { win.addEventListener(type, callback, options); listeners.push([type, callback, options]); };

    if (!pb.autoplay && !pb.game.replay) {
      listen(MOVE_EVENT, mousemoveCallback);
      listen("pointerdown", touchdownCallback, { passive: false });
      listen("pointermove", touchmoveCallback);
      listen("pointerup", touchupCallback);
      listen("pointercancel", touchupCallback);
      listen("blur", releaseTouches);
      if (!pb.relax) {
        listen("keydown", keydownCallback);
        listen("keyup", keyupCallback);
        listen("keydown", pauseKeydownCallback);

        if (pb.game.allowMouseButton) {
          listen("mousedown", mousedownCallback);
          listen("mouseup", mouseupCallback);
        }
      }
    }

    if (pb.game.replay) {
      listen("keydown", pauseKeydownCallback);
      pb.game.releaseTouches = () => {};
      pb.game.cleanupPlayerActions = function () {
        for (const [type, callback, options] of listeners) win.removeEventListener(type, callback, options);
        listeners.length = 0;
        pb.game.updatePlayerActions = () => {};
      };
      return;
    }
    pb.game.releaseTouches = releaseTouches;
    pb.game.cleanupPlayerActions = function () {
      for (const [type, callback, options] of listeners) win.removeEventListener(type, callback, options);
      listeners.length = 0;
      releaseTouches();
    };
  };

  return playerActions;
})();
