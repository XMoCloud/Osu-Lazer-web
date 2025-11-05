export default (function() {
    // Inline of CurveType used by Bezier2
    function CurveType() {
        // Points along the curve
        this.curve = [];
        // Distance between a given point and the previous point
        this.curveDistance = [];
        // Number of points along this curve
        this.ncurve = 0;
        // Total distances of this curve
        this.totalDistance = 0;
    }
    CurveType.prototype.init = function init(approxLength) {
        // Subdivide the curve
        this.ncurve = Math.floor(approxLength/5) + 2;
        for (var i = 0; i < this.ncurve; i++) {
            this.curve.push(this.pointAt(i / (this.ncurve - 1)));
        }
        // Find distance of each point from the previous point
        for (var j = 0; j < this.ncurve; j++) {
            if (j === 0) {
                this.curveDistance.push(0);
            } else {
                var dx = this.curve[j].x - this.curve[j-1].x;
                var dy = this.curve[j].y - this.curve[j-1].y;
                this.curveDistance.push(Math.hypot(dx, dy));
                this.totalDistance += this.curveDistance[j];
            }
        }
    };

    // Adapted from Bezier2.java from github://itdelatrisu/opsu
    function Bezier2(points) {
        CurveType.call(this);

        this.points = points;

        var approxLength = 0;
        for (var i = 0; i < points.length - 1; i++) {
            var x = points[i].x - points[i + 1].x;
            var y = points[i].y - points[i + 1].y;
            approxLength += Math.sqrt(x * x + y * y);
        }
        this.init(approxLength);
    }
    // Inherit from CurveType
    Bezier2.prototype = Object.create(CurveType.prototype);
    Bezier2.prototype.constructor = Bezier2;
    // Instance methods
    Bezier2.prototype.pointAt = function(t) {
        var c = { x: 0, y: 0 };
        var n = this.points.length - 1;
        for (var i = 0; i <= n; i++) {
            var b = Bezier2.bernstein(i, n, t);
            c.x += this.points[i].x * b;
            c.y += this.points[i].y * b;
        }
        return c;
    }
    // Static methods
    Bezier2.bernstein = function bernstein(i, n, t) {
        return Bezier2.binomialCoefficient(n, i) * Math.pow(t, i) * Math.pow(1 - t, n - i);
    }
    Bezier2.binomialCoefficient = function binomialCoefficient(n, k) {
        if (k < 0 || k > n) {
            return 0;
        }
        if (k == 0 || k == n) {
            return 1;
        }
        k = Math.min(k, n - k);
        var c = 1;
        for (var i = 0; i < k; i++) {
            c = c * (n - i) / (i + 1);
        }
        return c;
    }
    return Bezier2;
})();
