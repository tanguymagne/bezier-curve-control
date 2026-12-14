import { render } from "./render.js";
import { Point } from "./point.js";
import { BezierCurve } from "./bezierCurve.js";

export enum Mode {
    SELECT = "select",
    ADDING = "adding",
    REMOVING = "removing",
    MOVING = "moving"
}

export enum ContinuityMode {
    NONE = "none",
    G1 = "G1",
    C1 = "C1"
}

export enum CurvatureMethod {
    ORIGINAL = "original",
    C2_2SPLIT = "C2_2split",
    G2_2SPLIT = "G2_2split",
    TANGENT = "tangent",
    LEAST_CHANGE = "least_change"
}

// RGB per method
const METHOD_RGB: Record<CurvatureMethod, [number, number, number]> = {
    [CurvatureMethod.ORIGINAL]: [71, 85, 105],      // slate
    [CurvatureMethod.C2_2SPLIT]: [13, 148, 136],    // teal
    [CurvatureMethod.G2_2SPLIT]: [124, 58, 237],    // violet
    [CurvatureMethod.TANGENT]: [234, 88, 12],       // burnt orange
    [CurvatureMethod.LEAST_CHANGE]: [219, 39, 119], // magenta
};

export function getColor(method: CurvatureMethod, faded: boolean): string {
    const [r, g, b] = METHOD_RGB[method] ?? METHOD_RGB[CurvatureMethod.ORIGINAL];
    return `rgba(${r}, ${g}, ${b}, ${faded ? 0.3 : 1})`;
}

export interface CurveDisplayOptions {
    name: CurvatureMethod;
    show: boolean;
    showCurvature: boolean;
    showSplit: boolean;
}

function defaultDisplayOptions(): Record<CurvatureMethod, CurveDisplayOptions> {
    return Object.fromEntries(
        Object.values(CurvatureMethod).map(method => [method, {
            name: method,
            show: method === CurvatureMethod.LEAST_CHANGE,
            showCurvature: false,
            showSplit: false
        }])
    ) as Record<CurvatureMethod, CurveDisplayOptions>;
}


export const state = {
    displayState: defaultDisplayOptions(),

    lambda: 0.33 as number,
    mode: Mode.ADDING,
    continuityMode: ContinuityMode.NONE as ContinuityMode,
    points: [] as Point[],
    curves: [] as BezierCurve[],
    selectedPoint: -1 as number,
    hoveredPoint: -1 as number,
    hoveredCurvatureHandle: -1 as number,
    selectedCurvatureHandle: -1 as number,
    visibleOsculatingCircles: false as boolean,
    stepSize: 0.005 as number,
    curvatureScale: 10000 as number,
    curvatureSlide: 0.005 as number,
    zoom: 1.0 as number,
    pan: { x: 0, y: 0 } as { x: number, y: number }
}

export function getCursorStyle(): string {
    switch (state.mode) {
        case Mode.ADDING:
            return 'crosshair';
        case Mode.MOVING:
            return 'default';
        default:
            return 'default';
    }
}

export function getAllPoints(): Point[] {
    const pts: Point[] = [];
    if (state.curves.length > 0) {
        pts.push(state.curves[0].a);
        pts.push(state.curves[0].b);
        pts.push(state.curves[0].c);
        pts.push(state.curves[0].d);
        for (let i = 1; i < state.curves.length; i++) {
            pts.push(state.curves[i].b);
            pts.push(state.curves[i].c);
            pts.push(state.curves[i].d);
        }
    }
    for (const p of state.points) {
        pts.push(p);
    }
    return pts;
}

export function curveIndexOfPoint(k: number): number {
    if (k < 0) return -1;
    if (k === 0) return state.curves.length > 0 ? 0 : -1;
    const i = Math.floor((k - 1) / 3);
    return i < state.curves.length ? i : -1;
}

export function selectedCurveIndex(): number {
    return curveIndexOfPoint(state.selectedPoint);
}

export function nextCurveIndex(i: number): number {
    const n = state.curves.length;
    if (i < 0 || i >= n) return -1;
    if (i + 1 < n) return i + 1;
    const first = state.curves[0].a, last = state.curves[n - 1].d;
    const isClosed = n >= 2 && Math.hypot(first.x - last.x, first.y - last.y) < 1e-5;
    return isClosed ? 0 : -1;
}

render();