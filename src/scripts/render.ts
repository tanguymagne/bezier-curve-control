import { state, getAllPoints, CurvatureMethod, getColor } from "./setUp.js";
import { Point } from "./point.js";
import { BezierCurve } from "./bezierCurve.js";
import { displayCurves } from "./splits.js";
import { theme } from "./theme.js";
import { anchorCount, anchorInfo, handlePosition } from "./curvatureHandles.js";

const canvas = document.getElementById("mainCanvas") as HTMLCanvasElement;
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

export const pointRadius = 3;
export const pointRadiusSquares = pointRadius * pointRadius;

const mainPointRadius = 4;
const activePointRadius = 6;
const selectionRingRadius = 10;
const twoPI = 2 * Math.PI;

const lineWidth = 2.5;

// Grid spacing in world units at zoom 1, with a stronger line every few steps
const gridStep = 20;
const gridMajorEvery = 5;

function drawPointCircle(p: Point, color: string, radius: number = pointRadius) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius / state.zoom, 0, twoPI);
    ctx.fill();
}

// Main points are solid, intermediate control points are hollow.
function drawIntermediatePoint(p: Point) {
    drawPointCircle(p, theme.background, mainPointRadius);
    ctx.strokeStyle = theme.tangent;
    ctx.lineWidth = 1.5 / state.zoom;
    ctx.stroke();
}

function renderPoints() {
    for (let i = 0; i < state.curves.length; i++) {
        const curve = state.curves[i];
        if (i === 0) {
            drawPointCircle(curve.a, theme.point, mainPointRadius);
        }
        drawIntermediatePoint(curve.b);
        drawIntermediatePoint(curve.c);
        drawPointCircle(curve.d, theme.point, mainPointRadius);
    }

    for (let i = 0; i < state.points.length; i++) {
        const point = state.points[i];
        const isStart = (state.curves.length === 0 && i === 0);
        if (isStart) {
            drawPointCircle(point, theme.point, mainPointRadius);
        } else {
            drawIntermediatePoint(point);
        }
    }

    const allPts = getAllPoints();
    if (state.selectedPoint >= 0 && state.selectedPoint < allPts.length) {
        const p = allPts[state.selectedPoint];
        drawPointCircle(p, theme.point, activePointRadius);
        ctx.strokeStyle = theme.point;
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.beginPath();
        ctx.arc(p.x, p.y, selectionRingRadius / state.zoom, 0, twoPI);
        ctx.stroke();
    }
    if (state.hoveredPoint >= 0 && state.hoveredPoint < allPts.length && state.hoveredPoint !== state.selectedPoint) {
        drawPointCircle(allPts[state.hoveredPoint], theme.point, activePointRadius);
    }
}

function renderLines() {
    ctx.lineWidth = lineWidth / state.zoom;

    for (const opts of Object.values(state.displayState)) {
        if (!opts.show) continue;
        for (const [i, curve] of state.curves.entries()) {
            ctx.save();
            if (opts.name === CurvatureMethod.ORIGINAL) {
                ctx.setLineDash([6 / state.zoom, 4 / state.zoom]);
                ctx.lineWidth = 1.5 / state.zoom;
            }
            ctx.strokeStyle = getColor(opts.name);
            for (const piece of displayCurves(curve, opts.name)) {
                ctx.beginPath();
                ctx.moveTo(piece.a.x, piece.a.y);
                ctx.bezierCurveTo(piece.b.x, piece.b.y,
                    piece.c.x, piece.c.y,
                    piece.d.x, piece.d.y
                );
                ctx.stroke();
            }
            ctx.restore();
        }
        if (opts.showCurvature) {
            renderCurvature(opts.name);
        }
        if (opts.showSplit) {
            renderSplitControlPoints(opts.name);
        }
    }
}

function drawSegment(first: Point, second: Point) {
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(second.x, second.y);
    ctx.stroke();
}

function renderCurvature(method: CurvatureMethod) {
    ctx.save();
    ctx.lineJoin = 'round';
    const curvesSizs = state.curves.length;
    for (let i = 0; i < curvesSizs; i++) {
        // Draw the comb on what is actually displayed (the split pieces, if any),
        // collecting one continuous outer line across all pieces of this curve.
        const pieces = displayCurves(state.curves[i], method);
        const pieceStep = state.stepSize * pieces.length;   // keep the same density as one curve

        const outerPoints: Point[] = [];

        ctx.strokeStyle = getColor(method, 0.3);
        ctx.lineWidth = 1 / state.zoom;

        // integer number of steps so that t = 1 (the joint) is always sampled
        const n = Math.max(1, Math.round(1 / pieceStep));

        for (const curve of pieces) {
            for (let j = 0; j <= n; j++) {
                const exactT = j / n;

                const point = curve.evaluate(exactT);
                const normal = curve.normal(exactT);

                const k = curve.curvature(exactT);

                const outerPoint = Point.addVector(point, normal.scale(state.curvatureScale * -k));
                outerPoints.push(outerPoint);

                drawSegment(point, outerPoint);
            }
        }

        if (outerPoints.length > 0) {
            ctx.beginPath();
            ctx.strokeStyle = getColor(method, 0.7);
            ctx.lineWidth = 1.5 / state.zoom;

            ctx.moveTo(outerPoints[0].x, outerPoints[0].y);
            for (let j = 1; j < outerPoints.length; j++) {
                ctx.lineTo(outerPoints[j].x, outerPoints[j].y);
            }

            ctx.stroke();
        }
    }
    ctx.restore();
}

