// A race car: player or rival. Physics is arcade, not simulation: a forward
// speed along the heading, a velocity that chases the heading with grip, and
// a drift state when the wheel is hard over at speed.

import { CAR, KMH, ROAD } from './settings.js';
import { nearestSample, arcAt, offRoadDepth, sampleAt } from './circuit.js';

export function makeVehicle(def) {
  return {
    name: def.name,
    color: def.color,
    dark: def.dark,
    hue: def.hue,
    skill: def.skill,
    line: def.line,
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    speed: 0, // forward speed along the heading, px/s
    boost: 100, // boost meter, 0..100
    boosting: false,
    spinning: 0, // seconds of lost control left
    drifting: false,
    offRoad: false,
    scraping: false,
    sample: 0, // nearest centreline sample
    s: 0, // arc distance along the loop
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    score: 0,
    place: 4,
    wrongWay: false,
    lastS: 0,
    prevS: 0,
    armed: false, // has crossed the line once since the green light
  };
}

export function placeOnGrid(car, pose) {
  car.x = pose.x;
  car.y = pose.y;
  car.angle = pose.angle;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.sample = nearestSample(car.x, car.y, 0).index;
  car.s = arcAt(car.sample);
  car.lastS = car.s;
  car.prevS = car.s;
  car.lap = 1;
  car.lapStart = 0;
  car.lapTimes = [];
  car.bestLap = null;
  car.finished = false;
  car.finishTime = null;
  car.score = 0;
  car.armed = false;
}

// One physics step. `drive` is { throttle 0..1, brake 0..1, steer -1..1,
// boost true/false }. `now` is the race clock, used for lap times.
export function stepVehicle(car, drive, dt) {
  const track = offRoadDepth(car.x, car.y, car.sample);
  car.sample = track.index;
  car.offRoad = track.depth > 0;
  car.scraping = track.depth > 26;

  // A spinning car answers to nothing until it settles.
  if (car.spinning > 0) {
    car.spinning -= dt;
    car.angle += 9 * dt;
    car.speed *= Math.max(0, 1 - 2.2 * dt);
  } else {
    const wantBoost = drive.boost && car.boost > 1 && car.speed > 60;
    car.boosting = wantBoost;
    const top = car.offRoad
      ? CAR.offRoadMaxSpeed
      : wantBoost
        ? CAR.boostMaxSpeed
        : CAR.maxSpeed;
    if (wantBoost) car.boost = Math.max(0, car.boost - CAR.boostDrain * dt);

    // Engine and brake.
    if (drive.throttle > 0 && car.speed < top) {
      car.speed += (wantBoost ? CAR.boostAccel : CAR.accel) * drive.throttle * dt;
    }
    if (drive.brake > 0) {
      car.speed -= CAR.brake * drive.brake * dt;
      if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;
    }
    // Air drag, and heavier drag on the grass.
    const drag = CAR.drag + (car.offRoad ? CAR.offRoadDrag : 0);
    car.speed -= car.speed * drag * dt;
    if (car.speed > top) car.speed = Math.max(top, car.speed - 500 * dt);
    if (Math.abs(car.speed) < 4 && drive.throttle === 0) car.speed = 0;

    // Steering bites only with speed, and reverses when reversing.
    const bite = Math.max(-1, Math.min(1, car.speed / 220));
    const hardTurn = Math.abs(drive.steer) > 0.7 && Math.abs(car.speed) > 300;
    car.drifting = hardTurn;
    car.angle += drive.steer * CAR.steerRate * bite * dt;
  }

  // The velocity chases the heading: full grip on the road, a loose slide
  // while drifting, so a hard turn leaves a slide and a skid mark.
  const grip = car.drifting ? CAR.driftGrip : CAR.grip;
  const hx = Math.cos(car.angle);
  const hy = Math.sin(car.angle);
  const tx = hx * car.speed;
  const ty = hy * car.speed;
  const k = 1 - Math.exp(-grip * dt);
  car.vx += (tx - car.vx) * k;
  car.vy += (ty - car.vy) * k;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // A soft fence at the edge: past the grass, the barrier pushes the car
  // back and scrubs its speed instead of letting it leave the world.
  const after = offRoadDepth(car.x, car.y, car.sample);
  car.sample = after.index;
  if (after.depth > 30) {
    const near = nearestSample(car.x, car.y, car.sample);
    const s = sampleAt(near.index);
    const dx = car.x - s.x;
    const dy = car.y - s.y;
    const len = Math.hypot(dx, dy) || 1;
    const push = after.depth - 30;
    car.x -= (dx / len) * push;
    car.y -= (dy / len) * push;
    car.speed *= 0.82;
    car.vx *= 0.82;
    car.vy *= 0.82;
  }

  car.s = arcAt(car.sample);
  return car;
}

// Two cars bumping: push apart and trade a little speed.
export function collideVehicles(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = CAR.radius * 2;
  if (dist === 0 || dist >= min) return;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (min - dist) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const push = 26;
  a.vx -= nx * push;
  a.vy -= ny * push;
  b.vx += nx * push;
  b.vy += ny * push;
  a.speed *= 0.96;
  b.speed *= 0.96;
}

export function speedKmh(car) {
  return Math.abs(car.speed) * KMH;
}

// The finish-line crossing for lap counting lives here so the race loop
// stays readable: returns 'lap' when the car completes a lap, 'wrong' when
// it crosses the line backwards, null otherwise.
export function lapEvent(car, totalLength) {
  const ds = car.s - car.lastS;
  car.lastS = car.s;
  if (ds < -totalLength * 0.5) return 'lap'; // wrapped forward past the line
  if (ds > totalLength * 0.5) return 'wrong'; // wrapped backwards
  return null;
}
