// A 2D point or vector. Operations return a new Vec2; only moveTo modifies in place,
// because neighbouring curves share their common control point.
export class Vec2 {
    constructor(public x: number, public y: number) { }

    // Weighted sum of points: combine([w0, p0], [w1, p1], ...)
    static combine(...terms: [number, Vec2][]): Vec2 {
        let x = 0, y = 0;
        for (const [weight, p] of terms) {
            x += weight * p.x;
            y += weight * p.y;
        }
        return new Vec2(x, y);
    }

    static midpoint(p: Vec2, q: Vec2): Vec2 {
        return p.add(q).scale(1 / 2);
    }

    add(other: Vec2): Vec2 {
        return new Vec2(this.x + other.x, this.y + other.y);
    }

    sub(other: Vec2): Vec2 {
        return new Vec2(this.x - other.x, this.y - other.y);
    }

    scale(factor: number): Vec2 {
        return new Vec2(this.x * factor, this.y * factor);
    }

    dot(other: Vec2): number {
        return this.x * other.x + this.y * other.y;
    }

    cross(other: Vec2): number {
        return this.x * other.y - this.y * other.x;
    }

    // Rotation by +90 degrees
    perp(): Vec2 {
        return new Vec2(-this.y, this.x);
    }

    norm(): number {
        return Math.hypot(this.x, this.y);
    }

    // The zero vector is returned unchanged.
    normalize(): Vec2 {
        const norm = this.norm();
        return norm > 0 ? this.scale(1 / norm) : this;
    }

    distanceTo(other: Vec2): number {
        return this.sub(other).norm();
    }

    distanceToSegment(a: Vec2, b: Vec2): number {
        const ab = b.sub(a);
        const length2 = ab.dot(ab);
        const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, this.sub(a).dot(ab) / length2));
        return this.distanceTo(a.add(ab.scale(t)));
    }

    moveTo(target: Vec2): void {
        this.x = target.x;
        this.y = target.y;
    }
}
