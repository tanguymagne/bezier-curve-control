import { Vector } from "./vector.js";

export class Point {
    x: number = 0;
    y: number = 0;

    constructor(x: number, y: number) {
        this.x = x;
        this.y = y;
    }

    static add(first: Point, second: Point): Point {
        return new Point(first.x + second.x, first.y + second.y);
    }

    static add4(first: Point, second: Point, third: Point, fourth: Point): Point {
        return new Point(first.x + second.x + third.x + fourth.x, first.y + second.y + third.y + fourth.y);
    }

    static multiply(point: Point, factor: number): Point {
        return new Point(point.x * factor, point.y * factor);
    }

    static addVector(point: Point, vector: Vector) {
        return new Point(
            point.x + vector.x,
            point.y + vector.y
        );
    }
}