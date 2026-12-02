// The pit lane: a parallel strip beside the main straight where a car
// trades speed for boost. Turn in past the PIT sign, hold the lane's
// speed limit, and the boost meter refills — faster the slower the car
// crawls — while the field streams past on the road. It is a real
// trade-off: the limit costs seconds, the refill buys the next straight.
//
// The lane sits on the outside of the straight (positive lateral), away
// from the grandstand, and follows the road's own centre line, so it
// works on every circuit: each layout's exit is measured from its own
// curvature, ending before the straight stops being straight.

import { ROAD_HALF } from './settings.js';
import { circuit, clamp } from './circuit.js';

export const PIT = {
  offset: 150, // lateral distance from the centre line, outside (+)
  half: 46, // half-width of the lane
  entry: 180, // arc where the lane opens, just past the start line
  limit: 200, // speed limit in the lane, px/s (about 90 km/h on the HUD)
  refillBase: 10, // boost per second in the lane at the speed limit
  refillSlow: 45, // extra boost per second when crawling
  brake: 1500, // how hard the limiter hauls a fast car down to the limit
};

// Each layout's exit, measured from its own curvature: Starlight's long
// straight runs to about 3000, Harbour's to about 2100.
const EXIT_BY_CIRCUIT = { starlight: 2700, harbour: 1900 };

let cachedId = null;
let cached = null;

// The lane's numbers for the active circuit, cached per layout.
export function pitGeometry() {
  if (cachedId === circuit.id) return cached;
  cachedId = circuit.id;
  cached = {
    ...PIT,
    exit: EXIT_BY_CIRCUIT[circuit.id] ?? Math.floor(circuit.length * 0.2),
  };
  return cached;
}

// The lane's centre line at arc s, as a world point. `lateral` picks
// another parallel line — the outer edge, the sign board's grass.
export function pitPointAt(s, lateral = PIT.offset) {
  const spot = circuit.pointAt(s);
  const nx = -Math.sin(spot.angle);
  const ny = Math.cos(spot.angle);
  return { x: spot.x + nx * lateral, y: spot.y + ny * lateral, angle: spot.angle };
}

// Is a car at this arc position and lateral offset inside the lane? The
// band starts just past the road's white line, so the entry and exit
// merge with the road instead of cutting across grass.
export function pitAt(arc, lateral) {
  const g = pitGeometry();
  const inside = arc >= g.entry && arc <= g.exit
    && lateral >= g.offset - g.half - 8 && lateral <= g.offset + g.half + 8;
  return { in: inside, progress: inside ? (arc - g.entry) / (g.exit - g.entry) : 0 };
}

// The verge a car is pushed back to: the lane's outer edge while its arc
// is inside the pit window, the road's edge everywhere else.
export function pitVerge(arc, lateral) {
  const g = pitGeometry();
  if (lateral > 0 && arc >= g.entry && arc <= g.exit) return g.offset + g.half + 14;
  return ROAD_HALF + 24;
}

// Boost refilled per second in the lane: a base trickle at the speed
// limit, up to five times faster when crawling — the longer and slower
// the stop, the fuller the meter.
export function pitRefillRate(vf) {
  const slow = 1 - clamp(Math.abs(vf) / PIT.limit, 0, 1);
  return PIT.refillBase + PIT.refillSlow * slow;
}

// The lane's centre line, sampled for painting and the minimap.
export function pitPathPoints() {
  const g = pitGeometry();
  const pts = [];
  for (let s = g.entry; s <= g.exit; s += 24) pts.push(pitPointAt(s));
  pts.push(pitPointAt(g.exit));
  return pts;
}
