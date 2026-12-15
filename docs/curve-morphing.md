# Curve morphing / blending: prior work

Context: `blend2to3` in [bezierCurve.ts](../src/scripts/bezierCurve.ts) morphs a 2-curve path into a 3-curve path while keeping G1 joints G1.

## Our method

1. **Match segment counts.** Split one target curve with de Casteljau, at an arc-length fraction chosen so that joints sit at matching fractions of total length on both paths (`chooseSplit`, cut clamped to t in [0.05, 0.95]).
2. **Blend anchors linearly.**
3. **Blend handles in polar form.** Each handle is an (angle, length) pair around its already blended anchor. The angle turns the shortest way, the length is interpolated linearly (`blendHandle`).

Why G1 holds: G1 depends only on handle direction, not length. If source and target are both G1 at a joint, both handles at that joint start at the same angle and receive the same turn, so they stay collinear for every lambda. Linear interpolation of handle positions keeps G1 only if the handle-length ratios at the joint happen to match.

## Prior work

| Idea | Where | Notes |
|---|---|---|
| Inserting vertices to get a correspondence | Sederberg & Greenwood, "A physically based approach to 2-D shape blending", SIGGRAPH 1992 | Polygons. |
| Interpolating intrinsic quantities (edge lengths, angles) instead of positions | Sederberg, Gao, Wang & Mu, "2-D shape blending: an intrinsic solution to the vertex path problem", SIGGRAPH 1993, [doi:10.1145/166117.166118](https://doi.org/10.1145/166117.166118) | Polygons with one-to-one correspondence. Closest published idea to polar handle blending. |
| G1 is a condition on direction only | Farin, *Curves and Surfaces for CAGD* | Textbook. |
| Piecewise Bézier morphing | [Gousenbourger et al., ICPR 2014](https://perso.uclouvain.be/pygousenbourger/pdf/icpr2014.pdf) | Riemannian setting, not segment-count matching. |
| Compatible outlines by adding points | Variable-font tools (compatible masters) | Practice, rarely published. |

## GSAP MorphSVGPlugin

The closest existing implementation. Checked against the [v3 docs](https://gsap.com/docs/v3/Plugins/MorphSVGPlugin) (v3.15) and the `dist/MorphSVGPlugin.js` 3.15.1 source on 2026-12-15.

- **Segment counts:** it "converts everything to cubic beziers, and dynamically subdivides them when necessary, adding anchor points so that the beginning and ending quantities match". The docs give no rule; the 3.15.1 source splits the segment with the longest chord at t = 0.5 (`_subdivideSegmentQty`). On a closed 2-curve path the chords tie, so the second curve is split.
- **Segment pairing:** `map: "size" | "position" | "complexity"`; `shapeIndex` offsets the point correspondence on closed paths; `"auto"` (default) picks the offset, possibly reversed, that minimises total anchor travel after centring.
- **`curveMode: true`** (since 3.14.0): "Forces smooth anchors (on curves) to avoid kinks mid-morph by interpolating the angle and length of control point handles instead of their raw x/y coordinates." Same as our step 3: in the source, each handle is an (angle, length) pair around its anchor, the angle turns the shortest way. A zero-length handle falls back to linear x, y. The docs note it can look worse when anchors are close together.
- **`type: "rotational"`:** uses "rotation and length data for interpolation" around an `origin` (default `50% 50%`), and also "eliminates kinks". In the source, anchors move in polar form around that origin (which itself moves linearly from the start to the end bounding box), and curveMode is turned on for the handles.
- **`smooth`** (since 3.14.0): adds or redraws evenly spaced anchors.

Interactive comparison: [morph-comparison.html](morph-comparison.html) (needs network access for GSAP from jsDelivr).

## What looks specific to our version

- Choosing the split by arc-length fractions instead of the longest chord at t = 0.5: the existing target joint pairs with the nearer source joint, and we cut at the other one.
- A fixed correspondence (first anchor to first anchor) instead of `shapeIndex: "auto"`. This is a weakness when the target starts elsewhere.
- Handle blending itself is not new: it matches GSAP's `curveMode`.

No paper found that combines all three steps for Bézier paths. The search was limited (a few web searches plus the GSAP docs); papers citing Sederberg et al. 1993 are the next place to look.
