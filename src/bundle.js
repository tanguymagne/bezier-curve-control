(() => {
  // src/scripts/vec2.js
  var Vec2 = class _Vec2 {
    x;
    y;
    constructor(x, y) {
      this.x = x;
      this.y = y;
    }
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
    moveTo(target) {
      this.x = target.x;
      this.y = target.y;
    }
  };

  // src/scripts/state.js
  var Mode;
  (function(Mode2) {
    Mode2["ADD"] = "add";
    Mode2["EDIT"] = "edit";
  })(Mode || (Mode = {}));
  var Continuity;
  (function(Continuity2) {
    Continuity2["NONE"] = "none";
    Continuity2["G1"] = "G1";
    Continuity2["C1"] = "C1";
  })(Continuity || (Continuity = {}));
  var CurvatureMethod;
  (function(CurvatureMethod2) {
    CurvatureMethod2["ORIGINAL"] = "original";
    CurvatureMethod2["C2_2SPLIT"] = "c2-split2";
    CurvatureMethod2["G2_2SPLIT"] = "g2-split2";
    CurvatureMethod2["C2_3SPLIT"] = "c2-split3";
  })(CurvatureMethod || (CurvatureMethod = {}));
  function displayOptions(show) {
    return { show, showComb: false, showSplits: false };
  }
  var state = {
    mode: Mode.ADD,
    continuity: Continuity.NONE,
    // Consecutive curves share their joint: curves[i].d === curves[i + 1].a
    curves: [],
    // Points added since the last complete curve
    pendingPoints: [],
    // Indices into getAllPoints() and getAnchors(), -1 for none
    selectedPoint: -1,
    hoveredPoint: -1,
    selectedHandle: -1,
    hoveredHandle: -1,
    display: {
      [CurvatureMethod.ORIGINAL]: displayOptions(true),
      [CurvatureMethod.C2_2SPLIT]: displayOptions(false),
      [CurvatureMethod.G2_2SPLIT]: displayOptions(true),
      [CurvatureMethod.C2_3SPLIT]: displayOptions(false)
    },
    showOsculatingCircles: false,
    stepSize: 5e-3,
    // sampling step of the curvature comb
    curvatureScale: 1e4,
    // length of the comb for a unit curvature
    zoom: 1,
    pan: new Vec2(0, 0)
  };
  function getAllPoints() {
    const points = state.curves.flatMap(({ a, b, c, d }, i) => i === 0 ? [a, b, c, d] : [b, c, d]);
    return points.concat(state.pendingPoints);
  }
  function isClosed() {
    const n = state.curves.length;
    return n >= 2 && state.curves[0].a.distanceTo(state.curves[n - 1].d) < 1e-5;
  }
  function clearSelection() {
    state.selectedPoint = -1;
    state.hoveredPoint = -1;
    state.selectedHandle = -1;
    state.hoveredHandle = -1;
  }
  function resetView() {
    state.zoom = 1;
    state.pan = new Vec2(0, 0);
  }

  // src/scripts/bezierCurve.js
  var BezierCurve = class {
    a;
    b;
    c;
    d;
    // Curvature imposed by the user at a (t = 0) and d (t = 1); null keeps the natural one.
    curvatureStart = null;
    curvatureEnd = null;
    constructor(a, b, c, d) {
      this.a = a;
      this.b = b;
      this.c = c;
      this.d = d;
    }
    evaluate(t) {
      const s = 1 - t;
      return Vec2.combine([s * s * s, this.a], [3 * s * s * t, this.b], [3 * s * t * t, this.c], [t * t * t, this.d]);
    }
    firstDerivative(t) {
      const s = 1 - t;
      return Vec2.combine([3 * s * s, this.b.sub(this.a)], [6 * s * t, this.c.sub(this.b)], [3 * t * t, this.d.sub(this.c)]);
    }
    secondDerivative(t) {
      return Vec2.combine([6 * (1 - t), Vec2.combine([1, this.c], [-2, this.b], [1, this.a])], [6 * t, Vec2.combine([1, this.d], [-2, this.c], [1, this.b])]);
    }
    tangent(t) {
      const derivative = this.firstDerivative(t);
      if (derivative.norm() === 0) {
        if (t === 0)
          return this.tangent(1e-4);
        if (t === 1)
          return this.tangent(0.9999);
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
    // Curvature wanted at an end point: the imposed one if any, else the natural one.
    targetCurvature(t) {
      const imposed = t === 0 ? this.curvatureStart : this.curvatureEnd;
      return imposed ?? this.curvature(t);
    }
  };

  // src/scripts/splits.js
  function displayCurves(curve, method) {
    if (curve.curvatureStart === null && curve.curvatureEnd === null)
      return [curve];
    switch (method) {
      case CurvatureMethod.C2_3SPLIT:
        return splitInThree(curve);
      case CurvatureMethod.G2_2SPLIT:
        return splitInTwo(curve) ?? [curve];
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
    if (norm2 <= 1e-18 * scale || scale === 0)
      return null;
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
  function curvatureShift(tangent, curvature) {
    return tangent.perp().scale(1.5 * curvature * tangent.norm());
  }

  // src/scripts/anchors.js
  function getAnchors() {
    const { curves } = state;
    if (curves.length === 0)
      return [];
    const anchors = curves.map((curve, j) => {
      const before = j > 0 ? curves[j - 1] : isClosed() ? curves.at(-1) : void 0;
      return before ? anchorAtEnd(before, curve) : {
        point: curve.a,
        normal: curve.normal(0),
        curvature: curve.targetCurvature(0),
        after: curve
      };
    });
    if (!isClosed()) {
      anchors.push(anchorAtEnd(curves[curves.length - 1]));
    }
    return anchors;
  }
  function anchorAtEnd(before, after) {
    return {
      point: before.d,
      normal: before.normal(1),
      curvature: before.targetCurvature(1),
      before,
      after
    };
  }
  function handlePosition(anchor) {
    return anchor.point.add(anchor.normal.scale(-anchor.curvature * state.curvatureScale));
  }
  function dragHandle(anchor, cursor) {
    const curvature = -cursor.sub(anchor.point).dot(anchor.normal) / state.curvatureScale;
    if (anchor.before)
      anchor.before.curvatureEnd = curvature;
    if (anchor.after)
      anchor.after.curvatureStart = curvature;
  }
  function selectedAnchorIndex() {
    if (state.selectedHandle !== -1)
      return state.selectedHandle;
    const k = state.selectedPoint;
    const last = 3 * state.curves.length;
    if (last === 0 || k < 0 || k > last || k % 3 !== 0)
      return -1;
    return isClosed() && k === last ? 0 : k / 3;
  }

  // src/scripts/theme.js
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

  // src/scripts/render.js
  var canvas = document.getElementById("mainCanvas");
  var ctx = canvas.getContext("2d");
  var gridStep = 20;
  var gridMajorEvery = 5;
  var maxOsculatingRadius = 1e5;
  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }
  function render() {
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = theme.background;
    ctx.fillRect(0, 0, width, height);
    renderGrid(width, height);
    ctx.save();
    ctx.translate(state.pan.x, state.pan.y);
    ctx.scale(state.zoom, state.zoom);
    ctx.lineJoin = "round";
    if (state.showOsculatingCircles)
      renderOsculatingCircles();
    for (const method of Object.values(CurvatureMethod)) {
      const options = state.display[method];
      if (!options.show)
        continue;
      renderCurves(method);
      if (options.showComb)
        renderCombs(method);
      if (options.showSplits)
        renderSplits(method);
    }
    renderTangents();
    renderCurvatureHandles();
    renderPoints();
    ctx.restore();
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
  function renderGrid(width, height) {
    let step = gridStep * state.zoom;
    while (step < 10)
      step *= gridMajorEvery;
    while (step >= 10 * gridMajorEvery)
      step /= gridMajorEvery;
    ctx.lineWidth = 1;
    for (const major of [false, true]) {
      ctx.strokeStyle = major ? theme.gridMajor : theme.gridMinor;
      ctx.beginPath();
      for (const x of gridLines(state.pan.x, step, width, major)) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (const y of gridLines(state.pan.y, step, height, major)) {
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
  function renderCurves(method) {
    if (method === CurvatureMethod.ORIGINAL) {
      setStroke(curveColor(method), 1.5, [6, 4]);
    } else {
      setStroke(curveColor(method), 2.5);
    }
    for (const { a, b, c, d } of state.curves.flatMap((curve) => displayCurves(curve, method))) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.bezierCurveTo(b.x, b.y, c.x, c.y, d.x, d.y);
      ctx.stroke();
    }
  }
  function renderCombs(method) {
    for (const curve of state.curves) {
      const pieces = displayCurves(curve, method);
      const steps = Math.max(1, Math.round(1 / (state.stepSize * pieces.length)));
      const envelope = [];
      setStroke(curveColor(method, 0.3), 1);
      for (const piece of pieces) {
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const point = piece.evaluate(t);
          const tip = point.add(piece.normal(t).scale(-piece.curvature(t) * state.curvatureScale));
          strokePolyline(point, tip);
          envelope.push(tip);
        }
      }
      setStroke(curveColor(method, 0.7), 1.5);
      strokePolyline(...envelope);
    }
  }
  function renderSplits(method) {
    const color = curveColor(method, 0.6);
    setStroke(color, 1, [3, 3]);
    for (const curve of state.curves) {
      const pieces = displayCurves(curve, method);
      if (pieces.length === 1)
        continue;
      for (const { a, b, c, d } of pieces) {
        strokePolyline(a, b);
        strokePolyline(c, d);
        for (const p of [a, b, c, d])
          fillDisc(p, 3, color);
      }
    }
  }
  function renderTangents() {
    setStroke(theme.tangent, 1);
    for (const { a, b, c, d } of state.curves) {
      strokePolyline(a, b);
      strokePolyline(c, d);
    }
    const last = state.curves.at(-1);
    const [start, handle] = last ? [last.d, ...state.pendingPoints] : state.pendingPoints;
    if (handle)
      strokePolyline(start, handle);
  }
  function renderCurvatureHandles() {
    getAnchors().forEach((anchor, j) => {
      const { x, y } = handlePosition(anchor);
      const isSelected = j === state.selectedHandle;
      const isActive = isSelected || j === state.hoveredHandle;
      setStroke(theme.handle, 1, [4, 4]);
      strokePolyline(anchor.point, new Vec2(x, y));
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
    const points = getAllPoints();
    points.forEach((p, i) => {
      if (i % 3 === 0) {
        fillDisc(p, 4, theme.point);
      } else {
        fillDisc(p, 4, theme.background);
        setStroke(theme.tangent, 1.5);
        strokeCircle(p, px(4));
      }
    });
    const selected = points[state.selectedPoint];
    if (selected) {
      fillDisc(selected, 6, theme.point);
      setStroke(theme.point, 1.5);
      strokeCircle(selected, px(10));
    }
    const hovered = points[state.hoveredPoint];
    if (hovered && hovered !== selected) {
      fillDisc(hovered, 6, theme.point);
    }
  }
  function renderOsculatingCircles() {
    setStroke(theme.osculating, 1);
    for (const curve of state.curves) {
      renderOsculatingCircle(curve, 0);
      renderOsculatingCircle(curve, 1);
    }
  }
  function renderOsculatingCircle(curve, t) {
    const radius = 1 / curve.targetCurvature(t);
    if (Math.abs(radius) > maxOsculatingRadius)
      return;
    const center = curve.evaluate(t).add(curve.normal(t).scale(radius));
    strokeCircle(center, Math.abs(radius));
    fillDisc(center, 2, theme.osculating);
  }

  // src/scripts/continuity.js
  function ensureContinuity() {
    if (state.continuity === Continuity.NONE)
      return;
    const { curves } = state;
    for (let i = 0; i < curves.length; i++) {
      const isLast = i === curves.length - 1;
      if (isLast && !isClosed())
        continue;
      const joint = curves[i].d;
      const before = curves[i].c;
      const after = curves[isLast ? 0 : i + 1].b;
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
  function alignOppositeHandle(k) {
    if (state.continuity === Continuity.NONE)
      return;
    const last = 3 * state.curves.length;
    if (k > last)
      return;
    const jointIndex = k % 3 === 1 ? k - 1 : k + 1;
    let oppositeIndex = 2 * jointIndex - k;
    if (isClosed()) {
      oppositeIndex = (oppositeIndex + last) % last;
    } else if (oppositeIndex < 0 || oppositeIndex > last) {
      return;
    }
    const points = getAllPoints();
    const joint = points[jointIndex];
    const opposite = points[oppositeIndex];
    const direction = joint.sub(points[k]);
    if (state.continuity === Continuity.C1) {
      opposite.moveTo(joint.add(direction));
    } else if (direction.norm() > 1e-6) {
      const length = joint.distanceTo(opposite);
      opposite.moveTo(joint.add(direction.normalize().scale(length > 1e-4 ? length : direction.norm())));
    }
  }

  // src/scripts/editing.js
  function addPoint(point) {
    state.pendingPoints.push(point);
    const previous = state.curves.at(-1);
    const points = previous ? [previous.d, ...state.pendingPoints] : state.pendingPoints;
    if (points.length === 4) {
      const [a, b, c, d] = points;
      state.curves.push(new BezierCurve(a, b, c, d));
      state.pendingPoints = [];
      ensureContinuity();
    }
  }
  function movePoint(k, target) {
    const points = getAllPoints();
    const last = 3 * state.curves.length;
    const isMainPoint = last > 0 && k <= last && k % 3 === 0;
    if (!isMainPoint) {
      points[k].moveTo(target);
      alignOppositeHandle(k);
      return;
    }
    const shift = target.sub(points[k]);
    const isSharedEnd = isClosed() && (k === 0 || k === last);
    for (const anchor of isSharedEnd ? [0, last] : [k]) {
      points[anchor].moveTo(target);
      for (const handle of [anchor - 1, anchor + 1]) {
        if (handle >= 0 && handle <= last) {
          points[handle].moveTo(points[handle].add(shift));
        }
      }
    }
  }
  function removeLast() {
    if (state.pendingPoints.length > 0) {
      state.pendingPoints.pop();
    } else {
      state.curves.pop();
    }
    clearSelection();
  }
  function clearAll() {
    state.pendingPoints = [];
    state.curves = [];
    clearSelection();
    resetView();
  }

  // src/scripts/ui.js
  function byId(id) {
    return document.getElementById(id);
  }
  var addButton = byId("addMode");
  var editButton = byId("editMode");
  var c1Button = byId("computeC1");
  var g1Button = byId("computeG1");
  var osculatingCheckbox = byId("checkOsculating");
  var curvatureLabel = byId("curvatureCurve");
  var curvatureValue = byId("curvatureValue");
  var curveRows = [...document.querySelectorAll(".curve-table [data-method]")].map((row) => ({
    options: state.display[row.dataset.method],
    checkboxes: [...row.querySelectorAll("input[data-option]")].map((input) => ({
      input,
      option: input.dataset.option
    }))
  }));
  function refresh() {
    canvas.dataset.mode = state.mode;
    addButton.classList.toggle("btn-selected", state.mode === Mode.ADD);
    editButton.classList.toggle("btn-selected", state.mode === Mode.EDIT);
    c1Button.classList.toggle("btn-selected", state.continuity === Continuity.C1);
    g1Button.classList.toggle("btn-selected", state.continuity === Continuity.G1);
    osculatingCheckbox.checked = state.showOsculatingCircles;
    for (const { options, checkboxes } of curveRows) {
      for (const { input, option } of checkboxes) {
        input.checked = options[option];
        if (option !== "show")
          input.disabled = !options.show;
      }
    }
    const j = selectedAnchorIndex();
    curvatureLabel.textContent = j === -1 ? "Select a main point" : `At point ${j}`;
    curvatureValue.textContent = j === -1 ? "\u2013" : getAnchors()[j].curvature.toFixed(4);
    render();
  }
  function setMode(mode) {
    state.mode = mode;
    refresh();
  }
  function toggleContinuity(continuity) {
    state.continuity = state.continuity === continuity ? Continuity.NONE : continuity;
    ensureContinuity();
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
    addButton.addEventListener("click", () => setMode(Mode.ADD));
    editButton.addEventListener("click", () => setMode(Mode.EDIT));
    c1Button.addEventListener("click", () => toggleContinuity(Continuity.C1));
    g1Button.addEventListener("click", () => toggleContinuity(Continuity.G1));
    for (const { options, checkboxes } of curveRows) {
      for (const { input, option } of checkboxes) {
        input.addEventListener("change", () => {
          options[option] = input.checked;
          refresh();
        });
      }
    }
    setupSlider("scaleSlider", "scaleValue", "curvatureScale", 0);
    setupSlider("stepSizeSlider", "stepSizeValue", "stepSize", 4);
    osculatingCheckbox.addEventListener("change", () => {
      state.showOsculatingCircles = osculatingCheckbox.checked;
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
    window.addEventListener("resize", () => {
      resizeCanvas();
      render();
    });
    resizeCanvas();
    refresh();
  }

  // src/scripts/input.js
  var hitRadius = 8;
  var minZoom = 0.05;
  var maxZoom = 30;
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
  function findNearest(points, cursor) {
    let nearest = -1;
    let minDistance = hitRadius / state.zoom;
    points.forEach((point, i) => {
      const distance = point.distanceTo(cursor);
      if (distance <= minDistance) {
        minDistance = distance;
        nearest = i;
      }
    });
    return nearest;
  }
  function updateHover(cursor) {
    state.hoveredPoint = findNearest(getAllPoints(), cursor);
    state.hoveredHandle = state.hoveredPoint === -1 ? findNearest(getAnchors().map(handlePosition), cursor) : -1;
  }
  function addPointAt(cursor) {
    const { x, y } = getAllPoints()[state.hoveredPoint] ?? cursor;
    addPoint(new Vec2(x, y));
    state.hoveredPoint = getAllPoints().length - 1;
  }
  function grab(cursor) {
    state.selectedPoint = state.hoveredPoint;
    state.selectedHandle = state.hoveredHandle;
    if (state.selectedPoint !== -1) {
      const offset = cursor.sub(getAllPoints()[state.selectedPoint]);
      setDrag({ kind: "point", index: state.selectedPoint, offset });
    } else if (state.selectedHandle !== -1) {
      setDrag({ kind: "handle", index: state.selectedHandle });
    }
  }
  function onMouseDown(event) {
    const isLeft = event.button === 0;
    const isPan = event.button === 1 || event.button === 2 || isLeft && event.altKey;
    if (isPan) {
      setDrag({ kind: "pan", from: screenPosition(event) });
    } else if (isLeft && state.mode === Mode.ADD) {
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
        movePoint(drag.index, cursor.sub(drag.offset));
        break;
      case "handle":
        dragHandle(getAnchors()[drag.index], cursor);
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
    if (!drag)
      updateHover(worldPosition(event));
    refresh();
  }
  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey)
      return;
    switch (event.code) {
      case "KeyA":
        setMode(Mode.ADD);
        break;
      case "KeyE":
      case "KeyM":
        setMode(Mode.EDIT);
        break;
      case "KeyD":
        if (drag)
          return;
        removeLast();
        refresh();
        break;
      case "KeyR":
        resetView();
        refresh();
        break;
      case "KeyO":
        state.showOsculatingCircles = !state.showOsculatingCircles;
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

  // src/scripts/main.js
  setupUI();
  setupInput();
})();
