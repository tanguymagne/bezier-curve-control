import { Point } from "./point.js"
import { BezierCurve } from "./bezierCurve.js"
import { state, CurvatureMethod } from "./setUp.js"
import { Vector } from "./vector.js";
import { linearCombination } from "./geometricFunctions.js";

function computeTangent(curve: BezierCurve, kappaStart: number | null, kappaEnd: number | null): [Point, Point] {
    const lambda = state.lambda;
    const oneLambda = 1 - lambda;
    const { a, b, c, d } = curve;

    let r1 = linearCombination([lambda * lambda, b], [2 * oneLambda * lambda, c], [oneLambda * oneLambda, d]);
    let p2 = linearCombination([oneLambda * oneLambda, a], [2 * oneLambda * lambda, b], [lambda * lambda, c]);
    if (kappaEnd !== null) {
        const u = new Vector(d, c);
        let bStar: Point;

        const v = Vector.scale(new Vector(b, a), 3);                 // 3(b - a)
        const w = Vector.add(new Vector(d, c), new Vector(a, c));    // d - 2c + a
        const den = Vector.cross(u, v);
        if (Math.abs(den) > 1e-9 * u.norm() * v.norm()) {
            const K = kappaEnd * Math.pow(Vector.scale(u, 3).norm(), 3) / 18
            bStar = Point.addVector(a, Vector.scale(v, (K - Vector.cross(u, w)) / den));

            r1 = linearCombination([lambda * lambda, bStar], [2 * oneLambda * lambda, c], [oneLambda * oneLambda, d]);
        }
    }

    if (kappaStart !== null) {
        const u = new Vector(b, a);                                  // b - a
        let cStar: Point;
        const v = Vector.scale(new Vector(c, d), 3);                 // 3(c - d)
        const w = Vector.add(new Vector(d, b), new Vector(a, b));    // d - 2b + a
        const den = Vector.cross(u, v);
        if (Math.abs(den) > 1e-9 * u.norm() * v.norm()) {
            const K = kappaStart * Math.pow(Vector.scale(u, 3).norm(), 3) / 18
            cStar = Point.addVector(d, Vector.scale(v, (K - Vector.cross(u, w)) / den));

            p2 = linearCombination([oneLambda * oneLambda, a], [2 * oneLambda * lambda, b], [lambda * lambda, cStar]);
        }
    }
    return [r1, p2];
}

function computeLeastChange(curve: BezierCurve, kappaStart: number | null, kappaEnd: number | null): [Point, Point] {
    const lambda = state.lambda;
    const oneLambda = 1 - lambda;
    const { a, b, c, d } = curve;

    let r1 = linearCombination([lambda * lambda, b], [2 * oneLambda * lambda, c], [oneLambda * oneLambda, d]);
    let p2 = linearCombination([oneLambda * oneLambda, a], [2 * oneLambda * lambda, b], [lambda * lambda, c]);

    const oldEndCurvature = curve.curvature(1);
    const oldStartcurvature = curve.curvature(0);

    if (kappaEnd !== null) {
        const u = new Vector(d, c);                                  // d - c
        let bStar: Point;
        const deltaStar = Vector.scale(Vector.perp(u).normalize(), 1.5 * u.norm() * u.norm() * (kappaEnd - oldEndCurvature));
        bStar = Point.addVector(b, deltaStar);

        r1 = linearCombination([lambda * lambda, bStar], [2 * oneLambda * lambda, c], [oneLambda * oneLambda, d]);
    }

    if (kappaStart !== null) {
        const u = new Vector(b, a);                                  // b - a
        let cStar: Point;
        const deltaStar = Vector.scale(Vector.perp(u).normalize(), 1.5 * u.norm() * u.norm() * (kappaStart - oldStartcurvature));
        cStar = Point.addVector(c, deltaStar);

        p2 = linearCombination([oneLambda * oneLambda, a], [2 * oneLambda * lambda, b], [lambda * lambda, cStar]);

    }
    return [r1, p2];
}

// Splits the curve in 3 pieces (state.lambda) imposing the curvature at a (kappaStart)
// and/or at d (kappaEnd); null means "keep the original curvature at that end".
export function splitWithCurvatures(curve: BezierCurve, kappaStart: number | null, kappaEnd: number | null, tangentMethod: boolean): BezierCurve[] {
    const { a, b, c, d } = curve
    const lambda = state.lambda;
    const oneLambda = 1 - lambda;

    //point known by no computation
    const p0 = a
    const p1 = linearCombination([oneLambda, a], [lambda, b])
    const r2 = linearCombination([lambda, c], [oneLambda, d])
    const r3 = d;

    const [r1, p2] = tangentMethod
        ? computeTangent(curve, kappaStart, kappaEnd)
        : computeLeastChange(curve, kappaStart, kappaEnd);

    //compute the inter points
    const q0 = linearCombination([7 / 6, p2], [-1 / 3, p1], [1 / 3, r1], [-1 / 6, r2]);
    const q3 = linearCombination([7 / 6, r1], [-1 / 3, r2], [1 / 3, p2], [-1 / 6, p1]);
    const q1 = linearCombination([2, q0], [-1, p2]);
    const q2 = linearCombination([2, q3], [-1, r1]);

    return [
        new BezierCurve(p0, p1, p2, q0),
        new BezierCurve(q0, q1, q2, q3),
        new BezierCurve(q3, r1, r2, r3)
    ];
}

