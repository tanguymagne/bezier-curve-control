import { state, CurvatureMethod, pointAt, sameRef } from "./state.js";
import { Vec2 } from "./vec2.js";
import { Path } from "./path.js";
import { BezierCurve } from "./bezierCurve.js";
import { displayCurves } from "./splits.js";
import { getHandles, handlePosition } from "./anchors.js";
import { theme, curveColor, curveColorOnWhite } from "./theme.js";
import { DrawingContext, SvgContext, Box, union } from "./svgContext.js";

export const canvas = document.getElementById("mainCanvas") as HTMLCanvasElement;
const canvasContext = canvas.getContext("2d") as CanvasRenderingContext2D;
let ctx: DrawingContext = canvasContext; // where the helpers below draw

// Grid spacing in world units at zoom 1, with a stronger line every few steps
const gridStep = 20;
const gridMajorEvery = 5;

// Comb envelopes are sampled uniformly, then refined where they are not straight enough: until
// the envelope midway is within envelopeTolerance pixels of the segment. An interval where the
// curve covers less than envelopeMinCurveSegment pixels is not refined: there, at a sharp turn,
// the curvature is nearly infinite.
const envelopeTolerance = 0.25;
const envelopeMinCurveSegment = 0.5;
const envelopeStartSteps = 16;
const envelopeMaxDepth = 16; // halvings of an interval, in case

const maxOsculatingRadius = 1e5; // beyond this the circle is essentially a line: skip it

const exportMargin = 20; // in pixels, around the drawing in an SVG export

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

// The drawing as displayed, at the current zoom, as an SVG document in CSS pixels.
// It is cropped to the curves and what goes with them, wherever they are, with a margin.
// With no curves, it is the canvas as displayed.
export function exportSvg(): string {
    try {
        const box = drawingBox();
        let { width, height } = canvas.getBoundingClientRect();
        let corner = new Vec2(0, 0); // of the export, in canvas pixels
        if (box) {
            // whole pixels, so that the grid stays sharp
            corner = new Vec2(Math.floor(box.left) - exportMargin, Math.floor(box.top) - exportMargin);
            width = Math.ceil(box.right) + exportMargin - corner.x;
            height = Math.ceil(box.bottom) + exportMargin - corner.y;
        }
        const svg = new SvgContext(width, height);
        draw(svg, width, height, 1, state.pan.sub(corner));
        return svg.toString();
    } finally {
        ctx = canvasContext;
    }
}

// Box in canvas pixels of what draw() shows besides the background and the grid; null if nothing.
// An osculating circle larger than the rest is left out: at a nearly flat end it is huge.
function drawingBox(): Box | null {
    const measure = new SvgContext(0, 0);
    ctx = measure;
    drawContent(state.pan, false);
    let box = measure.drawnBox;
    if (!box || !state.showOsculatingCircles) return box;

    const size = Math.max(box.right - box.left, box.bottom - box.top);
    for (const { center, radius } of osculatingCircles()) {
        const r = radius * state.zoom;
        if (2 * r > size) continue;
        const c = center.scale(state.zoom).add(state.pan);
        const extent = Math.max(r + 0.5, 2); // the circle and its centre
        box = union(box, { left: c.x - extent, top: c.y - extent, right: c.x + extent, bottom: c.y + extent });
    }
    return box;
}

// Draws the scene on a view of width x height CSS pixels, with pixelRatio device pixels each.
// pan is the position of the world origin in the view.
function draw(context: DrawingContext, width: number, height: number, pixelRatio: number,
    pan = state.pan): void {
    ctx = context;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    group("background", () => {
        ctx.fillStyle = theme.background;
        ctx.fillRect(0, 0, width, height);
    });
    if (state.showGrid) group("grid", () => renderGrid(width, height, pan));
    drawContent(pan, true);
}

// Everything above the background and the grid, with or without the osculating circles.
// In an SVG export, each curve (path) has a group, and the selected one two more:
// its osculating circles below all curves, and its points and handles above them.
function drawContent(pan: Vec2, withOsculatingCircles: boolean): void {
    // round joints and caps for every line (resizing the canvas resets them)
    ctx.lineJoin = "round";
    ctx.lineCap = "round";

    // From here on, coordinates are in world units and sizes go through px().
    ctx.save();
    ctx.translate(pan.x, pan.y);
    ctx.scale(state.zoom, state.zoom);

    const selected = `curve-${state.selectedPath + 1}`;
    if (withOsculatingCircles && state.showOsculatingCircles) {
        group(`${selected}-osculating-circles`, renderOsculatingCircles);
    }
    state.paths.forEach((path, i) => group(`curve-${i + 1}`, () => renderPath(path, `curve-${i + 1}`)));
    if (selectedPath()) {
        group(`${selected}-controls`, () => {
            group(`${selected}-tangents`, renderTangents);
            group(`${selected}-curvature-handles`, renderCurvatureHandles);
            group(`${selected}-points`, renderPoints);
        });
    }

    ctx.restore();
}

// One group per curvature method shown, with the curve, its comb and its splits
function renderPath(path: Path, id: string): void {
    for (const method of Object.values(CurvatureMethod)) {
        const options = state.display[method];
        if (!options.show) continue;
        const methodId = `${id}-${method}`;
        group(methodId, () => {
            group(`${methodId}-curve`, () => renderCurves(path, method));
            if (options.showComb) group(`${methodId}-comb`, () => renderComb(path, method, `${methodId}-comb`));
            if (options.showSplits) group(`${methodId}-splits`, () => renderSplits(path, method));
        });
    }
}

