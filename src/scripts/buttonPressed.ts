import { state, Mode, getCursorStyle, ContinuityMode, getAllPoints } from "./setUp.js";
import { render } from "./render.js";
import { GeometricFunctions } from "./geometricFunctions.js";
import { influenceRadiusSquared, getInfluenceRadiusSquared } from "./controls.js";
import { Point } from "./point.js";
import { BezierCurve } from "./bezierCurve.js";
import { updateCurvatureLabel } from "./setupUI.js";
import { setAnchorCurvature, kappaFromCursor } from "./curvatureHandles.js";

const canvas = document.getElementById("mainCanvas") as HTMLCanvasElement;
export let isDragging = false;
export let isPanning = false;
let draggingCurvature = false;
let startPanX = 0;
let startPanY = 0;
let offsetX = 0;
let offsetY = 0;

function getMousePos(canvas: HTMLCanvasElement, event: MouseEvent): Point {
    const rect = canvas.getBoundingClientRect();
    return new Point(
        (event.clientX - rect.left - state.pan.x) / state.zoom,
        (event.clientY - rect.top - state.pan.y) / state.zoom,
    );
}

function updateContinuityOppositeHandle(movedPoint: Point): void {
    if (state.continuityMode === ContinuityMode.NONE) return;

    const numCurves = state.curves.length;
    if (numCurves < 2) return;

    const isClosed = GeometricFunctions.distance(state.curves[0].a, state.curves[numCurves - 1].d) < 1e-5;

    for (let i = 0; i < numCurves; i++) {
        const curve = state.curves[i];

        // Se muovo 'c', la maniglia 'b' della curva successiva deve allinearsi
        if (movedPoint === curve.c) {
            let nextCurve: BezierCurve | null = null;
            if (i + 1 < numCurves) {
                nextCurve = state.curves[i + 1];
            } else if (isClosed) {
                nextCurve = state.curves[0];
            }

            if (nextCurve) {
                const P = curve.d;
                const opposite = nextCurve.b;

                if (state.continuityMode === ContinuityMode.C1) {
                    opposite.x = 2 * P.x - curve.c.x;
                    opposite.y = 2 * P.y - curve.c.y;
                } else if (state.continuityMode === ContinuityMode.G1) {
                    const vx = P.x - curve.c.x;
                    const vy = P.y - curve.c.y;
                    const dist = Math.hypot(vx, vy);

                    if (dist > 1e-6) {
                        const currentLen = GeometricFunctions.distance(P, opposite);
                        const L = currentLen > 1e-4 ? currentLen : dist;
                        opposite.x = P.x + (vx / dist) * L;
                        opposite.y = P.y + (vy / dist) * L;
                    }
                }
            }
            break;
        }

        // Se muovo 'b', la maniglia 'c' della curva precedente deve allinearsi
        if (movedPoint === curve.b) {
            let prevCurve: BezierCurve | null = null;
            if (i > 0) {
                prevCurve = state.curves[i - 1];
            } else if (isClosed) {
                prevCurve = state.curves[numCurves - 1];
            }

            if (prevCurve) {
                const P = curve.a;
                const opposite = prevCurve.c;

                if (state.continuityMode === ContinuityMode.C1) {
                    opposite.x = 2 * P.x - curve.b.x;
                    opposite.y = 2 * P.y - curve.b.y;
                } else if (state.continuityMode === ContinuityMode.G1) {
                    const vx = P.x - curve.b.x;
                    const vy = P.y - curve.b.y;
                    const dist = Math.hypot(vx, vy);

                    if (dist > 1e-6) {
                        const currentLen = GeometricFunctions.distance(P, opposite);
                        const L = currentLen > 1e-4 ? currentLen : dist;
                        opposite.x = P.x + (vx / dist) * L;
                        opposite.y = P.y + (vy / dist) * L;
                    }
                }
            }
            break;
        }
    }
}

