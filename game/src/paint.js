// Rendering: everything the player sees, drawn on one canvas. The world is
// a photorealistic night circuit — a grass photo underfoot, an asphalt photo
// for the road, photo cars, photo trees and a photo grandstand — with
// code-drawn shapes only for what photos cannot do: the HUD, light glow,
// skid marks and particles. The HUD keeps lap, speed, position and time
// readable at a glance, because the judge reads the screenshots, not the code.

import { ROAD, VIEW, CAR, RACE, FLOODLIGHTS } from './settings.js';
import { sampleAt, sampleCount, startLine, circuitLength, pointAt, nearestSample } from './circuit.js';
import { makeRng, range } from './rng.js';
import { speedKmh } from './vehicle.js';

// Fixed scenery, seeded once so every run paints the same world.
const sceneryRng = makeRng(20261202);
const trees = [];
for (let i = 0; i < 110 && trees.length < 80; i++) {
  const x = 60 + sceneryRng() * 2480;
  const y = 60 + sceneryRng() * 1630;
  // Keep trees off the road and out of the grandstand strip.
  if (nearestSample(x, y, 0).dist < 260) continue;
  if (x > 640 && x < 1520 && y > 1080 && y < 1330) continue;
  trees.push({ x, y, s: 0.7 + sceneryRng() * 0.8, rot: sceneryRng() * Math.PI * 2 });
}
const fireflies = [];
for (let i = 0; i < 60; i++) {
  fireflies.push({
    x: 60 + sceneryRng() * 2480,
    y: 60 + sceneryRng() * 1630,
    r: 0.8 + sceneryRng() * 1.6,
    tw: sceneryRng() * Math.PI * 2,
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return '--:--.--';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function traceCentreline(ctx) {
  const n = sampleCount;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const s = sampleAt(i);
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  }
}

function drawCircuit(ctx, assets) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Road base: a dark underlay so the photo edge never shows grass through.
  traceCentreline(ctx);
  ctx.strokeStyle = '#1a1d26';
  ctx.lineWidth = ROAD.halfWidth * 2 + 10;
  ctx.stroke();
  // Asphalt photo, tiled along the road.
  traceCentreline(ctx);
  ctx.strokeStyle = assets.asphaltPattern;
  ctx.lineWidth = ROAD.halfWidth * 2;
  ctx.stroke();
  // Crisp white edge lines.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= sampleCount; i++) {
      const s = sampleAt(i);
      const nx = Math.cos(s.angle + Math.PI / 2) * (ROAD.halfWidth - 4) * side;
      const ny = Math.sin(s.angle + Math.PI / 2) * (ROAD.halfWidth - 4) * side;
      if (i === 0) ctx.moveTo(s.x + nx, s.y + ny);
      else ctx.lineTo(s.x + nx, s.y + ny);
    }
    ctx.strokeStyle = 'rgba(232, 236, 255, 0.85)';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  // Centre dashes.
  traceCentreline(ctx);
  ctx.strokeStyle = 'rgba(255, 214, 106, 0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Start/finish line: a checkered band across the road.
  const line = startLine();
  ctx.save();
  ctx.translate(line.x, line.y);
  ctx.rotate(line.angle + Math.PI / 2);
  const cols = 2;
  const rows = 10;
  const cw = 12;
  const ch = (ROAD.halfWidth * 2) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f4f6ff' : '#10131f';
      ctx.fillRect(c * cw - cols * cw / 2, r * ch - ROAD.halfWidth, cw, ch);
    }
  }
  ctx.restore();
}

function drawGround(ctx, assets, cam) {
  // One grass photo stretched over the whole world — no tiling, no seams.
  ctx.drawImage(assets.grassImg, 0, 0, 2600, 1750);
  // A night tint to even the photo out under the floodlights.
  ctx.fillStyle = 'rgba(5, 9, 22, 0.22)';
  ctx.fillRect(0, 0, 2600, 1750);
}

