// Starlight Grand Prix — the game itself: state, loop, laps, scoring.
//
// States: title -> countdown -> racing -> finished. The loop runs on
// requestAnimationFrame; physics steps are clamped so a slow frame never
// teleports a car. The player is always cars[0]; the other three are
// rivals driven by opponents.js.

import { WORLD, ROAD_HALF, TOTAL_LAPS, VIEW, DRIVERS, BOOST, CAR } from './settings.js';
import { circuit, clamp, selectCircuit } from './circuit.js';
import { makeRng } from './rng.js';
import { makeVehicle, placeOnGrid, stepVehicle, trackProgress, collideCars, spinOut } from './vehicle.js';
import { driveRival, driveAutopilot } from './opponents.js';
import { buildStars, buildSlicks, buildTrees, buildTyres, buildLights, updateStars, collectStar, hitSlick } from './hazards.js';
import { loadAssets } from './assets.js';
import { SoundBank } from './sound.js';
import { Keys, readDrive } from './controls.js';
import { Painter } from './paint.js';
import { WetWeather } from './weather.js';
import { applyShot, scoreRace } from './stage.js';
import { loadBestLap, saveBestLap, makeRecording, recordSample, ghostPoseAt, makeGhostMatcher, matchGhostSample } from './ghost.js';
import { pitRefillRate } from './pitlane.js';
import { wearTyres, refitTyres, layRubber } from './tyres.js';
import { slipstreamFor } from './slipstream.js';
import {
  makeChampionship,
  championshipCircuitIndex,
  championshipIsFinalRound,
  awardChampionshipPoints,
} from './championship.js';

