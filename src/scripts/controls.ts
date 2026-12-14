import { state, Mode, getAllPoints } from "./setUp.js";
import { render, pointRadius } from "./render.js";
import { GeometricFunctions } from "./geometricFunctions.js";
import { isDragging, isPanning } from "./buttonPressed.js";
import { Point } from "./point.js";
import { findCurvatureHandle } from "./curvatureHandles.js";
import { setupMode } from "./setupUI.js";

window.addEventListener('keydown', (event: KeyboardEvent): void => {
    if (event.code === "KeyA")
        setupMode(Mode.ADDING);
    else if (event.code === "KeyM" || event.code === "KeyE")
        setupMode(Mode.MOVING);
    else if (event.code === "KeyD")
        setupMode(Mode.REMOVING);
    else if (event.code === "KeyR") {
        state.zoom = 1.0;
        state.pan = { x: 0, y: 0 };
        render();
    }
    else if (event.code === "KeyO") {
        state.visibleOsculatingCircles = !state.visibleOsculatingCircles;
        (document.getElementById("checkOsculating") as HTMLInputElement).checked = state.visibleOsculatingCircles;
        render();
    }
});

const canvas = document.getElementById("mainCanvas") as HTMLCanvasElement;

export function getInfluenceRadiusSquared(): number {
    const r = (pointRadius + 5) / state.zoom;
    return r * r;
}

export const influenceRadiusSquared = Math.pow(pointRadius + 5, 2);

export function getCanvasCursor(event: MouseEvent): Point {
    const rect = canvas.getBoundingClientRect();
    return {
        x: (event.clientX - rect.left - state.pan.x) / state.zoom,
        y: (event.clientY - rect.top - state.pan.y) / state.zoom
    };
}


//mouse controls

//the moving the mouse and the cursor is on an existing point, that point becomes hovered in the state
function evaluateHover(event: MouseEvent): void {
    const cursor = getCanvasCursor(event);

    let minDist = Infinity;
    let idx: number = -1;

    const allPts = getAllPoints();
    const infRadiusSq = getInfluenceRadiusSquared();
    allPts.forEach((point, index) => {
        const sqDistance = GeometricFunctions.squaredDistance(cursor, point);
        if (sqDistance <= infRadiusSq && sqDistance <= minDist) {
            minDist = sqDistance;
            idx = index;
        }
    });

    state.hoveredPoint = idx;
    state.hoveredCurvatureHandle = idx === -1 ? findCurvatureHandle(cursor, infRadiusSq) : -1;

    render();
}

canvas.addEventListener('mousemove', (event: MouseEvent): void => {
    if (isDragging || isPanning)
        return;

    evaluateHover(event);
});


// the wheel governs the zoom
canvas.addEventListener('wheel', (event: WheelEvent): void => {
    event.preventDefault();

    const zoomFactor = event.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.min(Math.max(state.zoom * zoomFactor, 0.05), 30.0);

    const rect = canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    // Anchor zoom to mouse cursor
    state.pan.x = mouseX - (mouseX - state.pan.x) * (newZoom / state.zoom);
    state.pan.y = mouseY - (mouseY - state.pan.y) * (newZoom / state.zoom);
    state.zoom = newZoom;

    // Re-evaluate hovered point under cursor after zoom
    evaluateHover(event);
}, { passive: false });