import { CurvatureMethod, state } from "./state.js";
import { Vec2 } from "./vec2.js";
import { BezierCurve, blend2to3, blend2to3G2 } from "./bezierCurve.js";

// Curves to draw for a method: the pieces of the split if a curvature is imposed
// and the split exists, else the curve itself.
export function displayCurves(curve: BezierCurve, method: CurvatureMethod): BezierCurve[] {
    if (curve.curvatureStart === null && curve.curvatureEnd === null) return [curve];

    switch (method) {
        case CurvatureMethod.C2_3SPLIT:
            return splitInThree(curve);
        case CurvatureMethod.G2_2SPLIT:
            return splitInTwo(curve) ?? [curve];
        case CurvatureMethod.BLEND:
            return blendedSplit(curve) ?? [curve];
        case CurvatureMethod.BLEND_G2:
            return blendedSplit(curve, true) ?? [curve];
        default:
            return [curve];
    }
}

// ---------------------------------------------------------------------------
// C2 split in 3 pieces at LAMBDA and 1 - LAMBDA.
// P = (p0, p1, p2, q0), Q = (q0, q1, q2, q3), R = (q3, r1, r2, r3).
// P and R are the ends of the De Casteljau splits, with p2 and r1 shifted to get
// the target curvatures; Q is then given by the C2 conditions at q0 and q3.
// ---------------------------------------------------------------------------
const LAMBDA = 0.33;

function splitInThree(curve: BezierCurve): BezierCurve[] {
    const { a, b, c, d } = curve;
    const l = LAMBDA;
    const m = 1 - LAMBDA;

    // Moving c (resp. b) across the tangent changes only the curvature at a (resp. d).
    const cStar = c.add(curvatureShift(b.sub(a), curve.targetCurvature(0) - curve.curvature(0)));
    const bStar = b.add(curvatureShift(d.sub(c), curve.targetCurvature(1) - curve.curvature(1)));

    const p1 = Vec2.combine([m, a], [l, b]);
    const p2 = Vec2.combine([m * m, a], [2 * m * l, b], [l * l, cStar]);
    const r1 = Vec2.combine([l * l, bStar], [2 * m * l, c], [m * m, d]);
    const r2 = Vec2.combine([l, c], [m, d]);

    const q0 = Vec2.combine([7 / 6, p2], [-1 / 3, p1], [1 / 3, r1], [-1 / 6, r2]);
    const q3 = Vec2.combine([7 / 6, r1], [-1 / 3, r2], [1 / 3, p2], [-1 / 6, p1]);
    const q1 = Vec2.combine([2, q0], [-1, p2]);
    const q2 = Vec2.combine([2, q3], [-1, r1]);

    return [
        new BezierCurve(a, p1, p2, q0),
        new BezierCurve(q0, q1, q2, q3),
        new BezierCurve(q3, r1, r2, d)
    ];
}

// ---------------------------------------------------------------------------
// G2 split in 2 pieces at 1/2.
// P = (p0, p1, p2, k), R = (k, r1, r2, r3); p0, p1, r2, r3 come from the
// De Casteljau split and stay fixed (endpoints + tangents preserved).
//   p2 = Ka + p1 + alpha * u,   u = p1 - p0,   Ka = 3/2 kappaA |u| J u
//   r1 = Kd + r2 + beta  * v,   v = r3 - r2,   Kd = 3/2 kappaD |v| J v
//   k  = (p2 + r1) / 2          (gamma = 1)
// with J the rotation by +90 degrees.
// G2 at k  <=>  (p2 - r1) x w = 0, w = r2 - p1  <=>  aR beta - aP alpha = c0
// with aR = v x w, aP = u x w, c0 = (Ka - Kd) x w.
// Solutions: (alpha, beta) = (alpha0, beta0) + s (aR, aP); s minimises the
// distance of p2, k, r1 to the De Casteljau points.
// Returns null in the degenerate case (a, b, c, d aligned).
// ---------------------------------------------------------------------------
function splitInTwo(curve: BezierCurve): BezierCurve[] | null {
    const { a, b, c, d } = curve;

    // De Casteljau at 1/2
    const p1 = Vec2.midpoint(a, b);
    const r2 = Vec2.midpoint(c, d);
    const p2Split = Vec2.combine([1 / 4, a], [1 / 2, b], [1 / 4, c]);
    const r1Split = Vec2.combine([1 / 4, b], [1 / 2, c], [1 / 4, d]);
    const kSplit = Vec2.midpoint(p2Split, r1Split);

    const u = p1.sub(a);
    const v = d.sub(r2);
    const w = r2.sub(p1);
    const Ka = curvatureShift(u, curve.targetCurvature(0));
    const Kd = curvatureShift(v, curve.targetCurvature(1));

    const aR = v.cross(w);
    const aP = u.cross(w);
    const c0 = Ka.sub(Kd).cross(w);

    const norm2 = aP * aP + aR * aR;
    const scale = u.dot(u) * v.dot(v) * w.dot(w);
    if (norm2 <= 1e-18 * scale || scale === 0) return null;

    // Particular solution (s = 0) and its derivative with respect to s
    const p2Start = Ka.add(p1).add(u.scale(-aP * c0 / norm2));
    const r1Start = Kd.add(r2).add(v.scale(aR * c0 / norm2));
    const kStart = Vec2.midpoint(p2Start, r1Start);
    const dP = u.scale(aR);
    const dR = v.scale(aP);
    const dK = Vec2.midpoint(dP, dR);

    // Least squares
    const s = -(p2Start.sub(p2Split).dot(dP) + r1Start.sub(r1Split).dot(dR) + kStart.sub(kSplit).dot(dK))
        / (dP.dot(dP) + dR.dot(dR) + dK.dot(dK));

    const p2 = p2Start.add(dP.scale(s));
    const r1 = r1Start.add(dR.scale(s));
    const k = Vec2.midpoint(p2, r1);

    return [
        new BezierCurve(a, p1, p2, k),
        new BezierCurve(k, r1, r2, d)
    ];
}

// ---------------------------------------------------------------------------
// Blend of the C2 split in 3 (lambda = 0) and the G2 split in 2 (lambda = 1),
// lambda = state.blendLambda: see blend2to3, or blend2to3G2 to stay G2 at the joints.
// Null where the split in 2 is, or where the G2 blend has no solution.
// ---------------------------------------------------------------------------
function blendedSplit(curve: BezierCurve, keepG2 = false): BezierCurve[] | null {
    const two = splitInTwo(curve);
    if (!two) return null;

    const [p, q, r] = splitInThree(curve);
    const blend = keepG2 ? blend2to3G2 : blend2to3;
    return blend(p, q, r, two[0], two[1], state.blendLambda);
}

// Shift, across the tangent, of the second control point after an end point that
// changes the curvature there by the given amount. The tangent is the end segment.
function curvatureShift(tangent: Vec2, curvature: number): Vec2 {
    return tangent.perp().scale(1.5 * curvature * tangent.norm());
}
