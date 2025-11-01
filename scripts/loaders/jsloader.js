// delayed js loader (DOM/SVG build; no PIXI)

function loadScript(url, callback, aux) {
  const script = document.createElement("script");
  if (callback) script.onload = callback;
  if (aux) for (const k in aux) script.setAttribute(k, aux[k]);
  script.src = url;
  document.head.appendChild(script);
}

window.beatmaplistLoadedCallback = function () {
  // kick on next tick so DOM is settled
  window.setTimeout(function () {
    // 1) zip libs
    loadScript("scripts/lib/zip.js", function () {
      window.zip.workerScriptsPath = "scripts/lib/";
      loadScript("scripts/lib/zip-fs.js", checkdep);
    });

    // 2) mp3 parser
    loadScript("scripts/lib/mp3parse.min.js", checkdep);

    // 3) localforage
    loadScript("scripts/lib/localforage.min.js", checkdep);

    // NOTE: PIXI IS REMOVED in DOM/SVG build

    function checkdep() {
      if (!window._depCount) window._depCount = 0;
      window._depCount += 1;

      // we expect: zip-fs, mp3parse, localforage  => total 3
      if (window._depCount === 3) {
        // Load require.js, then configure and explicitly require our main entry.
        // Avoid using data-main to prevent baseUrl/data-main race conditions.
        loadScript(
          "scripts/lib/require.js",
          function () {
            try {
              require.config({
                baseUrl: "scripts",
                paths: {
                  underscore: "lib/underscore",
                  sound: "lib/sound",
                  osu: "Engine/osu",
                  AudioEngine: "Engine/AudioEngine",
                  playback: "Engine/playback",
                  playerActions: "Engine/playerActions",
                  SliderMesh: "Engine/SliderMesh"
                },
                shim: {
                  underscore: { exports: "_" },
                },
                // urlArgs: "bust=" + Date.now(),
              });
              // Kick main bootstrap after config is applied
              require(["loaders/initgame"], function(){}, function(err){
                console.error("RequireJS failed to load initgame:", err);
              });
            } catch (e) {
              console.error("RequireJS configuration failed:", e);
            }
          }
        );

        // (optional) load liked list
        if (window.localforage) {
          if (!window.liked_sid_set_callbacks) window.liked_sid_set_callbacks = [];
          localforage.getItem("likedsidset", function (err, item) {
            if (!err) {
              window.liked_sid_set = item && item.size ? item : new Set();
              if (Array.isArray(window.liked_sid_set_callbacks)) {
                for (let i = 0; i < window.liked_sid_set_callbacks.length; ++i) {
                  try {
                    window.liked_sid_set_callbacks[i]();
                  } catch (cbErr) {
                    console.warn(cbErr);
                  }
                }
                window.liked_sid_set_callbacks = [];
              }
            } else {
              console.error("failed loading liked list");
            }
          });
        }
      }
    }
  }, 0);
};

// Lightweight engine bootstrap helper merged from gameEngineLoader.js
(function () {
  if (window.ensureGameEngineLoaded) return;

  let enginePromise = null;

  window.ensureGameEngineLoaded = function ensureGameEngineLoaded() {
    if (enginePromise) return enginePromise;

    enginePromise = new Promise((resolve, reject) => {
      const body = document.body;
      if (body) body.classList.add("game-loading");

      let loaderTriggered = false;

      function ready() {
        return Boolean(
          window.launchGame && // launcher present
          window.Osu &&        // parser
          window.Playback &&   // DOM/SVG renderer
          window.zip && window.zip.fs && // unzip
          window.skinReady && window.soundReady && window.scriptReady // assets
        );
      }

      function finish() {
        if (body) body.classList.remove("game-loading");
        resolve();
      }

      function triggerLoader() {
        if (loaderTriggered) return;
        loaderTriggered = true;
        const loaderFn =
          typeof window.beatmaplistLoadedCallback === "function"
            ? window.beatmaplistLoadedCallback
            : null;
        if (loaderFn) {
          try {
            loaderFn.call(window);
            window.beatmaplistLoadedCallback = null;
          } catch (err) {
            console.error("Failed to kick off game engine loader", err);
            if (body) body.classList.remove("game-loading");
            enginePromise = null;
            reject(err);
            return;
          }
        } else {
          console.warn("Game loader callback not found; dependencies may already be present.");
        }
      }

      // if everything is already in place, finish immediately
      if (ready()) {
        finish();
        return;
      }

      // start loading (zip, mp3parse, localforage, require/initgame)
      triggerLoader();

      // polling loop until ready
      (function poll() {
        if (ready()) {
          finish();
        } else {
          requestAnimationFrame(poll);
        }
      })();
    });

    return enginePromise;
  };
})();
