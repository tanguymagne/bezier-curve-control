import { state, getAllPoints, isClosed, clearSelection, resetView } from "./state.js";
import { Vec2 } from "./vec2.js";
import { BezierCurve } from "./bezierCurve.js";
import { ensureContinuity, alignOppositeHandle } from "./continuity.js";

// Adds a point, and the next curve once it has all its points:
// 4 for the first curve, 3 for the following ones, which start at the previous end.
export function addPoint(point: Vec2): void {
    state.pendingPoints.push(point);

    const previous = state.curves.at(-1);
    const points = previous ? [previous.d, ...state.pendingPoints] : state.pendingPoints;
    if (points.length === 4) {
        const [a, b, c, d] = points;
        state.curves.push(new BezierCurve(a, b, c, d));
        state.pendingPoints = [];
        ensureContinuity();
    }
}

// Moves point k. A main point carries its handles along, which preserves the tangents.
export function movePoint(k: number, target: Vec2): void {
    const points = getAllPoints();
    const last = 3 * state.curves.length;   // index of the last main point

    const isMainPoint = last > 0 && k <= last && k % 3 === 0;
    if (!isMainPoint) {
        points[k].moveTo(target);
        alignOppositeHandle(k);
        return;
    }

    const shift = target.sub(points[k]);
    const isSharedEnd = isClosed() && (k === 0 || k === last);
    for (const anchor of isSharedEnd ? [0, last] : [k]) {
        points[anchor].moveTo(target);
        for (const handle of [anchor - 1, anchor + 1]) {
            if (handle >= 0 && handle <= last) {
                points[handle].moveTo(points[handle].add(shift));
            }
        }
    }
}

// Removes the last pending point or, if there is none, the last curve.
export function removeLast(): void {
    if (state.pendingPoints.length > 0) {
        state.pendingPoints.pop();
    } else {
        state.curves.pop();
    }
    clearSelection();
}

export function clearAll(): void {
    state.pendingPoints = [];
    state.curves = [];
    clearSelection();
    resetView();
}
