/**
 * Draws Orikata's icon everywhere it's needed: public/*.png for the website (the web app manifest and iOS home
 * screen), the Android and iOS apps' icons and splash screens (android/app/src/main/res and
 * ios/App/App/Assets.xcassets, see docs/mobile-apps-plan.md), and Google Play's listing icon (store/, see
 * store/README.md). The icon is simple shapes, so it's drawn directly with 4×
 * supersampling and written as PNG with node's zlib; no image libraries needed. Run with `npm run icons` after
 * changing the design (and match public/favicon.svg).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

type RGB = [number, number, number];
type RGBA = [number, number, number, number];

const INDIGO: RGB = [0x4f, 0x46, 0xe5];
const WHITE: RGB = [0xff, 0xff, 0xff];
const FAINT = INDIGO.map((c, i) => Math.round(c + (WHITE[i] - c) * 0.45)) as RGB;
/** The page's colour, light and dark, as in index.html's theme-color: the splash screens' background. */
const PAGE_LIGHT: RGB = [0xff, 0xff, 0xff];
const PAGE_DARK: RGB = [0x16, 0x17, 0x1a];

/**
 * What the mark sits on: an indigo square filling the image (for platforms that crop it to their own shape), a rounded
 * square, a circle, or nothing (Android's adaptive icon foreground, which the phone lays over indigo itself). 'mono' is
 * the mark alone in one colour, its faint half see-through rather than pale: Android 13's themed icon, which the phone
 * tints to match the wallpaper, keeping only how opaque each pixel is.
 */
type Shape = 'square' | 'rounded' | 'circle' | 'none' | 'mono';

/** Colour at a point of the 32 × 32 design, as [r, g, b, a] (0–255, 0–1). Matches public/favicon.svg. */
function design(x: number, y: number, shape: Shape, scale: number): RGBA {
  const onShape =
    shape === 'square' || (shape === 'rounded' && insideRounded(x, y, 7)) || (shape === 'circle' && (x - 16) ** 2 + (y - 16) ** 2 <= 16 ** 2);
  if (!onShape && shape !== 'none' && shape !== 'mono') return [0, 0, 0, 0];
  // Shrink the folded-corner mark towards the centre for icons that get cropped.
  const mx = 16 + (x - 16) * scale;
  const my = 16 + (y - 16) * scale;
  const inSquare = mx >= 8 && mx <= 24 && my >= 8 && my <= 24;
  if (inSquare && my <= mx) return [...WHITE, 1]; // the triangle 8,8 → 24,8 → 24,24
  if (inSquare) return shape === 'mono' ? [...WHITE, 0.45] : [...FAINT, 1]; // the faint triangle below the diagonal
  return onShape ? [...INDIGO, 1] : [0, 0, 0, 0];
}

function insideRounded(x: number, y: number, r: number): boolean {
  const cx = Math.min(Math.max(x, r), 32 - r);
  const cy = Math.min(Math.max(y, r), 32 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

/** The icon, `size` pixels square, as RGBA bytes. */
function render(size: number, shape: Shape, scale = 1): Buffer {
  const ss = 4;
  const out = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const [cr, cg, cb, ca] = design(((px + (sx + 0.5) / ss) / size) * 32, ((py + (sy + 0.5) / ss) / size) * 32, shape, scale);
          r += cr * ca;
          g += cg * ca;
          b += cb * ca;
          a += ca;
        }
      }
      const o = (py * size + px) * 4;
      out[o] = a ? Math.round(r / a) : 0;
      out[o + 1] = a ? Math.round(g / a) : 0;
      out[o + 2] = a ? Math.round(b / a) : 0;
      out[o + 3] = Math.round((a / (ss * ss)) * 255);
    }
  }
  return out;
}

/** An icon `iconSize` pixels square in the middle of a `width` × `height` image of one colour, as RGBA bytes. */
function onBackground(width: number, height: number, bg: RGB, iconSize: number, shape: Shape): Buffer {
  const icon = render(iconSize, shape);
  const out = Buffer.alloc(width * height * 4);
  const left = Math.round((width - iconSize) / 2);
  const top = Math.round((height - iconSize) / 2);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const ix = x - left;
      const iy = y - top;
      const i = (iy * iconSize + ix) * 4;
      const alpha = ix >= 0 && ix < iconSize && iy >= 0 && iy < iconSize ? icon[i + 3] / 255 : 0;
      for (let c = 0; c < 3; c++) out[o + c] = Math.round(bg[c] * (1 - alpha) + (alpha ? icon[i + c] * alpha : 0));
      out[o + 3] = 255;
    }
  }
  return out;
}