// ---------------------------------------------------------------------------
// G2 split in 2 pieces at lambda = 1/2.
// P = (p0, p1, p2, k), R = (k, r1, r2, r3); p0, p1, r2, r3 come from the
// De Casteljau split and stay fixed (endpoints + tangents preserved).
//   p2 = Ka + p1 + alpha * u,   u = p1 - p0,   Ka = 3/2 kappaA |u| J u
//   r1 = Kd + r2 + beta  * v,   v = r3 - r2,   Kd = 3/2 kappaD |v| J v
//   k  = (p2 + r1) / 2          (gamma = 1)
// G2 at k  <=>  (p2 - r1) x w = 0, w = r2 - p1  <=>  a_r beta - a_p alpha = c0
// with a_r = v x w, a_p = u x w, c0 = (Ka - Kd) x w.
// Solutions: (alpha, beta) = (alpha0, beta0) + s (a_r, a_p); s* minimises the
// distance of p2, k, r1 to the De Casteljau points.
// kappa null = keep the original curvature at that end.
// Returns null in the degenerate case (a, b, c, d aligned).
// ---------------------------------------------------------------------------
type V2 = { x: number, y: number };
const sub = (p: V2, q: V2): V2 => ({ x: p.x - q.x, y: p.y - q.y });
const add = (p: V2, q: V2): V2 => ({ x: p.x + q.x, y: p.y + q.y });
const mul = (p: V2, f: number): V2 => ({ x: p.x * f, y: p.y * f });
const cross = (p: V2, q: V2): number => p.x * q.y - p.y * q.x;
const dot = (p: V2, q: V2): number => p.x * q.x + p.y * q.y;
const J = (p: V2): V2 => ({ x: -p.y, y: p.x });   // +90° rotation, so u x Ju = |u|^2
const toPoint = (p: V2): Point => new Point(p.x, p.y);

export function splitInTwoWithCurvatures(curve: BezierCurve, kappaStart: number | null, kappaEnd: number | null): BezierCurve[] | null {
    const { a, b, c, d } = curve;
    const kappaA = kappaStart ?? curve.curvature(0);
    const kappaD = kappaEnd ?? curve.curvature(1);

    // De Casteljau at 1/2
    const p0 = a;
    const p1 = linearCombination([1 / 2, a], [1 / 2, b]);
    const p2Split = linearCombination([1 / 4, a], [1 / 2, b], [1 / 4, c]);
    const kSplit = linearCombination([1 / 8, a], [3 / 8, b], [3 / 8, c], [1 / 8, d]);
    const r1Split = linearCombination([1 / 4, b], [1 / 2, c], [1 / 4, d]);
    const r2 = linearCombination([1 / 2, c], [1 / 2, d]);
    const r3 = d;

    const u = sub(p1, p0);
    const v = sub(r3, r2);
    const w = sub(r2, p1);
    const Ka = mul(J(u), 1.5 * kappaA * Math.hypot(u.x, u.y));
    const Kd = mul(J(v), 1.5 * kappaD * Math.hypot(v.x, v.y));

    const aR = cross(v, w);
    const aP = cross(u, w);
    const c0 = cross(sub(Ka, Kd), w);

    const norm2 = aP * aP + aR * aR;
    const scale = dot(u, u) * dot(v, v) * dot(w, w);
    if (norm2 <= 1e-18 * scale || scale === 0) return null;   // all control points aligned

    const alpha0 = -aP * c0 / norm2;
    const beta0 = aR * c0 / norm2;

    const p2_0 = add(add(Ka, p1), mul(u, alpha0));
    const r1_0 = add(add(Kd, r2), mul(v, beta0));
    const k_0 = mul(add(p2_0, r1_0), 1 / 2);
    const dP = mul(u, aR);
    const dR = mul(v, aP);
    const dK = mul(add(dP, dR), 1 / 2);

    const den = dot(dP, dP) + dot(dR, dR) + dot(dK, dK);
    const sStar = -(dot(sub(p2_0, p2Split), dP) + dot(sub(r1_0, r1Split), dR) + dot(sub(k_0, kSplit), dK)) / den;

    const p2 = add(p2_0, mul(dP, sStar));
    const r1 = add(r1_0, mul(dR, sStar));
    const k = toPoint(mul(add(p2, r1), 1 / 2));

    return [
        new BezierCurve(p0, p1, toPoint(p2), k),
        new BezierCurve(k, toPoint(r1), r2, r3)
    ];
}

export function displayCurves(curve: BezierCurve, method: CurvatureMethod): BezierCurve[] {
    if (method === CurvatureMethod.TANGENT || method === CurvatureMethod.LEAST_CHANGE) {
        if (curve.curvatureEnd === null && curve.curvatureStart === null) {
            return [curve];
        }
        return splitWithCurvatures(curve, curve.curvatureStart, curve.curvatureEnd, method === CurvatureMethod.TANGENT);
    }
    else if (method === CurvatureMethod.G2_2SPLIT) {
        const split = splitInTwoWithCurvatures(curve, curve.curvatureStart, curve.curvatureEnd);
        if (split === null) {
            return [curve];
        }
        return split;
    }
    return [curve];
}