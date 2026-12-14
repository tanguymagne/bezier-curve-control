import { render } from "./render.js";
import { Mode, state, getCursorStyle, ContinuityMode, CurvatureMethod } from "./setUp.js";
import { ensureC1, ensureG1 } from "./ensureProperties.js";
import { anchorInfo, anchorCount } from "./curvatureHandles.js";

const canvas = document.getElementById("mainCanvas") as HTMLCanvasElement;

// The layout is done in style.css: only match the drawing buffer to the
// displayed size and to the screen resolution.
function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);

    render();
}

canvas.addEventListener('contextmenu', (event: MouseEvent) => {
    event.preventDefault();
});

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

const addModeButton = document.getElementById("addMode") as HTMLButtonElement;
const editModeButton = document.getElementById("editMode") as HTMLButtonElement;

export function setupMode(mode: Mode) {
    if (mode === Mode.ADDING) {
        addModeButton.classList.add('btn-selected');
        editModeButton.classList.remove('btn-selected');
        state.mode = Mode.ADDING;
        canvas.style.cursor = getCursorStyle();
    } else if (mode === Mode.MOVING) {
        editModeButton.classList.add('btn-selected');
        addModeButton.classList.remove('btn-selected');
        state.mode = Mode.MOVING;
        canvas.style.cursor = getCursorStyle();
    }
}

if (addModeButton && editModeButton) {
    addModeButton.addEventListener('click', () => {
        setupMode(Mode.ADDING);
    });

    editModeButton.addEventListener('click', () => {
        setupMode(Mode.MOVING);
    });
}

setupMode(state.mode);

const originalCurveCheckbox = document.getElementById("originalCurve") as HTMLInputElement;
const originalCurveCurvatureCheckbox = document.getElementById("originalCurveCurvature") as HTMLInputElement;
const g2Split2CurveCheckbox = document.getElementById("g2Split2Curve") as HTMLInputElement;
const g2Split2CurveCurvatureCheckbox = document.getElementById("g2Split2CurveCurvature") as HTMLInputElement;
const g2Split2CurveSplitCheckbox = document.getElementById("g2Split2CurveSplit") as HTMLInputElement;
const c2Split2CurveCheckbox = document.getElementById("c2Split2Curve") as HTMLInputElement;
const c2Split2CurveCurvatureCheckbox = document.getElementById("c2Split2CurveCurvature") as HTMLInputElement;
const c2Split2CurveSplitCheckbox = document.getElementById("c2Split2CurveSplit") as HTMLInputElement;
const c2Split3CurveCheckbox = document.getElementById("c2Split3Curve") as HTMLInputElement;
const c2Split3CurveCurvatureCheckbox = document.getElementById("c2Split3CurveCurvature") as HTMLInputElement;
const c2Split3CurveSplitCheckbox = document.getElementById("c2Split3CurveSplit") as HTMLInputElement;

function mapElementToCurvatureMethod(element: HTMLInputElement): CurvatureMethod {
    switch (element.id) {
        case "originalCurve":
        case "originalCurveCurvature":
            return CurvatureMethod.ORIGINAL;
        case "g2Split2Curve":
        case "g2Split2CurveCurvature":
        case "g2Split2CurveSplit":
            return CurvatureMethod.G2_2SPLIT;
        case "c2Split2Curve":
        case "c2Split2CurveCurvature":
        case "c2Split2CurveSplit":
            return CurvatureMethod.C2_2SPLIT;
        case "c2Split3Curve":
        case "c2Split3CurveCurvature":
        case "c2Split3CurveSplit":
            return CurvatureMethod.C2_3SPLIT;
        default:
            return CurvatureMethod.ORIGINAL;
    }
}

for (const checkbox of [originalCurveCheckbox, g2Split2CurveCheckbox, c2Split2CurveCheckbox, c2Split3CurveCheckbox]) {
    if (checkbox) {
        checkbox.checked = state.displayState[mapElementToCurvatureMethod(checkbox)].show;
        checkbox.addEventListener('change', () => {
            state.displayState[mapElementToCurvatureMethod(checkbox)].show = checkbox.checked;
            const correspondingCurvatureCheckbox = document.getElementById(checkbox.id + "Curvature") as HTMLInputElement;
            const correspondingSplitCheckbox = document.getElementById(checkbox.id + "Split") as HTMLInputElement;
            if (correspondingCurvatureCheckbox) correspondingCurvatureCheckbox.disabled = !checkbox.checked;
            if (correspondingSplitCheckbox) correspondingSplitCheckbox.disabled = !checkbox.checked;
            render();
        });
    }
}

for (const checkbox of [originalCurveCurvatureCheckbox, g2Split2CurveCurvatureCheckbox, c2Split2CurveCurvatureCheckbox, c2Split3CurveCurvatureCheckbox]) {
    if (checkbox) {
        checkbox.checked = state.displayState[mapElementToCurvatureMethod(checkbox)].showCurvature;
        if (!state.displayState[mapElementToCurvatureMethod(checkbox)].show) {
            checkbox.disabled = true;
        }
        checkbox.addEventListener('change', () => {
            state.displayState[mapElementToCurvatureMethod(checkbox)].showCurvature = checkbox.checked;
            render();
        });
    }
}

