// Staged screenshot scenes: ?shot=start|race|drift|finish&seed=7 renders a
// fixed, deterministic moment of the race so the screenshots are real
// renders of the game's own code, taken the same way every time.

import { pointAt, circuitLength, nearestSample, gridSlot } from './circuit.js';
import { RACE } from './settings.js';

function placeCarAt(car, frac, lateral, speed) {
  const p = pointAt(frac * circuitLength);
  const nx = Math.cos(p.angle + Math.PI / 2);
  const ny = Math.sin(p.angle + Math.PI / 2);
  car.x = p.x + nx * lateral;
  car.y = p.y + ny * lateral;
  car.angle = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.speed = speed;
  car.sample = nearestSample(car.x, car.y, 0).index;
  car.s = frac * circuitLength;
  car.lastS = car.s;
  car.prevS = car.s;
  car.spinning = 0;
  car.boosting = false;
}

function setLap(car, lap, raceTime) {
  car.lap = lap;
  car.lapStart = raceTime - 24;
  car.lapTimes = lap > 1 ? [47.2, 45.8].slice(0, lap - 1) : [];
  car.bestLap = car.lapTimes.length ? Math.min(...car.lapTimes) : null;
}

export function stageShot(state, name) {
  const player = state.player;
  const rivals = state.cars.filter((c) => c !== player);
  state.particles = [];
  state.skids = [];
  state.banner = null;
  state.bannerLife = 0;
  state.frozen = true; // the staged scene never advances

  if (name === 'start') {
    // The grid at the start line, lights green, cars launching.
    state.phase = 'countdown';
    state.countdownStep = 3;
    state.countdownT = 0;
    state.raceTime = 0;
    state.cars.forEach((car, i) => {
      const pose = gridSlot(i);
      car.x = pose.x;
      car.y = pose.y;
      car.angle = pose.angle;
      car.speed = 140 + i * 20;
      car.vx = Math.cos(pose.angle) * car.speed;
      car.vy = Math.sin(pose.angle) * car.speed;
      car.sample = nearestSample(car.x, car.y, 0).index;
      car.s = 0;
      car.lastS = 0;
      car.prevS = 0;
      car.lap = 1;
    });
    state.camera.x = player.x + 300;
    state.camera.y = player.y - 30;
    state.camera.scale = 0.85;
    state.banner = 'GO!';
    state.bannerLife = 1;
  } else if (name === 'race') {
    // Lap 2, flat out on the back straight, boost lit, rivals on the bumper.
    state.phase = 'racing';
    state.raceTime = 68.4;
    setLap(player, 2, 68.4);
    placeCarAt(player, 0.55, -18, 520);
    player.boosting = true;
    player.boost = 62;
    rivals.forEach((car, i) => {
      setLap(car, 2, 68.4);
      placeCarAt(car, 0.55 - 0.025 - i * 0.025, 30 - i * 26, 470 - i * 18);
    });
    state.camera.x = player.x + 140;
    state.camera.y = player.y;
    state.camera.scale = 0.92;
  } else if (name === 'drift') {
    // The hairpin: player sliding through with skid marks, oil ahead.
    state.phase = 'racing';
    state.raceTime = 41.7;
    setLap(player, 2, 41.7);
    placeCarAt(player, 0.34, 12, 380);
    player.drifting = true;
    player.angle += 0.5; // nose pointed into the slide
    player.boost = 38;
    rivals.forEach((car, i) => {
      setLap(car, 2, 41.7);
      placeCarAt(car, 0.34 - 0.025 - i * 0.025, -24 + i * 26, 340 - i * 15);
    });
    // Skid marks trailing behind the player, two wheel lines along the road.
    for (let i = 0; i < 16; i++) {
      const back = pointAt(player.s - 20 - i * 14);
      const px = Math.cos(back.angle + Math.PI / 2);
      const py = Math.sin(back.angle + Math.PI / 2);
      const dx = Math.cos(back.angle);
      const dy = Math.sin(back.angle);
      for (const side of [-10, 10]) {
        state.skids.push({
          x1: back.x + px * side,
          y1: back.y + py * side,
          x2: back.x + px * side - dx * 14,
          y2: back.y + py * side - dy * 14,
          life: 1 - i * 0.05,
        });
      }
    }
    state.camera.x = 1750;
    state.camera.y = player.y + 60;
    state.camera.scale = 0.75;
  } else if (name === 'finish') {
    // The chequered flag: results panel over the finish straight.
    state.phase = 'finished';
    state.raceTime = 142.35;
    setLap(player, 3, 142.35);
    player.lapTimes = [47.2, 45.8, 49.35];
    player.bestLap = 45.8;
    player.score = 5400;
    player.place = 1;
    placeCarAt(player, 0.015, -20, 0);
    rivals.forEach((car, i) => {
      placeCarAt(car, 0.02 + i * 0.01, 24 - i * 20, 0);
      car.finishTime = 144.1 + i * 2.3;
    });
    state.results = {
      place: 1,
      totalTime: 142.35,
      bestLap: 45.8,
      score: 5400,
      standings: [
        { name: 'Nova', time: 142.35 },
        { name: 'Vega', time: 144.1 },
        { name: 'Orion', time: 146.4 },
        { name: 'Lyra', time: 148.9 },
      ],
    };
    state.camera.x = player.x + 100;
    state.camera.y = player.y;
    state.camera.scale = 0.8;
  }
  // Places from progress, so the HUD matches the picture.
  const ranked = state.cars.slice().sort((a, b) => {
    const pa = (a.lap - 1) * circuitLength + a.s;
    const pb = (b.lap - 1) * circuitLength + b.s;
    return pb - pa;
  });
  ranked.forEach((car, i) => { car.place = i + 1; });
  state.shotReady = true;
}

export { RACE };
