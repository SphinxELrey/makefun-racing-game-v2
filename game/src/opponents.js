// Rival drivers: each one chases a point ahead of itself on its own
// racing line, brakes for corners by their radius, and rubber-bands
// gently so the field never strings out. The same function also drives
// the player car in autopilot mode, which is how the game is playtested.

import { clamp, circuit, wrapAngle } from './circuit.js';

// How far ahead a rival looks, and how it picks a cornering speed from
// the road's curvature: a corner of radius r is taken at about
// sqrt(lateral grip * r), clamped to a sensible band.
function cornerSpeed(curvature, skill) {
  const k = Math.abs(curvature);
  const radius = 1 / Math.max(k, 0.0004);
  return clamp(Math.sqrt(920 * radius), 245, 645) * skill;
}

export function driveRival(car, player, dt) {
  const lookAhead = 150 + Math.max(0, car.vf) * 0.42;
  const target = circuit.pointAt(car.arc + lookAhead);
  // Slide the target sideways onto this driver's preferred line.
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * car.driver.line;
  const ty = target.y + ny * car.driver.line;

  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(wrapAngle(desired - car.heading) * 2.4, -1, 1);

  // Brake for the corner coming up, not the one already under the nose.
  const coming = circuit.curvatureAt(car.arc + 280);
  let targetSpeed = cornerSpeed(coming, car.driver.skill);

  // Rubber-banding: a rival far behind the player hurries, one far ahead
  // eases off, so the field stays close for a whole race.
  if (player && player !== car) {
    const gap = player.race - car.race;
    if (gap > 450) targetSpeed *= 1.09;
    else if (gap < -450) targetSpeed *= 0.94;
  }

  const up = car.vf < targetSpeed;
  const down = car.vf > targetSpeed + 40;
  const straight = Math.abs(coming) < 0.0006;
  const boost = straight && car.boost > 85 && car.vf > 380;
  return { up, down, steer, boost };
}

// The player's autopilot: same racing line, but it chases the car ahead
// instead of rubber-banding to itself.
export function driveAutopilot(car, rivals) {
  const input = driveRival(car, null, 0);
  // Overtake bias: aim a little to the side of the car directly ahead.
  let nearest = null;
  let nearestGap = Infinity;
  for (const other of rivals) {
    const gap = other.race - car.race;
    if (gap > 0 && gap < nearestGap) {
      nearestGap = gap;
      nearest = other;
    }
  }
  if (nearest && nearestGap < 260) {
    input.steer = clamp(input.steer + (nearest.x < car.x ? 0.35 : -0.35) * 0.4, -1, 1);
  }
  return input;
}
