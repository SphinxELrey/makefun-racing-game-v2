// All canvas drawing: the photographic night world, the cars, the HUD
// and the screens. The game owns the state; this module only reads it.
//
// The camera follows the player. The world is drawn in world space, the
// interface in screen space, and the two never mix.

import { WORLD, ROAD_HALF, TOTAL_LAPS, VIEW, BOOST } from './settings.js';
import { circuit } from './circuit.js';
import { lightingOf, drawDuskHorizon } from './dusk.js';
import { pitGeometry, pitPointAt, pitPathPoints } from './pitlane.js';
import {
  championshipStandings,
  championshipChampion,
  championshipIsFinalRound,
  championshipRoute,
} from './championship.js';
import { tyreState } from './tyres.js';

function fmtTime(s) {
  if (s === null || s === undefined || !Number.isFinite(s)) return '--:--.--';
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${m}:${sec.toFixed(2).padStart(5, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function starPath(ctx, x, y, r, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export class Painter {
  constructor(canvas, assets) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.images = assets.images;
    this.carArt = assets.carArt;
    this.grassPat = this.ctx.createPattern(this.images.grass, 'repeat');
    this.asphaltPat = this.ctx.createPattern(this.images.asphalt, 'repeat');
    this.rebuildTrack();
  }

  // The road as one path, built from the active circuit's sampled
  // centre line. Called once at load and again whenever the title
  // screen switches circuits, so the road, the finish line and the
  // minimap all follow the new layout.
  rebuildTrack() {
    const { xs, ys, count } = circuit.samples();
    const path = new Path2D();
    path.moveTo(xs[0], ys[0]);
    for (let i = 1; i < count; i++) path.lineTo(xs[i], ys[i]);
    path.closePath();
    this.trackPath = path;
    // The finish line: a chequered band across the road at arc 0.
    this.finishSpot = circuit.pointAt(0);
    // The pit lane's own path, for painting and the minimap, and the
    // sign board that stands beside its entry.
    const pitPts = pitPathPoints();
    const pitPath = new Path2D();
    pitPath.moveTo(pitPts[0].x, pitPts[0].y);
    for (let i = 1; i < pitPts.length; i++) pitPath.lineTo(pitPts[i].x, pitPts[i].y);
    this.pitPath = pitPath;
    const g = pitGeometry();
    this.pitSign = pitPointAt(g.entry + 40, g.offset + 105);
  }

  draw(game) {
    const ctx = this.ctx;
    const cam = game.camera;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#04060d';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    ctx.translate(VIEW.width / 2 - cam.x, VIEW.height / 2 - cam.y);
    this.drawWorld(game);
    ctx.restore();
    this.drawVignette(game);
    // The dusk sky glow, over the world and under the HUD.
    if (game.lighting === 'dusk') drawDuskHorizon(this.ctx);
    // Rain over the world, under the interface: the HUD never gets wet.
    game.weather.drawRain(this.ctx, game);
    this.drawHud(game);
    this.drawOverlays(game);
  }

  drawWorld(game) {
    const ctx = this.ctx;
    const cam = game.camera;
    const left = cam.x - VIEW.width / 2 - 80;
    const top = cam.y - VIEW.height / 2 - 80;
    // Grass everywhere the camera can see.
    ctx.fillStyle = this.grassPat;
    ctx.fillRect(left, top, VIEW.width + 160, VIEW.height + 160);
    // The road: white edge, asphalt, dashed centre line.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#dfe6ee';
    ctx.lineWidth = ROAD_HALF * 2 + 16;
    ctx.stroke(this.trackPath);
    ctx.strokeStyle = this.asphaltPat;
    ctx.lineWidth = ROAD_HALF * 2;
    ctx.stroke(this.trackPath);
    ctx.strokeStyle = 'rgba(255, 214, 110, 0.85)';
    ctx.lineWidth = 5;
    ctx.setLineDash([30, 34]);
    ctx.stroke(this.trackPath);
    ctx.setLineDash([]);
    this.drawFinishLine();
    this.drawPitLane();
    // A breath of tint over the ground, before the cars go on: cool
    // night blue, or warm dusk purple.
    ctx.fillStyle = lightingOf(game).wash;
    ctx.fillRect(left, top, VIEW.width + 160, VIEW.height + 160);
    this.drawGrandstand();
    this.drawCrowd(game);
    for (const tree of game.trees) this.drawTree(tree);
    for (const stack of game.tyres) this.drawTyreStack(stack);
    this.drawLights(game);
    game.weather.drawFloodReflections(this.ctx, game);
    for (const slick of game.slicks) this.drawSlick(slick);
    for (const star of game.stars) {
      if (!star.taken) this.drawStar(star, game.animTime);
    }
    this.drawRubber(game);
    this.drawSkids(game);
    this.drawParticles(game);
    game.weather.drawRipples(this.ctx, game);
    this.drawHeadlights(game);
    game.weather.drawHeadlightWet(this.ctx, game);
    this.drawGhost(game);
    for (const car of game.cars) this.drawCar(car, game);
    game.weather.drawSpray(this.ctx);
  }

  // The time-trial ghost: the player's own best lap, replayed as a
  // translucent hologram car. It is drawn before the real cars, so the
  // player is always on top where the two lines cross, and it carries
  // no headlights, no name tag and a pale ring — it can never be
  // mistaken for a car you can hit.
  drawGhost(game) {
    const pose = game.ghostPose;
    if (!pose) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.heading);
    ctx.globalAlpha = 0.45;
    ctx.shadowColor = '#7fd4ff';
    ctx.shadowBlur = 18;
    ctx.drawImage(this.carArt.nova, -46, -24, 92, 48);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pose.x, pose.y, 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7fd4ff';
    ctx.fillText('GHOST', pose.x, pose.y - 42);
    ctx.restore();
  }

  drawFinishLine() {
    const ctx = this.ctx;
    const spot = this.finishSpot;
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.rotate(spot.angle);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 8; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#f4f4f4' : '#111116';
        ctx.fillRect(-12 + row * 12, -ROAD_HALF + col * 24, 12, 24);
      }
    }
    ctx.restore();
  }

  // The pit lane: its own strip of asphalt beside the main straight, a
  // dashed centre line, a solid outer edge, PIT painted on the road and
  // a sign board at the entry — the trade-off is visible before the
  // driver ever turns in.
  drawPitLane() {
    const ctx = this.ctx;
    const g = pitGeometry();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = this.asphaltPat;
    ctx.lineWidth = g.half * 2;
    ctx.stroke(this.pitPath);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 22]);
    ctx.stroke(this.pitPath);
    ctx.setLineDash([]);
    // A solid white line along the lane's outer edge.
    const edge = new Path2D();
    const pts = [];
    for (let s = g.entry; s <= g.exit; s += 24) pts.push(pitPointAt(s, g.offset + g.half + 4));
    pts.push(pitPointAt(g.exit, g.offset + g.half + 4));
    edge.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) edge.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 4;
    ctx.stroke(edge);
    // PIT painted on the asphalt just past the entry.
    const mark = pitPointAt(g.entry + 260);
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.angle);
    ctx.font = '800 46px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fillText('PIT', 0, 0);
    ctx.restore();
    // The sign board beside the entry.
    const sign = this.pitSign;
    ctx.save();
    ctx.translate(sign.x, sign.y);
    ctx.rotate(sign.angle);
    ctx.fillStyle = '#0a1424';
    rounded(ctx, -62, -32, 124, 64, 8);
    ctx.fill();
    ctx.strokeStyle = '#ffd94a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd94a';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('PIT', 0, -8);
    ctx.fillStyle = '#cfe3f5';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('LIMIT 90', 0, 16);
    ctx.restore();
  }

  drawGrandstand() {
    const ctx = this.ctx;
    // The stand belongs to the active circuit: Starlight's long stand
    // on its main straight, Harbour's shorter one on its own.
    const g = circuit.grandstand;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(-g.w / 2 + 10, -g.h / 2 + 12, g.w, g.h);
    ctx.drawImage(this.images.grandstand, -g.w / 2, -g.h / 2, g.w, g.h);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
    ctx.restore();
    // Warm spill from the stand's own lights.
    const glow = ctx.createRadialGradient(g.x, g.y + 130, 40, g.x, g.y + 130, 520);
    glow.addColorStop(0, 'rgba(255, 180, 80, 0.10)');
    glow.addColorStop(1, 'rgba(255, 180, 80, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(g.x - 560, g.y - 420, 1120, 1100);
  }

  // The crowd: a photographic stand of fans along the outside of the
  // main straight, past the pit lane, with a row of pennant flags
  // waving on the fence — the straight feels watched. The photo's
  // crowd fills its top ~70% with the fence at the bottom of that
  // band, so the strip is flipped to put the fence on the road side.
  drawCrowd(game) {
    const ctx = this.ctx;
    const g = pitGeometry();
    const img = this.images.crowd;
    const TILE = 360; // px of road per photo tile
    const DEPTH = 130; // crowd strip depth, lateral
    const LAT = 285; // strip centre, clear of the pit lane's outer edge
    const sh = img.height * 0.7;
    // Each tile takes a different slice of the photo, so the strip
    // never repeats one bright-to-dark sweep down the straight.
    const srcW = img.width / 3;
    for (let s = 120, i = 0; s < g.exit + 120; s += TILE, i++) {
      const a = circuit.pointAt(s);
      const b = circuit.pointAt(s + TILE);
      const nx = -Math.sin(a.angle);
      const ny = Math.cos(a.angle);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const sx = (i * 613) % (img.width - srcW);
      ctx.save();
      ctx.translate((a.x + b.x) / 2 + nx * LAT, (a.y + b.y) / 2 + ny * LAT);
      ctx.rotate(a.angle);
      ctx.drawImage(img, sx, 0, srcW, sh, -len / 2, DEPTH / 2, len, -DEPTH);
      ctx.restore();
    }
    // Pennant flags along the fence, tips swaying in the slipstream.
    const FLAG_COLORS = ['#ffd94a', '#ff4d6d', '#35c8ff', '#4dff7a', '#ff8a3c'];
    for (let s = 200, i = 0; s < g.exit + 40; s += 170, i++) {
      const p = circuit.pointAt(s);
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const wave = Math.sin(game.animTime * 2.4 + i * 0.9) * 8;
      ctx.save();
      ctx.translate(p.x + nx * (LAT - DEPTH / 2 - 4), p.y + ny * (LAT - DEPTH / 2 - 4));
      ctx.rotate(p.angle);
      ctx.fillStyle = '#20242e';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = FLAG_COLORS[i % FLAG_COLORS.length];
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(5, 0);
      ctx.lineTo(wave, 30);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawTree(tree) {
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(this.images.tree, tree.x - tree.r, tree.y - tree.r, tree.r * 2, tree.r * 2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawTyreStack(stack) {
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.arc(stack.x, stack.y, stack.r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(this.images.tyres, stack.x - stack.r, stack.y - stack.r, stack.r * 2, stack.r * 2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stack.x, stack.y, stack.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawLights(game) {
    const ctx = this.ctx;
    const lamp = lightingOf(game);
    for (const light of game.lights) {
      const hx = light.x;
      const hy = light.y - 54;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(hx, hy, 6, hx, hy, 120);
      glow.addColorStop(0, `rgba(${lamp.flood}, 0.34)`);
      glow.addColorStop(1, `rgba(${lamp.flood}, 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(hx - 130, hy - 130, 260, 260);
      ctx.restore();
      ctx.strokeStyle = '#141c2e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(light.x, light.y);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = lamp.floodHead;
      ctx.beginPath();
      ctx.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbe8';
      ctx.beginPath();
      ctx.arc(hx, hy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Headlight beams: one warm cone per car, thrown forward along its
  // heading onto the asphalt, with a soft pool under the nose and a
  // slow shimmer so the light feels alive on the road.
  drawHeadlights(game) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const car of game.cars) {
      const shimmer = 0.9 + 0.1 * Math.sin(game.animTime * 7 + car.gridSlot * 1.9);
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.heading);
      // The long beam: a soft wedge that widens and fades with distance.
      const beam = ctx.createLinearGradient(28, 0, 400, 0);
      beam.addColorStop(0, `rgba(255, 205, 120, ${0.32 * shimmer})`);
      beam.addColorStop(0.55, `rgba(255, 190, 95, ${0.15 * shimmer})`);
      beam.addColorStop(1, 'rgba(255, 180, 80, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(28, -16);
      ctx.lineTo(400, -96);
      ctx.lineTo(400, 96);
      ctx.lineTo(28, 16);
      ctx.closePath();
      ctx.fill();
      // A hotter core inside the beam, tighter and brighter.
      const core = ctx.createLinearGradient(28, 0, 320, 0);
      core.addColorStop(0, `rgba(255, 226, 160, ${0.28 * shimmer})`);
      core.addColorStop(1, 'rgba(255, 200, 110, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(28, -9);
      ctx.lineTo(320, -42);
      ctx.lineTo(320, 42);
      ctx.lineTo(28, 9);
      ctx.closePath();
      ctx.fill();
      // The pool of light right under the nose.
      const pool = ctx.createRadialGradient(70, 0, 4, 70, 0, 150);
      pool.addColorStop(0, `rgba(255, 205, 120, ${0.18 * shimmer})`);
      pool.addColorStop(1, 'rgba(255, 190, 95, 0)');
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.ellipse(70, 0, 150, 78, 0, 0, Math.PI * 2);
      ctx.fill();
      // Faint streaks that waver on the asphalt inside the beam.
      for (let i = 0; i < 3; i++) {
        const wob = Math.sin(game.animTime * 5 + car.gridSlot * 2.1 + i * 2.4);
        ctx.strokeStyle = `rgba(255, 220, 150, ${(0.09 + 0.05 * wob) * shimmer})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(90 + i * 95, -32 - i * 8);
        ctx.lineTo(150 + i * 95, -44 - i * 10);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  drawSlick(slick) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(slick.x, slick.y);
    ctx.rotate(slick.angle);
    ctx.fillStyle = '#07070d';
    ctx.beginPath();
    ctx.ellipse(0, 0, slick.rx, slick.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 100, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -3, slick.rx * 0.6, slick.ry * 0.45, 0, Math.PI * 1.1, Math.PI * 1.7);
    ctx.stroke();
    ctx.restore();
  }

  drawStar(star, t) {
    const ctx = this.ctx;
    const pulse = 1 + 0.1 * Math.sin(t * 3 + star.phase);
    ctx.save();
    ctx.shadowColor = '#ffbe2e';
    ctx.shadowBlur = 18;
    starPath(ctx, star.x, star.y, 17 * pulse);
    ctx.fillStyle = '#ffd94a';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ff9d00';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // The rubbered-in racing line: every slide lays permanent rubber,
  // so the corners carry a dark line where the field has been working
  // the tyres. Unlike the fading skid marks these never wash out —
  // they only grow, lap by lap, and they sit under the fresh skids.
  drawRubber(game) {
    const ctx = this.ctx;
    ctx.lineCap = 'round';
    for (const mark of game.rubberMarks) {
      const dx = Math.cos(mark.angle);
      const dy = Math.sin(mark.angle);
      const px = -dy;
      const py = dx;
      for (const side of [-15, 15]) {
        const x = mark.x + px * side;
        const y = mark.y + py * side;
        ctx.strokeStyle = 'rgba(5, 5, 9, 0.62)';
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - dx * 30, y - dy * 30);
        ctx.stroke();
      }
    }
  }

  drawSkids(game) {
    const ctx = this.ctx;
    ctx.lineCap = 'round';
    for (const mark of game.skidMarks) {
      const a = mark.life * 0.8;
      if (a <= 0.02) continue;
      const dx = Math.cos(mark.angle);
      const dy = Math.sin(mark.angle);
      const px = -dy;
      const py = dx;
      for (const side of [-15, 15]) {
        const x = mark.x + px * side;
        const y = mark.y + py * side;
        // A faint pale sheen first, so the dark rubber reads against
        // the dark asphalt, then the dark core of the track.
        ctx.strokeStyle = `rgba(180, 190, 210, ${a * 0.3})`;
        ctx.lineWidth = 13;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - dx * 34, y - dy * 34);
        ctx.stroke();
        ctx.strokeStyle = `rgba(4, 4, 8, ${a})`;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - dx * 34, y - dy * 34);
        ctx.stroke();
      }
    }
  }

  drawParticles(game) {
    const ctx = this.ctx;
    for (const p of game.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a * 0.85;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 + (1 - a) * 1.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawCar(car, game) {
    const ctx = this.ctx;
    const sprite = this.carArt[car.driver.id];
    ctx.save();
    ctx.translate(car.x, car.y);
    // The ground shadow, thrown to one side: the low dusk sun makes
    // it long and soft, the overhead night floods keep it short and
    // tight. Two nested ellipses so the edge fades instead of cutting.
    const sh = lightingOf(game).shadow;
    ctx.fillStyle = `rgba(8, 4, 18, ${sh.alpha * 0.45})`;
    ctx.beginPath();
    ctx.ellipse(sh.dx, sh.dy, 58 * sh.len, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(8, 4, 18, ${sh.alpha})`;
    ctx.beginPath();
    ctx.ellipse(sh.dx, sh.dy, 48 * sh.len, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.heading);
    if (car.boosting) {
      const flame = ctx.createRadialGradient(-52, 0, 2, -52, 0, 46);
      flame.addColorStop(0, 'rgba(255, 210, 90, 0.85)');
      flame.addColorStop(1, 'rgba(255, 120, 20, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.ellipse(-56, 0, 42, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowColor = car.driver.glow;
    ctx.shadowBlur = 16;
    ctx.drawImage(sprite, -46, -24, 92, 48);
    ctx.shadowBlur = 0;
    // Headlight dots at the nose, warm white, feeding the beam ahead.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-13, 13]) {
      const lamp = ctx.createRadialGradient(44, side, 1, 44, side, 12);
      lamp.addColorStop(0, 'rgba(255, 240, 200, 0.9)');
      lamp.addColorStop(1, 'rgba(255, 210, 130, 0)');
      ctx.fillStyle = lamp;
      ctx.beginPath();
      ctx.arc(44, side, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#fff3cf';
    for (const side of [-13, 13]) {
      ctx.beginPath();
      ctx.arc(44, side, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Taillights on the tail: two dim red dots at rest that flare hard
    // — a wide red bloom and a bright core — while the car brakes.
    const braking = car.braking;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-14, 14]) {
      const halo = ctx.createRadialGradient(-45, side, 1, -45, side, braking ? 36 : 12);
      halo.addColorStop(0, braking ? 'rgba(255, 64, 40, 0.95)' : 'rgba(255, 70, 50, 0.7)');
      halo.addColorStop(1, 'rgba(255, 40, 25, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(-45, side, braking ? 36 : 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = braking ? '#ff5040' : '#c22a20';
    for (const side of [-14, 14]) {
      ctx.beginPath();
      ctx.arc(-45, side, braking ? 5.5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Name tag above the roof.
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.strokeText(car.driver.name, car.x, car.y - 38);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(car.driver.name, car.x, car.y - 38);
  }

  drawVignette(game) {
    const ctx = this.ctx;
    const v = lightingOf(game).vignette;
    const g = ctx.createRadialGradient(
      VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.42,
      VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.95,
    );
    g.addColorStop(0, `rgba(${v}, 0)`);
    g.addColorStop(1, `rgba(${v}, 0.42)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  panel(x, y, w, h) {
    const ctx = this.ctx;
    rounded(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(5, 11, 22, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 200, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  drawHud(game) {
    const ctx = this.ctx;
    const player = game.cars[0];
    const speed = Math.max(0, Math.round(player.vf * 0.45));
    const lap = Math.min(player.laps + 1, TOTAL_LAPS);
    const pos = game.positionOf(player);

    ctx.textBaseline = 'alphabetic';
    // Speed, top left.
    this.panel(14, 14, 190, 76);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 42px system-ui, sans-serif';
    ctx.fillText(String(speed), 30, 56);
    ctx.fillStyle = '#9fb6cc';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('km/h', 138, 54);
    ctx.fillStyle = player.boosting ? '#ffd94a' : '#4dff7a';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(player.boosting ? 'BOOST!' : 'SPEED', 30, 80);
    // Lap, top centre.
    this.panel(VIEW.width / 2 - 150, 14, 300, 76);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 36px system-ui, sans-serif';
    ctx.fillText(`LAP ${lap}/${TOTAL_LAPS}`, VIEW.width / 2, 52);
    ctx.fillStyle = '#7fd4ff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(
      game.mode === 'trial'
        ? `TIME TRIAL · ${circuit.name}`
        : game.mode === 'champ' && game.championship
          ? `ROUND ${game.championship.round + 1}/3 · ${circuit.name}`
          : circuit.name,
      VIEW.width / 2, 76,
    );
    // Position and time, top right — in a time trial there is no field,
    // so the big number is the best lap instead of a position.
    this.panel(VIEW.width - 204, 14, 190, 76);
    ctx.textAlign = 'right';
    if (game.mode === 'trial') {
      const best = player.bestLap ?? game.ghostBest?.time ?? null;
      ctx.fillStyle = '#ffd94a';
      ctx.font = '800 36px system-ui, sans-serif';
      ctx.fillText(fmtTime(best), VIEW.width - 30, 52);
      ctx.fillStyle = '#cfe3f5';
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('BEST LAP', VIEW.width - 190, 76);
      ctx.textAlign = 'right';
      ctx.fillText(`TIME ${fmtTime(game.raceTime)}`, VIEW.width - 30, 76);
    } else {
      ctx.fillStyle = '#ffd94a';
      ctx.font = '800 36px system-ui, sans-serif';
      ctx.fillText(ordinal(pos), VIEW.width - 30, 52);
      ctx.fillStyle = '#cfe3f5';
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.fillText(`TIME ${fmtTime(game.raceTime)}`, VIEW.width - 30, 76);
    }
    // The pit badge, only while the player is in the lane: the
    // trade-off is on screen, not just on the road.
    if (player.inPit) {
      const blink = 0.7 + 0.3 * Math.sin(game.animTime * 5);
      this.panel(14, VIEW.height - 170, 210, 46);
      ctx.textAlign = 'left';
      ctx.globalAlpha = blink;
      ctx.fillStyle = '#ffd94a';
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText('PIT LANE', 28, VIEW.height - 148);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#cfe3f5';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText('BOOST + TYRES REFILLING', 28, VIEW.height - 130);
    }
    // The slipstream badge, only while the player rides a rival's tow:
    // the tow is on screen, not just in the speed. It shares the pit
    // badge's slot — the two never show together, because the pit
    // lane's speed limit is too slow for a tow.
    if (player.slip && !player.inPit) {
      const blink = 0.7 + 0.3 * Math.sin(game.animTime * 5);
      this.panel(14, VIEW.height - 170, 210, 46);
      ctx.textAlign = 'left';
      ctx.globalAlpha = blink;
      ctx.fillStyle = '#ffd94a';
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText('SLIPSTREAM', 28, VIEW.height - 148);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#cfe3f5';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText('TOWING A RIVAL · +6% TOP SPEED', 28, VIEW.height - 130);
    }
    // Boost meter and tyre gauge, bottom left: the boost bar on top,
    // the tread left underneath — green fresh, amber worn, red bald.
    this.panel(14, VIEW.height - 100, 210, 86);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cfe3f5';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(player.inPit ? 'BOOST · REFILLING IN PITS' : 'BOOST  [SPACE]', 28, VIEW.height - 76);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    rounded(ctx, 28, VIEW.height - 68, 182, 10, 5);
    ctx.fill();
    ctx.fillStyle = player.boost > 25 ? '#ffd94a' : '#ff5d5d';
    if (player.boost > 0.5) {
      rounded(ctx, 28, VIEW.height - 68, 182 * (player.boost / BOOST.max), 10, 5);
      ctx.fill();
      // Moving stripes over the fill while the pits refill it.
      if (player.inPit) {
        ctx.save();
        rounded(ctx, 28, VIEW.height - 68, 182 * (player.boost / BOOST.max), 10, 5);
        ctx.clip();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        const off = (game.animTime * 70) % 16;
        for (let x = 28 - 16 + off; x < 28 + 182; x += 16) ctx.fillRect(x, VIEW.height - 68, 6, 10);
        ctx.restore();
      }
    }
    // Tyres: the tread left as a bar, and the word for it — FRESH,
    // WORN or BALD. Bald tyres lose grip, and only the pit lane fits
    // a fresh set, so the bar says PIT! when it matters.
    const tyre = tyreState(player.tyreWear);
    ctx.fillStyle = tyre.color;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(
      player.tyreWear >= 70
        ? `TYRES · BALD ${Math.round(player.tyreWear)}% — PIT!`
        : `TYRES · ${tyre.label} ${Math.round(player.tyreWear)}%`,
      28, VIEW.height - 44,
    );
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    rounded(ctx, 28, VIEW.height - 36, 182, 10, 5);
    ctx.fill();
    const tread = 182 * (1 - player.tyreWear / 100);
    if (tread > 1) {
      ctx.fillStyle = tyre.color;
      rounded(ctx, 28, VIEW.height - 36, tread, 10, 5);
      ctx.fill();
    }
    this.drawMinimap(game);
    if (game.mode === 'trial' && game.state === 'racing') this.drawDelta(game);
    // The live championship table, top right under the position panel,
    // while a season race is running: every driver's points so far,
    // the player picked out in gold.
    if (game.mode === 'champ' && game.championship && game.state !== 'title') {
      this.drawChampStandings(game);
    }
    // The gap-times position tower, under the position panel — under
    // the championship table in a season race — while a race is on.
    // In a time trial there is no field, so there is no tower.
    if (game.mode !== 'trial' && (game.state === 'racing' || game.state === 'countdown')) {
      this.drawTower(game);
    }
    // Quiet hint, bottom centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(207, 227, 245, 0.5)';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText('P pause · M mute · R restart', VIEW.width / 2, VIEW.height - 10);
  }

  // The live delta against the best lap, under the lap counter: green
  // and ahead when the player is quicker than the ghost at this point
  // on the track, red and behind when they are not. With no best lap
  // yet there is no ghost to chase, and the strip says so.
  drawDelta(game) {
    const ctx = this.ctx;
    const w = 380;
    const h = 44;
    const x = VIEW.width / 2 - w / 2;
    const y = 100;
    this.panel(x, y, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    if (!game.ghost || game.delta === null || game.delta === undefined) {
      ctx.fillStyle = '#cfe3f5';
      ctx.font = '700 17px system-ui, sans-serif';
      ctx.fillText('NO GHOST YET — SET A BEST LAP', VIEW.width / 2, y + 29);
      return;
    }
    const ahead = game.delta <= 0;
    ctx.fillStyle = ahead ? '#4dff7a' : '#ff5d5d';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(
      `Δ ${ahead ? '−' : '+'}${Math.abs(game.delta).toFixed(2)}  ${ahead ? 'AHEAD' : 'BEHIND'}`,
      VIEW.width / 2, y + 30,
    );
  }

  // The live gap-times position tower, top right under the position
  // panel — under the championship table in a season race. The field
  // in running order, each row's gap to the car ahead in seconds: the
  // distance up the road divided by the chasing car's rolling speed,
  // so a battle for the lead reads as +0.14, not as a dot on a map.
  // The leader's row says LEADER, the player's row is picked out in
  // gold, and on the last lap the header turns gold and calls FINAL
  // LAP, so the callout stays on screen after the big centre flash
  // has gone.
  drawTower(game) {
    const ctx = this.ctx;
    const order = game.cars.slice().sort((a, b) => b.race - a.race);
    const player = game.cars[0];
    const finalLap = game.state === 'racing' && player.laps === TOTAL_LAPS - 1;
    const champ = game.mode === 'champ' && game.championship && game.state !== 'title';
    const w = 190;
    const x = VIEW.width - 14 - w;
    const y = champ ? 240 : 100;
    const rowH = 24;
    const h = (finalLap ? 56 : 36) + order.length * rowH + 8;
    this.panel(x, y, w, h);
    ctx.textAlign = 'left';
    if (finalLap) {
      ctx.fillStyle = '#ffd94a';
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText('★ FINAL LAP ★', x + 14, y + 23);
      ctx.fillStyle = '#9fb6cc';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText('POSITIONS · GAP TO CAR AHEAD', x + 14, y + 40);
    } else {
      ctx.fillStyle = '#ffd94a';
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.fillText('POSITIONS', x + 14, y + 22);
    }
    const top = y + (finalLap ? 56 : 36);
    order.forEach((car, i) => {
      const ry = top + i * rowH;
      const isPlayer = car === player;
      if (isPlayer) {
        ctx.fillStyle = 'rgba(255, 217, 74, 0.14)';
        rounded(ctx, x + 6, ry - 17, w - 12, 21, 6);
        ctx.fill();
      }
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(x + 20, ry - 5, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isPlayer ? '#ffd94a' : '#e8f2fb';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(`${i + 1}.  ${car.driver.name}`, x + 32, ry);
      ctx.textAlign = 'right';
      if (i === 0) {
        ctx.fillStyle = '#4dff7a';
        ctx.fillText('LEADER', x + w - 14, ry);
      } else {
        // The gap to the car ahead, in seconds: the distance up the
        // road over the chasing car's speed. The rolling average is
        // already smoothed, and the live speed covers a car still
        // accelerating off the grid; the 200 floor keeps a stopped
        // car from dividing by zero.
        const dist = order[i - 1].race - car.race;
        const speed = Math.max(car.avgSpeed, Math.abs(car.vf), 200);
        const gap = Math.max(0, dist) / speed;
        ctx.fillStyle = '#cfe3f5';
        ctx.fillText(`+${gap < 10 ? gap.toFixed(2) : gap.toFixed(1)}`, x + w - 14, ry);
      }
      ctx.textAlign = 'left';
    });
  }

  // The live championship table, top right under the position panel:
  // every driver's points so far in the season, the player picked out
  // in gold. The points shown are the season total before this race,
  // so the table never jumps while the cars are still racing.
  drawChampStandings(game) {    const ctx = this.ctx;
    const rows = championshipStandings(game.championship);
    const w = 190;
    const h = 34 + rows.length * 24;
    const x = VIEW.width - 14 - w;
    const y = 100;
    this.panel(x, y, w, h);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd94a';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText('CHAMPIONSHIP', x + 14, y + 22);
    ctx.font = '700 16px system-ui, sans-serif';
    rows.forEach((row, i) => {
      const ry = y + 46 + i * 24;
      const isPlayer = row.driver.id === game.cars[0].driver.id;
      ctx.fillStyle = row.driver.color;
      ctx.beginPath();
      ctx.arc(x + 20, ry - 5, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isPlayer ? '#ffd94a' : '#e8f2fb';
      ctx.fillText(`${i + 1}.  ${row.driver.name}`, x + 32, ry);
      ctx.textAlign = 'right';
      ctx.fillText(`${row.points} pts`, x + w - 14, ry);
      ctx.textAlign = 'left';
    });
  }

  drawMinimap(game) {
    const ctx = this.ctx;
    const mw = 210;
    const mh = 150;
    const mx = VIEW.width - 14 - mw;
    const my = VIEW.height - 14 - mh;
    this.panel(mx, my, mw, mh);
    const scale = Math.min((mw - 24) / WORLD.width, (mh - 24) / WORLD.height);
    const ox = mx + (mw - WORLD.width * scale) / 2;
    const oy = my + (mh - WORLD.height * scale) / 2;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 26;
    ctx.lineJoin = 'round';
    ctx.stroke(this.trackPath);
    // The pit lane on the minimap: a thin gold line beside the straight.
    ctx.strokeStyle = 'rgba(255, 217, 74, 0.55)';
    ctx.lineWidth = 10;
    ctx.stroke(this.pitPath);
    ctx.restore();
    for (const car of game.cars) {
      const x = ox + car.x * scale;
      const y = oy + car.y * scale;
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      if (car === game.cars[0]) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    // The ghost on the minimap: a hollow cyan ring, never a filled dot.
    if (game.ghostPose) {
      ctx.strokeStyle = '#7fd4ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox + game.ghostPose.x * scale, oy + game.ghostPose.y * scale, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawOverlays(game) {
    const ctx = this.ctx;
    if (game.state === 'title') this.drawTitle(game);
    if (game.state === 'countdown') this.drawCountdown(game);
    if (game.finalLapT > 0) {
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, game.finalLapT);
      ctx.font = '800 54px system-ui, sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.strokeText('FINAL LAP!', VIEW.width / 2, 220);
      ctx.fillStyle = '#ffd94a';
      ctx.fillText('FINAL LAP!', VIEW.width / 2, 220);
      ctx.globalAlpha = 1;
    }
    if (game.goT > 0) {
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, game.goT * 1.4);
      ctx.font = '800 92px system-ui, sans-serif';
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.strokeText('GO!', VIEW.width / 2, 380);
      ctx.fillStyle = '#4dff7a';
      ctx.fillText('GO!', VIEW.width / 2, 380);
      ctx.globalAlpha = 1;
    }
    if (game.state === 'finished') this.drawFinish(game);
    if (game.paused && game.state === 'racing') {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 52px system-ui, sans-serif';
      ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 8);
      ctx.fillStyle = '#cfe3f5';
      ctx.font = '600 20px system-ui, sans-serif';
      ctx.fillText('Press P to resume', VIEW.width / 2, VIEW.height / 2 + 34);
    }
  }

  drawCountdown(game) {
    const ctx = this.ctx;
    const number = Math.ceil(game.countT);
    const lit = 4 - number;
    for (let i = 0; i < 3; i++) {
      const x = VIEW.width / 2 - 70 + i * 70;
      const y = 132;
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(255, 255, 255, 0.16)';
      ctx.fill();
      if (i < lit) {
        ctx.shadowColor = '#ff3b30';
        ctx.shadowBlur = 22;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (number >= 1) {
      ctx.textAlign = 'center';
      ctx.font = '800 92px system-ui, sans-serif';
      ctx.lineWidth = 10;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.strokeText(String(number), VIEW.width / 2, 400);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(number), VIEW.width / 2, 400);
    }
  }

  drawTitle(game) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94a';
    ctx.font = '800 62px system-ui, sans-serif';
    ctx.fillText('STARLIGHT', VIEW.width / 2, 218);
    ctx.fillText('GRAND PRIX', VIEW.width / 2, 288);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 21px system-ui, sans-serif';
    ctx.fillText(
      game.mode === 'trial'
        ? 'You are Nova, alone on the track. Three laps against the clock — beat your ghost.'
        : game.mode === 'champ'
          ? 'You are Nova, a rookie pilot. Three races, one champion — points across the season.'
          : `You are Nova, a rookie pilot. Three laps, three rivals, one floodlit ${game.lighting}.`,
      VIEW.width / 2, 336,
    );
    ctx.fillStyle = '#cfe3f5';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('↑ / W accelerate · ↓ / S brake · ← → steer · Space boost', VIEW.width / 2, 392);
    ctx.fillText('Drift by steering hard at speed · Stars refill boost · Oil spins you out · Tyres wear, pit for fresh rubber', VIEW.width / 2, 420);
    // The circuit selector: the picked layout's name in gold, flanked
    // by arrows, with its tagline. In championship mode the season
    // fixes the calendar, so the line shows the whole route instead.
    if (game.mode === 'champ') {
      ctx.fillStyle = '#ffd94a';
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillText(championshipRoute(), VIEW.width / 2, 456);
      ctx.fillStyle = '#cfe3f5';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillText('Three races, one champion · points 10 · 6 · 4 · 2 for 1st–4th', VIEW.width / 2, 482);
    } else {
      ctx.fillStyle = '#ffd94a';
      ctx.font = '800 26px system-ui, sans-serif';
      ctx.fillText(`◀  ${circuit.name}  ▶`, VIEW.width / 2, 456);
      ctx.fillStyle = '#cfe3f5';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillText(`${circuit.tagline}   Circuit ${circuit.index + 1} of ${circuit.total}`, VIEW.width / 2, 482);
    }
    // The mode selector: the normal race, a solo time trial against
    // your best-lap ghost, or the three-race championship season —
    // switched with T and C.
    const modeColor = game.mode === 'trial' ? '#7fd4ff' : game.mode === 'champ' ? '#ff9d5c' : '#ffd94a';
    ctx.fillStyle = modeColor;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(
      game.mode === 'trial'
        ? '◆  TIME TRIAL — solo, chase your best-lap ghost'
        : game.mode === 'champ'
          ? '◆  CHAMPIONSHIP — three races, points across the season'
          : '◆  RACE — three rivals over three laps',
      VIEW.width / 2, 516,
    );
    ctx.fillStyle = '#cfe3f5';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('Press T to switch mode · C for championship · L for dusk lighting · ← → or 1 / 2 to switch circuit', VIEW.width / 2, 540);
    // The lighting selector: the floodlit night or the warm dusk
    // evening, flipped with L — the same track, a different sky.
    const lightColor = game.lighting === 'dusk' ? '#ff9d5c' : '#7fb8ff';
    ctx.fillStyle = lightColor;
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(`◀  LIGHTING: ${lightingOf(game).label}  ▶`, VIEW.width / 2, 562);
    const blink = 0.65 + 0.35 * Math.sin(game.animTime * 4);
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#4dff7a';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER TO RACE', VIEW.width / 2, 592);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(207, 227, 245, 0.6)';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('An original game · photographic art made for this race · plays fully offline', VIEW.width / 2, 626);
  }

  drawFinish(game) {
    const ctx = this.ctx;
    const results = game.results;
    if (!results) return;
    ctx.fillStyle = 'rgba(4, 8, 18, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const pw = 600;
    // A championship finish shows two tables — the race and the
    // season — so its panel is taller than a single race's.
    const ph = results.mode === 'champ' && results.championship ? 560 : 470;
    const px = (VIEW.width - pw) / 2;
    const py = (VIEW.height - ph) / 2;
    this.panel(px, py, pw, ph);
    // A time trial has no field to stand in: the panel shows the lap
    // times instead, and calls out a new best lap in gold.
    if (results.mode === 'trial') {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#7fd4ff';
      ctx.font = '800 52px system-ui, sans-serif';
      ctx.fillText('TIME TRIAL COMPLETE', VIEW.width / 2, py + 78);
      let top = py + 128;
      if (results.newBest) {
        ctx.fillStyle = '#ffd94a';
        ctx.font = '800 26px system-ui, sans-serif';
        ctx.fillText('★  NEW BEST LAP!  ★', VIEW.width / 2, py + 116);
        top = py + 152;
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.fillText(
        `Final time  ${fmtTime(results.finalTime)}    Best lap  ${fmtTime(results.bestLap)}    Score  ${results.score}`,
        VIEW.width / 2, top,
      );
      ctx.fillStyle = '#7fd4ff';
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.fillText('L A P S', VIEW.width / 2, top + 44);
      ctx.font = '600 21px system-ui, sans-serif';
      (results.lapTimes || []).forEach((t, i) => {
        const y = top + 82 + i * 34;
        ctx.fillStyle = t === results.bestLap ? '#ffd94a' : '#e8f2fb';
        ctx.fillText(`Lap ${i + 1}    ${fmtTime(t)}`, VIEW.width / 2, y);
      });
      ctx.fillStyle = 'rgba(207, 227, 245, 0.75)';
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.fillText('Press R to race again', VIEW.width / 2, py + ph - 24);
      return;
    }
    // A championship finish: the race's result with the points each
    // driver earned, then the season table, and — after the third race
    // — the champion callout. Enter moves the season on.
    if (results.mode === 'champ' && results.championship) {
      const champ = results.championship;
      const table = championshipStandings(champ);
      const finalRound = championshipIsFinalRound(champ);
      const champion = championshipChampion(champ);
      const playerSlot = table.findIndex((row) => row.driver.id === game.cars[0].driver.id) + 1;
      const playerIsChampion = champion && champion.id === game.cars[0].driver.id;
      ctx.textAlign = 'center';
      if (finalRound && champion) {
        ctx.fillStyle = playerIsChampion ? '#ffd94a' : '#ffffff';
        ctx.font = '800 40px system-ui, sans-serif';
        ctx.fillText(`★ ${champion.name.toUpperCase()} IS CHAMPION! ★`, VIEW.width / 2, py + 68);
        if (!playerIsChampion) {
          ctx.fillStyle = '#cfe3f5';
          ctx.font = '600 18px system-ui, sans-serif';
          ctx.fillText(`You finished ${ordinal(playerSlot)} in the championship`, VIEW.width / 2, py + 100);
        }
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 52px system-ui, sans-serif';
        ctx.fillText(`ROUND ${results.champRound + 1} COMPLETE`, VIEW.width / 2, py + 72);
      }
      const headY = finalRound && champion && !playerIsChampion ? py + 132 : py + 116;
      ctx.fillStyle = '#cfe3f5';
      ctx.font = '600 17px system-ui, sans-serif';
      ctx.fillText(
        `Race ${results.champRound + 1} of 3 · ${circuit.name} · Final time ${fmtTime(results.finalTime)}`,
        VIEW.width / 2, headY,
      );
      ctx.fillStyle = '#7fd4ff';
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText('R A C E   R E S U L T', VIEW.width / 2, headY + 36);
      ctx.font = '600 20px system-ui, sans-serif';
      results.standings.forEach((row, i) => {
        const y = headY + 68 + i * 30;
        const isPlayer = row.car === game.cars[0];
        const earned = results.racePoints ? results.racePoints[row.car.driver.id] ?? 0 : 0;
        ctx.fillStyle = isPlayer ? '#ffd94a' : '#e8f2fb';
        ctx.fillText(
          `${ordinal(row.place)}    ${row.car.driver.name}    ${fmtTime(row.time)}    +${earned} pts`,
          VIEW.width / 2, y,
        );
      });
      const tableY = headY + 68 + results.standings.length * 30 + 18;
      ctx.fillStyle = '#ffd94a';
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText('C H A M P I O N S H I P   S T A N D I N G S', VIEW.width / 2, tableY);
      ctx.font = '600 20px system-ui, sans-serif';
      table.forEach((row, i) => {
        const y = tableY + 32 + i * 30;
        const isPlayer = row.driver.id === game.cars[0].driver.id;
        const wins = row.wins > 0 ? `  ·  ${row.wins} win${row.wins > 1 ? 's' : ''}` : '';
        ctx.fillStyle = isPlayer ? '#ffd94a' : '#e8f2fb';
        ctx.fillText(
          `${i + 1}.    ${row.driver.name}    ${row.points} pts${wins}`,
          VIEW.width / 2, y,
        );
      });
      ctx.fillStyle = 'rgba(207, 227, 245, 0.75)';
      ctx.font = '600 16px system-ui, sans-serif';
      ctx.fillText(
        finalRound ? 'Press ENTER for the title screen' : 'Press ENTER for the next race',
        VIEW.width / 2, py + ph - 24,
      );
      return;
    }
    const playerRow = results.standings.find((r) => r.car === game.cars[0]);
    const won = playerRow && playerRow.place === 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffd94a' : '#ffffff';
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillText(won ? 'YOU WIN!' : 'RACE COMPLETE', VIEW.width / 2, py + 78);
    if (!won && playerRow) {
      ctx.fillStyle = '#cfe3f5';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.fillText(`You finished ${ordinal(playerRow.place)}`, VIEW.width / 2, py + 108);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 22px system-ui, sans-serif';
    const top = won ? py + 128 : py + 140;
    ctx.fillText(
      `Final time  ${fmtTime(results.finalTime)}    Best lap  ${fmtTime(results.bestLap)}    Score  ${results.score}`,
      VIEW.width / 2, top,
    );
    ctx.fillStyle = '#7fd4ff';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('S T A N D I N G S', VIEW.width / 2, top + 44);
    ctx.font = '600 21px system-ui, sans-serif';
    results.standings.forEach((row, i) => {
      const y = top + 82 + i * 34;
      const isPlayer = row.car === game.cars[0];
      ctx.fillStyle = isPlayer ? '#ffd94a' : '#e8f2fb';
      ctx.fillText(
        `${ordinal(row.place)}    ${row.car.driver.name}    ${fmtTime(row.time)}`,
        VIEW.width / 2, y,
      );
    });
    ctx.fillStyle = 'rgba(207, 227, 245, 0.75)';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('Press R to race again', VIEW.width / 2, py + ph - 24);
  }
}
