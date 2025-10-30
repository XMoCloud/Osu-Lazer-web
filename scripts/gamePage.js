(function () {
  const params = new URLSearchParams(window.location.search);
  const mapId = params.get('map');
  const diffName = params.get('diff');
  const diffBid = params.get('bid');

  const statusEl = createStatusBanner();

  function createStatusBanner() {
    const div = document.createElement('div');
    div.style.position = 'fixed';
    div.style.top = '16px';
    div.style.left = '50%';
    div.style.transform = 'translateX(-50%)';
    div.style.padding = '12px 18px';
    div.style.background = 'rgba(0,0,0,0.7)';
    div.style.color = '#fff';
    div.style.fontFamily = 'Quicksand, sans-serif';
    div.style.letterSpacing = '0.04em';
    div.style.textTransform = 'uppercase';
    div.style.fontSize = '14px';
    div.style.borderRadius = '999px';
    div.style.display = 'none';
    div.style.zIndex = '2000';
    document.body.appendChild(div);
    return div;
  }

  function showStatus(message) {
    statusEl.textContent = message;
    statusEl.style.display = 'block';
  }

  function hideStatus() {
    statusEl.style.display = 'none';
  }

  function fail(message) {
    showStatus(message);
    console.error(message);
  }

  async function loadGame() {
    try {
      sessionStorage.removeItem('osu:lastResult');
      if (!mapId || !diffName) {
        fail('Missing beatmap information.');
        return;
      }
      if (!window.osuMapStore) {
        fail('Beatmap storage unavailable.');
        return;
      }

      showStatus('Loading beatmap...');
      const map = await window.osuMapStore.getMap(mapId);
      if (!map || !map.oszBlob) {
        fail('Beatmap data not found. Please re-import the map.');
        return;
      }

      const difficulty = (map.difficulties || []).find((d) => {
        if (diffBid && d.bid) {
          return String(d.bid) === String(diffBid);
        }
        return (d.name || '').toLowerCase() === (diffName || '').toLowerCase();
      }) || (map.difficulties && map.difficulties[0]);

      const version = difficulty ? difficulty.name : diffName;
      const beatmapId = difficulty && difficulty.bid
        ? difficulty.bid
        : (diffBid || map.beatmapID || map.id || version);

      const sessionInfo = {
        mapId,
        diffName: version,
        diffBid: beatmapId ? String(beatmapId) : null,
        title: map.title || 'Unknown',
        artist: map.artist || '',
        creator: map.difficulties && map.difficulties.length ? (map.difficulties[0].creator || '') : '',
        coverBlob: Boolean(map.coverBlob)
      };
      sessionStorage.setItem('osu:lastSession', JSON.stringify(sessionInfo));
      window.currentGameSession = sessionInfo;

      await window.ensureGameEngineLoaded();

      if (window.game) {
        window.game.backgroundDimRate = 0.9;
      }

      hideStatus();

      const oszBlob = map.oszBlob;
      const bidStr = beatmapId ? String(beatmapId) : version;
      await window.launchGame(oszBlob, bidStr, version);
    } catch (err) {
      console.error(err);
      fail('Unable to start the game.');
    }
  }

  window.addEventListener('DOMContentLoaded', loadGame);
})();
