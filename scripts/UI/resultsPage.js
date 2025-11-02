(function(){
  const summaryRaw = sessionStorage.getItem("osu:lastResult");
  const sessionRaw = sessionStorage.getItem("osu:lastSession");
  let summary = null;
  let sessionInfo = null;
  try { summary = summaryRaw ? JSON.parse(summaryRaw) : null; } catch(e) { summary = null; }
  try { sessionInfo = sessionRaw ? JSON.parse(sessionRaw) : null; } catch(e) { sessionInfo = null; }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = (value == null ? '' : value);
  }

  function setGrade(grade) {
    const gradeEl = document.getElementById('result-grade');
    if (!gradeEl) return;
    const g = grade || '-';
    gradeEl.textContent = g;
    gradeEl.className = 'grade ' + String(g).toLowerCase();
  }

  async function applyBackground(mapId) {
    if (!mapId || !window.osuMapStore) return;
    try {
      const map = await window.osuMapStore.getMap(mapId);
      if (!map || !map.coverBlob) return;
      const url = URL.createObjectURL(map.coverBlob);
      document.body.style.backgroundImage = `linear-gradient(rgba(0,0,0,0.82), rgba(0,0,0,0.82)), url('${url}')`;
      document.body.dataset.bgUrl = url;
    } catch (e) {
      console.warn('Unable to set results background', e);
    }
  }

  function cleanBackground() {
    const url = document.body.dataset.bgUrl;
    if (url) {
      URL.revokeObjectURL(url);
      delete document.body.dataset.bgUrl;
    }
  }

  function wireButtons() {
    const retryBtn = document.querySelector('.btn.retry');
    const quitBtn = document.querySelector('.btn.quit');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        if (!summary || !summary.mapId) {
          window.location.href = 'index.html';
          return;
        }
        const params = new URLSearchParams({
          map: summary.mapId,
          diff: summary.diffName || '',
          bid: summary.diffBid || ''
        });
        window.location.href = `game.html?${params.toString()}`;
      });
    }
    if (quitBtn) {
      quitBtn.addEventListener('click', () => {
        sessionStorage.setItem('osu:autoOpenBeatmaps', '1');
        // Auto-select the map and difficulty when returning
        if (summary && summary.mapId) {
          const autoSelectData = {
            mapId: summary.mapId != null ? String(summary.mapId) : undefined,
            diffName: summary.diffName || undefined,
            diffBid: summary.diffBid != null ? String(summary.diffBid) : undefined
          };
          Object.keys(autoSelectData).forEach((key) => {
            if (autoSelectData[key] === undefined || autoSelectData[key] === '') {
              delete autoSelectData[key];
            }
          });
          if (autoSelectData.mapId) {
            sessionStorage.setItem('osu:autoSelectMap', JSON.stringify(autoSelectData));
          } else {
            sessionStorage.removeItem('osu:autoSelectMap');
          }
        }
        window.location.href = 'index.html';
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!summary) {
      setText('result-title', 'No recent play');
      setText('result-artist', '');
      setText('result-version', '');
      setText('result-mapper', '');
      setGrade('-');
      setText('result-score', '0');
      setText('result-acc', '0.00%');
      setText('result-err', '');
      setText('result-great', '0');
      setText('result-good', '0');
      setText('result-meh', '0');
      setText('result-miss', '0');
      setText('result-combo', '0x');
      wireButtons();
      return;
    }

    setText('result-title', summary.title || 'Unknown');
    setText('result-artist', summary.artist || '');
    setText('result-version', summary.diffName || '');
    setText('result-mapper', summary.mapper ? `mapped by ${summary.mapper}` : '');
    setGrade(summary.rank);
    const scoreValue = typeof summary.score === 'number' ? summary.score : parseInt(summary.score || '0', 10) || 0;
    setText('result-score', scoreValue.toLocaleString());
    const accValue = Number(summary.accuracy || 0);
    setText('result-acc', `${accValue.toFixed(2)}%`);
    setText('result-err', summary.errorText || '');
    setText('result-great', String((summary.counts && summary.counts.great) || 0));
    setText('result-good', String((summary.counts && summary.counts.good) || 0));
    setText('result-meh', String((summary.counts && summary.counts.meh) || 0));
    setText('result-miss', String((summary.counts && summary.counts.miss) || 0));
    setText('result-combo', `${summary.combo || 0}x`);
    const modsEl = document.getElementById('result-mods');
    if (modsEl) modsEl.textContent = summary.mods || '';
    const fcEl = document.getElementById('result-fc');
    if (fcEl) fcEl.style.visibility = summary.fullCombo ? 'visible' : 'hidden';

    applyBackground(summary.mapId);
    wireButtons();
  });

  window.addEventListener('beforeunload', cleanBackground);
})();


