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

// ---------- helpers ----------

function lerp(u: Vec2, v: Vec2, t: number): Vec2 {
    return Vec2.combine([1 - t, u], [t, v]);
}

// de Casteljau: same shape, two curves, sharing the split point object
function splitAt(curve: BezierCurve, t: number): [BezierCurve, BezierCurve] {
    const ab = lerp(curve.a, curve.b, t);
    const bc = lerp(curve.b, curve.c, t);
    const cd = lerp(curve.c, curve.d, t);
    const abc = lerp(ab, bc, t);
    const bcd = lerp(bc, cd, t);
    const m = lerp(abc, bcd, t);
    return [new BezierCurve(curve.a, ab, abc, m), new BezierCurve(m, bcd, cd, curve.d)];
}

// Cumulative arc length at samples/n, for n + 1 samples
function lengthTable(curve: BezierCurve, n = 64): number[] {
    const table = [0];
    let previous = curve.a;
    for (let i = 1; i <= n; i++) {
        const next = curve.evaluate(i / n);
        table.push(table[i - 1] + next.distanceTo(previous));
        previous = next;
    }
    return table;
}

function paramAtLength(table: number[], length: number): number {
    const n = table.length - 1;
    for (let i = 1; i <= n; i++) {
        if (table[i] >= length) {
            const span = table[i] - table[i - 1];
            const f = span > 0 ? (length - table[i - 1]) / span : 0;
            return (i - 1 + f) / n;
        }
    }
    return 1;
}

// Which target curve to split (0 = x, 1 = y) and where, so that junctions
// sit at matching fractions of arc length on both paths.
function chooseSplit(p: BezierCurve, q: BezierCurve, r: BezierCurve,
    x: BezierCurve, y: BezierCurve): { index: 0 | 1, t: number } {
    const [lp, lq, lr] = [p, q, r].map(c => lengthTable(c).at(-1)!);
    const tx = lengthTable(x), ty = lengthTable(y);
    const lx = tx.at(-1)!, ly = ty.at(-1)!;
    const totalS = lp + lq + lr, totalT = lx + ly;

    const fa1 = lp / totalS, fa2 = (lp + lq) / totalS; // source junctions
    const fb = lx / totalT;                             // target junction

    // The existing target junction pairs with the closer source junction;
    // the other source junction tells us where to cut.
    const other = Math.abs(fa1 - fb) <= Math.abs(fa2 - fb) ? fa2 : fa1;
    const length = other * totalT;
    const clamp = (t: number) => Math.min(0.95, Math.max(0.05, t));
    return length < lx
        ? { index: 0, t: clamp(paramAtLength(tx, length)) }
        : { index: 1, t: clamp(paramAtLength(ty, length - lx)) };
}

// Tangent angle and handle length at one end of a curve.
// tangent() already handles a handle lying on its end point.
function polar(curve: BezierCurve, end: 0 | 1): { angle: number, length: number } {
    const tan = curve.tangent(end);
    const length = end === 0 ? curve.b.distanceTo(curve.a) : curve.c.distanceTo(curve.d);
    return { angle: Math.atan2(tan.y, tan.x), length };
}

// Blend one handle as (angle, length) around the already blended anchor.
// If both curves are G1 at a junction, the two sides get the same angle every frame.
function blendHandle(source: BezierCurve, target: BezierCurve, end: 0 | 1,
    anchor: Vec2, lambda: number): Vec2 {
    const s = polar(source, end), g = polar(target, end);
    const turn = Math.atan2(Math.sin(g.angle - s.angle), Math.cos(g.angle - s.angle)); // shortest way
    const angle = s.angle + turn * lambda;
    const length = s.length + (g.length - s.length) * lambda;
    const offset = new Vec2(Math.cos(angle), Math.sin(angle)).scale(length);
    return end === 0 ? anchor.add(offset) : anchor.sub(offset); // c sits behind d
}

// ---------- the blend ----------

