import { state, Continuity } from "./state.js";
import { Path } from "./path.js";

// Aligns the two handles around every joint of the given paths, as required by the active continuity.
export function ensureContinuity(paths: Path[] = state.paths): void {
    if (state.continuity === Continuity.NONE) return;

    for (const path of paths) {
        const { curves } = path;
        const isClosed = path.isClosed();
        for (let i = 0; i < curves.length; i++) {
            const isLast = i === curves.length - 1;
            if (isLast && !isClosed) continue;

            const joint = curves[i].d;
            const before = curves[i].c;
            const after = curves[isLast ? 0 : i + 1].b;

            // common direction: average of the two tangents
            const direction = joint.sub(before).normalize().add(after.sub(joint).normalize()).normalize();

            let lengthBefore = joint.distanceTo(before);
            let lengthAfter = joint.distanceTo(after);
            if (state.continuity === Continuity.C1) {
                lengthBefore = lengthAfter = (lengthBefore + lengthAfter) / 2;
            }

            before.moveTo(joint.sub(direction.scale(lengthBefore)));
            after.moveTo(joint.add(direction.scale(lengthAfter)));
        }
    }
}

// After handle k of the path has moved, realigns the handle on the other side of its joint.
export function alignOppositeHandle(path: Path, k: number): void {
    if (state.continuity === Continuity.NONE) return;

    const last = path.lastAnchor();
    if (k > last) return;                   // not part of a curve yet

    const jointIndex = k % 3 === 1 ? k - 1 : k + 1;
    let oppositeIndex = 2 * jointIndex - k;
    if (path.isClosed()) {
        oppositeIndex = (oppositeIndex + last) % last;
    } else if (oppositeIndex < 0 || oppositeIndex > last) {
        return;
    }

    const points = path.points();
    const joint = points[jointIndex];
    const opposite = points[oppositeIndex];
    const direction = joint.sub(points[k]);

    if (state.continuity === Continuity.C1) {
        opposite.moveTo(joint.add(direction));
    } else if (direction.norm() > 1e-6) {
        // G1: the opposite handle keeps its length, unless it has none
        const length = joint.distanceTo(opposite);
        opposite.moveTo(joint.add(direction.normalize().scale(length > 1e-4 ? length : direction.norm())));
    }
}
