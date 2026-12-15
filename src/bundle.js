(() => {
  // src/scripts/vec2.ts
  var Vec2 = class _Vec2 {
    constructor(x, y) {
      this.x = x;
      this.y = y;
    }
    x;
    y;
    // Weighted sum of points: combine([w0, p0], [w1, p1], ...)
    static combine(...terms) {
      let x = 0, y = 0;
      for (const [weight, p] of terms) {
        x += weight * p.x;
        y += weight * p.y;
      }
      return new _Vec2(x, y);
    }
    static midpoint(p, q) {
      return p.add(q).scale(1 / 2);
    }
    add(other) {
      return new _Vec2(this.x + other.x, this.y + other.y);
    }
    sub(other) {
      return new _Vec2(this.x - other.x, this.y - other.y);
    }
    scale(factor) {
      return new _Vec2(this.x * factor, this.y * factor);
    }
    dot(other) {
      return this.x * other.x + this.y * other.y;
    }
    cross(other) {
      return this.x * other.y - this.y * other.x;
    }
    // Rotation by +90 degrees
    perp() {
      return new _Vec2(-this.y, this.x);
    }
    norm() {
      return Math.hypot(this.x, this.y);
    }
    // The zero vector is returned unchanged.
    normalize() {
      const norm = this.norm();
      return norm > 0 ? this.scale(1 / norm) : this;
    }
    distanceTo(other) {
      return this.sub(other).norm();
    }
    distanceToSegment(a, b) {
      const ab = b.sub(a);
      const length2 = ab.dot(ab);
      const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, this.sub(a).dot(ab) / length2));
      return this.distanceTo(a.add(ab.scale(t)));
    }
    moveTo(target) {
      this.x = target.x;
      this.y = target.y;
    }
  };

  // src/scripts/state.ts
  var CurvatureMethod = /* @__PURE__ */ ((CurvatureMethod2) => {
    CurvatureMethod2["ORIGINAL"] = "original";
    CurvatureMethod2["C2_2SPLIT"] = "c2-split2";
    CurvatureMethod2["G2_2SPLIT"] = "g2-split2";
    CurvatureMethod2["C2_3SPLIT"] = "c2-split3";
    CurvatureMethod2["BLEND"] = "blend";
    CurvatureMethod2["BLEND_G2"] = "blend-g2";
    return CurvatureMethod2;
  })(CurvatureMethod || {});
  function sameRef(a, b) {
    return a !== null && b !== null && a.path === b.path && a.index === b.index;
  }
  function displayOptions(show) {
    return { show, showComb: false, showSplits: false };
  }
  var state = {
    mode: "add" /* ADD */,
    paths: [],
    // The only path showing its points and handles, extended by new points.
    // -1 for none: the next point starts a new path.
    selectedPath: -1,
    hoveredPath: -1,
    // path under the cursor in Edit mode
    selectedPoint: null,
    hoveredPoint: null,
    selectedHandle: null,
    hoveredHandle: null,
    display: {
      ["original" /* ORIGINAL */]: displayOptions(true),
      ["c2-split2" /* C2_2SPLIT */]: displayOptions(false),
      ["g2-split2" /* G2_2SPLIT */]: displayOptions(true),
      ["c2-split3" /* C2_3SPLIT */]: displayOptions(false),
      ["blend" /* BLEND */]: displayOptions(false),
      ["blend-g2" /* BLEND_G2 */]: displayOptions(false)
    },
    showOsculatingCircles: false,
    showGrid: true,
    normalStep: 0.05,
    // parameter step between the normals of a curvature comb, along a Bezier curve
    curvatureScale: 1e4,
    // length of the comb for a unit curvature
    blendLambda: 0.5,
    // 0: the split in 3, 1: the split in 2
    zoom: 1,
    pan: new Vec2(0, 0)
  };
  function pointAt(ref) {
    return ref ? state.paths[ref.path]?.points()[ref.index] : void 0;
  }
  function clearSelection() {
    state.selectedPoint = null;
    state.hoveredPoint = null;
    state.selectedHandle = null;
    state.hoveredHandle = null;
    state.hoveredPath = -1;
  }
  var minZoom = 0.05;
  var maxZoom = 30;
  function resetView() {
    state.zoom = 1;
    state.pan = new Vec2(0, 0);
  }
  function fitView(points, width, height, always = false) {
    const toScreen = (p) => p.scale(state.zoom).add(state.pan);
    const inView = points.map(toScreen).every((p) => p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height);
    if (points.length === 0 || inView && !always) return;
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    const min = new Vec2(Math.min(...xs), Math.min(...ys));
    const max = new Vec2(Math.max(...xs), Math.max(...ys));
    const margin = 40;
    const size = max.sub(min);
    const zoom = Math.min((width - 2 * margin) / size.x, (height - 2 * margin) / size.y);
    state.zoom = Math.min(Math.max(zoom, minZoom), maxZoom);
    state.pan = new Vec2(width / 2, height / 2).sub(Vec2.midpoint(min, max).scale(state.zoom));
  }

  // src/scripts/bezierCurve.ts
  var BezierCurve = class {
    constructor(a, b, c, d) {
      this.a = a;
      this.b = b;
      this.c = c;
      this.d = d;
    }
    a;
    b;
    c;
    d;
    // Curvature imposed by the user at a (t = 0) and d (t = 1); null keeps the natural one.
    curvatureStart = null;
    curvatureEnd = null;
    // Continuity at a, with the previous curve of the path (the last one if the path is closed)
    continuity = "free" /* FREE */;
    evaluate(t) {
      const s = 1 - t;
      return Vec2.combine([s * s * s, this.a], [3 * s * s * t, this.b], [3 * s * t * t, this.c], [t * t * t, this.d]);
    }
    firstDerivative(t) {
      const s = 1 - t;
      return Vec2.combine(
        [3 * s * s, this.b.sub(this.a)],
        [6 * s * t, this.c.sub(this.b)],
        [3 * t * t, this.d.sub(this.c)]
      );
    }
    secondDerivative(t) {
      return Vec2.combine(
        [6 * (1 - t), Vec2.combine([1, this.c], [-2, this.b], [1, this.a])],
        [6 * t, Vec2.combine([1, this.d], [-2, this.c], [1, this.b])]
      );
    }
    tangent(t) {
      const derivative = this.firstDerivative(t);
      if (derivative.norm() === 0) {
        if (t === 0) return this.tangent(1e-4);
        if (t === 1) return this.tangent(0.9999);
      }
      return derivative.normalize();
    }
    // Left normal
    normal(t) {
      return this.tangent(t).perp();
    }
    // Signed curvature
    curvature(t) {
      const d1 = this.firstDerivative(t);
      const speed = d1.norm();
      return speed === 0 ? 0 : d1.cross(this.secondDerivative(t)) / speed ** 3;
    }
    // Approximate distance from p to the curve, measured on a polyline through samples
    distanceTo(p, samples = 64) {
      let distance = Infinity;
      let previous = this.a;
      for (let i = 1; i <= samples; i++) {
        const next = this.evaluate(i / samples);
        distance = Math.min(distance, p.distanceToSegment(previous, next));
        previous = next;
      }
      return distance;
    }
    // Curvature wanted at an end point: the imposed one if any, else the natural one.
    targetCurvature(t) {
      const imposed = t === 0 ? this.curvatureStart : this.curvatureEnd;
      return imposed ?? this.curvature(t);
    }
  };
  function lerp(u, v, t) {
    return Vec2.combine([1 - t, u], [t, v]);
  }
  function splitAt(curve, t) {
    const ab = lerp(curve.a, curve.b, t);
    const bc = lerp(curve.b, curve.c, t);
    const cd = lerp(curve.c, curve.d, t);
    const abc = lerp(ab, bc, t);
    const bcd = lerp(bc, cd, t);
    const m = lerp(abc, bcd, t);
    return [new BezierCurve(curve.a, ab, abc, m), new BezierCurve(m, bcd, cd, curve.d)];
  }
  function lengthTable(curve, n = 64) {
    const table = [0];
    let previous = curve.a;
    for (let i = 1; i <= n; i++) {
      const next = curve.evaluate(i / n);
      table.push(table[i - 1] + next.distanceTo(previous));
      previous = next;
    }
    return table;
  }
  function paramAtLength(table, length) {
    const n = table.length - 1;
    for (let i = 1; i <= n; i++) {
      if (table[i] >= length) {
        const span = table[i] - table[i - 1];
        const f = span > 0 ? (length - table[i - 1]) / span : 0;
        return (i - 1 + f) / n;
      }
    }
    return 1;
  }
  function chooseSplit(p, q, r, x, y) {
    const [lp, lq, lr] = [p, q, r].map((c) => lengthTable(c).at(-1));
    const tx = lengthTable(x), ty = lengthTable(y);
    const lx = tx.at(-1), ly = ty.at(-1);
    const totalS = lp + lq + lr, totalT = lx + ly;
    const fa1 = lp / totalS, fa2 = (lp + lq) / totalS;
    const fb = lx / totalT;
    const other = Math.abs(fa1 - fb) <= Math.abs(fa2 - fb) ? fa2 : fa1;
    const length = other * totalT;
    const clamp = (t) => Math.min(0.95, Math.max(0.05, t));
    return length < lx ? { index: 0, t: clamp(paramAtLength(tx, length)) } : { index: 1, t: clamp(paramAtLength(ty, length - lx)) };
  }
  function polar(curve, end) {
    const tan = curve.tangent(end);
    const length = end === 0 ? curve.b.distanceTo(curve.a) : curve.c.distanceTo(curve.d);
    return { angle: Math.atan2(tan.y, tan.x), length };
  }
  function blendHandle(source, target, end, anchor, lambda) {
    const s = polar(source, end), g = polar(target, end);
    const turn = Math.atan2(Math.sin(g.angle - s.angle), Math.cos(g.angle - s.angle));
    const angle = s.angle + turn * lambda;
    const length = s.length + (g.length - s.length) * lambda;
    const offset = new Vec2(Math.cos(angle), Math.sin(angle)).scale(length);
    return end === 0 ? anchor.add(offset) : anchor.sub(offset);
  }
  function blend2to3(p, q, r, x, y, lambda) {
    const { index, t } = chooseSplit(p, q, r, x, y);
    const [tp, tq, tr] = index === 0 ? [...splitAt(x, t), y] : [x, ...splitAt(y, t)];
    const closed = p.a === r.d && x.a === y.d;
    const p1 = lerp(p.a, tp.a, lambda);
    const p4 = lerp(p.d, tp.d, lambda);
    const p2 = blendHandle(p, tp, 0, p1, lambda);
    const p3 = blendHandle(p, tp, 1, p4, lambda);
    const q1 = p4;
    const q4 = lerp(q.d, tq.d, lambda);
    const q2 = blendHandle(q, tq, 0, q1, lambda);
    const q3 = blendHandle(q, tq, 1, q4, lambda);
    const r1 = q4;
    const r4 = closed ? p1 : lerp(r.d, tr.d, lambda);
    const r2 = blendHandle(r, tr, 0, r1, lambda);
    const r3 = blendHandle(r, tr, 1, r4, lambda);
    return [
      new BezierCurve(p1, p2, p3, p4),
      new BezierCurve(q1, q2, q3, q4),
      new BezierCurve(r1, r2, r3, r4)
    ];
  }
  function jointBetas(l, r) {
    const d1 = l.firstDerivative(1), d2 = l.secondDerivative(1);
    const beta1 = r.firstDerivative(0).norm() / d1.norm();
    const beta2 = r.secondDerivative(0).sub(d2.scale(beta1 * beta1)).dot(d1) / d1.dot(d1);
    return [beta1, beta2];
  }
  function endData(curve, end) {
    const [o, h1, h2] = end === 0 ? [curve.a, curve.b, curve.c] : [curve.d, curve.c, curve.b];
    const h = h1.distanceTo(o);
    const tangent = h1.sub(o).scale(1 / h);
    const curvature = end === 0 ? curve.curvature(0) : -curve.curvature(1);
    return { tangent, h, s: h2.sub(h1).dot(tangent), curvature };
  }
  function blendEnd(o, source, target, lambda) {
    const mix = (u, v) => u + (v - u) * lambda;
    const { tangent } = source;
    const h = mix(source.h, target.h);
    const e = 1.5 * mix(source.curvature, target.curvature) * h * h;
    const handle = o.add(tangent.scale(h));
    return [handle, handle.add(tangent.scale(mix(source.s, target.s))).add(tangent.perp().scale(e))];
  }
  function solve(A, B) {
    const n = B.length;
    const M = A.map((row) => [...row]), X = [...B];
    const scale = Math.max(...A.flat().map(Math.abs));
    for (let col = 0; col < n; col++) {
      let pivot = col;
      for (let row = col + 1; row < n; row++) {
        if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) pivot = row;
      }
      if (Math.abs(M[pivot][col]) <= 1e-12 * scale) return null;
      [M[col], M[pivot]] = [M[pivot], M[col]];
      [X[col], X[pivot]] = [X[pivot], X[col]];
      for (let row = col + 1; row < n; row++) {
        const f = M[row][col] / M[col][col];
        for (let k = col; k < n; k++) M[row][k] -= f * M[col][k];
        X[row] = X[row].sub(X[col].scale(f));
      }
    }
    for (let col = n - 1; col >= 0; col--) {
      let x = X[col];
      for (let k = col + 1; k < n; k++) x = x.sub(X[k].scale(M[col][k]));
      X[col] = x.scale(1 / M[col][col]);
    }
    return X;
  }
  function blend2to3G2(p, q, r, x, y, lambda) {
    const { index, t } = chooseSplit(p, q, r, x, y);
    const [tp, tq, tr] = index === 0 ? [...splitAt(x, t), y] : [x, ...splitAt(y, t)];
    const mix = (u, v) => u + (v - u) * lambda;
    const a = p.a, d = r.d;
    const [p1, p2] = blendEnd(a, endData(p, 0), endData(tp, 0), lambda);
    const [r2, r1] = blendEnd(d, endData(r, 1), endData(tr, 1), lambda);
    if (![p1, p2, r1, r2].every((v) => Number.isFinite(v.x) && Number.isFinite(v.y))) return null;
    const [sb1, sb2] = jointBetas(p, q), [tb1, tb2] = jointBetas(tp, tq);
    const [sg1, sg2] = jointBetas(q, r), [tg1, tg2] = jointBetas(tq, tr);
    const b1 = mix(sb1, tb1), b2 = mix(sb2, tb2);
    const g1 = mix(sg1, tg1), g2 = mix(sg2, tg2);
    const solution = solve([
      [-(1 + b1), 1, 0, 0],
      [1 - b1 * b1 - b2 / 2, -2, 1, 0],
      [0, 0, g1, -(1 + g1)],
      [0, -g1 * g1, 2 * g1 * g1 + g2 / 2, 1 - g1 * g1 - g2 / 2]
    ], [
      p2.scale(-b1),
      Vec2.combine([b1 * b1, p1], [-2 * b1 * b1 - b2 / 2, p2]),
      r1.scale(-1),
      Vec2.combine([2, r1], [-1, r2])
    ]);
    if (!solution || !solution.every((v) => Number.isFinite(v.x) && Number.isFinite(v.y))) return null;
    const [q0, q1, q2, q3] = solution;
    return [
      new BezierCurve(a, p1, p2, q0),
      new BezierCurve(q0, q1, q2, q3),
      new BezierCurve(q3, r1, r2, d)
    ];
  }

  // src/scripts/splits.ts
  function displayCurves(curve, method) {
    if (curve.curvatureStart === null && curve.curvatureEnd === null) return [curve];
    switch (method) {
      case "c2-split3" /* C2_3SPLIT */:
        return splitInThree(curve);
      case "g2-split2" /* G2_2SPLIT */:
        return splitInTwo(curve) ?? [curve];
      case "blend" /* BLEND */:
        return blendedSplit(curve) ?? [curve];
      case "blend-g2" /* BLEND_G2 */:
        return blendedSplit(curve, true) ?? [curve];
      default:
        return [curve];
    }
  }
  var LAMBDA = 0.33;
  function splitInThree(curve) {
    const { a, b, c, d } = curve;
    const l = LAMBDA;
    const m = 1 - LAMBDA;
    const cStar = c.add(curvatureShift(b.sub(a), curve.targetCurvature(0) - curve.curvature(0)));
    const bStar = b.add(curvatureShift(d.sub(c), curve.targetCurvature(1) - curve.curvature(1)));
    const p1 = Vec2.combine([m, a], [l, b]);
    const p2 = Vec2.combine([m * m, a], [2 * m * l, b], [l * l, cStar]);
    const r1 = Vec2.combine([l * l, bStar], [2 * m * l, c], [m * m, d]);
    const r2 = Vec2.combine([l, c], [m, d]);
    const q0 = Vec2.combine([7 / 6, p2], [-1 / 3, p1], [1 / 3, r1], [-1 / 6, r2]);
    const q3 = Vec2.combine([7 / 6, r1], [-1 / 3, r2], [1 / 3, p2], [-1 / 6, p1]);
    const q1 = Vec2.combine([2, q0], [-1, p2]);
    const q2 = Vec2.combine([2, q3], [-1, r1]);
    return [
      new BezierCurve(a, p1, p2, q0),
      new BezierCurve(q0, q1, q2, q3),
      new BezierCurve(q3, r1, r2, d)
    ];
  }
  function splitInTwo(curve) {
    const { a, b, c, d } = curve;
    const p1 = Vec2.midpoint(a, b);
    const r2 = Vec2.midpoint(c, d);
    const p2Split = Vec2.combine([1 / 4, a], [1 / 2, b], [1 / 4, c]);
    const r1Split = Vec2.combine([1 / 4, b], [1 / 2, c], [1 / 4, d]);
    const kSplit = Vec2.midpoint(p2Split, r1Split);
    const u = p1.sub(a);
    const v = d.sub(r2);
    const w = r2.sub(p1);
    const Ka = curvatureShift(u, curve.targetCurvature(0));
    const Kd = curvatureShift(v, curve.targetCurvature(1));
    const aR = v.cross(w);
    const aP = u.cross(w);
    const c0 = Ka.sub(Kd).cross(w);
    const norm2 = aP * aP + aR * aR;
    const scale = u.dot(u) * v.dot(v) * w.dot(w);
    if (norm2 <= 1e-18 * scale || scale === 0) return null;
    const p2Start = Ka.add(p1).add(u.scale(-aP * c0 / norm2));
    const r1Start = Kd.add(r2).add(v.scale(aR * c0 / norm2));
    const kStart = Vec2.midpoint(p2Start, r1Start);
    const dP = u.scale(aR);
    const dR = v.scale(aP);
    const dK = Vec2.midpoint(dP, dR);
    const s = -(p2Start.sub(p2Split).dot(dP) + r1Start.sub(r1Split).dot(dR) + kStart.sub(kSplit).dot(dK)) / (dP.dot(dP) + dR.dot(dR) + dK.dot(dK));
    const p2 = p2Start.add(dP.scale(s));
    const r1 = r1Start.add(dR.scale(s));
    const k = Vec2.midpoint(p2, r1);
    return [
      new BezierCurve(a, p1, p2, k),
      new BezierCurve(k, r1, r2, d)
    ];
  }
  function blendedSplit(curve, keepG2 = false) {
    const two = splitInTwo(curve);
    if (!two) return null;
    const [p, q, r] = splitInThree(curve);
    const blend = keepG2 ? blend2to3G2 : blend2to3;
    return blend(p, q, r, two[0], two[1], state.blendLambda);
  }
  function curvatureShift(tangent, curvature) {
    return tangent.perp().scale(1.5 * curvature * tangent.norm());
  }

  // src/scripts/anchors.ts
  function getHandles(path) {
    const { curves } = path;
    if (curves.length === 0) return [];
    const isClosed = path.isClosed();
    const handles = [];
    curves.forEach((after, j) => {
      const before = j > 0 ? curves[j - 1] : isClosed ? curves[curves.length - 1] : void 0;
      if (before && after.continuity === "g2" /* G2 */) {
        handles.push({ ...handleAtEnd(j, before), after });
        return;
      }
      if (before) handles.push(handleAtEnd(j, before));
      handles.push({ anchor: j, point: after.a, normal: after.normal(0), curvature: after.targetCurvature(0), after });
    });
    if (!isClosed) {
      handles.push(handleAtEnd(curves.length, curves[curves.length - 1]));
    }
    return handles;
  }
  function handleAtEnd(anchor, before) {
    return { anchor, point: before.d, normal: before.normal(1), curvature: before.targetCurvature(1), before };
  }
  function handlePosition(handle) {
    return handle.point.add(handle.normal.scale(-handle.curvature * state.curvatureScale));
  }
  function dragHandle(handle, cursor) {
    const curvature = -cursor.sub(handle.point).dot(handle.normal) / state.curvatureScale;
    if (handle.before) handle.before.curvatureEnd = curvature;
    if (handle.after) handle.after.curvatureStart = curvature;
  }
  function selectedCurvature() {
    if (state.selectedHandle) {
      const { path: path2, index: index2 } = state.selectedHandle;
      const handles2 = getHandles(state.paths[path2]);
      const handle = handles2[index2];
      if (!handle) return null;
      const isOneSide = handles2.filter((other) => other.anchor === handle.anchor).length > 1;
      return {
        path: path2,
        anchor: handle.anchor,
        side: isOneSide ? handle.before ? "before" : "after" : void 0,
        curvatures: [handle.curvature]
      };
    }
    if (!state.selectedPoint) return null;
    const { path, index } = state.selectedPoint;
    const last = state.paths[path].lastAnchor();
    if (last === 0 || index > last || index % 3 !== 0) return null;
    const anchor = state.paths[path].isClosed() && index === last ? 0 : index / 3;
    const handles = getHandles(state.paths[path]).filter((handle) => handle.anchor === anchor);
    return { path, anchor, curvatures: handles.map((handle) => handle.curvature) };
  }

  // src/scripts/theme.ts
  var rootStyle = getComputedStyle(document.documentElement);
  function cssColor(name) {
    return rootStyle.getPropertyValue(name).trim();
  }
  var theme = {
    background: cssColor("--canvas-background"),
    gridMinor: cssColor("--canvas-grid-minor"),
    gridMajor: cssColor("--canvas-grid-major"),
    point: cssColor("--canvas-point"),
    tangent: cssColor("--canvas-tangent"),
    handle: cssColor("--canvas-handle"),
    osculating: cssColor("--canvas-osculating")
  };
  var curveColors = new Map(Object.values(CurvatureMethod).map((method) => [method, cssColor(`--curve-${method}`)]));
  function curveColor(method, alpha = 1) {
    return curveColors.get(method) + Math.round(alpha * 255).toString(16).padStart(2, "0");
  }

  // src/scripts/svgContext.ts
  var SvgContext = class {
    constructor(width, height) {
      this.width = width;
      this.height = height;
    }
    width;
    height;
    current = {
      fillStyle: "#000000",
      strokeStyle: "#000000",
      lineWidth: 1,
      lineJoin: "miter",
      lineCap: "butt",
      dash: [],
      scale: 1,
      tx: 0,
      ty: 0
    };
    saved = [];
    path = "";
    pathBox = null;
    currentPoint = null;
    // in SVG pixels
    elements = [];
    depth = 0;
    // of nested groups
    // Box of everything drawn, line widths included, in SVG pixels; null if nothing was
    drawnBox = null;
    get fillStyle() {
      return this.current.fillStyle;
    }
    set fillStyle(color) {
      this.current.fillStyle = color;
    }
    get strokeStyle() {
      return this.current.strokeStyle;
    }
    set strokeStyle(color) {
      this.current.strokeStyle = color;
    }
    get lineWidth() {
      return this.current.lineWidth;
    }
    set lineWidth(width) {
      this.current.lineWidth = width;
    }
    get lineJoin() {
      return this.current.lineJoin;
    }
    set lineJoin(join) {
      this.current.lineJoin = join;
    }
    get lineCap() {
      return this.current.lineCap;
    }
    set lineCap(cap) {
      this.current.lineCap = cap;
    }
    setTransform(a, b, c, d, e, f) {
      if (b !== 0 || c !== 0 || a !== d) throw new Error("SvgContext: only uniform scales are supported");
      Object.assign(this.current, { scale: a, tx: e, ty: f });
    }
    save() {
      this.saved.push({ ...this.current });
    }
    restore() {
      this.current = this.saved.pop() ?? this.current;
    }
    translate(x, y) {
      this.current.tx += this.current.scale * x;
      this.current.ty += this.current.scale * y;
    }
    scale(x, y) {
      if (x !== y) throw new Error("SvgContext: only uniform scales are supported");
      this.current.scale *= x;
    }
    setLineDash(segments) {
      this.current.dash = [...segments];
    }
    beginPath() {
      this.path = "";
      this.pathBox = null;
      this.currentPoint = null;
    }
    moveTo(x, y) {
      const p = this.toSvg(x, y);
      this.path += `M${format(p)}`;
      this.extendPath(p);
    }
    // As on a canvas, a line from no current point only moves there.
    lineTo(x, y) {
      if (!this.currentPoint) {
        this.moveTo(x, y);
        return;
      }
      const p = this.toSvg(x, y);
      this.path += `L${format(p)}`;
      this.extendPath(p);
    }
    bezierCurveTo(c1x, c1y, c2x, c2y, x, y) {
      if (!this.currentPoint) this.moveTo(c1x, c1y);
      const [p0, p1, p2, p3] = [
        this.currentPoint ?? this.toSvg(c1x, c1y),
        this.toSvg(c1x, c1y),
        this.toSvg(c2x, c2y),
        this.toSvg(x, y)
      ];
      this.path += `C${format(p1)} ${format(p2)} ${format(p3)}`;
      const xs = cubicExtremes(p0[0], p1[0], p2[0], p3[0]);
      const ys = cubicExtremes(p0[1], p1[1], p2[1], p3[1]);
      this.extendPath([Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]);
      this.currentPoint = p3;
    }
    // Clockwise arc, joined to the current point by a line as on a canvas.
    arc(x, y, radius, startAngle, endAngle) {
      const at = (angle2) => this.toSvg(x + radius * Math.cos(angle2), y + radius * Math.sin(angle2));
      const r = num(radius * this.current.scale);
      this.lineTo(x + radius * Math.cos(startAngle), y + radius * Math.sin(startAngle));
      const sweep = endAngle - startAngle;
      const angle = sweep >= 2 * Math.PI ? 2 * Math.PI : (sweep % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
      if (angle === 2 * Math.PI) {
        this.path += `A${r} ${r} 0 0 1 ${format(at(startAngle + Math.PI))}A${r} ${r} 0 0 1 ${format(at(startAngle))}Z`;
      } else {
        this.path += `A${r} ${r} 0 ${angle > Math.PI ? 1 : 0} 1 ${format(at(startAngle + angle))}`;
      }
      const quarter = Math.PI / 2;
      for (let k = Math.ceil(startAngle / quarter); k * quarter < startAngle + angle; k++) {
        this.extendPath(at(k * quarter));
      }
      this.extendPath(at(startAngle + angle));
    }
    beginGroup(id) {
      this.add(`<g id="${id}">`);
      this.depth++;
    }
    // An empty group is dropped.
    endGroup() {
      this.depth--;
      if (this.elements.at(-1)?.trimStart().startsWith("<g ")) {
        this.elements.pop();
      } else {
        this.add("</g>");
      }
    }
    stroke() {
      if (!this.path) return;
      this.add(`<path d="${this.path}" fill="none"${this.strokeAttributes()}/>`);
      this.extendDrawn(this.pathBox, this.current.lineWidth * this.current.scale / 2);
    }
    fill() {
      if (!this.path) return;
      this.add(`<path d="${this.path}"${paint("fill", this.fillStyle)}/>`);
      this.extendDrawn(this.pathBox, 0);
    }
    fillRect(x, y, width, height) {
      this.add(`<rect${this.rect(x, y, width, height)}${paint("fill", this.fillStyle)}/>`);
      this.extendDrawn(boxOf(this.toSvg(x, y), this.toSvg(x + width, y + height)), 0);
    }
    strokeRect(x, y, width, height) {
      this.add(`<rect${this.rect(x, y, width, height)} fill="none"${this.strokeAttributes()}/>`);
      const box = boxOf(this.toSvg(x, y), this.toSvg(x + width, y + height));
      this.extendDrawn(box, this.current.lineWidth * this.current.scale / 2);
    }
    toString() {
      const [w, h] = [num(this.width), num(this.height)];
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
` + this.elements.join("\n") + "\n</svg>\n";
    }
    // ---- Helpers ----
    add(element) {
      this.elements.push("  ".repeat(this.depth) + element);
    }
    toSvg(x, y) {
      const { scale, tx, ty } = this.current;
      return [tx + scale * x, ty + scale * y];
    }
    // Adds points to the current path, the last one becoming the current point
    extendPath(...points) {
      this.pathBox = union(this.pathBox, boxOf(...points));
      this.currentPoint = points[points.length - 1];
    }
    extendDrawn(box, lineHalfWidth) {
      if (box) this.drawnBox = union(this.drawnBox, grow(box, lineHalfWidth));
    }
    rect(x, y, width, height) {
      const { scale, tx, ty } = this.current;
      return ` x="${num(tx + scale * x)}" y="${num(ty + scale * y)}" width="${num(scale * width)}" height="${num(scale * height)}"`;
    }
    // Line widths and dashes are scaled by the transform, as on a canvas.
    strokeAttributes() {
      const { strokeStyle, lineWidth, lineJoin, lineCap, dash, scale } = this.current;
      let attributes = paint("stroke", strokeStyle) + ` stroke-width="${num(lineWidth * scale)}"`;
      if (dash.length > 0) attributes += ` stroke-dasharray="${dash.map((d) => num(d * scale)).join(" ")}"`;
      if (lineJoin !== "miter") attributes += ` stroke-linejoin="${lineJoin}"`;
      if (lineCap !== "butt") attributes += ` stroke-linecap="${lineCap}"`;
      return attributes;
    }
  };
  function num(value) {
    return String(Math.round(value * 100) / 100);
  }
  function format([x, y]) {
    return `${num(x)} ${num(y)}`;
  }
  function boxOf(...points) {
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  }
  function union(a, b) {
    if (!a) return b;
    return {
      left: Math.min(a.left, b.left),
      top: Math.min(a.top, b.top),
      right: Math.max(a.right, b.right),
      bottom: Math.max(a.bottom, b.bottom)
    };
  }
  function grow(box, margin) {
    return { left: box.left - margin, top: box.top - margin, right: box.right + margin, bottom: box.bottom + margin };
  }
  function cubicExtremes(p0, p1, p2, p3) {
    const a = -p0 + 3 * p1 - 3 * p2 + p3, b = 2 * (p0 - 2 * p1 + p2), c = p1 - p0;
    let roots = [];
    if (Math.abs(a) < 1e-12) {
      if (b !== 0) roots = [-c / b];
    } else {
      const discriminant = b * b - 4 * a * c;
      if (discriminant >= 0) {
        const root = Math.sqrt(discriminant);
        roots = [(-b + root) / (2 * a), (-b - root) / (2 * a)];
      }
    }
    const at = (t) => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3;
    return [p0, p3, ...roots.filter((t) => t > 0 && t < 1).map(at)];
  }
  function paint(attribute, color) {
    if (!/^#[0-9a-f]{8}$/i.test(color)) return ` ${attribute}="${color}"`;
    const opacity = parseInt(color.slice(7), 16) / 255;
    return ` ${attribute}="${color.slice(0, 7)}" ${attribute}-opacity="${Math.round(opacity * 1e3) / 1e3}"`;
  }

  // src/scripts/render.ts
  var canvas = document.getElementById("mainCanvas");
  var canvasContext = canvas.getContext("2d");
  var ctx = canvasContext;
  var gridStep = 20;
  var gridMajorEvery = 5;
  var envelopeTolerance = 0.25;
  var envelopeMinCurveSegment = 0.5;
  var envelopeStartSteps = 16;
  var envelopeMaxDepth = 16;
  var maxOsculatingRadius = 1e5;
  var exportMargin = 20;
  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }
  function render() {
    const dpr = window.devicePixelRatio || 1;
    draw(canvasContext, canvas.width / dpr, canvas.height / dpr, dpr);
  }
  function exportSvg() {
    try {
      const box = drawingBox();
      let { width, height } = canvas.getBoundingClientRect();
      let corner = new Vec2(0, 0);
      if (box) {
        corner = new Vec2(Math.floor(box.left) - exportMargin, Math.floor(box.top) - exportMargin);
        width = Math.ceil(box.right) + exportMargin - corner.x;
        height = Math.ceil(box.bottom) + exportMargin - corner.y;
      }
      const svg = new SvgContext(width, height);
      draw(svg, width, height, 1, state.pan.sub(corner));
      return svg.toString();
    } finally {
      ctx = canvasContext;
    }
  }
  function drawingBox() {
    const measure = new SvgContext(0, 0);
    ctx = measure;
    drawContent(state.pan, false);
    let box = measure.drawnBox;
    if (!box || !state.showOsculatingCircles) return box;
    const size = Math.max(box.right - box.left, box.bottom - box.top);
    for (const { center, radius } of osculatingCircles()) {
      const r = radius * state.zoom;
      if (2 * r > size) continue;
      const c = center.scale(state.zoom).add(state.pan);
      const extent = Math.max(r + 0.5, 2);
      box = union(box, { left: c.x - extent, top: c.y - extent, right: c.x + extent, bottom: c.y + extent });
    }
    return box;
  }
  function draw(context, width, height, pixelRatio, pan = state.pan) {
    ctx = context;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    group("background", () => {
      ctx.fillStyle = theme.background;
      ctx.fillRect(0, 0, width, height);
    });
    if (state.showGrid) group("grid", () => renderGrid(width, height, pan));
    drawContent(pan, true);
  }
  function drawContent(pan, withOsculatingCircles) {
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.save();
    ctx.translate(pan.x, pan.y);
    ctx.scale(state.zoom, state.zoom);
    const selected = `curve-${state.selectedPath + 1}`;
    if (withOsculatingCircles && state.showOsculatingCircles) {
      group(`${selected}-osculating-circles`, renderOsculatingCircles);
    }
    state.paths.forEach((path, i) => group(`curve-${i + 1}`, () => renderPath(path, `curve-${i + 1}`)));
    if (selectedPath()) {
      group(`${selected}-controls`, () => {
        group(`${selected}-tangents`, renderTangents);
        group(`${selected}-curvature-handles`, renderCurvatureHandles);
        group(`${selected}-points`, renderPoints);
      });
    }
    ctx.restore();
  }
  function renderPath(path, id) {
    for (const method of Object.values(CurvatureMethod)) {
      const options = state.display[method];
      if (!options.show) continue;
      const methodId = `${id}-${method}`;
      group(methodId, () => {
        group(`${methodId}-curve`, () => renderCurves(path, method));
        if (options.showComb) group(`${methodId}-comb`, () => renderComb(path, method, `${methodId}-comb`));
        if (options.showSplits) group(`${methodId}-splits`, () => renderSplits(path, method));
      });
    }
  }
  function group(id, drawGroup) {
    ctx.beginGroup?.(id);
    drawGroup();
    ctx.endGroup?.();
  }
  function px(length) {
    return length / state.zoom;
  }
  function setStroke(color, width, dash = []) {
    ctx.strokeStyle = color;
    ctx.lineWidth = px(width);
    ctx.setLineDash(dash.map(px));
  }
  function strokePolyline(...points) {
    ctx.beginPath();
    points.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.stroke();
  }
  function strokeCircle(center, radius) {
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI);
    ctx.stroke();
  }
  function fillDisc(center, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(center.x, center.y, px(radius), 0, 2 * Math.PI);
    ctx.fill();
  }
  function renderGrid(width, height, pan) {
    let step = gridStep * state.zoom;
    while (step < 10) step *= gridMajorEvery;
    while (step >= 10 * gridMajorEvery) step /= gridMajorEvery;
    ctx.lineWidth = 1;
    for (const major of [false, true]) {
      ctx.strokeStyle = major ? theme.gridMajor : theme.gridMinor;
      ctx.beginPath();
      for (const x of gridLines(pan.x, step, width, major)) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (const y of gridLines(pan.y, step, height, major)) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    }
  }
  function gridLines(origin, step, size, major) {
    const lines = [];
    for (let i = Math.ceil(-origin / step); origin + i * step <= size; i++) {
      if (i % gridMajorEvery === 0 === major) {
        lines.push(Math.round(origin + i * step) + 0.5);
      }
    }
    return lines;
  }
  function renderCurves(path, method) {
    if (method === "original" /* ORIGINAL */) {
      setStroke(curveColor(method), 1.5, [6, 4]);
    } else {
      setStroke(curveColor(method), 2.5);
    }
    for (const { a, b, c, d } of path.curves.flatMap((curve) => displayCurves(curve, method))) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.bezierCurveTo(b.x, b.y, c.x, c.y, d.x, d.y);
      ctx.stroke();
    }
  }
  function renderComb(path, method, id) {
    const pieces = path.curves.map((curve) => displayCurves(curve, method));
    group(`${id}-normals`, () => {
      setStroke(curveColor(method, 0.3), 1);
      for (const curvePieces of pieces) {
        const steps = Math.max(1, Math.round(1 / (state.normalStep * curvePieces.length)));
        for (const piece of curvePieces) {
          for (let i = 0; i <= steps; i++) {
            strokePolyline(piece.evaluate(i / steps), combTip(piece, i / steps));
          }
        }
      }
    });
    group(`${id}-envelope`, () => {
      setStroke(curveColor(method, 0.7), 1.5);
      for (const curvePieces of pieces) strokePolyline(...curvePieces.flatMap(envelopePoints));
    });
  }
  function combTip(curve, t) {
    return curve.evaluate(t).add(curve.normal(t).scale(-curve.curvature(t) * state.curvatureScale));
  }
  function envelopePoints(curve) {
    const tolerance = px(envelopeTolerance);
    const minCurveLength = px(envelopeMinCurveSegment);
    const points = [combTip(curve, 0)];
    const refine = (t0, p0, t1, p1, depth) => {
      const t = (t0 + t1) / 2, p = combTip(curve, t);
      if (depth < envelopeMaxDepth && p.distanceToSegment(p0, p1) > tolerance && curve.evaluate(t0).distanceTo(curve.evaluate(t1)) > minCurveLength) {
        refine(t0, p0, t, p, depth + 1);
        refine(t, p, t1, p1, depth + 1);
      } else {
        points.push(p1);
      }
    };
    for (let i = 0; i < envelopeStartSteps; i++) {
      const t1 = (i + 1) / envelopeStartSteps;
      refine(i / envelopeStartSteps, points[points.length - 1], t1, combTip(curve, t1), 0);
    }
    return points;
  }
  function renderSplits(path, method) {
    const color = curveColor(method, 0.6);
    setStroke(color, 1, [3, 3]);
    for (const curve of path.curves) {
      const pieces = displayCurves(curve, method);
      if (pieces.length === 1) continue;
      for (const { a, b, c, d } of pieces) {
        strokePolyline(a, b);
        strokePolyline(c, d);
        for (const p of [a, b, c, d]) fillDisc(p, 3, color);
      }
    }
  }
  function selectedPath() {
    return state.paths[state.selectedPath];
  }
  function renderTangents() {
    const path = selectedPath();
    if (!path) return;
    setStroke(theme.tangent, 1);
    for (const { a, b, c, d } of path.curves) {
      strokePolyline(a, b);
      strokePolyline(c, d);
    }
    const last = path.curves.at(-1);
    const [start, handle] = last ? [last.d, ...path.pendingPoints] : path.pendingPoints;
    if (handle) strokePolyline(start, handle);
  }
  function renderCurvatureHandles() {
    const path = selectedPath();
    if (!path) return;
    getHandles(path).forEach((handle, i) => {
      const { x, y } = handlePosition(handle);
      const ref = { path: state.selectedPath, index: i };
      const isSelected = sameRef(ref, state.selectedHandle);
      const isActive = isSelected || sameRef(ref, state.hoveredHandle);
      setStroke(theme.handle, 1, [4, 4]);
      strokePolyline(handle.point, new Vec2(x, y));
      const size = px(isActive ? 6 : 4);
      ctx.fillStyle = theme.handle;
      ctx.fillRect(x - size, y - size, 2 * size, 2 * size);
      if (isSelected) {
        const ring = size + px(3);
        setStroke(theme.handle, 1.5);
        ctx.strokeRect(x - ring, y - ring, 2 * ring, 2 * ring);
      }
    });
  }
  function renderPoints() {
    selectedPath()?.points().forEach((p, i) => {
      if (i % 3 === 0) {
        fillDisc(p, 4, theme.point);
      } else {
        fillDisc(p, 4, theme.background);
        setStroke(theme.tangent, 1.5);
        strokeCircle(p, px(4));
      }
    });
    const selected = pointAt(state.selectedPoint);
    if (selected) {
      fillDisc(selected, 6, theme.point);
      setStroke(theme.point, 1.5);
      strokeCircle(selected, px(10));
    }
    const hovered = pointAt(state.hoveredPoint);
    if (hovered && hovered !== selected) {
      fillDisc(hovered, 6, theme.point);
    }
  }
  function osculatingCircles() {
    const circles = [];
    for (const curve of selectedPath()?.curves ?? []) {
      for (const t of [0, 1]) {
        const radius = 1 / curve.targetCurvature(t);
        if (Math.abs(radius) > maxOsculatingRadius) continue;
        const center = curve.evaluate(t).add(curve.normal(t).scale(radius));
        circles.push({ center, radius: Math.abs(radius) });
      }
    }
    return circles;
  }
  function renderOsculatingCircles() {
    setStroke(theme.osculating, 1);
    for (const { center, radius } of osculatingCircles()) {
      strokeCircle(center, radius);
      fillDisc(center, 2, theme.osculating);
    }
  }

  // src/scripts/continuity.ts
  function curvesAround(path, j) {
    const { curves } = path;
    const last = path.lastAnchor();
    if (j % 3 !== 0 || j < 0 || j > last) return null;
    if (j > 0 && j < last) return [curves[j / 3 - 1], curves[j / 3]];
    return path.isClosed() ? [curves[curves.length - 1], curves[0]] : null;
  }
  function isJoint(path, j) {
    return curvesAround(path, j) !== null;
  }
  function jointContinuity(path, j) {
    return curvesAround(path, j)?.[1].continuity ?? "free" /* FREE */;
  }
  function setContinuity(path, j, continuity) {
    const around = curvesAround(path, j);
    if (!around) return;
    const [curveBefore, after] = around;
    if (after.continuity === "g2" /* G2 */ && continuity !== "g2" /* G2 */) {
      curveBefore.curvatureEnd = after.curvatureStart = null;
    }
    after.continuity = continuity;
    if (continuity === "free" /* FREE */) return;
    const before = curveBefore.c;
    const joint = after.a;
    const direction = joint.sub(before).normalize().add(after.b.sub(joint).normalize()).normalize();
    let lengthBefore = joint.distanceTo(before);
    let lengthAfter = joint.distanceTo(after.b);
    if (continuity === "c1" /* C1 */) {
      lengthBefore = lengthAfter = (lengthBefore + lengthAfter) / 2;
    }
    before.moveTo(joint.sub(direction.scale(lengthBefore)));
    after.b.moveTo(joint.add(direction.scale(lengthAfter)));
    updateG2Curvatures(path);
  }
  function updateG2Curvatures(path) {
    const { curves } = path;
    curves.forEach((after, i) => {
      if (after.continuity !== "g2" /* G2 */) return;
      const before = i > 0 ? curves[i - 1] : path.isClosed() ? curves[curves.length - 1] : void 0;
      if (!before) return;
      const curvatureBefore = before.curvature(1);
      const curvatureAfter = after.curvature(0);
      const curvature = curvatureBefore * curvatureAfter <= 0 ? 0 : Math.sign(curvatureBefore) * Math.min(Math.abs(curvatureBefore), Math.abs(curvatureAfter));
      before.curvatureEnd = after.curvatureStart = curvature;
    });
  }
  function alignOppositeHandle(path, k) {
    const last = path.lastAnchor();
    if (k > last) return;
    const jointIndex = k % 3 === 1 ? k - 1 : k + 1;
    const continuity = jointContinuity(path, jointIndex);
    if (continuity === "free" /* FREE */) return;
    const oppositeIndex = (2 * jointIndex - k + last) % last;
    const points = path.points();
    const joint = points[jointIndex];
    const opposite = points[oppositeIndex];
    const direction = joint.sub(points[k]);
    if (continuity === "c1" /* C1 */) {
      opposite.moveTo(joint.add(direction));
    } else if (direction.norm() > 1e-6) {
      const length = joint.distanceTo(opposite);
      opposite.moveTo(joint.add(direction.normalize().scale(length > 1e-4 ? length : direction.norm())));
    }
  }

  // src/scripts/path.ts
  var Path = class {
    curves = [];
    // Points added since the last complete Bezier curve
    pendingPoints = [];
    // All points in drawing order. Index 3i is a main point (anchor), the others are handles.
    points() {
      const points = this.curves.flatMap(({ a, b, c, d }, i) => i === 0 ? [a, b, c, d] : [b, c, d]);
      return points.concat(this.pendingPoints);
    }
    // Index of the last main point
    lastAnchor() {
      return 3 * this.curves.length;
    }
    // Closed means that the last curve ends where the first one starts.
    isClosed() {
      const n = this.curves.length;
      return n >= 2 && this.curves[0].a.distanceTo(this.curves[n - 1].d) < 1e-5;
    }
    isEmpty() {
      return this.curves.length === 0 && this.pendingPoints.length === 0;
    }
  };

  // src/scripts/editing.ts
  function addPoint(point) {
    if (!state.paths[state.selectedPath] || state.paths[state.selectedPath].isClosed()) {
      state.paths.push(new Path());
      state.selectedPath = state.paths.length - 1;
    }
    const path = state.paths[state.selectedPath];
    path.pendingPoints.push(point);
    const ref = { path: state.selectedPath, index: path.points().length - 1 };
    const previous = path.curves.at(-1);
    const points = previous ? [previous.d, ...path.pendingPoints] : path.pendingPoints;
    if (points.length === 4) {
      const [a, b, c, d] = points;
      path.curves.push(new BezierCurve(a, b, c, d));
      path.pendingPoints = [];
    }
    return ref;
  }
  function deselectPath() {
    const i = state.selectedPath;
    const path = state.paths[i];
    state.selectedPath = -1;
    if (!path || path.pendingPoints.length === 0) return -1;
    path.pendingPoints = [];
    clearSelection();
    if (!path.isEmpty()) return -1;
    state.paths.splice(i, 1);
    return i;
  }
  function selectPath(i) {
    if (i !== state.selectedPath) {
      const removed = deselectPath();
      if (removed !== -1 && removed < i) i--;
    }
    state.selectedPath = i;
    return i;
  }
  function movePoint(path, k, target) {
    const points = path.points();
    const last = path.lastAnchor();
    const isMainPoint = last > 0 && k <= last && k % 3 === 0;
    if (!isMainPoint) {
      points[k].moveTo(target);
      alignOppositeHandle(path, k);
    } else {
      const shift = target.sub(points[k]);
      const isSharedEnd = path.isClosed() && (k === 0 || k === last);
      for (const anchor of isSharedEnd ? [0, last] : [k]) {
        points[anchor].moveTo(target);
        for (const handle of [anchor - 1, anchor + 1]) {
          if (handle >= 0 && handle <= last) {
            points[handle].moveTo(points[handle].add(shift));
          }
        }
      }
    }
    updateG2Curvatures(path);
  }
  function removeLast() {
    const i = state.paths[state.selectedPath] ? state.selectedPath : state.paths.length - 1;
    const path = state.paths[i];
    if (!path) return;
    if (path.pendingPoints.length > 0) {
      path.pendingPoints.pop();
    } else {
      const wasClosed = path.isClosed();
      path.curves.pop();
      if (wasClosed) path.curves[0].continuity = "free" /* FREE */;
    }
    if (path.isEmpty()) {
      state.paths.splice(i, 1);
      state.selectedPath = -1;
    } else {
      state.selectedPath = i;
    }
    clearSelection();
  }
  function addPaths(paths) {
    deselectPath();
    clearSelection();
    state.paths.push(...paths);
  }
  function clearAll() {
    state.paths = [];
    state.selectedPath = -1;
    clearSelection();
    resetView();
  }

  // src/scripts/svgImport.ts
  var hiddenContainers = "defs, clipPath, mask, marker, pattern, symbol";
  function importSvg(text) {
    const doc = new DOMParser().parseFromString(text, "image/svg+xml");
    if (doc.querySelector("parsererror") || doc.documentElement.localName !== "svg") {
      throw new Error("This file is not a valid SVG file.");
    }
    const paths = [];
    for (const element of doc.querySelectorAll("path, line, polyline, polygon, rect")) {
      if (element.parentElement?.closest(hiddenContainers)) continue;
      const matrix = transformOf(element);
      const place = (p) => {
        const { x, y } = matrix.transformPoint(new DOMPoint(p.x, p.y));
        return new Vec2(x, y);
      };
      for (const run of parsePathData(pathData(element))) {
        paths.push(toPath(run, place));
      }
    }
    return paths;
  }
  function toPath(run, place) {
    const path = new Path();
    for (const [a, b, c, d] of run) {
      const joint = path.curves.at(-1)?.d ?? place(a);
      path.curves.push(new BezierCurve(joint, place(b), place(c), place(d)));
    }
    return path;
  }
  function transformOf(element) {
    let matrix = new DOMMatrix();
    for (let node = element; node; node = node.parentElement) {
      const transform = node.transform?.baseVal.consolidate();
      if (transform) matrix = DOMMatrix.fromMatrix(transform.matrix).multiply(matrix);
    }
    return matrix;
  }
  function pathData(element) {
    const attribute = (name) => parseFloat(element.getAttribute(name) ?? "") || 0;
    switch (element.localName) {
      case "path":
        return element.getAttribute("d") ?? "";
      case "line":
        return `M${attribute("x1")},${attribute("y1")} L${attribute("x2")},${attribute("y2")}`;
      case "polyline":
        return `M${element.getAttribute("points") ?? ""}`;
      // pairs after M are lines
      case "polygon":
        return `M${element.getAttribute("points") ?? ""}Z`;
      case "rect": {
        const [x, y, w, h] = ["x", "y", "width", "height"].map(attribute);
        const rx = Math.min(attribute(element.hasAttribute("rx") ? "rx" : "ry"), w / 2);
        const ry = Math.min(attribute(element.hasAttribute("ry") ? "ry" : "rx"), h / 2);
        if (rx <= 0 || ry <= 0) return `M${x},${y} H${x + w} V${y + h} H${x} Z`;
        const corner = (dx, dy) => `A${rx},${ry} 0 0 1 ${dx},${dy}`;
        return `M${x + rx},${y} H${x + w - rx} ${corner(x + w, y + ry)} V${y + h - ry} ${corner(x + w - rx, y + h)} H${x + rx} ${corner(x, y + h - ry)} V${y + ry} ${corner(x + rx, y)} Z`;
      }
      default:
        return "";
    }
  }
  function parsePathData(d) {
    const runs = [];
    let run = [];
    let current = new Vec2(0, 0);
    let subpathStart = current;
    let command = "";
    let previous = "";
    let lastControl = current;
    const scanner = new Scanner(d);
    const endRun = () => {
      if (run.length > 0) runs.push(run);
      run = [];
    };
    const addCubic = (b, c, end) => {
      const isPoint = [b, c, end].every((p) => p.x === current.x && p.y === current.y);
      if (!isPoint) run.push([current, b, c, end]);
      current = end;
    };
    const addLine = (end) => {
      addCubic(lerp2(current, end, 1 / 3), lerp2(current, end, 2 / 3), end);
    };
    const addQuadratic = (control, end) => {
      lastControl = control;
      addCubic(lerp2(current, control, 2 / 3), lerp2(end, control, 2 / 3), end);
    };
    try {
      while (scanner.hasMore()) {
        if (scanner.atCommand()) {
          command = scanner.command();
        } else if (!command || command === "Z" || command === "z") {
          break;
        }
        const relative = command === command.toLowerCase();
        const point = () => {
          const p = new Vec2(scanner.number(), scanner.number());
          return relative ? current.add(p) : p;
        };
        const type = command.toUpperCase();
        switch (type) {
          case "M":
            endRun();
            current = subpathStart = point();
            command = relative ? "l" : "L";
            break;
          case "L":
            addLine(point());
            break;
          case "H": {
            const x = scanner.number();
            addLine(new Vec2(relative ? current.x + x : x, current.y));
            break;
          }
          case "V": {
            const y = scanner.number();
            addLine(new Vec2(current.x, relative ? current.y + y : y));
            break;
          }
          case "C": {
            const [b, c, end] = [point(), point(), point()];
            lastControl = c;
            addCubic(b, c, end);
            break;
          }
          case "S": {
            const b = previous === "C" || previous === "S" ? reflect(lastControl, current) : current;
            const [c, end] = [point(), point()];
            lastControl = c;
            addCubic(b, c, end);
            break;
          }
          case "Q": {
            const [control, end] = [point(), point()];
            addQuadratic(control, end);
            break;
          }
          case "T": {
            const control = previous === "Q" || previous === "T" ? reflect(lastControl, current) : current;
            addQuadratic(control, point());
            break;
          }
          case "A":
            scanner.number();
            scanner.number();
            scanner.number();
            scanner.flag();
            scanner.flag();
            endRun();
            current = point();
            break;
          case "Z":
            addLine(new Vec2(subpathStart.x, subpathStart.y));
            endRun();
            current = subpathStart;
            break;
          default:
            throw new Error(`unknown command ${command}`);
        }
        previous = type;
      }
    } catch {
    }
    endRun();
    return runs;
  }
  function lerp2(p, q, t) {
    return p.add(q.sub(p).scale(t));
  }
  function reflect(p, center) {
    return center.scale(2).sub(p);
  }
  var Scanner = class {
    constructor(text) {
      this.text = text;
    }
    text;
    position = 0;
    hasMore() {
      this.skipSeparators();
      return this.position < this.text.length;
    }
    atCommand() {
      this.skipSeparators();
      return /[a-df-z]/i.test(this.text[this.position] ?? "");
    }
    command() {
      return this.text[this.position++];
    }
    number() {
      this.skipSeparators();
      const pattern = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
      pattern.lastIndex = this.position;
      const match = pattern.exec(this.text);
      if (!match) throw new Error(`number expected at ${this.position}`);
      this.position = pattern.lastIndex;
      return parseFloat(match[0]);
    }
    flag() {
      this.skipSeparators();
      const c = this.text[this.position++];
      if (c !== "0" && c !== "1") throw new Error(`flag expected at ${this.position - 1}`);
      return c === "1";
    }
    skipSeparators() {
      while (/[\s,]/.test(this.text[this.position] ?? "")) this.position++;
    }
  };

  // src/scripts/ui.ts
  function downloadSvg() {
    const url = URL.createObjectURL(new Blob([exportSvg()], { type: "image/svg+xml" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "bezier-curves.svg";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url));
  }
  async function importFile(file) {
    try {
      const paths = importSvg(await file.text());
      if (paths.length === 0) {
        alert(`No line or B\xE9zier curve found in ${file.name}.`);
        return;
      }
      addPaths(paths);
      fitPaths(paths);
      refresh();
    } catch (error) {
      alert(`Could not import ${file.name}: ${error instanceof Error ? error.message : error}`);
    }
  }
  function fitPaths(paths, always = false) {
    const { width, height } = canvas.getBoundingClientRect();
    fitView(paths.flatMap((path) => path.points()), width, height, always);
  }
  function fitAll() {
    fitPaths(state.paths, true);
    refresh();
  }
  function byId(id) {
    return document.getElementById(id);
  }
  var addButton = byId("addMode");
  var editButton = byId("editMode");
  var continuityPopup = byId("continuityPopup");
  var continuityButtons = [...continuityPopup.querySelectorAll("[data-continuity]")];
  var osculatingCheckbox = byId("checkOsculating");
  var gridCheckbox = byId("checkGrid");
  var curvatureLabel = byId("curvatureCurve");
  var curvatureValue = byId("curvatureValue");
  var blendLambdaSlider = byId("blendLambdaSlider");
  var curveRows = [...document.querySelectorAll(".curve-table [data-method]")].map((row) => ({
    row,
    options: state.display[row.dataset.method],
    checkboxes: [...row.querySelectorAll("input[data-option]")].map((input) => ({
      input,
      option: input.dataset.option
    }))
  }));
  function refresh() {
    canvas.dataset.mode = state.mode;
    canvas.classList.toggle("over-curve", state.mode === "edit" /* EDIT */ && state.hoveredPath !== -1);
    addButton.classList.toggle("btn-selected", state.mode === "add" /* ADD */);
    editButton.classList.toggle("btn-selected", state.mode === "edit" /* EDIT */);
    osculatingCheckbox.checked = state.showOsculatingCircles;
    gridCheckbox.checked = state.showGrid;
    for (const { options, checkboxes } of curveRows) {
      for (const { input, option } of checkboxes) {
        input.checked = options[option];
        if (option !== "show") input.disabled = !options.show;
      }
    }
    blendLambdaSlider.disabled = !state.display["blend" /* BLEND */].show && !state.display["blend-g2" /* BLEND_G2 */].show;
    const selected = selectedCurvature();
    curvatureLabel.textContent = selected ? `Curve ${selected.path + 1}, point ${selected.anchor}${selected.side ? ` (${selected.side})` : ""}` : "Select a main point";
    curvatureValue.textContent = selected ? selected.curvatures.map((k) => k.toFixed(4)).join(" / ") : "\u2013";
    render();
    updateContinuityPopup();
  }
  function selectedJoint() {
    const ref = state.selectedPoint;
    const path = ref && state.paths[ref.path];
    return state.mode === "edit" /* EDIT */ && path && isJoint(path, ref.index) ? ref : null;
  }
  function updateContinuityPopup() {
    const joint = selectedJoint();
    const point = joint && state.paths[joint.path].points()[joint.index].scale(state.zoom).add(state.pan);
    const rect = canvas.getBoundingClientRect();
    const isVisible = point && point.x >= 0 && point.x <= rect.width && point.y >= 0 && point.y <= rect.height;
    continuityPopup.hidden = !isVisible;
    if (!joint || !isVisible) return;
    const continuity = jointContinuity(state.paths[joint.path], joint.index);
    for (const button of continuityButtons) {
      button.classList.toggle("btn-selected", button.dataset.continuity === continuity);
    }
    const offset = 14;
    const { offsetWidth: width, offsetHeight: height } = continuityPopup;
    let left = rect.left + point.x + offset;
    let top = rect.top + point.y - offset - height;
    if (left + width > rect.right) left = rect.left + point.x - offset - width;
    if (top < rect.top) top = rect.top + point.y + offset;
    continuityPopup.style.left = `${left}px`;
    continuityPopup.style.top = `${top}px`;
  }
  function setMode(mode) {
    state.mode = mode;
    refresh();
  }
  function setupSlider(id, valueId, key, digits) {
    const slider = byId(id);
    const value = byId(valueId);
    slider.value = String(state[key]);
    value.textContent = state[key].toFixed(digits);
    slider.addEventListener("input", () => {
      state[key] = slider.valueAsNumber;
      value.textContent = state[key].toFixed(digits);
      refresh();
    });
  }
  function setupUI() {
    addButton.addEventListener("click", () => setMode("add" /* ADD */));
    editButton.addEventListener("click", () => setMode("edit" /* EDIT */));
    for (const button of continuityButtons) {
      button.addEventListener("click", () => {
        const joint = selectedJoint();
        if (!joint) return;
        setContinuity(state.paths[joint.path], joint.index, button.dataset.continuity);
        refresh();
      });
    }
    for (const { row, options, checkboxes } of curveRows) {
      for (const { input, option } of checkboxes) {
        input.addEventListener("change", () => {
          options[option] = input.checked;
          refresh();
        });
      }
      const show = row.querySelector('input[data-option="show"]');
      row.querySelector("th")?.addEventListener("dblclick", () => {
        if (!show || show.disabled) return;
        for (const other of curveRows) other.options.show = other.options === options;
        refresh();
      });
    }
    setupSlider("scaleSlider", "scaleValue", "curvatureScale", 0);
    setupSlider("normalStepSlider", "normalStepValue", "normalStep", 3);
    setupSlider("blendLambdaSlider", "blendLambdaValue", "blendLambda", 2);
    osculatingCheckbox.addEventListener("change", () => {
      state.showOsculatingCircles = osculatingCheckbox.checked;
      refresh();
    });
    gridCheckbox.addEventListener("change", () => {
      state.showGrid = gridCheckbox.checked;
      refresh();
    });
    byId("newCurveButton").addEventListener("click", () => {
      deselectPath();
      refresh();
    });
    byId("removeLastButton").addEventListener("click", () => {
      removeLast();
      refresh();
    });
    byId("clearButton").addEventListener("click", () => {
      clearAll();
      refresh();
    });
    byId("exportButton").addEventListener("click", downloadSvg);
    byId("fitViewButton").addEventListener("click", fitAll);
    const importInput = byId("importInput");
    byId("importButton").addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", () => {
      const file = importInput.files?.[0];
      importInput.value = "";
      if (file) importFile(file);
    });
    window.addEventListener("resize", () => {
      resizeCanvas();
      refresh();
    });
    resizeCanvas();
    refresh();
  }

  // src/scripts/input.ts
  var hitRadius = 8;
  var drag = null;
  function setDrag(newDrag) {
    drag = newDrag;
    canvas.classList.toggle("dragging", drag !== null);
  }
  function screenPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return new Vec2(event.clientX - rect.left, event.clientY - rect.top);
  }
  function worldPosition(event) {
    return screenPosition(event).sub(state.pan).scale(1 / state.zoom);
  }
  function findNearest(pointsOfPath, cursor) {
    const path = state.paths[state.selectedPath];
    if (!path) return null;
    let nearest = null;
    let minDistance = hitRadius / state.zoom;
    pointsOfPath(path).forEach((point, i) => {
      const distance = point.distanceTo(cursor);
      if (distance <= minDistance) {
        minDistance = distance;
        nearest = { path: state.selectedPath, index: i };
      }
    });
    return nearest;
  }
  function findPath(cursor) {
    const methods = Object.values(CurvatureMethod).filter((method) => state.display[method].show);
    let nearest = -1;
    let minDistance = hitRadius / state.zoom;
    state.paths.forEach((path, p) => {
      for (const piece of path.curves.flatMap((curve) => methods.flatMap((method) => displayCurves(curve, method)))) {
        const distance = piece.distanceTo(cursor);
        if (distance <= minDistance) {
          minDistance = distance;
          nearest = p;
        }
      }
    });
    return nearest;
  }
  function updateHover(cursor) {
    state.hoveredPoint = findNearest((path) => path.points(), cursor);
    state.hoveredHandle = state.hoveredPoint ? null : findNearest((path) => getHandles(path).map(handlePosition), cursor);
    const isOverHandle = state.hoveredPoint || state.hoveredHandle;
    state.hoveredPath = state.mode === "edit" /* EDIT */ && !isOverHandle ? findPath(cursor) : -1;
  }
  function addPointAt(cursor) {
    const { x, y } = pointAt(state.hoveredPoint) ?? cursor;
    state.hoveredPoint = addPoint(new Vec2(x, y));
  }
  function grab(cursor) {
    state.selectedPoint = state.hoveredPoint;
    state.selectedHandle = state.hoveredHandle;
    const point = pointAt(state.selectedPoint);
    if (state.selectedPoint && point) {
      setDrag({ kind: "point", ref: state.selectedPoint, offset: cursor.sub(point) });
    } else if (state.selectedHandle) {
      setDrag({ kind: "handle", ref: state.selectedHandle });
    } else if (state.hoveredPath !== -1) {
      selectPath(state.hoveredPath);
      updateHover(cursor);
    } else {
      deselectPath();
    }
  }
  function onMouseDown(event) {
    const isLeft = event.button === 0;
    const isPan = event.button === 1 || event.button === 2 || isLeft && event.altKey;
    if (isPan) {
      setDrag({ kind: "pan", from: screenPosition(event) });
    } else if (isLeft && state.mode === "add" /* ADD */) {
      addPointAt(worldPosition(event));
    } else if (isLeft) {
      grab(worldPosition(event));
    }
    refresh();
  }
  function onMouseMove(event) {
    const cursor = worldPosition(event);
    switch (drag?.kind) {
      case "pan": {
        const position = screenPosition(event);
        state.pan = state.pan.add(position.sub(drag.from));
        drag.from = position;
        break;
      }
      case "point":
        movePoint(state.paths[drag.ref.path], drag.ref.index, cursor.sub(drag.offset));
        break;
      case "handle":
        dragHandle(getHandles(state.paths[drag.ref.path])[drag.ref.index], cursor);
        break;
      default:
        updateHover(cursor);
    }
    refresh();
  }
  function stopDrag() {
    setDrag(null);
    refresh();
  }
  function onWheel(event) {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.1 : 0.9;
    const zoom = Math.min(Math.max(state.zoom * factor, minZoom), maxZoom);
    const position = screenPosition(event);
    state.pan = position.sub(position.sub(state.pan).scale(zoom / state.zoom));
    state.zoom = zoom;
    if (!drag) updateHover(worldPosition(event));
    refresh();
  }
  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.code) {
      case "KeyA":
        setMode("add" /* ADD */);
        break;
      case "KeyE":
      case "KeyM":
        setMode("edit" /* EDIT */);
        break;
      case "KeyN":
        if (drag) return;
        deselectPath();
        refresh();
        break;
      case "KeyD":
        if (drag) return;
        removeLast();
        refresh();
        break;
      case "KeyR":
        resetView();
        refresh();
        break;
      case "KeyF":
        fitAll();
        break;
      case "KeyO":
        state.showOsculatingCircles = !state.showOsculatingCircles;
        refresh();
        break;
      case "KeyG":
        state.showGrid = !state.showGrid;
        refresh();
        break;
    }
  }
  function setupInput() {
    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("mousemove", onMouseMove);
    canvas.addEventListener("mouseup", stopDrag);
    canvas.addEventListener("mouseleave", stopDrag);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    window.addEventListener("keydown", onKeyDown);
  }

  // src/scripts/main.ts
  setupUI();
  setupInput();
})();
