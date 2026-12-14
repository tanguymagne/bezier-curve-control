import { Point } from "./point.js";

export class GeometricFunctions {
    static squaredDistance(first: Point, second: Point): number {
        return Math.pow(first.x - second.x, 2) + Math.pow(first.y - second.y, 2);
    }

    static distance(first: Point, second: Point): number {
        return Math.sqrt(this.squaredDistance(first, second));
    }
}

export function linearCombination(...terms: [number, Point][]): Point {
    let x = 0, y = 0;
    for (const [w, p] of terms) {
        x += w * p.x;
        y += w * p.y;
    }
    return new Point(x, y);
}