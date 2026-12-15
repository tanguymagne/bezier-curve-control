import { state, Mode, Continuity, CurvatureMethod, DisplayOptions, fitView } from "./state.js";
import { canvas, render, resizeCanvas, exportSvg } from "./render.js";
import { ensureContinuity } from "./continuity.js";
import { getAnchors, selectedAnchor } from "./anchors.js";
import { removeLast, clearAll, deselectPath, addPaths } from "./editing.js";
import { importSvg } from "./svgImport.js";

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
        const { width, height } = canvas.getBoundingClientRect();
        fitView(paths.flatMap(path => path.points()), width, height);
        refresh();
    } catch (error) {
        alert(`Could not import ${file.name}: ${error instanceof Error ? error.message : error}`);
    }
}

function byId<T extends HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
}

const addButton = byId("addMode");
const editButton = byId("editMode");
const c1Button = byId("computeC1");
const g1Button = byId("computeG1");
const osculatingCheckbox = byId<HTMLInputElement>("checkOsculating");
const gridCheckbox = byId<HTMLInputElement>("checkGrid");
const curvatureLabel = byId("curvatureCurve");
const curvatureValue = byId("curvatureValue");

// One row per method, with one checkbox per display option
const curveRows = [...document.querySelectorAll<HTMLElement>(".curve-table [data-method]")].map(row => ({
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
    c1Button.classList.toggle("btn-selected", state.continuity === Continuity.C1);
    g1Button.classList.toggle("btn-selected", state.continuity === Continuity.G1);
    osculatingCheckbox.checked = state.showOsculatingCircles;
    gridCheckbox.checked = state.showGrid;

    for (const { options, checkboxes } of curveRows) {
        for (const { input, option } of checkboxes) {
            input.checked = options[option];
            if (option !== "show") input.disabled = !options.show;
        }
    }

    const anchor = selectedAnchor();
    curvatureLabel.textContent = anchor ? `Curve ${anchor.path + 1}, point ${anchor.index}` : "Select a main point";
    curvatureValue.textContent = anchor ? getAnchors(state.paths[anchor.path])[anchor.index].curvature.toFixed(4) : "–";

    render();
}

export function setMode(mode: Mode): void {
    state.mode = mode;
    refresh();
}

// Switches the continuity on, or off if it is already active.
function toggleContinuity(continuity: Continuity): void {
    state.continuity = state.continuity === continuity ? Continuity.NONE : continuity;
    ensureContinuity();
    refresh();
}

function setupSlider(id: string, valueId: string, key: "curvatureScale" | "stepSize", digits: number): void {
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
    c1Button.addEventListener("click", () => toggleContinuity(Continuity.C1));
    g1Button.addEventListener("click", () => toggleContinuity(Continuity.G1));

    for (const { options, checkboxes } of curveRows) {
        for (const { input, option } of checkboxes) {
            input.addEventListener("change", () => {
                options[option] = input.checked;
                refresh();
            });
        }
    }

    setupSlider("scaleSlider", "scaleValue", "curvatureScale", 0);
    setupSlider("stepSizeSlider", "stepSizeValue", "stepSize", 4);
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
    const importInput = byId<HTMLInputElement>("importInput");
    byId("importButton").addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", () => {
        const file = importInput.files?.[0];
        importInput.value = ""; // so that the same file can be imported again
        if (file) importFile(file);
    });

    window.addEventListener("resize", () => {
        resizeCanvas();
        render();
    });
    resizeCanvas();
    refresh();
}
