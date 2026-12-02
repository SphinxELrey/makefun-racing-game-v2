// The circuit: a closed Catmull-Rom spline through the control points,
// sampled densely so every question about the track — where am I, how
// far along, which way does the road turn — is a table lookup.
//
// All distances are arc lengths in pixels along the loop, from the start
// line (sample 0) forward. Angles are radians, 0 meaning +x, growing
// clockwise on screen (y grows downwards).

import { TRACK_POINTS } from './settings.js';

const SUBDIVISIONS = 64;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

// Build the sampled loop once. The game imports this singleton.
function buildLoop(points) {
  const n = points.length;
  const xs = [];
  const ys = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < SUBDIVISIONS; j++) {
      const t = j / SUBDIVISIONS;
      xs.push(catmullRom(p0[0], p1[0], p2[0], p3[0], t));
      ys.push(catmullRom(p0[1], p1[1], p2[1], p3[1], t));
    }
  }
  const count = xs.length;
  const cum = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    cum[i + 1] = cum[i] + Math.hypot(xs[j] - xs[i], ys[j] - ys[i]);
  }
  return { xs, ys, cum, count, length: cum[count] };
}

const loop = buildLoop(TRACK_POINTS);
const spacing = loop.length / loop.count;

export const circuit = {
  length: loop.length,
  count: loop.count,
  spacing,

  // Arc position -> { x, y, angle } with the angle tangent to the road.
  pointAt(s) {
    let d = ((s % loop.length) + loop.length) % loop.length;
    let lo = 0;
    let hi = loop.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (loop.cum[mid] <= d) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(0, lo - 1);
    const j = (i + 1) % loop.count;
    const seg = loop.cum[i + 1] - loop.cum[i] || 1;
    const f = clamp((d - loop.cum[i]) / seg, 0, 1);
    const x = loop.xs[i] + (loop.xs[j] - loop.xs[i]) * f;
    const y = loop.ys[i] + (loop.ys[j] - loop.ys[i]) * f;
    const k = (i + 2) % loop.count;
    const p = (i - 1 + loop.count) % loop.count;
    const angle = Math.atan2(loop.ys[k] - loop.ys[p], loop.xs[k] - loop.xs[p]);
    return { x, y, angle };
  },

  // Signed curvature at an arc position, as 1 / radius in 1/px.
  // Positive means the road turns left (counter-clockwise on screen).
  curvatureAt(s) {
    const a1 = this.pointAt(s - 45).angle;
    const a2 = this.pointAt(s + 45).angle;
    return wrapAngle(a2 - a1) / 90;
  },

  // The closest sample to a point, searched in a window around a hint
  // index (the caller's last answer). Returns the sample's arc position,
  // the distance to the centre line and the signed lateral offset
  // (positive = left of the direction of travel).
  nearest(x, y, hint) {
    const count = loop.count;
    const window = 90;
    let best = hint;
    let bestD = Infinity;
    for (let o = -window; o <= window; o++) {
      const i = (((hint + o) % count) + count) % count;
      const dx = loop.xs[i] - x;
      const dy = loop.ys[i] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return this.describe(x, y, best, bestD);
  },

  // The same answer with no hint: a full search, for placing scenery
  // anywhere in the world. Only used while building, never per frame.
  nearestAny(x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < loop.count; i++) {
      const dx = loop.xs[i] - x;
      const dy = loop.ys[i] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return this.describe(x, y, best, bestD);
  },

  describe(x, y, i, bestD) {
    const count = loop.count;
    const j = (i + 1) % count;
    const p = (i - 1 + count) % count;
    const tx = loop.xs[j] - loop.xs[p];
    const ty = loop.ys[j] - loop.ys[p];
    const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl;
    const ny = tx / tl;
    const dx = x - loop.xs[i];
    const dy = y - loop.ys[i];
    return {
      index: i,
      s: loop.cum[i],
      dist: Math.sqrt(bestD),
      lateral: dx * nx + dy * ny,
      px: loop.xs[i],
      py: loop.ys[i],
      tx: tx / tl,
      ty: ty / tl,
    };
  },

  // The sampled centre line, for drawing the road and the minimap.
  samples() {
    return { xs: loop.xs, ys: loop.ys, count: loop.count };
  },
};
