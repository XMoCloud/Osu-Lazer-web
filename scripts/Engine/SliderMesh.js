define([], function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  // Fixed styling per your request
  const CFG = {
    borderColor: "#ffffff",   // pure white border
    bodyColor: "rgba(0,0,0,0.35)", // transparent black inner
    borderWidthFrac: 0.128,   // keep the proportion from original
  };

  function pathFromPoints(points) {
    if (!points || !points.length) return "";
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) d += ` L ${points[i].x} ${points[i].y}`;
    return d;
  }

  class SliderMesh {
    /**
     * @param {Object} curve  { curve:[{x,y,t}...], pointAt(t) }
     * @param {number} radius osu units
     * @param {number} _tintId unused (kept for API compatibility)
     * @param {SVGSVGElement} svgRoot (viewBox 0 0 512 384)
     */
    constructor(curve, radius, _tintId, svgRoot) {
      this.curve = curve;
      this.radius = radius;
      this._alpha = 0;

      // container
      this.g = document.createElementNS(SVG_NS, "g");
      this.g.setAttribute("opacity", "0");
      if (svgRoot) svgRoot.appendChild(this.g);

      const d = pathFromPoints(curve.curve);

      // Border (under)
      this.border = document.createElementNS(SVG_NS, "path");
      this.border.setAttribute("d", d);
      this.border.setAttribute("fill", "none");
      this.border.setAttribute("stroke", CFG.borderColor);
      this.border.setAttribute("stroke-linecap", "round");
      this.border.setAttribute("stroke-linejoin", "round");
      this.border.setAttribute("stroke-width", String(2 * radius)); // full diameter
      this.g.appendChild(this.border);

      // Inner (over)
      this.inner = document.createElementNS(SVG_NS, "path");
      this.inner.setAttribute("d", d);
      this.inner.setAttribute("fill", "none");
      this.inner.setAttribute("stroke", CFG.bodyColor);
      this.inner.setAttribute("stroke-linecap", "round");
      this.inner.setAttribute("stroke-linejoin", "round");
      const innerPortion = 1 - CFG.borderWidthFrac;
      this.inner.setAttribute("stroke-width", String(2 * radius * innerPortion));
      this.inner.setAttribute("opacity", "1");
      this.g.appendChild(this.inner);
    }

    // Kept to match previous API; now a no-op except keeping compatibility.
    static initialize(/*colors, radius, transform, SliderTrackOverride, SliderBorder*/) {}

    set alpha(a) {
      this._alpha = a;
      if (this.g) this.g.setAttribute("opacity", String(a));
    }
    get alpha() { return this._alpha; }

    destroy() {
      try { this.g?.parentNode?.removeChild(this.g); } catch(e) {}
      this.g = this.border = this.inner = null;
    }
  }

  return SliderMesh;
});
