import { state, PointRef, clearSelection, resetView } from "./state.js";
import { Vec2 } from "./vec2.js";
import { Path } from "./path.js";
import { BezierCurve } from "./bezierCurve.js";
import { ensureContinuity, alignOppositeHandle } from "./continuity.js";

// Adds a point to the active path, or to a new path if there is none or it is closed.
// The next Bezier curve is created once it has all its points: 4 for the first one,
// 3 for the following ones, which start at the previous end. Returns the new point.
export function addPoint(point: Vec2): PointRef {
    if (!state.paths[state.activePath] || state.paths[state.activePath].isClosed()) {
        state.paths.push(new Path());
        state.activePath = state.paths.length - 1;
    }
    const path = state.paths[state.activePath];
    path.pendingPoints.push(point);
    const ref = { path: state.activePath, index: path.points().length - 1 };

    const previous = path.curves.at(-1);
    const points = previous ? [previous.d, ...path.pendingPoints] : path.pendingPoints;
    if (points.length === 4) {
        const [a, b, c, d] = points;
        path.curves.push(new BezierCurve(a, b, c, d));
        path.pendingPoints = [];
        ensureContinuity([path]);
        if (path.isClosed()) state.activePath = -1;
    }
    return ref;
}

// The next point starts a new path. The points of an unfinished Bezier curve of
// the active path are discarded, and the path too if nothing else is left.
// Returns the index of the removed path, or -1.
export function startNewPath(): number {
    const i = state.activePath;
    const path = state.paths[i];
    state.activePath = -1;
    if (!path || path.pendingPoints.length === 0) return -1;

    path.pendingPoints = [];
    clearSelection();
    if (!path.isEmpty()) return -1;
    state.paths.splice(i, 1);
    return i;
}

// Makes path i the active one, discarding the unfinished Bezier curve of the previous
// one (see startNewPath). Returns the index of path i, which shifts if a path before it
// was removed.
export function activatePath(i: number): number {
    if (i !== state.activePath) {
        const removed = startNewPath();
        if (removed !== -1 && removed < i) i--;
    }
    state.activePath = i;
    return i;
}

// Moves point k of the path. A main point carries its handles along, which preserves the tangents.
export function movePoint(path: Path, k: number, target: Vec2): void {
    const points = path.points();
    const last = path.lastAnchor();

    const isMainPoint = last > 0 && k <= last && k % 3 === 0;
    if (!isMainPoint) {
        points[k].moveTo(target);
        alignOppositeHandle(path, k);
        return;
    }

    const shift = target.sub(points[k]);
    const isSharedEnd = path.isClosed() && (k === 0 || k === last);
    for (const anchor of isSharedEnd ? [0, last] : [k]) {
        points[anchor].moveTo(target);
        for (const handle of [anchor - 1, anchor + 1]) {
            if (handle >= 0 && handle <= last) {
                points[handle].moveTo(points[handle].add(shift));
            }
        }
    }
}

// Removes the last pending point or, if there is none, the last Bezier curve of the
// active path (of the last path if none is active). An empty path is removed.
export function removeLast(): void {
    const i = state.paths[state.activePath] ? state.activePath : state.paths.length - 1;
    const path = state.paths[i];
    if (!path) return;

    if (path.pendingPoints.length > 0) {
        path.pendingPoints.pop();
    } else {
        path.curves.pop();
    }

    if (path.isEmpty()) {
        state.paths.splice(i, 1);
        state.activePath = -1;
    } else {
        state.activePath = i;
    }
    clearSelection();
}

export function clearAll(): void {
    state.paths = [];
    state.activePath = -1;
    clearSelection();
    resetView();
}
