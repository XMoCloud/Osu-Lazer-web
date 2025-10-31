// initgame.js — DOM/SVG bootstrap (no PIXI)
require(["osu", "underscore", "sound", "playback"], function (Osu, _, sound, Playback) {
  "use strict";

  // expose modules
  window.Osu = Osu;
  window.Playback = Playback;

  // compatible audio context
  window.AudioContext = window.AudioContext || window.webkitAudioContext;

  // --------- global game state (kept same keys as before) ----------
  var game = {
    window: window,
    stage: null,           // no PIXI stage; kept for compatibility (unused)
    scene: null,
    updatePlayerActions: function () {},

    // display
    backgroundDimRate: 0.7,
    backgroundBlurRate: 0.0,
    cursorSize: 1.0,
    showhwmouse: false,
    snakein: true,
    snakeout: true,

    // audio
    masterVolume: 0.7,
    effectVolume: 1.0,
    musicVolume: 1.0,
    beatmapHitsound: true,
    globalOffset: 0,

    // input
    allowMouseButton: false,
    allowMouseScroll: true,
    K1keycode: 90,
    K2keycode: 88,
    ESCkeycode: 27,
    ESC2keycode: 27,

    // mods
    autoplay: false,
    autopilot: false,
    relax: false,
    nightcore: false,
    daycore: false,
    hardrock: false,
    easy: false,
    hidden: false,

    // skin mods
    hideNumbers: false,
    hideGreat: false,
    hideFollowPoints: false,

    // cursor info
    mouseX: 0,
    mouseY: 0,
    mouse: null,     // function -> {x,y,r}
    K1down: false,
    K2down: false,
    M1down: false,
    M2down: false,
    down: false,

    finished: false,
    sample: [{}, {}, {}, {}],
    sampleSet: 1,
  };
  window.currentFrameInterval = 16;
  window.game = game;

  if (window.gamesettings) window.gamesettings.loadToGame();

  // ---------- SKIN (no PIXI): preload images & (optionally) bitmap font ----------
  window.skinReady = false;
  window.soundReady = false;
  window.scriptReady = false;

  const skinProgress = document.getElementById("skin-progress");

  function preloadImages(urls) {
    if (!urls || !urls.length) return Promise.resolve();
    let loaded = 0;
    return new Promise((resolve) => {
      urls.forEach((u) => {
        const img = new Image();
        img.onload = img.onerror = () => {
          loaded++;
          if (loaded === urls.length) resolve();
        };
        img.src = u;
      });
    });
  }

  (async function loadSkinAssets() {
    try {
      // List only what gameplay uses (match your playback.js & skin folder)
      const SKIN_ASSETS = [
        "sprites/disc.png",
        "sprites/hitcircleoverlay.png",
        "sprites/approachcircle.png",
        "sprites/score-0.png", "sprites/score-1.png", "sprites/score-2.png",
        "sprites/score-3.png", "sprites/score-4.png", "sprites/score-5.png",
        "sprites/score-6.png", "sprites/score-7.png", "sprites/score-8.png",
        "sprites/score-9.png",
        "sprites/sliderscorepoint.png",
        "sprites/reversearrow.png",
        "sprites/sliderfollowcircle.png",
        "sprites/sliderb.png",
        "sprites/spinnerbase.png",
        "sprites/spinnerprogress.png",
        "sprites/spinnertop.png",
        "sprites/cursor.png",
        "skin/defaultbg.jpg"
      ];
      await preloadImages(SKIN_ASSETS);

      // Optional: bitmap font (fallbacks to CSS if missing)
      try {
        const link = document.createElement("link");
        link.rel = "preload";
        link.as = "font";
        link.href = "fonts/venera.fnt";
        link.crossOrigin = "anonymous";
        document.head.appendChild(link);
      } catch (_) {}

      window.skinReady = true;
      if (skinProgress) skinProgress.classList.add("finished");
      document.body.classList.add("skin-ready");
    } catch (err) {
      console.error("Skin preload failed (continuing):", err);
      window.skinReady = true; // don't block game if optional skin fails
      if (skinProgress) skinProgress.classList.add("finished");
      document.body.classList.add("skin-ready");
    }
  })();

  // ---------- SOUNDS (same logic; uses global `sounds` module) ----------
  var sample = [
    "hitsounds/normal-hitnormal.ogg",
    "hitsounds/normal-hitwhistle.ogg",
    "hitsounds/normal-hitfinish.ogg",
    "hitsounds/normal-hitclap.ogg",
    "hitsounds/normal-slidertick.ogg",
    "hitsounds/soft-hitnormal.ogg",
    "hitsounds/soft-hitwhistle.ogg",
    "hitsounds/soft-hitfinish.ogg",
    "hitsounds/soft-hitclap.ogg",
    "hitsounds/soft-slidertick.ogg",
    "hitsounds/drum-hitnormal.ogg",
    "hitsounds/drum-hitwhistle.ogg",
    "hitsounds/drum-hitfinish.ogg",
    "hitsounds/drum-hitclap.ogg",
    "hitsounds/drum-slidertick.ogg",
    "hitsounds/combobreak.ogg",
  ];
  var issafariBrowser = /Safari/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent);
  if (issafariBrowser) {
    sample = sample.map((path) => {
      const sp = path.split(".");
      sp.pop();
      sp.push("wav");
      return sp.join(".");
    });
  }

  // sound module → populate game.sample when loaded
  sounds.whenLoaded = function () {
    game.sample[1].hitnormal = sounds[sample[0]];
    game.sample[1].hitwhistle = sounds[sample[1]];
    game.sample[1].hitfinish = sounds[sample[2]];
    game.sample[1].hitclap = sounds[sample[3]];
    game.sample[1].slidertick = sounds[sample[4]];

    game.sample[2].hitnormal = sounds[sample[5]];
    game.sample[2].hitwhistle = sounds[sample[6]];
    game.sample[2].hitfinish = sounds[sample[7]];
    game.sample[2].hitclap = sounds[sample[8]];
    game.sample[2].slidertick = sounds[sample[9]];

    game.sample[3].hitnormal = sounds[sample[10]];
    game.sample[3].hitwhistle = sounds[sample[11]];
    game.sample[3].hitfinish = sounds[sample[12]];
    game.sample[3].hitclap = sounds[sample[13]];
    game.sample[3].slidertick = sounds[sample[14]];

    game.sampleComboBreak = sounds[sample[15]];

    window.soundReady = true;
    const soundProgress = document.getElementById("sound-progress");
    if (soundProgress) soundProgress.classList.add("finished");
    document.body.classList.add("sound-ready");
  };
  sounds.load(sample);

  // ---------- script-ready flag ----------
  window.scriptReady = true;
  const scriptProgress = document.getElementById("script-progress");
  if (scriptProgress) scriptProgress.classList.add("finished");
  document.body.classList.add("script-ready");

  // ---------- load play history ----------
  if (window.localforage) {
    localforage.getItem("playhistory1000", function (err, item) {
      if (!err && item && item.length) window.playHistory1000 = item;
    });
  }

  // ---------- disable drag/drop defaults ----------
  [
    "drag","dragend","dragenter","dragexit","dragleave","dragover","dragstart","drop"
  ].forEach((ev) => {
    window.addEventListener(ev, function (e) {
      e = e || window.event;
      e.preventDefault();
      e.stopPropagation();
    });
  });
});
