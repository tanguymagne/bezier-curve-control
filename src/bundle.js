(() => {
  // src/scripts/point.js
  var Point = class _Point {
    x = 0;
    y = 0;
    constructor(x, y) {
      this.x = x;
      this.y = y;
    }
    static add(first, second) {
      return new _Point(first.x + second.x, first.y + second.y);
    }
    static add4(first, second, third, fourth) {
      return new _Point(first.x + second.x + third.x + fourth.x, first.y + second.y + third.y + fourth.y);
    }
    static multiply(point, factor) {
      return new _Point(point.x * factor, point.y * factor);
    }
    static addVector(point, vector) {
      return new _Point(point.x + vector.x, point.y + vector.y);
    }
  };

  // src/scripts/vector.js
  var Vector = class _Vector {
    x;
    y;
    constructor(a, b) {
      if (typeof a === "number" && typeof b === "number") {
        this.x = a;
        this.y = b;
      } else {
        const head = a;
        const tail = b;
        this.x = head.x - tail.x;
        this.y = head.y - tail.y;
      }
    }
    scale(factor) {
      this.x = this.x * factor;
      this.y = this.y * factor;
      return this;
    }
    norm() {
      return Math.sqrt(this.x * this.x + this.y * this.y);
    }
    normalize() {
      const norm = this.norm();
      if (norm > 0) {
        this.x = this.x / norm;
        this.y = this.y / norm;
      }
      return this;
    }
    static add(first, second) {
      return new _Vector(first.x + second.x, first.y + second.y);
    }
    static add3(first, second, third) {
      return new _Vector(first.x + second.x + third.x, first.y + second.y + third.y);
    }
    static scale(vector, factor) {
      return new _Vector(vector.x * factor, vector.y * factor);
    }
    static cross(first, second) {
      return first.x * second.y - first.y * second.x;
    }
    static dot(first, second) {
      return first.x * second.x + first.y * second.y;
    }
    static perp(vect) {
      return new _Vector(-vect.y, vect.x);
    }
  };

  // src/scripts/bezierCurve.js
  var BezierCurve = class {
    a;
    b;
    c;
    d;
    v0;
    v1;
    v2;
    a0;
    a1;
    curvatureEnd = null;
    // target curvature at t=1 (d)
    curvatureStart = null;
    // target curvature at t=0 (a)
    constructor(a, b, c, d) {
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
    evaluate(t) {
      if (t < 0 || t > 1)
        console.log(`ERROR. t=${t} for evaluating`);
      const w0 = Point.multiply(this.a, (1 - t) * (1 - t) * (1 - t));
      const w1 = Point.multiply(this.b, 3 * (1 - t) * (1 - t) * t);
      const w2 = Point.multiply(this.c, 3 * (1 - t) * t * t);
      const w3 = Point.multiply(this.d, t * t * t);
      return Point.add4(w0, w1, w2, w3);
    }
    firstDerivative(t) {
      const w0 = Vector.scale(this.v0, 3 * (1 - t) * (1 - t));
      const w1 = Vector.scale(this.v1, 6 * (1 - t) * t);
      const w2 = Vector.scale(this.v2, 3 * t * t);
      return Vector.add3(w0, w1, w2);
    }
    tangent(t) {
      if (t < 0 || t > 1)
        console.log(`ERROR. t=${t} for normal`);
      const tang = this.firstDerivative(t);
      if (tang.norm() === 0) {
        if (t === 0)
          return this.tangent(1e-4);
        if (t === 1)
          return this.tangent(0.9999);
      }
      return tang.normalize();
    }
    normal(t) {
      const tangent = this.tangent(t);
      return new Vector(-tangent.y, tangent.x);
    }
    secondDerivative(t) {
      const first = Vector.scale(this.a0, 6 * (1 - t));
      const second = Vector.scale(this.a1, 6 * t);
      return Vector.add(first, second);
    }
    curvatureRadius(t) {
      const d1 = this.firstDerivative(t);
      const d2 = this.secondDerivative(t);
      const numerator = Math.pow(d1.norm(), 3);
      const denominator = Vector.cross(d1, d2);
      if (denominator === 0)
        return Infinity;
      return numerator / denominator;
    }
    curvature(t) {
      const d1 = this.firstDerivative(t);
      const d2 = this.secondDerivative(t);
      const numerator = Vector.cross(d1, d2);
      const denominator = Math.pow(d1.norm(), 3);
      if (denominator === 0)
        return 0;
      return numerator / denominator;
    }
  };

  // src/scripts/geometricFunctions.js
  var GeometricFunctions = class {
    static squaredDistance(first, second) {
      return Math.pow(first.x - second.x, 2) + Math.pow(first.y - second.y, 2);
    }
    static distance(first, second) {
      return Math.sqrt(this.squaredDistance(first, second));
    }
  };
  function linearCombination(...terms) {
    let x = 0, y = 0;
    for (const [w, p] of terms) {
      x += w * p.x;
      y += w * p.y;
    }
    return new Point(x, y);
  }

  // src/scripts/splits.js
  function computeTangent(curve, kappaStart, kappaEnd) {
    const lambda = state.lambda;
    const oneLambda = 1 - lambda;
    const { a, b, c, d } = curve;
    let r1 = linearCombination([lambda * lambda, b], [2 * oneLambda * lambda, c], [oneLambda * oneLambda, d]);
    let p2 = linearCombination([oneLambda * oneLambda, a], [2 * oneLambda * lambda, b], [lambda * lambda, c]);
    if (kappaEnd !== null) {
      const u = new Vector(d, c);
      let bStar;
      const v = Vector.scale(new Vector(b, a), 3);
      const w = Vector.add(new Vector(d, c), new Vector(a, c));
      const den = Vector.cross(u, v);
      if (Math.abs(den) > 1e-9 * u.norm() * v.norm()) {
        const K = kappaEnd * Math.pow(Vector.scale(u, 3).norm(), 3) / 18;
        bStar = Point.addVector(a, Vector.scale(v, (K - Vector.cross(u, w)) / den));
        r1 = linearCombination([lambda * lambda, bStar], [2 * oneLambda * lambda, c], [oneLambda * oneLambda, d]);
      }
    }
    if (kappaStart !== null) {
      const u = new Vector(b, a);
      let cStar;
      const v = Vector.scale(new Vector(c, d), 3);
      const w = Vector.add(new Vector(d, b), new Vector(a, b));
      const den = Vector.cross(u, v);
      if (Math.abs(den) > 1e-9 * u.norm() * v.norm()) {
        const K = kappaStart * Math.pow(Vector.scale(u, 3).norm(), 3) / 18;
        cStar = Point.addVector(d, Vector.scale(v, (K - Vector.cross(u, w)) / den));
        p2 = linearCombination([oneLambda * oneLambda, a], [2 * oneLambda * lambda, b], [lambda * lambda, cStar]);
      }
    }
    return [r1, p2];
  }
  function computeLeastChange(curve, kappaStart, kappaEnd) {
    const lambda = state.lambda;
    const oneLambda = 1 - lambda;
    const { a, b, c, d } = curve;
    let r1 = linearCombination([lambda * lambda, b], [2 * oneLambda * lambda, c], [oneLambda * oneLambda, d]);
    let p2 = linearCombination([oneLambda * oneLambda, a], [2 * oneLambda * lambda, b], [lambda * lambda, c]);
    const oldEndCurvature = curve.curvature(1);
    const oldStartcurvature = curve.curvature(0);
    if (kappaEnd !== null) {
      const u = new Vector(d, c);
      let bStar;
      const deltaStar = Vector.scale(Vector.perp(u).normalize(), 1.5 * u.norm() * u.norm() * (kappaEnd - oldEndCurvature));
      bStar = Point.addVector(b, deltaStar);
      r1 = linearCombination([lambda * lambda, bStar], [2 * oneLambda * lambda, c], [oneLambda * oneLambda, d]);
    }
    if (kappaStart !== null) {
      const u = new Vector(b, a);
      let cStar;
      const deltaStar = Vector.scale(Vector.perp(u).normalize(), 1.5 * u.norm() * u.norm() * (kappaStart - oldStartcurvature));
      cStar = Point.addVector(c, deltaStar);
      p2 = linearCombination([oneLambda * oneLambda, a], [2 * oneLambda * lambda, b], [lambda * lambda, cStar]);
    }
    return [r1, p2];
  }
  function splitWithCurvatures(curve, kappaStart, kappaEnd, tangentMethod) {
    const { a, b, c, d } = curve;
    const lambda = state.lambda;
    const oneLambda = 1 - lambda;
    const p0 = a;
    const p1 = linearCombination([oneLambda, a], [lambda, b]);
    const r2 = linearCombination([lambda, c], [oneLambda, d]);
    const r3 = d;
    const [r1, p2] = tangentMethod ? computeTangent(curve, kappaStart, kappaEnd) : computeLeastChange(curve, kappaStart, kappaEnd);
    const q0 = linearCombination([7 / 6, p2], [-1 / 3, p1], [1 / 3, r1], [-1 / 6, r2]);
    const q3 = linearCombination([7 / 6, r1], [-1 / 3, r2], [1 / 3, p2], [-1 / 6, p1]);
    const q1 = linearCombination([2, q0], [-1, p2]);
    const q2 = linearCombination([2, q3], [-1, r1]);
    return [
      new BezierCurve(p0, p1, p2, q0),
      new BezierCurve(q0, q1, q2, q3),
      new BezierCurve(q3, r1, r2, r3)
    ];
  }
  var sub = (p, q) => ({ x: p.x - q.x, y: p.y - q.y });
  var add = (p, q) => ({ x: p.x + q.x, y: p.y + q.y });
  var mul = (p, f) => ({ x: p.x * f, y: p.y * f });
  var cross = (p, q) => p.x * q.y - p.y * q.x;
  var dot = (p, q) => p.x * q.x + p.y * q.y;
  var J = (p) => ({ x: -p.y, y: p.x });
  var toPoint = (p) => new Point(p.x, p.y);
  function splitInTwoWithCurvatures(curve, kappaStart, kappaEnd) {
    const { a, b, c, d } = curve;
    const kappaA = kappaStart ?? curve.curvature(0);
    const kappaD = kappaEnd ?? curve.curvature(1);
    const p0 = a;
    const p1 = linearCombination([1 / 2, a], [1 / 2, b]);
    const p2Split = linearCombination([1 / 4, a], [1 / 2, b], [1 / 4, c]);
    const kSplit = linearCombination([1 / 8, a], [3 / 8, b], [3 / 8, c], [1 / 8, d]);
    const r1Split = linearCombination([1 / 4, b], [1 / 2, c], [1 / 4, d]);
    const r2 = linearCombination([1 / 2, c], [1 / 2, d]);
    const r3 = d;
    const u = sub(p1, p0);
    const v = sub(r3, r2);
    const w = sub(r2, p1);
    const Ka = mul(J(u), 1.5 * kappaA * Math.hypot(u.x, u.y));
    const Kd = mul(J(v), 1.5 * kappaD * Math.hypot(v.x, v.y));
    const aR = cross(v, w);
    const aP = cross(u, w);
    const c0 = cross(sub(Ka, Kd), w);
    const norm2 = aP * aP + aR * aR;
    const scale = dot(u, u) * dot(v, v) * dot(w, w);
    if (norm2 <= 1e-18 * scale || scale === 0)
      return null;
    const alpha0 = -aP * c0 / norm2;
    const beta0 = aR * c0 / norm2;
    const p2_0 = add(add(Ka, p1), mul(u, alpha0));
    const r1_0 = add(add(Kd, r2), mul(v, beta0));
    const k_0 = mul(add(p2_0, r1_0), 1 / 2);
    const dP = mul(u, aR);
    const dR = mul(v, aP);
    const dK = mul(add(dP, dR), 1 / 2);
    const den = dot(dP, dP) + dot(dR, dR) + dot(dK, dK);
    const sStar = -(dot(sub(p2_0, p2Split), dP) + dot(sub(r1_0, r1Split), dR) + dot(sub(k_0, kSplit), dK)) / den;
    const p2 = add(p2_0, mul(dP, sStar));
    const r1 = add(r1_0, mul(dR, sStar));
    const k = toPoint(mul(add(p2, r1), 1 / 2));
    return [
      new BezierCurve(p0, p1, toPoint(p2), k),
      new BezierCurve(k, toPoint(r1), r2, r3)
    ];
  }
  function displayCurves(curve, method) {
    if (method === CurvatureMethod.TANGENT || method === CurvatureMethod.LEAST_CHANGE) {
      if (curve.curvatureEnd === null && curve.curvatureStart === null) {
        return [curve];
      }
      return splitWithCurvatures(curve, curve.curvatureStart, curve.curvatureEnd, method === CurvatureMethod.TANGENT);
    } else if (method === CurvatureMethod.G2_2SPLIT) {
      const split = splitInTwoWithCurvatures(curve, curve.curvatureStart, curve.curvatureEnd);
      if (split === null) {
        return [curve];
      }
      return split;
    }
    return [curve];
  }

  // src/scripts/curvatureHandles.js
  function isClosed() {
    const n = state.curves.length;
    return n >= 2 && nextCurveIndex(n - 1) === 0;
  }
  function anchorCount() {
    const n = state.curves.length;
    if (n === 0)
      return 0;
    return isClosed() ? n : n + 1;
  }
  function anchorInfo(j) {
    const n = state.curves.length;
    if (j < 0 || j >= anchorCount())
      return null;
    const left = j >= 1 ? j - 1 : isClosed() ? n - 1 : -1;
    const right = j < n ? j : -1;
    let point;
    let normal;
    let kappa;
    if (left !== -1) {
      point = state.curves[left].d;
      normal = state.curves[left].normal(1);
      if (state.curves[left].curvatureEnd === null) {
        kappa = state.curves[left].curvature(1);
      } else {
        kappa = state.curves[left].curvatureEnd;
      }
    } else {
      point = state.curves[right].a;
      normal = state.curves[right].normal(0);
      if (state.curves[right].curvatureStart === null) {
        kappa = state.curves[right].curvature(0);
      } else {
        kappa = state.curves[right].curvatureStart;
      }
    }
    return { point, normal, kappa, left, right };
  }
  function handlePosition(j) {
    const info = anchorInfo(j);
    if (!info)
      return null;
    return Point.addVector(info.point, Vector.scale(info.normal, -info.kappa * state.curvatureScale));
  }
  function kappaFromCursor(j, cursor) {
    const info = anchorInfo(j);
    if (!info)
      return 0;
    const s = Vector.dot(new Vector(cursor, info.point), info.normal);
    return -s / state.curvatureScale;
  }
  function setAnchorCurvature(j, kappa) {
    const info = anchorInfo(j);
    if (!info)
      return;
    if (info.left !== -1)
      state.curves[info.left].curvatureEnd = kappa;
    if (info.right !== -1)
      state.curves[info.right].curvatureStart = kappa;
  }
  function findCurvatureHandle(cursor, radiusSq) {
    let best = -1;
    let bestDist = Infinity;
    for (let j = 0; j < anchorCount(); j++) {
      const h = handlePosition(j);
      if (!h)
        continue;
      const d = (h.x - cursor.x) ** 2 + (h.y - cursor.y) ** 2;
      if (d <= radiusSq && d < bestDist) {
        bestDist = d;
        best = j;
      }
    }
    return best;
  }

  // src/scripts/render.js
  var canvas = document.getElementById("mainCanvas");
  var ctx = canvas.getContext("2d");
  var pointRadius = 3;
  var pointRadiusSquares = pointRadius * pointRadius;
  var selectedPointRadius = 6;
  var twoPI = 2 * Math.PI;
  var pointColor = "black";
  var intermediatePointColor = "darkgrey";
  var pointSelectedColor = "blue";
  var lineWidth = 2;
  function drawPointCircle(p, color, radius = pointRadius) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius / state.zoom, 0, twoPI);
    ctx.fill();
  }
  function renderPoints() {
    for (let i = 0; i < state.curves.length; i++) {
      const curve = state.curves[i];
      if (i === 0) {
        drawPointCircle(curve.a, pointColor);
      }
      drawPointCircle(curve.b, intermediatePointColor);
      drawPointCircle(curve.c, intermediatePointColor);
      drawPointCircle(curve.d, pointColor);
    }
    for (let i = 0; i < state.points.length; i++) {
      const point = state.points[i];
      const isStart = state.curves.length === 0 && i === 0;
      drawPointCircle(point, isStart ? pointColor : intermediatePointColor);
    }
    const allPts = getAllPoints();
    if (state.selectedPoint >= 0 && state.selectedPoint < allPts.length) {
      drawPointCircle(allPts[state.selectedPoint], pointSelectedColor, selectedPointRadius);
    }
    if (state.hoveredPoint >= 0 && state.hoveredPoint < allPts.length && state.hoveredPoint !== state.selectedPoint) {
      drawPointCircle(allPts[state.hoveredPoint], pointColor, selectedPointRadius);
    }
  }
  function renderLines() {
    ctx.lineWidth = lineWidth / state.zoom;
    for (const opts of Object.values(state.displayState)) {
      if (!opts.show)
        continue;
      for (const [i, curve] of state.curves.entries()) {
        ctx.save();
        if (opts.name === CurvatureMethod.ORIGINAL) {
          ctx.setLineDash([6 / state.zoom, 4 / state.zoom]);
          ctx.lineWidth = 1.5 / state.zoom;
        }
        ctx.strokeStyle = getColor(opts.name, false);
        for (const piece of displayCurves(curve, opts.name)) {
          ctx.beginPath();
          ctx.moveTo(piece.a.x, piece.a.y);
          ctx.bezierCurveTo(piece.b.x, piece.b.y, piece.c.x, piece.c.y, piece.d.x, piece.d.y);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (opts.showCurvature) {
        renderCurvature(opts.name, getColor(opts.name, true));
      }
      if (opts.showSplit) {
        renderSplitControlPoints(opts.name);
      }
    }
  }
  function drawSegment(first, second) {
    ctx.beginPath();
    ctx.moveTo(first.x, first.y);
    ctx.lineTo(second.x, second.y);
    ctx.stroke();
  }
  function renderCurvature(method, strokeColor) {
    ctx.save();
    const curvesSizs = state.curves.length;
    for (let i = 0; i < curvesSizs; i++) {
      const pieces = displayCurves(state.curves[i], method);
      const pieceStep = state.stepSize * pieces.length;
      const outerPoints = [];
      ctx.strokeStyle = "grey";
      ctx.lineWidth = 1 / state.zoom;
      const n = Math.max(1, Math.round(1 / pieceStep));
      for (const curve of pieces) {
        for (let j = 0; j <= n; j++) {
          const exactT = j / n;
          const point = curve.evaluate(exactT);
          const normal = curve.normal(exactT);
          const k = curve.curvature(exactT);
          const outerPoint = Point.addVector(point, normal.scale(state.curvatureScale * -k));
          outerPoints.push(outerPoint);
          drawSegment(point, outerPoint);
        }
      }
      if (outerPoints.length > 0) {
        ctx.beginPath();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2 / state.zoom;
        ctx.moveTo(outerPoints[0].x, outerPoints[0].y);
        for (let j = 1; j < outerPoints.length; j++) {
          ctx.lineTo(outerPoints[j].x, outerPoints[j].y);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function renderSplitControlPoints(method) {
    for (const curve of state.curves) {
      if (curve.curvatureStart === null && curve.curvatureEnd === null)
        continue;
      const pieces = displayCurves(curve, method);
      if (pieces.length < 2)
        continue;
      pieces.forEach((piece, i) => {
        const color = getColor(method, true);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1 / state.zoom;
        ctx.setLineDash([3 / state.zoom, 3 / state.zoom]);
        ctx.beginPath();
        ctx.moveTo(piece.a.x, piece.a.y);
        ctx.lineTo(piece.b.x, piece.b.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(piece.c.x, piece.c.y);
        ctx.lineTo(piece.d.x, piece.d.y);
        ctx.stroke();
        ctx.restore();
        for (const p of [piece.a, piece.b, piece.c, piece.d]) {
          drawPointCircle(p, color);
        }
      });
    }
  }
  var curvatureHandleColor = "green";
  var selectedCurvatureHandleColor = "darkgreen";
  var curvatureHandleSize = 4;
  function renderCurvatureHandles() {
    for (let j = 0; j < anchorCount(); j++) {
      const info = anchorInfo(j);
      const h = handlePosition(j);
      if (!info || !h)
        continue;
      ctx.save();
      ctx.strokeStyle = curvatureHandleColor;
      ctx.lineWidth = 1 / state.zoom;
      ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
      drawSegment(info.point, h);
      ctx.restore();
      const isSelected = j === state.selectedCurvatureHandle;
      const isBig = isSelected || j === state.hoveredCurvatureHandle;
      const size = (isBig ? 2 * curvatureHandleSize : curvatureHandleSize) / state.zoom;
      ctx.fillStyle = isSelected ? selectedCurvatureHandleColor : curvatureHandleColor;
      ctx.fillRect(h.x - size, h.y - size, 2 * size, 2 * size);
    }
  }
  var osculatingCircleColor = "purple";
  var maxOsculatingRadius = 1e5;
  function drawOsculatingCircle(piece, t) {
    let k;
    if (t === 0 && piece.curvatureStart !== null) {
      k = piece.curvatureStart;
    } else if (t === 1 && piece.curvatureEnd !== null) {
      k = piece.curvatureEnd;
    } else {
      k = piece.curvature(t);
    }
    if (Math.abs(k) < 1 / maxOsculatingRadius)
      return;
    const p = piece.evaluate(t);
    const center = Point.addVector(p, piece.normal(t).scale(1 / k));
    const radius = 1 / Math.abs(k);
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, twoPI);
    ctx.stroke();
    drawPointCircle(center, osculatingCircleColor, 2);
  }
  function renderOsculatingCircles() {
    if (!state.visibleOsculatingCircles)
      return;
    ctx.save();
    ctx.strokeStyle = osculatingCircleColor;
    ctx.lineWidth = 1 / state.zoom;
    for (const curve of state.curves) {
      drawOsculatingCircle(curve, 0);
      drawOsculatingCircle(curve, 1);
    }
    ctx.restore();
  }
  function renderDerivatives() {
    ctx.strokeStyle = "grey";
    ctx.lineWidth = 1 / state.zoom;
    for (const curve of state.curves) {
      drawSegment(curve.a, curve.b);
      drawSegment(curve.c, curve.d);
    }
    if (state.curves.length === 0) {
      if (state.points.length >= 2) {
        drawSegment(state.points[0], state.points[1]);
      }
    } else {
      const lastCurve = state.curves[state.curves.length - 1];
      if (state.points.length >= 1) {
        drawSegment(lastCurve.d, state.points[0]);
      }
    }
  }
  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(state.pan.x, state.pan.y);
    ctx.scale(state.zoom, state.zoom);
    renderLines();
    renderDerivatives();
    renderCurvatureHandles();
    renderPoints();
    renderOsculatingCircles();
    ctx.restore();
  }

  // src/scripts/setUp.js
  var Mode;
  (function(Mode2) {
    Mode2["SELECT"] = "select";
    Mode2["ADDING"] = "adding";
    Mode2["REMOVING"] = "removing";
    Mode2["MOVING"] = "moving";
  })(Mode || (Mode = {}));
  var ContinuityMode;
  (function(ContinuityMode2) {
    ContinuityMode2["NONE"] = "none";
    ContinuityMode2["G1"] = "G1";
    ContinuityMode2["C1"] = "C1";
  })(ContinuityMode || (ContinuityMode = {}));
  var CurvatureMethod;
  (function(CurvatureMethod2) {
    CurvatureMethod2["ORIGINAL"] = "original";
    CurvatureMethod2["C2_2SPLIT"] = "C2_2split";
    CurvatureMethod2["G2_2SPLIT"] = "G2_2split";
    CurvatureMethod2["TANGENT"] = "tangent";
    CurvatureMethod2["LEAST_CHANGE"] = "least_change";
  })(CurvatureMethod || (CurvatureMethod = {}));
  var METHOD_RGB = {
    [CurvatureMethod.ORIGINAL]: [71, 85, 105],
    // slate
    [CurvatureMethod.C2_2SPLIT]: [13, 148, 136],
    // teal
    [CurvatureMethod.G2_2SPLIT]: [124, 58, 237],
    // violet
    [CurvatureMethod.TANGENT]: [234, 88, 12],
    // burnt orange
    [CurvatureMethod.LEAST_CHANGE]: [219, 39, 119]
    // magenta
  };
  function getColor(method, faded) {
    const [r, g, b] = METHOD_RGB[method] ?? METHOD_RGB[CurvatureMethod.ORIGINAL];
    return `rgba(${r}, ${g}, ${b}, ${faded ? 0.3 : 1})`;
  }
  function defaultDisplayOptions() {
    return Object.fromEntries(Object.values(CurvatureMethod).map((method) => [method, {
      name: method,
      show: method === CurvatureMethod.LEAST_CHANGE,
      showCurvature: false,
      showSplit: false
    }]));
  }
  var state = {
    displayState: defaultDisplayOptions(),
    lambda: 0.33,
    mode: Mode.ADDING,
    continuityMode: ContinuityMode.NONE,
    points: [],
    curves: [],
    selectedPoint: -1,
    hoveredPoint: -1,
    hoveredCurvatureHandle: -1,
    selectedCurvatureHandle: -1,
    visibleOsculatingCircles: false,
    stepSize: 5e-3,
    curvatureScale: 1e4,
    curvatureSlide: 5e-3,
    zoom: 1,
    pan: { x: 0, y: 0 }
  };
  function getCursorStyle() {
    switch (state.mode) {
      case Mode.ADDING:
        return "crosshair";
      case Mode.MOVING:
        return "default";
      default:
        return "default";
    }
  }
  function getAllPoints() {
    const pts = [];
    if (state.curves.length > 0) {
      pts.push(state.curves[0].a);
      pts.push(state.curves[0].b);
      pts.push(state.curves[0].c);
      pts.push(state.curves[0].d);
      for (let i = 1; i < state.curves.length; i++) {
        pts.push(state.curves[i].b);
        pts.push(state.curves[i].c);
        pts.push(state.curves[i].d);
      }
    }
    for (const p of state.points) {
      pts.push(p);
    }
    return pts;
  }
  function nextCurveIndex(i) {
    const n = state.curves.length;
    if (i < 0 || i >= n)
      return -1;
    if (i + 1 < n)
      return i + 1;
    const first = state.curves[0].a, last = state.curves[n - 1].d;
    const isClosed2 = n >= 2 && Math.hypot(first.x - last.x, first.y - last.y) < 1e-5;
    return isClosed2 ? 0 : -1;
  }
  render();

  // src/scripts/ensureProperties.js
  function ensureG1() {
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
      succ.x = point.x + distSucc * dir.x;
      succ.y = point.y + distSucc * dir.y;
      prev.x = point.x - distPrev * dir.x;
      prev.y = point.y - distPrev * dir.y;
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
        succ.x = point.x + distSucc * dir.x;
        succ.y = point.y + distSucc * dir.y;
        prev.x = point.x - distPrev * dir.x;
        prev.y = point.y - distPrev * dir.y;
        firstCurve.buildDerivatives();
        lastCurve.buildDerivatives();
      }
    }
  }
  function ensureC1() {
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

  // src/scripts/setupUI.js
  var menuWidth = 0.2;
  var canvas2 = document.getElementById("mainCanvas");
  var divMenu = document.getElementById("rightMenu");
  function resizeCanvas() {
    const docWidth = document.documentElement.clientWidth || window.innerWidth;
    const docHeight = document.documentElement.clientHeight || window.innerHeight;
    canvas2.width = Math.floor((1 - menuWidth) * docWidth);
    canvas2.height = docHeight;
    canvas2.style.width = `${(1 - menuWidth) * 100}%`;
    canvas2.style.height = "100%";
    divMenu.style.width = `${menuWidth * 100}%`;
    divMenu.style.height = "100%";
    render();
  }
  canvas2.addEventListener("contextmenu", (event) => {
    event.preventDefault();
  });
  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  var addModeButton = document.getElementById("addMode");
  var editModeButton = document.getElementById("editMode");
  function setupMode(mode) {
    if (mode === Mode.ADDING) {
      addModeButton.classList.add("btn-selected");
      editModeButton.classList.remove("btn-selected");
      state.mode = Mode.ADDING;
      canvas2.style.cursor = getCursorStyle();
    } else if (mode === Mode.MOVING) {
      editModeButton.classList.add("btn-selected");
      addModeButton.classList.remove("btn-selected");
      state.mode = Mode.MOVING;
      canvas2.style.cursor = getCursorStyle();
    }
  }
  if (addModeButton && editModeButton) {
    addModeButton.addEventListener("click", () => {
      setupMode(Mode.ADDING);
    });
    editModeButton.addEventListener("click", () => {
      setupMode(Mode.MOVING);
    });
  }
  setupMode(state.mode);
  var originalCurveCheckbox = document.getElementById("originalCurve");
  var originalCurveCurvatureCheckbox = document.getElementById("originalCurveCurvature");
  var g2Split2CurveCheckbox = document.getElementById("g2Split2Curve");
  var g2Split2CurveCurvatureCheckbox = document.getElementById("g2Split2CurveCurvature");
  var g2Split2CurveSplitCheckbox = document.getElementById("g2Split2CurveSplit");
  var c2Split2CurveCheckbox = document.getElementById("c2Split2Curve");
  var c2Split2CurveCurvatureCheckbox = document.getElementById("c2Split2CurveCurvature");
  var c2Split2CurveSplitCheckbox = document.getElementById("c2Split2CurveSplit");
  var c2Split3CurveCheckbox = document.getElementById("c2Split3Curve");
  var c2Split3CurveCurvatureCheckbox = document.getElementById("c2Split3CurveCurvature");
  var c2Split3CurveSplitCheckbox = document.getElementById("c2Split3CurveSplit");
  var c2Split3TangentCurveCheckbox = document.getElementById("c2Split3TangentCurve");
  var c2Split3TangentCurveCurvatureCheckbox = document.getElementById("c2Split3TangentCurveCurvature");
  var c2Split3TangentCurveSplitCheckbox = document.getElementById("c2Split3TangentCurveSplit");
  function mapElementToCurvatureMethod(element) {
    switch (element.id) {
      case "originalCurve":
      case "originalCurveCurvature":
        return CurvatureMethod.ORIGINAL;
      case "g2Split2Curve":
      case "g2Split2CurveCurvature":
      case "g2Split2CurveSplit":
        return CurvatureMethod.G2_2SPLIT;
      case "c2Split2Curve":
      case "c2Split2CurveCurvature":
      case "c2Split2CurveSplit":
        return CurvatureMethod.C2_2SPLIT;
      case "c2Split3Curve":
      case "c2Split3CurveCurvature":
      case "c2Split3CurveSplit":
        return CurvatureMethod.LEAST_CHANGE;
      case "c2Split3TangentCurve":
      case "c2Split3TangentCurveCurvature":
      case "c2Split3TangentCurveSplit":
        return CurvatureMethod.TANGENT;
      default:
        return CurvatureMethod.ORIGINAL;
    }
  }
  for (const checkbox of [originalCurveCheckbox, g2Split2CurveCheckbox, c2Split2CurveCheckbox, c2Split3CurveCheckbox, c2Split3TangentCurveCheckbox]) {
    if (checkbox) {
      checkbox.checked = state.displayState[mapElementToCurvatureMethod(checkbox)].show;
      checkbox.addEventListener("change", () => {
        state.displayState[mapElementToCurvatureMethod(checkbox)].show = checkbox.checked;
        const correspondingCurvatureCheckbox = document.getElementById(checkbox.id + "Curvature");
        const correspondingSplitCheckbox = document.getElementById(checkbox.id + "Split");
        if (correspondingCurvatureCheckbox)
          correspondingCurvatureCheckbox.disabled = !checkbox.checked;
        if (correspondingSplitCheckbox)
          correspondingSplitCheckbox.disabled = !checkbox.checked;
        render();
      });
    }
  }
  for (const checkbox of [originalCurveCurvatureCheckbox, g2Split2CurveCurvatureCheckbox, c2Split2CurveCurvatureCheckbox, c2Split3CurveCurvatureCheckbox, c2Split3TangentCurveCurvatureCheckbox]) {
    if (checkbox) {
      checkbox.checked = state.displayState[mapElementToCurvatureMethod(checkbox)].showCurvature;
      if (!state.displayState[mapElementToCurvatureMethod(checkbox)].show) {
        checkbox.disabled = true;
      }
      checkbox.addEventListener("change", () => {
        state.displayState[mapElementToCurvatureMethod(checkbox)].showCurvature = checkbox.checked;
        render();
      });
    }
  }
  for (const checkbox of [g2Split2CurveSplitCheckbox, c2Split2CurveSplitCheckbox, c2Split3CurveSplitCheckbox, c2Split3TangentCurveSplitCheckbox]) {
    if (checkbox) {
      checkbox.checked = state.displayState[mapElementToCurvatureMethod(checkbox)].showSplit;
      if (!state.displayState[mapElementToCurvatureMethod(checkbox)].show) {
        checkbox.disabled = true;
      }
      checkbox.addEventListener("change", () => {
        state.displayState[mapElementToCurvatureMethod(checkbox)].showSplit = checkbox.checked;
        render();
      });
    }
  }
  var clearButton = document.getElementById("clearButton");
  if (clearButton) {
    clearButton.addEventListener("click", () => {
      state.points.splice(0);
      state.curves.splice(0);
      state.selectedPoint = -1;
      state.hoveredPoint = -1;
      state.selectedCurvatureHandle = -1;
      state.hoveredCurvatureHandle = -1;
      state.zoom = 1;
      state.pan = { x: 0, y: 0 };
      updateCurvatureLabel();
      render();
    });
  }
  var stepSizeSlider = document.getElementById("stepSizeSlider");
  function modifyStepSizeSlider() {
    const newValue = parseFloat(stepSizeSlider.value);
    state.stepSize = newValue;
  }
  if (stepSizeSlider) {
    stepSizeSlider.addEventListener("input", () => {
      modifyStepSizeSlider();
      render();
    });
  }
  var scaleSlider = document.getElementById("scaleSlider");
  function modifyScaleSlider() {
    const newValue = parseFloat(scaleSlider.value);
    state.curvatureScale = newValue;
  }
  if (scaleSlider) {
    scaleSlider.addEventListener("input", () => {
      modifyScaleSlider();
      render();
    });
  }
  var checkOsculating = document.getElementById("checkOsculating");
  if (checkOsculating) {
    checkOsculating.checked = state.visibleOsculatingCircles;
    checkOsculating.addEventListener("change", () => {
      state.visibleOsculatingCircles = checkOsculating.checked;
      render();
    });
  }
  var curvatureValue = document.getElementById("curvatureValue");
  var curvatureCurve = document.getElementById("curvatureCurve");
  function selectedAnchor() {
    if (state.selectedCurvatureHandle !== -1)
      return state.selectedCurvatureHandle;
    const k = state.selectedPoint;
    const n = state.curves.length;
    if (n === 0 || k < 0 || k > 3 * n || k % 3 !== 0)
      return -1;
    const j = k / 3;
    return j < anchorCount() ? j : 0;
  }
  function updateCurvatureLabel() {
    const j = selectedAnchor();
    const info = j !== -1 ? anchorInfo(j) : null;
    if (!info) {
      if (curvatureCurve)
        curvatureCurve.textContent = "- select a main point";
      if (curvatureValue)
        curvatureValue.textContent = "\u2013";
      return;
    }
    if (curvatureCurve)
      curvatureCurve.textContent = `point ${j}`;
    if (curvatureValue)
      curvatureValue.textContent = info.kappa.toFixed(4);
  }
  var G1Button = document.getElementById("computeG1");
  var C1Button = document.getElementById("computeC1");
  function updateContinuityButtons() {
    if (G1Button) {
      G1Button.classList.toggle("btn-selected", state.continuityMode === ContinuityMode.G1);
    }
    if (C1Button) {
      C1Button.classList.toggle("btn-selected", state.continuityMode === ContinuityMode.C1);
    }
  }
  if (G1Button) {
    G1Button.addEventListener("click", () => {
      if (state.continuityMode === ContinuityMode.G1) {
        state.continuityMode = ContinuityMode.NONE;
      } else {
        state.continuityMode = ContinuityMode.G1;
        ensureG1();
      }
      updateContinuityButtons();
      render();
    });
  }
  if (C1Button) {
    C1Button.addEventListener("click", () => {
      if (state.continuityMode === ContinuityMode.C1) {
        state.continuityMode = ContinuityMode.NONE;
      } else {
        state.continuityMode = ContinuityMode.C1;
        ensureC1();
      }
      updateContinuityButtons();
      render();
    });
  }

  // src/scripts/controls.js
  window.addEventListener("keydown", (event) => {
    if (event.code === "KeyA")
      setupMode(Mode.ADDING);
    else if (event.code === "KeyM" || event.code === "KeyE")
      setupMode(Mode.MOVING);
    else if (event.code === "KeyD")
      setupMode(Mode.REMOVING);
    else if (event.code === "KeyR") {
      state.zoom = 1;
      state.pan = { x: 0, y: 0 };
      render();
    } else if (event.code === "KeyO") {
      state.visibleOsculatingCircles = !state.visibleOsculatingCircles;
      document.getElementById("checkOsculating").checked = state.visibleOsculatingCircles;
      render();
    }
  });
  var canvas3 = document.getElementById("mainCanvas");
  function getInfluenceRadiusSquared() {
    const r = (pointRadius + 5) / state.zoom;
    return r * r;
  }
  var influenceRadiusSquared = Math.pow(pointRadius + 5, 2);
  function getCanvasCursor(event) {
    const rect = canvas3.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - state.pan.x) / state.zoom,
      y: (event.clientY - rect.top - state.pan.y) / state.zoom
    };
  }
  function evaluateHover(event) {
    const cursor = getCanvasCursor(event);
    let minDist = Infinity;
    let idx = -1;
    const allPts = getAllPoints();
    const infRadiusSq = getInfluenceRadiusSquared();
    allPts.forEach((point, index) => {
      const sqDistance = GeometricFunctions.squaredDistance(cursor, point);
      if (sqDistance <= infRadiusSq && sqDistance <= minDist) {
        minDist = sqDistance;
        idx = index;
      }
    });
    state.hoveredPoint = idx;
    state.hoveredCurvatureHandle = idx === -1 ? findCurvatureHandle(cursor, infRadiusSq) : -1;
    render();
  }
  canvas3.addEventListener("mousemove", (event) => {
    if (isDragging || isPanning)
      return;
    evaluateHover(event);
  });
  canvas3.addEventListener("wheel", (event) => {
    event.preventDefault();
    const zoomFactor = event.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.min(Math.max(state.zoom * zoomFactor, 0.05), 30);
    const rect = canvas3.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;
    state.pan.x = mouseX - (mouseX - state.pan.x) * (newZoom / state.zoom);
    state.pan.y = mouseY - (mouseY - state.pan.y) * (newZoom / state.zoom);
    state.zoom = newZoom;
    evaluateHover(event);
  }, { passive: false });

  // src/scripts/buttonPressed.js
  var canvas4 = document.getElementById("mainCanvas");
  var isDragging = false;
  var isPanning = false;
  var draggingCurvature = false;
  var startPanX = 0;
  var startPanY = 0;
  var offsetX = 0;
  var offsetY = 0;
  function getMousePos(canvas5, event) {
    const rect = canvas5.getBoundingClientRect();
    return new Point((event.clientX - rect.left - state.pan.x) / state.zoom, (event.clientY - rect.top - state.pan.y) / state.zoom);
  }
  function updateContinuityOppositeHandle(movedPoint) {
    if (state.continuityMode === ContinuityMode.NONE)
      return;
    const numCurves = state.curves.length;
    if (numCurves < 2)
      return;
    const isClosed2 = GeometricFunctions.distance(state.curves[0].a, state.curves[numCurves - 1].d) < 1e-5;
    for (let i = 0; i < numCurves; i++) {
      const curve = state.curves[i];
      if (movedPoint === curve.c) {
        let nextCurve = null;
        if (i + 1 < numCurves) {
          nextCurve = state.curves[i + 1];
        } else if (isClosed2) {
          nextCurve = state.curves[0];
        }
        if (nextCurve) {
          const P = curve.d;
          const opposite = nextCurve.b;
          if (state.continuityMode === ContinuityMode.C1) {
            opposite.x = 2 * P.x - curve.c.x;
            opposite.y = 2 * P.y - curve.c.y;
          } else if (state.continuityMode === ContinuityMode.G1) {
            const vx = P.x - curve.c.x;
            const vy = P.y - curve.c.y;
            const dist = Math.hypot(vx, vy);
            if (dist > 1e-6) {
              const currentLen = GeometricFunctions.distance(P, opposite);
              const L = currentLen > 1e-4 ? currentLen : dist;
              opposite.x = P.x + vx / dist * L;
              opposite.y = P.y + vy / dist * L;
            }
          }
        }
        break;
      }
      if (movedPoint === curve.b) {
        let prevCurve = null;
        if (i > 0) {
          prevCurve = state.curves[i - 1];
        } else if (isClosed2) {
          prevCurve = state.curves[numCurves - 1];
        }
        if (prevCurve) {
          const P = curve.a;
          const opposite = prevCurve.c;
          if (state.continuityMode === ContinuityMode.C1) {
            opposite.x = 2 * P.x - curve.b.x;
            opposite.y = 2 * P.y - curve.b.y;
          } else if (state.continuityMode === ContinuityMode.G1) {
            const vx = P.x - curve.b.x;
            const vy = P.y - curve.b.y;
            const dist = Math.hypot(vx, vy);
            if (dist > 1e-6) {
              const currentLen = GeometricFunctions.distance(P, opposite);
              const L = currentLen > 1e-4 ? currentLen : dist;
              opposite.x = P.x + vx / dist * L;
              opposite.y = P.y + vy / dist * L;
            }
          }
        }
        break;
      }
    }
  }
  canvas4.addEventListener("mousedown", (event) => {
    const isPanButton = event.button === 1 || event.button === 2 || event.button === 0 && event.altKey;
    if (isPanButton) {
      isPanning = true;
      startPanX = event.clientX;
      startPanY = event.clientY;
      canvas4.style.cursor = "grabbing";
      return;
    }
    const cursor = getMousePos(canvas4, event);
    const isLeftClick = event.button === 0;
    if (isLeftClick) {
      const allPts = getAllPoints();
      if (state.mode === Mode.SELECT) {
        let minDist = Infinity;
        let idx = -1;
        const infRadiusSq = getInfluenceRadiusSquared ? getInfluenceRadiusSquared() : influenceRadiusSquared;
        allPts.forEach((point, index) => {
          const sqDist = GeometricFunctions.squaredDistance(point, cursor);
          if (sqDist <= infRadiusSq && sqDist <= minDist) {
            minDist = sqDist;
            idx = index;
          }
        });
        state.selectedPoint = idx;
        state.selectedCurvatureHandle = -1;
        if (state.selectedPoint !== -1)
          console.log(`selected ${state.selectedPoint}`);
        updateCurvatureLabel();
      } else if (state.mode === Mode.ADDING) {
        const ptToAdd = state.hoveredPoint !== -1 && state.hoveredPoint < allPts.length ? new Point(allPts[state.hoveredPoint].x, allPts[state.hoveredPoint].y) : cursor;
        if (state.curves.length === 0) {
          state.points.push(ptToAdd);
          if (state.points.length === 4) {
            const segment = new BezierCurve(state.points[0], state.points[1], state.points[2], state.points[3]);
            state.curves.push(segment);
            state.points = [];
            updateCurvatureLabel();
          }
        } else {
          state.points.push(ptToAdd);
          if (state.points.length === 3) {
            const lastCurve = state.curves[state.curves.length - 1];
            const segment = new BezierCurve(lastCurve.d, state.points[0], state.points[1], state.points[2]);
            state.curves.push(segment);
            state.points = [];
            updateCurvatureLabel();
          }
        }
        const updatedPts = getAllPoints();
        state.hoveredPoint = updatedPts.length - 1;
      } else if (state.mode === Mode.REMOVING) {
        if (state.points.length > 0) {
          state.points.pop();
        } else if (state.curves.length > 0) {
          state.curves.pop();
        }
        state.hoveredPoint = -1;
        state.selectedPoint = -1;
        state.selectedCurvatureHandle = -1;
        state.hoveredCurvatureHandle = -1;
        updateCurvatureLabel();
      } else if (state.mode === Mode.MOVING) {
        if (state.hoveredPoint === -1 && state.hoveredCurvatureHandle !== -1) {
          state.selectedCurvatureHandle = state.hoveredCurvatureHandle;
          state.selectedPoint = -1;
          updateCurvatureLabel();
          isDragging = true;
          draggingCurvature = true;
          canvas4.style.cursor = "grabbing";
          render();
          return;
        }
        if (state.hoveredPoint === -1 || state.hoveredPoint >= allPts.length) {
          state.selectedPoint = -1;
          state.selectedCurvatureHandle = -1;
          updateCurvatureLabel();
          render();
          return;
        }
        state.selectedPoint = state.hoveredPoint;
        state.selectedCurvatureHandle = -1;
        updateCurvatureLabel();
        isDragging = true;
        const point = allPts[state.hoveredPoint];
        offsetX = cursor.x - point.x;
        offsetY = cursor.y - point.y;
        canvas4.style.cursor = "grabbing";
      }
    }
    render();
  });
  canvas4.addEventListener("mousemove", (event) => {
    if (isPanning) {
      const dx = event.clientX - startPanX;
      const dy = event.clientY - startPanY;
      state.pan.x += dx;
      state.pan.y += dy;
      startPanX = event.clientX;
      startPanY = event.clientY;
      render();
      return;
    }
    if (isDragging && draggingCurvature) {
      const j = state.selectedCurvatureHandle;
      const cursor2 = getMousePos(canvas4, event);
      setAnchorCurvature(j, kappaFromCursor(j, cursor2));
      updateCurvatureLabel();
      render();
      return;
    }
    if (!isDragging || state.hoveredPoint === -1)
      return;
    const cursor = getMousePos(canvas4, event);
    const allPts = getAllPoints();
    if (state.hoveredPoint < 0 || state.hoveredPoint >= allPts.length)
      return;
    const sizePoints = allPts.length - 1;
    let moveOtherEnd = -1;
    if (state.curves.length >= 2) {
      if (state.hoveredPoint === 0 && GeometricFunctions.distance(allPts[0], allPts[sizePoints]) < 1e-5) {
        moveOtherEnd = sizePoints;
      } else if (state.hoveredPoint === sizePoints && GeometricFunctions.distance(allPts[0], allPts[sizePoints]) < 1e-5) {
        moveOtherEnd = 0;
      }
    }
    const newX = cursor.x - offsetX;
    const newY = cursor.y - offsetY;
    const lastCurveIdx = 3 * state.curves.length;
    const isAnchor = (k) => k >= 0 && k <= lastCurveIdx && k % 3 === 0;
    if (state.curves.length > 0 && isAnchor(state.hoveredPoint)) {
      const anchor = allPts[state.hoveredPoint];
      const dx = newX - anchor.x;
      const dy = newY - anchor.y;
      const anchors = [state.hoveredPoint];
      if (moveOtherEnd !== -1 && isAnchor(moveOtherEnd))
        anchors.push(moveOtherEnd);
      const anchorPts = new Set(anchors.map((k) => allPts[k]));
      const handles = /* @__PURE__ */ new Set();
      for (const k of anchors) {
        for (const n of [k - 1, k + 1]) {
          if (n >= 0 && n <= lastCurveIdx && !anchorPts.has(allPts[n]))
            handles.add(allPts[n]);
        }
      }
      handles.forEach((h) => {
        h.x += dx;
        h.y += dy;
      });
    }
    allPts[state.hoveredPoint].x = newX;
    allPts[state.hoveredPoint].y = newY;
    if (moveOtherEnd !== -1) {
      allPts[moveOtherEnd].x = allPts[state.hoveredPoint].x;
      allPts[moveOtherEnd].y = allPts[state.hoveredPoint].y;
    }
    updateContinuityOppositeHandle(allPts[state.hoveredPoint]);
    for (const curve of state.curves) {
      curve.buildDerivatives();
    }
    updateCurvatureLabel();
    render();
  });
  canvas4.addEventListener("mouseup", () => {
    if (isPanning) {
      isPanning = false;
      canvas4.style.cursor = getCursorStyle();
      render();
      return;
    }
    isDragging = false;
    draggingCurvature = false;
    canvas4.style.cursor = getCursorStyle();
    render();
  });
  canvas4.addEventListener("mouseleave", () => {
    isDragging = false;
    draggingCurvature = false;
    isPanning = false;
    canvas4.style.cursor = getCursorStyle();
  });
})();
