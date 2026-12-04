/* lazer-web service worker: preloads the game's heavy static assets (videos, music,
 * sounds, textures) in the background on the first visit and serves them from cache
 * afterwards. Beatmaps and skins are not precached (they are stored in IndexedDB).
 *
 * - Code and pages (HTML/JS/CSS/JSON) are network-first, so a new deploy shows up on the
 *   next load; the cached copy is only an offline fallback.
 * - Media is cache-first. If a media file changes, bump VERSION so clients refetch.
 * - Cross-origin requests (beatmap mirrors, skins) are never touched.
 * The PRECACHE lists must match files in the repo (checked by tests/regressions.mjs). */
const VERSION = 'lazer-web-v4';
const PRECACHE = [
  // 1. Main menu: intro, menu music, logo, background, interface sounds.
  [
    "assets/logo.png",
    "assets/background.png",
    "assets/cursor.png",
    "assets/exitLogo.png",
    "assets/importLogo.png",
    "assets/lazer/fountain-star.png",
    "assets/lazer/intro-logo.svg",
    "assets/lazer/logo.png",
    "assets/lazer/menu-cursor-additive.png",
    "assets/lazer/menu-cursor.png",
    "assets/pfp.png",
    "fonts/Quicksand-VariableFont_wght.ttf",
    "music/triangles.mp3",
    "sfx/menu/back-to-logo.wav",
    "sfx/menu/button-default-select.wav",
    "sfx/menu/button-hover.wav",
    "sfx/menu/button-play-select.wav",
    "sfx/menu/osu-logo-downbeat.wav",
    "sfx/menu/osu-logo-heartbeat.wav",
    "sfx/menu/osu-logo-select.wav",
    "sfx/menu/osu-logo-swoosh.wav",
    "sfx/menu/seeya.mp3",
    "sfx/ui/button-hover.wav",
    "sfx/ui/button-select.wav",
    "sfx/ui/button-sidebar-hover.wav",
    "sfx/ui/button-sidebar-select.wav",
    "sfx/ui/check-off.wav",
    "sfx/ui/check-on.wav",
    "sfx/ui/cursor-tap.wav",
    "sfx/ui/default-hover.wav",
    "sfx/ui/default-select.wav",
    "sfx/ui/dropdown-close.wav",
    "sfx/ui/dropdown-open.wav",
    "sfx/ui/notch-tick.wav",
    "sfx/ui/notification-default.wav",
    "sfx/ui/notification-error.wav",
    "sfx/ui/overlay-big-pop-out.wav",
    "sfx/ui/overlay-pop-out.wav",
    "sfx/ui/ruleset-select-fruits.wav",
    "sfx/ui/ruleset-select-mania.wav",
    "sfx/ui/ruleset-select-osu.wav",
    "sfx/ui/ruleset-select-taiko.wav",
    "sfx/ui/screen-back.wav",
    "sfx/ui/settings-pop-in.wav",
    "sfx/ui/tabselect-select.wav",
    "sfx/ui/toolbar-hover.wav",
    "sfx/ui/toolbar-select.wav",
    "sfx/ui/wave-pop-in.wav"
  ],
  // 2. Gameplay: hitsounds, gameplay/song-select sounds, built-in textures, skin list.
  [
    "assets/approachcircle.png",
    "assets/disc.png",
    "assets/hitcircleoverlay.png",
    "assets/legacy/inputoverlay-background@2x.png",
    "assets/legacy/inputoverlay-key@2x.png",
    "assets/legacy/score-0@2x.png",
    "assets/legacy/score-1@2x.png",
    "assets/legacy/score-2@2x.png",
    "assets/legacy/score-3@2x.png",
    "assets/legacy/score-4@2x.png",
    "assets/legacy/score-5@2x.png",
    "assets/legacy/score-6@2x.png",
    "assets/legacy/score-7@2x.png",
    "assets/legacy/score-8@2x.png",
    "assets/legacy/score-9@2x.png",
    "assets/legacy/score-comma@2x.png",
    "assets/legacy/score-dot@2x.png",
    "assets/legacy/score-percent@2x.png",
    "assets/legacy/score-x@2x.png",
    "assets/legacy/scorebar-bg@2x.png",
    "assets/legacy/scorebar-colour@2x.png",
    "assets/legacy/scorebar-marker@2x.png",
    "assets/legacy/scoreentry-0@2x.png",
    "assets/legacy/scoreentry-1@2x.png",
    "assets/legacy/scoreentry-2@2x.png",
    "assets/legacy/scoreentry-3@2x.png",
    "assets/legacy/scoreentry-4@2x.png",
    "assets/legacy/scoreentry-5@2x.png",
    "assets/legacy/scoreentry-6@2x.png",
    "assets/legacy/scoreentry-7@2x.png",
    "assets/legacy/scoreentry-8@2x.png",
    "assets/legacy/scoreentry-9@2x.png",
    "assets/legacy/scoreentry-comma@2x.png",
    "assets/legacy/scoreentry-dot@2x.png",
    "assets/hpbarright.png",
    "assets/reversearrow.png",
    "assets/score-0.png",
    "assets/score-1.png",
    "assets/score-2.png",
    "assets/score-3.png",
    "assets/score-4.png",
    "assets/score-5.png",
    "assets/score-6.png",
    "assets/score-7.png",
    "assets/score-8.png",
    "assets/score-9.png",
    "assets/sliderb.png",
    "assets/sliderfollowcircle.png",
    "assets/sliderscorepoint.png",
    "assets/spinnerbase.png",
    "assets/spinnerprogress.png",
    "assets/spinnertop.png",
    "hitsounds/combobreak.ogg",
    "hitsounds/drum-hitclap.ogg",
    "hitsounds/drum-hitfinish.ogg",
    "hitsounds/drum-hitnormal.ogg",
    "hitsounds/drum-hitwhistle.ogg",
    "hitsounds/drum-sliderslide.ogg",
    "hitsounds/drum-slidertick.ogg",
    "hitsounds/drum-sliderwhistle.ogg",
    "hitsounds/normal-hitclap.ogg",
    "hitsounds/normal-hitfinish.ogg",
    "hitsounds/normal-hitnormal.ogg",
    "hitsounds/normal-hitwhistle.ogg",
    "hitsounds/normal-sliderslide.ogg",
    "hitsounds/normal-slidertick.ogg",
    "hitsounds/normal-sliderwhistle.ogg",
    "hitsounds/soft-hitclap.ogg",
    "hitsounds/soft-hitfinish.ogg",
    "hitsounds/soft-hitnormal.ogg",
    "hitsounds/soft-hitwhistle.ogg",
    "hitsounds/soft-sliderslide.ogg",
    "hitsounds/soft-slidertick.ogg",
    "hitsounds/soft-sliderwhistle.ogg",
    "sfx/gameplay/failsound.wav",
    "sfx/gameplay/pause-loop.mp3",
    "sfx/gameplay/sectionfail.mp3",
    "sfx/gameplay/sectionpass.mp3",
    "sfx/select/confirm-selection.wav",
    "sfx/select/leaderboard-score.wav",
    "sfx/select/metadata-wedge-pop-in.wav",
    "sfx/select/random-spin.wav",
    "sfx/select/select-difficulty.wav",
    "sfx/select/select-expand.wav",
    "sfx/select/select-random.wav"
  ],
  // 3. Everything else: outro, results sounds and screens.
  [
    "assets/grades/GradeSmall-A.svg",
    "assets/grades/GradeSmall-B.svg",
    "assets/grades/GradeSmall-C.svg",
    "assets/grades/GradeSmall-D.svg",
    "assets/grades/GradeSmall-F.svg",
    "assets/grades/GradeSmall-S-Silver.svg",
    "assets/grades/GradeSmall-S.svg",
    "assets/grades/GradeSmall-SS-Silver.svg",
    "assets/grades/GradeSmall-SS.svg",
    "assets/grades/GradeWhite-A.svg",
    "assets/grades/GradeWhite-B.svg",
    "assets/grades/GradeWhite-C.svg",
    "assets/grades/GradeWhite-D.svg",
    "assets/grades/GradeWhite-F.svg",
    "assets/grades/GradeWhite-S.svg",
    "assets/grades/GradeWhite-SS.svg",
    "sfx/results/applause-a.wav",
    "sfx/results/applause-b.wav",
    "sfx/results/applause-c.wav",
    "sfx/results/applause-d.wav",
    "sfx/results/applause-s.wav",
    "sfx/results/badge-dink-max.wav",
    "sfx/results/badge-dink.wav",
    "sfx/results/rank-impact-fail-d.wav",
    "sfx/results/rank-impact-fail.wav",
    "sfx/results/rank-impact-pass-ss.wav",
    "sfx/results/rank-impact-pass.wav",
    "sfx/results/score-panel-top-appear.wav",
    "sfx/results/score-tick-lesser.wav",
    "sfx/results/score-tick.wav",
    "sfx/results/swoosh-up.wav"
  ]
];
const MEDIA = /\.(mp4|webm|mp3|ogg|wav|png|jpe?g|webp|svg|ttf|woff2?)$/i;

