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

// Opaque colour of the curve colour at this alpha over white, so that overlapping strokes
// do not add up to darker spots.
export function curveColorOnWhite(method: CurvatureMethod, alpha: number): string {
    const color = curveColors.get(method)!;
    return "#" + [1, 3, 5].map(i => {
        const channel = parseInt(color.slice(i, i + 2), 16);
        return Math.round(alpha * channel + (1 - alpha) * 255).toString(16).padStart(2, "0");
    }).join("");
}