canvas.addEventListener('mousedown', (event: MouseEvent): void => {
    const isPanButton = event.button === 1 || event.button === 2 || (event.button === 0 && event.altKey);

    if (isPanButton) {
        isPanning = true;
        startPanX = event.clientX;
        startPanY = event.clientY;
        canvas.style.cursor = 'grabbing';
        return;
    }

    const cursor = getMousePos(canvas, event);
    const isLeftClick = event.button === 0;

    if (isLeftClick) {
        const allPts = getAllPoints();

        if (state.mode === Mode.SELECT) {
            let minDist = Infinity;
            let idx = -1;
            const infRadiusSq = getInfluenceRadiusSquared ? getInfluenceRadiusSquared() : influenceRadiusSquared;

            allPts.forEach((point, index) => {
                const sqDist = GeometricFunctions.squaredDistance(point, cursor);
                if (sqDist <= infRadiusSq && sqDist <= minDist) {
                    minDist = sqDist;
                    idx = index;
                }
            });

            state.selectedPoint = idx;
            state.selectedCurvatureHandle = -1;
            if (state.selectedPoint !== -1)
                console.log(`selected ${state.selectedPoint}`);
            updateCurvatureLabel();   // slider follows the selected curve
        }
        else if (state.mode === Mode.ADDING) {
            const ptToAdd = (state.hoveredPoint !== -1 && state.hoveredPoint < allPts.length)
                ? new Point(allPts[state.hoveredPoint].x, allPts[state.hoveredPoint].y)
                : cursor;

            if (state.curves.length === 0) {
                state.points.push(ptToAdd);
                if (state.points.length === 4) {
                    const segment = new BezierCurve(
                        state.points[0],
                        state.points[1],
                        state.points[2],
                        state.points[3]
                    );
                    state.curves.push(segment);
                    state.points = [];
                    updateCurvatureLabel();
                }
            } else {
                state.points.push(ptToAdd);
                if (state.points.length === 3) {
                    const lastCurve = state.curves[state.curves.length - 1];
                    const segment = new BezierCurve(
                        lastCurve.d,
                        state.points[0],
                        state.points[1],
                        state.points[2]
                    );
                    state.curves.push(segment);
                    state.points = [];
                    updateCurvatureLabel();
                }
            }

            const updatedPts = getAllPoints();
            state.hoveredPoint = updatedPts.length - 1;
        }
        else if (state.mode === Mode.REMOVING) {
            if (state.points.length > 0) {
                state.points.pop();
            } else if (state.curves.length > 0) {
                state.curves.pop();
            }
            state.hoveredPoint = -1;
            state.selectedPoint = -1;
            state.selectedCurvatureHandle = -1;
            state.hoveredCurvatureHandle = -1;
            updateCurvatureLabel();   // after resetting the selection
        }
        else if (state.mode === Mode.MOVING) {
            // curvature handle (control points have priority)
            if (state.hoveredPoint === -1 && state.hoveredCurvatureHandle !== -1) {
                state.selectedCurvatureHandle = state.hoveredCurvatureHandle;
                state.selectedPoint = -1;
                updateCurvatureLabel();
                isDragging = true;
                draggingCurvature = true;
                canvas.style.cursor = 'grabbing';
                render();
                return;
            }

            if (state.hoveredPoint === -1 || state.hoveredPoint >= allPts.length) {
                state.selectedPoint = -1;
                state.selectedCurvatureHandle = -1;
                updateCurvatureLabel();
                render();
                return;
            }

            // clicking a point also selects it: the curvature slider follows its curve
            state.selectedPoint = state.hoveredPoint;
            state.selectedCurvatureHandle = -1;
            updateCurvatureLabel();

            isDragging = true;
            const point = allPts[state.hoveredPoint];
            offsetX = cursor.x - point.x;
            offsetY = cursor.y - point.y;
            canvas.style.cursor = 'grabbing';
        }
    }

    render();
});

canvas.addEventListener('mousemove', (event: MouseEvent) => {
    if (isPanning) {
        const dx = event.clientX - startPanX;
        const dy = event.clientY - startPanY;
        state.pan.x += dx;
        state.pan.y += dy;
        startPanX = event.clientX;
        startPanY = event.clientY;
        render();
        return;
    }

    if (isDragging && draggingCurvature) {
        const j = state.selectedCurvatureHandle;
        const cursor = getMousePos(canvas, event);
        setAnchorCurvature(j, kappaFromCursor(j, cursor));
        updateCurvatureLabel();
        render();
        return;
    }

    if (!isDragging || state.hoveredPoint === -1)
        return;

    const cursor = getMousePos(canvas, event);
    const allPts = getAllPoints();
    if (state.hoveredPoint < 0 || state.hoveredPoint >= allPts.length)
        return;

    const sizePoints = allPts.length - 1;
    let moveOtherEnd = -1;
    if (state.curves.length >= 2) {
        if (state.hoveredPoint === 0 && GeometricFunctions.distance(allPts[0], allPts[sizePoints]) < 1e-5) {
            moveOtherEnd = sizePoints;
        } else if (state.hoveredPoint === sizePoints && GeometricFunctions.distance(allPts[0], allPts[sizePoints]) < 1e-5) {
            moveOtherEnd = 0;
        }
    }

    const newX = cursor.x - offsetX;
    const newY = cursor.y - offsetY;

    // Sticky handles: when dragging an anchor (curve endpoint / joint), the
    // adjacent control points translate with it, so the tangent is preserved.
    const lastCurveIdx = 3 * state.curves.length;
    const isAnchor = (k: number) => k >= 0 && k <= lastCurveIdx && k % 3 === 0;
    if (state.curves.length > 0 && isAnchor(state.hoveredPoint)) {
        const anchor = allPts[state.hoveredPoint];
        const dx = newX - anchor.x;
        const dy = newY - anchor.y;

        const anchors = [state.hoveredPoint];
        if (moveOtherEnd !== -1 && isAnchor(moveOtherEnd))
            anchors.push(moveOtherEnd);

        const anchorPts = new Set<Point>(anchors.map(k => allPts[k]));
        const handles = new Set<Point>();
        for (const k of anchors) {
            for (const n of [k - 1, k + 1]) {
                if (n >= 0 && n <= lastCurveIdx && !anchorPts.has(allPts[n]))
                    handles.add(allPts[n]);
            }
        }

        handles.forEach(h => {
            h.x += dx;
            h.y += dy;
        });
    }

    allPts[state.hoveredPoint].x = newX;
    allPts[state.hoveredPoint].y = newY;

    if (moveOtherEnd !== -1) {
        allPts[moveOtherEnd].x = allPts[state.hoveredPoint].x;
        allPts[moveOtherEnd].y = allPts[state.hoveredPoint].y;
    }

    updateContinuityOppositeHandle(allPts[state.hoveredPoint]);

    // Ricalcola le derivate di tutte le curve
    for (const curve of state.curves) {
        curve.buildDerivatives();
    }

    updateCurvatureLabel();
    render();
});

canvas.addEventListener('mouseup', () => {
    if (isPanning) {
        isPanning = false;
        canvas.style.cursor = getCursorStyle();
        render();
        return;
    }
    isDragging = false;
    draggingCurvature = false;
    canvas.style.cursor = getCursorStyle();
    render();
});

canvas.addEventListener('mouseleave', () => {
    isDragging = false;
    draggingCurvature = false;
    isPanning = false;
    canvas.style.cursor = getCursorStyle();
});