// Source path: p, q, r (3 curves). Target path: x, y (2 curves).
// lambda = 0 gives the source, lambda = 1 gives the target shape exactly.
export function blend2to3(p: BezierCurve, q: BezierCurve, r: BezierCurve, x: BezierCurve, y: BezierCurve, lambda: number): BezierCurve[] {
    const { index, t } = chooseSplit(p, q, r, x, y);
    const [tp, tq, tr] = index === 0 ? [...splitAt(x, t), y] : [x, ...splitAt(y, t)];
    const closed = p.a === r.d && x.a === y.d;

    const p1 = lerp(p.a, tp.a, lambda);
    const p4 = lerp(p.d, tp.d, lambda);
    const p2 = blendHandle(p, tp, 0, p1, lambda);
    const p3 = blendHandle(p, tp, 1, p4, lambda);

    const q1 = p4; // shared object, like in your paths
    const q4 = lerp(q.d, tq.d, lambda);
    const q2 = blendHandle(q, tq, 0, q1, lambda);
    const q3 = blendHandle(q, tq, 1, q4, lambda);

    const r1 = q4;
    const r4 = closed ? p1 : lerp(r.d, tr.d, lambda);
    const r2 = blendHandle(r, tr, 0, r1, lambda);
    const r3 = blendHandle(r, tr, 1, r4, lambda);

    return [
        new BezierCurve(p1, p2, p3, p4),
        new BezierCurve(q1, q2, q3, q4),
        new BezierCurve(r1, r2, r3, r4)
    ];
}
// ---------- the G2 blend ----------
// Same source and target as blend2to3, but every blended curve is G2 at both joints.
// Two curves l and r meet with G2 when r'(0) = beta1 l'(1) and r''(0) = beta1^2 l''(1) + beta2 l'(1)
// (beta1 > 0). For given betas these conditions are linear in the control points. So the betas
// of each joint, and the end data that set the curvatures at a and d, are blended; the joints
// and the handles around them are then solved for.

// beta1 and beta2 of the joint between l (ending there) and r (starting there)
function jointBetas(l: BezierCurve, r: BezierCurve): [number, number] {
    const d1 = l.firstDerivative(1), d2 = l.secondDerivative(1);
    const beta1 = r.firstDerivative(0).norm() / d1.norm();
    const beta2 = r.secondDerivative(0).sub(d2.scale(beta1 * beta1)).dot(d1) / d1.dot(d1);
    return [beta1, beta2];
}

// A curve seen from one end (0: a, 1: d): unit tangent into the curve, length h of the handle,
// position s along the tangent of the next control point from the handle, and curvature there.
function endData(curve: BezierCurve, end: 0 | 1): { tangent: Vec2, h: number, s: number, curvature: number } {
    const [o, h1, h2] = end === 0 ? [curve.a, curve.b, curve.c] : [curve.d, curve.c, curve.b];
    const h = h1.distanceTo(o);
    const tangent = h1.sub(o).scale(1 / h);
    // seen from d the curve runs backwards: its curvature changes sign
    const curvature = end === 0 ? curve.curvature(0) : -curve.curvature(1);
    return { tangent, h, s: h2.sub(h1).dot(tangent), curvature };
}

// The two control points after the end point o, from blended end data. The point across the
// tangent gives the curvature exactly: curvature = 2/3 e / h^2.
function blendEnd(o: Vec2, source: ReturnType<typeof endData>, target: ReturnType<typeof endData>,
    lambda: number): [Vec2, Vec2] {
    const mix = (u: number, v: number) => u + (v - u) * lambda;
    const { tangent } = source; // the same for the target: both splits keep the end tangents
    const h = mix(source.h, target.h);
    const e = 1.5 * mix(source.curvature, target.curvature) * h * h;
    const handle = o.add(tangent.scale(h));
    return [handle, handle.add(tangent.scale(mix(source.s, target.s))).add(tangent.perp().scale(e))];
}

