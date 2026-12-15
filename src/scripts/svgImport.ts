// Reads the curves of an SVG file as paths of cubic Bezier curves. Lines and quadratic
// Bezier curves are converted to cubic ones; arcs (also circles and ellipses) are skipped,
// which splits the path. Fills, strokes and other styling are ignored.

import { Vec2 } from "./vec2.js";
import { Path } from "./path.js";
import { BezierCurve } from "./bezierCurve.js";

type Cubic = [Vec2, Vec2, Vec2, Vec2];

// Elements whose content is not drawn where it stands
const hiddenContainers = "defs, clipPath, mask, marker, pattern, symbol";

export function importSvg(text: string): Path[] {
    const doc = new DOMParser().parseFromString(text, "image/svg+xml");
    if (doc.querySelector("parsererror") || doc.documentElement.localName !== "svg") {
        throw new Error("This file is not a valid SVG file.");
    }

    const paths: Path[] = [];
    for (const element of doc.querySelectorAll("path, line, polyline, polygon, rect")) {
        if (element.parentElement?.closest(hiddenContainers)) continue;
        const matrix = transformOf(element);
        const place = (p: Vec2) => {
            const { x, y } = matrix.transformPoint(new DOMPoint(p.x, p.y));
            return new Vec2(x, y);
        };
        for (const run of parsePathData(pathData(element))) {
            paths.push(toPath(run, place));
        }
    }
    return paths;
}

// Consecutive curves share their joint, as in the paths drawn by hand.
function toPath(run: Cubic[], place: (p: Vec2) => Vec2): Path {
    const path = new Path();
    for (const [a, b, c, d] of run) {
        const joint = path.curves.at(-1)?.d ?? place(a);
        path.curves.push(new BezierCurve(joint, place(b), place(c), place(d)));
    }
    return path;
}

// Combined transform of the element and its ancestors
function transformOf(element: Element): DOMMatrix {
    let matrix = new DOMMatrix();
    for (let node: Element | null = element; node; node = node.parentElement) {
        const transform = (node as SVGGraphicsElement).transform?.baseVal.consolidate();
        if (transform) matrix = DOMMatrix.fromMatrix(transform.matrix).multiply(matrix);
    }
    return matrix;
}

// The outline of a basic shape, as path data
function pathData(element: Element): string {
    const attribute = (name: string) => parseFloat(element.getAttribute(name) ?? "") || 0;
    switch (element.localName) {
        case "path":
            return element.getAttribute("d") ?? "";
        case "line":
            return `M${attribute("x1")},${attribute("y1")} L${attribute("x2")},${attribute("y2")}`;
        case "polyline":
            return `M${element.getAttribute("points") ?? ""}`; // pairs after M are lines
        case "polygon":
            return `M${element.getAttribute("points") ?? ""}Z`;
        case "rect": {
            const [x, y, w, h] = ["x", "y", "width", "height"].map(attribute);
            // rx and ry default to each other, and the corners take at most half of each side
            const rx = Math.min(attribute(element.hasAttribute("rx") ? "rx" : "ry"), w / 2);
            const ry = Math.min(attribute(element.hasAttribute("ry") ? "ry" : "rx"), h / 2);
            if (rx <= 0 || ry <= 0) return `M${x},${y} H${x + w} V${y + h} H${x} Z`;
            const corner = (dx: number, dy: number) => `A${rx},${ry} 0 0 1 ${dx},${dy}`;
            return `M${x + rx},${y} H${x + w - rx} ${corner(x + w, y + ry)} V${y + h - ry}`
                + ` ${corner(x + w - rx, y + h)} H${x + rx} ${corner(x, y + h - ry)}`
                + ` V${y + ry} ${corner(x + rx, y)} Z`;
        }
        default:
            return "";
    }
}

// ---- Path data ----

