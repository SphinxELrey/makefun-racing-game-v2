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
