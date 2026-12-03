// Tyre wear and the rubbered-in racing line.
//
// Every car runs on one set of tyres for the whole race. Sliding wears
// them out: drifting, hard cornering, running wide onto the grass and
// boosting all chew the tread, and bald tyres hold the road worse —
// the grip in vehicle.js falls as the wear climbs, so a driver who
// slides every corner ends the race slow and loose. The pit lane is
// the fix: crawl down it and the crew fits fresh rubber, just as it
// refills the boost. And every slide leaves rubber on the asphalt:
// the marks never fade, so by lap three the corners carry a dark
// rubbered-in racing line where the field has been working the tyres.
//
// Wear is 0 (fresh) to 100 (bald). The numbers are tuned so a careful
// driver finishes a three-lap race around 20 wear, while a driver who
// drifts every corner is past 50 and feeling it in the steering.

import { clamp } from './circuit.js';

export const TYRE = {
  maxWear: 100,
  // Wear per second while sliding, cornering hard, off the road, or
  // boosting — plus a slow base wear just from racing.
  driftWear: 3.5,
  cornerWear: 0.7,
  offTrackWear: 4,
  boostWear: 1,
  baseWear: 0.08,
  // How much grip a bald tyre loses: at 100 wear the car holds the
  // road at 62% of a fresh tyre's grip.
  gripLoss: 0.38,
  // Fresh rubber fitted per second in the pit lane: a full set in
  // under two seconds of crawling, about one pit transit.
  refitRate: 55,
  // The rubbered line: at most this many marks on the track, laid a
  // few hundredths of a second apart while a car slides.
  rubberMax: 600,
  rubberEvery: 0.06,
};

// How much of a fresh tyre's grip this car still has: 1 fresh, 0.62
// bald, straight in between. vehicle.js multiplies its grip by this.
export function tyreGripFactor(car) {
  const worn = clamp(car.tyreWear / TYRE.maxWear, 0, 1);
  return 1 - TYRE.gripLoss * worn;
}

// The HUD's word for a tyre: fresh, worn, or bald — and its colour.
export function tyreState(wear) {
  if (wear >= 70) return { label: 'BALD', color: '#ff5d5d' };
  if (wear >= 40) return { label: 'WORN', color: '#ffb02e' };
  return { label: 'FRESH', color: '#4dff7a' };
}

// Wear a car's tyres for one physics step. `input` is the same drive
// input stepVehicle took, so the wear matches what the car just did.
export function wearTyres(car, dt, input) {
  let rate = TYRE.baseWear;
  if (car.drifting) rate += TYRE.driftWear;
  else if (Math.abs(input.steer) > 0.6 && Math.abs(car.vf) > 280) rate += TYRE.cornerWear;
  if (car.offTrack) rate += TYRE.offTrackWear;
  if (car.boosting) rate += TYRE.boostWear;
  car.tyreWear = clamp(car.tyreWear + rate * dt, 0, TYRE.maxWear);
}

// Fit fresh rubber in the pit lane: the wear counts back down while
// the car is in the lane, so a slow crawl buys a full new set.
export function refitTyres(car, dt) {
  car.tyreWear = clamp(car.tyreWear - TYRE.refitRate * dt, 0, TYRE.maxWear);
}

// Lay rubber on the racing line: while a car slides or brakes hard
// into a corner, its rear wheels paint the asphalt. The marks are
// permanent — the game never fades them — so the line darkens lap
// by lap where the field has been working. `game.rubberMarks` holds
// them; the oldest go when the cap is hit.
export function layRubber(game, car, dt) {
  car._rubberTimer -= dt;
  const sliding = car.drifting || (car.braking && Math.abs(car.vf) > 250);
  if (!sliding || car._rubberTimer > 0) return;
  car._rubberTimer = TYRE.rubberEvery;
  const back = 34;
  const bx = car.x - Math.cos(car.heading) * back;
  const by = car.y - Math.sin(car.heading) * back;
  game.rubberMarks.push({ x: bx, y: by, angle: car.heading });
  if (game.rubberMarks.length > TYRE.rubberMax) {
    game.rubberMarks.splice(0, game.rubberMarks.length - TYRE.rubberMax);
  }
}
