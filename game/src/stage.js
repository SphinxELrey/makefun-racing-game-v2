// Staged screenshot scenes: deterministic setups the maker uses to
// photograph the game. Each one puts the cars on the track, freezes the
// race, and leaves the camera where the shot wants it. The URL query
// `?shot=start|race|drift|finish` picks one; without it the game plays
// normally. Nothing here is reachable from normal play.

import { circuit } from './circuit.js';
import { placeAtArc, placeOnGrid } from './vehicle.js';
import { POINTS, TOTAL_LAPS } from './settings.js';
import { ghostPoseAt, ghostTimeAtArc } from './ghost.js';
import { makeChampionship } from './championship.js';
import { pitGeometry, PIT } from './pitlane.js';

function settleCars(game, arcs, laterals, speeds) {
  game.cars.forEach((car, i) => {
    car.vf = speeds[i];
    car.vl = 0;
    car.spin = 0;
    car.boosting = false;
    placeAtArc(car, arcs[i], laterals[i]);
    car._lastSample = car.sample;
    car.race = arcs[i] + circuit.length;
    car.laps = 0;
    car.lapStart = 0;
    car.lapTimes = [];
    car.bestLap = null;
    car.finished = false;
    car.finishTime = null;
  });
}

function freeze(game) {
  game.frozen = true;
  game.camera.x = game.cars[0].x;
  game.camera.y = game.cars[0].y;
  game.clampCamera();
}

