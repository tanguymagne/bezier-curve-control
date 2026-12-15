import { state, Mode, Continuity, CurvatureMethod, DisplayOptions, fitView } from "./state.js";
import { canvas, render, resizeCanvas, exportSvg } from "./render.js";
import { isJoint, jointContinuity, setContinuity } from "./continuity.js";
import { selectedCurvature } from "./anchors.js";
import { removeLast, clearAll, deselectPath, addPaths } from "./editing.js";
import { importSvg } from "./svgImport.js";
import { Path } from "./path.js";

// Saves the canvas, exactly as displayed, to an SVG file
function downloadSvg(): void {
    const url = URL.createObjectURL(new Blob([exportSvg()], { type: "image/svg+xml" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "bezier-curves.svg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url)); // once the download has started
}

// Adds the curves of an SVG file, and shows them if they are out of view
async function importFile(file: File): Promise<void> {
    try {
        const paths = importSvg(await file.text());
        if (paths.length === 0) {
            alert(`No line or Bézier curve found in ${file.name}.`);
            return;
        }
        addPaths(paths);
        fitPaths(paths);
        refresh();
    } catch (error) {
        alert(`Could not import ${file.name}: ${error instanceof Error ? error.message : error}`);
    }
}

// Fits the paths in the canvas; unless always is true, only if some of their points are out of view
function fitPaths(paths: Path[], always = false): void {
    const { width, height } = canvas.getBoundingClientRect();
    fitView(paths.flatMap(path => path.points()), width, height, always);
}

// Zooms and pans to show all the curves
export function fitAll(): void {
    fitPaths(state.paths, true);
    refresh();
}

function byId<T extends HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
}

const addButton = byId("addMode");
const editButton = byId("editMode");
const continuityPopup = byId("continuityPopup");
const continuityButtons = [...continuityPopup.querySelectorAll<HTMLElement>("[data-continuity]")];
const osculatingCheckbox = byId<HTMLInputElement>("checkOsculating");
const gridCheckbox = byId<HTMLInputElement>("checkGrid");
const curvatureLabel = byId("curvatureCurve");
const curvatureValue = byId("curvatureValue");
const blendLambdaSlider = byId<HTMLInputElement>("blendLambdaSlider");

// One row per method, with one checkbox per display option
const curveRows = [...document.querySelectorAll<HTMLElement>(".curve-table [data-method]")].map(row => ({
    row,
    options: state.display[row.dataset.method as CurvatureMethod],
    checkboxes: [...row.querySelectorAll<HTMLInputElement>("input[data-option]")].map(input => ({
        input,
        option: input.dataset.option as keyof DisplayOptions
    }))
}));

// Updates the sidebar and the canvas. Call it after any change of the state.
export function refresh(): void {
    canvas.dataset.mode = state.mode;
    canvas.classList.toggle("over-curve", state.mode === Mode.EDIT && state.hoveredPath !== -1);
    addButton.classList.toggle("btn-selected", state.mode === Mode.ADD);
    editButton.classList.toggle("btn-selected", state.mode === Mode.EDIT);
    osculatingCheckbox.checked = state.showOsculatingCircles;
    gridCheckbox.checked = state.showGrid;

    for (const { options, checkboxes } of curveRows) {
        for (const { input, option } of checkboxes) {
            input.checked = options[option];
            if (option !== "show") input.disabled = !options.show;
        }
    }

    blendLambdaSlider.disabled = !state.display[CurvatureMethod.BLEND].show && !state.display[CurvatureMethod.BLEND_G2].show;

    // two values, before / after, for the main point of a joint that is not G2
    const selected = selectedCurvature();
    curvatureLabel.textContent = selected
        ? `Curve ${selected.path + 1}, point ${selected.anchor}${selected.side ? ` (${selected.side})` : ""}`
        : "Select a main point";
    curvatureValue.textContent = selected ? selected.curvatures.map(k => k.toFixed(4)).join(" / ") : "–";

    render();
    updateContinuityPopup();
}

// The selected main point, if it is a joint between two curves (in Edit mode)
function selectedJoint(): { path: number, index: number } | null {
    const ref = state.selectedPoint;
    const path = ref && state.paths[ref.path];
    return state.mode === Mode.EDIT && path && isJoint(path, ref.index) ? ref : null;
}

// Shows the continuity of the selected joint in a popup next to it, above and to
// the right unless that leaves the canvas.
function updateContinuityPopup(): void {
    const joint = selectedJoint();
    const point = joint && state.paths[joint.path].points()[joint.index].scale(state.zoom).add(state.pan);
    const rect = canvas.getBoundingClientRect();
    const isVisible = point && point.x >= 0 && point.x <= rect.width && point.y >= 0 && point.y <= rect.height;
    continuityPopup.hidden = !isVisible;
    if (!joint || !isVisible) return;

    const continuity = jointContinuity(state.paths[joint.path], joint.index);
    for (const button of continuityButtons) {
        button.classList.toggle("btn-selected", button.dataset.continuity === continuity);
    }

    const offset = 14;
    const { offsetWidth: width, offsetHeight: height } = continuityPopup;
    let left = rect.left + point.x + offset;
    let top = rect.top + point.y - offset - height;
    if (left + width > rect.right) left = rect.left + point.x - offset - width;
    if (top < rect.top) top = rect.top + point.y + offset;
    continuityPopup.style.left = `${left}px`;
    continuityPopup.style.top = `${top}px`;
}

export function setMode(mode: Mode): void {
    state.mode = mode;
    refresh();
}

function setupSlider(id: string, valueId: string, key: "curvatureScale" | "normalStep" | "blendLambda", digits: number): void {
    const slider = byId<HTMLInputElement>(id);
    const value = byId(valueId);

    slider.value = String(state[key]);
    value.textContent = state[key].toFixed(digits);
    slider.addEventListener("input", () => {
        state[key] = slider.valueAsNumber;
        value.textContent = state[key].toFixed(digits);
        refresh();
    });
}

export function setupUI(): void {
    addButton.addEventListener("click", () => setMode(Mode.ADD));
    editButton.addEventListener("click", () => setMode(Mode.EDIT));
    for (const button of continuityButtons) {
        button.addEventListener("click", () => {
            const joint = selectedJoint();
            if (!joint) return;
            setContinuity(state.paths[joint.path], joint.index, button.dataset.continuity as Continuity);
            refresh();
        });
    }

    for (const { row, options, checkboxes } of curveRows) {
        for (const { input, option } of checkboxes) {
            input.addEventListener("change", () => {
                options[option] = input.checked;
                refresh();
            });
        }
        // shows only this curve (its two clicks have toggled it twice: no change)
        const show = row.querySelector<HTMLInputElement>('input[data-option="show"]');
        row.querySelector("th")?.addEventListener("dblclick", () => {
            if (!show || show.disabled) return;
            for (const other of curveRows) other.options.show = other.options === options;
            refresh();
        });
    }

    setupSlider("scaleSlider", "scaleValue", "curvatureScale", 0);
    setupSlider("normalStepSlider", "normalStepValue", "normalStep", 3);
    setupSlider("blendLambdaSlider", "blendLambdaValue", "blendLambda", 2);
    osculatingCheckbox.addEventListener("change", () => {
        state.showOsculatingCircles = osculatingCheckbox.checked;
        refresh();
    });
    gridCheckbox.addEventListener("change", () => {
        state.showGrid = gridCheckbox.checked;
        refresh();
    });

    byId("newCurveButton").addEventListener("click", () => {
        deselectPath();
        refresh();
    });
    byId("removeLastButton").addEventListener("click", () => {
        removeLast();
        refresh();
    });
    byId("clearButton").addEventListener("click", () => {
        clearAll();
        refresh();
    });
    byId("exportButton").addEventListener("click", downloadSvg);
    byId("fitViewButton").addEventListener("click", fitAll);
    const importInput = byId<HTMLInputElement>("importInput");
    byId("importButton").addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", () => {
        const file = importInput.files?.[0];
        importInput.value = ""; // so that the same file can be imported again
        if (file) importFile(file);
    });

    window.addEventListener("resize", () => {
        resizeCanvas();
        refresh();
    });
    resizeCanvas();
    refresh();
}
