// Bake the two landscape backdrops and non-WebGL fallbacks from local geometry.
// Run with node scripts/render-grove.mjs using the project's Chrome test setup.
import { chromium } from 'playwright';
import { build } from 'esbuild';
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

function landscape(night) {
  let seed = 112;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const noise = Array.from({ length: 8192 }, rand);
  function n(x) {
    const i = Math.floor(x),
      t = x - i;
    return noise[i & 8191] * (1 - t) + noise[(i + 1) & 8191] * t - 0.5;
  }
  const w = 1800,
    h = 850,
    mid = 900,
    horizon = 590;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  function gradient(top, bottom, colors) {
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    return g;
  }
  function spot(x, y, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function glow(x, y, r, color) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + '00');
    spot(x, y, r, g);
  }
  ctx.fillStyle = gradient(
    0,
    horizon,
    night
      ? ['#0c2534', '#245267', '#7193a0', '#deb595']
      : ['#c0e2d8', '#e5efda', '#ffe7b9', '#ffcc80'],
  );
  ctx.fillRect(0, 0, w, h);
  if (night)
    for (let i = 0; i < 440; i++) spot(rand() * w, rand() * 450, rand() * 1.5, '#fffbd8aa');
  for (let i = 0; i < 142; i++) {
    const x = rand() * w,
      y = 90 + rand() * 340;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.06 + rand() * 0.13);
    glow(0, 0, 50 + rand() * 180, night ? '#cee7f208' : '#fffde729');
    ctx.restore();
  }
  const sun = mid + 357;
  glow(sun, 249, 265, night ? '#a6cff94d' : '#ffd683c0');
  glow(sun, 249, 116, night ? '#dfeeff55' : '#fff8bce0');
  spot(sun, 249, 43, night ? '#fffce7' : '#fffef0');
  // Distance haze, fractal ridgelines and stands of conifers.
  const hills = night
    ? ['#658293', '#47677a', '#294c60', '#183448', '#102934']
    : ['#bdc9ad', '#94b6a1', '#6b9c8a', '#34746b', '#19534f'];
  function pine(x, y, size, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    for (let k = 1; k <= 54; k++)
      ctx.lineTo(x - size * k * (0.0008 + 0.0034 * rand()), y - size + (k * size) / 54);
    for (let k = 54; k >= 1; k--)
      ctx.lineTo(x + size * k * (0.0008 + 0.0034 * rand()), y - size + (k * size) / 54);
    ctx.closePath();
    ctx.fill();
  }
  for (let layer = 0; layer < 5; layer++) {
    const top = 412 + layer * 50;
    const fill = gradient(top - 100, 600, [
      hills[layer],
      hills[layer],
      night ? '#71929b' : '#c5dac0',
    ]);
    for (let x = 0; x < w; x++) {
      const t = x + layer * 329;
      const v = Math.min(1.5, Math.abs(x - mid + 65 * Math.cos(layer * 5)) / 474);
      const y =
        top -
        (140 - layer * 6) * v +
        96 * n(t / 152) +
        49 * n(t / 52) +
        22 * n(t / 17) +
        8 * n(t / 4) +
        rand() * 4;
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, 1, Math.max(0, horizon - y));
      if (layer > 0 && y < horizon - 5 && rand() < 0.45)
        pine(x, y + 4, 6 + rand() * layer * layer * 3, fill);
    }
    glow(sun, 366, 286, night ? '#ffc98b15' : '#ffdd8f42');
  }
  ctx.save();
  ctx.translate(0, 2 * horizon);
  ctx.scale(1, -1);
  ctx.drawImage(canvas, 0, 0, w, horizon, 0, 0, w, horizon);
  ctx.restore();
  ctx.fillStyle = gradient(horizon, h, ['#cdefed30', '#00758066', '#05454c']);
  ctx.fillRect(0, horizon, w, h - horizon);
  for (let i = 0; i < 5250; i++) {
    const x = rand() * w,
      y = horizon + rand() * 260;
    ctx.fillStyle =
      Math.abs(x - sun) < rand() * 125
        ? night
          ? '#ffefbd73'
          : '#fff5c197'
        : rand() < 0.7
          ? '#f3fff82b'
          : '#0a414e25';
    ctx.fillRect(x, y, rand() * 48, rand() * 2 + 0.5);
  }
  // Grass-covered slope, shadow under the roots, sun-facing blades and wildflowers.
  for (let y = 648; y < h + 12; y += 2) {
    for (let x = 0; x < w; x += 1.4) {
      const dy = y + 0.00054 * (x - mid) ** 2 + n(x * 0.014) * 8 + n(x * 0.04) * 4;
      if (dy > h + 28) continue;
      const shadow = Math.exp(-(((x - mid + 25) / 123) ** 2 + ((y - 681) / 26) ** 2));
      const l = Math.max(
        0,
        Math.min(
          1,
          (853 - y) / 212 +
            n(x * 0.017 + y * 0.027) * 0.3 +
            n(x * 0.092 - y * 0.13) * 0.22 +
            rand() * 0.27 -
            0.18 -
            0.7 * shadow,
        ),
      );
      const color = night
        ? [9 + 44 * l ** 3, 31 + 69 * l, 37 + 39 * l]
        : [9 + 144 * l ** 3, 46 + 132 * l, 41 + 28 * l];
      ctx.strokeStyle = 'rgb(' + color.join(',') + ')';
      ctx.beginPath();
      ctx.moveTo(x, dy + 5);
      ctx.lineTo(x + rand() * 8 - 3, dy - 2 - rand() * 12);
      ctx.stroke();
      if (rand() < 0.006 && Math.abs(x - mid) > 120)
        spot(x, dy - 12 - rand() * 8, 1 + rand() * 2, rand() > 0.48 ? '#ffe788' : '#ffeecf');
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 76; i++) {
      const x = mid + side * (417 + rand() * 322);
      const size = (Math.abs(x - mid) - 328) * (0.2 + rand() * 0.75);
      pine(x, h + 12, size + 65, night ? '#0b2530' : '#16493e');
    }
  }
  for (const [x, y, r] of [
    [562, 190, 16],
    [599, 161, 11],
    [636, 205, 9],
    [539, 145, 8],
    [675, 172, 6],
  ]) {
    ctx.strokeStyle = night ? '#d7d8b9' : '#355f56';
    ctx.lineWidth = r / 6;
    ctx.beginPath();
    ctx.moveTo(x - r, y - r * 0.44);
    ctx.quadraticCurveTo(x - 0.32 * r, y - 0.54 * r, x, y);
    ctx.quadraticCurveTo(x + 0.38 * r, y - 0.78 * r, x + r, y - 0.7 * r);
    ctx.stroke();
  }
  const image = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = (rand() - 0.5) * 8;
    for (let j = 0; j < 3; j++) image.data[i + j] += grain;
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}
const browser = await chromium.launch({ channel: 'chrome' });
try {
  await mkdir('public/grove', { recursive: true });
  const page = await browser.newPage();
  const bundle = await build({
    entryPoints: ['src/components/tree/render.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    globalName: 'grove',
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  async function save(name, url) {
    await sharp(Buffer.from(url.split(',')[1], 'base64'))
      .webp({ quality: 91, alphaQuality: 94 })
      .toFile('public/grove/' + name + '.webp');
  }
  for (const night of [false, true])
    await save(night ? 'moon' : 'sun', await page.evaluate(landscape, night));
  const trees = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 720;
    const renderer = window.grove.createTreeRenderer(canvas);
    return [0.13, 0.24, 0.5, 0.75, 1].map((g) => {
      renderer.draw(g, 0, 0, false);
      return canvas.toDataURL();
    });
  });
  for (const [i, tree] of trees.entries()) await save('tree-' + i, tree);
} finally {
  await browser.close();
}
