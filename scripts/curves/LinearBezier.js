import Bezier2 from "./Bezier2.js";
export default (function() {
    // Inline of EqualDistanceMultiCurve and its tiny dependency (lerp)
    const CURVE_POINTS_SEPERATION = 3;
    function lerp(a, b, t) { return a * (1 - t) + b * t; }

    class EqualDistanceMultiCurve {
        constructor(hit) {
            this.hitObject = hit;
            this.ncurve = 0;
            this.startAngle = 0;
            this.endAngle = 0;
            this.curve = [];
        }
        init(curves) {
            this.ncurve = Math.floor(this.hitObject.pixelLength / CURVE_POINTS_SEPERATION) + 1;
            this.curve = [];

            let distanceAt = 0; // accumulated length of new curve
            let curPoint = 0;
            let curCurveIndex = 0;
            let curCurve = curves[0]; // current pointer of raw curve array
            let lastCurve = curCurve.curve[0];
            let lastDistanceAt = 0;

            const pixelLength = this.hitObject.pixelLength; // expected value of length
            if (pixelLength < 0) console.error("osu curve: negative slider length");
            for (let i = 0; i <= this.ncurve; i++) {
                const prefDistance = i * pixelLength / this.ncurve; // expected current accumulated length
                while (distanceAt < prefDistance) {
                    lastDistanceAt = distanceAt;
                    lastCurve = curCurve.curve[curPoint];
                    curPoint++;

                    if (curPoint >= curCurve.ncurve) {
                        if (curCurveIndex < curves.length - 1) {
                            curCurveIndex++;
                            curCurve = curves[curCurveIndex];
                            curPoint = 0;
                        } else {
                            curPoint = curCurve.ncurve - 1;
                            if (lastDistanceAt === distanceAt) {
                                // If the raw curve length is slightly shorter than expected pixel length,
                                // just proceed silently. This happens on some maps due to control point rounding.
                                // out of points even though the preferred distance hasn't been reached
                                break;
                            }
                        }
                    }
                    distanceAt += curCurve.curveDistance[curPoint];
                }
                const thisCurve = curCurve.curve[curPoint];

                // linear interpolate between lastCurve & thisCurve
                if (lastCurve === thisCurve) {
                    this.curve[i] = thisCurve;
                } else {
                    const EPSILON = 0.001;
                    if (Math.abs(distanceAt - lastDistanceAt) < EPSILON) {
                        // Fall back to a simple average along this segment
                        this.curve[i] = {
                            x: (lastCurve.x + thisCurve.x) / 2,
                            y: (lastCurve.y + thisCurve.y) / 2,
                            t: i / this.ncurve
                        };
                    } else {
                        const tt = (prefDistance - lastDistanceAt) / (distanceAt - lastDistanceAt);
                        this.curve[i] = {
                            x: lerp(lastCurve.x, thisCurve.x, tt),
                            y: lerp(lastCurve.y, thisCurve.y, tt)
                        };
                        this.curve[i].t = i / this.ncurve;
                    }
                }
            }
        }
        pointAt(t) {
            const indexF = t * this.ncurve;
            const index = Math.floor(indexF);
            if (index >= this.ncurve) { // overflowing or at exact endpoint
                return this.curve[this.ncurve];
            } else {
                // linear interpolation between two points
                const poi = this.curve[index];
                const poi2 = this.curve[index + 1];
                const tt = indexF - index;
                return {
                    x: lerp(poi.x, poi2.x, tt),
                    y: lerp(poi.y, poi2.y, tt)
                };
            }
        }
    }

    class LinearBeizer extends EqualDistanceMultiCurve {
        constructor(hit, line) {
            super(hit); // calls the EqualDistanceMultiCurve constructor

            let beziers = [];
            let points = [];
            let lastPoi = null;
            // Loop through keyframes (starting at -1 for the initial point)
            for (let i = -1; i < hit.keyframes.length; i++) {
                let tpoi = (i !== -1) ? hit.keyframes[i] : { x: hit.x, y: hit.y };
                if (line) {
                    if (lastPoi !== null) {
                        points.push(tpoi);
                        beziers.push(new Bezier2(points));
                        points = [];
                    }
                } else if (lastPoi !== null && tpoi.x === lastPoi.x && tpoi.y === lastPoi.y) {
                    if (points.length >= 2) {
                        beziers.push(new Bezier2(points));
                    }
                    points = [];
                }
                points.push(tpoi);
                lastPoi = tpoi;
            }
            if (!line && points.length >= 2) {
                beziers.push(new Bezier2(points));
                points = [];
            }
            // Use the inherited init method to set up the curve.
            this.init(beziers);
        }
    }
    return LinearBeizer;
})();
