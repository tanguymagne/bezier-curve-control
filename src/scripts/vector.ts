import { Point } from "./point.js";

export class Vector {
    x: number;
    y: number;

    constructor(x: number, y: number);
    constructor(head: Point, tail: Point);

    constructor(a: number | Point, b: number | Point) {
        if (typeof a === "number" && typeof b === "number") {
            this.x = a;
            this.y = b;
        } else {
            const head = a as Point;
            const tail = b as Point;
            this.x = head.x - tail.x;
            this.y = head.y - tail.y;
        }
    }

    scale(factor: number): this {
        this.x = this.x * factor;
        this.y = this.y * factor;

        return this;
    }

    norm(): number {
        return Math.sqrt(this.x * this.x + this.y * this.y);
    }

    normalize(): this {
        const norm = this.norm();

        if (norm > 0) {
            this.x = this.x / norm;
            this.y = this.y / norm;
        }
        return this;
    }

    static add(first: Vector, second: Vector): Vector {
        return new Vector(
            first.x + second.x,
            first.y + second.y
        );
    }

    static add3(first: Vector, second: Vector, third: Vector) {
        return new Vector(
            first.x + second.x + third.x,
            first.y + second.y + third.y
        );
    }

    static scale(vector: Vector, factor: number): Vector {
        return new Vector(
            vector.x * factor,
            vector.y * factor
        );
    }

    static cross(first: Vector, second: Vector): number {
        return first.x * second.y - first.y * second.x;
    }

    static dot(first: Vector, second: Vector): number {
        return first.x * second.x + first.y * second.y;
    }

    static perp(vect: Vector): Vector {
        return new Vector(
            -vect.y,
            vect.x
        );
    }
}