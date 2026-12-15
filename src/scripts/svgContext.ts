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
}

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

// Records the drawing calls as SVG elements.
export class SvgContext implements DrawingContext {
    private current: GraphicsState = {
        fillStyle: "#000000", strokeStyle: "#000000", lineWidth: 1, lineJoin: "miter", lineCap: "butt",
        dash: [], scale: 1, tx: 0, ty: 0,
    };
    private saved: GraphicsState[] = [];
    private path = "";
    private hasCurrentPoint = false;
    private elements: string[] = [];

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
        this.hasCurrentPoint = false;
    }

    moveTo(x: number, y: number): void {
        this.path += `M${this.point(x, y)}`;
        this.hasCurrentPoint = true;
    }

    // As on a canvas, a line from no current point only moves there.
    lineTo(x: number, y: number): void {
        this.path += `${this.hasCurrentPoint ? "L" : "M"}${this.point(x, y)}`;
        this.hasCurrentPoint = true;
    }

    bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void {
        if (!this.hasCurrentPoint) this.moveTo(c1x, c1y);
        this.path += `C${this.point(c1x, c1y)} ${this.point(c2x, c2y)} ${this.point(x, y)}`;
    }

    // Clockwise arc, joined to the current point by a line as on a canvas.
    arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): void {
        const at = (angle: number) => this.point(x + radius * Math.cos(angle), y + radius * Math.sin(angle));
        const r = num(radius * this.current.scale);
        this.lineTo(x + radius * Math.cos(startAngle), y + radius * Math.sin(startAngle));

        const sweep = endAngle - startAngle;
        if (sweep >= 2 * Math.PI) {
            // SVG cannot draw a full circle in one arc: draw two halves
            this.path += `A${r} ${r} 0 0 1 ${at(startAngle + Math.PI)}A${r} ${r} 0 0 1 ${at(startAngle)}Z`;
        } else {
            const angle = ((sweep % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
            this.path += `A${r} ${r} 0 ${angle > Math.PI ? 1 : 0} 1 ${at(startAngle + angle)}`;
        }
    }

    stroke(): void {
        if (this.path) this.elements.push(`<path d="${this.path}" fill="none"${this.strokeAttributes()}/>`);
    }

    fill(): void {
        if (this.path) this.elements.push(`<path d="${this.path}"${paint("fill", this.fillStyle)}/>`);
    }

    fillRect(x: number, y: number, width: number, height: number): void {
        this.elements.push(`<rect${this.rect(x, y, width, height)}${paint("fill", this.fillStyle)}/>`);
    }

    strokeRect(x: number, y: number, width: number, height: number): void {
        this.elements.push(`<rect${this.rect(x, y, width, height)} fill="none"${this.strokeAttributes()}/>`);
    }

    toString(): string {
        const [w, h] = [num(this.width), num(this.height)];
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n`
            + this.elements.join("\n")
            + "\n</svg>\n";
    }

    // ---- Helpers ----

    private point(x: number, y: number): string {
        const { scale, tx, ty } = this.current;
        return `${num(tx + scale * x)} ${num(ty + scale * y)}`;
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

// A #rrggbbaa colour becomes #rrggbb with an opacity, which more SVG tools read.
function paint(attribute: "fill" | "stroke", color: string): string {
    if (!/^#[0-9a-f]{8}$/i.test(color)) return ` ${attribute}="${color}"`;
    const opacity = parseInt(color.slice(7), 16) / 255;
    return ` ${attribute}="${color.slice(0, 7)}" ${attribute}-opacity="${Math.round(opacity * 1000) / 1000}"`;
}
