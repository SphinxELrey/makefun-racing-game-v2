// Photo assets: loads the generated images under game/assets/ and turns
// them into sprites the renderer can draw. The car photo is cut to a
// car-shaped silhouette (the photo's black background is masked away) and
// hue-shifted into each rival's livery, so one photo becomes four cars.
// Trees and tyre stacks are cut to circles; the grandstand is cropped to
// the stands themselves. Nothing here touches the network: every image is
// a local file under game/assets/.

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${src}`));
    img.src = src;
  });
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// The car photo's outline, in the photo's own pixels. The photo is 1600x1600
// with the car lying across the middle band, nose to the right; the crop
// keeps that band and the mask keeps only the car's silhouette.
const CAR_CROP = { x: 70, y: 440, w: 1500, h: 720 };

function carOutlinePath(ctx, w, h) {
  // A car silhouette: flat rear with the wing on the left, a long roofline,
  // a tapered nose on the right. Drawn in the cropped photo's coordinates.
  ctx.beginPath();
  ctx.moveTo(30, 150);
  ctx.bezierCurveTo(30, 50, 160, 22, 320, 18);
  ctx.bezierCurveTo(700, 8, 1050, 16, 1230, 48);
  ctx.bezierCurveTo(1380, 80, 1450, 190, 1462, 360);
  ctx.bezierCurveTo(1450, 530, 1380, 640, 1230, 672);
  ctx.bezierCurveTo(1050, 704, 700, 712, 320, 702);
  ctx.bezierCurveTo(160, 698, 30, 670, 30, 570);
  ctx.closePath();
}

function cutCarSprite(photo) {
  const { w, h } = CAR_CROP;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.drawImage(photo, CAR_CROP.x, CAR_CROP.y, w, h, 0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  carOutlinePath(ctx, w, h);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

function hueShiftSprite(sprite, degrees) {
  if (!degrees) return sprite;
  const c = makeCanvas(sprite.width, sprite.height);
  const ctx = c.getContext('2d');
  ctx.filter = `hue-rotate(${degrees}deg) saturate(1.15)`;
  ctx.drawImage(sprite, 0, 0);
  return c;
}

function cutCircleSprite(img, cx, cy, r) {
  const size = Math.ceil(r * 2);
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2, 0, 0, size, size);
  return c;
}

export async function loadAssets() {
  const [grassImg, asphaltImg, carImg, treeImg, grandstandImg, tyresImg] = await Promise.all([
    loadImage('./assets/grass.jpg'),
    loadImage('./assets/asphalt.jpg'),
    loadImage('./assets/car.jpg'),
    loadImage('./assets/tree.jpg'),
    loadImage('./assets/grandstand.jpg'),
    loadImage('./assets/tyres.jpg'),
  ]);

  const baseCar = cutCarSprite(carImg);

  const assets = {
    grassImg,
    asphaltImg,
    grandstandImg,
    // Car sprites keyed by hue shift in degrees (0 = Nova's cyan).
    carSprites: {
      0: baseCar,
      140: hueShiftSprite(baseCar, 140), // Vega, pink
      205: hueShiftSprite(baseCar, 205), // Orion, amber
      '-60': hueShiftSprite(baseCar, -60), // Lyra, green
    },
    // Tree canopy, cut to a circle around the foliage.
    treeSprite: cutCircleSprite(treeImg, 800, 800, 760),
    // Tyre stack, cut to a circle around the stack.
    tyreSprite: cutCircleSprite(tyresImg, 800, 800, 700),
    ready: true,
  };
  return assets;
}