/** A PNG of RGBA bytes; with `alpha` false, written as RGB (for images that mustn't have transparency). */
function png(width: number, height: number, rgba: Buffer, alpha = true): Buffer {
  const channels = alpha ? 4 : 3;
  const raw = Buffer.alloc(height * (1 + width * channels));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * channels);
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < channels; c++) raw[row + 1 + x * channels + c] = rgba[(y * width + x) * 4 + c];
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = alpha ? 6 : 2; // RGBA or RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function write(file: URL, data: Buffer) {
  mkdirSync(new URL('.', file), { recursive: true });
  writeFileSync(file, data);
}

const icon = (size: number, shape: Shape, scale = 1, alpha = true) => png(size, size, render(size, shape, scale), alpha);

// The website.
const web = new URL('../public/', import.meta.url);
write(new URL('icon-192.png', web), icon(192, 'rounded'));
write(new URL('icon-512.png', web), icon(512, 'rounded'));
// Maskable and iOS icons fill the square; the platform crops them. The mark shrinks into the safe zone.
write(new URL('icon-maskable-512.png', web), icon(512, 'square', 1.45));
write(new URL('apple-touch-icon.png', web), icon(180, 'square', 1.2));

// The Android app's icons, at each screen density. On Android 8 and later (all the app runs on), the phone builds the
// icon from two layers (mipmap-anydpi-v26/ic_launcher.xml): the mark, over the indigo of
// values/ic_launcher_background.xml, cropped to the phone's own shape. The whole icons are for launchers that ask.
const res = new URL('../android/app/src/main/res/', import.meta.url);
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [density, scale] of Object.entries(DENSITIES)) {
  write(new URL(`mipmap-${density}/ic_launcher.png`, res), icon(48 * scale, 'rounded'));
  write(new URL(`mipmap-${density}/ic_launcher_round.png`, res), icon(48 * scale, 'circle'));
  // 108 dp across, of which every phone shows at least the middle 66 dp circle: the mark is 40 dp, so its corners
  // stay inside that.
  write(new URL(`mipmap-${density}/ic_launcher_foreground.png`, res), icon(108 * scale, 'none', 1.35));
  // Android 13's themed icon (the <monochrome> layer): the same mark, the same size, in one colour.
  write(new URL(`mipmap-${density}/ic_launcher_monochrome.png`, res), icon(108 * scale, 'mono', 1.35));
}

// The Android app's splash images, at the sizes in Capacitor's template, light and dark. Used only where Android's
// own splash screen can't be (see capacitor.config.js): the icon is 30% of the shorter side.
const SPLASH: [orientation: string, density: string, width: number, height: number][] = [
  ['', '', 480, 320],
  ...Object.entries({ mdpi: 320, hdpi: 480, xhdpi: 720, xxhdpi: 960, xxxhdpi: 1280 }).flatMap(([density, short]) => {
    const long = { mdpi: 480, hdpi: 800, xhdpi: 1280, xxhdpi: 1600, xxxhdpi: 1920 }[density]!;
    return [['port', density, short, long], ['land', density, long, short]] as [string, string, number, number][];
  }),
];
for (const [orientation, density, width, height] of SPLASH) {
  for (const [night, bg] of [['', PAGE_LIGHT], ['night', PAGE_DARK]] as const) {
    // Android reads a folder's qualifiers in this order: orientation, night, density.
    const folder = ['drawable', orientation, night, density].filter(Boolean).join('-');
    write(new URL(`${folder}/splash.png`, res), png(width, height, onBackground(width, height, bg, Math.round(Math.min(width, height) * 0.3), 'rounded'), false));
  }
}

// The iOS app. The App Store's icon is 1024 px, a full square (iOS rounds the corners), with no transparency, which
// Apple turns down.
const assets = new URL('../ios/App/App/Assets.xcassets/', import.meta.url);
write(new URL('AppIcon.appiconset/AppIcon-512@2x.png', assets), icon(1024, 'square', 1.2, false));
// The launch screen's image, light and dark (Splash.imageset/Contents.json), which Base.lproj/LaunchScreen.storyboard
// stretches to cover the screen, keeping its shape. At 1x it's 2732 points across, so on a phone the icon in the middle
// comes out about 120 points wide, and on the largest iPad about 190.
for (const [name, bg] of [['splash-2732x2732', PAGE_LIGHT], ['splash-2732x2732-dark', PAGE_DARK]] as const) {
  write(new URL(`Splash.imageset/${name}.png`, assets), png(2732, 2732, onBackground(2732, 2732, bg, 384, 'rounded'), false));
}
// Google Play's listing icon: 512 px, a full square (Play rounds the corners itself), the mark at the App Store icon's
// size.
const play = new URL('../store/google-play/en-US/images/', import.meta.url);
write(new URL('icon.png', play), icon(512, 'square', 1.2));
console.log('icons written');
