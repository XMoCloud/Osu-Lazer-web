/*
* playback.js — progress overlay removed; slider/tick alpha deterministic
*/
define(
  ["osu", "playerActions", "SliderMesh", "overlay/score", "overlay/loading", "overlay/break"],
  function (Osu, setPlayerActions, SliderMesh, ScoreOverlay, LoadingMenu, BreakOverlay) {

    function clamp01(a) { return Math.min(1, Math.max(0, a)); }
    function colorLerp(rgb1, rgb2, t) {
      let r = (1 - t) * ((rgb1 >> 16) / 255) + t * ((rgb2 >> 16) / 255);
      let g = (1 - t) * (((rgb1 >> 8) & 255) / 255) + t * (((rgb2 >> 8) & 255) / 255);
      let b = (1 - t) * ((rgb1 & 255) / 255) + t * ((rgb2 & 255) / 255);
      return (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
    }
    function repeatclamp(a) { a %= 2; return a > 1 ? 2 - a : a; }

    function Playback(game, osu, track) {
      var self = this;
      window.playback = this;

      self.game = game;
      self.osu = osu;
      self.track = track;

      self.background = null;
      self.bgObjectUrl = null;
      self.started = false;
      self.upcomingHits = [];

      // copy hitobjects
      self.hits = [];
      _.each(self.track.hitObjects, function (o) { self.hits.push(Object.assign({}, o)); });

      self.offset = 0;
      self.currentHitIndex = 0;
      self.ended = false;

      // mods
      self.autoplay = game.autoplay;
      self.autopilot = game.autopilot;
      self.relax = game.relax;
      self.modhidden = game.hidden;
      self.playbackRate = 1.0;
      if (self.game.nightcore) self.playbackRate *= 1.5;
      if (self.game.daycore) self.playbackRate *= 0.75;
      self.hideNumbers = game.hideNumbers;
      self.hideGreat = game.hideGreat;

      self.approachScale = 3;
      self.audioReady = false;
      self.endTime = self.hits[self.hits.length - 1].endTime + 1500;
      this.wait = Math.max(0, 1500 - this.hits[0].time);

      self.osu.onready = function () {
        self.loadingMenu.hide();
        self.audioReady = true;
        if (self.onload) self.onload();
        self.start();
      };
      self.load = function () { self.osu.load_mp3(self.track); };

      var gfx = (window.gfx = {}); // game field area
      self.gamefield = new PIXI.Container();

      self.calcSize = function () {
        gfx.width = game.window.innerWidth;
        gfx.height = game.window.innerHeight;
        if (gfx.width / 512 > gfx.height / 384) gfx.width = (gfx.height / 384) * 512;
        else gfx.height = (gfx.width / 512) * 384;
        gfx.width *= 0.8;
        gfx.height *= 0.8;
        gfx.xoffset = (game.window.innerWidth - gfx.width) / 2;
        gfx.yoffset = (game.window.innerHeight - gfx.height) / 2;
        self.gamefield.x = gfx.xoffset;
        self.gamefield.y = gfx.yoffset;
        self.gamefield.scale.set(gfx.width / 512);
      };
      self.calcSize();

      game.mouseX = 512 / 2;
      game.mouseY = 384 / 2;

      self.loadingMenu   = new LoadingMenu({ width: game.window.innerWidth, height: game.window.innerHeight }, track);
      self.breakOverlay  = new BreakOverlay({ width: game.window.innerWidth, height: game.window.innerHeight });

      window.onresize = function () {
        window.app.renderer.resize(window.innerWidth, window.innerHeight);
        if (self.audioReady) self.pause();
        self.calcSize();
        self.scoreOverlay.resize({ width: window.innerWidth, height: window.innerHeight });
        self.loadingMenu.resize({ width: window.innerWidth, height: window.innerHeight });
        self.breakOverlay.resize({ width: window.innerWidth, height: window.innerHeight });

        if (self.background && self.background.texture) {
          self.background.x = window.innerWidth / 2;
          self.background.y = window.innerHeight / 2;
          self.background.scale.set(
            Math.max(window.innerWidth / self.background.texture.width, window.innerHeight / self.background.texture.height)
          );
        }

        SliderMesh.prototype.resetTransform({
          dx: (2 * gfx.width) / window.innerWidth / 512,
          ox: -1 + (2 * gfx.xoffset) / window.innerWidth,
          dy: (-2 * gfx.height) / window.innerHeight / 384,
          oy: 1 - (2 * gfx.yoffset) / window.innerHeight,
        });
      };

      var blurCallback = function () { if (self.audioReady) self.pause(); };
      window.addEventListener("blur", blurCallback);

      // difficulties (with mod adjustments)
      this.OD = track.difficulty.OverallDifficulty;
      this.CS = track.difficulty.CircleSize;
      this.AR = track.difficulty.ApproachRate;
      this.HP = track.difficulty.HPDrainRate;
      if (game.hardrock) {
        this.OD = Math.min(this.OD * 1.4, 10);
        this.CS = Math.min(this.CS * 1.3, 10);
        this.AR = Math.min(this.AR * 1.4, 10);
        this.HP = Math.min(this.HP * 1.4, 10);
      }
      if (game.easy) {
        this.OD *= 0.5; this.CS *= 0.5; this.AR *= 0.5; this.HP *= 0.5;
      }

      let scoreModMultiplier = 1.0;
      if (game.easy) scoreModMultiplier *= 0.50;
      if (game.daycore) scoreModMultiplier *= 0.30;
      if (game.hardrock) scoreModMultiplier *= 1.06;
      if (game.nightcore) scoreModMultiplier *= 1.12;
      if (game.hidden) scoreModMultiplier *= 1.06;

      self.scoreOverlay = new ScoreOverlay(
        { width: game.window.innerWidth, height: game.window.innerHeight },
        this.HP,
        scoreModMultiplier
      );

      self.circleRadius = (109 - 9 * this.CS) / 2; // osu! px
      self.hitSpriteScale = self.circleRadius / 60;
      self.MehTime = 200 - 10 * this.OD;
      self.GoodTime = 140 - 8 * this.OD;
      self.GreatTime = 80 - 6 * this.OD;
      self.approachTime = this.AR < 5 ? 1800 - 120 * this.AR : 1950 - 150 * this.AR;
      self.approachFadeInTime = Math.min(800, self.approachTime);

      for (let i = 0; i < self.hits.length; ++i) {
        let hit = self.hits[i];
        if (self.modhidden && (i > 0 && self.hits[i - 1].type != "spinner")) {
          hit.objectFadeInTime = 0.4 * self.approachTime;
          hit.objectFadeOutOffset = -0.6 * self.approachTime;
          hit.circleFadeOutTime = 0.3 * self.approachTime;
        } else {
          hit.objectFadeInTime = Math.min(400, self.approachTime);
          hit.circleFadeOutTime = 100;
          hit.objectFadeOutOffset = self.MehTime;
        }
      }

      for (let i = 0; i < self.hits.length; ++i) {
        if (self.hits[i].type == "slider") {
          if (self.modhidden && (i > 0 && self.hits[i - 1].type != "spinner")) {
            self.hits[i].fadeOutOffset = -0.6 * self.approachTime;
            self.hits[i].fadeOutDuration = self.hits[i].sliderTimeTotal - self.hits[i].fadeOutOffset;
          } else {
            self.hits[i].fadeOutOffset = self.hits[i].sliderTimeTotal;
            self.hits[i].fadeOutDuration = 300;
          }
        }
      }

      // timings
      self.scoreFadeOutTime = 500;
      self.followZoomInTime = 100;
      self.followFadeOutTime = 100;
      self.ballFadeOutTime = 100;
      self.objectDespawnTime = 1500;
      self.backgroundFadeTime = 800;
      self.spinnerAppearTime = self.approachTime;
      self.spinnerZoomInTime = 300;
      self.spinnerFadeOutTime = 150;

      setPlayerActions(self);

      self.game.paused = false;
      this.pause = function () {
        if (this.osu.audio.pause()) {
          this.game.paused = true;
          let menu = document.getElementById("pause-menu");
          menu.removeAttribute("hidden");
          btn_continue = document.getElementById("pausebtn-continue");
          btn_retry = document.getElementById("pausebtn-retry");
          btn_quit = document.getElementById("pausebtn-quit");
          btn_continue.onclick = function () {
            self.resume();
            btn_continue.onclick = btn_retry.onclick = btn_quit.onclick = null;
          };
          btn_retry.onclick = function () {
            self.game.paused = false;
            menu.setAttribute("hidden", "");
            self.retry();
          };
          btn_quit.onclick = function () {
            self.game.paused = false;
            menu.setAttribute("hidden", "");
            self.quit();
          };
        }
      };
      this.resume = function () {
        this.osu.audio.play();
        this.game.paused = false;
        document.getElementById("pause-menu").setAttribute("hidden", "");
      };
      this.fadeOutEasing = function (t) {
        if (t <= 0) return 1;
        if (t > 1) return 0;
        return 1 - Math.sin((t * Math.PI) / 2);
      };

      function judgementText(points) {
        switch (points) {
          case 0: return "miss";
          case 50: return "meh";
          case 100: return "good";
          case 300: return "great";
          default: throw "no such judgement";
        }
      }
      function judgementColor(points) {
        switch (points) {
          case 0: return 0xed1121;
          case 50: return 0xffcc22;
          case 100: return 0x88b300;
          case 300: return 0x66ccff;
          default: throw "no such judgement";
        }
      }

      this.createJudgement = function (x, y, depth, finalTime) {
        let judge = new PIXI.BitmapText('', { fontName: 'Venera', fontSize: 20 });
        judge.anchor.set(0.5);
        judge.scale.set(0.85 * this.hitSpriteScale, 1 * this.hitSpriteScale);
        judge.visible = false;
        judge.basex = judge.x = x;
        judge.basey = judge.y = y;
        judge.depth = depth;
        judge.points = -1;
        judge.finalTime = finalTime;
        judge.defaultScore = 0;
        return judge;
      };

      this.invokeJudgement = function (judge, points, time) {
        judge.visible = true;
        judge.points = points;
        judge.t0 = time;
        if (!this.hideGreat || points != 300) judge.text = judgementText(points);
        judge.tint = judgementColor(points);
        this.updateJudgement(judge, time);
      };

      this.updateJudgement = function (judge, time) {
        if (judge.points < 0 && time >= judge.finalTime) {
          this.scoreOverlay.hit(judge.defaultScore, 300, time);
          this.invokeJudgement(judge, judge.defaultScore, time);
          return;
        }
        if (!judge.visible) return;

        let t = time - judge.t0;
        if (judge.points == 0) {
          if (t > 800) { judge.visible = false; return; }
          judge.alpha = (t < 100) ? t / 100 : (t < 600) ? 1 : 1 - (t - 600) / 200;
          judge.y = judge.basey + 100 * Math.pow(t / 800, 5) * this.hitSpriteScale;
          judge.rotation = 0.7 * Math.pow(t / 800, 5);
        } else {
          if (t > 500) { judge.visible = false; return; }
          judge.alpha = (t < 100) ? t / 100 : 1 - (t - 100) / 400;
          judge.letterSpacing = 70 * (Math.pow(t / 1800 - 1, 5) + 1);
        }
      };

      this.createBackground = function () {
        const revokeBgUrl = () => {
          if (self.bgObjectUrl) { URL.revokeObjectURL(self.bgObjectUrl); self.bgObjectUrl = null; }
        };

        function buildBackground(texture) {
          if (!texture || !texture.baseTexture.valid) { console.error("Error: Loaded texture is invalid", texture); return; }
          if (self.background) {
            self.game.stage.removeChild(self.background);
            self.background.destroy();
            self.background = null;
          }
          const sprite = new PIXI.Sprite(texture);
          self.background = sprite;
          self.background.anchor.set(0.5);
          self.background.x = window.innerWidth / 2;
          self.background.y = window.innerHeight / 2;
          self.background.scale.set(Math.max(window.innerWidth / texture.width, window.innerHeight / texture.height));
          self.game.stage.addChildAt(self.background, 0);
        }

        function loadFromUri(uri) {
          PIXI.Assets.load(uri)
            .then((texture) => buildBackground(texture))
            .catch((err) => {
              console.error("Error loading background:", err);
              if (uri !== "skin/defaultbg.jpg") loadFromUri("skin/defaultbg.jpg");
            });
        }

        function loadFromBlob(blob) {
          revokeBgUrl();
          const url = URL.createObjectURL(blob);
          self.bgObjectUrl = url;
          const texture = PIXI.Texture.from(url);
          if (!texture.baseTexture.valid) texture.baseTexture.once("loaded", () => buildBackground(texture));
          else buildBackground(texture);
        }

        function guessMimeType(name) {
          const lower = name.toLowerCase();
          if (lower.endsWith('.png')) return 'image/png';
          if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
          if (lower.endsWith('.webp')) return 'image/webp';
          return 'image/png';
        }

        if (self.track.events.length) {
          let file = self.track.events[0][2];
          if (track.events[0][0] === "Video" && self.track.events.length > 1) file = self.track.events[1][2];
          file = file.substr(1, file.length - 2);
          const entry = osu.zip.getChildByName(file);
          if (entry) {
            const mime = guessMimeType(file);
            entry.getBlob(mime, function (blob) { loadFromBlob(blob); }, function () {
              loadFromUri('skin/defaultbg.jpg');
            });
          } else loadFromUri('skin/defaultbg.jpg');
        } else loadFromUri('skin/defaultbg.jpg');
      };
      self.createBackground();

      // combo colors
      function convertcolor(color) { return ((+color[0]) << 16) | ((+color[1]) << 8) | (+color[2]); }
      var combos = [];
      for (var i = 0; i < track.colors.length; i++) combos.push(convertcolor(track.colors[i]));
      var SliderTrackOverride, SliderBorder;
      if (track.colors.SliderTrackOverride) SliderTrackOverride = convertcolor(track.colors.SliderTrackOverride);
      if (track.colors.SliderBorder) SliderBorder = convertcolor(track.colors.SliderBorder);

      self.game.stage.addChild(this.gamefield);
      self.game.stage.addChild(this.scoreOverlay);
      self.game.stage.addChild(this.breakOverlay);

      const host = document.getElementById('game-area') || document.body;
      host.appendChild(this.loadingMenu._root);

      // creating hit objects
      this.createHitCircle = function (hit) {
        function newHitSprite(spritename, depth, scalemul = 1, anchorx = 0.5, anchory = 0.5) {
          let sprite = new PIXI.Sprite(Skin[spritename]);
          sprite.initialscale = self.hitSpriteScale * scalemul;
          sprite.scale.set(sprite.initialscale);
          sprite.anchor.set(anchorx, anchory);
          sprite.x = hit.x;
          sprite.y = hit.y;
          sprite.depth = depth;
          sprite.alpha = 0;
          hit.objects.push(sprite);
          return sprite;
        }
        let index = hit.index + 1;
        let basedep = 4.9999 - 0.0001 * hit.hitIndex;

        hit.base = newHitSprite("disc.png", basedep, 0.5);
        hit.base.tint = combos[hit.combo % combos.length];

        hit.circle = newHitSprite("hitcircleoverlay.png", basedep, 0.5);

        hit.approach = newHitSprite("approachcircle.png", 8 + 0.0001 * hit.hitIndex);
        hit.approach.tint = combos[hit.combo % combos.length];

        hit.judgements.push(this.createJudgement(hit.x, hit.y, 10, hit.time + this.MehTime));

        hit.numbers = [];
        if (index <= 9) {
          hit.numbers.push(newHitSprite("score-" + index + ".png", basedep, 0.4, 0.5, 0.47));
        } else if (index <= 99) {
          hit.numbers.push(newHitSprite("score-" + (index % 10) + ".png", basedep, 0.35, 0, 0.47));
          hit.numbers.push(newHitSprite("score-" + ((index - (index % 10)) / 10) + ".png", basedep, 0.35, 1, 0.47));
        }
      };

      this.createSlider = function (hit) {
        hit.lastrep = 0;
        hit.nexttick = 0;

        var body = (hit.body = new SliderMesh(hit.curve, this.circleRadius, hit.combo % combos.length));
        body.alpha = 0;
        body.depth = 4.9999 - 0.0001 * hit.hitIndex;
        hit.objects.push(body);

        function newSprite(spritename, x, y, scalemul = 1, reverseArr) {
          let sprite = new PIXI.Sprite(Skin[spritename]);
          sprite.scale.set(self.hitSpriteScale * scalemul);
          sprite.anchor.set(0.5);
          sprite.x = x;
          sprite.y = y;
          sprite.depth = (reverseArr ? 9.9999 : 4.9999) - 0.0001 * hit.hitIndex;
          sprite.alpha = 0;
          hit.objects.push(sprite);
          return sprite;
        }

        hit.ticks = [];
        let tickDuration = hit.timing.trueMillisecondsPerBeat / this.track.difficulty.SliderTickRate;
        let nticks = Math.floor(hit.sliderTimeTotal / tickDuration) + 1;
        for (let i = 0; i < nticks; ++i) {
          let t = hit.time + i * tickDuration;
          let pos = repeatclamp((i * tickDuration) / hit.sliderTime);
          if (Math.min(pos, 1 - pos) * hit.sliderTime <= 10) continue;
          let at = hit.curve.pointAt(pos);
          let spr = newSprite("sliderscorepoint.png", at.x, at.y);
          spr.appeartime = t - 2 * tickDuration;
          spr.time = t;
          spr.result = false;
          hit.ticks.push(spr);
        }

        if (hit.repeat > 1) {
          let p = hit.curve.curve[hit.curve.curve.length - 1];
          let p2 = hit.curve.curve[hit.curve.curve.length - 2];
          hit.reverse = newSprite("reversearrow.png", p.x, p.y, 0.36, true);
          hit.reverse.rotation = Math.atan2(p2.y - p.y, p2.x - p.x);
        }
        if (hit.repeat > 2) {
          let p = hit.curve.curve[0];
          let p2 = hit.curve.curve[1];
          hit.reverse_b = newSprite("reversearrow.png", p.x, p.y, 0.36, true);
          hit.reverse_b.rotation = Math.atan2(p2.y - p.y, p2.x - p.x);
          hit.reverse_b.visible = false;
        }

        hit.follow = newSprite("sliderfollowcircle.png", hit.x, hit.y);
        hit.follow.visible = false;
        hit.follow.blendMode = PIXI.BLEND_MODES.NORMAL;
        hit.followSize = 1;

        hit.ball = newSprite("sliderb.png", hit.x, hit.y, 0.5);
        hit.ball.visible = false;

        self.createHitCircle(hit);

        let endPoint = hit.curve.curve[hit.curve.curve.length - 1];
        for (let i = 1; i <= hit.repeat; ++i) {
          let x = (i % 2 == 1) ? endPoint.x : hit.x;
          let y = (i % 2 == 1) ? endPoint.y : hit.y;
          hit.judgements.push(this.createJudgement(x, y, 4, hit.time + i * hit.sliderTime));
        }
      };
      this.createSpinner = function (hit) {
        hit.approachTime = self.spinnerAppearTime + self.spinnerZoomInTime;
        hit.x = 512 / 2;
        hit.y = 384 / 2;
        hit.rotation = 0;
        hit.rotationProgress = 0;
        hit.clicked = false;
        let spinRequiredPerSec = this.OD < 5 ? 3 + 0.4 * this.OD : 2.5 + 0.5 * this.OD;
        spinRequiredPerSec *= 0.7;
        hit.rotationRequired = 2 * Math.PI * spinRequiredPerSec * (hit.endTime - hit.time) / 1000;

        function newsprite(spritename) {
          var sprite = new PIXI.Sprite(Skin[spritename]);
          sprite.anchor.set(0.5);
          sprite.x = hit.x;
          sprite.y = hit.y;
          sprite.depth = 4.9999 - 0.0001 * (hit.hitIndex || 1);
          sprite.alpha = 0;
          hit.objects.push(sprite);
          return sprite;
        }
        hit.base = newsprite("spinnerbase.png");
        hit.progress = newsprite("spinnerprogress.png");
        hit.top = newsprite("spinnertop.png");
        if (this.modhidden) { hit.progress.visible = false; hit.base.visible = false; }

        hit.judgements.push(this.createJudgement(hit.x, hit.y, 4, hit.endTime + 233));
      };

      this.populateHit = function (hit) {
        this.currentHitIndex += 1;
        hit.hitIndex = this.currentHitIndex;
        hit.objects = [];
        hit.judgements = [];
        hit.score = -1;
        switch (hit.type) {
          case "circle":  self.createHitCircle(hit); break;
          case "slider":  self.createSlider(hit);    break;
          case "spinner": self.createSpinner(hit);   break;
        }
      };

      SliderMesh.prototype.initialize(
        combos,
        this.circleRadius,
        {
          dx: (2 * gfx.width) / window.innerWidth / 512,
          ox: -1 + (2 * gfx.xoffset) / window.innerWidth,
          dy: (-2 * gfx.height) / window.innerHeight / 384,
          oy: 1 - (2 * gfx.yoffset) / window.innerHeight,
        },
        SliderTrackOverride,
        SliderBorder
      );

      for (let i = 0; i < this.hits.length; i++) this.populateHit(this.hits[i]);

      if (this.modhidden) {
        for (let i = 0; i < this.hits.length; i++) {
          if (this.hits[i].approach && (i > 0 && this.hits[i - 1].type != "spinner"))
            this.hits[i].approach.visible = false;
        }
      }
      if (this.hideNumbers) {
        for (let i = 0; i < this.hits.length; i++) {
          if (this.hits[i].numbers) for (let j = 0; j < this.hits[i].numbers.length; ++j) this.hits[i].numbers[j].visible = false;
        }
      }

      // hitsounds
      this.curtimingid = 0;
      this.playTicksound = function playTicksound(hit, time) {
        while (this.curtimingid + 1 < this.track.timingPoints.length && this.track.timingPoints[this.curtimingid + 1].offset <= time) this.curtimingid++;
        while (this.curtimingid > 0 && this.track.timingPoints[this.curtimingid].offset > time) this.curtimingid--;
        let timing = this.track.timingPoints[this.curtimingid];
        let volume = self.game.masterVolume * self.game.effectVolume * (hit.hitSample.volume || timing.volume) / 100;
        let defaultSet = timing.sampleSet || self.game.sampleSet;
        self.game.sample[defaultSet].slidertick.volume = volume;
        self.game.sample[defaultSet].slidertick.play();
      };
      this.playHitsound = function playHitsound(hit, id, time) {
        while (this.curtimingid + 1 < this.track.timingPoints.length && this.track.timingPoints[this.curtimingid + 1].offset <= time) this.curtimingid++;
        while (this.curtimingid > 0 && this.track.timingPoints[this.curtimingid].offset > time) this.curtimingid--;
        let timing = this.track.timingPoints[this.curtimingid];
        let volume = self.game.masterVolume * self.game.effectVolume * (hit.hitSample.volume || timing.volume) / 100;
        let defaultSet = timing.sampleSet || self.game.sampleSet;
        function playHit(bitmask, normalSet, additionSet) {
          self.game.sample[normalSet].hitnormal.volume = volume;
          self.game.sample[normalSet].hitnormal.play();
          if (bitmask & 2) { self.game.sample[additionSet].hitwhistle.volume = volume; self.game.sample[additionSet].hitwhistle.play(); }
          if (bitmask & 4) { self.game.sample[additionSet].hitfinish.volume = volume; self.game.sample[additionSet].hitfinish.play(); }
          if (bitmask & 8) { self.game.sample[additionSet].hitclap.volume = volume; self.game.sample[additionSet].hitclap.play(); }
        }
        if (hit.type == 'circle' || hit.type == 'spinner') {
          let toplay = hit.hitSound;
          let normalSet = hit.hitSample.normalSet || defaultSet;
          let additionSet = hit.hitSample.additionSet || normalSet;
          playHit(toplay, normalSet, additionSet);
        }
        if (hit.type == 'slider') {
          let toplay = hit.edgeHitsounds[id];
          let normalSet = hit.edgeSets[id].normalSet || defaultSet;
          let additionSet = hit.edgeSets[id].additionSet || normalSet;
          playHit(toplay, normalSet, additionSet);
        }
      };

      this.hitSuccess = function hitSuccess(hit, points, time) {
        this.scoreOverlay.hit(points, 300, time);
        if (points > 0) {
          if (hit.type == "spinner") self.playHitsound(hit, 0, hit.endTime);
          else self.playHitsound(hit, 0, hit.time);
          if (hit.type == "slider") hit.judgements[hit.judgements.length - 1].defaultScore = 50;
        }
        hit.score = points;
        hit.clickTime = time;
        self.invokeJudgement(hit.judgements[0], points, time);
      };

      // upcoming management
      var futuremost = 0, current = 0;
      if (self.track.hitObjects.length > 0) futuremost = self.track.hitObjects[0].time;
      var waitinghitid = 0;

      this.updateUpcoming = function (time) {
        while (waitinghitid < self.hits.length && self.hits[waitinghitid].endTime < time) waitinghitid++;
        function findindex(i) {
          let l = 0, r = self.gamefield.children.length;
          while (l + 1 < r) {
            let m = Math.floor((l + r) / 2) - 1;
            if ((self.gamefield.children[m].depth || 0) < i) l = m + 1; else r = m + 1;
          }
          return l;
        }
        while (current < self.hits.length && futuremost < time + 3000) {
          var hit = self.hits[current++];
          for (let i = hit.judgements.length - 1; i >= 0; i--) self.gamefield.addChildAt(hit.judgements[i], findindex(hit.judgements[i].depth || 0.0001));
          for (let i = hit.objects.length - 1; i >= 0; i--) self.gamefield.addChildAt(hit.objects[i], findindex(hit.objects[i].depth || 0.0001));
          self.upcomingHits.push(hit);
          if (hit.time > futuremost) futuremost = hit.time;
        }
        for (var i = 0; i < self.upcomingHits.length; i++) {
          var hit = self.upcomingHits[i];
          var diff = hit.time - time;
          var despawn = -this.objectDespawnTime;
          if (hit.type === "slider") despawn -= hit.sliderTimeTotal;
          if (hit.type === "spinner") despawn -= hit.endTime - hit.time;
          if (diff < despawn) {
            self.upcomingHits.splice(i, 1); i--;
            _.each(hit.objects, function (o) { self.gamefield.removeChild(o); o.destroy(); });
            _.each(hit.judgements, function (o) { self.gamefield.removeChild(o); o.destroy(); });
            hit.destroyed = true;
          }
        }
      };

      this.updateHitCircle = function (hit, time) {
        let diff = hit.time - time;

        // approach circle scale/alpha
        let approachFullAppear = this.approachTime - this.approachFadeInTime;
        if (diff <= this.approachTime && diff > 0) {
          let scalemul = (diff / this.approachTime) * this.approachScale + 1;
          hit.approach.scale.set(0.5 * this.hitSpriteScale * scalemul);
        } else {
          hit.approach.scale.set(0.5 * this.hitSpriteScale);
        }
        if (diff <= this.approachTime && diff > approachFullAppear) {
          hit.approach.alpha = (this.approachTime - diff) / this.approachFadeInTime;
        } else if (diff <= approachFullAppear && hit.score < 0) {
          hit.approach.alpha = 1;
        }

        // circle alpha
        let noteFullAppear = this.approachTime - hit.objectFadeInTime;
        const setcircleAlpha = (a) => {
          hit.base.alpha = a;
          hit.circle.alpha = a;
          for (let i = 0; i < hit.numbers.length; ++i) hit.numbers[i].alpha = a;
        };
        if (diff <= this.approachTime && diff > noteFullAppear) {
          setcircleAlpha((this.approachTime - diff) / hit.objectFadeInTime);
        } else if (diff <= noteFullAppear) {
          if (-diff > hit.objectFadeOutOffset) {
            let timeAfter = -diff - hit.objectFadeOutOffset;
            setcircleAlpha(clamp01(1 - timeAfter / hit.circleFadeOutTime));
            hit.approach.alpha = clamp01(1 - timeAfter / 50);
          } else {
            setcircleAlpha(1);
          }
        }

        // post-click shrink/hide
        if (hit.score > 0 && hit.base.visible) {
          let timeAfter = time - hit.clickTime;
          if (timeAfter < 40) {
            let t = timeAfter / 40;
            let s = 1 + 0.5 * t * (2 - t);
            hit.base.scale.set(s * hit.base.initialscale);
            hit.circle.scale.set(s * hit.circle.initialscale);
            for (let i = 0; i < hit.numbers.length; ++i) hit.numbers[i].scale.set(s * hit.numbers[i].initialscale);
          } else {
            hit.base.visible = false;
            hit.circle.visible = false;
            for (let i = 0; i < hit.numbers.length; ++i) hit.numbers[i].visible = false;
            hit.approach.visible = false;
          }
        }

        this.updateJudgement(hit.judgements[0], time);
      };

      this.updateSlider = function (hit, time) {
        this.updateHitCircle(hit, time);

        const noteFullAppear = this.approachTime - hit.objectFadeInTime;
        const diff = hit.time - time;

        // body alpha follows same deterministic rule as circle
        const setbodyAlpha = (a) => {
          hit.body.alpha = a;
          for (let i = 0; i < hit.ticks.length; ++i) hit.ticks[i].alpha = a; // base alpha before per-tick adjustments
        };
        if (diff <= this.approachTime && diff > noteFullAppear) {
          setbodyAlpha((this.approachTime - diff) / hit.objectFadeInTime);
          if (hit.reverse) hit.reverse.alpha = hit.body.alpha;
          if (hit.reverse_b) hit.reverse_b.alpha = hit.body.alpha;
        } else if (diff <= noteFullAppear) {
          if (-diff > hit.fadeOutOffset) {
            let t = clamp01((-diff - hit.fadeOutOffset) / hit.fadeOutDuration);
            setbodyAlpha(1 - t * (2 - t));
          } else {
            setbodyAlpha(1);
            if (hit.reverse) hit.reverse.alpha = 1;
            if (hit.reverse_b) hit.reverse_b.alpha = 1;
          }
        }

        // follow/ball + ticks
        const resizeFollow = (hit, time, dir) => {
          if (!hit.followLasttime) hit.followLasttime = time;
          if (!hit.followLinearSize) hit.followLinearSize = 1;
          let dt = time - hit.followLasttime;
          hit.followLinearSize = Math.max(1, Math.min(2, hit.followLinearSize + dt * dir));
          hit.followSize = hit.followLinearSize;
          hit.followLasttime = time;
        };

        if (-diff >= 0 && -diff <= hit.fadeOutDuration + hit.sliderTimeTotal) {
          let t = -diff / hit.sliderTime;
          hit.currentRepeat = Math.min(Math.ceil(t), hit.repeat);

          let atEnd = false;
          if (Math.floor(t) > hit.lastrep) {
            hit.lastrep = Math.floor(t);
            if (hit.lastrep > 0 && hit.lastrep <= hit.repeat) atEnd = true;
          }
          t = repeatclamp(Math.min(t, hit.repeat));

          const at = hit.curve.pointAt(t);
          hit.follow.x = at.x; hit.follow.y = at.y;
          hit.ball.x   = at.x; hit.ball.y   = at.y;

          if (hit.base.visible && hit.score <= 0) {
            hit.base.x = at.x; hit.base.y = at.y;
            hit.circle.x = at.x; hit.circle.y = at.y;
            for (let i = 0; i < hit.numbers.length; ++i) { hit.numbers[i].x = at.x; hit.numbers[i].y = at.y; }
            hit.approach.x = at.x; hit.approach.y = at.y;
          }

          // activation
          let dx = game.mouseX - at.x, dy = game.mouseY - at.y;
          let followPixelSize = hit.followSize * this.circleRadius;
          let isfollowing = dx * dx + dy * dy <= followPixelSize * followPixelSize;
          let predict = game.mouse(this.realtime);
          let dx1 = predict.x - at.x, dy1 = predict.y - at.y;
          isfollowing |= dx1 * dx1 + dy1 * dy1 <= (followPixelSize + predict.r) * (followPixelSize + predict.r);
          let activated = (this.game.down && isfollowing) || hit.followSize > 1.01;

          // ticks — deterministic alpha (no per-frame multiplication)
          for (let i = hit.nexttick; i < hit.ticks.length; ++i) {
            const tk = hit.ticks[i];
            const base = hit.body.alpha; // current body alpha
            if (time < tk.appeartime) {
              const u = clamp01(1 - (tk.appeartime - time) / 500);
              tk.alpha = base * u;
              tk.scale.set(0.5 * this.hitSpriteScale * (0.5 + 0.5 * u * (2 - u)));
            } else if (time < tk.time) {
              tk.alpha = base;
              tk.scale.set(0.5 * this.hitSpriteScale);
            } else {
              const dt = time - tk.time;
              if (tk.result) {
                const u = clamp01(1 - Math.pow(dt / 150 - 1, 5));
                tk.alpha = base * u;
                tk.scale.set(0.5 * this.hitSpriteScale * (1 + 0.5 * (dt / 150) * (2 - dt / 150)));
              } else {
                const u = clamp01(1 - dt / 150);
                tk.alpha = base * u;
                tk.tint = colorLerp(0xffffff, 0xff0000, clamp01(dt / 75));
              }
            }
          }

          // process the next tick exactly when passing its time
          if (hit.nexttick < hit.ticks.length && time >= hit.ticks[hit.nexttick].time) {
            if (activated) {
              hit.ticks[hit.nexttick].result = true;
              self.playTicksound(hit, hit.ticks[hit.nexttick].time);
              hit.judgements[hit.judgements.length - 1].defaultScore = 50;
            }
            self.scoreOverlay.hit(activated ? 10 : 0, 10, time);
            hit.nexttick++;
          }

          // edges
          if (atEnd && activated) {
            self.invokeJudgement(hit.judgements[hit.lastrep], 300, time);
            self.scoreOverlay.hit(300, 300, time);
            self.playHitsound(hit, hit.lastrep, hit.time + hit.lastrep * hit.sliderTime);
          }

          // sliderball & follow circle
          if (-diff >= 0 && -diff <= hit.sliderTimeTotal) {
            hit.ball.visible = true; hit.ball.alpha = 1;
            hit.follow.visible = true;
            if (this.game.down && isfollowing) resizeFollow(hit, time, 1 / this.followZoomInTime);
            else resizeFollow(hit, time, -1 / this.followZoomInTime);
            let followscale = hit.followSize * 0.45 * this.hitSpriteScale;
            hit.follow.scale.set(followscale);
            hit.follow.alpha = hit.followSize - 1;
          }
          const timeAfter = -diff - hit.sliderTimeTotal;
          if (timeAfter > 0) {
            resizeFollow(hit, time, -1 / this.followZoomInTime);
            let followscale = hit.followSize * 0.45 * this.hitSpriteScale;
            hit.follow.scale.set(followscale);
            hit.follow.alpha = hit.followSize - 1;
            hit.ball.alpha = this.fadeOutEasing(timeAfter / this.ballFadeOutTime);
            let ballscale = (1 + 0.15 * timeAfter / this.ballFadeOutTime) * 0.5 * this.hitSpriteScale;
            hit.ball.scale.set(ballscale);
          }

          if (hit.repeat > 1) {
            let finalrepfromA = hit.repeat - (hit.repeat % 2);
            let finalrepfromB = hit.repeat - 1 + (hit.repeat % 2);
            hit.reverse.visible = (hit.currentRepeat < finalrepfromA);
            if (hit.reverse_b) hit.reverse_b.visible = (hit.currentRepeat < finalrepfromB);
          }
        }

        for (let i = 0; i < hit.judgements.length; ++i) this.updateJudgement(hit.judgements[i], time);
      };

      this.updateSpinner = function (hit, time) {
        if (time >= hit.time && time <= hit.endTime) {
          if (this.game.down) {
            let Xr = this.game.mouseX - hit.x;
            let Yr = this.game.mouseY - hit.y;
            let mouseAngle = Math.atan2(Yr, Xr);
            if (!hit.clicked) hit.clicked = true;
            else {
              let delta = mouseAngle - hit.lastAngle;
              if (delta > Math.PI) delta -= Math.PI * 2;
              if (delta < -Math.PI) delta += Math.PI * 2;
              hit.rotation += delta;
              hit.rotationProgress += Math.abs(delta);
            }
            hit.lastAngle = mouseAngle;
          } else hit.clicked = false;
        }

        let alpha = 0;
        if (time >= hit.time - self.spinnerZoomInTime - self.spinnerAppearTime) {
          alpha = (time <= hit.endTime) ? 1 : clamp01(1 - (time - hit.endTime) / self.spinnerFadeOutTime);
        }
        hit.top.alpha = alpha; hit.progress.alpha = alpha; hit.base.alpha = alpha;

        if (time < hit.endTime) {
          hit.top.scale.set(0.3 * clamp01((time - (hit.time - self.spinnerZoomInTime - self.spinnerAppearTime)) / self.spinnerZoomInTime));
          hit.base.scale.set(0.6 * clamp01((time - (hit.time - self.spinnerZoomInTime)) / self.spinnerZoomInTime));
        }
        if (time < hit.time) {
          let t = (hit.time - time) / (self.spinnerZoomInTime + self.spinnerAppearTime);
          if (t <= 1) hit.top.rotation = -t * t * 10;
        }
        let progress = hit.rotationProgress / hit.rotationRequired;
        if (time > hit.time) {
          hit.base.rotation = hit.rotation / 2;
          hit.top.rotation = hit.rotation / 2;
          hit.progress.scale.set(0.6 * (0.13 + 0.87 * clamp01(progress)));
        } else hit.progress.scale.set(0);

        if (time >= hit.endTime) {
          if (hit.score < 0) {
            let points = 0;
            if (progress >= 1) points = 300;
            else if (progress >= 0.9) points = 100;
            else if (progress >= 0.75) points = 50;
            this.hitSuccess(hit, points, hit.endTime);
          }
        }
        this.updateJudgement(hit.judgements[0], time);
      };

      this.updateHitObjects = function (time) {
        self.updateUpcoming(time);
        for (var i = self.upcomingHits.length - 1; i >= 0; i--) {
          var hit = self.upcomingHits[i];
          switch (hit.type) {
            case "circle":  self.updateHitCircle(hit, time);  break;
            case "slider":  self.updateSlider(hit, time);     break;
            case "spinner": self.updateSpinner(hit, time);    break;
          }
        }
      };

      this.updateBackground = function (time) {
        if (!self.background) return;
        let fade = self.game.backgroundDimRate;
        if (time < -self.wait) fade *= Math.max(0, 1 - (-self.wait - time) / self.backgroundFadeTime);
        self.background.tint = colorLerp(0xffffff, 0, fade);
      };

      this.render = function (timestamp) {
        this.realtime = new Date().getTime();
        if (window.lastPlaybackRenderTime) window.currentFrameInterval = this.realtime - window.lastPlaybackRenderTime;
        window.lastPlaybackRenderTime = this.realtime;

        var time;
        if (this.audioReady) time = osu.audio.getPosition() * 1000 + self.offset;

        if (typeof time !== 'undefined') {
          // still keep breakOverlay countdown
          let nextapproachtime = (waitinghitid < this.hits.length && this.hits[waitinghitid].time - (this.hits[waitinghitid].approachTime || this.approachTime) > time)
            ? this.hits[waitinghitid].time - (this.hits[waitinghitid].approachTime || this.approachTime) : -1;
          this.breakOverlay.countdown(nextapproachtime, time);
          this.updateBackground(time);
          this.updateHitObjects(time);
          this.scoreOverlay.update(time);
          this.game.updatePlayerActions(time);

          // fail detection: if HP reaches 0, pause and show fail menu
          try {
            if (!self.game.paused && self.scoreOverlay && typeof self.scoreOverlay.HP !== 'undefined' && self.scoreOverlay.HP <= 0) {
              if (this.osu && this.osu.audio && typeof this.osu.audio.pause === 'function') this.osu.audio.pause();
              self.game.paused = true;
              let menu = document.getElementById("fail-menu");
              if (menu) {
                menu.removeAttribute("hidden");
                let btn_retry = document.getElementById("failbtn-retry");
                let btn_quit = document.getElementById("failbtn-quit");
                if (btn_retry) btn_retry.onclick = function () { menu.setAttribute("hidden", ""); btn_retry.onclick = btn_quit.onclick = null; self.retry(); };
                if (btn_quit) btn_quit.onclick = function () {
                  // Hide fail menu and also ensure pause menu is hidden to avoid flicker.
                  try { document.getElementById("fail-menu").setAttribute("hidden", ""); } catch (e) {}
                  try { document.getElementById("pause-menu").setAttribute("hidden", ""); } catch (e) {}
                  // Clear handlers
                  try { btn_retry.onclick = btn_quit.onclick = null; } catch (e) {}
                  // Ensure game is not left paused and stop audio without resuming it to avoid triggering pause UI.
                  try {
                    self.game.paused = false;
                    if (self.osu && self.osu.audio && typeof self.osu.audio.pause === 'function') {
                      try { self.osu.audio.pause(); } catch (e) {}
                    }
                  } catch (e) {}
                  // Destroy playback and navigate back
                  try { self.destroy(); } catch (e) {}
                  if (window.quitGame) window.quitGame();
                };
              }
            }
          } catch (e) { /* ignore any DOM errors */ }
        } else {
          this.updateBackground(-100000);
        }

        this.loadingMenu.update(timestamp);

        if (time > this.endTime) {
          if (!this.ended) {
            this.ended = true;
            this.pause = function () { };
            this.scoreOverlay.visible = false;
            this.scoreOverlay.showSummary(this.track.metadata, null, this.retry, this.quit);
          }
          self.background.tint = 0xffffff;
        }
      };

      this.destroy = function () {
        _.each(self.hits, function (hit) {
          if (!hit.destroyed) {
            _.each(hit.objects, function (o) { self.gamefield.removeChild(o); o.destroy(); });
            _.each(hit.judgements, function (o) { self.gamefield.removeChild(o); o.destroy(); });
            hit.destroyed = true;
          }
        });
        let opt = { children: true, texture: false };
        self.scoreOverlay.destroy(opt);
        self.loadingMenu.destroy(opt);
        self.breakOverlay.destroy(opt);
        self.gamefield.destroy(opt);
        if (self.background) { self.background.destroy(); self.background = null; }
        if (self.bgObjectUrl) { URL.revokeObjectURL(self.bgObjectUrl); self.bgObjectUrl = null; }
        window.onresize = null;
        self.game.cleanupPlayerActions();
        self.render = function () { };
      };

      this.start = function () {
        self.started = true;
        self.osu.audio.gain.gain.value = self.game.musicVolume * self.game.masterVolume;
        self.osu.audio.playbackRate = self.playbackRate;
        self.osu.audio.play(self.backgroundFadeTime + self.wait);
      };

      this.retry = function () {
        if (!self.game.paused) {
          self.osu.audio.pause();
          self.game.paused = true;
        }
        self.destroy();
        self.constructor(self.game, self.osu, self.track);
        self.loadingMenu.hide();
        self.audioReady = true;
        self.start();
      };

      this.quit = function () {
        try {
          self.game.paused = false;
          if (self.osu && self.osu.audio && typeof self.osu.audio.play === 'function') self.osu.audio.play();
        } catch (e) { /* ignore */ }

        try { self.destroy(); } catch (e) { /* ignore */ }
        if (window.quitGame) window.quitGame();
      };
    }

    return Playback;
  }
);
