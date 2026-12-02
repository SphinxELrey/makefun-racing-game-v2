// The circuit: a closed Catmull-Rom loop sampled into a dense centreline.
// Everything about position on track — laps, racing lines, off-road checks,
// the start grid — is answered from these samples.

import { CIRCUIT_POINTS, ROAD, WORLD } from './settings.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the loop once. Each sample carries its position, the direction of
// travel, its distance along the loop, and how sharply the road bends just
// ahead (rivals use it to brake for corners).
function buildCentreline() {
  const pts = CIRCUIT_POINTS;
  const n = pts.length;
  const per = Math.max(4, Math.floor(ROAD.samples / n));
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      raw.push(catmullRom(p0, p1, p2, p3, k / per));
    }
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const cur = raw[i];
    const next = raw[(i + 1) % raw.length];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const seg = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
    length += seg;
    samples.push({
      x: cur[0],
      y: cur[1],
      angle: Math.atan2(dy, dx),
      s: length,
      bend: 0,
    });
  }
  // Bend: how much the direction changes over the stretch just ahead.
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i].angle;
    const b = samples[(i + 26) % samples.length].angle;
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].bend = d;
  }
  return { samples, length };
}

const centre = buildCentreline();

export const circuitLength = centre.length;
export const sampleCount = centre.samples.length;

export function sampleAt(i) {
  const n = centre.samples.length;
  return centre.samples[((i % n) + n) % n];
}

// The sample nearest (x, y), searched around a hint so a car moving along
// the road never pays for a full-track scan.
export function nearestSample(x, y, hint) {
  const n = centre.samples.length;
  const norm = ((hint % n) + n) % n;
  let best = norm;
  let bestD = Infinity;
  const window = 64;
  for (let k = -window; k <= window; k++) {
    const i = (norm + k + n) % n;
    const s = centre.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // Best on the window's edge means the car jumped further than the window
  // (a respawn, a big knock): fall back to a full scan.
  if (Math.abs(best - norm) >= window - 1) {
    for (let i = 0; i < n; i++) {
      const s = centre.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Distance along the loop at a sample index.
export function arcAt(index) {
  return sampleAt(index).s;
}

// A point on the centreline at arc distance s (wraps around the loop).
export function pointAt(s) {
  const n = centre.samples.length;
  const wrapped = ((s % centre.length) + centre.length) % centre.length;
  const approx = Math.floor((wrapped / centre.length) * n);
  let best = approx;
  let bestD = Infinity;
  for (let k = -2; k <= 2; k++) {
    const i = (approx + k + n) % n;
    const d = Math.abs(centre.samples[i].s - wrapped);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return sampleAt(best);
}

// The start/finish line: position and direction at sample 0.
export function startLine() {
  const s = sampleAt(0);
  return { x: s.x, y: s.y, angle: s.angle };
}

// A grid slot behind the start line: slot 0 is the front row.
export function gridSlot(slot) {
  const back = 48 + Math.floor(slot / 2) * 122;
  const side = slot % 2 === 0 ? -38 : 38;
  const base = pointAt(-back);
  const nx = Math.cos(base.angle + Math.PI / 2);
  const ny = Math.sin(base.angle + Math.PI / 2);
  return {
    x: base.x + nx * side,
    y: base.y + ny * side,
    angle: base.angle,
  };
}

// Is (x, y) off the asphalt? Returns how far past the edge it is (0 on road).
export function offRoadDepth(x, y, hint) {
  const near = nearestSample(x, y, hint);
  return { depth: Math.max(0, near.dist - ROAD.halfWidth), index: near.index };
}

export function worldSize() {
  return { width: WORLD.width, height: WORLD.height };
}
