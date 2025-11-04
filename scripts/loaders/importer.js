// importer.js
// Lightweight OSZ importer using JSZip (loaded on demand).

  function escapeAttr(value) {
    return String(value == null ? '' : value).replace(/"/g, '\\"');
  }

  function getPendingSelection() {
    try {
      const raw = sessionStorage.getItem('osu:autoSelectMap');
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !data.mapId) return null;
      return data;
    } catch (err) {
      console.warn('Failed to parse pending selection', err);
      return null;
    }
  }

  function clearPendingSelection() {
    sessionStorage.removeItem('osu:autoSelectMap');
  }

  function applyPendingSelection() {
    const pending = getPendingSelection();
    if (!pending) return false;
    if (!document.body.classList.contains('view-beatmaps')) return false;
    const selector = '.beatmapItem[data-id="' + escapeAttr(pending.mapId) + '"]';
    const item = document.querySelector(selector);
    if (!item) return false;
    try { item.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    item.click();
    const trySelectDifficulty = () => {
      const diffGroup = item.nextElementSibling && item.nextElementSibling.classList && item.nextElementSibling.classList.contains('difficultyGroup') ? item.nextElementSibling : null;
      if (!diffGroup) {
        clearPendingSelection();
        return;
      }

      let target = null;
      if (pending.diffBid) {
        const selector = '.difficultyBox[data-bid="' + escapeAttr(String(pending.diffBid)) + '"]';
        target = diffGroup.querySelector(selector);
      }

      if (!target && pending.diffName) {
        const lowerTarget = String(pending.diffName || '').trim().toLowerCase();
        const diffs = Array.from(diffGroup.querySelectorAll('.difficultyBox'));
        target = diffs.find((box) => {
          const nameEl = box.querySelector('.difficultyName');
          return nameEl && nameEl.textContent && nameEl.textContent.trim().toLowerCase() === lowerTarget;
        });
      }

      if (!target) {
        target = diffGroup.querySelector('.difficultyBox');
      }

      if (target) target.click();
      clearPendingSelection();
    };

    if (pending.diffBid || pending.diffName) {
      setTimeout(trySelectDifficulty, 140);
    } else {
      clearPendingSelection();
    }
    return true;
  }

  document.addEventListener('osu:beatmaps-opened', () => {
    setTimeout(applyPendingSelection, 90);
  });

  const mapStore = window.osuMapStore || null;
  if (!mapStore) {
    console.error('osuMapStore is not available. Ensure scripts/loaders/mapStore.js is loaded.');
  }

  // Fetch star ratings from API
  function fetchStarsFromAPI(beatmapSetID) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("GET", "https://api.sayobot.cn/beatmapinfo?1=" + beatmapSetID);
      xhr.responseType = 'text';
      xhr.onload = function() {
        try {
          const info = JSON.parse(xhr.response);
          if (info.status == 0) {
            resolve(info.data);
          } else {
            console.warn('API status not 0:', info.status);
            resolve(null);
          }
        } catch(e) {
          console.warn('API parse error:', e);
          resolve(null);
        }
      };
      xhr.onerror = function() {
        console.warn('API request failed');
        resolve(null);
      };
      xhr.send();
    });
  }
  async function saveMapToDB(map){
    if (!mapStore) throw new Error('Map store unavailable');
    return mapStore.saveMap(map);
  }

  async function getAllMapsFromDB(){
    if (!mapStore) throw new Error('Map store unavailable');
    return mapStore.getAllMaps();
  }

  // render persisted maps on startup
  async function renderAllMaps(){
    try {
      const all = await getAllMapsFromDB();
      const pBeatmapList = document.querySelector('.beatmapListContainer');
      if (!pBeatmapList) return;
      // clear placeholder children inserted by static HTML
      // but keep structural elements: remove existing beatmapItem/difficultyGroup pairs
      Array.from(pBeatmapList.querySelectorAll('.beatmapItem, .difficultyGroup')).forEach(n=>n.remove());
      // Ensure playlist registration doesn't duplicate across renders in same session
      window._registeredMapIds = window._registeredMapIds || new Set();
      for (let i = 0; i < all.length; i++){
        const m = all[i];
        // register into global playlist so audio controls (prev/next) will include persisted maps
        try {
          if (m.audioBlob && window.registerImportedTrack && !window._registeredMapIds.has(m.id)) {
            const url = URL.createObjectURL(m.audioBlob);
            window.registerImportedTrack({ src: url, artist: m.artist, title: m.title });
            window._registeredMapIds.add(m.id);
          }
        } catch(e) { /* ignore */ }
        pBeatmapList.appendChild(createBeatmapElementFromMap(m));
      }
      // Add keyboard navigation
      document.addEventListener('keydown', handleKeydown);

      // Add smooth scrolling for mouse wheel
      let scrollVelocity = 0;
      let isScrolling = false;
      let lastTime = 0;
      const friction = 0.9;
      const sensitivity = 0.9; // adjust for scroll speed

      function smoothScroll(timestamp) {
        if (!isScrolling) return;
        const deltaTime = timestamp - lastTime;
        lastTime = timestamp;

        scrollVelocity *= friction;
        pBeatmapList.scrollTop += scrollVelocity * deltaTime * 0.01;

        if (Math.abs(scrollVelocity) > 0.1) {
          requestAnimationFrame(smoothScroll);
        } else {
          isScrolling = false;
        }
      }

      pBeatmapList.addEventListener('wheel', (e) => {
        e.preventDefault();
        scrollVelocity += e.deltaY * sensitivity;
        if (!isScrolling) {
          isScrolling = true;
          lastTime = performance.now();
          requestAnimationFrame(smoothScroll);
        }
      });

      setTimeout(applyPendingSelection, 0);

    } catch(e){ console.warn('renderAllMaps err', e); }
  }

  function handleKeydown(e) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (currentlyExtendedBeatmap) {
        // Navigate difficulties within the selected beatmap
        const diffGroup = currentlyExtendedBeatmap.nextElementSibling;
        if (diffGroup && diffGroup.classList.contains('difficultyGroup')) {
          const diffs = diffGroup.querySelectorAll('.difficultyBox');
          if (diffs.length > 0) {
            let currentDiffIndex = -1;
            diffs.forEach((diff, idx) => {
              if (diff === currentlyExtendedDiff) currentDiffIndex = idx;
            });
            if (currentDiffIndex === -1) currentDiffIndex = 0; // if none selected, start with first
            if (e.key === 'ArrowDown') {
              currentDiffIndex = (currentDiffIndex + 1) % diffs.length;
            } else {
              currentDiffIndex = (currentDiffIndex - 1 + diffs.length) % diffs.length;
            }
            const nextDiff = diffs[currentDiffIndex];
            if (nextDiff) {
              nextDiff.click();
            }
            return; // handled, don't navigate beatmaps
          }
        }
      }
      // Navigate beatmap items (respect current filter)
      const items = document.querySelectorAll('.beatmapItem:not(.filter-hidden)');
      let currentIndex = -1;
      items.forEach((item, idx) => {
        if (item === currentlyExtendedBeatmap) currentIndex = idx;
      });
      if (currentIndex === -1) currentIndex = 0;
      if (e.key === 'ArrowDown') currentIndex = (currentIndex + 1) % items.length;
      else currentIndex = (currentIndex - 1 + items.length) % items.length;
      const nextItem = items[currentIndex];
      if (nextItem) {
        nextItem.click();
      }
    }
  }

  // loading overlay UI
  let loadingOverlay = null;
  function showLoadingOverlay(){
    if (loadingOverlay) return;
    loadingOverlay = document.createElement('div');
    loadingOverlay.className = 'importLoadingOverlay';
    loadingOverlay.style.position = 'fixed';
    loadingOverlay.style.left = '0'; loadingOverlay.style.top = '0'; loadingOverlay.style.right = '0'; loadingOverlay.style.bottom = '0';
    loadingOverlay.style.display = 'flex'; loadingOverlay.style.alignItems = 'center'; loadingOverlay.style.justifyContent = 'center';
    loadingOverlay.style.background = 'rgba(0,0,0,0.45)'; loadingOverlay.style.zIndex = '9999';
    loadingOverlay.style.fontFamily = 'Quicksand, sans-serif'; loadingOverlay.style.color = '#fff';
    const inner = document.createElement('div'); inner.style.textAlign = 'center';
  const spinner = document.createElement('div'); spinner.className = 'importer-spinner';
  spinner.style.border = '4px solid rgba(255,255,255,0.12)'; spinner.style.borderTop = '4px solid #fff'; spinner.style.borderRadius = '50%'; spinner.style.width = '40px'; spinner.style.height = '40px'; spinner.style.animation = 'spin 1s linear infinite'; spinner.style.margin = '0 auto 12px';
    const txt = document.createElement('div'); txt.innerText = 'Importing maps...'; txt.style.fontSize = '18px';
    inner.appendChild(spinner); inner.appendChild(txt);
    loadingOverlay.appendChild(inner);
    document.body.appendChild(loadingOverlay);

    // spinner keyframes (inject once)
    if (!document.getElementById('importer-spinner-style')){
      const s = document.createElement('style'); s.id = 'importer-spinner-style';
      // Only inject spinner keyframes and minimal spinner visuals. Avoid overriding .difficultyBox styles.
      s.textContent = '@keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}} .importer-spinner{border:4px solid rgba(255,255,255,0.12);border-top:4px solid #fff;border-radius:50%;width:40px;height:40px;animation:spin 1s linear infinite;margin:0 auto 12px;}';
      document.head.appendChild(s);
    }
  }
  function hideLoadingOverlay(){
    if (loadingOverlay) { loadingOverlay.remove(); loadingOverlay = null; }
    // also remove the injected spinner style so it doesn't persist and override styles
    removeImporterSpinnerStyle();
  }
  
  // Ensure imported spinner style is cleaned up when overlay is hidden
  function removeImporterSpinnerStyle(){
    const s = document.getElementById('importer-spinner-style');
    if (s) s.remove();
  }

    // Ensure imported spinner style is cleaned up when overlay is hidden
    function removeImporterSpinnerStyle(){
      const s = document.getElementById('importer-spinner-style');
      if (s) s.remove();
    }

  // run initial render
  document.addEventListener('DOMContentLoaded', () => {
    // Render persisted maps (if any)
    renderAllMaps();
    setupBeatmapSearchFiltering();
  });

  function setupBeatmapSearchFiltering(){
    const input = document.querySelector('.searchBox');
    const list = document.querySelector('.beatmapListContainer');
    if (!input || !list) return;

    const normalize = (s) => (s || '').toString().toLowerCase();

    // Clean up any lingering inline display styles from older code
    list.querySelectorAll('.beatmapItem, .difficultyGroup').forEach(el => {
      try { el.style.removeProperty('display'); } catch(e) {}
    });

    function applyFilter(){
      const q = normalize(input.value.trim());
      const items = Array.from(list.querySelectorAll('.beatmapItem'));

      let anyVisible = false;

      items.forEach(item => {
        const map = item._beatmapData || {};
        const title = normalize(map.title);
        const artist = normalize(map.artist);
        const diffs = (map.difficulties || []).map(d => normalize(d && (d.name || d.version))).filter(Boolean);

        let match = false;
        if (!q) {
          match = true;
        } else if (title.includes(q) || artist.includes(q) || diffs.some(n => n.includes(q))) {
          match = true;
        }

        const diffGroup = (item.nextElementSibling && item.nextElementSibling.classList && item.nextElementSibling.classList.contains('difficultyGroup')) ? item.nextElementSibling : null;

        if (match) {
          item.classList.remove('filter-hidden');
          if (diffGroup) diffGroup.classList.remove('filter-hidden');
          anyVisible = true;
        } else {
          // If the currently selected item becomes hidden, clear its state
          if (typeof currentlyExtendedBeatmap !== 'undefined' && currentlyExtendedBeatmap === item) {
            try { item.classList.remove('extended'); } catch(e) {}
            if (diffGroup) {
              try { diffGroup.classList.remove('open'); } catch(e) {}
              try { diffGroup.querySelectorAll('.difficultyBox.extended').forEach(b=>b.classList.remove('extended')); } catch(e) {}
            }
            try { currentlyExtendedBeatmap = null; } catch(e) {}
            try { currentlyExtendedDiff = null; } catch(e) {}
          }
          item.classList.add('filter-hidden');
          if (diffGroup) diffGroup.classList.add('filter-hidden');
        }
      });

      // If nothing is selected or the selection was hidden by the filter, auto-select the first visible map
      if ((!currentlyExtendedBeatmap || currentlyExtendedBeatmap.classList.contains('filter-hidden')) && anyVisible) {
        const first = list.querySelector('.beatmapItem:not(.filter-hidden)');
        if (first) {
          // Programmatic click will only expand/select (won't navigate)
          first.click();
        }
      }
    }

    input.addEventListener('input', applyFilter);
    // Run once on init to reflect any prefilled value
    applyFilter();
  }

  function findBestAudioFile(files){
    const audioExts = ['.mp3','.m4a','.ogg'];
    // prefer those named like audio files or common audio names
    let candidates = [];
    Object.keys(files).forEach(name => {
      const lower = name.toLowerCase();
      for (const e of audioExts) if (lower.endsWith(e)) { candidates.push(name); break; }
    });
    if (candidates.length) return candidates[0];
    return null;
  }
  function findBestImageFile(files){
    const imgExts = ['.jpg','.jpeg','.png','.webp'];
    let candidates = [];
    Object.keys(files).forEach(name => {
      const lower = name.toLowerCase();
      for (const e of imgExts) if (lower.endsWith(e)) { candidates.push(name); break; }
    });
    // prefer largest file size
    candidates.sort((a,b)=>{
      const sizeA = files[a].size || 0;
      const sizeB = files[b].size || 0;
      return sizeB - sizeA;
    });
    return candidates.length?candidates[0]:null;
  }

  function guessMimeType(name){
    const lower = name.toLowerCase();
    if (lower.endsWith('.mp3')) return 'audio/mpeg';
    if (lower.endsWith('.ogg')) return 'audio/ogg';
    if (lower.endsWith('.wav')) return 'audio/wav';
    if (lower.endsWith('.m4a')) return 'audio/mp4';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    return 'application/octet-stream';
  }

  function collectZipEntries(entry, out){
    if (!entry) return;
    entry.children.forEach(child => {
      if (child.directory) {
        collectZipEntries(child, out);
      } else {
        out[child.getFullname()] = child;
      }
    });
  }

  function entryGetText(entry){
    return new Promise((resolve, reject) => {
      try {
        entry.getText((text) => resolve(text));
      } catch (err) {
        reject(err);
      }
    });
  }

  function entryGetBlob(entry, mimeType){
    return new Promise((resolve, reject) => {
      try {
        entry.getBlob(mimeType || 'application/octet-stream', (blob) => resolve(blob));
      } catch (err) {
        reject(err);
      }
    });
  }

  // Smooth fade for bgm
  function fadeBgm(newSrc, seekTime) {
    const bgm = document.getElementById('bgm');
    if (!bgm) return;
    const maxVolume = 0.3; // Lower volume level
    if (newSrc === bgm.src) {
      // Same track, just seek if needed
      if (seekTime && Math.abs(bgm.currentTime - seekTime) > 0.1) {
        bgm.currentTime = seekTime;
      }
      return;
    }
    if (bgm.src && !bgm.paused) {
      // fade out
      const fadeOut = setInterval(() => {
        bgm.volume = Math.max(0, bgm.volume - 0.1);
        if (bgm.volume <= 0) {
          clearInterval(fadeOut);
          bgm.pause();
          bgm.src = newSrc;
          if (seekTime) bgm.currentTime = seekTime;
          bgm.volume = 0;
          // fade in
          const fadeIn = setInterval(() => {
            bgm.volume = Math.min(maxVolume, bgm.volume + 0.1);
            if (bgm.volume >= maxVolume) clearInterval(fadeIn);
          }, 25);
          bgm.play().catch(() => {});
        }
      }, 25);
    } else {
      bgm.src = newSrc;
      if (seekTime) bgm.currentTime = seekTime;
      bgm.volume = maxVolume;
      bgm.play().catch(() => {});
    }
  }

  // Create DOM for a stored map. `map` is an object with {id,title,artist,audioBlob,coverBlob,difficulties}
  // --- Beatmap box and diff animation logic ---
  let currentlyExtendedBeatmap = null;
  let currentlyExtendedDiff = null;

  function animateWidth(element, targetPercent, duration = 260) {
    // targetPercent: 0.7 for 70%, 1 for 100%, etc
    const start = parseFloat(element.style.width) || 0.7;
    const end = targetPercent;
    const startTime = performance.now();
    function step(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = t < 0.5 ? 2*t*t : -1+(4-2*t)*t; // easeInOut
      const value = start + (end - start) * eased;
      element.style.width = (value * 100) + '%';
      if (t < 1) requestAnimationFrame(step);
      else element.style.width = (end * 100) + '%';
    }
    requestAnimationFrame(step);
  }

  function animateDiffGroupSlideOut(diffGroup, duration = 220) {
    // Slide out to left and fade
    diffGroup.style.transition = 'transform '+duration+'ms cubic-bezier(.4,1.2,.6,1), opacity '+duration+'ms';
    diffGroup.style.transform = 'translateX(-40px)';
    diffGroup.style.opacity = '0';
    setTimeout(() => {
      diffGroup.classList.remove('open');
      diffGroup.style.transition = '';
      diffGroup.style.transform = '';
      diffGroup.style.opacity = '';
    }, duration);
  }

  function createBeatmapElementFromMap(map) {
    const title = map.title || 'Unknown';
    const artist = map.artist || '';
    const coverUrl = map.coverBlob ? URL.createObjectURL(map.coverBlob) : null;
    const audioUrl = map.audioBlob ? URL.createObjectURL(map.audioBlob) : null;

    const item = document.createElement('div');
    item.className = 'beatmapItem';
    item.oszblob = map.oszBlob || map.oszblob || null;
    item._beatmapData = map;
    item.dataset.id = map.id;
  // No inline width, use CSS for default
    const bg = document.createElement('div'); bg.className = 'beatmapItemBg';
    if (coverUrl) bg.style.backgroundImage = 'url("'+coverUrl+'")';
    bg.style.backgroundSize = 'cover'; bg.style.backgroundPosition = 'center';
    const content = document.createElement('div'); content.className = 'beatmapContent';
    const songTitle = document.createElement('div'); songTitle.className = 'songTitle'; songTitle.innerText = title;
    const artistName = document.createElement('div'); artistName.className = 'artistName'; artistName.innerText = artist;
    content.appendChild(songTitle); content.appendChild(artistName);
    item.appendChild(bg); item.appendChild(content);

    // Create difficulty group (hidden by default)
    const diffGroup = document.createElement('div');
    diffGroup.className = 'difficultyGroup';

    // Create difficulty boxes
    (map.difficulties || []).forEach((d, idx) => {
      const dbox = document.createElement('div');
      dbox.className = 'difficultyBox';
      
      // Store difficulty identifiers as data attributes for auto-selection
  if (d.bid != null) dbox.setAttribute('data-bid', String(d.bid));
  if (d.name) dbox.setAttribute('data-diffname', String(d.name).trim());

      // Star rating class assignment (ranges)
      const stars = (typeof d.stars === 'number') ? d.stars : parseFloat(d.stars) || 0;
      let srClass = 'sr-0';
      if (stars < 2.0) srClass = 'sr-0';
      else if (stars >= 2.0 && stars < 2.7) srClass = 'sr-2';
      else if (stars >= 2.7 && stars < 4.0) srClass = 'sr-2-7';
      else if (stars >= 4.0 && stars < 5.3) srClass = 'sr-4';
      else if (stars >= 5.3 && stars < 6.5) srClass = 'sr-5-3';
      else if (stars >= 6.5 && stars < 8.0) srClass = 'sr-6-5';
      else if (stars >= 8.0 && stars < 8.71) srClass = 'sr-8';
      else if (stars >= 8.71) srClass = 'sr-8-71';
      dbox.classList.add(srClass);

  // star tag (egg-shaped) on the left
  const starTag = document.createElement('span');
  starTag.className = 'starTag';
  // Use inline SVG star to avoid encoding/font issues (was rendering as mojibake)
  starTag.innerHTML = (typeof d.stars === 'number') ? (d.stars.toFixed(1) + ' <svg class="star-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="vertical-align:middle;margin-left:6px;fill:currentColor;"><path d="M12 .587l3.668 7.431L24 9.748l-6 5.847L19.335 24 12 20.201 4.665 24 6 15.595 0 9.748l8.332-1.73z"></path></svg>') : (String(d.stars) || ' <svg class="star-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="vertical-align:middle;margin-left:6px;fill:currentColor;"><path d="M12 .587l3.668 7.431L24 9.748l-6 5.847L19.335 24 12 20.201 4.665 24 6 15.595 0 9.748l8.332-1.73z"></path></svg>');

      const dname = document.createElement('span');
      dname.className = 'difficultyName';
      dname.innerText = d.name || 'Unknown';
      // append star tag first so it's left of the name
      dbox.appendChild(starTag);
      dbox.appendChild(dname);

      // Animate diff box extension on click. Important: only launch the game when
      // the diff box is already expanded and the click is a real user mouse click
      // (event.isTrusted === true). Programmatic clicks (element.click()) used for
      // keyboard navigation will only select/expand diffs and must NOT launch.
      dbox.addEventListener('click', (e) => {
        e.stopPropagation();
        // If this diff is not yet extended, expand it and mark as selected.
        if (!dbox.classList.contains('extended')) {
          // Collapse previous extended diff
          if (currentlyExtendedDiff && currentlyExtendedDiff !== dbox) {
            currentlyExtendedDiff.classList.remove('extended');
          }
          dbox.classList.add('extended');
          // inner click glow
          dbox.classList.add('clicked');
          setTimeout(()=>{ dbox.classList.remove('clicked'); }, 300);
          currentlyExtendedDiff = dbox;
          // Do not launch game on the initial expansion
          return;
        }

        // If it's already extended, only launch on a trusted (user-generated) click.
        if (e && e.isTrusted) {
          const version = d.name || d.version || 'Unknown';
          const beatmapId = d.bid || map.beatmapID || map.id || version;
          const params = new URLSearchParams({
            map: map.id,
            diff: version,
            bid: beatmapId ? String(beatmapId) : ''
          });

          // Play a brief launch SFX (non-blocking). If the file is missing or blocked by autoplay, fail silently.
          // Navigate immediately to gameplay page; launch SFX will play on game.html.
          window.location.href = `game.html?${params.toString()}`;
        } else {
          // Synthetic/programmatic click: treat as selection only (no navigation).
          // Keep the extended state and visual feedback.
          dbox.classList.add('clicked');
          setTimeout(()=>{ dbox.classList.remove('clicked'); }, 200);
          currentlyExtendedDiff = dbox;
        }
      });

      // Update beatmap info box when a diff is selected
      dbox.addEventListener('click', () => {
        const infoBox = document.getElementById('beatmapInfoBox');
        if (infoBox) {
          const stars = d.starsRounded || d.stars || 0;
          let srClass = 'sr-0';
          if (stars >= 8.71) srClass = 'sr-8-71';
          else if (stars >= 8.0) srClass = 'sr-8';
          else if (stars >= 6.5) srClass = 'sr-6-5';
          else if (stars >= 5.3) srClass = 'sr-5-3';
          else if (stars >= 4.0) srClass = 'sr-4';
          else if (stars >= 2.7) srClass = 'sr-2-7';
          else if (stars >= 2.0) srClass = 'sr-2';
          infoBox.querySelector('.infoTitle').textContent = map.title || 'Unknown';
          infoBox.querySelector('.infoArtist').textContent = map.artist || '';
          const starTag = infoBox.querySelector('.infoStarTag');
          // Inline SVG star for reliability (avoids external font dependency and encoding issues)
          starTag.innerHTML = stars.toFixed(1) + ' <svg class="star-icon" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="vertical-align:middle;margin-left:6px;fill:currentColor;"><path d="M12 .587l3.668 7.431L24 9.748l-6 5.847L19.335 24 12 20.201 4.665 24 6 15.595 0 9.748l8.332-1.73z"></path></svg>';
          starTag.style.background = `var(--${srClass})`;
          if (srClass === 'sr-8' || srClass === 'sr-8-71') {
            starTag.style.color = 'gold';
          } else {
            starTag.style.color = '#000';
          }
          infoBox.querySelector('.infoHP').textContent = (d.hp || 5).toFixed(1);
          infoBox.querySelector('.infoOD').textContent = (d.od || 5).toFixed(1);
          infoBox.querySelector('.infoAR').textContent = (d.ar || 5).toFixed(1);
          infoBox.querySelector('.infoCS').textContent = (d.cs || 4).toFixed(1);
          infoBox.style.display = 'block';
          try { renderLeaderboard(map.id, d.name, d.bid); } catch(e) { console.warn('renderLeaderboard error', e); }
        }
      });

      diffGroup.appendChild(dbox);
    });

    // attach the original osz blob so launchGame can access it

    // toggle difficulties with a drop-down animation and beatmap box extension
    item.addEventListener('click', (ev)=>{
      // Add click glow effect
      item.classList.add('clicked');
      setTimeout(() => item.classList.remove('clicked'), 300);

      const pPageBackground = document.querySelector('.pageBackground');
      if (pPageBackground && coverUrl) {
        // Fade out
        pPageBackground.style.opacity = '0';
        setTimeout(() => {
          pPageBackground.style.backgroundImage = 'url("'+coverUrl+'")';
          pPageBackground.style.backgroundSize = 'cover';
          pPageBackground.style.backgroundPosition = 'center';
          // Fade in
          pPageBackground.style.opacity = '1';
        }, 200);
      }
      // play preview only if different map
      if (!window.currentPlayingMap || window.currentPlayingMap.id !== map.id) {
        if (audioUrl) {
          fadeBgm(audioUrl, map.previewTime ? map.previewTime / 1000 : 0);
        }
      }
      window.currentPlayingMap = map;
      // update the top bar song title so it reflects the selected map immediately
      try {
        const topTitle = document.getElementById('songTitle');
        if (topTitle) topTitle.textContent = (map.artist || '') + (map.artist && map.title ? ' - ' : '') + (map.title || 'Unknown');
      } catch(e) { /* ignore */ }

      // Update beatmap info box
      const infoBox = document.getElementById('beatmapInfoBox');
      if (infoBox && map.difficulties && map.difficulties.length > 0) {
        const firstDiff = map.difficulties[0];
        const stars = firstDiff.starsRounded || firstDiff.stars || 0;
        let srClass = 'sr-0';
        if (stars >= 8.71) srClass = 'sr-8-71';
        else if (stars >= 8.0) srClass = 'sr-8';
        else if (stars >= 6.5) srClass = 'sr-6-5';
        else if (stars >= 5.3) srClass = 'sr-5-3';
        else if (stars >= 4.0) srClass = 'sr-4';
        else if (stars >= 2.7) srClass = 'sr-2-7';
        else if (stars >= 2.0) srClass = 'sr-2';
        infoBox.querySelector('.infoTitle').textContent = map.title || 'Unknown';
        infoBox.querySelector('.infoArtist').textContent = map.artist || '';
  const starTag = infoBox.querySelector('.infoStarTag');
  // Inline SVG star for reliability (avoids external font dependency and encoding issues)
  starTag.innerHTML = stars.toFixed(1) + ' <svg class="star-icon" width="11" height="11" viewBox="0 0 24 24" aria-hidden="true" focusable="false" style="vertical-align:middle;margin-left:6px;fill:currentColor;"><path d="M12 .587l3.668 7.431L24 9.748l-6 5.847L19.335 24 12 20.201 4.665 24 6 15.595 0 9.748l8.332-1.73z"></path></svg>';
  starTag.style.background = `var(--${srClass.replace('-', '-')})`;
        if (srClass === 'sr-8' || srClass === 'sr-8-71') {
          starTag.style.color = 'gold';
        } else {
          starTag.style.color = '#000';
        }
        infoBox.querySelector('.infoHP').textContent = (firstDiff.hp || 5).toFixed(1);
        infoBox.querySelector('.infoOD').textContent = (firstDiff.od || 5).toFixed(1);
        infoBox.querySelector('.infoAR').textContent = (firstDiff.ar || 5).toFixed(1);
        infoBox.querySelector('.infoCS').textContent = (firstDiff.cs || 4).toFixed(1);
        infoBox.style.display = 'block';
        try { renderLeaderboard(map.id, firstDiff.name, firstDiff.bid); } catch(e) { console.warn('renderLeaderboard error', e); }
      }

      const beatmapBrowser = document.getElementById('beatmapBrowser');
      if (beatmapBrowser) { beatmapBrowser.hidden = false; document.body.classList.add('view-beatmaps'); }

      // Animate previous extended beatmap box back
      if (currentlyExtendedBeatmap && currentlyExtendedBeatmap !== item) {
        currentlyExtendedBeatmap.classList.remove('extended');
        // Hide previous diff group with slide out
        const prevDiffGroup = currentlyExtendedBeatmap.nextSibling;
        if (prevDiffGroup && prevDiffGroup.classList && prevDiffGroup.classList.contains('difficultyGroup')) {
          animateDiffGroupSlideOut(prevDiffGroup, 220);
        }
      }
      // Animate this beatmap box
      item.classList.add('extended');
      currentlyExtendedBeatmap = item;

      // Close any other open difficulty groups (animate them closed and clear extended diffs)
      document.querySelectorAll('.difficultyGroup.open').forEach(g => {
        if (g !== diffGroup) {
          // remove any extended diff boxes inside
          try { g.querySelectorAll('.difficultyBox.extended').forEach(b=>b.classList.remove('extended')); } catch(e) {}
          // animate slide out then remove open class
          try { animateDiffGroupSlideOut(g, 200); } catch(e) { g.classList.remove('open'); }
        }
      });
      // Open this one
      diffGroup.classList.add('open');

      // Ensure the opened diff group is visible and pushes content; scroll into view smoothly
      setTimeout(() => {
        try { diffGroup.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch(e) {}
      }, 40);

      // Auto-select and extend the first diff box
      const firstDiff = diffGroup.querySelector('.difficultyBox');
      if (firstDiff) {
        if (currentlyExtendedDiff && currentlyExtendedDiff !== firstDiff) {
          currentlyExtendedDiff.classList.remove('extended');
        }
        firstDiff.classList.add('extended');
        currentlyExtendedDiff = firstDiff;
      }
    });

    const wrapperFragment = document.createDocumentFragment();
    wrapperFragment.appendChild(item);
    wrapperFragment.appendChild(diffGroup);
    return wrapperFragment;
  }

  // Renders the local leaderboard for a specific map + diff into #leaderboardList
  async function renderLeaderboard(mapId, diffName, diffBid) {
    try {
      const container = document.getElementById('leaderboardList');
      if (!container) return;
      // clear existing
      container.innerHTML = '';
      if (!window.osuMapStore || typeof window.osuMapStore.getMap !== 'function') {
        const placeholder = document.createElement('div'); placeholder.className = 'scoreEntry placeholder'; placeholder.innerHTML = '<div class="playerInfo"><div class="playerName">No scores</div></div>';
        container.appendChild(placeholder);
        return;
      }
      const map = await window.osuMapStore.getMap(mapId);
      if (!map || !map.leaderboard || !map.leaderboard.length) {
        const placeholder = document.createElement('div'); placeholder.className = 'scoreEntry placeholder'; placeholder.innerHTML = '<div class="playerInfo"><div class="playerName">No scores</div></div>';
        container.appendChild(placeholder);
        return;
      }
      // filter by diff (prefer diffBid when available) and sort by score desc
      const targetBid = diffBid ? String(diffBid) : null;
      const targetName = String(diffName || '').trim().toLowerCase();

      const byBid = (entry) => {
        if (!targetBid) return false;
        return String(entry.diffBid || '') === targetBid;
      };

      const byName = (entry) => {
        if (!targetName) return false;
        return String(entry.diffName || '').trim().toLowerCase() === targetName;
      };

      let items = map.leaderboard.filter(e => byBid(e) || (!targetBid && byName(e)));

      if (!items.length && targetBid && targetName) {
        items = map.leaderboard.filter(byName);
      }

      if (!items.length && !targetBid && !targetName) {
        items = map.leaderboard.slice();
      }
      items = items.sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 20);
      if (!items.length) {
        const placeholder = document.createElement('div'); placeholder.className = 'scoreEntry placeholder'; placeholder.innerHTML = '<div class="playerInfo"><div class="playerName">No scores for this difficulty</div></div>';
        container.appendChild(placeholder);
        return;
      }
      // Render each entry as requested: parallelogram gray transparent box with rank, pfp, player, combo, accuracy, score, and rank image
      items.forEach((it, idx) => {
        const row = document.createElement('div'); row.className = 'scoreEntry';
        // left: rank number + pfp
        const left = document.createElement('div'); left.className = 'entryLeft';
        const rankEl = document.createElement('div'); rankEl.className = 'rankNum'; rankEl.textContent = `#${idx + 1}`;
  const pfp = document.createElement('img'); pfp.className = 'entryPfp'; pfp.src = it.pfp || 'sprites/pfp.png'; pfp.alt = it.player || 'player';
        left.appendChild(rankEl); left.appendChild(pfp);

        // middle: player name and meta (max combo, accuracy)
        const middle = document.createElement('div'); middle.className = 'entryMiddle';
        const nameEl = document.createElement('div'); nameEl.className = 'playerName'; nameEl.textContent = it.player || 'osuPlayer1';
        const meta = document.createElement('div'); meta.className = 'playerMeta';
        const comboMeta = document.createElement('div'); comboMeta.className = 'metaItem';
        const comboLabel = document.createElement('div'); comboLabel.className = 'metaLabel'; comboLabel.textContent = 'MAX COMBO';
        const comboValue = document.createElement('div'); comboValue.className = 'metaValue'; comboValue.textContent = `${it.combo || 0}x`;
        comboMeta.appendChild(comboLabel); comboMeta.appendChild(comboValue);
        const accMeta = document.createElement('div'); accMeta.className = 'metaItem';
        const accLabel = document.createElement('div'); accLabel.className = 'metaLabel'; accLabel.textContent = 'ACCURACY';
        const accValue = document.createElement('div'); accValue.className = 'metaValue'; accValue.textContent = `${(Number(it.accuracy) || 0).toFixed(2)}%`;
        accMeta.appendChild(accLabel); accMeta.appendChild(accValue);
        meta.appendChild(comboMeta); meta.appendChild(accMeta);
        middle.appendChild(nameEl); middle.appendChild(meta);

        // right: big score pill and rank badge
        const right = document.createElement('div'); right.className = 'entryRight';
        const scorePill = document.createElement('div'); scorePill.className = 'scorePill';
        // format score with commas
        const formattedScore = (Number(it.score) || 0).toLocaleString('en-US');
        scorePill.textContent = formattedScore;
        const rankImg = document.createElement('img'); rankImg.className = 'entryRankImg';
        const rankName = (it.rank || '').toUpperCase() || '';
        if (rankName) {
          rankImg.src = `sprites/ranking-${rankName}.png`;
          rankImg.alt = rankName;
        } else {
          rankImg.style.display = 'none';
        }
        right.appendChild(scorePill); right.appendChild(rankImg);

        row.appendChild(left); row.appendChild(middle); row.appendChild(right);
        container.appendChild(row);
      });
    } catch (e) {
      console.warn('renderLeaderboard failed', e);
    }
  }

  async function importOsz(file){
    console.log('Starting importOsz for', file.name);
    // Import and persist the map into IndexedDB, parse difficulties
    try {
      await ensureGameEngineLoaded();
      if (!window.zip || !window.zip.fs) throw new Error('zip.fs not available');
      const fs = new window.zip.fs.FS();
      await new Promise((resolve, reject)=>{
        fs.root.importBlob(file, resolve, (err)=>reject(err));
      });
      const entries = {};
      collectZipEntries(fs.root, entries);
      const audioName = findBestAudioFile(entries);
      const imgName = findBestImageFile(entries);

      // extract base metadata and collect difficulties from .osu files
      let title = file.name.replace(/\.osz$/i,'');
      let artist = '';
      let beatmapSetID = '';
      let beatmapID = '';
      let previewTime = 0;
      const difficulties = [];
      console.log('Starting to parse .osu files in', file.name);
      const osuEntries = Object.keys(entries).filter(name => name.toLowerCase().endsWith('.osu'));
      for (const name of osuEntries) {
        try {
          const osuText = await entryGetText(entries[name]);
          if (!osuText) continue;
          const generalMatch = osuText.match(/\[General\]([\s\S]*?)(?:\[|$)/i);
          if (generalMatch) {
            const g = generalMatch[1];
            const previewMatch = g.match(/PreviewTime\s*:\s*(.*)/i);
            if (previewMatch) previewTime = parseInt(previewMatch[1].trim()) || 0;
          }
          const metaMatch = osuText.match(/\[Metadata\]([\s\S]*?)(?:\[|$)/i);
          let diffBeatmapID = '';
          if (metaMatch) {
            const m = metaMatch[1];
            const titleMatch = m.match(/Title\s*:\s*(.*)/i);
            const artistMatch = m.match(/Artist\s*:\s*(.*)/i);
            const beatmapIDMatch = m.match(/BeatmapID\s*:\s*(.*)/i);
            const beatmapSetIDMatch = m.match(/BeatmapSetID\s*:\s*(.*)/i);
            if (titleMatch) title = titleMatch[1].trim();
            if (artistMatch) artist = artistMatch[1].trim();
            if (beatmapIDMatch) diffBeatmapID = beatmapIDMatch[1].trim();
            if (beatmapSetIDMatch) beatmapSetID = beatmapSetIDMatch[1].trim();
            if (diffBeatmapID && !beatmapID) beatmapID = diffBeatmapID;
          }
          let ar = 5, cs = 4, hp = 5, od = 5;
          const diffMatch = osuText.match(/\[Difficulty\]([\s\S]*?)(?:\[|$)/i);
          if (diffMatch) {
            const d = diffMatch[1];
            const arMatch = d.match(/ApproachRate\s*:\s*(.*)/i);
            const csMatch = d.match(/CircleSize\s*:\s*(.*)/i);
            const hpMatch = d.match(/HPDrainRate\s*:\s*(.*)/i);
            const odMatch = d.match(/OverallDifficulty\s*:\s*(.*)/i);
            if (arMatch) ar = parseFloat(arMatch[1].trim()) || 5;
            if (csMatch) cs = parseFloat(csMatch[1].trim()) || 4;
            if (hpMatch) hp = parseFloat(hpMatch[1].trim()) || 5;
            if (odMatch) od = parseFloat(odMatch[1].trim()) || 5;
          }
          console.log(`Parsed metadata: title=${title}, artist=${artist}, beatmapSetID=${beatmapSetID}, previewTime=${previewTime}`);
          const versionMatch = osuText.match(/Version\s*:\s*(.*)/i);
          const diffName = versionMatch ? versionMatch[1].trim() : 'Unknown';
          const hitMatch = osuText.match(/\[HitObjects\]([\s\S]*?)$/i);
          let objCount = 0, sliderCount = 0, spinnerCount = 0;
          if (hitMatch) {
            const lines = hitMatch[1].trim().split(/\r?/).filter(Boolean);
            objCount = lines.length;
            for (const L of lines) {
              if (L.indexOf('|') !== -1) sliderCount++;
              if (L.indexOf('spinner') !== -1) spinnerCount++;
            }
          }
          const diffInfo = {
            name: diffName,
            stars: 0,
            starsRounded: 0,
            bid: diffBeatmapID || beatmapID,
            ar,
            cs,
            hp,
            od
          };
          console.log(`Difficulty ${diffName}: objCount=${objCount}, sliders=${sliderCount}, spinners=${spinnerCount}`);
          difficulties.push(diffInfo);
        } catch (e) {
          console.warn('Failed to parse difficulty', name, e);
        }
      }

      // Prefer deriving BeatmapSetID from the .osz filename or top-level folder
      // names. This is the primary method now — it will override any ID found
      // in individual .osu files. Many distributed .osz files include a leading
      // numeric set id in the filename (e.g. "21949 ... .osz") or folder.
      try {
        // Try from the uploaded file name first (primary)
        const nameMatch = String(file.name || '').match(/^(\d+)\b/);
        if (nameMatch) {
          if (beatmapSetID && String(beatmapSetID) !== nameMatch[1]) {
            console.log('Overriding beatmapSetID from metadata', beatmapSetID, '->', nameMatch[1]);
          }
          beatmapSetID = nameMatch[1];
          console.log('Using beatmapSetID from osz filename:', beatmapSetID);
        } else {
          // Inspect zip entries for a top-level folder with numeric prefix
          const topSegments = Object.keys(entries).map(k => String(k).split('/')[0]);
          for (const seg of topSegments) {
            const segMatch = String(seg || '').match(/^(\d+)\b/);
            if (segMatch) {
              if (beatmapSetID && String(beatmapSetID) !== segMatch[1]) {
                console.log('Overriding beatmapSetID from metadata', beatmapSetID, '->', segMatch[1]);
              }
              beatmapSetID = segMatch[1];
              console.log('Using beatmapSetID from zip entries:', beatmapSetID);
              break;
            }
          }
        }
      } catch (e) {
        console.warn('Failed to derive BeatmapSetID from filename/entries', e);
      }

      // Fetch accurate stars from API if BeatmapSetID is available
      if (beatmapSetID) {
        try {
          console.log('Requesting star data for beatmapSetID:', beatmapSetID);
          const starData = await fetchStarsFromAPI(beatmapSetID);
          if (!starData || !Array.isArray(starData) || starData.length === 0) {
            console.log('No star data returned from API for set', beatmapSetID);
          } else {
            // Robust matching: try multiple bid field names, and fallback to matching by version name
            for (let diff of difficulties) {
              let apiEntry = null;
              // try matching by bid/beatmap id if available
              if (diff.bid) {
                apiEntry = starData.find(d => d.bid == diff.bid || d.beatmap_id == diff.bid || d.beatmapid == diff.bid || d.beatmapId == diff.bid);
              }
              // fallback: try matching by version/name (case-insensitive trimmed)
              if (!apiEntry && diff.name) {
                const lowerName = String(diff.name).trim().toLowerCase();
                apiEntry = starData.find(d => d.version && String(d.version).trim().toLowerCase() === lowerName);
              }
              if (apiEntry && typeof apiEntry.star !== 'undefined') {
                diff.stars = Number(apiEntry.star);
                diff.starsRounded = Math.round(Number(apiEntry.star) * 10) / 10;
                console.log(`Updated ${diff.name} stars to ${diff.stars} from API (matched entry bid/version)`);
              } else {
                console.log(`No API star entry matched for diff '${diff.name}' (bid='${diff.bid}').`);
              }
            }
          }
        } catch(e) {
          console.warn('Failed to fetch stars from API:', e);
        }
      }

      // Sort difficulties by stars ascending
      difficulties.sort((a, b) => a.stars - b.stars);

      // Read blobs
      let audioBlob = null;
      if (audioName && entries[audioName]) {
        try {
          audioBlob = await entryGetBlob(entries[audioName], guessMimeType(audioName));
        } catch (err) {
          console.warn('Failed to extract audio blob', err);
        }
      }
      let coverBlob = null;
      if (imgName && entries[imgName]) {
        try {
          coverBlob = await entryGetBlob(entries[imgName], guessMimeType(imgName));
        } catch (err) {
          console.warn('Failed to extract cover blob', err);
        }
      }

      // Check for duplicate by BeatmapSetID, BeatmapID, or matching id stored in DB
      try {
        const allMaps = await getAllMapsFromDB();
        const existing = allMaps.find(m => {
          try {
            if (beatmapSetID && ((m.id && String(m.id) === String(beatmapSetID)) || (m.beatmapSetID && String(m.beatmapSetID) === String(beatmapSetID)))) return true;
            if (beatmapID && ((m.id && String(m.id) === String(beatmapID)) || (m.beatmapID && String(m.beatmapID) === String(beatmapID)))) return true;
            return false;
          } catch(e){ return false; }
        });
        if (existing) {
          console.log('Duplicate map found, redirecting to existing', existing.id || existing.beatmapSetID || existing.beatmapID);
          return { duplicate: true, map: existing };
        }
      } catch(e) {
        console.warn('Error checking duplicates:', e);
      }

      // build map object and persist (store beatmapSetID for future duplicate checks)
      const map = {
        id: beatmapSetID || beatmapID || (title + '-' + Date.now()).replace(/\s+/g,'_'),
        beatmapSetID: beatmapSetID || null,
        beatmapID: beatmapID || null,
        title: title,
        artist: artist,
        audioBlob: audioBlob,
        coverBlob: coverBlob,
        oszBlob: file,
        difficulties: difficulties,
        previewTime: previewTime
      };

      await saveMapToDB(map);

      // render and navigate
      const pBeatmapList = document.querySelector('.beatmapListContainer');
      if (pBeatmapList) pBeatmapList.insertBefore(createBeatmapElementFromMap(map), pBeatmapList.firstChild);
      const beatmapBrowser = document.getElementById('beatmapBrowser');
      if (beatmapBrowser) { beatmapBrowser.hidden = false; document.body.classList.add('view-beatmaps'); }

      // Hide visualizer (#vizWrap) when redirecting after import (keeps UI clean)
      try { const vz = document.getElementById('vizWrap'); if (vz) vz.style.display = 'none'; } catch(e){}
      // ensure back button will restore vizWrap when leaving
      try {
        const backBtn = document.querySelector('#beatmapBrowser .backButton');
        if (backBtn) backBtn.addEventListener('click', ()=>{
          const vz = document.getElementById('vizWrap'); if (vz) vz.style.display = '';
          const infoBox = document.getElementById('beatmapInfoBox'); if (infoBox) infoBox.style.display = 'none';
        });
      } catch(e){}

      // auto-select/play (register into playlist and play)
      if (map.audioBlob) {
        const audioUrl = URL.createObjectURL(map.audioBlob);
        if (window.registerImportedTrack) {
          const idx = window.registerImportedTrack({ src: audioUrl, artist: map.artist, title: map.title });
          if (typeof idx === 'number' && window.playTrackByIndex) window.playTrackByIndex(idx);
        }
      }
      console.log('ImportOsz completed for', file.name);
      return map; // return the map object
    } catch(err) {
      console.error('import error for', file.name, err);
      return null;
    }
  }

  window.importFiles = async function(fileList){
    // Normalize input: accept a single File, FileList, DataTransferItemList, or an Array of Files
    let filesArray = [];
    if (!fileList) return;
    try {
      if (fileList instanceof File) filesArray = [fileList];
      else if (fileList instanceof FileList) filesArray = Array.from(fileList);
      else if (Array.isArray(fileList)) filesArray = fileList.slice();
      else if (fileList.items && typeof fileList.items === 'object') {
        // DataTransferItemList from a drop event
        for (let i = 0; i < fileList.items.length; i++) {
          const it = fileList.items[i];
          if (it && it.kind === 'file') {
            const f = it.getAsFile(); if (f) filesArray.push(f);
          }
        }
      } else if (fileList.files && fileList.files instanceof FileList) filesArray = Array.from(fileList.files);
      else filesArray = Array.from(fileList);
    } catch (e) {
      console.warn('importFiles: failed to normalize file list', e);
      return;
    }
    if (!filesArray.length) return;
    showLoadingOverlay();
    const results = [];
    let hasSuccessful = false;
    let hasInvalid = false;
    for (let i = 0; i < filesArray.length; i++) {
      const f = filesArray[i];
      console.log('Importing file', f.name);
      if (f.name.toLowerCase().endsWith('.osz')) {
        const result = await importOsz(f);
        results.push(result);
        if (result && !result.duplicate) hasSuccessful = true;
        else if (result && result.duplicate) hasSuccessful = true; // treat duplicate as successful for redirect
      } else {
        console.warn('unsupported file', f.name);
        hasInvalid = true;
      }
    }
    hideLoadingOverlay();
    // Show warning for invalid files
    if (hasInvalid) {
      let warningDiv = document.getElementById('importWarning');
      if (!warningDiv) {
        warningDiv = document.createElement('div');
        warningDiv.id = 'importWarning';
        warningDiv.style.position = 'fixed';
        warningDiv.style.top = '50%';
        warningDiv.style.left = '50%';
        warningDiv.style.transform = 'translate(-50%, -50%)';
        warningDiv.style.background = 'rgba(255,255,255,0.9)';
        warningDiv.style.color = '#000';
        warningDiv.style.padding = '20px';
        warningDiv.style.borderRadius = '10px';
        warningDiv.style.zIndex = '1000';
        warningDiv.style.fontSize = '18px';
        warningDiv.style.textAlign = 'center';
        document.body.appendChild(warningDiv);
      }
      warningDiv.innerText = 'Please import only .osz format files.';
      warningDiv.style.display = 'block';
      setTimeout(() => { warningDiv.style.display = 'none'; }, 5000); // hide after 5 seconds
    }
    // After import, show beatmap list and play the first successfully imported map
    if (hasSuccessful) {
      const beatmapBrowser = document.getElementById('beatmapBrowser');
      if (beatmapBrowser) { beatmapBrowser.hidden = false; document.body.classList.add('view-beatmaps'); }
      // re-render all to ensure consistent ordering
      await renderAllMaps();
      // try to auto-play the last successfully imported map
      try {
        // Find the last successful import
        let lastImportedMap = null;
        for (let i = results.length - 1; i >= 0; i--) {
          const result = results[i];
          if (result && !result.duplicate) {
            lastImportedMap = result;
            break;
          } else if (result && result.duplicate) {
            lastImportedMap = result.map; // the existing map
            break;
          }
        }
        if (lastImportedMap && lastImportedMap.audioBlob) {
          const url = URL.createObjectURL(lastImportedMap.audioBlob);
          fadeBgm(url, lastImportedMap.previewTime ? lastImportedMap.previewTime / 1000 : 0);
          window.currentPlayingMap = lastImportedMap;
          // Select it in UI
          setTimeout(() => {
            const newestItem = document.querySelector(`.beatmapItem[data-id="${lastImportedMap.id}"]`);
            if (newestItem) newestItem.click();
          }, 100);
        }
      } catch(e) { console.warn(e); }
    }
  };

