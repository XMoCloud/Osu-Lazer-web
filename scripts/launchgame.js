function waitForSkinReady(timeoutMs = 8000) {
  if (window.skinReady) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const start = performance.now();
    (function poll() {
      if (window.skinReady) {
        resolve();
        return;
      }
      if (performance.now() - start > timeoutMs) {
        reject(new Error('Skin assets failed to load in time.'));
        return;
      }
      requestAnimationFrame(poll);
    })();
  });
}

function launchOSU(osu, beatmapid, version) {
  // select track
  let trackid = -1;
  // mode can be 0 or undefined
  for (let i = 0; i < osu.tracks.length; ++i)
    if (
      osu.tracks[i].metadata.BeatmapID == beatmapid ||
      (!osu.tracks[i].mode && osu.tracks[i].metadata.Version == version)
    )
      trackid = i;
  console.log("launching", beatmapid, version);
  if (trackid == -1) {
    console.error("no such track");
    console.log("available tracks are:");
    for (let i = 0; i < osu.tracks.length; ++i)
      console.log(
        osu.tracks[i].metadata.BeatmapID,
        osu.tracks[i].mode,
        osu.tracks[i].metadata.Version
      );
    return;
  }
  // prevent launching multiple times
  if (window.app) return;
  console.log("launching PIXI app");
  // launch PIXI app
  let viewportHeight = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  let app = (window.app = new PIXI.Application({
    width: window.innerWidth,
    height: viewportHeight,
    resolution: window.devicePixelRatio || 1,
    autoDensity: true,
  }));
  app.renderer.autoResize = true;
  app.renderer.background.color = 0x111111;

  // Add a resize listener to update the canvas dimensions dynamically
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", () => {
      if (app && app.renderer) {
        let vpHeight = window.visualViewport.height || window.innerHeight;
        app.renderer.resize(window.innerWidth, vpHeight);
      }
    });
  } else {
    window.addEventListener("resize", () => {
      if (app && app.renderer) {
        app.renderer.resize(window.innerWidth, window.innerHeight);
      }
    });
  }

  // remember where the page is scrolled to
  let scrollTop = document.documentElement.scrollTop || document.body.scrollTop || 0;
  // get ready for gaming
  document.addEventListener("contextmenu", function (e) {
    e.preventDefault();
    return false;
  });
  document.body.classList.add("gaming");
  // update game settings
  if (window.gamesettings) {
    window.gamesettings.refresh();
    window.gamesettings.loadToGame();
  }

  // load cursor
  if (!game.showhwmouse || game.autoplay) {
    game.cursor = new PIXI.Sprite(Skin["cursor.png"]);
    game.cursor.anchor.x = game.cursor.anchor.y = 0.5;
    game.cursor.scale.x = game.cursor.scale.y = 0.3 * game.cursorSize;
    game.stage.addChild(game.cursor);
  }

  // switch page to game view
  if (game.autofullscreen) document.documentElement.requestFullscreen();
  let pGameArea = document.getElementById("game-area");
  if (!pGameArea) {
    pGameArea = document.createElement("div");
    pGameArea.id = "game-area";
    pGameArea.hidden = true;
    document.body.appendChild(pGameArea);
  }
  var pMainPage = document.getElementById("main-page") || document.getElementById("main");
  var pNav = document.getElementById("main-nav") || document.getElementById("topBar");
  pGameArea.appendChild(app.view);
  if (game.autoplay || game.autopilot) {
    pGameArea.classList.remove("shownomouse");
    pGameArea.classList.remove("showhwmousemedium");
    pGameArea.classList.remove("showhwmousesmall");
    pGameArea.classList.remove("showhwmousetiny");
  } else if (game.showhwmouse) {
    pGameArea.classList.remove("shownomouse");
    if (game.cursorSize < 0.65) pGameArea.classList.add("showhwmousetiny");
    else if (game.cursorSize < 0.95)
      pGameArea.classList.add("showhwmousesmall");
    else pGameArea.classList.add("showhwmousemedium");
  } else {
    pGameArea.classList.add("shownomouse");
    pGameArea.classList.remove("showhwmousemedium");
    pGameArea.classList.remove("showhwmousesmall");
    pGameArea.classList.remove("showhwmousetiny");
  }
  if (pMainPage) pMainPage.setAttribute("hidden", "");
  if (pNav) pNav.setAttribute("style", "display: none");
  pGameArea.removeAttribute("hidden");

  var gameLoop;
  // set quit callback
  window.quitGame = function () {
    // this shouldn't be called before playback is cleaned up
    // restore webpage state
    pGameArea.setAttribute("hidden", "");
    if (pMainPage) pMainPage.removeAttribute("hidden");
    if (pNav) pNav.removeAttribute("style");
    document.body.classList.remove("gaming");
    // restore page scroll position
    if (scrollTop) {
      document.documentElement.scrollTop = scrollTop;
      document.body.scrollTop = scrollTop;
    }
    // TODO application level clean up
    if (game.cursor) {
      game.stage.removeChild(game.cursor);
      game.cursor.destroy();
      game.cursor = null;
    }
    window.app.destroy(true, { children: true, texture: false });
    window.app = null;
    gameLoop = null;
    window.cancelAnimationFrame(window.animationRequestID);
    // Navigate to beatmap selection on index.html, skipping intro
    sessionStorage.setItem('osu:autoOpenBeatmaps', '1');
    window.location.href = 'index.html';
  };

  // load playback
  var playback = new Playback(window.game, osu, osu.tracks[trackid]);
  game.scene = playback;
  playback.onload = function () {
    // stop beatmap preview
    let audios = document.getElementsByTagName("audio");
    for (let i = 0; i < audios.length; ++i) {
      const el = audios[i];
      if (!el) continue;
      if (typeof el.softstop === "function") el.softstop();
      else {
        try {
          el.pause();
        } catch (err) {
          console.warn("Failed to pause audio element", err);
        }
      }
    }
  };
  playback.load(); // load audio

  // start main loop
  gameLoop = function (timestamp) {
    if (game.scene) {
      game.scene.render(timestamp);
    }
    if (game.cursor) {
      // Handle cursor
      game.cursor.x = (game.mouseX / 512) * gfx.width + gfx.xoffset;
      game.cursor.y = (game.mouseY / 384) * gfx.height + gfx.yoffset;
      game.cursor.bringToFront();
    }
    app.renderer.render(game.stage);
    window.animationRequestID = window.requestAnimationFrame(gameLoop);
  };
  window.animationRequestID = window.requestAnimationFrame(gameLoop);
}

async function launchGame(osublob, beatmapid, version) {
  if (!osublob) throw new Error('No beatmap data provided.');
  if (!window.zip || !window.zip.fs) throw new Error('zip.fs is not available.');
  await waitForSkinReady().catch((err) => {
    console.warn(err);
  });
  // unzip osz & parse beatmap
  const fs = new zip.fs.FS();
  await new Promise((resolve, reject) => {
    fs.root.importBlob(
      osublob,
      () => resolve(),
      (err) => reject(err || new Error('unzip failed'))
    );
  }).catch((err) => {
    console.error('Failed to import beatmap blob', err);
    throw err;
  });

  const osu = new Osu(fs.root);
  osu.ondecoded = function () {
    launchOSU(osu, beatmapid, version);
  };
  osu.onerror = function () {
    console.error("osu parse error");
  };
  osu.load();
}