self.addEventListener('install', event => {
  self.skipWaiting();
  // Tiers download in order, three files at a time, so the menu's assets arrive first
  // and the page keeps most of the bandwidth. A failed file is simply fetched on use.
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    for (const tier of PRECACHE) {
      const queue = tier.slice();
      const worker = async () => {
        for (let path; (path = queue.shift());) {
          const url = new URL(path, self.registration.scope).href;
          if (await cache.match(url)) continue;
          try { const response = await fetch(url, { cache: 'no-cache' }); if (response.ok) await cache.put(url, response); } catch {}
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('lazer-web-') && key !== VERSION) await caches.delete(key);
    await self.clients.claim();
  })());
});

/* <video> asks for byte ranges; answer them from the cached file with a 206. */
async function rangeResponse(request, response) {
  const match = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') || '');
  const blob = await response.blob();
  const start = match && match[1] ? Number(match[1]) : 0;
  const end = match && match[2] ? Math.min(Number(match[2]), blob.size - 1) : blob.size - 1;
  if (!match || start >= blob.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
  return new Response(blob.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
    'Content-Range': `bytes ${start}-${end}/${blob.size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (MEDIA.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const key = url.origin + url.pathname;
      let cached = await cache.match(key);
      if (!cached) {
        const response = await fetch(request);
        // Only whole files go in the cache; a partial (206) answer is passed straight through.
        if (response.status !== 200) return response;
        await cache.put(key, response.clone());
        cached = response;
      }
      return request.headers.has('range') ? rangeResponse(request, cached.clone()) : cached;
    })());
    return;
  }
  // Pages and code: network first, cached copy only when offline.
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    } catch (error) {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      throw error;
    }
  })());
});
