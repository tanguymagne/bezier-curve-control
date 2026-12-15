import { state, Continuity } from "./state.js";
import { Path } from "./path.js";
import { Vec2 } from "./vec2.js";
import { BezierCurve } from "./bezierCurve.js";

// A curvature handle sits on the normal of a main point, at the tip of the curvature comb.
// It sets the curvature at the end of `before` and at the start of `after`, whichever it has.
// A G2 joint has one handle for both of its curves, any other joint one for each.
export interface CurvatureHandle {
    anchor: number;         // index of the main point: j is the start of curve j
    point: Vec2;
    normal: Vec2;
    curvature: number;
    before?: BezierCurve;   // curve ending at the main point
    after?: BezierCurve;    // curve starting at the main point
}

// The handles of the main points in order, the side before a joint first.
// On a closed path the first and last main points are the same.
export function getHandles(path: Path): CurvatureHandle[] {
    const { curves } = path;
    if (curves.length === 0) return [];
    const isClosed = path.isClosed();

    const handles: CurvatureHandle[] = [];
    curves.forEach((after, j) => {
        const before = j > 0 ? curves[j - 1] : (isClosed ? curves[curves.length - 1] : undefined);
        if (before && after.continuity === Continuity.G2) {
            handles.push({ ...handleAtEnd(j, before), after });
            return;
        }
        if (before) handles.push(handleAtEnd(j, before));
        handles.push({ anchor: j, point: after.a, normal: after.normal(0), curvature: after.targetCurvature(0), after });
    });
    if (!isClosed) {
        handles.push(handleAtEnd(curves.length, curves[curves.length - 1]));
    }
    return handles;
}

function handleAtEnd(anchor: number, before: BezierCurve): CurvatureHandle {
    return { anchor, point: before.d, normal: before.normal(1), curvature: before.targetCurvature(1), before };
}

export function handlePosition(handle: CurvatureHandle): Vec2 {
    return handle.point.add(handle.normal.scale(-handle.curvature * state.curvatureScale));
}

// Imposes the curvature for which the handle is at the cursor, projected on the normal.
// The handle of a G2 joint sets both sides, which keeps the joint G2.
export function dragHandle(handle: CurvatureHandle, cursor: Vec2): void {
    const curvature = -cursor.sub(handle.point).dot(handle.normal) / state.curvatureScale;
    if (handle.before) handle.before.curvatureEnd = curvature;
    if (handle.after) handle.after.curvatureStart = curvature;
}

// The curvatures shown for the selected handle, or for the handles of the selected main point
export interface SelectedCurvature {
    path: number;
    anchor: number;
    side?: "before" | "after";  // when a handle on one side of a joint is selected
    curvatures: number[];       // two for a main point between curves that are not G2
}

export function selectedCurvature(): SelectedCurvature | null {
    if (state.selectedHandle) {
        const { path, index } = state.selectedHandle;
        const handles = getHandles(state.paths[path]);
        const handle = handles[index];
        if (!handle) return null;
        const isOneSide = handles.filter(other => other.anchor === handle.anchor).length > 1;
        return {
            path,
            anchor: handle.anchor,
            side: isOneSide ? (handle.before ? "before" : "after") : undefined,
            curvatures: [handle.curvature]
        };
    }
    if (!state.selectedPoint) return null;

    const { path, index } = state.selectedPoint;
    const last = state.paths[path].lastAnchor();
    if (last === 0 || index > last || index % 3 !== 0) return null;
    const anchor = state.paths[path].isClosed() && index === last ? 0 : index / 3;
    const handles = getHandles(state.paths[path]).filter(handle => handle.anchor === anchor);
    return { path, anchor, curvatures: handles.map(handle => handle.curvature) };
}
