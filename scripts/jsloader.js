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
        // load require.js & kick our DOM renderer entry (initgame.js)
        loadScript(
          "scripts/lib/require.js",
          function () {
            require.config({
              paths: {
                underscore: "lib/underscore",
                sound: "lib/sound",
              },
              shim: {
                underscore: { exports: "_" },
              },
              // urlArgs: "bust=" + Date.now(),
            });
          },
          { "data-main": "scripts/initgame" }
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
