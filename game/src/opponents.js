// Rival drivers: each follows the centreline on its own racing line, brakes
// early for corners, and rubber-bands gently so the field stays close for a
// whole race instead of spreading out.

import { CAR } from './settings.js';
import { sampleAt, circuitLength } from './circuit.js';

// How far ahead a rival aims, in centreline samples.
function lookahead(car) {
  return Math.round(16 + Math.abs(car.speed) * 0.045);
}

// The sharpest bend coming up in the next stretch, as an absolute angle.
function bendAhead(car, span) {
  let worst = 0;
  for (let k = 0; k < span; k += 4) {
    const c = Math.abs(sampleAt(car.sample + k).bend);
    if (c > worst) worst = c;
  }
  return worst;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// One rival's control input for this step. `playerProgress` is the player's
// lap * circuitLength + s, used for rubber-banding. `oil` is the list of oil
// slicks, which the rival steers around when one lies on its line.
export function driveOpponent(car, playerProgress, oil) {
  const aim = sampleAt(car.sample + lookahead(car));
  const nx = Math.cos(aim.angle + Math.PI / 2);
  const ny = Math.sin(aim.angle + Math.PI / 2);
  let tx = aim.x + nx * car.line;
  let ty = aim.y + ny * car.line;
  // Dodge an oil slick sitting on the aim point: push the target away from it.
  if (oil) {
    for (const slick of oil) {
      const d = Math.hypot(tx - slick.x, ty - slick.y);
      if (d < 120 && d > 1) {
        tx += ((tx - slick.x) / d) * 70;
        ty += ((ty - slick.y) / d) * 70;
      }
    }
  }
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(wantAngle, car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corners reward braking early: the sharper the bend ahead, the slower
  // the target speed. A rival that misses the braking point runs wide.
  const bend = bendAhead(car, 60);
  let target = CAR.maxSpeed * car.skill * (1 - Math.min(0.55, bend * 0.85));
  if (car.offRoad) target = Math.min(target, CAR.offRoadMaxSpeed * 0.9);

  // Rubber-band: a rival left behind finds a little extra pace, one pulling
  // away eases off, so the field stays close for the whole race.
  const myProgress = (car.lap - 1) * circuitLength + car.s;
  const gap = playerProgress - myProgress;
  if (gap > 500) target *= 1.09;
  else if (gap > 200) target *= 1.04;
  else if (gap < -500) target *= 0.93;
  else if (gap < -200) target *= 0.97;

  const speed = Math.abs(car.speed);
  const throttle = speed < target ? 1 : 0;
  const brake = speed > target * 1.12 || (bend > 0.5 && speed > 380) ? 1 : 0;
  const boost = car.boost > 90 && bend < 0.12 && speed > 320;

  return { throttle, brake, steer, boost };
}

// Re-seed a rival after a spin so it rejoins the road instead of circling.
export function recoverOpponent(car) {
  const near = sampleAt(car.sample);
  car.x = near.x;
  car.y = near.y;
  car.angle = near.angle;
  car.vx = 0;
  car.vy = 0;
  car.speed = 120;
  car.spinning = 0;
}
