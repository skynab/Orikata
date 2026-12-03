import { readdirSync, readFileSync } from 'node:fs';
import { crossingAt, playing } from '../src/fold/collisions';
import { stepTransition, partedBy } from '../src/fold/animate';
import { fromFoldFile } from '../src/fold/fold-format';
import { bentOnTheWay } from '../src/fold/ops';
const only = process.argv.slice(2);
const files = readdirSync('public/models').filter((f) => f.endsWith('.fold'));
for (const f of files) {
  const id = f.replace('.fold', '');
  if (only.length && !only.includes(id)) continue;
  const text = readFileSync(`public/models/${f}`, 'utf8');
  if (!text.includes('"bent"')) continue;
  const model = fromFoldFile(JSON.parse(text));
  model.steps.forEach((step, i) => {
    if (!bentOnTheWay(step.op) || !step.via?.length || step.frame.soft?.length) return;
    const t = stepTransition(model, i + 1);
    let worst = 0, at = 0;
    for (const s of playing(model, i + 1)) for (const c of crossingAt(t, s, 'edge')) if (c.depth > worst) (worst = c.depth), (at = s);
    const apart = partedBy(t, [...Array.from({ length: 19 }, (_, j) => (j + 1) / 20), 0.975, 0.99]);
    console.log(`${id} ${i + 1} depth ${worst.toFixed(4)} at ${at} apart ${apart.toFixed(4)}`);
  });
}