export function applyShot(game, name) {
  const L = circuit.length;
  game.resetWorld(1);
  if (name === 'start') {
    // The grid at the chequered line, the lights just gone green.
    game.cars.forEach((car) => placeOnGrid(car, game.cars.length));
    game.cars[0].vf = 110;
    game.state = 'countdown';
    game.countT = 0;
    game.goT = 0.5;
    game.raceTime = 0;
    freeze(game);
    return true;
  }
  if (name === 'race') {
    // Lap 2, the field bunched through the top sweeper, Nova leading
    // the pack with the boost burning.
    const s = L * 0.56;
    settleCars(game, [s, s - 70, s - 160, s - 260], [-30, 34, -44, 40], [415, 398, 372, 405]);
    game.cars[0].boosting = true;
    game.cars[0].boost = 62;
    game.cars.forEach((car) => { car.laps = 1; });
    game.raceTime = 68.4;
    game.state = 'racing';
    game.skidMarks.push({ x: game.cars[0].x - 120, y: game.cars[0].y + 30, angle: game.cars[0].heading, life: 0.8 });
    freeze(game);
    return true;
  }
  if (name === 'tower') {
    // The final lap, nose to tail down the main straight: Vega leads
    // Nova by a tenth, Orion and Lyra a few tenths further back, so
    // the gap-times tower reads +0.14, +0.27, +0.47 and the FINAL LAP
    // callout is on screen — the win still undecided with one lap to go.
    const s = L * 0.06;
    settleCars(game, [s - 60, s, s - 170, s - 360], [-30, 20, -36, 40], [420, 425, 412, 405]);
    game.cars[0].boost = 48;
    // Nova sits 60 px behind Vega on the straight — inside the tow —
    // so the slipstream badge shows in the shot.
    game.cars[0].slip = true;
    game.cars.forEach((car) => { car.laps = TOTAL_LAPS - 1; });
    game.raceTime = 128.6;
    game.state = 'racing';
    game.finalLapT = 2.5;
    freeze(game);
    return true;
  }
  if (name === 'drift') {
    // Lap 2, the hairpin: Nova sliding round with the tail out, the
    // skid marks tracing the corner behind. Each circuit's hairpin sits
    // at its own arc fraction, so the shot sits on the tightest turn of
    // whichever layout is being photographed.
    const s = L * (circuit.index === 1 ? 0.38 : 0.369);
    settleCars(game, [s, s - 80, s - 170, s - 260], [10, -30, 36, -40], [305, 288, 275, 260]);
    game.cars[0].vl = 150;
    game.cars[0].drifting = true;
    // Hard on the brakes into the hairpin, so the taillights flare.
    game.cars[0].braking = true;
    game.cars[0].boost = 30;
    game.cars.forEach((car) => { car.laps = 1; });
    game.raceTime = 41.7;
    game.state = 'racing';
    for (let i = 0; i < 16; i++) {
      const spot = circuit.pointAt(s - 50 - i * 30);
      const nx = -Math.sin(spot.angle);
      const ny = Math.cos(spot.angle);
      // Just outside the player's line, so the chasing rivals don't
      // drive over the marks and hide them.
      game.skidMarks.push({
        x: spot.x + nx * (70 + i * 0.8),
        y: spot.y + ny * (70 + i * 0.8),
        angle: spot.angle,
        life: 1 - i * 0.045,
      });
    }
    freeze(game);
    return true;
  }
  if (name === 'tyres') {
    // Lap 2, the hairpin on worn rubber: Nova sliding round with the
    // tyres at 76% wear — bald enough that the HUD calls PIT! — while
    // the racing line through the corner is already dark with the
    // rubber the field has laid down over the first lap and a half.
    // Each circuit's hairpin sits at its own arc fraction, so the shot
    // sits on the tightest turn of whichever layout is photographed.
    const s = L * (circuit.index === 1 ? 0.38 : 0.369);
    settleCars(game, [s, s - 80, s - 170, s - 260], [10, -30, 36, -40], [305, 288, 275, 260]);
    game.cars[0].vl = 150;
    game.cars[0].drifting = true;
    // Hard on the brakes into the hairpin, so the taillights flare.
    game.cars[0].braking = true;
    game.cars[0].boost = 30;
    game.cars[0].tyreWear = 76;
    game.cars[1].tyreWear = 52;
    game.cars[2].tyreWear = 38;
    game.cars[3].tyreWear = 44;
    game.cars.forEach((car) => { car.laps = 1; });
    game.raceTime = 41.7;
    game.state = 'racing';
    // The rubbered-in line: two dark wheel tracks following the
    // racing line into, through and out of the hairpin, laid where the
    // field has been braking and sliding since the green light.
    for (let i = 0; i < 42; i++) {
      const spot = circuit.pointAt(s + 260 - i * 26);
      const nx = -Math.sin(spot.angle);
      const ny = Math.cos(spot.angle);
      for (const side of [-15, 15]) {
        game.rubberMarks.push({
          x: spot.x + nx * (10 + side),
          y: spot.y + ny * (10 + side),
          angle: spot.angle,
        });
      }
    }
    for (let i = 0; i < 16; i++) {
      const spot = circuit.pointAt(s - 50 - i * 30);
      const nx = -Math.sin(spot.angle);
      const ny = Math.cos(spot.angle);
      // Just outside the player's line, so the chasing rivals don't
      // drive over the marks and hide them.
      game.skidMarks.push({
        x: spot.x + nx * (70 + i * 0.8),
        y: spot.y + ny * (70 + i * 0.8),
        angle: spot.angle,
        life: 1 - i * 0.045,
      });
    }
    freeze(game);
    return true;
  }
  if (name === 'pit') {
    // Lap 2, in the pits: Nova crawling down the lane at the speed
    // limit while the boost meter refills, the field streaming past on
    // the main straight — the trade-off, in one frame. The player sits
    // just past the PIT marking and sign, both still in the frame.
    const g = pitGeometry();
    const s = g.entry + 500;
    settleCars(game, [s, s - 60, s + 140, s + 300], [PIT.offset, -30, 34, -44], [185, 425, 408, 392]);
    const player = game.cars[0];
    player.inPit = true;
    player.boost = 34;
    game.cars.forEach((car) => { car.laps = 1; });
    game.raceTime = 71.2;
    game.state = 'racing';
    freeze(game);
    return true;
  }
  if (name === 'trial') {
    // Time trial, lap 2: Nova chasing her own best-lap ghost through
    // the top sweeper, a fraction ahead of it on the delta strip. The
    // ghost is a recording built from the circuit itself — a lap at a
    // steady 380 px/s on its own line — so the replay, the delta and
    // the best-lap readout all agree with each other.
    game.mode = 'trial';
    game.resetWorld(1);
    const L = circuit.length;
    const ghostSpeed = 380;
    const ghostTime = L / ghostSpeed;
    const steps = 120;
    const ghost = { time: ghostTime, t: [], arc: [], x: [], y: [], heading: [] };
    for (let i = 0; i <= steps; i++) {
      const arc = (i / steps) * L;
      const spot = circuit.pointAt(arc);
      const nx = -Math.sin(spot.angle);
      const ny = Math.cos(spot.angle);
      ghost.t.push((i / steps) * ghostTime);
      ghost.arc.push(arc);
      ghost.x.push(spot.x + nx * -20);
      ghost.y.push(spot.y + ny * -20);
      ghost.heading.push(spot.angle);
    }
    // Two thirds of the way through lap 2: the ghost is 180 px up the
    // road behind the player, so both cars sit in the frame together.
    const lapTime = ghostTime * 0.68;
    const ghostArc = lapTime * ghostSpeed;
    const playerLapArc = ghostArc + 180;
    const player = game.cars[0];
    const gridStart = player.startRace;
    const trackArc = (gridStart + playerLapArc) % L;
    player.vf = 415;
    player.vl = 0;
    player.spin = 0;
    player.boosting = false;
    placeAtArc(player, trackArc, 30);
    player.startRace = gridStart;
    player.race = gridStart + L + playerLapArc;
    player.laps = 1;
    player.lapStart = ghostTime;
    player.lapTimes = [ghostTime];
    player.bestLap = ghostTime;
    game.raceTime = ghostTime + lapTime;
    game.state = 'racing';
    game.ghost = ghost;
    game.ghostBest = ghost;
    game.ghostPose = ghostPoseAt(ghost, lapTime);
    game.delta = lapTime - ghostTimeAtArc(ghost, playerLapArc);
    freeze(game);
    return true;
  }
  if (name === 'champ') {
    // The champion crowned: Nova takes the third race and the season.
    // The table is built from three real rounds — Starlight, Harbour,
    // Starlight — with every round's 10 · 6 · 4 · 2 points adding up:
    // Nova 10 + 6 + 10 = 26, Vega 6 + 10 + 6 = 22, Orion 4 + 2 + 4 =
    // 10, Lyra 2 + 4 + 2 = 8, so the arithmetic on screen is exact.
    game.mode = 'champ';
    game.resetWorld(1);
    const champ = makeChampionship();
    champ.round = 2;
    champ.points = { nova: 26, vega: 22, orion: 10, lyra: 8 };
    champ.wins = { nova: 2, vega: 1, orion: 0, lyra: 0 };
    champ.racePoints = [
      { nova: 10, vega: 6, orion: 4, lyra: 2 },
      { vega: 10, nova: 6, lyra: 4, orion: 2 },
      { nova: 10, vega: 6, orion: 4, lyra: 2 },
    ];
    champ.champion = 'nova';
    game.championship = champ;
    game.cars.forEach((car) => placeOnGrid(car, game.cars.length));
    game.cars[0].vf = 0;
    game.state = 'finished';
    game.raceTime = 138.42;
    game.results = {
      mode: 'champ',
      finalTime: 138.42,
      bestLap: 44.9,
      score: 5400,
      racePoints: { nova: 10, vega: 6, orion: 4, lyra: 2 },
      championship: champ,
      champRound: 2,
      standings: game.cars.map((car, i) => ({
        car,
        place: i + 1,
        time: 138.42 + i * 1.9,
      })),
    };
    game.cars.forEach((car, i) => {
      car.laps = TOTAL_LAPS;
      car.finished = true;
      car.finishTime = 138.42 + i * 1.9;
    });
    game.playerPlace = 1;
    game.camera.x = game.cars[0].x;
    game.camera.y = game.cars[0].y;
    game.clampCamera();
    game.frozen = true;
    return true;
  }
  if (name === 'finish') {
    // The chequered flag taken: Nova wins, the panel tells the story.
    game.cars.forEach((car) => placeOnGrid(car, game.cars.length));
    game.cars[0].vf = 0;
    game.state = 'finished';
    game.raceTime = 142.35;
    game.results = {
      finalTime: 142.35,
      bestLap: 45.8,
      score: 5400,
      standings: game.cars.map((car, i) => ({
        car,
        place: i + 1,
        time: 142.35 + i * 1.75,
      })),
    };
    game.cars.forEach((car, i) => {
      car.laps = TOTAL_LAPS;
      car.finished = true;
      car.finishTime = 142.35 + i * 1.75;
    });
    game.playerPlace = 1;
    game.camera.x = game.cars[0].x;
    game.camera.y = game.cars[0].y;
    game.clampCamera();
    game.frozen = true;
    return true;
  }
  return false;
}

// Score for a finished race, from the player's result. Shared by the
// live finish and the staged finish shot.
export function scoreRace(player, place, bestLap) {
  const placePoints = [POINTS.win, POINTS.second, POINTS.third, POINTS.fourth][place - 1] || 0;
  const lapBonus = bestLap !== null && bestLap < 47 ? POINTS.bestLapBonus : 0;
  return placePoints + player.stars * POINTS.star + lapBonus;
}
