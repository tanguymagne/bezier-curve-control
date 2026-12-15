import { Vec2 } from "./vec2.js";
import { BezierCurve } from "./bezierCurve.js";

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

    // Consecutive curves share their joint: curves[i].d === curves[i + 1].a
    curves: [] as BezierCurve[],
    // Points added since the last complete curve
    pendingPoints: [] as Vec2[],

    // Indices into getAllPoints() and getAnchors(), -1 for none
    selectedPoint: -1,
    hoveredPoint: -1,
    selectedHandle: -1,
    hoveredHandle: -1,

    display: {
        [CurvatureMethod.ORIGINAL]: displayOptions(true),
        [CurvatureMethod.C2_2SPLIT]: displayOptions(false),
        [CurvatureMethod.G2_2SPLIT]: displayOptions(true),
        [CurvatureMethod.C2_3SPLIT]: displayOptions(false),
    } as Record<CurvatureMethod, DisplayOptions>,
    showOsculatingCircles: false,
    stepSize: 0.005,            // sampling step of the curvature comb
    curvatureScale: 10000,      // length of the comb for a unit curvature

    zoom: 1,
    pan: new Vec2(0, 0),
};

// All points in drawing order. Index 3i is a main point (anchor), the others are handles.
export function getAllPoints(): Vec2[] {
    const points = state.curves.flatMap(({ a, b, c, d }, i) => i === 0 ? [a, b, c, d] : [b, c, d]);
    return points.concat(state.pendingPoints);
}

// Closed means that the last curve ends where the first one starts.
export function isClosed(): boolean {
    const n = state.curves.length;
    return n >= 2 && state.curves[0].a.distanceTo(state.curves[n - 1].d) < 1e-5;
}

export function clearSelection(): void {
    state.selectedPoint = -1;
    state.hoveredPoint = -1;
    state.selectedHandle = -1;
    state.hoveredHandle = -1;
}

export function resetView(): void {
    state.zoom = 1;
    state.pan = new Vec2(0, 0);
}
