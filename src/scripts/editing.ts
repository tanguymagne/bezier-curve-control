import { state, PointRef, Continuity, clearSelection, resetView } from "./state.js";
import { Vec2 } from "./vec2.js";
import { Path } from "./path.js";
import { BezierCurve } from "./bezierCurve.js";
import { alignOppositeHandle, updateG2Curvatures } from "./continuity.js";

// Adds a point to the selected path, or to a new path if there is none or it is closed.
// The next Bezier curve is created once it has all its points: 4 for the first one,
// 3 for the following ones, which start at the previous end. Returns the new point.
export function addPoint(point: Vec2): PointRef {
    if (!state.paths[state.selectedPath] || state.paths[state.selectedPath].isClosed()) {
        state.paths.push(new Path());
        state.selectedPath = state.paths.length - 1;
    }
    const path = state.paths[state.selectedPath];
    path.pendingPoints.push(point);
    const ref = { path: state.selectedPath, index: path.points().length - 1 };

    const previous = path.curves.at(-1);
    const points = previous ? [previous.d, ...path.pendingPoints] : path.pendingPoints;
    if (points.length === 4) {
        const [a, b, c, d] = points;
        path.curves.push(new BezierCurve(a, b, c, d));
        path.pendingPoints = [];
    }
    return ref;
}

// Deselects the path, so that the next point starts a new one. The points of its
// unfinished Bezier curve are discarded, and the path too if nothing else is left.
// Returns the index of the removed path, or -1.
export function deselectPath(): number {
    const i = state.selectedPath;
    const path = state.paths[i];
    state.selectedPath = -1;
    if (!path || path.pendingPoints.length === 0) return -1;

    path.pendingPoints = [];
    clearSelection();
    if (!path.isEmpty()) return -1;
    state.paths.splice(i, 1);
    return i;
}

// Selects path i, discarding the unfinished Bezier curve of the previously selected
// one (see deselectPath). Returns the index of path i, which shifts if a path before it
// was removed.
export function selectPath(i: number): number {
    if (i !== state.selectedPath) {
        const removed = deselectPath();
        if (removed !== -1 && removed < i) i--;
    }
    state.selectedPath = i;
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
    } else {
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
    updateG2Curvatures(path);
}

// Removes the last pending point or, if there is none, the last Bezier curve of the
// selected path (of the last path if none is selected). An empty path is removed.
export function removeLast(): void {
    const i = state.paths[state.selectedPath] ? state.selectedPath : state.paths.length - 1;
    const path = state.paths[i];
    if (!path) return;

    if (path.pendingPoints.length > 0) {
        path.pendingPoints.pop();
    } else {
        const wasClosed = path.isClosed();
        path.curves.pop();
        // the joint of the two ends is gone
        if (wasClosed) path.curves[0].continuity = Continuity.FREE;
    }

    if (path.isEmpty()) {
        state.paths.splice(i, 1);
        state.selectedPath = -1;
    } else {
        state.selectedPath = i;
    }
    clearSelection();
}

// Deletes the selected path, if any.
export function deleteSelectedPath(): void {
    if (!state.paths[state.selectedPath]) return;
    state.paths.splice(state.selectedPath, 1);
    state.selectedPath = -1;
    clearSelection();
}

// Adds paths made elsewhere (by an import), after the existing ones. None is selected.
export function addPaths(paths: Path[]): void {
    deselectPath();
    clearSelection();
    state.paths.push(...paths);
}

export function clearAll(): void {
    state.paths = [];
    state.selectedPath = -1;
    clearSelection();
    resetView();
}
