// Everything that sits on or beside the track: boost stars and oil
// slicks on the road, tyre stacks guarding the corners, trees and
// floodlights off it. All of it is placed from a seeded generator so a
// given seed always builds the same circuit furniture.

import { ROAD_HALF, STAR_COUNT, SLICK_COUNT, TREE_COUNT, WORLD } from './settings.js';
import { circuit } from './circuit.js';
import { pitGeometry, PIT } from './pitlane.js';

function pointOffset(arc, lateral) {
  const spot = circuit.pointAt(arc);
  const nx = -Math.sin(spot.angle);
  const ny = Math.cos(spot.angle);
  return { x: spot.x + nx * lateral, y: spot.y + ny * lateral, angle: spot.angle };
}

// Boost stars: a dozen of them spread around the lap, always on the road.
export function buildStars(rng) {
  const stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    const arc = ((i + 0.5) / STAR_COUNT) * circuit.length + rng.range(-140, 140);
    const p = pointOffset(arc, rng.range(-58, 58));
    stars.push({ x: p.x, y: p.y, arc, taken: false, respawn: 0, phase: rng.range(0, Math.PI * 2) });
  }
  return stars;
}

// Oil slicks: dark ellipses lying across the racing line, never too close
// to the start line so the grid launch stays clean.
export function buildSlicks(rng) {
  const slicks = [];
  for (let i = 0; i < SLICK_COUNT; i++) {
    const arc = circuit.length * (0.09 + 0.86 * (i + rng.range(-0.3, 0.3)) / SLICK_COUNT);
    const p = pointOffset(arc, rng.range(-50, 50));
    slicks.push({ x: p.x, y: p.y, angle: p.angle, rx: 30, ry: 17 });
  }
  return slicks;
}

// Trees: scattered over the whole world, kept well clear of the road and
// of the grandstand so nothing blocks the racing line.
export function buildTrees(rng) {
  const trees = [];
  // The grandstand belongs to the active circuit, so trees keep clear
  // of whichever stand stands beside the road being raced.
  const stand = circuit.grandstand;
  // The crowd strip runs beside the main straight, outside the pit
  // lane, so trees keep off that band too.
  const g = pitGeometry();
  let guard = 0;
  while (trees.length < TREE_COUNT && guard < 600) {
    guard += 1;
    const x = rng.range(80, WORLD.width - 80);
    const y = rng.range(80, WORLD.height - 80);
    if (Math.abs(x - stand.x) < stand.w / 2 + 60 && Math.abs(y - stand.y) < stand.h / 2 + 60) continue;
    const near = circuit.nearestAny(x, y);
    if (near.dist < ROAD_HALF + 95) continue;
    if (near.s >= 100 && near.s <= g.exit + 140 && near.lateral > 200 && near.lateral < 370) continue;
    trees.push({ x, y, r: rng.range(30, 56), wobble: rng.range(0, Math.PI * 2) });
  }
  return trees;
}

// Tyre stacks: two or three to a corner, on the outside of the turn where
// a car that brakes too late would run wide.
export function buildTyres(rng) {
  const stacks = [];
  const step = 110;
  for (let s = 0; s < circuit.length; s += step) {
    const k = circuit.curvatureAt(s);
    if (Math.abs(k) < 0.0021) continue;
    const side = k > 0 ? -1 : 1;
    const count = 2 + (Math.floor(s / step) % 2);
    for (let i = 0; i < count; i++) {
      const p = pointOffset(s + i * 52 - 40, side * (ROAD_HALF + 34 + rng.range(0, 14)));
      stacks.push({ x: p.x, y: p.y, r: 21 + rng.range(-2, 3) });
    }
  }
  return stacks;
}

// Floodlight poles: one every stretch of road, alternating sides, each
// with a warm head that glows over the asphalt. A pole on the pit side
// of the main straight would stand in the lane, so those poles step out
// past its outer edge instead.
export function buildLights() {
  const lights = [];
  const g = pitGeometry();
  let side = 1;
  for (let s = 320; s < circuit.length; s += 640) {
    const inPitWindow = side === 1 && s >= g.entry && s <= g.exit;
    const p = pointOffset(s, inPitWindow ? PIT.offset + 65 : side * (ROAD_HALF + 52));
    lights.push({ x: p.x, y: p.y });
    side = -side;
  }
  return lights;
}

// A star is collected when a car passes close over it. It comes back
// somewhere else after a few seconds so the track never runs dry.
export function updateStars(stars, rng, dt) {
  for (const star of stars) {
    if (!star.taken) continue;
    star.respawn -= dt;
    if (star.respawn <= 0) {
      const arc = rng.range(0, circuit.length);
      const p = pointOffset(arc, rng.range(-58, 58));
      star.x = p.x;
      star.y = p.y;
      star.arc = arc;
      star.taken = false;
    }
  }
}

export function collectStar(car, stars) {
  for (const star of stars) {
    if (star.taken) continue;
    const dx = car.x - star.x;
    const dy = car.y - star.y;
    if (dx * dx + dy * dy < 46 * 46) {
      star.taken = true;
      star.respawn = 10;
      return true;
    }
  }
  return false;
}

// An oil slick spins a car that drives over it at speed. Slow cars just
// roll through.
export function hitSlick(car, slicks) {
  for (const slick of slicks) {
    const dx = car.x - slick.x;
    const dy = car.y - slick.y;
    const ca = Math.cos(-slick.angle);
    const sa = Math.sin(-slick.angle);
    const lx = dx * ca - dy * sa;
    const ly = dx * sa + dy * ca;
    const inside = (lx * lx) / (slick.rx * slick.rx) + (ly * ly) / (slick.ry * slick.ry);
    if (inside < 1 && Math.abs(car.vf) > 120 && car.spin <= 0) return true;
  }
  return false;
}
