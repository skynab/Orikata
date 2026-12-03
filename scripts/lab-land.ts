import { readFileSync } from 'node:fs';
import { stepTransition, poseAt } from '../src/fold/animate';
import { fromFoldFile } from '../src/fold/fold-format';
import { framesOf } from '../src/fold/frames';
const [id, kArg, ...fs] = process.argv.slice(2);
const model = fromFoldFile(JSON.parse(readFileSync(`public/models/${id}.fold`, 'utf8')));
const k = Number(kArg);
const t = stepTransition(model, k);
const end = framesOf(model)[k];
console.log('kind', Object.keys(t).filter((x) => (t as any)[x]).join(','), 'layers', fs.map((f) => end.faces_layer?.[+f]));
for (const s of [0.8, 0.85, 0.9, 0.95, 0.98, 0.99, 0.999, 1]) {
  const p = poseAt(t, s);
  console.log(s, fs.map((f) => p[+f].map((q) => q.map((x) => x.toFixed(4)).join(',')).join(' ')).join('  ||  '));
}
