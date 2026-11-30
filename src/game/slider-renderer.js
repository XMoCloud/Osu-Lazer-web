export default (function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  /* Proportions of osu!'s legacy slider body (lazer LegacySliderBody), measured
   * from the outer edge (0) to the centre line (1) of the full 2r-wide body. */
  const SHADOW_PORTION = 1 - 59 / 64;   // soft dark rim outside the border
  const BORDER_PORTION = 0.128;         // border ring
  const BANDS = 6;                      // gradient steps: enough that no single band reads as a stripe
  const CENTRE_LIFT = 0.25;             // lazer uses 0.5; halved so the centre stays close to the track colour

  const rgb = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
  const darken = (c, amount) => c.map(v => v / (1 + amount));
  // osu!'s lighten(): amount is halved, then each channel is pushed towards white.
  const lighten = (c, amount) => { amount *= 0.5; return c.map(v => Math.min(255, v * (1 + 0.5 * amount) + 255 * amount)); };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  function pathFromPoints(points) {
    if (!points || !points.length) return "";
    let d = `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
    for (let i = 1; i < points.length; i++) d += `L${points[i].x.toFixed(2)} ${points[i].y.toFixed(2)}`;
    return d;
  }
  function pathLength(points) {
    let length = 0;
    for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    return length;
  }

  class SliderMesh {
    /* style: { track:[r,g,b], border:[r,g,b], bodyAlpha } */
    constructor(curve, radius, style, svgRoot) {
      this.curve = curve;
      this.radius = radius;
      this._alpha = 0;
      this._progress = 1;
      const track = style?.track || [255, 255, 255];
      const border = style?.border || [255, 255, 255];
      // osu! draws the legacy track at 70% opacity with an opaque border.
      const alpha = style?.bodyAlpha ?? 0.7;
      const outer = darken(track, 0.1);
      const inner = lighten(track, CENTRE_LIFT);

      this.g = document.createElementNS(SVG_NS, "g");
      this.g.setAttribute("opacity", "0");
      this.g.setAttribute("fill", "none");
      this.g.setAttribute("stroke-linecap", "round");
      this.g.setAttribute("stroke-linejoin", "round");
      if (svgRoot) svgRoot.appendChild(this.g);

      const d = pathFromPoints(curve.curve);
      this.length = Math.max(1, pathLength(curve.curve));
      const diameter = 2 * radius;
      const bodyWidth = diameter * (1 - SHADOW_PORTION - BORDER_PORTION);
      const stroke = (parent, colour, width, opacity) => {
        const path = document.createElementNS(SVG_NS, "path");
        path.setAttribute("d", d);
        path.setAttribute("stroke", colour);
        path.setAttribute("stroke-width", width.toFixed(2));
        if (opacity != null) path.setAttribute("stroke-opacity", String(opacity));
        parent.appendChild(path);
        return path;
      };
      // The border (and soft shadow) are masked to the ring outside the body, so
      // the translucent body shows the playfield behind it, not the border colour.
      // The mask lives inside the group so it inherits the snaking dash pattern.
      const mask = document.createElementNS(SVG_NS, "mask");
      mask.id = `slider-mask-${++SliderMesh.count}`;
      mask.setAttribute("maskUnits", "userSpaceOnUse");
      const xs = curve.curve.map(p => p.x), ys = curve.curve.map(p => p.y);
      mask.setAttribute("x", (Math.min(...xs) - diameter).toFixed(1));
      mask.setAttribute("y", (Math.min(...ys) - diameter).toFixed(1));
      mask.setAttribute("width", (Math.max(...xs) - Math.min(...xs) + 2 * diameter).toFixed(1));
      mask.setAttribute("height", (Math.max(...ys) - Math.min(...ys) + 2 * diameter).toFixed(1));
      stroke(mask, "#fff", diameter);
      stroke(mask, "#000", bodyWidth);
      this.g.appendChild(mask);
      const ring = document.createElementNS(SVG_NS, "g");
      ring.setAttribute("mask", `url(#${mask.id})`);
      stroke(ring, "#000", diameter, 0.25);
      stroke(ring, rgb(border), diameter * (1 - SHADOW_PORTION));
      this.g.appendChild(ring);
      // Gradient bands are opaque among themselves; the group applies the 70%.
      const body = document.createElementNS(SVG_NS, "g");
      body.setAttribute("opacity", String(alpha));
      for (let band = 0; band < BANDS; band++) {
        const t = band / BANDS;
        stroke(body, rgb(mix(outer, inner, t + 0.5 / BANDS)), bodyWidth * (1 - t));
      }
      this.g.appendChild(body);
    }

    set alpha(a) {
      if (this._alpha === a) return;
      this._alpha = a;
      if (this.g) this.g.setAttribute("opacity", a.toFixed(3));
    }
    get alpha() { return this._alpha; }

    /* Snaking: reveal the first `p` (0..1) of the path. Dash attributes are
     * inherited, so one attribute write updates every stroke. */
    set progress(p) {
      p = Math.max(0, Math.min(1, p));
      if (this._progress === p || !this.g) return;
      this._progress = p;
      if (p >= 1) { this.g.removeAttribute("stroke-dasharray"); this.g.removeAttribute("stroke-dashoffset"); return; }
      const visible = Math.max(0.01, this.length * p);
      this.g.setAttribute("stroke-dasharray", `${visible.toFixed(2)} ${(this.length + 2 * this.radius).toFixed(2)}`);
      this.g.setAttribute("stroke-dashoffset", "0");
    }
    get progress() { return this._progress; }

    destroy() {
      try { this.g?.parentNode?.removeChild(this.g); } catch (e) {}
      this.g = null;
    }
  }

  SliderMesh.count = 0;
  SliderMesh.colours = { darken, lighten, mix };
  return SliderMesh;
})();
