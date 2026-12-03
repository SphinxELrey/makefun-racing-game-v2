// Car physics: one arcade model shared by the player and the rivals.
//
// A car keeps a velocity vector, but the driver only ever pushes along the
// car's nose. Steering turns the nose; the velocity follows the nose with
// a grip that decides how much the tail slides. Hard steering at speed
// drops the grip, the car drifts, and the rear wheels leave skid marks.
//
// Units are pixels and seconds. The track keeps the car honest: past the
// white lines the car is on grass, slower and looser, and past the verge
// it is pushed back onto the road with a scrape.

import { CAR, ROAD_HALF } from './settings.js';
import { circuit, clamp } from './circuit.js';
import { pitAt, pitVerge, PIT } from './pitlane.js';
import { tyreGripFactor } from './tyres.js';
import { SLIP } from './slipstream.js';

export function makeVehicle(driver, gridSlot) {
  return {
    driver,
    gridSlot,
    // Pose and motion.
    x: 0,
    y: 0,
    heading: 0,
    vx: 0,
    vy: 0,
    vf: 0, // speed along the nose
    vl: 0, // speed sideways across the nose
    // Race progress.
    sample: 0,
    arc: 0,
    race: 0, // continuous arc position, starting at the grid slot
    startRace: 0, // race value at the grid: laps count from here
    laps: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    avgSpeed: 0,
    // State.
    spin: 0,
    spinDir: 1,
    drifting: false,
    braking: false,
    offTrack: false,
    inPit: false,
    scraped: false,
    boost: 0,
    boosting: false,
    // Slipstream: riding a rival's tow on a straight lifts the top
    // speed a little; game.js works it out every frame.
    slip: false,
    stars: 0,
    slicksHit: 0,
    // Tyres: 0 is a fresh set, 100 is bald — grip falls as it climbs.
    tyreWear: 0,
    _rubberTimer: 0,
    _lastSample: 0,
  };
}

// Put a car on the grid, just behind the start line, staggered by slot.
export function placeOnGrid(car, totalCars) {
  const slot = car.gridSlot;
  const back = 70 + slot * 72;
  const arc = circuit.length - back;
  const spot = circuit.pointAt(arc);
  const lateral = slot % 2 === 0 ? -46 : 46;
  const nx = -Math.sin(spot.angle);
  const ny = Math.cos(spot.angle);
  car.x = spot.x + nx * lateral;
  car.y = spot.y + ny * lateral;
  car.heading = spot.angle;
  car.vx = 0;
  car.vy = 0;
  car.vf = 0;
  car.vl = 0;
  car.sample = Math.round(arc / circuit.spacing) % circuit.count;
  car._lastSample = car.sample;
  car.arc = arc;
  car.race = arc;
  car.startRace = arc;
  car.laps = 0;
  car.lapStart = 0;
  car.lapTimes = [];
  car.bestLap = null;
  car.finished = false;
  car.finishTime = null;
  car.avgSpeed = 0;
  car.spin = 0;
  car.boost = 60;
  car.boosting = false;
  car.slip = false;
  car.inPit = false;
  car.braking = false;
  car.stars = 0;
  car.slicksHit = 0;
  // A fresh grid means a fresh set of tyres.
  car.tyreWear = 0;
  car._rubberTimer = 0;
}

// Drop a car at an arc position, for staged scenes and restarts.
export function placeAtArc(car, arc, lateral) {
  const spot = circuit.pointAt(arc);
  const nx = -Math.sin(spot.angle);
  const ny = Math.cos(spot.angle);
  car.x = spot.x + nx * lateral;
  car.y = spot.y + ny * lateral;
  car.heading = spot.angle;
  car.vx = Math.cos(spot.angle) * car.vf;
  car.vy = Math.sin(spot.angle) * car.vf;
  car.sample = Math.round((((arc % circuit.length) + circuit.length) % circuit.length) / circuit.spacing) % circuit.count;
  car._lastSample = car.sample;
  car.arc = ((arc % circuit.length) + circuit.length) % circuit.length;
  car.startRace = car.arc;
}

// Spin a car out, as an oil slick does. Control returns after about a second.
export function spinOut(car) {
  if (car.spin > 0) return;
  car.spin = 1.05;
  car.spinDir = car.vl >= 0 ? 1 : -1;
  car.slicksHit += 1;
}

