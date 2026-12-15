// The part of the canvas 2D API used by render.ts. Both the real canvas context
// and SvgContext implement it, so the same drawing code produces the SVG export.
export interface DrawingContext {
    fillStyle: string | CanvasGradient | CanvasPattern;
    strokeStyle: string | CanvasGradient | CanvasPattern;
    lineWidth: number;
    lineJoin: CanvasLineJoin;
    lineCap: CanvasLineCap;
    setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
    save(): void;
    restore(): void;
    translate(x: number, y: number): void;
    scale(x: number, y: number): void;
    setLineDash(segments: number[]): void;
    beginPath(): void;
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void;
    arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): void;
    stroke(): void;
    fill(): void;
    fillRect(x: number, y: number, width: number, height: number): void;
    strokeRect(x: number, y: number, width: number, height: number): void;
    // Groups of the SVG export, nested; the canvas has none
    beginGroup?(id: string): void;
    endGroup?(): void;
}

// Rectangle with sides along the axes
export interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

type Point = [number, number];

// Everything save() and restore() keep. The transform is a uniform scale then a
// translation, which is all render.ts uses: shapes are written in SVG pixels.
interface GraphicsState {
    fillStyle: string;
    strokeStyle: string;
    lineWidth: number;
    lineJoin: CanvasLineJoin;
    lineCap: CanvasLineCap;
    dash: number[];
    scale: number;
    tx: number;
    ty: number;
}

// Records the drawing calls as SVG elements, and the box they cover.
export class SvgContext implements DrawingContext {
    private current: GraphicsState = {
        fillStyle: "#000000", strokeStyle: "#000000", lineWidth: 1, lineJoin: "miter", lineCap: "butt",
        dash: [], scale: 1, tx: 0, ty: 0,
    };
    private saved: GraphicsState[] = [];
    private path = "";
    private pathBox: Box | null = null;
    private currentPoint: Point | null = null; // in SVG pixels
    private elements: string[] = [];
    private depth = 0; // of nested groups
    // Box of everything drawn, line widths included, in SVG pixels; null if nothing was
    drawnBox: Box | null = null;

    constructor(private width: number, private height: number) {}

    get fillStyle(): string { return this.current.fillStyle; }
    set fillStyle(color: string) { this.current.fillStyle = color; }
    get strokeStyle(): string { return this.current.strokeStyle; }
    set strokeStyle(color: string) { this.current.strokeStyle = color; }
    get lineWidth(): number { return this.current.lineWidth; }
    set lineWidth(width: number) { this.current.lineWidth = width; }
    get lineJoin(): CanvasLineJoin { return this.current.lineJoin; }
    set lineJoin(join: CanvasLineJoin) { this.current.lineJoin = join; }
    get lineCap(): CanvasLineCap { return this.current.lineCap; }
    set lineCap(cap: CanvasLineCap) { this.current.lineCap = cap; }

    setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void {
        if (b !== 0 || c !== 0 || a !== d) throw new Error("SvgContext: only uniform scales are supported");
        Object.assign(this.current, { scale: a, tx: e, ty: f });
    }

    save(): void {
        this.saved.push({ ...this.current });
    }

    restore(): void {
        this.current = this.saved.pop() ?? this.current;
    }

    translate(x: number, y: number): void {
        this.current.tx += this.current.scale * x;
        this.current.ty += this.current.scale * y;
    }

    scale(x: number, y: number): void {
        if (x !== y) throw new Error("SvgContext: only uniform scales are supported");
        this.current.scale *= x;
    }

    setLineDash(segments: number[]): void {
        this.current.dash = [...segments];
    }

    beginPath(): void {
        this.path = "";
        this.pathBox = null;
        this.currentPoint = null;
    }

    moveTo(x: number, y: number): void {
        const p = this.toSvg(x, y);
        this.path += `M${format(p)}`;
        this.extendPath(p);
    }

    // As on a canvas, a line from no current point only moves there.
    lineTo(x: number, y: number): void {
        if (!this.currentPoint) {
            this.moveTo(x, y);
            return;
        }
        const p = this.toSvg(x, y);
        this.path += `L${format(p)}`;
        this.extendPath(p);
    }

    bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void {
        if (!this.currentPoint) this.moveTo(c1x, c1y);
        const [p0, p1, p2, p3] = [this.currentPoint ?? this.toSvg(c1x, c1y),
            this.toSvg(c1x, c1y), this.toSvg(c2x, c2y), this.toSvg(x, y)];
        this.path += `C${format(p1)} ${format(p2)} ${format(p3)}`;
        // the curve, not its control points, which can be far from it
        const xs = cubicExtremes(p0[0], p1[0], p2[0], p3[0]);
        const ys = cubicExtremes(p0[1], p1[1], p2[1], p3[1]);
        this.extendPath([Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]);
        this.currentPoint = p3;
    }