// Solves A X = B by Gaussian elimination, for X and B vectors of points; null if A is singular.
function solve(A: number[][], B: Vec2[]): Vec2[] | null {
    const n = B.length;
    const M = A.map(row => [...row]), X = [...B];
    const scale = Math.max(...A.flat().map(Math.abs));
    for (let col = 0; col < n; col++) {
        let pivot = col;
        for (let row = col + 1; row < n; row++) {
            if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) pivot = row;
        }
        if (Math.abs(M[pivot][col]) <= 1e-12 * scale) return null;
        [M[col], M[pivot]] = [M[pivot], M[col]];
        [X[col], X[pivot]] = [X[pivot], X[col]];
        for (let row = col + 1; row < n; row++) {
            const f = M[row][col] / M[col][col];
            for (let k = col; k < n; k++) M[row][k] -= f * M[col][k];
            X[row] = X[row].sub(X[col].scale(f));
        }
    }
    for (let col = n - 1; col >= 0; col--) {
        let x = X[col];
        for (let k = col + 1; k < n; k++) x = x.sub(X[k].scale(M[col][k]));
        X[col] = x.scale(1 / M[col][col]);
    }
    return X;
}

// Source path: p, q, r (3 curves). Target path: x, y (2 curves), cut in 3 as in blend2to3.
// lambda = 0 gives the source, lambda = 1 the target. Null where the blend has no solution.
export function blend2to3G2(p: BezierCurve, q: BezierCurve, r: BezierCurve, x: BezierCurve, y: BezierCurve, lambda: number): BezierCurve[] | null {
    const { index, t } = chooseSplit(p, q, r, x, y);
    const [tp, tq, tr] = index === 0 ? [...splitAt(x, t), y] : [x, ...splitAt(y, t)];
    const mix = (u: number, v: number) => u + (v - u) * lambda;

    // the end points, and the handles that set the curvatures there
    const a = p.a, d = r.d;
    const [p1, p2] = blendEnd(a, endData(p, 0), endData(tp, 0), lambda);
    const [r2, r1] = blendEnd(d, endData(r, 1), endData(tr, 1), lambda);
    if (![p1, p2, r1, r2].every(v => Number.isFinite(v.x) && Number.isFinite(v.y))) return null;

    // betas of the joints q0 (between the first and middle curves) and q3
    const [sb1, sb2] = jointBetas(p, q), [tb1, tb2] = jointBetas(tp, tq);
    const [sg1, sg2] = jointBetas(q, r), [tg1, tg2] = jointBetas(tq, tr);
    const b1 = mix(sb1, tb1), b2 = mix(sb2, tb2);
    const g1 = mix(sg1, tg1), g2 = mix(sg2, tg2);

    // unknowns q0, q1, q2, q3; one row per joint condition
    //   q1 - q0 = b1 (q0 - p2)
    //   q2 - 2 q1 + q0 = b1^2 (q0 - 2 p2 + p1) + b2/2 (q0 - p2)
    //   r1 - q3 = g1 (q3 - q2)
    //   r2 - 2 r1 + q3 = g1^2 (q3 - 2 q2 + q1) + g2/2 (q3 - q2)
    const solution = solve([
        [-(1 + b1), 1, 0, 0],
        [1 - b1 * b1 - b2 / 2, -2, 1, 0],
        [0, 0, g1, -(1 + g1)],
        [0, -g1 * g1, 2 * g1 * g1 + g2 / 2, 1 - g1 * g1 - g2 / 2],
    ], [
        p2.scale(-b1),
        Vec2.combine([b1 * b1, p1], [-2 * b1 * b1 - b2 / 2, p2]),
        r1.scale(-1),
        Vec2.combine([2, r1], [-1, r2]),
    ]);
    if (!solution || !solution.every(v => Number.isFinite(v.x) && Number.isFinite(v.y))) return null;
    const [q0, q1, q2, q3] = solution;

    return [
        new BezierCurve(a, p1, p2, q0),
        new BezierCurve(q0, q1, q2, q3),
        new BezierCurve(q3, r1, r2, d)
    ];
}
