import { state, getAllPoints, CurvatureMethod, getColor } from "./setUp.js";
import { Point } from "./point.js";
import { BezierCurve } from "./bezierCurve.js";
import { displayCurves } from "./splits.js";
import { anchorCount, anchorInfo, handlePosition } from "./curvatureHandles.js";

const canvas = document.getElementById("mainCanvas") as HTMLCanvasElement;
const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

export const pointRadius = 3;
export const pointRadiusSquares = pointRadius * pointRadius;

const selectedPointRadius = 6;
const twoPI = 2 * Math.PI;
const pointColor = 'black';
const intermediatePointColor = 'darkgrey';
const pointSelectedColor = 'blue';

const lineWidth = 2;

function drawPointCircle(p: Point, color: string, radius: number = pointRadius) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius / state.zoom, 0, twoPI);
    ctx.fill();
}

function renderPoints() {
    for (let i = 0; i < state.curves.length; i++) {
        const curve = state.curves[i];
        if (i === 0) {
            drawPointCircle(curve.a, pointColor);
        }
        drawPointCircle(curve.b, intermediatePointColor);
        drawPointCircle(curve.c, intermediatePointColor);
        drawPointCircle(curve.d, pointColor);
    }

    for (let i = 0; i < state.points.length; i++) {
        const point = state.points[i];
        const isStart = (state.curves.length === 0 && i === 0);
        drawPointCircle(point, isStart ? pointColor : intermediatePointColor);
    }

    const allPts = getAllPoints();
    if (state.selectedPoint >= 0 && state.selectedPoint < allPts.length) {
        drawPointCircle(allPts[state.selectedPoint], pointSelectedColor, selectedPointRadius);
    }
    if (state.hoveredPoint >= 0 && state.hoveredPoint < allPts.length && state.hoveredPoint !== state.selectedPoint) {
        drawPointCircle(allPts[state.hoveredPoint], pointColor, selectedPointRadius);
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
            ctx.strokeStyle = getColor(opts.name, false);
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
            renderCurvature(opts.name, getColor(opts.name, true));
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

function renderCurvature(method: CurvatureMethod, strokeColor: string) {
    ctx.save();
    const curvesSizs = state.curves.length;
    for (let i = 0; i < curvesSizs; i++) {
        // Draw the comb on what is actually displayed (the split pieces, if any),
        // collecting one continuous outer line across all pieces of this curve.
        const pieces = displayCurves(state.curves[i], method);
        const pieceStep = state.stepSize * pieces.length;   // keep the same density as one curve

        const outerPoints: Point[] = [];

        ctx.strokeStyle = 'grey';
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
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = 2 / state.zoom;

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
            const color = getColor(method, true);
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

const curvatureHandleColor = 'green';
const selectedCurvatureHandleColor = 'darkgreen';
const curvatureHandleSize = 4;

function renderCurvatureHandles() {

    for (let j = 0; j < anchorCount(); j++) {
        const info = anchorInfo(j);
        const h = handlePosition(j);
        if (!info || !h) continue;

        // dashed guide along the normal ray
        ctx.save();
        ctx.strokeStyle = curvatureHandleColor;
        ctx.lineWidth = 1 / state.zoom;
        ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
        drawSegment(info.point, h);
        ctx.restore();

        const isSelected = j === state.selectedCurvatureHandle;
        const isBig = isSelected || j === state.hoveredCurvatureHandle;
        const size = (isBig ? 2 * curvatureHandleSize : curvatureHandleSize) / state.zoom;
        ctx.fillStyle = isSelected ? selectedCurvatureHandleColor : curvatureHandleColor;
        ctx.fillRect(h.x - size, h.y - size, 2 * size, 2 * size);
    }
}



const osculatingCircleColor = 'purple';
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
    drawPointCircle(center, osculatingCircleColor, 2);
}

// Osculating circles at both endpoints of every segment
function renderOsculatingCircles() {
    if (!state.visibleOsculatingCircles)
        return;

    ctx.save();
    ctx.strokeStyle = osculatingCircleColor;
    ctx.lineWidth = 1 / state.zoom;
    for (const curve of state.curves) {
        drawOsculatingCircle(curve, 0);
        drawOsculatingCircle(curve, 1);
    }
    ctx.restore();
}

function renderDerivatives() {
    ctx.strokeStyle = 'grey';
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

export function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(state.pan.x, state.pan.y);
    ctx.scale(state.zoom, state.zoom);

    renderLines();
    renderDerivatives();
    renderCurvatureHandles();
    renderPoints();
    renderOsculatingCircles();

    ctx.restore();
}
