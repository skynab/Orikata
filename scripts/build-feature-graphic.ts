/**
 * Draws Google Play's feature graphic (store/google-play/en-US/images/featureGraphic.png, see store/README.md): the
 * banner at the top of the listing, 1024 × 500 with no transparency. Orikata's icon and name on the 3D view's table,
 * beside some finished models, each the last picture of its gallery card (public/models/<id>-preview.svg, made by
 * `npm run models`). Chromium (the end-to-end tests' own, from Playwright) draws it, since it has text in it; the
 * name is in the app's font, system-ui, so it comes out in the font of the machine that runs it: Segoe UI on
 * Windows. Run with `npm run feature-graphic` after changing the icon or any model shown.
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const WIDTH = 1024;
const HEIGHT = 500;

/**
 * The models shown, where (their middle, in pixels), how big and how far turned. Only designs that are Clear in
 * PROVENANCE.md (traditional, or Orikata's own): a store's banner advertises them, so none kept by decision, like the
 * fox.
 */
const MODELS: { id: string; x: number; y: number; size: number; turn?: number }[] = [
  { id: 'crane', x: 540, y: 142, size: 200 },
  { id: 'butterfly', x: 722, y: 116, size: 150, turn: -8 },
  { id: 'ninja-star', x: 880, y: 140, size: 150, turn: 10 },
  { id: 'cat-face', x: 488, y: 362, size: 170 },
  { id: 'frog', x: 656, y: 322, size: 170, turn: -6 },
  { id: 'tulip', x: 820, y: 356, size: 170 },
  { id: 'swallow', x: 940, y: 282, size: 110, turn: 12 },
];

const models = new URL('../public/models/', import.meta.url);

/** A model's finished shape: the last frame of its card's animation, drawn `size` pixels square. */
function finished(id: string, size: number): string {
  const svg = readFileSync(new URL(`${id}-preview.svg`, models), 'utf8');
  const last = svg.lastIndexOf('<svg class="f f');
  if (last < 0) throw new Error(`${id}-preview.svg has no frames`);
  return svg
    .slice(last, svg.lastIndexOf('</svg>'))
    .replace(/ class="f f\d+"/, ' xmlns="http://www.w3.org/2000/svg"')
    .replace(/width="\d+" height="\d+"/, `width="${size}" height="${size}"`);
}

/** The icon, as public/favicon.svg draws it. */
const icon = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8').replace('<svg ', '<svg width="132" height="132" ');

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
  body {
    margin: 0;
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    overflow: hidden;
    position: relative;
    /* The 3D view's table: --canvas-bg in src/app/app.css, with a faint grid like the viewer's. */
    background:
      linear-gradient(90deg, rgb(0 0 0 / 4.5%) 1px, transparent 1px) -20px 0 / 80px 80px,
      linear-gradient(rgb(0 0 0 / 4.5%) 1px, transparent 1px) 0 -30px / 80px 80px,
      #ececef;
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    color: #18181b;
  }
  .brand {
    position: absolute;
    left: 56px;
    top: 0;
    bottom: 0;
    width: 320px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 22px;
  }
  .brand svg { filter: drop-shadow(0 10px 18px rgb(79 70 229 / 30%)); }
  .name { font-size: 84px; font-weight: 650; letter-spacing: -0.02em; line-height: 1; }
  .tm { font-size: 30px; font-weight: 500; vertical-align: 42px; margin-left: 3px; }
  .model { position: absolute; filter: drop-shadow(0 8px 10px rgb(24 24 27 / 16%)); }
</style></head><body>
  <div class="brand">${icon}<div class="name">Orikata<span class="tm">™</span></div></div>
  ${MODELS.map(
    ({ id, x, y, size, turn = 0 }) =>
      `<div class="model" style="left:${x - size / 2}px;top:${y - size / 2}px;transform:rotate(${turn}deg)">${finished(id, size)}</div>`,
  ).join('\n  ')}
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.setContent(html);
const png = await page.screenshot({ type: 'png' });
await browser.close();

// Google Play wants a 24-bit PNG or a JPEG: no alpha. Chromium writes an opaque page as RGB, but check.
if (png.readUInt32BE(16) !== WIDTH || png.readUInt32BE(20) !== HEIGHT || png[25] !== 2) {
  throw new Error('the feature graphic did not come out as a 1024 × 500 RGB PNG');
}
const out = new URL('../store/google-play/en-US/images/featureGraphic.png', import.meta.url);
mkdirSync(new URL('.', out), { recursive: true });
writeFileSync(out, png);
console.log('feature graphic written');
