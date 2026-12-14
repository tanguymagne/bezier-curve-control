import { state, ContinuityMode } from "./setUp.js";
import { GeometricFunctions } from "./geometricFunctions.js";
import { render } from "./render.js";
import { Vector } from "./vector.js";

export function ensureG1() {
    for (let i = 1; i < state.curves.length; i++) {
        const curvePrev = state.curves[i - 1];
        const curveSucc = state.curves[i];
        const point = curvePrev.d;
        let prev = curvePrev.c;
        let succ = curveSucc.b;

        const distPrev = GeometricFunctions.distance(point, prev);
        const distSucc = GeometricFunctions.distance(point, succ);

        const dirPrev = new Vector(point, prev).normalize();
        const dirSucc = new Vector(succ, point).normalize();

        const dir = Vector.add(dirPrev, dirSucc).normalize();

        succ.x = point.x + (distSucc * dir.x);
        succ.y = point.y + (distSucc * dir.y);

        prev.x = point.x - (distPrev * dir.x);
        prev.y = point.y - (distPrev * dir.y);

        curvePrev.buildDerivatives();
        curveSucc.buildDerivatives();
    }

    if (state.curves.length >= 2) {
        const firstCurve = state.curves[0];
        const lastCurve = state.curves[state.curves.length - 1];
        if (GeometricFunctions.distance(firstCurve.a, lastCurve.d) < 1e-5) {
            const point = firstCurve.a;
            let prev = lastCurve.c;
            let succ = firstCurve.b;

            const distPrev = GeometricFunctions.distance(point, prev);
            const distSucc = GeometricFunctions.distance(point, succ);

            const dirPrev = new Vector(point, prev).normalize();
            const dirSucc = new Vector(succ, point).normalize();

            const dir = Vector.add(dirPrev, dirSucc).normalize();

            succ.x = point.x + (distSucc * dir.x);
            succ.y = point.y + (distSucc * dir.y);

            prev.x = point.x - (distPrev * dir.x);
            prev.y = point.y - (distPrev * dir.y);

            firstCurve.buildDerivatives();
            lastCurve.buildDerivatives();
        }
    }
}

export function ensureC1() {
    ensureG1();

    for (let i = 1; i < state.curves.length; i++) {
        const curvePrev = state.curves[i - 1];
        const curveSucc = state.curves[i];
        const point = curvePrev.d;
        let prev = curvePrev.c;
        let succ = curveSucc.b;

        const distPrev = GeometricFunctions.distance(point, prev);
        const distSucc = GeometricFunctions.distance(point, succ);
        const avgDist = (distSucc + distPrev) / 2;

        const dir = new Vector(point, prev).normalize();

        prev.x = point.x - avgDist * dir.x;
        prev.y = point.y - avgDist * dir.y;
        succ.x = point.x + avgDist * dir.x;
        succ.y = point.y + avgDist * dir.y;

        curvePrev.buildDerivatives();
        curveSucc.buildDerivatives();
    }

    if (state.curves.length >= 2) {
        const firstCurve = state.curves[0];
        const lastCurve = state.curves[state.curves.length - 1];
        if (GeometricFunctions.distance(firstCurve.a, lastCurve.d) < 1e-5) {
            const point = firstCurve.a;
            let prev = lastCurve.c;
            let succ = firstCurve.b;

            const distPrev = GeometricFunctions.distance(point, prev);
            const distSucc = GeometricFunctions.distance(point, succ);
            const avgDist = (distSucc + distPrev) / 2;

            const dir = new Vector(point, prev).normalize();

            prev.x = point.x - avgDist * dir.x;
            prev.y = point.y - avgDist * dir.y;
            succ.x = point.x + avgDist * dir.x;
            succ.y = point.y + avgDist * dir.y;

            firstCurve.buildDerivatives();
            lastCurve.buildDerivatives();
        }
    }
}