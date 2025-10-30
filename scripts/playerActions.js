define([], function () {
  // --- safe helpers ---------------------------------------------------------
  function safeNowMs(playback) {
    try {
      if (
        playback &&
        playback.osu &&
        playback.osu.audio &&
        typeof playback.osu.audio.getPosition === "function"
      ) {
        return Math.floor(playback.osu.audio.getPosition() * 1000);
      }
    } catch (e) {}
    return null; // audio not ready
  }

  var checkClickdown = function checkClickdown() {
    // Use global window.playback if local isn't visible here
    var pb = window.playback || playback;
    if (!pb) return;

    var now = safeNowMs(pb);
    if (now == null) return; // audio not ready yet

    var upcoming = pb.upcomingHits;
    var click = {
      x: pb.game.mouseX,
      y: pb.game.mouseY,
      time: now,
    };

    var hit = upcoming.find(inUpcoming(click));
    if (!hit && game.mouse) {
      // if not hit with traditional (lagged) cursor position,
      // try predicted position with more tolerance
      var res = game.mouse(new Date().getTime());
      res.time = click.time;
      hit = upcoming.find(inUpcoming_grace(res));
    }
    if (hit) {
      if (hit.type == "circle" || hit.type == "slider") {
        var points = 50;
        var diff = click.time - hit.time;
        if (Math.abs(diff) < playback.GoodTime) points = 100;
        if (Math.abs(diff) < playback.GreatTime) points = 300;
        playback.hitSuccess(hit, points, click.time);
      }
    }
  };

  var inUpcoming = function (click) {
    return function (hit) {
      var dx = click.x - hit.x;
      var dy = click.y - hit.y;
      return (
        hit.score < 0 &&
        dx * dx + dy * dy < playback.circleRadius * playback.circleRadius &&
        Math.abs(click.time - hit.time) < playback.MehTime
      );
    };
  };

  var inUpcoming_grace = function (predict) {
    return function (hit) {
      var dx = predict.x - hit.x;
      var dy = predict.y - hit.y;
      var r = predict.r + playback.circleRadius;
      var result =
        hit.score < 0 &&
        dx * dx + dy * dy < r * r &&
        Math.abs(predict.time - hit.time) < playback.MehTime;
      if (result) console.log("grace hit");
      return result;
    };
  };

  var playerActions = function (pb) {
    // expose to closures
    playback = pb;

    pb.auto = {
      currentObject: null,
      curid: 0,
      lastx: pb.game.mouseX,
      lasty: pb.game.mouseY,
      lasttime: 0,
    };

    if (pb.autoplay) {
      pb.game.updatePlayerActions = autoMod;
    } else if (pb.relax) {
      pb.game.updatePlayerActions = relaxMod;
    } else if (pb.autopilot) {
      pb.game.updatePlayerActions = autopilotMod;
    }

    function relaxMod(time) {
      pb.game.down = true;
      var cur = pb.hits[pb.auto.curid];
      if (!cur) return;
      var finalTime = cur.judgements[cur.judgements.length - 1].finalTime;
      if (cur.score < 0) {
        if (time >= finalTime) {
          pb.auto.curid++;
        } else if (cur.time <= time) {
          checkClickdown();
        }
      } else {
        pb.auto.curid++;
      }
    }

    function autopilotMod(time) {
      var spinRadius = 60;
      var cur = pb.hits[pb.auto.curid];
      if (!cur) return;
      var finalTime = cur.judgements[cur.judgements.length - 1].finalTime;
      var finalScore = cur.judgements[cur.judgements.length - 1].points;

      if (finalScore < 0) {
        if (time >= finalTime) {
          pb.auto.curid++;
          pb.auto.lasttime = finalTime;
          pb.auto.lastx = pb.game.mouseX;
          pb.auto.lasty = pb.game.mouseY;
        } else if (cur.type != "circle" && time > cur.time) {
          if (cur.type == "slider") {
            pb.game.mouseX = cur.ball.x || cur.x;
            pb.game.mouseY = cur.ball.y || cur.y;
          } else {
            var currentAngle = Math.atan2(pb.game.mouseY - cur.y, pb.game.mouseX - cur.x);
            currentAngle += 0.8;
            pb.game.mouseY = cur.y + spinRadius * Math.sin(currentAngle);
            pb.game.mouseX = cur.x + spinRadius * Math.cos(currentAngle);
          }
        } else {
          var targX = cur.x;
          var targY = cur.y;
          if (cur.type == "spinner") targY -= spinRadius;
          var t =
            (time - pb.auto.lasttime) / Math.max(0, cur.time - pb.auto.lasttime);
          t = Math.max(0, Math.min(1, t));
          t = 0.5 - Math.sin((Math.pow(1 - t, 3) - 0.5) * Math.PI) / 2; // easing
          pb.game.mouseX = t * targX + (1 - t) * pb.auto.lastx;
          pb.game.mouseY = t * targY + (1 - t) * pb.auto.lasty;
        }
      } else {
        pb.auto.curid++;
        pb.auto.lasttime = time;
        pb.auto.lastx = pb.game.mouseX;
        pb.auto.lasty = pb.game.mouseY;
      }
    }

    function autoMod(time) {
      var spinRadius = 60;
      var cur = pb.auto.currentObject;
      // auto move cursor
      if (pb.game.down && cur) {
        if (cur.type == "circle" || time > cur.endTime) {
          pb.game.down = false;
          pb.auto.currentObject = null;
          pb.auto.lasttime = time;
          pb.auto.lastx = pb.game.mouseX;
          pb.auto.lasty = pb.game.mouseY;
        } else if (cur.type == "slider") {
          pb.game.mouseX = cur.ball.x || cur.x;
          pb.game.mouseY = cur.ball.y || cur.y;
        } else {
          var currentAngle = Math.atan2(pb.game.mouseY - cur.y, pb.game.mouseX - cur.x);
          currentAngle += 0.8;
          pb.game.mouseY = cur.y + spinRadius * Math.sin(currentAngle);
          pb.game.mouseX = cur.x + spinRadius * Math.cos(currentAngle);
        }
      }
      cur = pb.auto.currentObject;
      while (pb.auto.curid < pb.hits.length && pb.hits[pb.auto.curid].time < time) {
        if (pb.hits[pb.auto.curid].score < 0) {
          pb.game.mouseX = pb.hits[pb.auto.curid].x;
          pb.game.mouseY = pb.hits[pb.auto.curid].y;
          if (pb.hits[pb.auto.curid].type == "spinner") pb.game.mouseY -= spinRadius;
          pb.game.down = true;
          checkClickdown();
        }
        ++pb.auto.curid;
      }
      if (!cur && pb.auto.curid < pb.hits.length) {
        cur = pb.hits[pb.auto.curid];
        pb.auto.currentObject = cur;
      }
      if (!cur || cur.time > time + pb.approachTime) {
        pb.auto.lasttime = time;
        return;
      }
      if (!pb.game.down) {
        var targX = cur.x;
        var targY = cur.y;
        if (cur.type == "spinner") targY -= spinRadius;
        var t = (time - pb.auto.lasttime) / (cur.time - pb.auto.lasttime);
        t = Math.max(0, Math.min(1, t));
        t = 0.5 - Math.sin((Math.pow(1 - t, 1.5) - 0.5) * Math.PI) / 2; // easing
        pb.game.mouseX = t * targX + (1 - t) * pb.auto.lastx;
        pb.game.mouseY = t * targY + (1 - t) * pb.auto.lasty;

        var diff = time - cur.time;
        if (diff > -8) {
          pb.game.down = true;
          checkClickdown();
        }
      }
    }

    var movehistory = [{ x: 512 / 2, y: 384 / 2, t: new Date().getTime() }];

    pb.game.mouse = function (t) {
      // realtime mouse position prediction algorithm
      var m = movehistory;
      var i = 0;
      while (i < m.length - 1 && m[0].t - m[i].t < 40 && t - m[i].t < 100) i += 1;
      var velocity =
        i == 0
          ? { x: 0, y: 0 }
          : { x: (m[0].x - m[i].x) / (m[0].t - m[i].t), y: (m[0].y - m[i].y) / (m[0].t - m[i].t) };
      var dt = Math.min(t - m[0].t + window.currentFrameInterval, 40);
      return {
        x: m[0].x + velocity.x * dt,
        y: m[0].y + velocity.y * dt,
        r: Math.hypot(velocity.x, velocity.y) * Math.max(t - m[0].t, window.currentFrameInterval),
      };
    };

    var mousemoveCallback = function (e) {
      if (pb.autopilot) return;
      pb.game.mouseX = ((e.clientX - gfx.xoffset) / gfx.width) * 512;
      pb.game.mouseY = ((e.clientY - gfx.yoffset) / gfx.height) * 384;
      movehistory.unshift({ x: pb.game.mouseX, y: pb.game.mouseY, t: new Date().getTime() });
      if (movehistory.length > 10) movehistory.pop();
    };
    var mousedownCallback = function (e) {
      mousemoveCallback(e);
      if (e.button == 0) {
        if (pb.game.M1down) return;
        pb.game.M1down = true;
      } else if (e.button == 2) {
        if (pb.game.M2down) return;
        pb.game.M2down = true;
      } else return;
      e.preventDefault();
      e.stopPropagation();
      pb.game.down = pb.game.K1down || pb.game.K2down || pb.game.M1down || pb.game.M2down;
      checkClickdown();
    };
    var mouseupCallback = function (e) {
      mousemoveCallback(e);
      if (e.button == 0) pb.game.M1down = false;
      else if (e.button == 2) pb.game.M2down = false;
      else return;
      e.preventDefault();
      e.stopPropagation();
      pb.game.down = pb.game.K1down || pb.game.K2down || pb.game.M1down || pb.game.M2down;
    };
    var touchmoveCallback = function (e) {
      if (!e.touches || !e.touches[0]) return;
      var touch = e.touches[0];
      pb.game.mouseX = ((touch.clientX - gfx.xoffset) / gfx.width) * 512;
      pb.game.mouseY = ((touch.clientY - gfx.yoffset) / gfx.height) * 384;
      movehistory.unshift({ x: pb.game.mouseX, y: pb.game.mouseY, t: new Date().getTime() });
      if (movehistory.length > 10) movehistory.pop();
    };
    var touchstartCallback = function (e) {
      touchmoveCallback(e);
      if (pb.game.M1down) return;
      pb.game.M1down = true;
      if (!pb.game.paused && !pb.ended) e.preventDefault();
      pb.game.down = pb.game.K1down || pb.game.K2down || pb.game.M1down || pb.game.M2down;
      checkClickdown();
    };
    var touchendCallback = function (e) {
      touchmoveCallback(e);
      pb.game.M1down = false;
      if (!pb.game.paused && !pb.ended) e.preventDefault();
      pb.game.down = pb.game.K1down || pb.game.K2down || pb.game.M1down || pb.game.M2down;
    };

    // NEW: Esc pause/resume
    var pauseKeydownCallback = function (e) {
      var code = e.key || e.code || e.keyCode;
      var isEsc = code === "Escape" || code === 27 || code === "Esc";
      if (!isEsc) return;
      e.preventDefault();
      e.stopPropagation();
      if (!pb.game.paused) pb.pause();
      else pb.resume();
    };

    var keydownCallback = function (e) {
      if (e.keyCode == pb.game.K1keycode) {
        if (pb.game.K1down) return;
        pb.game.K1down = true;
      } else if (e.keyCode == pb.game.K2keycode) {
        if (pb.game.K2down) return;
        pb.game.K2down = true;
      } else {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      pb.game.down = pb.game.K1down || pb.game.K2down || pb.game.M1down || pb.game.M2down;
      checkClickdown();
    };
    var keyupCallback = function (e) {
      if (e.keyCode == pb.game.K1keycode) pb.game.K1down = false;
      else if (e.keyCode == pb.game.K2keycode) pb.game.K2down = false;
      else return;
      e.preventDefault();
      e.stopPropagation();
      pb.game.down = pb.game.K1down || pb.game.K2down || pb.game.M1down || pb.game.M2down;
    };

    // set eventlisteners
    if (!pb.autoplay) {
      pb.game.window.addEventListener("mousemove", mousemoveCallback);
      if (!pb.relax) {
        if (pb.game.allowMouseButton) {
          pb.game.window.addEventListener("mousedown", mousedownCallback);
          pb.game.window.addEventListener("mouseup", mouseupCallback);
          if ("ontouchstart" in window) {
            pb.game.window.addEventListener("touchstart", touchstartCallback);
            pb.game.window.addEventListener("touchend", touchendCallback);
          }
        }
        pb.game.window.addEventListener("keydown", keydownCallback);
        pb.game.window.addEventListener("keyup", keyupCallback);
        pb.game.window.addEventListener("keydown", pauseKeydownCallback); // <— Esc
        if ("ontouchstart" in window) {
          pb.game.window.addEventListener("touchmove", touchmoveCallback);
        }
      }
    }

    pb.game.cleanupPlayerActions = function () {
      pb.game.window.removeEventListener("mousemove", mousemoveCallback);
      pb.game.window.removeEventListener("mousedown", mousedownCallback);
      pb.game.window.removeEventListener("mouseup", mouseupCallback);
      pb.game.window.removeEventListener("keydown", keydownCallback);
      pb.game.window.removeEventListener("keyup", keyupCallback);
      pb.game.window.removeEventListener("keydown", pauseKeydownCallback); // <— Esc
      pb.game.window.removeEventListener("touchmove", touchmoveCallback);
      pb.game.window.removeEventListener("touchstart", touchstartCallback);
      pb.game.window.removeEventListener("touchend", touchendCallback);
    };
  };

  // Polyfill: Array.prototype.find
  if (!Array.prototype.find) {
    Object.defineProperty(Array.prototype, "find", {
      value: function (predicate) {
        if (this == null) throw new TypeError('"this" is null or not defined');
        var o = Object(this), len = o.length >>> 0;
        if (typeof predicate !== "function") throw new TypeError("predicate must be a function");
        var thisArg = arguments[1], k = 0;
        while (k < len) {
          var kValue = o[k];
          if (predicate.call(thisArg, kValue, k, o)) return kValue;
          k++;
        }
        return undefined;
      },
      configurable: true,
      writable: true,
    });
  }
  return playerActions;
});
