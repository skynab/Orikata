import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODELS } from '../src/gallery/catalog';
import { LANGUAGES } from '../src/i18n';

/** The store listings (store/README.md): one folder per store and language, one file per field. */
const store = new URL('../store/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, store), 'utf8').trim();
const characters = (text: string) => [...text].length;

/** Each language's folder in Google Play and in the App Store, which name some languages differently. */
const LOCALES: Record<string, [play: string, appStore: string]> = {
  en: ['en-US', 'en-US'],
  es: ['es-ES', 'es-ES'],
  fr: ['fr-FR', 'fr-FR'],
  ja: ['ja-JP', 'ja'],
};

/** Each field's file and the most characters the store takes in it. */
const PLAY: Record<string, number> = { 'title.txt': 30, 'short_description.txt': 80, 'full_description.txt': 4000 };
const APP_STORE: Record<string, number> = {
  'name.txt': 30,
  'subtitle.txt': 30,
  'promotional_text.txt': 170,
  'description.txt': 4000,
  'keywords.txt': 100,
};

/** A PNG's width, height and colour type (2 is RGB, 6 is RGBA), from its header. */
function pngHeader(path: string) {
  const png = readFileSync(new URL(path, store));
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20), colourType: png[25] };
}

describe('the store listings', () => {
  it('are in every language the app speaks, and no others', () => {
    expect(Object.keys(LOCALES).sort()).toEqual(LANGUAGES.map((l) => l.code).sort());
    expect(readdirSync(new URL('google-play/', store)).sort()).toEqual(Object.values(LOCALES).map(([play]) => play).sort());
    expect(readdirSync(new URL('app-store/', store)).sort()).toEqual(Object.values(LOCALES).map(([, apple]) => apple).sort());
  });

  for (const [language, [play, apple]] of Object.entries(LOCALES)) {
    it(`fill every field within its limit, in ${language}`, () => {
      for (const [file, limit] of Object.entries(PLAY)) {
        const text = read(`google-play/${play}/${file}`);
        expect(text, file).not.toBe('');
        expect(characters(text), file).toBeLessThanOrEqual(limit);
      }
      for (const [file, limit] of Object.entries(APP_STORE)) {
        const text = read(`app-store/${apple}/${file}`);
        expect(text, file).not.toBe('');
        expect(characters(text), file).toBeLessThanOrEqual(limit);
      }
      // Some say App Store Connect counts keywords in bytes rather than characters; staying within both is safe.
      expect(Buffer.byteLength(read(`app-store/${apple}/keywords.txt`))).toBeLessThanOrEqual(APP_STORE['keywords.txt']);
    });

    it(`use the name Orikata™ and keep to their own store, in ${language}`, () => {
      expect(read(`google-play/${play}/title.txt`)).toMatch(/^Orikata™/);
      expect(read(`app-store/${apple}/name.txt`)).toMatch(/^Orikata™/);
      // Neither store accepts a listing that names the other's platform.
      const playText = Object.keys(PLAY).map((f) => read(`google-play/${play}/${f}`)).join('\n');
      const appleText = Object.keys(APP_STORE).map((f) => read(`app-store/${apple}/${f}`)).join('\n');
      expect(playText).not.toMatch(/\b(iPhone|iPad|iOS|Apple|App Store)\b/i);
      expect(appleText).not.toMatch(/\b(Android|Google)\b/i);
    });

    it(`list keywords the way the App Store reads them, in ${language}`, () => {
      const keywords = read(`app-store/${apple}/keywords.txt`).split(',');
      for (const keyword of keywords) expect(keyword, keyword).toMatch(/^\S(.*\S)?$/);
      expect(new Set(keywords).size).toBe(keywords.length);
    });
  }

  // The text promises more than 100 models (lessons not counted). If a model goes, change the text with it.
  it('still have more than 100 models to back them up', () => {
    expect(MODELS.filter((m) => m.steps && m.category !== 'lesson').length).toBeGreaterThan(100);
  });

  // If these fail, run `npm run icons` and `npm run feature-graphic`.
  it("have Google Play's icon and feature graphic at the sizes it takes", () => {
    expect(pngHeader('google-play/en-US/images/icon.png')).toMatchObject({ width: 512, height: 512 });
    // The feature graphic mustn't be see-through: a PNG of RGB only (or a JPEG).
    expect(pngHeader('google-play/en-US/images/featureGraphic.png')).toEqual({ width: 1024, height: 500, colourType: 2 });
  });
});
