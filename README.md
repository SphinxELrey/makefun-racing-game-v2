# Starlight Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/SphinxELrey/makefun-racing-game-v2/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000?ref=71s0vnnx)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/SphinxELrey/makefun-racing-game-v2/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000?ref=71s0vnnx)

A photorealistic night race for the [make.fun best racing game bounty](https://make.fun/c/best-racing-game-20261202-2000): a complete, original top-down 2D racing game that plays offline in a desktop browser from its own static files.

You are Nova, a rookie pilot in the Starlight Grand Prix. Race 3 laps around a floodlit night circuit against three rivals — Vega, Orion and Lyra — each with their own paint, racing line and temperament. Brake early for the hairpin, grab boost stars, dodge the oil slicks, and hold the field close all the way to the chequered flag.

## How to play

- **↑ / W** accelerate, **↓ / S** brake and reverse
- **← → / A D** steer (steer hard at speed to drift)
- **Space** boost (uses the boost meter; refill it with boost stars)
- **Enter** start the race, **R** restart, **P** pause, **M** mute, **T** switch between race and time trial, **L** toggle dusk lighting

## What's in the race

- A closed circuit with a long main straight, a tight hairpin, S-curves and a sweeper, photographed in a realistic night style: real asphalt and grass textures, photo cars, a photo grandstand and photo trees under warm floodlights
- 3 laps, live lap counter, speed readout in km/h, position (1st–4th), race time, best lap and a minimap
- Boost stars that refill the boost meter, oil slicks that spin you out, tyre stacks guarding the corners
- Rival AI that follows its own racing line, brakes for corners and rubber-bands to keep the field close
- Headlight beams and brake lights: every car throws a warm headlight cone onto the track ahead with a shimmering light pool, and red taillights that flare bright when the car brakes
- A wet night track: light rain slants across the frame, droplets ripple on the asphalt, fast cars throw up a spray plume behind their rear tyres, and the floodlights and headlights shimmer back off the wet road
- Two circuits on the title screen: the Starlight Circuit and the tighter, twistier Harbour Loop, with its own hairpins and chicane — pick with ← → or 1 / 2 before the race, and the laps, rivals, minimap and weather all follow the layout you pick
- Time trial mode (press **T** on the title screen): a solo 3-lap run against the clock, with a translucent ghost replaying your best lap's line for that circuit, a live ahead/behind delta on the HUD, and a "NEW BEST LAP!" callout when you beat it
- Championship mode (press **C** on the title screen): a three-race season — Starlight, Harbour, Starlight — with points 10 · 6 · 4 · 2 for 1st–4th in each race, a live standings table on the HUD, a season table between races, and a "CHAMPION!" callout for the winner after the third race
- A pit lane beside the main straight on both circuits: turn in past the PIT sign, hold the 90 km/h limit, and the boost meter refills — faster the slower you crawl — while the field streams past on the road
- Tyre wear and a rubbered-in racing line: drifting, hard cornering, running wide and boosting all wear the tyres, and bald tyres hold the road worse — the grip falls with the tread. The pit lane fits a fresh set as well as refilling boost, and every slide lays permanent rubber on the asphalt, so the corners darken lap by lap where the field has been working
- Slipstream: tuck in behind a rival on a straight and the tow lifts your top speed 6% — the HUD calls SLIPSTREAM while you ride it, with pale streaks rushing past the car. It only pays at racing speed, so the hairpins are still all you
- A live gap-times position tower: the field in running order on the HUD, each row's gap to the car ahead in seconds, the leader marked and the player picked out in gold — and a gold FINAL LAP callout across the tower on the last lap
- A crowd along the main straight: a photographic stand of fans outside the pit lane, with a row of coloured pennant flags waving on the fence as the field streams past
- Dusk lighting (press **L** on the title screen, or `?light=dusk`): a warm orange-purple evening sky over the same floodlit track — longer, softer shadows and warmer floodlights — with the rain, headlights, brake lights and pit lane all still working under it
- A start-light countdown, a final-lap call, and a finish screen with final time, best lap, standings and score
- Synthesised WebAudio sound: an engine that follows your speed, boost whoosh, pickup chimes and a bass-line music loop — no audio files

## Run it

Serve `game/` with any static server and open `game/index.html` in a desktop browser:

```
node serve.mjs   # serves game/ on http://localhost:8080
```

No build step, no network requests, no libraries — just the files under `game/`.

## Layout

- `game/index.html` — the page and canvas
- `game/src/settings.js` — tuning, circuit shape, drivers, scoring
- `game/src/circuit.js` — the circuit spline and all position-on-track math
- `game/src/vehicle.js` — car physics, collisions, lap crossing
- `game/src/opponents.js` — rival drivers: racing lines, braking, rubber-banding
- `game/src/hazards.js` — boost stars, oil slicks, tyre stacks
- `game/src/sound.js` — synthesised engine, effects and music
- `game/src/controls.js` — keyboard input
- `game/src/assets.js` — photo asset loading, car sprite masks and liveries
- `game/src/paint.js` — all canvas drawing: photo world, cars, HUD, screens
- `game/src/weather.js` — wet-track rain, droplet ripples, tyre spray and light reflections
- `game/src/pitlane.js` — the pit lane: its geometry on each circuit, the speed limit, the boost refill rate and the verge
- `game/src/tyres.js` — tyre wear and the rubbered-in racing line: wear rates, grip loss, pit-lane refits and permanent rubber marks
- `game/src/slipstream.js` — the tow behind a rival: gap, lateral and speed windows, +6% top speed
- `game/src/stage.js` — staged screenshot scenes (`?shot=start|race|drift|tyres|pit|tower|finish|champ`)
- `game/src/championship.js` — the three-race season: points per finish, standings table, champion
- `game/src/rng.js` — seeded RNG for deterministic scenes
- `game/src/game.js` — game loop and race state
- `game/assets/*.jpg` — original photographic art made for this game
- `main.ts` — the entry program: copies `game/` and `screenshots/` and writes the dossier
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
