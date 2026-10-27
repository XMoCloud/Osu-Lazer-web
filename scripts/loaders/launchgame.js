/* The menu and game share stored beatmaps, but have separate page lifecycles. */
(() => {
  const status = document.createElement('div');
  status.className = 'game-status';
  status.hidden = true;
  document.body.appendChild(status);
  window.showGameError = message => {
    status.replaceChildren();
    status.hidden = false;
    const text = document.createElement('p');
    text.textContent = String(message);
    const back = document.createElement('a');
    back.href = 'index.html';
    back.textContent = 'Back to song selection';
    back.onclick = () => sessionStorage.setItem('osu:autoOpenBeatmaps', '1');
    status.append(text, back);
  };
  window.addEventListener('DOMContentLoaded', async () => {
    const params = new URLSearchParams(location.search);
    if (!params.has('map')) return;
    status.hidden = false;
    status.textContent = 'Loading beatmap…';
    try {
      const map = await window.osuMapStore.getMap(params.get('map'));
      if (!map?.oszBlob) throw new Error('This beatmap is not installed. Return to Browse to download it.');
      const diff = map.difficulties.find(d => params.get('bid') ? String(d.bid) === params.get('bid') : d.name === params.get('diff'));
      if (!diff) throw new Error('This difficulty is unavailable. Please select another difficulty.');
      window.currentGameSession = {
        mapId: String(map.id), diffName: diff.name, diffBid: String(diff.bid || ''),
        title: map.title, artist: map.artist, creator: diff.creator || map.creator || '',
        tutorial: String(map.id) === '1011011' && String(diff.bid) === '2116202'
      };
      sessionStorage.setItem('osu:lastSession', JSON.stringify(window.currentGameSession));
      await window.launchGame(map.oszBlob, diff.bid, diff.name);
      status.hidden = true;
    } catch (error) { window.showGameError(error.message); }
  });
})();

window.launchGame = async function launchGame(blob, beatmapId, version) {
  if (!blob || !window.zip?.fs) throw new Error('Beatmap loading is unavailable.');
  await Promise.all([window.osuSoundReady, new Promise((resolve, reject) => {
    const start = performance.now();
    function poll() {
      if (window.skinReady && window.Playback) return resolve();
      if (performance.now() - start > 12000) return reject(new Error('Game assets took too long to load. Please reload.'));
      setTimeout(poll, 30);
    }
    poll();
  })]);
  const fs = new window.zip.fs.FS();
  await new Promise((resolve, reject) => fs.root.importBlob(blob, resolve, reject));
  const osu = new window.Osu(fs.root);
  await new Promise((resolve, reject) => {
    osu.onerror = error => reject(new Error(String(error)));
    osu.ondecoded = resolve;
    osu.load();
  });
  const track = osu.tracks.find(t => Number(t.general.Mode || 0) === 0 &&
    (Number(beatmapId) > 0 ? String(t.metadata.BeatmapID) === String(beatmapId) : String(t.metadata.Version) === String(version)));
  if (!track) throw new Error('No playable osu!standard difficulty was found.');
  if (window.__osuRunning__) return;
  window.__osuRunning__ = true;
  document.body.classList.add('gaming');
  const area = document.getElementById('game-area');
  area.hidden = false;
  area.classList.add(window.game.showhwmouse ? 'showhwmousemedium' : 'shownomouse');
  const contextmenu = event => event.preventDefault();
  document.addEventListener('contextmenu', contextmenu);
  let frame = 0;
  window.quitGame = () => {
    cancelAnimationFrame(frame);
    document.removeEventListener('contextmenu', contextmenu);
    window.__osuRunning__ = false;
    window.game.scene = null;
    sessionStorage.setItem('osu:autoOpenBeatmaps', '1');
    const session = window.currentGameSession;
    if (session) sessionStorage.setItem('osu:autoSelectMap', JSON.stringify(session));
    location.href = 'index.html';
  };
  const playback = new window.Playback(window.game, osu, track);
  window.game.scene = playback;
  osu.onerror = message => { playback.destroy(); window.game.scene = null; cancelAnimationFrame(frame); window.showGameError(message); };
  playback.onload = () => document.querySelectorAll('audio').forEach(audio => audio.pause());
  playback.load();
  function tick() {
    if (!window.game.scene) return;
    window.game.scene.render();
    if (window.game.scene) frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
};
