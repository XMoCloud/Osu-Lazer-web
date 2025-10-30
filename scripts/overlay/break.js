define([], function () {
  // Inject font + styles once
  (function ensureStyle() {
    if (document.getElementById('break-overlay-style')) return;
    const css = `
@font-face {
  font-family: 'QuicksandVar';
  src: url('fonts/Quicksand-VariableFont_wght.ttf') format('truetype');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
.break-overlay-root {
  position: absolute; inset: 0;
  z-index: 10001;
  pointer-events: none;
  display: none;               /* hidden until countdown begins */
  opacity: 0;                  /* fade via JS */
  transition: opacity 0.2s linear;
  font-family: 'QuicksandVar', system-ui, sans-serif;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0,0,0,.6);
}
.break-overlay-center {
  position: absolute; left: 50%; top: 45%;
  transform: translate(-50%, -50%);
  text-align: center;
}
.break-number {
  font-weight: 800;
  font-size: 56px;
  line-height: 1;
}
.break-line {
  position: absolute; left: 50%; top: calc(45% + 48px);
  transform: translateX(-50%);
  height: 6px;
  width: 400px;                /* default; will be resized by JS */
  background: rgba(255,255,255,.25); /* track */
  border-radius: 999px;
  overflow: hidden;
}
.break-line-fill {
  position: absolute; left: 50%; top: 0; bottom: 0;
  transform: translateX(-50%);
  width: 0px;
  background: #ffffff;         /* shrinking white bar */
  border-radius: 999px;
}
`;
    const style = document.createElement('style');
    style.id = 'break-overlay-style';
    style.textContent = css;
    document.head.appendChild(style);
  })();

  class BreakOverlay {
    /**
     * @param {{width:number,height:number}} windowfield
     */
    constructor(windowfield) {
      this.fadetime = 200;
      this.appearthreshold = 1500; // ms before nextapproachtime to appear
      this.visible = false;
      this.alpha = 0;

      this.field = windowfield || { width: innerWidth, height: innerHeight };

      // Root (not attached yet—call mount())
      this._root = document.createElement('div');
      this._root.className = 'break-overlay-root';

      // Centered number
      this._center = document.createElement('div');
      this._center.className = 'break-overlay-center';

      this._num = document.createElement('div');
      this._num.className = 'break-number';
      this._num.textContent = '';

      this._center.appendChild(this._num);
      this._root.appendChild(this._center);

      // Line (track + fill)
      this._line = document.createElement('div');
      this._line.className = 'break-line';
      this._lineFill = document.createElement('div');
      this._lineFill.className = 'break-line-fill';
      this._line.appendChild(this._lineFill);
      this._root.appendChild(this._line);

      // Timers
      this.starttime = 0;
      this.nextapproachtime = 0;
      this._baseWidth = 400; // will be recalculated in resize()
      this.resize(this.field);
    }

    // Mount inside #game-area (or body)
    mount(parent) {
      const host = parent || document.getElementById('game-area') || document.body;
      const cs = getComputedStyle(host);
      if (cs.position === 'static') host.style.position = 'relative';
      host.appendChild(this._root);
    }

    resize(windowfield) {
      this.field = windowfield || { width: innerWidth, height: innerHeight };

      // Choose a responsive max width for the line (like 60% of width, cap at 600)
      this._baseWidth = Math.min(Math.max(400, this.field.width * 0.6), 600);
      this._line.style.width = this._baseWidth + 'px';

      // Vert positions (CSS uses top:45%); if you want perfect center, tweak here
      // No additional math required—the CSS layout handles it.
    }

    // Show countdown when time until nextapproachtime crosses appearthreshold.
    // time and nextapproachtime are in ms (same as original)
    countdown(nextapproachtime, time) {
      // If far enough from the next approach and currently hidden → show & set start
      if ((nextapproachtime - time) > this.appearthreshold && !this.visible) {
        this.visible = true;
        this._root.style.display = 'block';
        this.starttime = time;
        this.nextapproachtime = nextapproachtime;
      }

      if (!this.visible) return;

      // Hide when we reach the approach time
      if (time >= this.nextapproachtime) {
        this.visible = false;
        this._root.style.opacity = '0';
        this._root.style.display = 'none';
        return;
      }

      // Remaining time
      const t = this.nextapproachtime - time;
      const total = this.nextapproachtime - this.starttime;
      const ratio = Math.max(0, Math.min(1, t / total));

      // Update number (ceil seconds)
      this._num.textContent = Math.ceil(t / 1000).toString();

      // Update bar: shrink from both sides (centered)
      const currentWidth = Math.max(0, this._baseWidth * ratio);
      this._lineFill.style.width = currentWidth + 'px';

      // Fade in/out alpha like original formula:
      // alpha = clamp( min(t, time - start - 500) / fadetime )
      const a = Math.max(0, Math.min(1, Math.min(t, time - this.starttime - 500) / this.fadetime));
      this.alpha = a;
      this._root.style.opacity = String(this.alpha);
    }

    destroy() {
      if (this._root && this._root.parentNode) this._root.parentNode.removeChild(this._root);
      this._root = null;
      this._center = this._num = null;
      this._line = this._lineFill = null;
    }
  }

  return BreakOverlay;
});
