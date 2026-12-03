// Slipstream: tuck in behind a rival and the air does some of the work.
//
// A car running close behind another on the same stretch of road meets
// less drag, so its top speed climbs a little — the tow that lets a
// chaser sit on a rival's gearbox down the straight and pounce at the
// braking zone. The gap has to be close but not touching, the cars
// have to be pointing the same way, and it only pays off at speed:
// crawling behind someone through a hairpin buys nothing.
//
// The tow is worth 6% of top speed. It applies to every car, rivals
// included, so the field stays bunched and a rival can tow the player
// just as the player can tow a rival.

export const SLIP = {
  // The tow works from a car length behind the leader's tail to about
  // three car lengths back; closer than that is a collision, further
  // is clean air again.
  minGap: 40,
  maxGap: 170,
  // The chaser has to be roughly on the leader's line, not a lane over.
  lateral: 60,
  // No tow below racing speed: the hairpins are too slow for it.
  minSpeed: 300,
  // Top-speed multiplier while in the tow.
  boost: 1.06,
};

// The car directly ahead of `car`, if one is close enough to tow from,
// else null. The gap is measured along the chaser's nose and across
// it, so a car on a parallel leg of the circuit never counts as
// ahead — only a car genuinely up the road in front does.
export function slipstreamFor(car, cars) {
  if (Math.abs(car.vf) < SLIP.minSpeed) return null;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;
  let best = null;
  let bestGap = Infinity;
  for (const other of cars) {
    if (other === car || other.finished) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const forward = dx * fx + dy * fy;
    if (forward < SLIP.minGap || forward > SLIP.maxGap) continue;
    const sideways = Math.abs(dx * rx + dy * ry);
    if (sideways > SLIP.lateral) continue;
    if (forward < bestGap) {
      bestGap = forward;
      best = other;
    }
  }
  return best;
}
