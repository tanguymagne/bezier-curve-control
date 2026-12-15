import { state, CurvatureMethod, pointAt, sameRef } from "./state.js";
import { Vec2 } from "./vec2.js";
import { BezierCurve } from "./bezierCurve.js";
import { Path } from "./path.js";
import { displayCurves } from "./splits.js";
import { getAnchors, handlePosition } from "./anchors.js";
import { theme, curveColor } from "./theme.js";
import { DrawingContext, SvgContext } from "./svgContext.js";

export const canvas = document.getElementById("mainCanvas") as HTMLCanvasElement;
const canvasContext = canvas.getContext("2d") as CanvasRenderingContext2D;
let ctx: DrawingContext = canvasContext; // where the helpers below draw

// Grid spacing in world units at zoom 1, with a stronger line every few steps
const gridStep = 20;
const gridMajorEvery = 5;

const maxOsculatingRadius = 1e5; // beyond this the circle is essentially a line: skip it

// Matches the drawing buffer to the displayed size and to the screen resolution.
export function resizeCanvas(): void {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
}

export function render(): void {
    const dpr = window.devicePixelRatio || 1;
    draw(canvasContext, canvas.width / dpr, canvas.height / dpr, dpr);
}

// The canvas as currently displayed, as an SVG document of the same size in CSS pixels
export function exportSvg(): string {
    const { width, height } = canvas.getBoundingClientRect();
    const svg = new SvgContext(width, height);
    try {
        draw(svg, width, height, 1);
    } finally {
        ctx = canvasContext;
    }
    return svg.toString();
}

// Draws the scene on a view of width x height CSS pixels, with pixelRatio device pixels each.
function draw(context: DrawingContext, width: number, height: number, pixelRatio: number): void {
    ctx = context;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    // round joints and caps for every line (resizing the canvas resets them)
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.fillStyle = theme.background;
    ctx.fillRect(0, 0, width, height);
    if (state.showGrid) renderGrid(width, height);

    // From here on, coordinates are in world units and sizes go through px().
    ctx.save();
    ctx.translate(state.pan.x, state.pan.y);
    ctx.scale(state.zoom, state.zoom);

    if (state.showOsculatingCircles) renderOsculatingCircles();
    for (const method of Object.values(CurvatureMethod)) {
        const options = state.display[method];
        if (!options.show) continue;
        renderCurves(method);
        if (options.showComb) renderCombs(method);
        if (options.showSplits) renderSplits(method);
    }
    renderTangents();
    renderCurvatureHandles();
    renderPoints();

    ctx.restore();
}

// ---- Drawing helpers ----

// Size in world units of a length given in screen pixels
function px(length: number): number {
    return length / state.zoom;
}

function setStroke(color: string, width: number, dash: number[] = []): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = px(width);
    ctx.setLineDash(dash.map(px));
}

function strokePolyline(...points: Vec2[]): void {
    ctx.beginPath();
    points.forEach(p => ctx.lineTo(p.x, p.y));
    ctx.stroke();
}

function strokeCircle(center: Vec2, radius: number): void {
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI);
    ctx.stroke();
}

function fillDisc(center: Vec2, radius: number, color: string): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(center.x, center.y, px(radius), 0, 2 * Math.PI);
    ctx.fill();
}

// ---- Layers ----

// Drawn in screen space, so that the lines stay one crisp pixel wide at any zoom.
function renderGrid(width: number, height: number): void {
    let step = gridStep * state.zoom;
    while (step < 10) step *= gridMajorEvery;
    while (step >= 10 * gridMajorEvery) step /= gridMajorEvery;

    ctx.lineWidth = 1;
    for (const major of [false, true]) {
        ctx.strokeStyle = major ? theme.gridMajor : theme.gridMinor;
        ctx.beginPath();
        for (const x of gridLines(state.pan.x, step, width, major)) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
        }
        for (const y of gridLines(state.pan.y, step, height, major)) {
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
        }
        ctx.stroke();
    }
}

// Screen positions of the major or minor grid lines along one axis
function gridLines(origin: number, step: number, size: number, major: boolean): number[] {
    const lines: number[] = [];
    for (let i = Math.ceil(-origin / step); origin + i * step <= size; i++) {
        if ((i % gridMajorEvery === 0) === major) {
            lines.push(Math.round(origin + i * step) + 0.5);
        }
    }
    return lines;
}

// The Bezier curves of all paths
function allCurves(): BezierCurve[] {
    return state.paths.flatMap(path => path.curves);
}

