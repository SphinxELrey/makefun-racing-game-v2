// Starlight Grand Prix — tuning, circuit shape and driver roster.
// One file holds every number that shapes the race, so the rest of the code
// reads as intent instead of magic constants.

export const WORLD = {
  width: 2600,
  height: 1750,
};

// The circuit: control points of a closed Catmull-Rom loop. The shape is a
// long main straight along the bottom, a tight right-hand hairpin, a fast
// climb to the top, S-curves across the top and a sweeping left side back
// down — a silhouette you can recognise from a single screenshot.
export const CIRCUIT_POINTS = [
  [430, 1400],
  [1000, 1440],
  [1620, 1410],
  [2080, 1260],
  [2260, 940],
  [2170, 600],
  [1880, 420],
  [1480, 360],
  [1160, 470],
  [880, 350],
  [540, 430],
  [350, 720],
  [330, 1080],
];

export const ROAD = {
  halfWidth: 80,
  samples: 1500, // centreline samples around the loop
};

export const RACE = {
  laps: 3,
  rivals: 3,
  countdownSeconds: 3,
  lightStepSeconds: 0.75,
};

// Player car physics. Speeds are px/s; the HUD shows speed * KMH as km/h.
export const CAR = {
  radius: 21,
  accel: 430,
  brake: 640,
  reverseMax: 165,
  maxSpeed: 545,
  boostMaxSpeed: 730,
  boostAccel: 920,
  offRoadMaxSpeed: 255,
  steerRate: 2.65, // radians per second at full lock, scaled by speed
  grip: 6.2, // how fast velocity aligns to heading (higher = less slide)
  driftGrip: 2.1, // grip while steering hard at speed
  drag: 0.34, // per-second speed decay from air resistance
  offRoadDrag: 1.7,
  spinTime: 0.7, // seconds of lost control after an oil slick
  boostDrain: 45, // boost meter points per second while boosting
  boostGainStar: 45, // boost meter points per star pickup
};

export const KMH = 0.36; // display speed = px/s * KMH

// The field: Nova drives the cyan car; each rival has its own paint, skill
// and preferred line through the corners.
export const DRIVERS = [
  { name: 'Nova', color: '#37c8ff', dark: '#0b6ea8', hue: 0, skill: 1.0, line: -12, player: true },
  { name: 'Vega', color: '#ff4d8d', dark: '#a3134e', hue: 140, skill: 0.97, line: -34 },
  { name: 'Orion', color: '#ffb02e', dark: '#a86a00', hue: 205, skill: 0.93, line: 30 },
  { name: 'Lyra', color: '#7dff5e', dark: '#2f9e1e', hue: -60, skill: 0.89, line: 0 },
];

export const PICKUPS = {
  stars: 8, // boost stars around the circuit
  oil: 5, // oil slicks
  starRespawnSeconds: 8,
  starBoost: 45,
};

export const SCORE = {
  lap: 500,
  star: 100,
  win: 2000,
  position: [1500, 1000, 600, 300], // by finishing place
  bestLap: 400,
};

export const VIEW = {
  width: 1280,
  height: 720,
  raceZoom: 0.92, // camera zoom while racing
  titleZoom: 0.42, // zoomed-out camera on the title screen
};

// Floodlight masts around the circuit: warm pools of light on the asphalt.
export const FLOODLIGHTS = [
  { x: 700, y: 1240 },
  { x: 1400, y: 1260 },
  { x: 2050, y: 1020 },
  { x: 1960, y: 620 },
  { x: 1200, y: 620 },
  { x: 560, y: 900 },
  { x: 560, y: 1250 },
];
