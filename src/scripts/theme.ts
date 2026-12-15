import { CurvatureMethod } from "./state.js";

// Canvas colours, defined as custom properties in style.css.
const rootStyle = getComputedStyle(document.documentElement);

function cssColor(name: string): string {
    return rootStyle.getPropertyValue(name).trim();
}

export const theme = {
    background: cssColor("--canvas-background"),
    gridMinor: cssColor("--canvas-grid-minor"),
    gridMajor: cssColor("--canvas-grid-major"),
    point: cssColor("--canvas-point"),
    tangent: cssColor("--canvas-tangent"),
    handle: cssColor("--canvas-handle"),
    osculating: cssColor("--canvas-osculating"),
};

const curveColors = new Map(Object.values(CurvatureMethod).map(method => [method, cssColor(`--curve-${method}`)]));

export function curveColor(method: CurvatureMethod, alpha: number = 1): string {
    return curveColors.get(method) + Math.round(alpha * 255).toString(16).padStart(2, "0");
}
