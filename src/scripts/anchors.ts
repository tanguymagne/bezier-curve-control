import { state, isClosed } from "./state.js";
import { Vec2 } from "./vec2.js";
import { BezierCurve } from "./bezierCurve.js";

// An anchor is a main point: the start of the first curve or the end of any curve.
// Each one has a curvature handle on its normal, at the tip of the curvature comb.
export interface Anchor {
    point: Vec2;
    normal: Vec2;
    curvature: number;
    before?: BezierCurve;   // curve ending at the anchor
    after?: BezierCurve;    // curve starting at the anchor
}

// Anchor j is the start of curve j. On a closed curve the first and last anchors are the same.
export function getAnchors(): Anchor[] {
    const { curves } = state;
    if (curves.length === 0) return [];

    const anchors: Anchor[] = curves.map((curve, j) => {
        const before = j > 0 ? curves[j - 1] : (isClosed() ? curves.at(-1) : undefined);
        return before ? anchorAtEnd(before, curve) : {
            point: curve.a,
            normal: curve.normal(0),
            curvature: curve.targetCurvature(0),
            after: curve
        };
    });
    if (!isClosed()) {
        anchors.push(anchorAtEnd(curves[curves.length - 1]));
    }
    return anchors;
}

function anchorAtEnd(before: BezierCurve, after?: BezierCurve): Anchor {
    return {
        point: before.d,
        normal: before.normal(1),
        curvature: before.targetCurvature(1),
        before,
        after
    };
}

export function handlePosition(anchor: Anchor): Vec2 {
    return anchor.point.add(anchor.normal.scale(-anchor.curvature * state.curvatureScale));
}

// Imposes the curvature for which the handle is at the cursor, projected on the normal.
export function dragHandle(anchor: Anchor, cursor: Vec2): void {
    const curvature = -cursor.sub(anchor.point).dot(anchor.normal) / state.curvatureScale;
    if (anchor.before) anchor.before.curvatureEnd = curvature;
    if (anchor.after) anchor.after.curvatureStart = curvature;
}

// Index of the anchor whose handle or main point is selected, or -1.
export function selectedAnchorIndex(): number {
    if (state.selectedHandle !== -1) return state.selectedHandle;

    const k = state.selectedPoint;
    const last = 3 * state.curves.length;
    if (last === 0 || k < 0 || k > last || k % 3 !== 0) return -1;
    return isClosed() && k === last ? 0 : k / 3;
}
