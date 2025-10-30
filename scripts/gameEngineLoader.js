(function () {
  if (window.ensureGameEngineLoaded) return;

  let enginePromise = null;

  window.ensureGameEngineLoaded = function ensureGameEngineLoaded() {
    if (enginePromise) return enginePromise;

    enginePromise = new Promise((resolve, reject) => {
      const body = document.body;
      if (body) body.classList.add('game-loading');

      let loaderTriggered = false;

      function ready() {
        return Boolean(
          window.launchGame &&
          window.Osu &&
          window.Playback &&
          window.zip &&
          window.zip.fs &&
          window.skinReady &&
          window.soundReady &&
          window.scriptReady
        );
      }

      function finish() {
        if (body) body.classList.remove('game-loading');
        resolve();
      }

      function triggerLoader() {
        if (loaderTriggered) return;
        loaderTriggered = true;
        const loaderFn = typeof window.beatmaplistLoadedCallback === 'function'
          ? window.beatmaplistLoadedCallback
          : null;
        if (loaderFn) {
          try {
            loaderFn.call(window);
            window.beatmaplistLoadedCallback = null;
          } catch (err) {
            console.error('Failed to kick off game engine loader', err);
            if (body) body.classList.remove('game-loading');
            enginePromise = null;
            reject(err);
            return;
          }
        } else {
          console.warn('Game loader callback not found; dependencies may already be present.');
        }
      }

      if (ready()) {
        finish();
        return;
      }

      triggerLoader();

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
