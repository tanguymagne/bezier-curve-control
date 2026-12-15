import { Vec2 } from "./vec2.js";
import { Path } from "./path.js";

export enum Mode {
    ADD = "add",
    EDIT = "edit"
}

export enum Continuity {
    NONE = "none",
    G1 = "G1",
    C1 = "C1"
}

// The values are also used in index.html (data-method) and style.css (--curve-*).
export enum CurvatureMethod {
    ORIGINAL = "original",
    C2_2SPLIT = "c2-split2",    // not implemented yet
    G2_2SPLIT = "g2-split2",
    C2_3SPLIT = "c2-split3"
}

// A point or a curvature handle: index into paths[path].points() or getAnchors(paths[path])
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
    continuity: Continuity.NONE as Continuity,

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
    } as Record<CurvatureMethod, DisplayOptions>,
    showOsculatingCircles: false,
    showGrid: true,
    stepSize: 0.005,            // sampling step of the curvature comb
    curvatureScale: 10000,      // length of the comb for a unit curvature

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

export function resetView(): void {
    state.zoom = 1;
    state.pan = new Vec2(0, 0);
}
