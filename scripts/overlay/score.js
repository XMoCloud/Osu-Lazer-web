define([], function () {
  // ----- One-time font + CSS ------------------------------------------------
  (function ensureStyle() {
    if (document.getElementById('score-overlay-style')) return;
    const css = `
@font-face {
  font-family: 'QuicksandVar';
  src: url('fonts/Quicksand-VariableFont_wght.ttf') format('truetype');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
.score-overlay-root {
  position: absolute; inset: 0 0 auto 0; /* top layer */
  z-index: 10000;
  pointer-events: none;
  font-family: 'QuicksandVar', system-ui, sans-serif;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0,0,0,.6);
}
.score-overlay-wrap {
  position: absolute; left: 50%; top: 14px; transform: translateX(-50%);
  display: flex; align-items: baseline; gap: 28px;
  pointer-events: none;
}
.score-chip {
  display: inline-flex; align-items: baseline; gap: 6px;
  padding: 4px 10px;
  background: rgba(20,20,20,.35);
  border: 1px solid rgba(255,255,255,.12);
  border-radius: 10px;
  backdrop-filter: blur(2px);
}
.score-chip .label {
  font-weight: 600; font-size: 12px; opacity: .8;
}
.score-chip .value {
  font-weight: 700; letter-spacing: .5px;
}
.score-chip.score .value { font-size: 20px; }      /* center: larger */
.score-chip.acc   .value { font-size: 16px; }
.score-chip.combo .value { font-size: 16px; }

/* HP bar across very top */
.hpbar {
  position: absolute; left: 0; right: 0; top: 0;
  height: 6px;
  background: rgba(255,255,255,.25); /* track */
}
.hpbar-fill {
  position: absolute; left: 0; top: 0; bottom: 0;
  width: 0%;
  background: #ffffff;  /* white fill */
  transition: width .12s linear; /* subtle smoothing */
}
`;
    const style = document.createElement('style');
    style.id = 'score-overlay-style';
    style.textContent = css;
    document.head.appendChild(style);
  })();

  // ----- Helpers & shared logic --------------------------------------------
  function addPlayHistory(summary) {
    if (!window.playHistory1000) window.playHistory1000 = [];
    window.playHistory1000.push(summary);
    if (window.playHistory1000.length > 1000) window.playHistory1000.shift();
    if (window.localforage) {
      localforage.setItem("playhistory1000", window.playHistory1000, function (err) {
        if (err) console.error("Error saving play history");
      });
    }
  }
  function grade(acc) {
    if (acc >= 1) return 'SS';
    if (acc >= 0.95) return 'S';
    if (acc >= 0.9) return 'A';
    if (acc >= 0.8) return 'B';
    if (acc >= 0.7) return 'C';
    return 'D';
  }

  class LazyNumber {
    constructor(value = 0) {
      this.value = value;
      this.target = value;
      this.lasttime = -1000000;
    }
    static get lag() { return 200; }
    update(time) {
      this.value += (this.target - this.value) * (1 - Math.exp((this.lasttime - time) / LazyNumber.lag));
      this.lasttime = time;
    }
    set(time, value) {
      this.update(time);
      this.target = value;
    }
    valueAt(time) {
      this.update(time);
      return this.value;
    }
  }

  // ----- DOM Score Overlay ---------------------------------------
  class ScoreOverlay {
    /**
     * @param {{width:number,height:number}} windowfield
     * @param {number} HPdrain
     * @param {number} scoreMultiplier
     */
    constructor(windowfield, HPdrain, scoreMultiplier) {
      this.field = windowfield || { width: innerWidth, height: innerHeight };
      this.HPdrain = HPdrain;
      this.scoreMultiplier = scoreMultiplier;
      this.scaleMul = this.field.height / 800;

      this.charspacing = 2; // kept for API parity (unused in DOM)

      // state (kept identical to original)
      this.score = 0;
      this.combo = 0;
      this.maxcombo = 0;
      this.judgeTotal = 0;
      this.maxJudgeTotal = 0;
      this.HP = 1;
      this.fullcombo = true;
      this.onfail = null;
      this.judgecnt = { great: 0, good: 0, meh: 0, miss: 0 };

      this.score4display = new LazyNumber(this.score);
      this.combo4display = new LazyNumber(this.combo);
      this.accuracy4display = new LazyNumber(1);
      this.HP4display = new LazyNumber(this.HP);

      // Root (not added to document yet; use mount())
      this._root = document.createElement('div');
      this._root.className = 'score-overlay-root';

      // HP bar (top)
      this._hp = document.createElement('div');
      this._hp.className = 'hpbar';
      this._hpFill = document.createElement('div');
      this._hpFill.className = 'hpbar-fill';
      this._hp.appendChild(this._hpFill);
      this._root.appendChild(this._hp);

      // Row of chips centered at top
      this._row = document.createElement('div');
      this._row.className = 'score-overlay-wrap';

      // Accuracy chip
      this._accChip = document.createElement('div');
      this._accChip.className = 'score-chip acc';
      this._accLabel = document.createElement('span');
      this._accLabel.className = 'label';
      this._accLabel.textContent = 'ACC';
      this._accVal = document.createElement('span');
      this._accVal.className = 'value';
      this._accVal.textContent = '100.00%';
      this._accChip.appendChild(this._accLabel);
      this._accChip.appendChild(this._accVal);

      // Score chip (bigger)
      this._scoreChip = document.createElement('div');
      this._scoreChip.className = 'score-chip score';
      this._scoreLabel = document.createElement('span');
      this._scoreLabel.className = 'label';
      this._scoreLabel.textContent = 'SCORE';
      this._scoreVal = document.createElement('span');
      this._scoreVal.className = 'value';
      this._scoreVal.textContent = '000000';
      this._scoreChip.appendChild(this._scoreLabel);
      this._scoreChip.appendChild(this._scoreVal);

      // Combo chip
      this._comboChip = document.createElement('div');
      this._comboChip.className = 'score-chip combo';
      this._comboLabel = document.createElement('span');
      this._comboLabel.className = 'label';
      this._comboLabel.textContent = 'COMBO';
      this._comboVal = document.createElement('span');
      this._comboVal.className = 'value';
      this._comboVal.textContent = '0x';
      this._comboChip.appendChild(this._comboLabel);
      this._comboChip.appendChild(this._comboVal);

      this._row.appendChild(this._accChip);
      this._row.appendChild(this._scoreChip);
      this._row.appendChild(this._comboChip);
      this._root.appendChild(this._row);

      // default mounting and position
      this.resize(this.field);
    }

    // Allow playback to attach inside #game-area
    mount(parent) {
      const host = parent || document.getElementById('game-area') || document.body;
      const cs = getComputedStyle(host);
      if (cs.position === 'static') host.style.position = 'relative';
      host.appendChild(this._root);
    }

    // ---------- API parity methods ----------
    resize(windowfield) {
      this.field = windowfield || { width: innerWidth, height: innerHeight };
      this.scaleMul = this.field.height / 800;

      // Place the row at the top center (CSS handles centering)
      // Nothing else needed; elements are positioned absolutely w.r.t. host.

      // Make HP bar full width
      // HP fill will be updated in update()
      this._hp.style.width = this.field.width + 'px';
    }

    HPincreasefor(result) {
      switch (result) {
        case 0:   return -0.02 * this.HPdrain;
        case 50:  return  0.01 * (4   - this.HPdrain);
        case 100: return  0.01 * (8   - this.HPdrain);
        case 300: return  0.01 * (10.2- this.HPdrain);
        default:  return 0;
      }
    }

    hit(result, maxresult, time) {
      if (maxresult === 300) {
        if (result === 300) this.judgecnt.great++;
        if (result === 100) this.judgecnt.good++;
        if (result === 50)  this.judgecnt.meh++;
        if (result === 0)   this.judgecnt.miss++;
      }
      this.judgeTotal += result;
      this.maxJudgeTotal += maxresult;

      this.score += this.scoreMultiplier * result * (1 + this.combo / 25);

      const oldCombo = this.combo;
      this.combo = (result > 0) ? this.combo + 1 : 0;

      if (result === 0) {
        this.fullcombo = false;
        if (oldCombo > 20 && window.game?.sampleComboBreak) {
          window.game.sampleComboBreak.volume = (window.game.masterVolume || 1) * (window.game.effectVolume || 1);
          window.game.sampleComboBreak.play();
        }
      }
      this.maxcombo = Math.max(this.maxcombo, this.combo);
      if (this.HP >= 0) this.HP += this.HPincreasefor(result);
      this.HP = Math.min(1, this.HP);

      this.score4display.set(time, this.score);
      this.combo4display.set(time, this.combo);
      this.accuracy4display.set(time, this.maxJudgeTotal ? (this.judgeTotal / this.maxJudgeTotal) : 1);
      this.HP4display.set(time, Math.max(0, this.HP));
    }

    // Kept for API compatibility (no-ops in DOM version)
    newSpriteArray() { return []; }
    setSpriteArrayText() {}
    setSpriteArrayPos() {}

    update(time) {
      if (Number.isNaN(time)) {
        console.error("score overlay update with time = NaN");
        return;
      }

      // Update displayed numbers with easing
      const scoreDisp = Math.round(this.score4display.valueAt(time)).toString().padStart(6, '0');
      const comboDisp = Math.round(this.combo4display.valueAt(time)).toString() + 'x';
      const accDisp   = (this.accuracy4display.valueAt(time) * 100).toFixed(2) + '%';

      this._scoreVal.textContent = scoreDisp;
      this._comboVal.textContent = comboDisp;
      this._accVal.textContent   = accDisp;

      // HP bar width (0..1 -> 0..100%)
      const hpRatio = Math.max(0, Math.min(1, this.HP4display.valueAt(time)));
      this._hpFill.style.width = (hpRatio * 100).toFixed(2) + '%';
    }

    async showSummary(metadata, hiterrors, retryCallback, quitCallback) {
      function errortext(a) {
        if (!a || !a.length) return '';
        let sum = 0; for (let i = 0; i < a.length; ++i) sum += a[i];
        let avg = sum / a.length;
        let sumsqerr = 0; for (let i = 0; i < a.length; ++i) sumsqerr += (a[i] - avg) ** 2;
        let stdev = Math.sqrt(sumsqerr / a.length);
        let sgnavg = avg.toFixed(0);
        if (sgnavg[0] !== '-') sgnavg = '+' + sgnavg;
        return sgnavg + " +/- " + stdev.toFixed(0) + "ms";
      }
      function modstext(game) {
        if (!game) return "";
        let l = [];
        if (game.easy) l.push("EZ");
        if (game.daycore) l.push("DC");
        if (game.hidden) l.push("HD");
        if (game.hardrock) l.push("HR");
        if (game.nightcore) l.push("NC");
        if (game.relax) l.push("RL");
        if (game.autopilot) l.push("AP");
        if (game.autoplay) l.push("AT");
        return l.length === 0 ? "" : l.join('+');
      }

      let acc = this.maxJudgeTotal ? (this.judgeTotal / this.maxJudgeTotal) : 1;
      let rank = this.HP < 0 ? "F" : grade(acc);

      const sessionInfo = window.currentGameSession || JSON.parse(sessionStorage.getItem('osu:lastSession') || '{}');

      const diffVersion = sessionInfo.diffName || (metadata && metadata.Version) || '';

      const summary = {
        mapId: sessionInfo.mapId || null,
        diffName: diffVersion ? String(diffVersion).trim() : '',
  diffBid: sessionInfo.diffBid ? String(sessionInfo.diffBid) : null,
        title: (metadata && metadata.Title) || sessionInfo.title || 'Unknown',
        artist: (metadata && metadata.Artist) || sessionInfo.artist || '',
        mapper: (metadata && metadata.Creator) || sessionInfo.creator || '',
        score: Math.round(this.score),
        accuracy: parseFloat((acc * 100).toFixed(2)),
        rank,
        combo: this.maxcombo,
        fullCombo: Boolean(this.fullcombo),
        counts: {
          great: this.judgecnt.great,
          good: this.judgecnt.good,
          meh: this.judgecnt.meh,
          miss: this.judgecnt.miss
        },
        errorText: errortext(hiterrors),
        hitErrors: hiterrors || [],
        mods: modstext(window.game),
        timestamp: Date.now()
      };

      try { sessionStorage.setItem('osu:lastResult', JSON.stringify(summary)); }
      catch (err) { console.warn('Unable to persist score summary', err); }

      // Persist leaderboard entry (local) - MUST complete before navigation
      console.log('[ScoreOverlay] Starting leaderboard save process...');
      try {
        const session = JSON.parse(sessionStorage.getItem('osu:lastSession') || '{}');
        const mapId = session.mapId || summary.mapId;
        console.log('[ScoreOverlay] Session data:', session);
        console.log('[ScoreOverlay] Map ID:', mapId);
        console.log('[ScoreOverlay] Summary:', summary);
        
        if (mapId && window.osuMapStore && typeof window.osuMapStore.getMap === 'function') {
          console.log('[ScoreOverlay] MapStore available, fetching map...');
          // Wait for the save to complete before navigating away
          await (async () => {
            try {
              const map = await window.osuMapStore.getMap(mapId);
              console.log('[ScoreOverlay] Retrieved map:', map);
              
              if (map) {
                map.leaderboard = map.leaderboard || [];
                const entry = {
                  timestamp: Date.now(),
                  player: 'osuPlayer1',
                  pfp: 'sprites/pfp.png',
                  combo: summary.combo || 0,
                  accuracy: summary.accuracy || 0,
                  score: summary.score || 0,
                  rank: summary.rank || '',
                  diffName: String(summary.diffName || session.diffName || '').trim(),
                  diffBid: (summary.diffBid || session.diffBid || null) ? String(summary.diffBid || session.diffBid) : null
                };
                console.log('[ScoreOverlay] Adding leaderboard entry:', entry);
                map.leaderboard.push(entry);
                map.leaderboard.sort((a, b) => (b.score || 0) - (a.score || 0));
                if (map.leaderboard.length > 50) map.leaderboard.length = 50;
                console.log('[ScoreOverlay] Leaderboard now has', map.leaderboard.length, 'entries');
                
                if (typeof window.osuMapStore.saveMap === 'function') {
                  console.log('[ScoreOverlay] Saving map to IndexedDB...');
                  await window.osuMapStore.saveMap(map);
                  console.log('[ScoreOverlay] Map saved successfully!');
                } else {
                  console.warn('[ScoreOverlay] saveMap function not available');
                }
              } else {
                console.warn('[ScoreOverlay] Map not found in database for ID:', mapId);
              }
            } catch (e) {
              console.error('[ScoreOverlay] Failed to persist leaderboard entry:', e);
            }
          })();
        } else {
          console.warn('[ScoreOverlay] Cannot save - mapId:', mapId, 'mapStore:', !!window.osuMapStore);
        }
      } catch (e) {
        console.error('[ScoreOverlay] Error while saving leaderboard entry:', e);
      }

      console.log('[ScoreOverlay] Leaderboard save complete, navigating to results...');
      
      if (typeof quitCallback === 'function') {
        try { quitCallback(); } catch (e) { console.warn(e); }
      }
      // navigate to grade screen
      window.location.href = 'gradetest.html';
    }

    destroy() {
      if (this._root && this._root.parentNode) this._root.parentNode.removeChild(this._root);
      this._root = null;
      this._hp = this._hpFill = null;
      this._row = null;
      this._accChip = this._accLabel = this._accVal = null;
      this._scoreChip = this._scoreLabel = this._scoreVal = null;
      this._comboChip = this._comboLabel = this._comboVal = null;
    }
  }

  return ScoreOverlay;
});