for (const checkbox of [g2Split2CurveSplitCheckbox, c2Split2CurveSplitCheckbox, c2Split3CurveSplitCheckbox]) {
    if (checkbox) {
        checkbox.checked = state.displayState[mapElementToCurvatureMethod(checkbox)].showSplit;
        if (!state.displayState[mapElementToCurvatureMethod(checkbox)].show) {
            checkbox.disabled = true;
        }
        checkbox.addEventListener('change', () => {
            state.displayState[mapElementToCurvatureMethod(checkbox)].showSplit = checkbox.checked;
            render();
        });
    }
}


const clearButton = document.getElementById("clearButton") as HTMLButtonElement;
if (clearButton) {
    clearButton.addEventListener('click', () => {
        state.points.splice(0);
        state.curves.splice(0);
        state.selectedPoint = -1;
        state.hoveredPoint = -1;
        state.selectedCurvatureHandle = -1;
        state.hoveredCurvatureHandle = -1;
        state.zoom = 1.0;
        state.pan = { x: 0, y: 0 };
        updateCurvatureLabel();
        render();
    });
}

const stepSizeSlider = document.getElementById("stepSizeSlider") as HTMLInputElement;
const stepSizeValue = document.getElementById("stepSizeValue") as HTMLSpanElement;

function modifyStepSizeSlider() {
    const newValue = parseFloat(stepSizeSlider.value);
    state.stepSize = newValue;
    stepSizeValue.textContent = newValue.toFixed(4);
}

if (stepSizeSlider) {
    modifyStepSizeSlider();
    stepSizeSlider.addEventListener('input', () => {
        modifyStepSizeSlider();
        render();
    });
}

const scaleSlider = document.getElementById("scaleSlider") as HTMLInputElement;
const scaleValue = document.getElementById("scaleValue") as HTMLSpanElement;

function modifyScaleSlider() {
    const newValue = parseFloat(scaleSlider.value);
    state.curvatureScale = newValue;
    scaleValue.textContent = newValue.toString();
}

if (scaleSlider) {
    modifyScaleSlider();
    scaleSlider.addEventListener('input', () => {
        modifyScaleSlider();
        render();
    });
}

const checkOsculating = document.getElementById("checkOsculating") as HTMLInputElement;
if (checkOsculating) {
    checkOsculating.checked = state.visibleOsculatingCircles;
    checkOsculating.addEventListener('change', () => {
        state.visibleOsculatingCircles = checkOsculating.checked;
        render();
    });
}


const curvatureValue = document.getElementById("curvatureValue") as HTMLSpanElement;
const curvatureCurve = document.getElementById("curvatureCurve") as HTMLSpanElement;

// Anchor index j of the current selection: the selected handle, or the selected point
// if it is a main point. -1 if nothing suitable is selected.
function selectedAnchor(): number {
    if (state.selectedCurvatureHandle !== -1) return state.selectedCurvatureHandle;

    const k = state.selectedPoint;
    const n = state.curves.length;
    if (n === 0 || k < 0 || k > 3 * n || k % 3 !== 0) return -1;

    const j = k / 3;
    return j < anchorCount() ? j : 0;   // closed curve: the last point is the same as point 0
}

// Call on selection change, add/remove, drag.
export function updateCurvatureLabel() {
    const j = selectedAnchor();
    const info = j !== -1 ? anchorInfo(j) : null;

    if (!info) {
        if (curvatureCurve) curvatureCurve.textContent = "Select a main point";
        if (curvatureValue) curvatureValue.textContent = "–";
        return;
    }

    if (curvatureCurve) curvatureCurve.textContent = `At point ${j}`;
    if (curvatureValue) curvatureValue.textContent = info.kappa.toFixed(4);
}

const G1Button = document.getElementById("computeG1") as HTMLButtonElement;
const C1Button = document.getElementById("computeC1") as HTMLButtonElement;

export function updateContinuityButtons(): void {
    if (G1Button) {
        G1Button.classList.toggle('btn-selected', state.continuityMode === ContinuityMode.G1);
    }
    if (C1Button) {
        C1Button.classList.toggle('btn-selected', state.continuityMode === ContinuityMode.C1);
    }
}

if (G1Button) {
    G1Button.addEventListener('click', () => {
        if (state.continuityMode === ContinuityMode.G1) {
            state.continuityMode = ContinuityMode.NONE;
        } else {
            state.continuityMode = ContinuityMode.G1;
            ensureG1();
        }
        updateContinuityButtons();
        render();
    });
}

if (C1Button) {
    C1Button.addEventListener('click', () => {
        if (state.continuityMode === ContinuityMode.C1) {
            state.continuityMode = ContinuityMode.NONE;
        } else {
            state.continuityMode = ContinuityMode.C1;
            ensureC1();
        }
        updateContinuityButtons();
        render();
    });
}