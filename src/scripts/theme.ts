// Canvas colours, defined as custom properties in style.css.
const rootStyle = getComputedStyle(document.documentElement);

export function cssColor(name: string): string {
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
