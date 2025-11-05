// Minimal engine bootstrap: ensure ZIP shim is present, then import init modules.
(function(){
  'use strict';

  if (window.ensureGameEngineLoaded) return;

  function loadScriptOnce(src){
    return new Promise((resolve, reject)=>{
      // If already loaded, resolve
      if (src.includes('minizip.js') && window.zip && window.zip.fs && typeof window.zip.fs.FS === 'function') {
        return resolve();
      }
      const s = document.createElement('script');
      s.onload = ()=>resolve();
      s.onerror = (e)=>reject(e);
      s.src = src;
      document.head.appendChild(s);
    });
  }

  let enginePromise = null;
  window.ensureGameEngineLoaded = function ensureGameEngineLoaded(){
    if (enginePromise) return enginePromise;
    enginePromise = (async ()=>{
      // Ensure minimal ZIP reader is available
      if (!(window.zip && window.zip.fs && typeof window.zip.fs.FS === 'function')){
        await loadScriptOnce('scripts/loaders/minizip.js');
      }
      // Import core modules (parser + renderer + assets setup)
      try {
        await import('./initgame.js');
      } catch (e) {
        console.error('Failed to import initgame module:', e);
      }
      // Wait briefly until globals are set by initgame
      const t0 = performance.now();
      while (!(window.Osu && window.Playback)){
        if (performance.now() - t0 > 2000) break;
        await new Promise(r=>setTimeout(r, 10));
      }
      return;
    })();
    return enginePromise;
  };

  // Preload on DOM ready for snappier UX
  window.addEventListener('DOMContentLoaded', function(){
    try { window.ensureGameEngineLoaded(); } catch(_) {}
  });
})();
