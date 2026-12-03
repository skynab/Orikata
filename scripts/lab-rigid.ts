import { readFileSync } from 'node:fs';
import { crossingAt, playing } from '../src/fold/collisions';
import { stepTransition } from '../src/fold/animate';
import { fromFoldFile } from '../src/fold/fold-format';
const [id, kArg] = process.argv.slice(2);
const model = fromFoldFile(JSON.parse(readFileSync(`public/models/${id}.fold`, 'utf8')));
const k = Number(kArg);
const t = stepTransition(model, k);
const rows: string[] = [];
let worst = { s: 0, d: 0 };
for (const s of playing(model, k)) {
  const d = Math.max(0, ...crossingAt(t, s, 'edge').map((c) => c.depth));
  if (d > worst.d) worst = { s, d };
  if (Math.round(s * 100) % 5 === 0 && Math.abs(s * 100 - Math.round(s * 100)) < 1e-9) rows.push(`${s}:${d.toFixed(4)}`);
}
console.log(model.steps[k - 1].title, '| op', model.steps[k - 1].op?.op, '| worst', worst, '\n', rows.join(' '));
const mid = (f: number) => { const p = t.faces[f].paper; return p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]).map((x) => x.toFixed(3)).join(','); };
for (const c of crossingAt(t, worst.s, 'edge').sort((a, b) => b.depth - a.depth).slice(0, 8)) console.log(c.depth.toFixed(4), c.faces, mid(c.faces[0]), '|', mid(c.faces[1]), 'motions', t.faces[c.faces[0]].motion, t.faces[c.faces[1]].motion);
