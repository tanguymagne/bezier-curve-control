import { Vec2 } from "./vec2.js";
import { Continuity } from "./state.js";

// Cubic Bezier curve with control points a, b, c, d.
export class BezierCurve {
    // Curvature imposed by the user at a (t = 0) and d (t = 1); null keeps the natural one.
    curvatureStart: number | null = null;
    curvatureEnd: number | null = null;
    // Continuity at a, with the previous curve of the path (the last one if the path is closed)
    continuity = Continuity.FREE;

    constructor(public a: Vec2, public b: Vec2, public c: Vec2, public d: Vec2) { }

    evaluate(t: number): Vec2 {
        const s = 1 - t;
        return Vec2.combine([s * s * s, this.a], [3 * s * s * t, this.b], [3 * s * t * t, this.c], [t * t * t, this.d]);
    }

    firstDerivative(t: number): Vec2 {
        const s = 1 - t;
        return Vec2.combine(
            [3 * s * s, this.b.sub(this.a)],
            [6 * s * t, this.c.sub(this.b)],
            [3 * t * t, this.d.sub(this.c)]
        );
    }

    secondDerivative(t: number): Vec2 {
        return Vec2.combine(
            [6 * (1 - t), Vec2.combine([1, this.c], [-2, this.b], [1, this.a])],
            [6 * t, Vec2.combine([1, this.d], [-2, this.c], [1, this.b])]
        );
    }

    tangent(t: number): Vec2 {
        const derivative = this.firstDerivative(t);
        if (derivative.norm() === 0) {
            // a handle lies on its end point: use the direction just next to it
            if (t === 0) return this.tangent(0.0001);
            if (t === 1) return this.tangent(0.9999);
        }
        return derivative.normalize();
    }

    // Left normal
    normal(t: number): Vec2 {
        return this.tangent(t).perp();
    }

    // Signed curvature
    curvature(t: number): number {
        const d1 = this.firstDerivative(t);
        const speed = d1.norm();
        return speed === 0 ? 0 : d1.cross(this.secondDerivative(t)) / speed ** 3;
    }

    // Approximate distance from p to the curve, measured on a polyline through samples
    distanceTo(p: Vec2, samples: number = 64): number {
        let distance = Infinity;
        let previous = this.a;
        for (let i = 1; i <= samples; i++) {
            const next = this.evaluate(i / samples);
            distance = Math.min(distance, p.distanceToSegment(previous, next));
            previous = next;
        }
        return distance;
    }

    // Curvature wanted at an end point: the imposed one if any, else the natural one.
    targetCurvature(t: 0 | 1): number {
        const imposed = t === 0 ? this.curvatureStart : this.curvatureEnd;
        return imposed ?? this.curvature(t);
    }
}