// ---- Drawing helpers ----

// Draws in a group of the SVG export; on the canvas, it only draws.
function group(id: string, drawGroup: () => void): void {
    ctx.beginGroup?.(id);
    drawGroup();
    ctx.endGroup?.();
}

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
function renderGrid(width: number, height: number, pan: Vec2): void {
    let step = gridStep * state.zoom;
    while (step < 10) step *= gridMajorEvery;
    while (step >= 10 * gridMajorEvery) step /= gridMajorEvery;

    ctx.lineWidth = 1;
    for (const major of [false, true]) {
        ctx.strokeStyle = major ? theme.gridMajor : theme.gridMinor;
        ctx.beginPath();
        for (const x of gridLines(pan.x, step, width, major)) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
        }
        for (const y of gridLines(pan.y, step, height, major)) {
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

function renderCurves(path: Path, method: CurvatureMethod): void {
    if (method === CurvatureMethod.ORIGINAL) {
        setStroke(curveColor(method), 1.5, [6, 4]);
    } else {
        setStroke(curveColor(method), 2.5);
    }
    for (const { a, b, c, d } of path.curves.flatMap(curve => displayCurves(curve, method))) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.bezierCurveTo(b.x, b.y, c.x, c.y, d.x, d.y);
        ctx.stroke();
    }
}

// Curvature comb of what is actually displayed (the pieces, if the curve is split): sparse
// normals, then one continuous, finely sampled envelope per Bezier curve, each in a group.
function renderComb(path: Path, method: CurvatureMethod, id: string): void {
    const pieces = path.curves.map(curve => displayCurves(curve, method));
    group(`${id}-normals`, () => {
        setStroke(curveColorOnWhite(method, 0.3), 1);
        for (const curvePieces of pieces) {
            // whole number of steps, so that the joints are always sampled
            const steps = Math.max(1, Math.round(1 / (state.normalStep * curvePieces.length)));
            for (const piece of curvePieces) {
                for (let i = 0; i <= steps; i++) {
                    strokePolyline(piece.evaluate(i / steps), combTip(piece, i / steps));
                }
            }
        }
    });

    group(`${id}-envelope`, () => {
        setStroke(curveColorOnWhite(method, 0.7), 1.5);
        for (const curvePieces of pieces) strokePolyline(...curvePieces.flatMap(envelopePoints));
    });
}

// End of the comb normal at t: along the normal, at a length proportional to the curvature
function combTip(curve: BezierCurve, t: number): Vec2 {
    return curve.evaluate(t).add(curve.normal(t).scale(-curve.curvature(t) * state.curvatureScale));
}

// Points of the comb envelope of a Bezier curve, from t = 0 to 1
function envelopePoints(curve: BezierCurve): Vec2[] {
    const tolerance = px(envelopeTolerance);
    const minCurveLength = px(envelopeMinCurveSegment);
    const points = [combTip(curve, 0)];

    // adds the points after p0 up to p1, at t0 and t1
    const refine = (t0: number, p0: Vec2, t1: number, p1: Vec2, depth: number): void => {
        const t = (t0 + t1) / 2, p = combTip(curve, t);
        if (depth < envelopeMaxDepth && p.distanceToSegment(p0, p1) > tolerance
            && curve.evaluate(t0).distanceTo(curve.evaluate(t1)) > minCurveLength) {
            refine(t0, p0, t, p, depth + 1);
            refine(t, p, t1, p1, depth + 1);
        } else {
            points.push(p1);
        }
    };
    for (let i = 0; i < envelopeStartSteps; i++) {
        const t1 = (i + 1) / envelopeStartSteps;
        refine(i / envelopeStartSteps, points[points.length - 1], t1, combTip(curve, t1), 0);
    }
    return points;
}

// Handles and control points of the pieces of every split curve
function renderSplits(path: Path, method: CurvatureMethod): void {
    const color = curveColor(method, 0.6);
    setStroke(color, 1, [3, 3]);
    for (const curve of path.curves) {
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

    getHandles(path).forEach((handle, i) => {
        const { x, y } = handlePosition(handle);
        const ref = { path: state.selectedPath, index: i };
        const isSelected = sameRef(ref, state.selectedHandle);
        const isActive = isSelected || sameRef(ref, state.hoveredHandle);

        setStroke(theme.handle, 1, [4, 4]);
        strokePolyline(handle.point, new Vec2(x, y));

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

// Osculating circles at both ends of every Bezier curve of the selected path, in world units
function osculatingCircles(): { center: Vec2, radius: number }[] {
    const circles = [];
    for (const curve of selectedPath()?.curves ?? []) {
        for (const t of [0, 1] as const) {
            const radius = 1 / curve.targetCurvature(t); // signed, along the left normal
            if (Math.abs(radius) > maxOsculatingRadius) continue;
            const center = curve.evaluate(t).add(curve.normal(t).scale(radius));
            circles.push({ center, radius: Math.abs(radius) });
        }
    }
    return circles;
}

function renderOsculatingCircles(): void {
    setStroke(theme.osculating, 1);
    for (const { center, radius } of osculatingCircles()) {
        strokeCircle(center, radius);
        fillDisc(center, 2, theme.osculating);
    }
}
