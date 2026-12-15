import { Vec2 } from "./vec2.js";
import { BezierCurve } from "./bezierCurve.js";

// One curve drawn by the user: a chain of Bezier curves.
// Consecutive Bezier curves share their joint: curves[i].d === curves[i + 1].a
export class Path {
    curves: BezierCurve[] = [];
    // Points added since the last complete Bezier curve
    pendingPoints: Vec2[] = [];

    // All points in drawing order. Index 3i is a main point (anchor), the others are handles.
    points(): Vec2[] {
        const points = this.curves.flatMap(({ a, b, c, d }, i) => i === 0 ? [a, b, c, d] : [b, c, d]);
        return points.concat(this.pendingPoints);
    }

    // Index of the last main point
    lastAnchor(): number {
        return 3 * this.curves.length;
    }

    // Closed means that the last curve ends where the first one starts.
    isClosed(): boolean {
        const n = this.curves.length;
        return n >= 2 && this.curves[0].a.distanceTo(this.curves[n - 1].d) < 1e-5;
    }

    isEmpty(): boolean {
        return this.curves.length === 0 && this.pendingPoints.length === 0;
    }
}