const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot');
const AUTOPILOT = params.get('autopilot') === '1';

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = 'title';
    this.paused = false;
    this.frozen = false;
    this.raceTime = 0;
    this.animTime = 0;
    this.countT = 3;
    this.goT = 0;
    this.finalLapT = 0;
    this.results = null;
    this.cars = [];
    this.stars = [];
    this.slicks = [];
    this.trees = [];
    this.tyres = [];
    this.lights = [];
    // Which circuit is picked on the title screen: 0 is the Starlight
    // Circuit, 1 is Harbour Loop. The ?circuit=2 query picks Harbour
    // Loop straight away, for screenshots and playtests.
    this.circuitIndex = 0;
    // Race mode: 'race' is the normal three-rival race (the default),
    // 'trial' is a solo time trial against the clock and the best-lap
    // ghost, 'champ' is a three-race championship season with points
    // across the races. The ?mode=trial and ?mode=champ queries pick a
    // mode straight away.
    this.mode = 'race';
    // Lighting: 'night' is the floodlit look, 'dusk' is the warm
    // orange-purple evening variant. The ?light=dusk query picks dusk
    // straight away, for screenshots and playtests.
    this.lighting = 'night';
    // Championship state: the season's points table while mode is
    // 'champ', and which round has already been scored, so a race that
    // is restarted or finalised twice can never pay its points twice.
    this.championship = null;
    this.champScoredRound = -1;
    // Time-trial state: the stored best lap for this circuit, the ghost
    // replaying it this run, the lap being recorded, the live delta in
    // seconds (negative means ahead of the ghost) and whether this run
    // has already beaten the best lap.
    this.ghost = null;
    this.ghostBest = null;
    this.ghostPose = null;
    this.delta = null;
    this.newBest = false;
    this.recording = makeRecording();
    this.ghostMatcher = makeGhostMatcher();
    // Slipstream telemetry: how long the player rode a tow this race,
    // and how many times they tucked into one — for the playtest.
    this.slipTime = 0;
    this.slipCount = 0;
    this.pickupRng = makeRng(99);
    this.skidMarks = [];
    // The rubbered-in racing line: permanent dark marks laid where
    // the field slides, never fading, so the corners darken lap by lap.
    this.rubberMarks = [];
    this.particles = [];
    this.camera = { x: WORLD.width / 2, y: WORLD.height / 2 };
    this.keys = new Keys();
    this.sound = new SoundBank();
    this.painter = null;
    this.weather = new WetWeather();
    this.assets = null;
    this.lastBeep = 4;
    this.finishSlowdown = 0;
    this._lastFrame = 0;
    this._skidTimer = 0;
    this._thudTimer = 0;
  }

  async init() {
    this.assets = await loadAssets();
    this.painter = new Painter(this.canvas, this.assets);
    const circuitParam = params.get('circuit');
    if (circuitParam === '2' || circuitParam === 'harbour') this.circuitIndex = 1;
    if (params.get('mode') === 'trial') this.mode = 'trial';
    if (params.get('mode') === 'champ') this.mode = 'champ';
    if (params.get('light') === 'dusk') this.lighting = 'dusk';
    this.resetWorld(1);
    if (SHOT) applyShot(this, SHOT);
    this._lastFrame = performance.now();
    const loop = (now) => {
      const dt = clamp((now - this._lastFrame) / 1000, 0, 0.033);
      this._lastFrame = now;
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  resetWorld(seed) {
    // The picked circuit becomes the active loop first, so the grid,
    // the stars, the slicks, the trees, the tyre stacks and the lights
    // are all built on the layout being raced — and the painter's road
    // and finish line are rebuilt to match it.
    selectCircuit(this.circuitIndex);
    if (this.painter) this.painter.rebuildTrack();
    const rng = makeRng(seed);
    this.cars = DRIVERS.map((driver, i) => makeVehicle(driver, i));
    // Grid order: Vega, Orion, Nova, Lyra — the player starts second.
    const gridOrder = [1, 2, 0, 3];
    this.cars.forEach((car, i) => {
      car.gridSlot = gridOrder[i];
    });
    this.cars.forEach((car) => placeOnGrid(car, this.cars.length));
    // Time trial is a solo run: the rivals stay in the paddock, and
    // the player races the clock and the ghost instead.
    if (this.mode === 'trial') this.cars = this.cars.slice(0, 1);
    this.stars = buildStars(rng);
    this.slicks = buildSlicks(rng);
    this.trees = buildTrees(rng);
    this.tyres = buildTyres(rng);
    this.lights = buildLights();
    this.skidMarks = [];
    this.rubberMarks = [];
    this.particles = [];
    this.slipTime = 0;
    this.slipCount = 0;
    this.weather.reset();
    this.raceTime = 0;
    this.countT = 3;
    this.goT = 0;
    this.finalLapT = 0;
    this.results = null;
    this.playerPlace = null;
    this.state = 'title';
    this.paused = false;
    this.frozen = false;
    this.finishSlowdown = 0;
    // A fresh world means a fresh ghost: nothing from a previous run
    // leaks into the title screen or the next race. The stored best
    // lap is reloaded when a trial actually starts.
    this.ghost = null;
    this.ghostBest = null;
    this.ghostPose = null;
    this.delta = null;
    this.newBest = false;
    this.recording = makeRecording();
    this.ghostMatcher = makeGhostMatcher();
    const start = circuit.pointAt(circuit.length - 120);
    this.camera.x = start.x;
    this.camera.y = start.y;
    this.clampCamera();
  }

  clampCamera() {
    this.camera.x = clamp(this.camera.x, VIEW.width / 2, WORLD.width - VIEW.width / 2);
    this.camera.y = clamp(this.camera.y, VIEW.height / 2, WORLD.height - VIEW.height / 2);
  }

  positionOf(car) {
    // Once the player has finished, their place is frozen at the flag,
    // even while the rest of the field is still racing behind them.
    if (car === this.cars[0] && this.playerPlace && this.state === 'finished') {
      return this.playerPlace;
    }
    let place = 1;
    for (const other of this.cars) {
      if (other !== car && other.race > car.race) place += 1;
    }
    return place;
  }

  // Pick another circuit from the title screen and rebuild the world
  // on it. The race has not started yet, so nothing else needs saving.
  switchCircuit(index) {
    const next = selectCircuit(index);
    if (next === this.circuitIndex) return;
    this.circuitIndex = next;
    this.resetWorld(1);
  }

  // Flip between the normal race and the solo time trial from the
  // title screen, and rebuild the world on the new mode: the rivals
  // join or leave the grid with it.
  toggleMode() {
    this.mode = this.mode === 'trial' ? 'race' : 'trial';
    this.championship = null;
    this.resetWorld(1);
  }

  // Flip the three-race championship season on or off from the title
  // screen. Leaving it clears the season, so a fresh one always starts
  // at round one with every driver on zero points.
  toggleChampionship() {
    this.mode = this.mode === 'champ' ? 'race' : 'champ';
    this.championship = null;
    this.champScoredRound = -1;
    this.resetWorld(1);
  }

  // Flip between the floodlit night and the dusk evening from the
  // title screen. Lighting is purely visual, so the world stays as it
  // is — no rebuild, no restart, the race just changes its sky.
  toggleLighting() {
    this.lighting = this.lighting === 'dusk' ? 'night' : 'dusk';
  }

  // The next race of the season, or back to the title screen once the
  // champion is crowned. Enter on the finish panel moves the season on;
  // the season's points carry over, nothing else does.
  advanceChampionship() {
    if (!this.championship) return;
    if (!championshipIsFinalRound(this.championship)) {
      this.championship.round += 1;
      this.startRace();
    } else {
      this.championship = null;
      this.champScoredRound = -1;
      this.mode = 'race';
      this.resetWorld(1);
    }
  }

  startRace() {
    this.sound.unlock();
    // A championship race always runs on its round's circuit, whatever
    // the title screen showed: the season fixes the calendar.
    if (this.mode === 'champ') {
      if (!this.championship) this.championship = makeChampionship();
      this.circuitIndex = championshipCircuitIndex(this.championship);
    }
    this.resetWorld(1);
    this.state = 'countdown';
    this.countT = 3;
    this.lastBeep = 4;
    if (this.mode === 'trial') {
      // The ghost for this run is the best lap already stored for this
      // circuit, frozen at the start: beating it mid-run does not
      // change the car being chased until the next run.
      this.ghostBest = loadBestLap(circuit.id);
      this.ghost = this.ghostBest;
    } else {
      this.ghost = null;
      this.ghostBest = null;
    }
  }

  frame(dt) {
    this.animTime += dt;
    // Global keys, whatever the state.
    if (this.keys.wasPressed('KeyM')) {
      this.sound.unlock();
      this.sound.toggleMute();
    }
    if (this.keys.wasPressed('KeyR') && (this.state === 'racing' || this.state === 'finished' || this.state === 'countdown')) {
      this.startRace();
    }
    if (!this.frozen) this.update(dt);
    // The weather keeps falling even while a screenshot scene is
    // frozen, so the rain and spray stay alive in the staged shots.
    if (!this.paused) this.weather.update(dt, this);
    this.painter.draw(this);
    this.keys.endFrame();
  }

  update(dt) {
    if (this.state === 'title') {
      // ← → steps between circuits; 1 / 2 jumps straight to one. In a
      // championship the season fixes the calendar, so the picker rests
      // while the mode is on.
      if (this.mode !== 'champ') {
        if (this.keys.wasPressed('ArrowLeft')) this.switchCircuit(this.circuitIndex - 1);
        if (this.keys.wasPressed('ArrowRight')) this.switchCircuit(this.circuitIndex + 1);
        if (this.keys.wasPressed('Digit1')) this.switchCircuit(0);
        if (this.keys.wasPressed('Digit2')) this.switchCircuit(1);
      }
      // T flips between the normal race and the solo time trial; C
      // flips the three-race championship season on and off; L flips
      // the lighting between the floodlit night and the dusk evening.
      if (this.keys.wasPressed('KeyT')) this.toggleMode();
      if (this.keys.wasPressed('KeyC')) this.toggleChampionship();
      if (this.keys.wasPressed('KeyL')) this.toggleLighting();
      if (this.keys.wasPressed('Enter')) this.startRace();
      // Slow drift of the camera over the start line while waiting.
      const start = circuit.pointAt(circuit.length - 120);
      this.camera.x += (start.x - this.camera.x) * Math.min(1, dt * 1.2);
      this.camera.y += (start.y - this.camera.y) * Math.min(1, dt * 1.2);
      this.clampCamera();
      return;
    }
    if (this.keys.wasPressed('KeyP') && (this.state === 'racing' || this.state === 'countdown')) {
      this.paused = !this.paused;
    }
    if (this.paused) return;

    if (this.state === 'countdown') {
      this.countT -= dt;
      const number = Math.ceil(this.countT);
      if (number < this.lastBeep && number >= 1) {
        this.lastBeep = number;
        this.sound.countBeep(false);
      }
      if (this.countT <= 0) {
        this.state = 'racing';
        this.goT = 0.9;
        this.sound.countBeep(true);
      }
      return;
    }

    if (this.state === 'racing') this.updateRace(dt);
    else if (this.state === 'finished') {
      // Enter on a championship finish panel moves the season on to the
      // next race, or back to the title screen once the champion is
      // crowned. In a normal race Enter does nothing here.
      if (this.mode === 'champ' && this.results && this.keys.wasPressed('Enter')) {
        this.advanceChampionship();
      }
      this.updateFinished(dt);
    }

    if (this.goT > 0) this.goT -= dt;
    if (this.finalLapT > 0) this.finalLapT -= dt;
  }

  updateRace(dt) {
    this.raceTime += dt;
    const player = this.cars[0];
    const input = AUTOPILOT ? driveAutopilot(player, this.cars.slice(1)) : readDrive(this.keys);
    if (!AUTOPILOT) this.sound.unlock();

    // Boost meter: drain while boosting, refill fast in the pit lane —
    // faster the slower the car crawls — and trickle back otherwise.
    if (input.boost && player.boost > 0 && player.vf > 60) {
      player.boost = Math.max(0, player.boost - BOOST.drain * dt);
      if (!player.boosting) this.sound.whoosh();
    } else if (player.inPit) {
      player.boost = Math.min(BOOST.max, player.boost + pitRefillRate(player.vf) * dt);
    } else {
      player.boost = Math.min(BOOST.max, player.boost + BOOST.regen * dt);
    }

    for (const car of this.cars) {
      const drive = car === player ? input : driveRival(car, player, dt);
      if (car !== player) {
        if (drive.boost && car.boost > 0) car.boost = Math.max(0, car.boost - BOOST.drain * dt);
        else if (car.inPit) car.boost = Math.min(BOOST.max, car.boost + pitRefillRate(car.vf) * dt);
        else car.boost = Math.min(BOOST.max, car.boost + BOOST.regen * dt);
      }
      const wasDrifting = car.drifting;
      // Slipstream: a car tucked in behind a rival on the same stretch
      // meets less drag, so its top speed climbs — the tow that lets a
      // chaser sit on a gearbox down the straight. Worked out fresh
      // every frame, for every car, before the physics step uses it.
      const wasSlip = car.slip;
      car.slip = !!slipstreamFor(car, this.cars);
      if (car === player) {
        if (car.slip) this.slipTime += dt;
        if (car.slip && !wasSlip) this.slipCount += 1;
      }
      stepVehicle(car, drive, dt);
      // Tyres: sliding wears them, the grip falls with the tread, the
      // pit lane fits fresh rubber, and every slide paints the racing
      // line a little darker for the rest of the race.
      wearTyres(car, dt, drive);
      if (car.inPit) refitTyres(car, dt);
      layRubber(this, car, dt);
      if (car.drifting && !wasDrifting && car === player) this.sound.blip(220, 0.12, 'sawtooth', 0.06);
      // Lap crossings and the final-lap call.
      const crossed = trackProgress(car, this.raceTime, TOTAL_LAPS, circuit.length);
      for (const lap of crossed) {
        if (car === player && lap.lap === TOTAL_LAPS - 1) this.finalLapT = 2.5;
        if (car === player && this.mode === 'trial') this.onPlayerLapCrossed(lap);
        if (car === player && lap.lap === TOTAL_LAPS) this.finishRace();
      }
      // Pickups and hazards.
      if (collectStar(car, this.stars)) {
        car.boost = Math.min(BOOST.max, car.boost + BOOST.starGain);
        car.stars += 1;
        if (car === player) this.sound.chime();
      }
      if (hitSlick(car, this.slicks)) {
        spinOut(car);
        if (car === player) {
          this.sound.thud();
          this.sound.blip(160, 0.4, 'sawtooth', 0.12);
        }
      }
      // A rolling average speed, used to estimate a rival's finish.
      car.avgSpeed = car.avgSpeed * 0.98 + Math.abs(car.vf) * 0.02;
    }

    // Car-to-car contact.
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const closing = collideCars(this.cars[i], this.cars[j]);
        if (closing > 140 && this._thudTimer <= 0 && (i === 0 || j === 0)) {
          this.sound.thud();
          this._thudTimer = 0.6;
        }
      }
    }
    if (this._thudTimer > 0) this._thudTimer -= dt;

    updateStars(this.stars, this.pickupRng, dt);
    this.updateMarksAndParticles(dt, player, input);

    // Time trial: record this lap's line, and work out where the ghost
    // is and how the player stands against it, every frame. The ghost
    // pose is replayed by lap time; the delta is matched by position,
    // so a snap in the car's track position can never spike it.
    if (this.mode === 'trial' && this.state === 'racing') {
      const lapTime = this.raceTime - player.lapStart;
      const lapArc = clamp(player.race - (player.startRace + player.laps * circuit.length), 0, circuit.length);
      recordSample(this.recording, lapTime, lapArc, player.x, player.y, player.heading);
      if (this.ghost) {
        this.ghostPose = ghostPoseAt(this.ghost, lapTime);
        // Ahead is negative: the player's lap time minus the ghost's
        // lap time at the same point on the track.
        this.delta = lapTime - matchGhostSample(this.ghost, this.ghostMatcher, player.x, player.y);
      } else {
        this.ghostPose = null;
        this.delta = null;
      }
    }

    // Camera follows the player, smoothly.
    this.camera.x += (player.x - this.camera.x) * Math.min(1, dt * 5);
    this.camera.y += (player.y - this.camera.y) * Math.min(1, dt * 5);
    this.clampCamera();

    const speedNorm = clamp(Math.abs(player.vf) / CAR.topSpeed, 0, 1.15);
    this.sound.setEngine(speedNorm, player.boosting, true);
  }

  updateFinished(dt) {
    // The field keeps rolling behind the panel; the player coasts to a stop.
    const player = this.cars[0];
    for (const car of this.cars) {
      if (car.finished) continue;
      const drive = driveRival(car, player, dt);
      stepVehicle(car, drive, dt);
      const crossed = trackProgress(car, this.raceTime, TOTAL_LAPS, circuit.length);
      for (const lap of crossed) {
        if (lap.lap === TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = this.raceTime;
        }
      }
    }
    this.raceTime += dt;
    this.finishSlowdown += dt;
    if (!this.results && this.cars.every((c) => c.finished)) {
      this.finaliseResults();
    }
    if (this.finishSlowdown > 25) {
      // Everyone still out gets an estimated finish; the panel is final.
      for (const car of this.cars) {
        if (!car.finished) {
          car.finished = true;
          car.finishTime = this.raceTime + (car.startRace + TOTAL_LAPS * circuit.length - car.race) / Math.max(240, car.avgSpeed || 430);
        }
      }
      this.finaliseResults();
      this.finishSlowdown = -1e9;
    }
    this.updateMarksAndParticles(dt, player, { up: false, down: true, steer: 0, boost: false });
    this.sound.setEngine(0, false, false);
  }

  updateMarksAndParticles(dt, player, input) {
    // Skid marks from the player's rear wheels while drifting.
    this._skidTimer -= dt;
    if (player.drifting && Math.abs(player.vf) > 200 && this._skidTimer <= 0) {
      this._skidTimer = 0.03;
      const back = 34;
      const bx = player.x - Math.cos(player.heading) * back;
      const by = player.y - Math.sin(player.heading) * back;
      this.skidMarks.push({ x: bx, y: by, angle: player.heading, life: 1 });
      if (this.skidMarks.length > 420) this.skidMarks.splice(0, this.skidMarks.length - 420);
    }
    for (const mark of this.skidMarks) mark.life -= dt * 0.22;
    this.skidMarks = this.skidMarks.filter((m) => m.life > 0);

    // Boost sparks and drift smoke.
    if (player.boosting && Math.abs(player.vf) > 200) {
      for (let i = 0; i < 3; i++) {
        const back = 52 + Math.random() * 18;
        const side = (Math.random() - 0.5) * 30;
        this.particles.push({
          x: player.x - Math.cos(player.heading) * back - Math.sin(player.heading) * side,
          y: player.y - Math.sin(player.heading) * back + Math.cos(player.heading) * side,
          vx: -Math.cos(player.heading) * 120 + (Math.random() - 0.5) * 60,
          vy: -Math.sin(player.heading) * 120 + (Math.random() - 0.5) * 60,
          life: 0.5, maxLife: 0.5, size: 3 + Math.random() * 3, color: '#ffd94a',
        });
      }
    }
    if (player.drifting && Math.abs(player.vf) > 240) {
      this.particles.push({
        x: player.x - Math.cos(player.heading) * 34,
        y: player.y - Math.sin(player.heading) * 34,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40,
        life: 0.8, maxLife: 0.8, size: 7 + Math.random() * 5, color: '#8a8f98',
      });
    }
    // Slipstream streaks: pale lines rushing past the car while it
    // rides a rival's tow, so the tow is visible as well as felt.
    if (player.slip && Math.abs(player.vf) > 300) {
      for (let i = 0; i < 2; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const along = (Math.random() - 0.5) * 90;
        const across = 44 + Math.random() * 26;
        this.particles.push({
          x: player.x + Math.cos(player.heading) * along - Math.sin(player.heading) * side * across,
          y: player.y + Math.sin(player.heading) * along + Math.cos(player.heading) * side * across,
          vx: -Math.cos(player.heading) * 260,
          vy: -Math.sin(player.heading) * 260,
          life: 0.35, maxLife: 0.35, size: 2 + Math.random() * 2, color: '#cfe8ff',
        });
      }
    }
    if (this.particles.length > 320) this.particles.splice(0, this.particles.length - 320);
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // A lap crossed in time trial: close its recording at the line, and
  // if it beats the stored best for this circuit, keep it as the ghost
  // the next run chases. The next lap starts a fresh recording.
  onPlayerLapCrossed(lap) {
    const player = this.cars[0];
    const rec = this.recording;
    rec.t.push(lap.time);
    rec.arc.push(circuit.length);
    rec.x.push(player.x);
    rec.y.push(player.y);
    rec.heading.push(player.heading);
    const best = this.ghostBest ? this.ghostBest.time : Infinity;
    if (lap.time < best) {
      saveBestLap(circuit.id, lap.time, rec);
      this.ghostBest = loadBestLap(circuit.id);
      this.newBest = true;
    }
    this.recording = makeRecording();
    // The ghost starts its lap over at the line, so the matcher does too.
    this.ghostMatcher = makeGhostMatcher();
  }

  finishRace() {
    const player = this.cars[0];
    player.finished = true;
    player.finishTime = this.raceTime;
    this.playerPlace = this.positionOf(player);
    this.state = 'finished';
    this.finishSlowdown = 0;
    this.sound.fanfare();
    // If the whole field is already home, finalise at once.
    if (this.cars.every((c) => c.finished)) this.finaliseResults();
  }

  finaliseResults() {
    const player = this.cars[0];
    const standings = this.cars
      .map((car) => ({ car, time: car.finishTime ?? this.raceTime + 30 }))
      .sort((a, b) => a.time - b.time)
      .map((row, i) => ({ ...row, place: i + 1 }));
    const mine = standings.find((r) => r.car === player);
    this.results = {
      mode: this.mode,
      newBest: this.newBest,
      lapTimes: player.lapTimes.slice(),
      finalTime: player.finishTime ?? this.raceTime,
      bestLap: player.bestLap,
      score: scoreRace(player, mine.place, player.bestLap),
      standings,
    };
    // A championship race pays its points into the season, once per
    // round: the guard stops a re-finalised or restarted race from
    // paying the same round twice.
    if (this.mode === 'champ' && this.championship && this.champScoredRound !== this.championship.round) {
      this.results.racePoints = awardChampionshipPoints(this.championship, standings);
      this.results.championship = this.championship;
      this.results.champRound = this.championship.round;
      this.champScoredRound = this.championship.round;
    }
  }
}

const canvas = document.getElementById('race');
const game = new Game(canvas);
window.__sgp = game;
game.init().catch((err) => {
  const el = document.getElementById('race');
  if (el) el.insertAdjacentHTML('afterend', `<p style="color:#fff">${String(err)}</p>`);
  throw err;
});
