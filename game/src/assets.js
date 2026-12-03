// Photo assets: loading, and turning the car photograph into per-driver
// sprites. The car photo faces right on a black studio background, so the
// loader cuts the background out by luminance — dark pixels become
// transparent — and then hue-shifts a copy for each driver's livery.
// Everything else is drawn straight from its photograph.

import { DRIVERS } from './settings.js';

const FILES = {
  asphalt: 'assets/asphalt.jpg',
  grass: 'assets/grass.jpg',
  grandstand: 'assets/grandstand.jpg',
  crowd: 'assets/crowd.jpg',
  tree: 'assets/tree.jpg',
  car: 'assets/car.jpg',
  tyres: 'assets/tyres.jpg',
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${src}`));
    img.src = src;
  });
}

export async function loadAssets() {
  const entries = await Promise.all(
    Object.entries(FILES).map(async ([key, src]) => [key, await loadImage(src)]),
  );
  const images = Object.fromEntries(entries);
  return { images, carArt: buildCarArt(images.car) };
}

// The car in its photograph: nose right, tail wing left, roughly inside
// this crop of the 1600x1600 frame.
const CAR_CROP = { x: 100, y: 500, w: 1380, h: 700 };
const SPRITE_W = 184;
const SPRITE_H = 94;

function maskCar(carImg) {
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_W;
  canvas.height = SPRITE_H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(carImg, CAR_CROP.x, CAR_CROP.y, CAR_CROP.w, CAR_CROP.h, 0, 0, SPRITE_W, SPRITE_H);
  const data = ctx.getImageData(0, 0, SPRITE_W, SPRITE_H);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    // Luminance decides what is car and what is studio black. A soft
    // ramp keeps the edges from going crunchy.
    const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    const a = (lum - 12) / 46;
    px[i + 3] = a <= 0 ? 0 : a >= 1 ? 255 : Math.round(a * 255);
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

function buildCarArt(carImg) {
  const base = maskCar(carImg);
  const art = {};
  for (const driver of DRIVERS) {
    if (driver.hue === 0) {
      art[driver.id] = base;
      continue;
    }
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_W;
    canvas.height = SPRITE_H;
    const ctx = canvas.getContext('2d');
    ctx.filter = `hue-rotate(${driver.hue}deg) saturate(1.2)`;
    ctx.drawImage(base, 0, 0);
    art[driver.id] = canvas;
  }
  return art;
}
