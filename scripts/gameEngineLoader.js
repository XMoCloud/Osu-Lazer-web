(function () {
  if (window.ensureGameEngineLoaded) return;

  let enginePromise = null;

  // remove any leftover <canvas> created by old code/skins/visualizers
  function stripCanvasArtifacts() {
    try {
      const canvases = Array.from(document.querySelectorAll("canvas, #canvas"));
      for (const c of canvases) {
        // Stop any running RAF loops that might reference it (best-effort)
        try {
          c.width = c.height = 0;
          c.remove();
        } catch (_) {}
      }
    } catch (e) {
      console.warn("stripCanvasArtifacts warning:", e);
    }
  }

  // sanity: also remove canvases right before launching gameplay
  window.addEventListener("osu:beforeLaunch", stripCanvasArtifacts, { once: true });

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
        stripCanvasArtifacts(); // ensure no <canvas> remains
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
