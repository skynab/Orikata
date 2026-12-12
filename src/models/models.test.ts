import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MODELS } from '../gallery/catalog';
import { SHARDS, SLOW } from './model-checks';
import { RECIPES } from './recipes';

// The checks on each built-in model are in model-checks.ts, run in shards from models-1.test.ts on.

it('has a shard file for every shard of the model checks, and no more', () => {
  const files = readdirSync(new URL('.', import.meta.url)).filter((f) => /^models-\d+\.test\.ts$/.test(f));
  expect(files.toSorted()).toEqual(Array.from({ length: SHARDS }, (_, k) => `models-${k + 1}.test.ts`).toSorted());
});

it('weighs only recipes there are, in the model checks’ list of slow ones', () => {
  const names = new Set(RECIPES.map((make) => make.name));
  expect(Object.keys(SLOW).filter((name) => !names.has(name))).toEqual([]);
});

it('has step data for every gallery model that claims steps', () => {
  // Without building every model to read its id: each recipe's model is checked, in its shard, to be listed in
  // the gallery with its number of steps and to match its file, so as many recipes as gallery models with steps,
  // each with its file, leaves none of them out.
  const listed = MODELS.filter((m) => m.steps);
  expect(RECIPES.length).toBe(listed.length);
  for (const m of listed) {
    const file = JSON.parse(readFileSync(new URL(`../../public/models/${m.id}.fold`, import.meta.url), 'utf8'));
    expect(file['gami:id'], m.id).toBe(m.id);
    expect(file.file_frames.length, m.id).toBe(m.steps);
  }
});