    // Clockwise arc, joined to the current point by a line as on a canvas.
    arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): void {
        const at = (angle: number) => this.toSvg(x + radius * Math.cos(angle), y + radius * Math.sin(angle));
        const r = num(radius * this.current.scale);
        this.lineTo(x + radius * Math.cos(startAngle), y + radius * Math.sin(startAngle));

        const sweep = endAngle - startAngle;
        const angle = sweep >= 2 * Math.PI ? 2 * Math.PI : ((sweep % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        if (angle === 2 * Math.PI) {
            // SVG cannot draw a full circle in one arc: draw two halves
            this.path += `A${r} ${r} 0 0 1 ${format(at(startAngle + Math.PI))}A${r} ${r} 0 0 1 ${format(at(startAngle))}Z`;
        } else {
            this.path += `A${r} ${r} 0 ${angle > Math.PI ? 1 : 0} 1 ${format(at(startAngle + angle))}`;
        }

        // its farthest points along the axes are at quarter turns
        const quarter = Math.PI / 2;
        for (let k = Math.ceil(startAngle / quarter); k * quarter < startAngle + angle; k++) {
            this.extendPath(at(k * quarter));
        }
        this.extendPath(at(startAngle + angle));
    }

    beginGroup(id: string): void {
        this.add(`<g id="${id}">`);
        this.depth++;
    }

    // An empty group is dropped.
    endGroup(): void {
        this.depth--;
        if (this.elements.at(-1)?.trimStart().startsWith("<g ")) {
            this.elements.pop();
        } else {
            this.add("</g>");
        }
    }

    stroke(): void {
        if (!this.path) return;
        this.add(`<path d="${this.path}" fill="none"${this.strokeAttributes()}/>`);
        this.extendDrawn(this.pathBox, this.current.lineWidth * this.current.scale / 2);
    }

    fill(): void {
        if (!this.path) return;
        this.add(`<path d="${this.path}"${paint("fill", this.fillStyle)}/>`);
        this.extendDrawn(this.pathBox, 0);
    }

    fillRect(x: number, y: number, width: number, height: number): void {
        this.add(`<rect${this.rect(x, y, width, height)}${paint("fill", this.fillStyle)}/>`);
        this.extendDrawn(boxOf(this.toSvg(x, y), this.toSvg(x + width, y + height)), 0);
    }

    strokeRect(x: number, y: number, width: number, height: number): void {
        this.add(`<rect${this.rect(x, y, width, height)} fill="none"${this.strokeAttributes()}/>`);
        const box = boxOf(this.toSvg(x, y), this.toSvg(x + width, y + height));
        this.extendDrawn(box, this.current.lineWidth * this.current.scale / 2);
    }

    toString(): string {
        const [w, h] = [num(this.width), num(this.height)];
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n`
            + this.elements.join("\n")
            + "\n</svg>\n";
    }

    // ---- Helpers ----

    private add(element: string): void {
        this.elements.push("  ".repeat(this.depth) + element);
    }

    private toSvg(x: number, y: number): Point {
        const { scale, tx, ty } = this.current;
        return [tx + scale * x, ty + scale * y];
    }

    // Adds points to the current path, the last one becoming the current point
    private extendPath(...points: Point[]): void {
        this.pathBox = union(this.pathBox, boxOf(...points));
        this.currentPoint = points[points.length - 1];
    }

    private extendDrawn(box: Box | null, lineHalfWidth: number): void {
        if (box) this.drawnBox = union(this.drawnBox, grow(box, lineHalfWidth));
    }

    private rect(x: number, y: number, width: number, height: number): string {
        const { scale, tx, ty } = this.current;
        return ` x="${num(tx + scale * x)}" y="${num(ty + scale * y)}"`
            + ` width="${num(scale * width)}" height="${num(scale * height)}"`;
    }

    // Line widths and dashes are scaled by the transform, as on a canvas.
    private strokeAttributes(): string {
        const { strokeStyle, lineWidth, lineJoin, lineCap, dash, scale } = this.current;
        let attributes = paint("stroke", strokeStyle) + ` stroke-width="${num(lineWidth * scale)}"`;
        if (dash.length > 0) attributes += ` stroke-dasharray="${dash.map(d => num(d * scale)).join(" ")}"`;
        if (lineJoin !== "miter") attributes += ` stroke-linejoin="${lineJoin}"`;
        if (lineCap !== "butt") attributes += ` stroke-linecap="${lineCap}"`;
        return attributes;
    }
}

// Coordinates to 1/100 pixel keep the file small and the drawing exact on screen.
function num(value: number): string {
    return String(Math.round(value * 100) / 100);
}

function format([x, y]: Point): string {
    return `${num(x)} ${num(y)}`;
}

function boxOf(...points: Point[]): Box {
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

export function union(a: Box | null, b: Box): Box {
    if (!a) return b;
    return {
        left: Math.min(a.left, b.left), top: Math.min(a.top, b.top),
        right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom),
    };
}

function grow(box: Box, margin: number): Box {
    return { left: box.left - margin, top: box.top - margin, right: box.right + margin, bottom: box.bottom + margin };
}

// Coordinates along one axis of the ends of a cubic Bezier curve and of its turning points
function cubicExtremes(p0: number, p1: number, p2: number, p3: number): number[] {
    // the derivative is 3 (a t^2 + b t + c)
    const a = -p0 + 3 * p1 - 3 * p2 + p3, b = 2 * (p0 - 2 * p1 + p2), c = p1 - p0;
    let roots: number[] = [];
    if (Math.abs(a) < 1e-12) {
        if (b !== 0) roots = [-c / b];
    } else {
        const discriminant = b * b - 4 * a * c;
        if (discriminant >= 0) {
            const root = Math.sqrt(discriminant);
            roots = [(-b + root) / (2 * a), (-b - root) / (2 * a)];
        }
    }
    const at = (t: number) => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3;
    return [p0, p3, ...roots.filter(t => t > 0 && t < 1).map(at)];
}

// A #rrggbbaa colour becomes #rrggbb with an opacity, which more SVG tools read.
function paint(attribute: "fill" | "stroke", color: string): string {
    if (!/^#[0-9a-f]{8}$/i.test(color)) return ` ${attribute}="${color}"`;
    const opacity = parseInt(color.slice(7), 16) / 255;
    return ` ${attribute}="${color.slice(0, 7)}" ${attribute}-opacity="${Math.round(opacity * 1000) / 1000}"`;
}
