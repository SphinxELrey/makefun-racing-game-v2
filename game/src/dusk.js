// Dusk lighting: a warm orange-purple evening variant of the night race.
//
// One preset per lighting mode, so the painter never hard-codes a
// colour twice: night is the cool floodlit look the game shipped with,
// dusk is the same track at sunset — a low orange sun, a purple sky,
// warmer floodlights and longer, softer shadows. Purely visual: it
// never touches handling, laps, rivals or the pit lane.

import { VIEW } from './settings.js';

// wash: the tint laid over the ground before the cars go on.
// flood: the floodlight glow and head colour, as an "r, g, b" triple.
// vignette: the darkening at the frame's corners.
// shadow: the ground shadow under each car — dusk's low sun throws it
// long and soft, night's overhead floods keep it short and tight.
export const LIGHTING = {
  night: {
    label: 'NIGHT',
    wash: 'rgba(8, 12, 34, 0.16)',
    flood: '255, 190, 90',
    floodHead: '#ffe9b0',
    vignette: '2, 4, 12',
    shadow: { dx: 6, dy: 8, len: 1.0, alpha: 0.30 },
  },
  dusk: {
    label: 'DUSK',
    wash: 'rgba(64, 22, 48, 0.20)',
    flood: '255, 146, 58',
    floodHead: '#ffd9a0',
    vignette: '30, 8, 40',
    shadow: { dx: 26, dy: 14, len: 1.55, alpha: 0.20 },
  },
};

export function lightingOf(game) {
  return LIGHTING[game.lighting] || LIGHTING.night;
}

// The dusk sky itself, in screen space: a warm orange band low on the
// frame where the sun has set, cooling to purple at the top, with the
// sun's own glow still hanging over the horizon. Painted over the
// world and under the HUD, so the cars and the readouts stay crisp.
export function drawDuskHorizon(ctx) {
  // Warm afterglow along the bottom edge, over the far side of the track.
  const low = ctx.createLinearGradient(0, VIEW.height * 0.55, 0, VIEW.height);
  low.addColorStop(0, 'rgba(255, 122, 48, 0)');
  low.addColorStop(1, 'rgba(255, 122, 48, 0.20)');
  ctx.fillStyle = low;
  ctx.fillRect(0, VIEW.height * 0.55, VIEW.width, VIEW.height * 0.45);
  // Cool purple wash from the top edge, the sky already darkening.
  const high = ctx.createLinearGradient(0, 0, 0, VIEW.height * 0.45);
  high.addColorStop(0, 'rgba(96, 48, 150, 0.22)');
  high.addColorStop(1, 'rgba(96, 48, 150, 0)');
  ctx.fillStyle = high;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height * 0.45);
  // The sun itself, low and wide on the horizon, still glowing.
  const sun = ctx.createRadialGradient(
    VIEW.width * 0.78, VIEW.height * 0.98, 10,
    VIEW.width * 0.78, VIEW.height * 0.98, 320,
  );
  sun.addColorStop(0, 'rgba(255, 176, 92, 0.34)');
  sun.addColorStop(0.5, 'rgba(255, 122, 60, 0.14)');
  sun.addColorStop(1, 'rgba(255, 110, 50, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}
