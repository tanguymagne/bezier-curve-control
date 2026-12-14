import { state, nextCurveIndex } from "./setUp.js";
import { Point } from "./point.js";
import { Vector } from "./vector.js";

// Anchor j (main point): j = 0 is curves[0].a, j >= 1 is curves[j-1].d.
// Each anchor has a curvature handle on its normal ray, at the tip of the comb:
//     handle = P + n * (-kappa * curvatureScale)

export interface AnchorInfo {
    point: Point;
    normal: Vector;
    kappa: number;
    left: number;   // index of the curve ending at the anchor, or -1
    right: number;  // index of the curve starting at the anchor, or -1
}

function isClosed(): boolean {
    const n = state.curves.length;
    return n >= 2 && nextCurveIndex(n - 1) === 0;
}

// Number of anchors with a handle (on a closed curve first and last coincide: one handle).
export function anchorCount(): number {
    const n = state.curves.length;
    if (n === 0) return 0;
    return isClosed() ? n : n + 1;
}

export function anchorInfo(j: number): AnchorInfo | null {
    const n = state.curves.length;
    if (j < 0 || j >= anchorCount()) return null;

    const left = j >= 1 ? j - 1 : (isClosed() ? n - 1 : -1);
    const right = j < n ? j : -1;

    let point: Point;
    let normal: Vector;
    let kappa: number;
    if (left !== -1) {
        point = state.curves[left].d;
        normal = state.curves[left].normal(1);
        if (state.curves[left].curvatureEnd === null) {
            kappa = state.curves[left].curvature(1);
        } else {
            kappa = state.curves[left].curvatureEnd;
        }
    } else {
        point = state.curves[right].a;
        normal = state.curves[right].normal(0);
        if (state.curves[right].curvatureStart === null) {
            kappa = state.curves[right].curvature(0);
        } else {
            kappa = state.curves[right].curvatureStart;
        }
    }

    return { point, normal, kappa, left, right };
}

export function handlePosition(j: number): Point | null {
    const info = anchorInfo(j);
    if (!info) return null;
    return Point.addVector(info.point, Vector.scale(info.normal, -info.kappa * state.curvatureScale));
}

// Curvature given by the cursor projected on the normal line of anchor j.
export function kappaFromCursor(j: number, cursor: Point): number {
    const info = anchorInfo(j);
    if (!info) return 0;
    const s = Vector.dot(new Vector(cursor, info.point), info.normal);
    return -s / state.curvatureScale;
}

export function setAnchorCurvature(j: number, kappa: number): void {
    const info = anchorInfo(j);
    if (!info) return;
    if (info.left !== -1) state.curves[info.left].curvatureEnd = kappa;
    if (info.right !== -1) state.curves[info.right].curvatureStart = kappa;
}

// Index of the handle within the given squared radius of the cursor, or -1.
export function findCurvatureHandle(cursor: Point, radiusSq: number): number {
    let best = -1;
    let bestDist = Infinity;
    for (let j = 0; j < anchorCount(); j++) {
        const h = handlePosition(j);
        if (!h) continue;
        const d = (h.x - cursor.x) ** 2 + (h.y - cursor.y) ** 2;
        if (d <= radiusSq && d < bestDist) {
            bestDist = d;
            best = j;
        }
    }
    return best;
}
