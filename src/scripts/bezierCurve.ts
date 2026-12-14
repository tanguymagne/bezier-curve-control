import { Point } from "./point.js";
import { Vector } from "./vector.js";
import { pointRadius } from "./render.js";

export class BezierCurve {
    a: Point;
    b: Point;
    c: Point;
    d: Point;

    v0: Vector;
    v1: Vector;
    v2: Vector;

    a0: Vector;
    a1: Vector;

    curvatureEnd: number | null = null;     // target curvature at t=1 (d)
    curvatureStart: number | null = null;   // target curvature at t=0 (a)

    constructor(a: Point, b: Point, c: Point, d: Point) {
        this.a = a;
        this.b = b;
        this.c = c;
        this.d = d;

        this.v0 = new Vector(this.b, this.a);
        this.v1 = new Vector(this.c, this.b);
        this.v2 = new Vector(this.d, this.c);

        this.a0 = new Vector(this.c.x - 2 * this.b.x + this.a.x, this.c.y - 2 * this.b.y + this.a.y);
        this.a1 = new Vector(this.d.x - 2 * this.c.x + this.b.x, this.d.y - 2 * this.c.y + this.b.y);
    }

    buildDerivatives() {
        this.v0 = new Vector(this.b, this.a);
        this.v1 = new Vector(this.c, this.b);
        this.v2 = new Vector(this.d, this.c);

        this.a0 = new Vector(this.c.x - 2 * this.b.x + this.a.x, this.c.y - 2 * this.b.y + this.a.y);
        this.a1 = new Vector(this.d.x - 2 * this.c.x + this.b.x, this.d.y - 2 * this.c.y + this.b.y);
    }

    evaluate(t: number): Point {
        if (t < 0 || t > 1)
            console.log(`ERROR. t=${t} for evaluating`);

        const w0 = Point.multiply(this.a, (1 - t) * (1 - t) * (1 - t));
        const w1 = Point.multiply(this.b, 3 * (1 - t) * (1 - t) * t);
        const w2 = Point.multiply(this.c, 3 * (1 - t) * t * t);
        const w3 = Point.multiply(this.d, t * t * t);

        return Point.add4(w0, w1, w2, w3);
    }

    firstDerivative(t: number): Vector {
        const w0 = Vector.scale(this.v0, 3 * (1 - t) * (1 - t));
        const w1 = Vector.scale(this.v1, 6 * (1 - t) * t);
        const w2 = Vector.scale(this.v2, 3 * t * t);
        return Vector.add3(w0, w1, w2);
    }

    tangent(t: number): Vector {
        if (t < 0 || t > 1)
            console.log(`ERROR. t=${t} for normal`);

        const tang = this.firstDerivative(t);

        if (tang.norm() === 0) {
            if (t === 0) return this.tangent(0.0001);
            if (t === 1) return this.tangent(0.9999);
        }

        return tang.normalize();
    }

    normal(t: number): Vector {
        const tangent = this.tangent(t);
        return new Vector(-tangent.y, tangent.x);
    }

    secondDerivative(t: number): Vector {
        const first = Vector.scale(this.a0, 6 * (1 - t));
        const second = Vector.scale(this.a1, 6 * t);

        return Vector.add(first, second);
    }

    curvatureRadius(t: number): number {
        const d1 = this.firstDerivative(t);
        const d2 = this.secondDerivative(t);

        const numerator = Math.pow(d1.norm(), 3);
        const denominator = Vector.cross(d1, d2);

        if (denominator === 0) return Infinity;

        return numerator / denominator;
    }

    curvature(t: number): number {
        const d1 = this.firstDerivative(t);
        const d2 = this.secondDerivative(t);

        const numerator = Vector.cross(d1, d2);
        const denominator = Math.pow(d1.norm(), 3);


        if (denominator === 0) return 0;

        return numerator / denominator;
    }
}