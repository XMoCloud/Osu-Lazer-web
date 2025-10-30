/*
* class: ScoreOverlay (extends PIXI.Container)
* responsible for calculating & displaying combo, score, HP, accuracy...
* 
* Construct params
*   gamefield: {width, height} in real pixels
*
* properties
*   tint: 24-bit integer color of display
*   
*/

define([], function () {
    function addPlayHistory(summary) {
        if (!window.playHistory1000) {
            window.playHistory1000 = [];
        }
        window.playHistory1000.push(summary);
        if (window.playHistory1000.length > 1000)
            window.playHistory1000.shift();
        // save history
        if (window.localforage) {
            localforage.setItem("playhistory1000", window.playHistory1000, function (err, val) {
                if (err) {
                    console.error("Error saving play history");
                }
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
            this.lasttime = -1000000; // playback can start before time=0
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

    class ScoreOverlay extends PIXI.Container {
        constructor(windowfield, HPdrain, scoreMultiplier) {
            super();
            this.field = windowfield;
            this.HPdrain = HPdrain;
            this.scaleMul = windowfield.height / 800;
            this.scoreMultiplier = scoreMultiplier;

            // spacing between numeric digit sprites (pixels at scale 1)
            this.charspacing = 2;

            this.score = 0; // already multiplied by scoreMultiplier
            this.combo = 0;
            this.maxcombo = 0;
            this.judgeTotal = 0;
            this.maxJudgeTotal = 0;
            this.HP = 1;
            this.fullcombo = true;
            // accuracy = judgeTotal / maxJudgeTotal
            this.onfail = null;
            this.judgecnt = {
                great: 0,
                good: 0,
                meh: 0,
                miss: 0,
            };

            this.score4display = new LazyNumber(this.score);
            this.combo4display = new LazyNumber(this.combo);
            this.accuracy4display = new LazyNumber(1);
            this.HP4display = new LazyNumber(this.HP);

            // Utility to create sprite arrays
            this.scoreDigits = this.newSpriteArray(10, 0.4, 0xddffff); // 9999999999
            this.comboDigits = this.newSpriteArray(6, 0.2, 0xddffff);   // 99999x
            this.accuracyDigits = this.newSpriteArray(7, 0.2, 0xddffff); // 100.00%
            this.HPbar = this.newSpriteArray(3, 0.5);
            this.HPbar[0].texture = Skin["hpbarleft.png"];
            this.HPbar[1].texture = Skin["hpbarright.png"];
            this.HPbar[2].texture = Skin["hpbarmid.png"];
            this.HPbar[0].anchor.x = 1;
            this.HPbar[0].scale.x = this.field.width / 500;
            this.HPbar[1].scale.x = this.field.width / 500;
            this.HPbar[0].y = -7 * this.scaleMul;
            this.HPbar[1].y = -7 * this.scaleMul;
            this.HPbar[2].y = -7 * this.scaleMul;
        }

        newSpriteArray(len, scaleMul = 1, tint = 0xffffff) {
            let a = new Array(len);
            for (let i = 0; i < len; ++i) {
                a[i] = new PIXI.Sprite();
                a[i].scale.x = a[i].scale.y = this.scaleMul * scaleMul;
                a[i].anchor.set(0, 0);
                a[i].alpha = 1;
                a[i].tint = tint;
                this.addChild(a[i]);
            }
            return a;
        }

        resize(windowfield) {
            this.field = windowfield;
            this.scaleMul = windowfield.height / 800;
            const f = (arr, mul) => {
                arr.forEach(sprite => { sprite.scale.x = sprite.scale.y = mul; });
            };
            f(this.scoreDigits, this.scaleMul * 0.4);
            f(this.comboDigits, this.scaleMul * 0.2);
            f(this.accuracyDigits, this.scaleMul * 0.2);
            f(this.HPbar, this.scaleMul * 0.5);
            this.HPbar[0].scale.x = this.field.width / 500;
            this.HPbar[1].scale.x = this.field.width / 500;
            this.HPbar[0].y = -7 * this.scaleMul;
            this.HPbar[1].y = -7 * this.scaleMul;
            this.HPbar[2].y = -7 * this.scaleMul;
        }

        HPincreasefor(result) {
            switch (result) {
                case 0:
                    return -0.02 * this.HPdrain;
                case 50:
                    return 0.01 * (4 - this.HPdrain);
                case 100:
                    return 0.01 * (8 - this.HPdrain);
                case 300:
                    return 0.01 * (10.2 - this.HPdrain);
                default:
                    return 0;
            }
        }

        hit(result, maxresult, time) {
            if (maxresult === 300) {
                if (result === 300) this.judgecnt.great++;
                if (result === 100) this.judgecnt.good++;
                if (result === 50) this.judgecnt.meh++;
                if (result === 0) this.judgecnt.miss++;
            }
            this.judgeTotal += result;
            this.maxJudgeTotal += maxresult;
            this.score += this.scoreMultiplier * result * (1 + this.combo / 25);
            let oldCombo = this.combo;
            this.combo = (result > 0) ? this.combo + 1 : 0;
            if (result === 0) {
                this.fullcombo = false;
                if (oldCombo > 20) {
                    window.game.sampleComboBreak.volume = window.game.masterVolume * window.game.effectVolume;
                    window.game.sampleComboBreak.play();
                }
            }
            this.maxcombo = Math.max(this.maxcombo, this.combo);
            if (this.HP >= 0) this.HP += this.HPincreasefor(result);
            this.HP = Math.min(1, this.HP);

            this.score4display.set(time, this.score);
            this.combo4display.set(time, this.combo);
            this.accuracy4display.set(time, this.judgeTotal / this.maxJudgeTotal);
            this.HP4display.set(time, Math.max(0, this.HP));
        }

        setSpriteArrayText(arr, str) {
            let width = 0;
            if (str.length > arr.length)
                console.error("displaying string failed");
            for (let i = 0; i < str.length; ++i) {
                let ch = str[i] === "%" ? "percent" : str[i];
                let textname = "score-" + ch + ".png";
                if (Skin && Skin[textname] && Skin[textname].width) {
                    arr[i].texture = Skin[textname];
                    arr[i].knownwidth = arr[i].scale.x * (Skin[textname].width + this.charspacing);
                    arr[i].visible = true;
                    width += arr[i].knownwidth;
                } else {
                    // Missing texture: hide this digit and allocate fallback width
                    arr[i].texture = PIXI.Texture.EMPTY;
                    arr[i].knownwidth = arr[i].scale.x * (16 + this.charspacing);
                    arr[i].visible = false;
                    width += arr[i].knownwidth;
                }
            }
            for (let i = str.length; i < arr.length; ++i) {
                arr[i].visible = false;
            }
            arr.width = width;
            arr.useLength = str.length;
        }

        setSpriteArrayPos(arr, x, y) {
            let curx = x;
            if (arr.useLength > 0) {
                for (let i = 0; i < arr.useLength; ++i) {
                    arr[i].x = curx + arr[i].scale.x * this.charspacing / 2;
                    arr[i].y = y;
                    curx += arr[i].knownwidth;
                }
            } else {
                throw "wtf!";
            }
        }

        update(time) {
            if (Number.isNaN(time)) {
                console.error("score overlay update with time = NaN");
                return;
            }
            let HPpos = this.HP4display.valueAt(time) * this.field.width;
            this.HPbar[0].x = HPpos;
            this.HPbar[1].x = HPpos;
            this.HPbar[2].x = HPpos;
            this.setSpriteArrayText(this.scoreDigits, Math.round(this.score4display.valueAt(time)).toString().padStart(6, '0'));
            this.setSpriteArrayText(this.comboDigits, Math.round(this.combo4display.valueAt(time)).toString() + "x");
            this.setSpriteArrayText(this.accuracyDigits, (this.accuracy4display.valueAt(time) * 100).toFixed(2) + "%");

            let basex = this.field.width * 0.5;
            let basey = this.field.height * 0.017;
            let unit = Math.min(this.field.width / 640, this.field.height / 480);
            this.setSpriteArrayPos(this.scoreDigits, basex - this.scoreDigits.width / 2, basey);
            this.setSpriteArrayPos(this.accuracyDigits, basex - this.scoreDigits.width / 2 - this.accuracyDigits.width - 16 * unit, basey + 3 * unit);
            this.setSpriteArrayPos(this.comboDigits, basex + this.scoreDigits.width / 2 + 16 * unit, basey + 3 * unit);
        }

        showSummary(metadata, hiterrors, retryCallback, quitCallback) {
            function errortext(a) {
                if (!a || !a.length) return '';
                let sum = 0;
                for (let i = 0; i < a.length; ++i)
                    sum += a[i];
                let avg = sum / a.length;
                let sumsqerr = 0;
                for (let i = 0; i < a.length; ++i)
                    sumsqerr += (a[i] - avg) ** 2;
                let stdev = Math.sqrt(sumsqerr / a.length);
                let sgnavg = avg.toFixed(0);
                if (sgnavg[0] !== '-')
                    sgnavg = '+' + sgnavg;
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
            let acc = this.judgeTotal / this.maxJudgeTotal;
            let rank = this.HP < 0 ? "F" : (acc >= 1 ? 'SS'
                : acc >= 0.95 ? 'S'
                : acc >= 0.9 ? 'A'
                : acc >= 0.8 ? 'B'
                : acc >= 0.7 ? 'C' : 'D');

            const sessionInfo = window.currentGameSession || JSON.parse(sessionStorage.getItem('osu:lastSession') || '{}');

            const summary = {
                mapId: sessionInfo.mapId || null,
                diffName: sessionInfo.diffName || metadata.Version || '',
                diffBid: sessionInfo.diffBid || null,
                title: metadata.Title || sessionInfo.title || 'Unknown',
                artist: metadata.Artist || sessionInfo.artist || '',
                mapper: metadata.Creator || sessionInfo.creator || '',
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

            try {
                sessionStorage.setItem('osu:lastResult', JSON.stringify(summary));
            } catch (err) {
                console.warn('Unable to persist score summary', err);
            }

                // Persist leaderboard entry into the map store (local IndexedDB)
                try {
                    const session = JSON.parse(sessionStorage.getItem('osu:lastSession') || '{}');
                    const mapId = session.mapId || summary.mapId;
                    if (mapId && window.osuMapStore && typeof window.osuMapStore.getMap === 'function') {
                        (async () => {
                            try {
                                const map = await window.osuMapStore.getMap(mapId);
                                if (map) {
                                    map.leaderboard = map.leaderboard || [];
                                    // Create entry
                                    const entry = {
                                        timestamp: Date.now(),
                                        player: 'osuPlayer1',
                                        pfp: 'assets/pfp.png',
                                        combo: summary.combo || 0,
                                        accuracy: summary.accuracy || 0,
                                        score: summary.score || 0,
                                        rank: summary.rank || '',
                                        diffName: summary.diffName || session.diffName || '',
                                        diffBid: session.diffBid || null
                                    };
                                    map.leaderboard.push(entry);
                                    // sort descending by score
                                    map.leaderboard.sort((a, b) => (b.score || 0) - (a.score || 0));
                                    // keep top 50
                                    if (map.leaderboard.length > 50) map.leaderboard.length = 50;
                                    if (typeof window.osuMapStore.saveMap === 'function') {
                                        await window.osuMapStore.saveMap(map);
                                    }
                                }
                            } catch (e) {
                                console.warn('Failed to persist leaderboard entry', e);
                            }
                        })();
                    }
                } catch (e) {
                    console.warn('Error while saving leaderboard entry', e);
                }

            if (typeof quitCallback === 'function') {
                try { quitCallback(); } catch (e) { console.warn(e); }
            }

            window.location.href = 'gradetest.html';
        }        // Optionally override destroy if you need to clean up custom properties
        destroy(options) {
            super.destroy(options);
        }
    }

    return ScoreOverlay;
});





