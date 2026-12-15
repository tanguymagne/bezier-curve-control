// Mouse and keyboard interactions with the canvas.

import { state, Mode, CurvatureMethod, PointRef, pointAt, resetView, minZoom, maxZoom } from "./state.js";
import { Vec2 } from "./vec2.js";
import { Path } from "./path.js";
import { canvas } from "./render.js";
import { refresh, setMode, fitAll } from "./ui.js";
import { addPoint, movePoint, removeLast, deselectPath, selectPath, deleteSelectedPath } from "./editing.js";
import { displayCurves } from "./splits.js";
import { getHandles, handlePosition, dragHandle } from "./anchors.js";

const hitRadius = 8; // in pixels

type Drag =
    | { kind: "pan", from: Vec2 }                       // last cursor position, on screen
    | { kind: "point", ref: PointRef, offset: Vec2 }    // from the point to the cursor
    | { kind: "handle", ref: PointRef };

let drag: Drag | null = null;

function setDrag(newDrag: Drag | null): void {
    drag = newDrag;
    canvas.classList.toggle("dragging", drag !== null);
}

function screenPosition(event: MouseEvent): Vec2 {
    const rect = canvas.getBoundingClientRect();
    return new Vec2(event.clientX - rect.left, event.clientY - rect.top);
}

function worldPosition(event: MouseEvent): Vec2 {
    return screenPosition(event).sub(state.pan).scale(1 / state.zoom);
}

// The point of the selected path closest to the cursor among the points given
// for it, or null if none is within reach.
function findNearest(pointsOfPath: (path: Path) => Vec2[], cursor: Vec2): PointRef | null {
    const path = state.paths[state.selectedPath];
    if (!path) return null;

    let nearest: PointRef | null = null;
    let minDistance = hitRadius / state.zoom;
    pointsOfPath(path).forEach((point, i) => {
        const distance = point.distanceTo(cursor);
        if (distance <= minDistance) {
            minDistance = distance;
            nearest = { path: state.selectedPath, index: i };
        }
    });
    return nearest;
}

// Index of the path closest to the cursor, among the displayed curves within reach, or -1.
function findPath(cursor: Vec2): number {
    const methods = Object.values(CurvatureMethod).filter(method => state.display[method].show);
    let nearest = -1;
    let minDistance = hitRadius / state.zoom;
    state.paths.forEach((path, p) => {
        for (const piece of path.curves.flatMap(curve => methods.flatMap(method => displayCurves(curve, method)))) {
            const distance = piece.distanceTo(cursor);
            if (distance <= minDistance) {
                minDistance = distance;
                nearest = p;
            }
        }
    });
    return nearest;
}

// Points have priority over curvature handles, and both over curves.
function updateHover(cursor: Vec2): void {
    state.hoveredPoint = findNearest(path => path.points(), cursor);
    state.hoveredHandle = state.hoveredPoint ? null : findNearest(path => getHandles(path).map(handlePosition), cursor);
    const isOverHandle = state.hoveredPoint || state.hoveredHandle;
    state.hoveredPath = state.mode === Mode.EDIT && !isOverHandle ? findPath(cursor) : -1;
}

function addPointAt(cursor: Vec2): void {
    // snap to the hovered point, which is how a curve gets closed
    const { x, y } = pointAt(state.hoveredPoint) ?? cursor;
    state.hoveredPoint = addPoint(new Vec2(x, y));
}

// Edit mode: selects and starts dragging the point or handle under the cursor,
// else selects the path under the cursor, else deselects everything.
function grab(cursor: Vec2): void {
    state.selectedPoint = state.hoveredPoint;
    state.selectedHandle = state.hoveredHandle;

    const point = pointAt(state.selectedPoint);
    if (state.selectedPoint && point) {
        setDrag({ kind: "point", ref: state.selectedPoint, offset: cursor.sub(point) });
    } else if (state.selectedHandle) {
        setDrag({ kind: "handle", ref: state.selectedHandle });
    } else if (state.hoveredPath !== -1) {
        selectPath(state.hoveredPath);
        updateHover(cursor);
    } else {
        deselectPath();
    }
}

function onMouseDown(event: MouseEvent): void {
    const isLeft = event.button === 0;
    const isPan = event.button === 1 || event.button === 2 || (isLeft && event.altKey);

    if (isPan) {
        setDrag({ kind: "pan", from: screenPosition(event) });
    } else if (isLeft && state.mode === Mode.ADD) {
        addPointAt(worldPosition(event));
    } else if (isLeft) {
        grab(worldPosition(event));
    }
    refresh();
}

function onMouseMove(event: MouseEvent): void {
    const cursor = worldPosition(event);
    switch (drag?.kind) {
        case "pan": {
            const position = screenPosition(event);
            state.pan = state.pan.add(position.sub(drag.from));
            drag.from = position;
            break;
        }
        case "point":
            movePoint(state.paths[drag.ref.path], drag.ref.index, cursor.sub(drag.offset));
            break;
        case "handle":
            dragHandle(getHandles(state.paths[drag.ref.path])[drag.ref.index], cursor);
            break;
        default:
            updateHover(cursor);
    }
    refresh();
}

function stopDrag(): void {
    setDrag(null);
    refresh();
}

// Zooms around the cursor
function onWheel(event: WheelEvent): void {
    event.preventDefault();

    const factor = event.deltaY < 0 ? 1.1 : 0.9;
    const zoom = Math.min(Math.max(state.zoom * factor, minZoom), maxZoom);
    const position = screenPosition(event);
    state.pan = position.sub(position.sub(state.pan).scale(zoom / state.zoom));
    state.zoom = zoom;

    if (!drag) updateHover(worldPosition(event));
    refresh();
}

function onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return; // browser shortcuts

    switch (event.code) {
        case "KeyA":
            setMode(Mode.ADD);
            break;
        case "KeyE":
        case "KeyM":
            setMode(Mode.EDIT);
            break;
        case "KeyN":
            if (drag) return; // the dragged point could be discarded
            deselectPath();
            refresh();
            break;
        case "KeyD":
            if (drag) return; // the dragged point could be removed
            removeLast();
            refresh();
            break;
        case "Delete":
        case "Backspace":
            if (drag) return; // the dragged point would be gone
            event.preventDefault(); // Backspace can go back in history in some browsers
            deleteSelectedPath();
            refresh();
            break;
        case "KeyR":
            resetView();
            refresh();
            break;
        case "KeyF":
            fitAll();
            break;
        case "KeyO":
            state.showOsculatingCircles = !state.showOsculatingCircles;
            refresh();
            break;
        case "KeyG":
            state.showGrid = !state.showGrid;
            refresh();
            break;
    }
}

export function setupInput(): void {
    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("mousemove", onMouseMove);
    canvas.addEventListener("mouseup", stopDrag);
    canvas.addEventListener("mouseleave", stopDrag);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("contextmenu", event => event.preventDefault());
    window.addEventListener("keydown", onKeyDown);
}
