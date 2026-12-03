import { crossingAt, playing } from '../src/fold/collisions';
import { stepTransition, partedBy } from '../src/fold/animate';
import { bendStrain } from '../src/fold/validate';
const [id, ...steps] = process.argv.slice(2);
const t0 = Date.now();
const mod = await import(`../src/models/recipes/${id}.ts`);
const model = (Object.values(mod).find((f) => typeof f === 'function') as () => import('../src/fold/types').OrigamiModel)();
const built = (Date.now() - t0) / 1000;
for (const k of steps.map(Number)) {
  const t = stepTransition(model, k);
  let worst = 0, at = 0;
  for (const s of playing(model, k)) for (const c of crossingAt(t, s, 'edge')) if (c.depth > worst) (worst = c.depth), (at = s);
  const apart = partedBy(t, [...Array.from({ length: 19 }, (_, j) => (j + 1) / 20), 0.975, 0.99]);
  const strain = model.steps[k - 1].via?.length ? bendStrain(model, k) : null;
  console.log(`${process.env.LAB_TAG ?? ''} ${id} ${k} depth ${worst.toFixed(4)} at ${at} apart ${apart.toFixed(4)} strain ${strain ? strain.still.toFixed(4) + '/' + strain.playing.toFixed(4) : '-'} built ${built}s`);
}
