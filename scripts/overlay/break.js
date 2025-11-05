export default (function () {
  // one-time styles
  (function ensureStyle() {
    if (document.getElementById('break-overlay-style')) return;
    const style = document.createElement('style');
    style.id = 'break-overlay-style';
    style.textContent = `
@font-face{
  font-family:'QuicksandVar';
  src:url('fonts/Quicksand-VariableFont_wght.ttf') format('truetype');
  font-weight:100 900; font-style:normal; font-display:swap;
}
.break-overlay-root{
  position:absolute;
  /* bounds (left/top/width/height) are set at runtime to match playfield */
  z-index:10001;
  pointer-events:none;
  display:none;
  opacity:0;
  transition:opacity .18s linear;
  font-family:'QuicksandVar',system-ui,sans-serif;
  color:#fff;
  text-shadow:0 1px 2px rgba(0,0,0,.6);
}
.break-overlay-center{
  position:absolute; left:50%; top:50%;
  transform:translate(-50%,-50%);
  text-align:center;
}
.break-number{
  font-weight:800; font-size:56px; line-height:1;
}
.break-line{
  position:absolute; left:50%;
  /* sit just under the number regardless of playfield location */
  top:calc(50% + 56px);
  transform:translateX(-50%);
  height:6px; width:400px;
  background:rgba(255,255,255,.25);
  border-radius:999px; overflow:hidden;
}
.break-line-fill{
  position:absolute; left:50%; top:0; bottom:0;
  transform:translateX(-50%);
  width:0px; background:#fff; border-radius:999px;
}
`;
    document.head.appendChild(style);
  })();

  class BreakOverlay {
    constructor() {
      this.fadetime = 200;
      this.appearthreshold = 1500;
      this.visible = false;
      this.alpha = 0;

      // root
      this._root = document.createElement('div');
      this._root.className = 'break-overlay-root';

      // centered number
      this._center = document.createElement('div');
      this._center.className = 'break-overlay-center';
      this._num = document.createElement('div');
      this._num.className = 'break-number';
      this._num.textContent = '';
      this._center.appendChild(this._num);
      this._root.appendChild(this._center);

      // line (bar)
      this._line = document.createElement('div');
      this._line.className = 'break-line';
      this._lineFill = document.createElement('div');
      this._lineFill.className = 'break-line-fill';
      this._line.appendChild(this._lineFill);
      this._root.appendChild(this._line);

      this.starttime = 0;
      this.nextapproachtime = 0;
      this._baseWidth = 400;
    }

    /** Mount into host (e.g., #game-area) */
    mount(host) {
      const parent = host || document.getElementById('game-area') || document.body;
      if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
      parent.appendChild(this._root);
    }

    /** NEW: force the root to match the playfield box (so the center is correct) */
    setBounds(x, y, w, h) {
      Object.assign(this._root.style, {
        left: `${Math.round(x)}px`,
        top: `${Math.round(y)}px`,
        width: `${Math.round(w)}px`,
        height: `${Math.round(h)}px`
      });
      // responsive line width
      this._baseWidth = Math.min(600, Math.max(360, w * 0.6));
      this._line.style.width = this._baseWidth + 'px';
    }

    /** Backwards compat */
    resize(windowfield) {
      if (!windowfield) return;
      const w = windowfield.width || 0, h = windowfield.height || 0;
      // keep current left/top; just adjust w/h
      const rect = this._root.getBoundingClientRect();
      this.setBounds(rect.left, rect.top, w, h);
    }

    countdown(nextapproachtime, time) {
      if ((nextapproachtime - time) > this.appearthreshold && !this.visible) {
        this.visible = true;
        this._root.style.display = 'block';
        this.starttime = time;
        this.nextapproachtime = nextapproachtime;
      }
      if (!this.visible) return;

      if (time >= this.nextapproachtime) {
        this.visible = false;
        this._root.style.opacity = '0';
        this._root.style.display = 'none';
        return;
      }

      const t = this.nextapproachtime - time;
      const total = this.nextapproachtime - this.starttime;
      const ratio = Math.max(0, Math.min(1, t / Math.max(1,total)));

      this._num.textContent = Math.ceil(t / 1000).toString();
      this._lineFill.style.width = Math.max(0, this._baseWidth * ratio) + 'px';

      const a = Math.max(0, Math.min(1, Math.min(t, time - this.starttime - 500) / this.fadetime));
      this.alpha = a;
      this._root.style.opacity = String(this.alpha);
    }

    destroy() {
      this._root?.parentNode?.removeChild(this._root);
      this._root = this._center = this._num = null;
      this._line = this._lineFill = null;
    }
  }

  return BreakOverlay;
})();
