import { showResultsOverlay } from "../../ui/results.js";
import LegacyHud from "./legacy-hud.js";

export default (function () {
  function grade(acc) {
    if (acc >= 1) return 'SS';
    if (acc >= 0.95) return 'S';
    if (acc >= 0.9) return 'A';
    if (acc >= 0.8) return 'B';
    if (acc >= 0.7) return 'C';
    return 'D';
  }

  class ScoreOverlay {
    constructor(windowfield, HPdrain, scoreMultiplier, totalDurationMs) {
      this.field = windowfield || { width: innerWidth, height: innerHeight };
      this.HPdrain = HPdrain;
      this.scoreMultiplier = scoreMultiplier;
      this.totalDurationMs = typeof totalDurationMs === 'number' && totalDurationMs > 0 ? totalDurationMs : null;
      this.introEnd = 0;
      this.time = 0;
      this.score = 0;
      this.combo = 0;
      this.maxcombo = 0;
      this.judgeTotal = 0;
      this.maxJudgeTotal = 0;
      this.HP = 1;
      this.fullcombo = true;
      this.onfail = null;
      this.judgecnt = { great: 0, good: 0, meh: 0, miss: 0 };
      this.sliderTicks = { hit: 0, total: 0 };
      this.sliderEnds = { hit: 0, total: 0 };
      this.hud = new LegacyHud(this);
      this._root = this.hud.root;
      this._root.classList.add('score-overlay-root');
      this.resize(this.field);
      if (window.osuSkin?.current) this.useSkin(window.osuSkin.current);
    }

    async useSkin(skin) {
      try { await this.hud.load(skin); this.hud.start(); }
      catch (error) { console.warn('HUD textures could not be loaded.', error); }
    }

    mount(parent) {
      (parent || document.getElementById('game-area') || document.body).appendChild(this._root);
    }

    resize(windowfield) {
      this.field = windowfield || { width: innerWidth, height: innerHeight };
      this.hud.resize(this.field);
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

    /* A slider part (head, repeat, tail = 30; tick = 10), osu!stable rules: adds flat score
     * and combo, never touches accuracy. Missing a part breaks combo unless `breaks` is false
     * (the slider tail). The slider's accuracy is judged once, at its end, through hit(). */
    part(points, time, breaks = true, tick = false) {
      if (tick) { this.sliderTicks.total++; if (points > 0) this.sliderTicks.hit++; }
      this.score += this.scoreMultiplier * points;
      const oldCombo = this.combo;
      if (points > 0) this.combo++;
      else if (breaks) {
        this.combo = 0; this.fullcombo = false;
        if (oldCombo > 20 && window.game?.sampleComboBreak) { window.game.sampleComboBreak.volume = window.game.effectVolume ?? .3; window.game.sampleComboBreak.play(); }
      }
      this.maxcombo = Math.max(this.maxcombo, this.combo);
      if (this.HP >= 0 && (points > 0 || breaks)) this.HP = Math.min(1, this.HP + this.HPincreasefor(points > 0 ? 300 : 0) * .1);
      this.hud.hit(points);
    }

    hit(result, maxresult, time, { noCombo = false } = {}) {
      if(maxresult===10){this.sliderTicks.total++;if(result>0)this.sliderTicks.hit++;}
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
      if (!noCombo) this.combo = (result > 0) ? this.combo + 1 : 0;

      if (result === 0 && !noCombo) {
        this.fullcombo = false;
        if (oldCombo > 20 && window.game?.sampleComboBreak) {
          window.game.sampleComboBreak.volume = window.game.effectVolume ?? .3;
          window.game.sampleComboBreak.play();
        }
      }
      this.maxcombo = Math.max(this.maxcombo, this.combo);
      if (this.HP >= 0) this.HP += maxresult === 10 ? this.HPincreasefor(result ? 300 : 0) * .1 : this.HPincreasefor(result);
      this.HP = Math.min(1, this.HP);
      this.hud.hit(result);
    }

    update(time) {
      if (!Number.isNaN(time)) this.time = time;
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
      let acc = this.maxJudgeTotal ? (this.judgeTotal / this.maxJudgeTotal) : 1;
      const failed = this.HP < 0 || Boolean(window.playback?.multiplayerFailed);
      let rank = failed ? "F" : grade(acc);

      const sessionInfo = window.currentGameSession || JSON.parse(sessionStorage.getItem('osu:lastSession') || '{}');

      const diffVersion = sessionInfo.diffName || (metadata && metadata.Version) || '';

      const summary = {
        resultId: crypto.randomUUID(),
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
        failed,
        counts: {
          great: this.judgecnt.great,
          good: this.judgecnt.good,
          meh: this.judgecnt.meh,
          miss: this.judgecnt.miss
        },
        errorText: errortext(hiterrors),
        hitErrors: hiterrors || [],
        sliderTicks: {...this.sliderTicks},
        sliderEnds: {...this.sliderEnds},
        maxPossibleCombo: window.playback?.maxPossibleCombo?.() || 0,
        mods: "",
        timestamp: Date.now()
      };

  try { sessionStorage.setItem('osu:lastResult', JSON.stringify(summary)); }
  catch (_) {}

      
      if (!window.osuMultiplayerMatch?.spectating) try {
        const session = JSON.parse(sessionStorage.getItem('osu:lastSession') || '{}');
        const mapId = session.mapId || summary.mapId;
        if (mapId && window.osuMapStore && typeof window.osuMapStore.getMap === 'function') {
          await (async () => {
            try {
              const map = await window.osuMapStore.getMap(mapId);
              if (map) {
                map.leaderboard = map.leaderboard || [];
                const entry = {
                  resultId: summary.resultId,
                  timestamp: summary.timestamp,
                  player: window.osuProfile?.name || 'osuPlayer1',
                  pfp: 'assets/pfp.png',
                  combo: summary.combo || 0,
                  accuracy: summary.accuracy || 0,
                  score: summary.score || 0,
                  rank: summary.rank || '',
                  counts: {...summary.counts},
                  sliderTicks: {...summary.sliderTicks},
                  sliderEnds: {...summary.sliderEnds},
                  maxPossibleCombo: summary.maxPossibleCombo || 0,
                  fullCombo: summary.fullCombo,
                  errorText: summary.errorText,
                  diffName: String(summary.diffName || session.diffName || '').trim(),
                  diffBid: (summary.diffBid || session.diffBid || null) ? String(summary.diffBid || session.diffBid) : null
                };
                map.leaderboard.push(entry);
                map.leaderboard.sort((a, b) => (b.score || 0) - (a.score || 0));
                if (map.leaderboard.length > 50) map.leaderboard.length = 50;

                if (typeof window.osuMapStore.saveMap === 'function') {
                  await window.osuMapStore.saveMap(map);
                }
              }
            } catch (e) {
              
            }
          })();
        }
      } catch (e) {
        
      }
      
      
      const match = window.osuMultiplayerMatch || null;
      match?.finished(summary);
      await showResultsOverlay(summary, { onRetry: retryCallback, onQuit: quitCallback, multiplayer: match });
    }

    destroy() {
      this.hud.destroy();
    }
  }

  return ScoreOverlay;
})();

