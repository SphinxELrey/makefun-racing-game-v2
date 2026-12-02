// Time-trial ghost: record the player's best lap as a sampled path and
// replay it as a translucent car, with a live delta against it.
//
// A best lap is stored per circuit in localStorage, so the ghost you
// chase is always your own line on this layout. Samples are taken ten
// times a second while a lap is running: each one holds the lap time,
// the lap arc (distance along the lap from the grid) and the car's pose,
// so the same recording answers both questions the mode needs — where
// the ghost is at a given lap time, and how far into its lap the ghost
// was when the player reaches a given arc.

import { wrapAngle } from './circuit.js';

const STORAGE_PREFIX = 'sgp-best-lap-';
const SAMPLE_STEP = 0.1; // seconds between recorded samples
const MAX_SAMPLES = 4000; // far more than any lap needs

export function ghostKey(circuitId) {
  return STORAGE_PREFIX + circuitId;
}

// Load the stored best lap for a circuit, or null when no lap has been
// recorded yet. A corrupt or foreign entry is ignored, never fatal.
export function loadBestLap(circuitId) {
  try {
    const raw = window.localStorage.getItem(ghostKey(circuitId));
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.time !== 'number' || !Array.isArray(data.t) || data.t.length < 2) return null;
    if (!Array.isArray(data.arc) || !Array.isArray(data.x) || !Array.isArray(data.y) || !Array.isArray(data.heading)) return null;
    if (data.arc.length !== data.t.length) return null;
    return data;
  } catch {
    return null;
  }
}

// Save a lap as the circuit's best. The recording is stored as it was
// sampled, so the blob stays small — a lap is only a few hundred samples.
export function saveBestLap(circuitId, time, recording) {
  try {
    window.localStorage.setItem(ghostKey(circuitId), JSON.stringify({
      time,
      t: recording.t,
      arc: recording.arc,
      x: recording.x,
      y: recording.y,
      heading: recording.heading,
    }));
  } catch {
    // Storage full or blocked (private mode): the ghost just does not
    // survive the session, and the race still runs.
  }
}

// A fresh recording for the lap now running.
export function makeRecording() {
  return { t: [], arc: [], x: [], y: [], heading: [], nextAt: 0 };
}

// Sample the player's pose into the recording, at most ten times a
// second. `lapTime` is the time since this lap began, `lapArc` the
// distance along the lap from the grid.
export function recordSample(recording, lapTime, lapArc, x, y, heading) {
  if (lapTime < recording.nextAt) return;
  recording.nextAt = lapTime + SAMPLE_STEP;
  if (recording.t.length >= MAX_SAMPLES) return;
  recording.t.push(lapTime);
  recording.arc.push(lapArc);
  recording.x.push(x);
  recording.y.push(y);
  recording.heading.push(heading);
}

// Where the ghost is at a lap time: linear interpolation between the
// two samples either side of it. Past the end of the recording the
// ghost has finished its lap, so there is no pose to show.
export function ghostPoseAt(ghost, lapTime) {
  const t = ghost.t;
  if (lapTime < t[0] || lapTime > t[t.length - 1]) return null;
  let lo = 0;
  let hi = t.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= lapTime) lo = mid;
    else hi = mid;
  }
  const f = (lapTime - t[lo]) / Math.max(1e-6, t[hi] - t[lo]);
  // Headings wrap at ±π, so interpolate the short way round.
  const dh = wrapAngle(ghost.heading[hi] - ghost.heading[lo]);
  return {
    x: ghost.x[lo] + (ghost.x[hi] - ghost.x[lo]) * f,
    y: ghost.y[lo] + (ghost.y[hi] - ghost.y[lo]) * f,
    heading: ghost.heading[lo] + dh * f,
  };
}

// How far into its lap the ghost was when it reached an arc position:
// the ghost's lap time at that arc, interpolated the same way. Clamped
// at both ends, so a player ahead of the ghost's line still gets a
// delta instead of nothing. Used for staged scenes, where the ghost is
// built straight from the circuit; the live delta uses the spatial
// matcher below instead.
export function ghostTimeAtArc(ghost, lapArc) {
  const arc = ghost.arc;
  if (lapArc <= arc[0]) return ghost.t[0];
  if (lapArc >= arc[arc.length - 1]) return ghost.t[arc.length - 1];
  let lo = 0;
  let hi = arc.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (arc[mid] <= lapArc) lo = mid;
    else hi = mid;
  }
  const f = (lapArc - arc[lo]) / Math.max(1e-6, arc[hi] - arc[lo]);
  return ghost.t[lo] + (ghost.t[hi] - ghost.t[lo]) * f;
}

// A matcher walks along the ghost's recording, keeping the sample
// closest to the player's physical position. It only ever looks a
// short way ahead of (or behind) its last match, so it can never jump
// across the track to the other leg of a doubled-back section — the
// failure that makes a race-arc delta spike when the car's track
// position snaps across legs in the S-curves. The live delta is the
// player's lap time minus the matched sample's lap time.
export function makeGhostMatcher() {
  return { index: 0 };
}

// Advance the matcher to the ghost sample nearest the player's
// position, searching a window around the last match. Returns the
// matched sample's lap time.
export function matchGhostSample(ghost, matcher, x, y) {
  const n = ghost.t.length;
  // The window is deliberately short: the ghost's line doubles back on
  // itself in the S-curves, where the other leg sits 15-25 samples
  // along the path, so a wider look-ahead could match the car to the
  // wrong leg when it runs off the road between them. Twelve samples
  // is ten times what one frame ever needs — a car covers at most one
  // sample's worth of track per frame — and keeps the other leg out
  // of reach.
  const LOOK_BACK = 6;
  const LOOK_AHEAD = 12;
  const lo = Math.max(0, matcher.index - LOOK_BACK);
  const hi = Math.min(n - 1, matcher.index + LOOK_AHEAD);
  let best = matcher.index;
  let bestD = Infinity;
  for (let i = lo; i <= hi; i++) {
    const dx = ghost.x[i] - x;
    const dy = ghost.y[i] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  matcher.index = best;
  return ghost.t[best];
}
