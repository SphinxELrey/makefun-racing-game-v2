// Pickups and hazards on the circuit: boost stars to collect, oil slicks
// to avoid, and tyre stacks guarding the corners. Placement is fixed by arc
// fraction, so a staged screenshot always finds them in the same place.

import { PICKUPS, CAR } from './settings.js';
import { pointAt, circuitLength } from './circuit.js';

const STAR_SPOTS = [
  { at: 0.1, side: -42 },
  { at: 0.22, side: 36 },
  { at: 0.31, side: -32 },
  { at: 0.44, side: 42 },
  { at: 0.55, side: -36 },
  { at: 0.63, side: 32 },
  { at: 0.76, side: -42 },
  { at: 0.88, side: 36 },
];

const OIL_SPOTS = [
  { at: 0.16, side: 58 },
  { at: 0.28, side: -60 },
  { at: 0.48, side: 56 },
  { at: 0.6, side: -58 },
  { at: 0.84, side: 60 },
];

// Tyre stacks sit just inside the road edge at the sharpest corners.
const TYRE_SPOTS = [
  { at: 0.35, side: -60 },
  { at: 0.36, side: -60 },
  { at: 0.52, side: 60 },
  { at: 0.53, side: 60 },
  { at: 0.68, side: -60 },
];

function spotOnTrack(spot) {
  const p = pointAt(spot.at * circuitLength);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  return { x: p.x + nx * spot.side, y: p.y + ny * spot.side };
}

export function makeHazards() {
  return {
    stars: STAR_SPOTS.map((spot) => ({
      ...spotOnTrack(spot),
      taken: false,
      respawnAt: 0,
    })),
    oil: OIL_SPOTS.map((spot) => ({ ...spotOnTrack(spot) })),
    tyres: TYRE_SPOTS.map((spot) => ({ ...spotOnTrack(spot), r: 22 })),
  };
}

// Check every car against every pickup. `onEvent(car, kind, x, y)` fires for
// 'star' (collected), 'oil' (spun out) and 'bump' (hit a tyre stack).
export function updateHazards(hazards, cars, now, onEvent) {
  for (const star of hazards.stars) {
    if (star.taken) {
      if (now >= star.respawnAt) star.taken = false;
      continue;
    }
    for (const car of cars) {
      const d = Math.hypot(car.x - star.x, car.y - star.y);
      if (d < CAR.radius + 26) {
        star.taken = true;
        star.respawnAt = now + PICKUPS.starRespawnSeconds;
        car.boost = Math.min(100, car.boost + PICKUPS.starBoost);
        car.score += 100;
        onEvent(car, 'star', star.x, star.y);
        break;
      }
    }
  }
  for (const slick of hazards.oil) {
    for (const car of cars) {
      if (car.spinning > 0) continue;
      const d = Math.hypot(car.x - slick.x, car.y - slick.y);
      if (d < CAR.radius + 22) {
        car.spinning = CAR.spinTime;
        car.speed *= 0.55;
        onEvent(car, 'oil', slick.x, slick.y);
      }
    }
  }
  for (const stack of hazards.tyres) {
    for (const car of cars) {
      const d = Math.hypot(car.x - stack.x, car.y - stack.y);
      const min = CAR.radius + stack.r;
      if (d < min && d > 0) {
        const nx = (car.x - stack.x) / d;
        const ny = (car.y - stack.y) / d;
        car.x = stack.x + nx * min;
        car.y = stack.y + ny * min;
        car.vx += nx * 120;
        car.vy += ny * 120;
        car.speed *= 0.7;
        onEvent(car, 'bump', stack.x, stack.y);
      }
    }
  }
}