// One physics step. `input` is { up, down, steer (-1..1), boost }.
export function stepVehicle(car, input, dt) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;

  if (car.spin > 0) {
    // Spinning: the nose whirls, the car sheds speed, the driver waits.
    car.spin -= dt;
    car.heading += car.spinDir * 9.0 * dt;
    car.vx *= 1 - 1.4 * dt;
    car.vy *= 1 - 1.4 * dt;
    car.vf = car.vx * fx + car.vy * fy;
    car.vl = car.vx * rx + car.vy * ry;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.drifting = false;
    car.braking = false;
    car.boosting = false;
    return;
  }

  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * rx + car.vy * ry;

  const near = circuit.nearest(car.x, car.y, car.sample);
  car.sample = near.index;
  car.arc = near.s;
  // The pit lane is road too: a car in the lane is on track, not off it.
  const pit = pitAt(near.s, near.lateral);
  car.inPit = pit.in;
  car.offTrack = Math.abs(near.lateral) > ROAD_HALF - 6 && !pit.in;

  const topSpeed = car.driver.skill * CAR.topSpeed;
  const boosting = input.boost && car.boost > 0 && vf > 60;
  // The tow: a car riding a rival's slipstream carries 6% more top
  // speed down the straight. Boost still caps at its own top speed.
  const cap = car.offTrack ? CAR.offTrackTop : boosting ? CAR.boostTop : topSpeed * (car.slip ? SLIP.boost : 1);

  if (input.up) {
    vf += CAR.accel * dt * (1 - Math.max(0, vf) / cap * 0.55);
    if (boosting) vf += CAR.boostAccel * dt;
  }
  // The brake lights follow the pedal: braking is the down input while
  // the car is still rolling forward.
  car.braking = input.down && vf > 30;
  if (input.down) {
    if (vf > 30) vf -= CAR.brake * dt;
    else vf -= CAR.accel * 0.55 * dt;
  }
  // Rolling drag, and a little air drag that grows with speed squared.
  vf -= vf * (input.up ? 0.06 : 0.3) * dt;
  vf -= vf * Math.abs(vf) * 0.00012 * dt;
  if (car.offTrack) vf -= vf * 0.85 * dt;
  vf = clamp(vf, -CAR.reverseTop, cap);
  // The pit limiter: a car arriving hot is hauled down to the lane's
  // speed limit over a few frames, never clamped to it in one step.
  if (pit.in && vf > PIT.limit) vf = Math.max(PIT.limit, vf - PIT.brake * dt);
  car.boosting = boosting;

  // Steering: the nose turns faster at moderate speed, less at a crawl
  // and a little less flat out. Drifting is steering hard while fast.
  const steerAuthority = clamp(vf / 190, -1, 1);
  const yaw = input.steer * CAR.steerRate * steerAuthority * (1 - Math.min(0.42, Math.abs(vf) / 1500));
  car.heading += yaw * dt;

  car.drifting = Math.abs(input.steer) > 0.72 && vf > 300;
  let grip = car.drifting ? CAR.driftGrip : CAR.grip;
  if (car.offTrack) grip = 4.5;
  // Worn tyres hold the road worse: a bald set keeps 62% of a fresh
  // set's grip, so a driver who slides every corner ends the race
  // loose — and the pit lane is the only way back to fresh rubber.
  grip *= tyreGripFactor(car);
  vl *= Math.exp(-grip * dt);
  if (car.drifting) vl += input.steer * 55 * dt;

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = nfx * vf + nrx * vl;
  car.vy = nfy * vf + nry * vl;
  car.vf = vf;
  car.vl = vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // The verge: past it, push the car back and scrape speed. Inside the
  // pit window the verge is the lane's outer edge, not the road's, so a
  // car can run the whole lane without being shoved back onto the road.
  const after = circuit.nearest(car.x, car.y, car.sample);
  car.sample = after.index;
  car.arc = after.s;
  const verge = pitVerge(after.s, after.lateral);
  car.scraped = false;
  if (Math.abs(after.lateral) > verge) {
    const side = Math.sign(after.lateral);
    const nx = -after.ty;
    const ny = after.tx;
    car.x = after.px + nx * side * verge;
    car.y = after.py + ny * side * verge;
    const outward = car.vx * nx * side + car.vy * ny * side;
    if (outward > 0) {
      car.vx -= nx * side * outward * 1.4;
      car.vy -= ny * side * outward * 1.4;
    }
    car.vf *= 0.86;
    car.scraped = true;
  }
}

// Advance a car's race progress from its nearest sample, and report lap
// crossings. Returns the lap times completed by this step, if any.
export function trackProgress(car, raceTime, totalLaps, trackLength) {
  const deltaIdx = ((car.sample - car._lastSample + circuit.count * 3 / 2) % circuit.count) - circuit.count / 2;
  car._lastSample = car.sample;
  if (Math.abs(deltaIdx) > 90) return [];
  car.race += deltaIdx * circuit.spacing;
  // Laps count from the grid, not from the start line: the cars begin
  // just behind the line, so the run up to it is not a lap.
  const laps = Math.floor((car.race - car.startRace) / trackLength);
  const done = [];
  while (car.laps < laps && car.laps < totalLaps) {
    car.laps += 1;
    const lapTime = raceTime - car.lapStart;
    car.lapStart = raceTime;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    done.push({ lap: car.laps, time: lapTime });
  }
  return done;
}

// Push two overlapping cars apart and trade a little speed between them.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = CAR.radius * 2 - 4;
  if (dist >= min || dist === 0) return 0;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (min - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing > 0) {
    const kick = closing * 0.45;
    a.vx -= nx * kick;
    a.vy -= ny * kick;
    b.vx += nx * kick;
    b.vy += ny * kick;
    return closing;
  }
  return 0;
}
