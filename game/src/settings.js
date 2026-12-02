// Starlight Grand Prix — tuning and roster.
//
// One place for every number a designer would tweak: the world, the cars,
// the drivers and the points. Nothing here knows about the canvas or the
// browser; the other modules read these values and do the work.

export const WORLD = { width: 4600, height: 3000 };
export const ROAD_HALF = 96;
export const TOTAL_LAPS = 3;
export const VIEW = { width: 1280, height: 720 };

// The circuit, as control points for a closed Catmull-Rom loop. The list
// runs from the start line on the main straight, down the long straight,
// round the tight right-hand hairpin, across the top sweeper, through the
// S-curves, and back down the left side to the line.
export const TRACK_POINTS = [
  [700, 2400], [1800, 2420], [3000, 2400], [3700, 2320],
  [4050, 2050], [4100, 1650], [3950, 1250], [3600, 950],
  [3000, 720], [2350, 640], [1750, 780], [1250, 620],
  [700, 850], [480, 1300], [520, 1850], [600, 2150],
];

// The grandstand strip sits on the infield side of the main straight.
export const GRANDSTAND = { x: 1910, y: 2170, w: 1520, h: 195, angle: 0.005 };

// Harbour Loop: the second circuit — tighter and twistier than the
// Starlight Circuit. A serpentine: the main straight runs east into a
// left hairpin, the next leg runs west through a flicking chicane,
// another left hairpin sends it east again, a third hairpin climbs to
// the top straight, and the harbour-side drop down the left edge
// brings it home. Four stacked legs, each on its own band of the
// world, so no leg ever runs beside another.
export const TRACK_POINTS_HARBOUR = [
  [700, 2500], [1400, 2520], [2100, 2490],
  [2600, 2400], [2880, 2220], [2960, 1980],
  [2750, 1780], [2400, 1760], [2150, 1900],
  [1850, 1720], [1550, 1900], [1250, 1760],
  [1000, 1850], [850, 1680], [900, 1450],
  [1200, 1380], [1800, 1420], [2400, 1380],
  [2900, 1420], [3250, 1250], [3350, 1000],
  [3200, 820], [2850, 760], [2200, 700],
  [1600, 800], [1000, 720], [650, 850],
  [480, 1200], [450, 1750], [500, 2200],
];

// The harbour grandstand sits on the infield side of the Harbour Loop's
// main straight, between it and the chicane leg above it.
export const GRANDSTAND_HARBOUR = { x: 1700, y: 2200, w: 1300, h: 130, angle: 0.005 };

// The circuit catalogue: every layout the title screen can pick, in
// selection order. Index 0 is the original Starlight Circuit.
export const CIRCUITS = [
  {
    id: 'starlight',
    name: 'STARLIGHT CIRCUIT',
    tagline: 'Long straights, a tight hairpin and fast S-curves.',
    points: TRACK_POINTS,
    grandstand: GRANDSTAND,
  },
  {
    id: 'harbour',
    name: 'HARBOUR LOOP',
    tagline: 'Tight hairpins, a flicking chicane and short, punchy straights.',
    points: TRACK_POINTS_HARBOUR,
    grandstand: GRANDSTAND_HARBOUR,
  },
];

export const CAR = {
  length: 92,
  width: 48,
  radius: 27,
  accel: 430,
  brake: 980,
  reverseTop: 175,
  topSpeed: 565,
  boostTop: 745,
  boostAccel: 640,
  steerRate: 2.55,
  grip: 9.0,
  driftGrip: 2.1,
  offTrackTop: 330,
  // Display speed is a fiction the HUD tells: pixels per second times this.
  kmhPerPps: 0.45,
};

export const BOOST = {
  start: 60,
  max: 100,
  drain: 30,
  regen: 2.5,
  starGain: 38,
};

// The field. Nova is the player; the other three are rivals. `hue` is the
// hue-rotate applied to the photo car sprite for that driver's livery,
// `line` is the lateral offset of their preferred racing line in pixels,
// `skill` scales their cornering target speed.
export const DRIVERS = [
  { id: 'nova', name: 'Nova', hue: 0, color: '#35c8ff', glow: '#2fb7ff', skill: 1.0, line: -34, temper: 'rookie charge' },
  { id: 'vega', name: 'Vega', hue: 135, color: '#ff4d8d', glow: '#ff2f7e', skill: 1.015, line: 30, temper: 'late braker' },
  { id: 'orion', name: 'Orion', hue: 200, color: '#ffb02e', glow: '#ff9d1b', skill: 0.99, line: 44, temper: 'smooth cruiser' },
  { id: 'lyra', name: 'Lyra', hue: -55, color: '#4dff7a', glow: '#2fe65c', skill: 0.975, line: -46, temper: 'cautious rookie' },
];

export const POINTS = {
  win: 2000,
  second: 1200,
  third: 700,
  fourth: 300,
  star: 150,
  bestLapBonus: 500,
};

export const STAR_COUNT = 12;
export const SLICK_COUNT = 7;
export const TREE_COUNT = 48;