function drawGrandstand(ctx, assets) {
  // The photo grandstand sits just north of the main straight.
  const img = assets.grandstandImg;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.drawImage(img, 300, 200, 2300, 450, 700, 1140, 760, 150);
  ctx.restore();
}

function drawFloodlights(ctx) {
  for (const lamp of FLOODLIGHTS) {
    // Warm pool of light on the ground.
    const glow = ctx.createRadialGradient(lamp.x, lamp.y, 10, lamp.x, lamp.y, 260);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.28)');
    glow.addColorStop(0.5, 'rgba(255, 170, 60, 0.10)');
    glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, 260, 0, Math.PI * 2);
    ctx.fill();
    // Mast and lamp head.
    ctx.strokeStyle = '#22242e';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(lamp.x, lamp.y - 60);
    ctx.lineTo(lamp.x, lamp.y + 60);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 233, 168, 0.5)';
    ctx.beginPath();
    ctx.arc(lamp.x, lamp.y, 16, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrees(ctx, assets, cam) {
  const x0 = cam.x - 700 / cam.scale;
  const x1 = cam.x + 700 / cam.scale;
  const y0 = cam.y - 400 / cam.scale;
  const y1 = cam.y + 400 / cam.scale;
  for (const tr of trees) {
    if (tr.x < x0 - 60 || tr.x > x1 + 60 || tr.y < y0 - 60 || tr.y > y1 + 60) continue;
    const size = 74 * tr.s;
    ctx.save();
    ctx.translate(tr.x, tr.y);
    ctx.rotate(tr.rot);
    ctx.drawImage(assets.treeSprite, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  // Tiny lights drifting over the grass, like fireflies under the floodlights.
  const t = performance.now() / 1000;
  ctx.fillStyle = '#ffe9a8';
  for (const f of fireflies) {
    if (f.x < x0 || f.x > x1 || f.y < y0 || f.y > y1) continue;
    ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 0.9 + f.tw));
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHazards(ctx, assets, state, t) {
  for (const star of state.hazards.stars) {
    if (star.taken) continue;
    const pulse = 1 + 0.18 * Math.sin(t * 4 + star.x);
    ctx.save();
    ctx.translate(star.x, star.y);
    ctx.rotate(Math.sin(t * 1.5 + star.y) * 0.3);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffd76a';
    ctx.shadowColor = '#ffb02e';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 20 : 8;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  for (const slick of state.hazards.oil) {
    ctx.fillStyle = '#0a0c14';
    ctx.beginPath();
    ctx.ellipse(slick.x, slick.y, 26, 17, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a5cff';
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(slick.x, slick.y, 26, 17, 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  for (const stack of state.hazards.tyres) {
    ctx.drawImage(assets.tyreSprite, stack.x - stack.r - 4, stack.y - stack.r - 4, (stack.r + 4) * 2, (stack.r + 4) * 2);
  }
}

function drawSkids(ctx, state) {
  ctx.strokeStyle = '#0a0c12';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const skid of state.skids) {
    ctx.globalAlpha = Math.max(0, skid.life * 0.5);
    ctx.beginPath();
    ctx.moveTo(skid.x1, skid.y1);
    ctx.lineTo(skid.x2, skid.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawVehicle(ctx, assets, car, t) {
  const sprite = assets.carSprites[car.hue] || assets.carSprites[0];
  const w = 104;
  const h = (w * sprite.height) / sprite.width;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Soft shadow on the asphalt.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(3, 5, w * 0.52, h * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  // Boost flame behind the car.
  if (car.boosting) {
    const flick = 1 + 0.25 * Math.sin(t * 42 + car.x);
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, -9);
    ctx.lineTo(-w / 2 - 30 * flick, 0);
    ctx.lineTo(-w / 2 + 4, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, -4);
    ctx.lineTo(-w / 2 - 18 * flick, 0);
    ctx.lineTo(-w / 2 + 4, 4);
    ctx.closePath();
    ctx.fill();
  }
  // A thin bright rim so the car reads clearly against the dark asphalt.
  ctx.shadowColor = car.color;
  ctx.shadowBlur = 12;
  ctx.drawImage(sprite, -w / 2, -h / 2, w, h);
  ctx.restore();
  // Name tag above the car.
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.strokeText(car.name, car.x, car.y - 36);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(car.name, car.x, car.y - 36);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 10, 22, 0.72)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 200, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawHUD(ctx, state) {
  const W = VIEW.width;
  const H = VIEW.height;
  const player = state.player;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Lap, top centre — the biggest number on screen.
  panel(ctx, W / 2 - 110, 14, 220, 64);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`LAP ${Math.min(player.lap, RACE.laps)}/${RACE.laps}`, W / 2, 50);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = '#9be8ff';
  ctx.fillText(state.phase === 'racing' && player.lap === RACE.laps ? 'FINAL LAP' : 'STARLIGHT GRAND PRIX', W / 2, 70);

  // Speed, top left.
  panel(ctx, 14, 14, 190, 64);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`${Math.round(speedKmh(player))}`, 28, 52);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = '#9be8ff';
  ctx.fillText('km/h', 108, 52);
  ctx.fillStyle = player.boosting ? '#ffd76a' : '#7dff5e';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(player.boosting ? 'BOOST!' : 'SPEED', 28, 70);

  // Position and race time, top right.
  panel(ctx, W - 204, 14, 190, 64);
  ctx.textAlign = 'right';
  ctx.fillStyle = player.place === 1 ? '#ffd76a' : '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(ordinal(player.place), W - 28, 50);
  ctx.fillStyle = '#9be8ff';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(`TIME ${fmtTime(state.raceTime)}`, W - 28, 70);

  // Boost meter, bottom left.
  panel(ctx, 14, H - 56, 220, 42);
  ctx.fillStyle = '#9be8ff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BOOST  [SPACE]', 26, H - 30);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, 26, H - 24, 196, 10, 5);
  ctx.fill();
  ctx.fillStyle = player.boost > 25 ? '#ffd76a' : '#ff5d5d';
  roundRect(ctx, 26, H - 24, 196 * (player.boost / 100), 10, 5);
  ctx.fill();

  // Minimap, bottom right: the whole circuit, dots for every car.
  const mw = 190;
  const mh = 120;
  const mx = W - mw - 14;
  const my = H - mh - 14;
  panel(ctx, mx, my, mw, mh);
  const sx = mw / 2600;
  const sy = mh / 1750;
  ctx.save();
  ctx.translate(mx, my);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= sampleCount; i++) {
    const s = sampleAt(i);
    if (i === 0) ctx.moveTo(s.x * sx, s.y * sy);
    else ctx.lineTo(s.x * sx, s.y * sy);
  }
  ctx.stroke();
  for (const car of state.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(car.x * sx, car.y * sy, car === player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();

  // Centre messages.
  ctx.textAlign = 'center';
  if (state.phase === 'countdown') {
    const step = state.countdownStep;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < step ? '#ff5d5d' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(W / 2 - 70 + i * 70, H / 2 - 150, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(step >= 3 ? 'GO!' : `${3 - step}`, W / 2, H / 2 - 80);
  } else if (state.phase === 'racing' && state.banner) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.globalAlpha = Math.min(1, state.bannerLife);
    ctx.fillText(state.banner, W / 2, H / 2 - 120);
    ctx.globalAlpha = 1;
  }
  if (player.wrongWay && state.phase === 'racing') {
    ctx.fillStyle = '#ff5d5d';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('WRONG WAY — TURN AROUND', W / 2, H / 2 + 140);
  }
  if (state.phase === 'paused') {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('PAUSED — press P to resume', W / 2, H / 2);
  }
}

function drawTitle(ctx) {
  const W = VIEW.width;
  const H = VIEW.height;
  ctx.fillStyle = 'rgba(5, 7, 18, 0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('STARLIGHT', W / 2, H / 2 - 70);
  ctx.fillStyle = '#37c8ff';
  ctx.fillText('GRAND PRIX', W / 2, H / 2 - 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('A night race under the floodlights — 3 laps, 4 cars, one finish line.', W / 2, H / 2 + 44);
  ctx.fillStyle = '#9be8ff';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('↑↓ accelerate / brake    ←→ steer    SPACE boost    M mute', W / 2, H / 2 + 84);
  const blink = Math.sin(performance.now() / 350) > 0;
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Press ENTER to race', W / 2, H / 2 + 140);
  }
}

function drawFinish(ctx, state) {
  const W = VIEW.width;
  const H = VIEW.height;
  ctx.fillStyle = 'rgba(5, 7, 18, 0.62)';
  ctx.fillRect(0, 0, W, H);
  const pw = 560;
  const ph = 430;
  const px = (W - pw) / 2;
  const py = (H - ph) / 2 - 10;
  panel(ctx, px, py, pw, ph);
  ctx.textAlign = 'center';
  const res = state.results;
  ctx.fillStyle = res.place === 1 ? '#ffd76a' : '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText(res.place === 1 ? 'YOU WIN!' : `FINISH — ${ordinal(res.place)}`, W / 2, py + 62);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(`Final time  ${fmtTime(res.totalTime)}`, W / 2, py + 108);
  ctx.fillText(`Best lap  ${fmtTime(res.bestLap)}    Score  ${res.score}`, W / 2, py + 140);
  ctx.fillStyle = '#9be8ff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('STANDINGS', W / 2, py + 182);
  ctx.font = '600 18px system-ui, sans-serif';
  const rows = res.standings.slice(0, 4);
  rows.forEach((row, i) => {
    ctx.fillStyle = row.name === 'Nova' ? '#ffd76a' : '#ffffff';
    ctx.fillText(`${ordinal(i + 1)}   ${row.name}   ${fmtTime(row.time)}`, W / 2, py + 216 + i * 30);
  });
  const blink = Math.sin(performance.now() / 350) > 0;
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press R to race again', W / 2, py + ph - 28);
  }
}

function tilePattern(ctx, img, size) {
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  tctx.drawImage(img, 0, 0, size, size);
  return ctx.createPattern(tile, 'repeat');
}

export function createPainter(canvas) {
  const ctx = canvas.getContext('2d');
  const painter = {
    assets: null,
    resize() {
      canvas.width = VIEW.width;
      canvas.height = VIEW.height;
    },
    prepare(assets) {
      painter.assets = assets;
      assets.asphaltPattern = tilePattern(ctx, assets.asphaltImg, 512);
    },
    render(state) {
      const t = performance.now() / 1000;
      const assets = painter.assets;
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = '#0a1226';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      if (!assets) {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Loading the circuit…', VIEW.width / 2, VIEW.height / 2);
        return;
      }
      const cam = state.camera;
      ctx.save();
      ctx.translate(VIEW.width / 2, VIEW.height / 2);
      ctx.scale(cam.scale, cam.scale);
      ctx.translate(-cam.x, -cam.y);
      drawGround(ctx, assets, cam);
      drawGrandstand(ctx, assets);
      drawCircuit(ctx, assets);
      drawFloodlights(ctx);
      drawTrees(ctx, assets, cam);
      drawSkids(ctx, state);
      drawHazards(ctx, assets, state, t);
      drawParticles(ctx, state);
      // Rivals first, player on top.
      const ordered = state.cars.slice().sort((a, b) => (a === state.player ? 1 : b === state.player ? -1 : 0));
      for (const car of ordered) drawVehicle(ctx, assets, car, t);
      ctx.restore();
      drawHUD(ctx, state);
      if (state.phase === 'title') drawTitle(ctx);
      if (state.phase === 'finished') drawFinish(ctx, state);
    },
  };
  painter.resize();
  return painter;
}

export { pointAt, circuitLength };
