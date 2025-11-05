export default (function () {
  // Inject font + styles once
  (function ensureStyle() {
    if (document.getElementById('loading-menu-style')) return;
    const css = `
@font-face {
  font-family: 'QuicksandVar';
  src: url('fonts/Quicksand-VariableFont_wght.ttf') format('truetype');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
.loading-menu-root {
  position: absolute;
  inset: 0;
  z-index: 9998;
  pointer-events: none;
  opacity: 1;
  transition: opacity 0.2s linear;
}
.loading-menu-bg {
  position: absolute; left: 50%; top: 50%;
  transform-origin: 50% 50%;
  opacity: 0.8; pointer-events: none;
  image-rendering: auto;
}
.loading-menu-text {
  position: absolute; left: 50%;
  transform: translateX(-50%);
  color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6);
  font-family: 'QuicksandVar', system-ui, sans-serif;
  font-weight: 600; white-space: pre;
  pointer-events: none;
}
.loading-menu-title { font-size: 24px; }
.loading-menu-sub   { font-size: 14px; }
  .loading-menu-dot {
  position: absolute; left: 50%; top: 50%;
  width: 36px; height: 36px;
  transform-origin: 50% 50%;
  pointer-events: none;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  border: 4px solid rgba(255,255,255,0.95);
  border-top-color: rgba(255,255,255,0.15);
  box-sizing: border-box;
  animation: loading-spin 1s linear infinite;
}

@keyframes loading-spin {
  from { transform: translate(-50%, -50%) rotate(0deg); }
  to   { transform: translate(-50%, -50%) rotate(360deg); }
}
`;
    const style = document.createElement('style');
    style.id = 'loading-menu-style';
    style.textContent = css;
    document.head.appendChild(style);
  })();

  return class LoadingMenu {
    constructor(windowfield, track) {
      this.fadetime = 200;
      this.alpha = 1;
      this.hidden = false;
      this.visible = true;
      this.t0 = 0;

      // create a root container but DON'T attach to document yet
      this._root = document.createElement('div');
      this._root.className = 'loading-menu-root';

      // background (rotated/scale like PIXI)
      this.bg = document.createElement('img');
      this.bg.className = 'loading-menu-bg';
      this.bg.src = 'sprites/hpbarright.png';
      this._bgScaleX = 0.6;
      this._bgScaleY = 500;
      this.bg.style.transform = `translate(-50%, -50%) rotate(90deg) scale(${this._bgScaleX}, ${this._bgScaleY})`;
      this._root.appendChild(this.bg);

      const meta = (track && track.metadata) || {};
      this.titletext  = this._makeText('loading-menu-text loading-menu-title', meta.Title || '-');
      this.artisttext = this._makeText('loading-menu-text loading-menu-sub',   meta.Artist || '-');
      this.versiontext= this._makeText('loading-menu-text loading-menu-sub',   meta.Version || '-');
      this.sourcetext = this._makeText('loading-menu-text loading-menu-sub',   `Source: ${meta.Source || '-'}`);
      this.mappertext = this._makeText('loading-menu-text loading-menu-sub',   `Mapper: ${meta.Creator || '-'}`);

  // Use a CSS-based circular spinner instead of a rotating PNG
  this.loading = document.createElement('div');
  this.loading.className = 'loading-menu-dot';
  this._root.appendChild(this.loading);

      this.resize(windowfield || { width: window.innerWidth, height: window.innerHeight });
    }

    // NEW: let playback choose where to attach (default: #game-area or body)
    mount(parent) {
      const host = parent || document.getElementById('game-area') || document.body;
      // ensure host is relatively positioned so absolute children fit
      const cs = getComputedStyle(host);
      if (cs.position === 'static') host.style.position = 'relative';
      host.appendChild(this._root);
    }

    _makeText(cls, txt) {
      const el = document.createElement('div');
      el.className = cls;
      el.textContent = txt;
      this._root.appendChild(el);
      return el;
    }

    resize(windowfield) {
      const w = windowfield.width, h = windowfield.height;

      // center bg
      this.bg.style.left = (w/2) + 'px';
      this.bg.style.top  = (h/2) + 'px';
      this.bg.style.transform = `translate(-50%, -50%) rotate(90deg) scale(${this._bgScaleX}, ${this._bgScaleY})`;

      const centerX = (w/2) + 'px';
      this.titletext.style.left   = centerX;
      this.titletext.style.top    = (h/2 - 90) + 'px';

      this.artisttext.style.left  = centerX;
      this.artisttext.style.top   = (h/2 - 60) + 'px';

      this.versiontext.style.left = centerX;
      this.versiontext.style.top  = (h/2 + 60) + 'px';

      this.sourcetext.style.left  = centerX;
      this.sourcetext.style.top   = (h/2 + 85) + 'px';

      this.mappertext.style.left  = centerX;
      this.mappertext.style.top   = (h/2 + 110) + 'px';

      this.loading.style.left = centerX;
      this.loading.style.top  = (h/2) + 'px';
    }

    hide() { this.hidden = true; }

    updateloading(/*timestamp*/) {
      // No-op: spinner is animated with CSS now.
    }

    update(timestamp) {
      if (!this.visible) return;

      if (!this.hidden) {
        this._root.style.opacity = '1';
        this.updateloading(timestamp);
        return;
      }

      if (!this.t0) this.t0 = timestamp;
      const dt = timestamp - this.t0;
      if (dt > this.fadetime) {
        this.alpha = 0;
        this.visible = false;
        this._root.style.opacity = '0';
        this._root.style.display = 'none';
      } else {
        this.alpha = 1 - dt / this.fadetime;
        this._root.style.opacity = String(this.alpha);
      }
    }

    destroy() {
      if (this._root && this._root.parentNode) this._root.parentNode.removeChild(this._root);
      this._root = null;
      this.bg = this.loading = this.titletext = this.artisttext =
        this.versiontext = this.sourcetext = this.mappertext = null;
    }
  };
})();
