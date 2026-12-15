import { Continuity } from "./state.js";
import { Path } from "./path.js";
import { BezierCurve } from "./bezierCurve.js";

// Continuity is set joint by joint. A joint is a main point shared by two Bezier
// curves; its continuity is stored on the curve that starts there.

// The curves before and after main point j (index in path.points()), or null if j is
// not a joint: the ends of an open path, and points that are not main points.
function curvesAround(path: Path, j: number): [BezierCurve, BezierCurve] | null {
    const { curves } = path;
    const last = path.lastAnchor();
    if (j % 3 !== 0 || j < 0 || j > last) return null;
    if (j > 0 && j < last) return [curves[j / 3 - 1], curves[j / 3]];
    return path.isClosed() ? [curves[curves.length - 1], curves[0]] : null; // both ends are one joint
}

export function isJoint(path: Path, j: number): boolean {
    return curvesAround(path, j) !== null;
}

export function jointContinuity(path: Path, j: number): Continuity {
    return curvesAround(path, j)?.[1].continuity ?? Continuity.FREE;
}

// Sets the continuity of joint j. For G1, C1 and G2 its two handles are aligned: both take
// the average direction, and for C1 also the average length. G2 then imposes a curvature,
// kept up to date (see updateG2Curvatures). Leaving G2 frees the curvature again.
export function setContinuity(path: Path, j: number, continuity: Continuity): void {
    const around = curvesAround(path, j);
    if (!around) return;
    const [curveBefore, after] = around;
    if (after.continuity === Continuity.G2 && continuity !== Continuity.G2) {
        curveBefore.curvatureEnd = after.curvatureStart = null;
    }
    after.continuity = continuity;
    if (continuity === Continuity.FREE) return;

    const before = curveBefore.c;
    const joint = after.a;
    const direction = joint.sub(before).normalize().add(after.b.sub(joint).normalize()).normalize();
    let lengthBefore = joint.distanceTo(before);
    let lengthAfter = joint.distanceTo(after.b);
    if (continuity === Continuity.C1) {
        lengthBefore = lengthAfter = (lengthBefore + lengthAfter) / 2;
    }
    before.moveTo(joint.sub(direction.scale(lengthBefore)));
    after.b.moveTo(joint.add(direction.scale(lengthAfter)));
    updateG2Curvatures(path); // the handles moved: this joint, and maybe its neighbours
}

// Imposes on both sides of each G2 joint of the path the smaller of their natural curvatures
// there, or 0 if they have opposite signs. Call it after the points of the path have moved.
export function updateG2Curvatures(path: Path): void {
    const { curves } = path;
    curves.forEach((after, i) => {
        if (after.continuity !== Continuity.G2) return;
        const before = i > 0 ? curves[i - 1] : (path.isClosed() ? curves[curves.length - 1] : undefined);
        if (!before) return;

        const curvatureBefore = before.curvature(1);
        const curvatureAfter = after.curvature(0);
        const curvature = curvatureBefore * curvatureAfter <= 0 ? 0
            : Math.sign(curvatureBefore) * Math.min(Math.abs(curvatureBefore), Math.abs(curvatureAfter));
        before.curvatureEnd = after.curvatureStart = curvature;
    });
}

// After handle k of the path has moved, realigns the handle on the other side of
// its joint, as the continuity of that joint requires.
export function alignOppositeHandle(path: Path, k: number): void {
    const last = path.lastAnchor();
    if (k > last) return; // not part of a curve yet

    const jointIndex = k % 3 === 1 ? k - 1 : k + 1;
    const continuity = jointContinuity(path, jointIndex);
    if (continuity === Continuity.FREE) return;

    const oppositeIndex = (2 * jointIndex - k + last) % last; // wraps around in a closed path
    const points = path.points();
    const joint = points[jointIndex];
    const opposite = points[oppositeIndex];
    const direction = joint.sub(points[k]);

    if (continuity === Continuity.C1) {
        opposite.moveTo(joint.add(direction));
    } else if (direction.norm() > 1e-6) {
        // G1 and G2: the opposite handle keeps its length, unless it has none
        const length = joint.distanceTo(opposite);
        opposite.moveTo(joint.add(direction.normalize().scale(length > 1e-4 ? length : direction.norm())));
    }
}
