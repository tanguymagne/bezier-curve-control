// Mouse and keyboard interactions with the canvas.

import { state, Mode, getAllPoints, resetView } from "./state.js";
import { Vec2 } from "./vec2.js";
import { canvas } from "./render.js";
import { refresh, setMode } from "./ui.js";
import { addPoint, movePoint, removeLast } from "./editing.js";
import { getAnchors, handlePosition, dragHandle } from "./anchors.js";

const hitRadius = 8; // in pixels
const minZoom = 0.05;
const maxZoom = 30;

type Drag =
    | { kind: "pan", from: Vec2 }                       // last cursor position, on screen
    | { kind: "point", index: number, offset: Vec2 }    // from the point to the cursor
    | { kind: "handle", index: number };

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

// Index of the point closest to the cursor, or -1 if none is within reach.
function findNearest(points: Vec2[], cursor: Vec2): number {
    let nearest = -1;
    let minDistance = hitRadius / state.zoom;
    points.forEach((point, i) => {
        const distance = point.distanceTo(cursor);
        if (distance <= minDistance) {
            minDistance = distance;
            nearest = i;
        }
    });
    return nearest;
}

// Points have priority over curvature handles.
function updateHover(cursor: Vec2): void {
    state.hoveredPoint = findNearest(getAllPoints(), cursor);
    state.hoveredHandle = state.hoveredPoint === -1 ? findNearest(getAnchors().map(handlePosition), cursor) : -1;
}

function addPointAt(cursor: Vec2): void {
    // snap to the hovered point, which is how a curve gets closed
    const { x, y } = getAllPoints()[state.hoveredPoint] ?? cursor;
    addPoint(new Vec2(x, y));
    state.hoveredPoint = getAllPoints().length - 1;
}

// Selects what is under the cursor, if anything, and starts dragging it.
function grab(cursor: Vec2): void {
    state.selectedPoint = state.hoveredPoint;
    state.selectedHandle = state.hoveredHandle;

    if (state.selectedPoint !== -1) {
        const offset = cursor.sub(getAllPoints()[state.selectedPoint]);
        setDrag({ kind: "point", index: state.selectedPoint, offset });
    } else if (state.selectedHandle !== -1) {
        setDrag({ kind: "handle", index: state.selectedHandle });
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
            movePoint(drag.index, cursor.sub(drag.offset));
            break;
        case "handle":
            dragHandle(getAnchors()[drag.index], cursor);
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
        case "KeyD":
            if (drag) return; // the dragged point could be removed
            removeLast();
            refresh();
            break;
        case "KeyR":
            resetView();
            refresh();
            break;
        case "KeyO":
            state.showOsculatingCircles = !state.showOsculatingCircles;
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
