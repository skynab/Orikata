/**
 * Which steps of which models changed, after `npm run models`: each model's .fold file in public/models compared, step
 * by step, with the same file at a git revision (the last commit, unless --since says otherwise). So after changing
 * how paper folds or bends, only the steps that moved need looking at in the viewer, not every model.
 *
 *   npm run changed-report -- [model ids] [--since <git revision>] [--url <site>] [--md <file>]
 *
 * With no models, every .fold file git sees as changed since the revision (and any new one). Each step is listed with
 * how far its paper moved at most, where it comes to rest and, for a step that plays through frames of its own (bent on
 * the way), on the way; a step whose paper is cut differently (a finer mesh, a crease added) is listed as re-cut. Each
 * links to the step in the viewer, on the dev server (`npm run dev`) or the site --url names.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fromFoldFile } from '../src/fold/fold-format';
import { LAYER_GAP } from '../src/fold/frames';
import type { FoldFrame, OrigamiModel } from '../src/fold/types';

const args = process.argv.slice(2);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const since = option('--since') ?? 'HEAD';
const site = (option('--url') ?? 'http://localhost:5173').replace(/\/$/, '');
const md = option('--md');
const link = (id: string, step: number) => `${site}/learn/${id}?step=${step}`;

/** Paper moved less than this (a sheet's width is 1) counts as unchanged: rounding in the files. */
const SAME = 1e-6;

const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 30 });
const changedFiles = () =>
  [
    ...git('diff', '--name-only', since, '--', 'public/models').split('\n'),
    ...git('ls-files', '--others', '--exclude-standard', '--', 'public/models').split('\n'),
  ].filter((f) => f.endsWith('.fold'));
const ids = args.length ? args : changedFiles().map((f) => f.replace(/^public\/models\//, '').replace(/\.fold$/, ''));

const load = (text: string): OrigamiModel => fromFoldFile(JSON.parse(text));
const before = (id: string): OrigamiModel | null => {
  try {
    return load(git('show', `${since}:public/models/${id}.fold`));
  } catch {
    return null;
  }
};

/** How far the paper of one frame moved from another's, or null if it's cut into different faces. */
function moved(a: FoldFrame, b: FoldFrame): number | null {
  if (a.vertices_coords.length !== b.vertices_coords.length || JSON.stringify(a.faces_vertices) !== JSON.stringify(b.faces_vertices)) return null;
  let most = 0;
  a.vertices_coords.forEach((p, v) => {
    const q = b.vertices_coords[v];
    most = Math.max(most, Math.hypot(p[0] - q[0], p[1] - q[1], (p[2] ?? 0) - (q[2] ?? 0)));
  });
  return most;
}

const size = (d: number) => `${(d / LAYER_GAP).toFixed(1)} layers (${(d * 150).toFixed(2)} mm on a 15 cm sheet)`;
const lines: string[] = [];
const say = (s: string) => {
  console.log(s);
  lines.push(s);
};

say(`Steps changed since ${since}${args.length ? '' : ' (every model whose file changed)'}:`);
let any = false;
for (const id of ids) {
  const file = new URL(`../public/models/${id}.fold`, import.meta.url);
  if (!existsSync(file)) {
    say(`\n${id}: no longer built`);
    continue;
  }
  const now = load(readFileSync(file, 'utf8'));
  const then = before(id);
  if (!then) {
    say(`\n${id}: new`);
    any = true;
    continue;
  }
  const found: string[] = [];
  if (then.steps.length !== now.steps.length) found.push(`  ${then.steps.length} steps before, ${now.steps.length} now`);
  now.steps.forEach((step, i) => {
    const old = then.steps[i];
    if (!old) return;
    const notes: string[] = [];
    if (old.title !== step.title || old.text !== step.text) notes.push('words changed');
    const rest = moved(old.frame, step.frame);
    if (rest === null) notes.push('re-cut where it comes to rest');
    else if (rest > SAME) notes.push(`moved ${size(rest)} where it comes to rest`);
    const [a, b] = [old.via ?? [], step.via ?? []];
    if (a.length !== b.length) notes.push(`plays through ${b.length} frames of its own, ${a.length} before`);
    else {
      const way = a.map((f, k) => moved(f, b[k]));
      if (way.some((d) => d === null)) notes.push('re-cut on the way');
      else {
        const most = Math.max(0, ...(way as number[]));
        if (most > SAME) notes.push(`moved ${size(most)} on the way`);
      }
    }
    if (notes.length) found.push(`  step ${i + 1} “${step.title}”: ${notes.join('; ')}\n    ${link(id, i + 1)}`);
  });
  if (found.length) {
    any = true;
    say(`\n${id}:\n${found.join('\n')}`);
  } else say(`\n${id}: the file changed, but no step did`);
}
if (!ids.length || !any) say('\nNone.');
if (md) writeFileSync(md, lines.join('\n') + '\n');
