import { Vec2 } from "./vec2.js";
import { Path } from "./path.js";

export enum Mode {
    ADD = "add",
    EDIT = "edit"
}

// Of a joint between two Bezier curves. The values are also used in index.html (data-continuity).
export enum Continuity {
    FREE = "free",
    G1 = "g1",  // aligned tangents
    C1 = "c1",  // aligned tangents of equal length
    G2 = "g2"   // aligned tangents, and the same curvature imposed on both sides
}

// The values are also used in index.html (data-method) and style.css (--curve-*).
export enum CurvatureMethod {
    ORIGINAL = "original",
    C2_2SPLIT = "c2-split2",    // not implemented yet
    G2_2SPLIT = "g2-split2",
    C2_3SPLIT = "c2-split3",
    BLEND = "blend",            // between the C2 split in 3 and the G2 split in 2, by blendLambda
    BLEND_G2 = "blend-g2"       // the same, G2 at the joints all along
}

// A point or a curvature handle: index into paths[path].points() or getHandles(paths[path])
export interface PointRef {
    path: number;
    index: number;
}

export function sameRef(a: PointRef | null, b: PointRef | null): boolean {
    return a !== null && b !== null && a.path === b.path && a.index === b.index;
}

export interface DisplayOptions {
    show: boolean;
    showComb: boolean;
    showSplits: boolean;
}

function displayOptions(show: boolean): DisplayOptions {
    return { show, showComb: false, showSplits: false };
}

export const state = {
    mode: Mode.ADD as Mode,

    paths: [] as Path[],
    // The only path showing its points and handles, extended by new points.
    // -1 for none: the next point starts a new path.
    selectedPath: -1,
    hoveredPath: -1,            // path under the cursor in Edit mode

    selectedPoint: null as PointRef | null,
    hoveredPoint: null as PointRef | null,
    selectedHandle: null as PointRef | null,
    hoveredHandle: null as PointRef | null,

    display: {
        [CurvatureMethod.ORIGINAL]: displayOptions(true),
        [CurvatureMethod.C2_2SPLIT]: displayOptions(false),
        [CurvatureMethod.G2_2SPLIT]: displayOptions(true),
        [CurvatureMethod.C2_3SPLIT]: displayOptions(false),
        [CurvatureMethod.BLEND]: displayOptions(false),
        [CurvatureMethod.BLEND_G2]: displayOptions(false),
    } as Record<CurvatureMethod, DisplayOptions>,
    showOsculatingCircles: false,
    showGrid: true,
    normalStep: 0.05,          // parameter step between the normals of a curvature comb, along a Bezier curve
    curvatureScale: 10000,      // length of the comb for a unit curvature
    blendLambda: 0.5,           // 0: the split in 3, 1: the split in 2

    zoom: 1,
    pan: new Vec2(0, 0),
};

export function pointAt(ref: PointRef | null): Vec2 | undefined {
    return ref ? state.paths[ref.path]?.points()[ref.index] : undefined;
}

export function clearSelection(): void {
    state.selectedPoint = null;
    state.hoveredPoint = null;
    state.selectedHandle = null;
    state.hoveredHandle = null;
    state.hoveredPath = -1;
}

export const minZoom = 0.05;
export const maxZoom = 30;

export function resetView(): void {
    state.zoom = 1;
    state.pan = new Vec2(0, 0);
}

// Zooms and pans so that the points fit in a view of width x height pixels, with a margin.
// Unless always is true, does nothing if they are all in view already.
export function fitView(points: Vec2[], width: number, height: number, always = false): void {
    const toScreen = (p: Vec2) => p.scale(state.zoom).add(state.pan);
    const inView = points.map(toScreen).every(p => p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height);
    if (points.length === 0 || (inView && !always)) return;

    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const min = new Vec2(Math.min(...xs), Math.min(...ys));
    const max = new Vec2(Math.max(...xs), Math.max(...ys));
    const margin = 40;
    const size = max.sub(min);
    const zoom = Math.min((width - 2 * margin) / size.x, (height - 2 * margin) / size.y);
    state.zoom = Math.min(Math.max(zoom, minZoom), maxZoom); // Infinity for a single point
    state.pan = new Vec2(width / 2, height / 2).sub(Vec2.midpoint(min, max).scale(state.zoom));
}