function renderCurves(method: CurvatureMethod): void {
    if (method === CurvatureMethod.ORIGINAL) {
        setStroke(curveColor(method), 1.5, [6, 4]);
    } else {
        setStroke(curveColor(method), 2.5);
    }
    for (const { a, b, c, d } of allCurves().flatMap(curve => displayCurves(curve, method))) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.bezierCurveTo(b.x, b.y, c.x, c.y, d.x, d.y);
        ctx.stroke();
    }
}

// Curvature comb of what is actually displayed (the pieces, if the curve is split),
// with one continuous envelope per curve.
function renderCombs(method: CurvatureMethod): void {
    for (const curve of allCurves()) {
        const pieces = displayCurves(curve, method);
        // whole number of steps, so that the joints are always sampled
        const steps = Math.max(1, Math.round(1 / (state.stepSize * pieces.length)));

        const envelope: Vec2[] = [];
        setStroke(curveColor(method, 0.3), 1);
        for (const piece of pieces) {
            for (let i = 0; i <= steps; i++) {
                const t = i / steps;
                const point = piece.evaluate(t);
                const tip = point.add(piece.normal(t).scale(-piece.curvature(t) * state.curvatureScale));
                strokePolyline(point, tip);
                envelope.push(tip);
            }
        }

        setStroke(curveColor(method, 0.7), 1.5);
        strokePolyline(...envelope);
    }
}

// Handles and control points of the pieces of every split curve
function renderSplits(method: CurvatureMethod): void {
    const color = curveColor(method, 0.6);
    setStroke(color, 1, [3, 3]);
    for (const curve of allCurves()) {
        const pieces = displayCurves(curve, method);
        if (pieces.length === 1) continue; // not split

        for (const { a, b, c, d } of pieces) {
            strokePolyline(a, b);
            strokePolyline(c, d);
            for (const p of [a, b, c, d]) fillDisc(p, 3, color);
        }
    }
}

// Points, tangents and curvature handles are only shown for the selected path.
function selectedPath(): Path | undefined {
    return state.paths[state.selectedPath];
}

function renderTangents(): void {
    const path = selectedPath();
    if (!path) return;

    setStroke(theme.tangent, 1);
    for (const { a, b, c, d } of path.curves) {
        strokePolyline(a, b);
        strokePolyline(c, d);
    }

    // first handle of the Bezier curve being added
    const last = path.curves.at(-1);
    const [start, handle] = last ? [last.d, ...path.pendingPoints] : path.pendingPoints;
    if (handle) strokePolyline(start, handle);
}

function renderCurvatureHandles(): void {
    const path = selectedPath();
    if (!path) return;

    getAnchors(path).forEach((anchor, j) => {
        const { x, y } = handlePosition(anchor);
        const ref = { path: state.selectedPath, index: j };
        const isSelected = sameRef(ref, state.selectedHandle);
        const isActive = isSelected || sameRef(ref, state.hoveredHandle);

        setStroke(theme.handle, 1, [4, 4]);
        strokePolyline(anchor.point, new Vec2(x, y));

        const size = px(isActive ? 6 : 4);
        ctx.fillStyle = theme.handle;
        ctx.fillRect(x - size, y - size, 2 * size, 2 * size);
        if (isSelected) {
            const ring = size + px(3);
            setStroke(theme.handle, 1.5);
            ctx.strokeRect(x - ring, y - ring, 2 * ring, 2 * ring);
        }
    });
}

// Main points are solid, the others are hollow.
function renderPoints(): void {
    selectedPath()?.points().forEach((p, i) => {
        if (i % 3 === 0) {
            fillDisc(p, 4, theme.point);
        } else {
            fillDisc(p, 4, theme.background);
            setStroke(theme.tangent, 1.5);
            strokeCircle(p, px(4));
        }
    });

    const selected = pointAt(state.selectedPoint);
    if (selected) {
        fillDisc(selected, 6, theme.point);
        setStroke(theme.point, 1.5);
        strokeCircle(selected, px(10));
    }
    const hovered = pointAt(state.hoveredPoint);
    if (hovered && hovered !== selected) {
        fillDisc(hovered, 6, theme.point);
    }
}

// Osculating circles at both ends of every Bezier curve
function renderOsculatingCircles(): void {
    const path = selectedPath();
    if (!path) return;

    setStroke(theme.osculating, 1);
    for (const curve of path.curves) {
        renderOsculatingCircle(curve, 0);
        renderOsculatingCircle(curve, 1);
    }
}

function renderOsculatingCircle(curve: BezierCurve, t: 0 | 1): void {
    const radius = 1 / curve.targetCurvature(t); // signed, along the left normal
    if (Math.abs(radius) > maxOsculatingRadius) return;

    const center = curve.evaluate(t).add(curve.normal(t).scale(radius));
    strokeCircle(center, Math.abs(radius));
    fillDisc(center, 2, theme.osculating);
}