// Control polygons and control points of the sub-curves of every split curve
// (only curves with an imposed curvature are split).
function renderSplitControlPoints(method: CurvatureMethod) {
    for (const curve of state.curves) {
        if (curve.curvatureStart === null && curve.curvatureEnd === null)
            continue;
        const pieces = displayCurves(curve, method);
        if (pieces.length < 2)
            continue; // degenerate split: nothing to show
        pieces.forEach((piece, i) => {
            const color = getColor(method, 0.6);
            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = 1 / state.zoom;
            ctx.setLineDash([3 / state.zoom, 3 / state.zoom]);
            ctx.beginPath();
            ctx.moveTo(piece.a.x, piece.a.y);
            ctx.lineTo(piece.b.x, piece.b.y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(piece.c.x, piece.c.y);
            ctx.lineTo(piece.d.x, piece.d.y);
            ctx.stroke();
            ctx.restore();
            for (const p of [piece.a, piece.b, piece.c, piece.d]) {
                drawPointCircle(p, color);
            }
        });
    }
}

const curvatureHandleSize = 4;

function renderCurvatureHandles() {

    for (let j = 0; j < anchorCount(); j++) {
        const info = anchorInfo(j);
        const h = handlePosition(j);
        if (!info || !h) continue;

        // dashed guide along the normal ray
        ctx.save();
        ctx.strokeStyle = theme.handle;
        ctx.lineWidth = 1 / state.zoom;
        ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
        drawSegment(info.point, h);
        ctx.restore();

        const isSelected = j === state.selectedCurvatureHandle;
        const isBig = isSelected || j === state.hoveredCurvatureHandle;
        const size = (isBig ? 1.5 * curvatureHandleSize : curvatureHandleSize) / state.zoom;
        ctx.fillStyle = theme.handle;
        ctx.fillRect(h.x - size, h.y - size, 2 * size, 2 * size);
        if (isSelected) {
            const ring = size + 3 / state.zoom;
            ctx.strokeStyle = theme.handle;
            ctx.lineWidth = 1.5 / state.zoom;
            ctx.strokeRect(h.x - ring, h.y - ring, 2 * ring, 2 * ring);
        }
    }
}



const maxOsculatingRadius = 1e5; // beyond this the circle is essentially a line: skip it
// Osculating circle at parameter t of a piece: centre P + n / kappa (n = left normal).
function drawOsculatingCircle(piece: BezierCurve, t: number) {
    let k: number;
    if (t === 0 && piece.curvatureStart !== null) {
        k = piece.curvatureStart;
    }
    else if (t === 1 && piece.curvatureEnd !== null) {
        k = piece.curvatureEnd;
    }
    else {
        k = piece.curvature(t);
    }
    if (Math.abs(k) < 1 / maxOsculatingRadius) return;

    const p = piece.evaluate(t);
    const center = Point.addVector(p, piece.normal(t).scale(1 / k));
    const radius = 1 / Math.abs(k);

    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, twoPI);
    ctx.stroke();

    // drawSegment(p, center);
    drawPointCircle(center, theme.osculating, 2);
}

// Osculating circles at both endpoints of every segment
function renderOsculatingCircles() {
    if (!state.visibleOsculatingCircles)
        return;

    ctx.save();
    ctx.strokeStyle = theme.osculating;
    ctx.lineWidth = 1 / state.zoom;
    for (const curve of state.curves) {
        drawOsculatingCircle(curve, 0);
        drawOsculatingCircle(curve, 1);
    }
    ctx.restore();
}

function renderDerivatives() {
    ctx.strokeStyle = theme.tangent;
    ctx.lineWidth = 1 / state.zoom;

    for (const curve of state.curves) {
        drawSegment(curve.a, curve.b);
        drawSegment(curve.c, curve.d);
    }

    if (state.curves.length === 0) {
        if (state.points.length >= 2) {
            drawSegment(state.points[0], state.points[1]);
        }
    } else {
        const lastCurve = state.curves[state.curves.length - 1];
        if (state.points.length >= 1) {
            drawSegment(lastCurve.d, state.points[0]);
        }
    }
}

// Drawn in screen space, so that the lines stay one crisp pixel wide at any zoom.
function renderGrid(width: number, height: number) {
    let step = gridStep * state.zoom;
    while (step < 10) step *= gridMajorEvery;
    while (step >= 10 * gridMajorEvery) step /= gridMajorEvery;

    ctx.lineWidth = 1;
    for (const major of [false, true]) {
        ctx.strokeStyle = major ? theme.gridMajor : theme.gridMinor;
        ctx.beginPath();
        for (let i = Math.ceil(-state.pan.x / step); state.pan.x + i * step <= width; i++) {
            if ((i % gridMajorEvery === 0) !== major) continue;
            const x = Math.round(state.pan.x + i * step) + 0.5;
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
        }
        for (let i = Math.ceil(-state.pan.y / step); state.pan.y + i * step <= height; i++) {
            if ((i % gridMajorEvery === 0) !== major) continue;
            const y = Math.round(state.pan.y + i * step) + 0.5;
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
        }
        ctx.stroke();
    }
}

export function render() {
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = theme.background;
    ctx.fillRect(0, 0, width, height);
    renderGrid(width, height);

    ctx.save();
    ctx.translate(state.pan.x, state.pan.y);
    ctx.scale(state.zoom, state.zoom);

    renderOsculatingCircles();
    renderLines();
    renderDerivatives();
    renderCurvatureHandles();
    renderPoints();

    ctx.restore();
}