// Splits path data (the d attribute) into runs of connected cubic Bezier curves.
// A run ends with its subpath, or where an arc was skipped. As in browsers, the
// data is read up to its first error.
export function parsePathData(d: string): Cubic[][] {
    const runs: Cubic[][] = [];
    let run: Cubic[] = [];
    let current = new Vec2(0, 0);
    let subpathStart = current;
    let command = "";
    let previous = "";          // previous command, upper case
    let lastControl = current;  // second handle of the previous cubic, or control point of the previous quadratic

    const scanner = new Scanner(d);
    const endRun = () => {
        if (run.length > 0) runs.push(run);
        run = [];
    };
    const addCubic = (b: Vec2, c: Vec2, end: Vec2) => {
        const isPoint = [b, c, end].every(p => p.x === current.x && p.y === current.y);
        if (!isPoint) run.push([current, b, c, end]);
        current = end;
    };
    const addLine = (end: Vec2) => {
        addCubic(lerp(current, end, 1 / 3), lerp(current, end, 2 / 3), end);
    };
    // degree elevation: same curve, with handles 2/3 of the way to the control point
    const addQuadratic = (control: Vec2, end: Vec2) => {
        lastControl = control;
        addCubic(lerp(current, control, 2 / 3), lerp(end, control, 2 / 3), end);
    };

    try {
        while (scanner.hasMore()) {
            if (scanner.atCommand()) {
                command = scanner.command();
            } else if (!command || command === "Z" || command === "z") {
                break; // numbers without a command
            }
            const relative = command === command.toLowerCase();
            const point = () => {
                const p = new Vec2(scanner.number(), scanner.number());
                return relative ? current.add(p) : p;
            };

            const type = command.toUpperCase();
            switch (type) {
                case "M":
                    endRun();
                    current = subpathStart = point();
                    command = relative ? "l" : "L"; // more pairs are lines
                    break;
                case "L":
                    addLine(point());
                    break;
                case "H": {
                    const x = scanner.number();
                    addLine(new Vec2(relative ? current.x + x : x, current.y));
                    break;
                }
                case "V": {
                    const y = scanner.number();
                    addLine(new Vec2(current.x, relative ? current.y + y : y));
                    break;
                }
                case "C": {
                    const [b, c, end] = [point(), point(), point()];
                    lastControl = c;
                    addCubic(b, c, end);
                    break;
                }
                case "S": {
                    const b = previous === "C" || previous === "S" ? reflect(lastControl, current) : current;
                    const [c, end] = [point(), point()];
                    lastControl = c;
                    addCubic(b, c, end);
                    break;
                }
                case "Q": {
                    const [control, end] = [point(), point()];
                    addQuadratic(control, end);
                    break;
                }
                case "T": {
                    const control = previous === "Q" || previous === "T" ? reflect(lastControl, current) : current;
                    addQuadratic(control, point());
                    break;
                }
                case "A": // skipped: the path goes on from its end
                    scanner.number(); scanner.number(); scanner.number();
                    scanner.flag(); scanner.flag();
                    endRun();
                    current = point();
                    break;
                case "Z":
                    addLine(new Vec2(subpathStart.x, subpathStart.y));
                    endRun();
                    current = subpathStart;
                    break;
                default:
                    throw new Error(`unknown command ${command}`);
            }
            previous = type;
        }
    } catch {
        // stop at the first error, keeping what was read
    }
    endRun();
    return runs;
}

function lerp(p: Vec2, q: Vec2, t: number): Vec2 {
    return p.add(q.sub(p).scale(t));
}

// Reflection of p about center
function reflect(p: Vec2, center: Vec2): Vec2 {
    return center.scale(2).sub(p);
}

// Reads the tokens of path data. Numbers can follow each other without a separator
// ("1-2", "0.5.5"), and so can arc flags ("110").
class Scanner {
    private position = 0;

    constructor(private text: string) {}

    hasMore(): boolean {
        this.skipSeparators();
        return this.position < this.text.length;
    }

    atCommand(): boolean {
        this.skipSeparators();
        return /[a-df-z]/i.test(this.text[this.position] ?? ""); // e is an exponent
    }

    command(): string {
        return this.text[this.position++];
    }

    number(): number {
        this.skipSeparators();
        const pattern = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
        pattern.lastIndex = this.position;
        const match = pattern.exec(this.text);
        if (!match) throw new Error(`number expected at ${this.position}`);
        this.position = pattern.lastIndex;
        return parseFloat(match[0]);
    }

    flag(): boolean {
        this.skipSeparators();
        const c = this.text[this.position++];
        if (c !== "0" && c !== "1") throw new Error(`flag expected at ${this.position - 1}`);
        return c === "1";
    }

    private skipSeparators(): void {
        while (/[\s,]/.test(this.text[this.position] ?? "")) this.position++;
    }
}
