// launchgame.js — DOM/SVG launcher (no PIXI)
function waitForSkinReady(timeoutMs = 8000) {
  if (window.skinReady) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const start = performance.now();
    (function poll() {
      if (window.skinReady) return resolve();
      if (performance.now() - start > timeoutMs) return reject(new Error("Skin assets failed to load in time."));
      requestAnimationFrame(poll);
    })();
  });
}

// Core launcher (rewritten to DOM): select beatmap, create/enter game view, drive main loop
function launchOSU(osu, beatmapid, version) {
  // --- resolve track (unchanged logic) ---
  let trackid = -1;
  for (let i = 0; i < osu.tracks.length; ++i) {
    if (
      osu.tracks[i].metadata.BeatmapID == beatmapid ||
      (!osu.tracks[i].mode && osu.tracks[i].metadata.Version == version)
    ) {
      trackid = i;
    }
  }
  console.log("launching", beatmapid, version);
  if (trackid === -1) {
    console.error("no such track");
    console.log("available tracks are:");
    for (let i = 0; i < osu.tracks.length; ++i)
      console.log(osu.tracks[i].metadata.BeatmapID, osu.tracks[i].mode, osu.tracks[i].metadata.Version);
    return;
  }

  // prevent multiple launches
  if (window.__osuRunning__) return;
  window.__osuRunning__ = true;

  // remember scroll and prep page
  let scrollTop = document.documentElement.scrollTop || document.body.scrollTop || 0;
  document.addEventListener("contextmenu", function (e) { e.preventDefault(); return false; });
  document.body.classList.add("gaming");

  // sync settings
  if (window.gamesettings) {
    window.gamesettings.refresh();
    window.gamesettings.loadToGame();
  }

  // DOM game area setup
  let pGameArea = document.getElementById("game-area");
  if (!pGameArea) {
    pGameArea = document.createElement("div");
    pGameArea.id = "game-area";
    pGameArea.hidden = true;
    document.body.appendChild(pGameArea);
  }
  const pMainPage = document.getElementById("main-page") || document.getElementById("main");
  const pNav = document.getElementById("main-nav") || document.getElementById("topBar");

  // Cursor visibility classes (same class names as before)
  if (game.autoplay || game.autopilot) {
    pGameArea.classList.remove("shownomouse", "showhwmousemedium", "showhwmousesmall", "showhwmousetiny");
  } else if (game.showhwmouse) {
    pGameArea.classList.remove("shownomouse");
    pGameArea.classList.remove("showhwmousemedium", "showhwmousesmall", "showhwmousetiny");
    if (game.cursorSize < 0.65) pGameArea.classList.add("showhwmousetiny");
    else if (game.cursorSize < 0.95) pGameArea.classList.add("showhwmousesmall");
    else pGameArea.classList.add("showhwmousemedium");
  } else {
    pGameArea.classList.add("shownomouse");
    pGameArea.classList.remove("showhwmousemedium", "showhwmousesmall", "showhwmousetiny");
  }

  // toggle views
  if (game.autofullscreen) document.documentElement.requestFullscreen?.();
  if (pMainPage) pMainPage.setAttribute("hidden", "");
  if (pNav) pNav.setAttribute("style", "display: none");
  pGameArea.removeAttribute("hidden");

  // ---- quit callback (no PIXI cleanup) ----
  var gameLoop = null;
  window.quitGame = function () {
    // hide gameplay
    pGameArea.setAttribute("hidden", "");
    if (pMainPage) pMainPage.removeAttribute("hidden");
    if (pNav) pNav.removeAttribute("style");
    document.body.classList.remove("gaming");

    // restore scroll
    if (scrollTop) {
      document.documentElement.scrollTop = scrollTop;
      document.body.scrollTop = scrollTop;
    }

    // stop loop
    if (gameLoop) {
      cancelAnimationFrame(gameLoop);
      gameLoop = null;
    }
    window.animationRequestID && cancelAnimationFrame(window.animationRequestID);

    // clear state
    window.__osuRunning__ = false;
    window.game.scene = null;

    // Navigate to beatmap selection on index.html, skipping intro
    sessionStorage.setItem("osu:autoOpenBeatmaps", "1");
    window.location.href = "index.html";
  };

  // ---- create playback scene (DOM/SVG renderer) ----
  var playback = new Playback(window.game, osu, osu.tracks[trackid]);
  game.scene = playback;

  // stop any preview audio on load
  playback.onload = function () {
    let audios = document.getElementsByTagName("audio");
    for (let i = 0; i < audios.length; ++i) {
      const el = audios[i];
      if (!el) continue;
      if (typeof el.softstop === "function") el.softstop();
      else { try { el.pause(); } catch (err) { console.warn("Failed to pause audio element", err); } }
    }
  };
  playback.load(); // load audio

  // ---- main loop (DOM): just call scene.render(timestamp) ----
  function tick(ts) {
    if (game.scene) game.scene.render(ts);
    gameLoop = requestAnimationFrame(tick);
    window.animationRequestID = gameLoop;
  }
  gameLoop = requestAnimationFrame(tick);
}
// Keep the public API: launchGame(osublob, beatmapid, version)
async function launchGame(osublob, beatmapid, version) {
  if (!osublob) throw new Error("No beatmap data provided.");
  if (!window.zip || !window.zip.fs) throw new Error("zip.fs is not available.");

  await waitForSkinReady().catch((err) => {
    console.warn(err);
  });

  // unzip osz & parse beatmap (same as before)
  const fs = new zip.fs.FS();
  await new Promise((resolve, reject) => {
    fs.root.importBlob(osublob, () => resolve(), (err) => reject(err || new Error("unzip failed")));
  }).catch((err) => {
    console.error("Failed to import beatmap blob", err);
    throw err;
  });

  const osu = new Osu(fs.root);
  osu.ondecoded = function () {
    launchOSU(osu, beatmapid, version); // now launches DOM/SVG flow
  };
  osu.onerror = function () {
    console.error("osu parse error");
  };
  osu.load();
}
