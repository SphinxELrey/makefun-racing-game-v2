// Wet-track weather: light rain, droplet ripples, tyre spray and the
// reflections a wet night track throws back at the floodlights and the
// headlights. Purely visual — it never touches handling, laps or rivals.
//
// Rain falls in screen space so it reads over the whole frame; ripples,
// spray and reflections live in world space on the asphalt. The HUD is
// drawn after the rain, so no drop ever crosses the lap counter or the
// speed readout.

import { VIEW } from './settings.js';
import { circuit } from './circuit.js';
import { makeRng } from './rng.js';

const RAIN_COUNT = 120;
const RIPPLE_COUNT = 24;
const SPRAY_MAX = 140;

function mod(v, m) {
  return ((v % m) + m) % m;
}

export class WetWeather {
  constructor() {
    // The rain field is seeded once, so every run opens on the same
    // drizzle; each drop's fall is a pure function of animation time,
    // which keeps the rain moving even in a frozen screenshot scene.
    const rng = makeRng(20261203);
    this.drops = [];
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.drops.push({
        fx: rng.next(),
        fy: rng.next(),
        len: rng.range(11, 24),
        speed: rng.range(640, 1080),
        slant: rng.range(-0.16, -0.06),
        alpha: rng.range(0.10, 0.26),
        wide: rng.next() < 0.18,
      });
    }
    // Ripples live on the road: each one is an arc position and a
    // lateral offset, re-dealt to a fresh spot every time it fades.
    this.ripples = [];
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      this.ripples.push({
        arc: rng.range(0, circuit.length),
        lateral: rng.range(-78, 78),
        born: -rng.range(0, 1.2),
        period: rng.range(0.9, 1.5),
      });
    }
    this.puffs = [];
    this._sprayTimer = 0;
  }

  // Spray puffs die with a restart; the rain and the ripples keep
  // their rhythm, so a fresh race still opens on a wet track.
  reset() {
    this.puffs.length = 0;
    this._sprayTimer = 0;
  }

  update(dt, game) {
    // Ripples fade and reappear at a new spot on the road.
    for (const r of this.ripples) {
      if (game.animTime - r.born > r.period) {
        r.arc = Math.random() * circuit.length;
        r.lateral = (Math.random() - 0.5) * 156;
        r.born = game.animTime;
        r.period = 0.9 + Math.random() * 0.6;
      }
    }
    // Tyre spray: a mist plume off the rear wheels of any car moving
    // fast enough to throw water, player or rival alike.
    this._sprayTimer -= dt;
    if (this._sprayTimer <= 0) {
      this._sprayTimer = 0.045;
      for (const car of game.cars) {
        if (Math.abs(car.vf) < 230) continue;
        const back = 40;
        const bx = car.x - Math.cos(car.heading) * back;
        const by = car.y - Math.sin(car.heading) * back;
        const nx = -Math.sin(car.heading);
        const ny = Math.cos(car.heading);
        for (const side of [-15, 15]) {
          const spread = (Math.random() - 0.5) * 46;
          this.puffs.push({
            x: bx + nx * side,
            y: by + ny * side,
            vx: -Math.cos(car.heading) * (70 + Math.random() * 90) + nx * spread,
            vy: -Math.sin(car.heading) * (70 + Math.random() * 90) + ny * spread,
            life: 0.55 + Math.random() * 0.2,
            maxLife: 0.75,
            size: 7 + Math.random() * 6,
          });
        }
      }
      if (this.puffs.length > SPRAY_MAX) {
        this.puffs.splice(0, this.puffs.length - SPRAY_MAX);
      }
    }
    for (const p of this.puffs) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 1.6;
      p.vy *= 1 - dt * 1.6;
      p.life -= dt;
    }
    this.puffs = this.puffs.filter((p) => p.life > 0);
  }

  // Floodlight reflections: from each pole a warm smear stretches
  // across the wet asphalt toward the centre line and past it, with a
  // brighter pool where the light first meets the road, shimmering
  // slowly so the wet surface feels alive.
  drawFloodReflections(ctx, game) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // At dusk the floodlights burn warmer, and the wet road throws
    // that warmer orange back.
    const amber = game.lighting === 'dusk' ? '255, 148, 58' : '255, 186, 92';
    game.lights.forEach((light, i) => {
      const near = circuit.nearestAny(light.x, light.y);
      const dir = Math.atan2(near.py - light.y, near.px - light.x);
      const reach = near.dist + 190;
      const shimmer = 0.85 + 0.15 * Math.sin(game.animTime * 2.6 + i * 1.7);
      ctx.save();
      ctx.translate(light.x, light.y);
      ctx.rotate(dir);
      const streak = ctx.createLinearGradient(0, 0, reach, 0);
      streak.addColorStop(0, `rgba(${amber}, ${0.13 * shimmer})`);
      streak.addColorStop(0.55, `rgba(${amber}, ${0.07 * shimmer})`);
      streak.addColorStop(1, `rgba(${amber}, 0)`);
      ctx.fillStyle = streak;
      ctx.beginPath();
      ctx.moveTo(0, -46);
      ctx.lineTo(reach, -26);
      ctx.lineTo(reach, 26);
      ctx.lineTo(0, 46);
      ctx.closePath();
      ctx.fill();
      // The hot core of the reflection, narrower and brighter.
      const core = ctx.createLinearGradient(0, 0, reach * 0.8, 0);
      core.addColorStop(0, `rgba(${amber}, ${0.10 * shimmer})`);
      core.addColorStop(1, `rgba(${amber}, 0)`);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(reach * 0.8, -9);
      ctx.lineTo(reach * 0.8, 9);
      ctx.lineTo(0, 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // The pool where the light first lands on the road.
      const pool = ctx.createRadialGradient(near.px, near.py, 4, near.px, near.py, 120);
      pool.addColorStop(0, `rgba(${amber}, ${0.10 * shimmer})`);
      pool.addColorStop(1, `rgba(${amber}, 0)`);
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.ellipse(near.px, near.py, 120, 64, dir, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  // Headlight reflections on the wet road: a long, thin, brighter
  // mirror of the beam that wavers as the car moves, plus a short red
  // smear behind a braking car from its flaring taillights.
  drawHeadlightWet(ctx, game) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const car of game.cars) {
      const shimmer = 0.9 + 0.1 * Math.sin(game.animTime * 6 + car.gridSlot * 2.3);
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.heading);
      const mirror = ctx.createLinearGradient(50, 0, 430, 0);
      mirror.addColorStop(0, `rgba(255, 216, 150, ${0.16 * shimmer})`);
      mirror.addColorStop(0.6, `rgba(255, 198, 110, ${0.07 * shimmer})`);
      mirror.addColorStop(1, 'rgba(255, 190, 90, 0)');
      ctx.fillStyle = mirror;
      ctx.beginPath();
      ctx.moveTo(50, -7);
      ctx.lineTo(430, -16);
      ctx.lineTo(430, 16);
      ctx.lineTo(50, 7);
      ctx.closePath();
      ctx.fill();
      // The wavering edge of the mirror: two faint lines that drift
      // with the shimmer so the reflection never looks painted on.
      for (let i = 0; i < 2; i++) {
        const wob = Math.sin(game.animTime * 5 + car.gridSlot * 2.1 + i * 2.6);
        ctx.strokeStyle = `rgba(255, 226, 165, ${(0.08 + 0.04 * wob) * shimmer})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(80 + i * 130, -20 - i * 6 + wob * 4);
        ctx.lineTo(160 + i * 130, -26 - i * 8 + wob * 4);
        ctx.stroke();
      }
      if (car.braking) {
        const tail = ctx.createLinearGradient(-50, 0, -210, 0);
        tail.addColorStop(0, 'rgba(255, 70, 45, 0.14)');
        tail.addColorStop(1, 'rgba(255, 50, 30, 0)');
        ctx.fillStyle = tail;
        ctx.beginPath();
        ctx.moveTo(-50, -8);
        ctx.lineTo(-210, -18);
        ctx.lineTo(-210, 18);
        ctx.lineTo(-50, 8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // Droplet ripples: thin rings that grow and fade where the rain
  // lands on the road, squashed a little so they sit on the asphalt.
  drawRipples(ctx, game) {
    ctx.save();
    for (const r of this.ripples) {
      const age = (game.animTime - r.born) / r.period;
      if (age < 0 || age > 1) continue;
      const spot = circuit.pointAt(r.arc);
      const nx = -Math.sin(spot.angle);
      const ny = Math.cos(spot.angle);
      const x = spot.x + nx * r.lateral;
      const y = spot.y + ny * r.lateral;
      const rad = 5 + age * 27;
      ctx.strokeStyle = `rgba(190, 208, 235, ${(1 - age) * 0.30})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, y, rad, rad * 0.6, spot.angle, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The spray plume itself: soft grey-blue puffs that billow out
  // behind the rear wheels, grow as they age and thin to nothing.
  drawSpray(ctx) {
    ctx.save();
    for (const p of this.puffs) {
      const a = Math.max(0, p.life / p.maxLife);
      const grow = 1 + (1 - a) * 1.9;
      ctx.fillStyle = `rgba(168, 188, 214, ${a * 0.20})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * grow, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // The rain itself, in screen space: fine diagonal streaks slanting
  // with the wind, falling past the world and the vignette but under
  // the HUD, so the interface always stays crisp.
  drawRain(ctx, game) {
    const t = game.animTime;
    ctx.save();
    ctx.lineCap = 'round';
    for (const d of this.drops) {
      const y = mod(d.fy * VIEW.height + t * d.speed, VIEW.height + 60) - 30;
      const x = mod(d.fx * VIEW.width + t * d.speed * d.slant, VIEW.width + 60) - 30;
      ctx.strokeStyle = `rgba(188, 204, 234, ${d.alpha})`;
      ctx.lineWidth = d.wide ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - d.slant * d.len * 2.4, y - d.len);
      ctx.stroke();
    }
    ctx.restore();
  }
}
