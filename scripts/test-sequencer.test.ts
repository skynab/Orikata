import { globSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { TestSpecification, Vitest } from 'vitest/node';
import { TestSequencer } from './test-sequencer';

const root = fileURLToPath(new URL('..', import.meta.url));
const names = globSync('{src,scripts,supabase}/**/*.test.{ts,tsx}', { cwd: root }).map((f) => f.replaceAll('\\', '/'));
const files = names.map((f) => ({ moduleId: join(root, f) }) as TestSpecification);
const sequencer = (shard?: { index: number; count: number }) => new TestSequencer({ config: { root, shard } } as unknown as Vitest);
const name = (spec: TestSpecification) => names[files.indexOf(spec)];
const isModelShard = (f: string) => /^src\/models\/models-\d+\.test\.ts$/.test(f);

describe('the order the unit tests run in', () => {
  it('starts with the model checks, the slowest', async () => {
    const shards = names.filter(isModelShard).length;
    expect(shards).toBeGreaterThan(1);
    const order = (await sequencer().sort(files)).map(name);
    expect(order.slice(0, shards).every(isModelShard)).toBe(true);
    expect(order.toSorted()).toEqual(names.toSorted());
  });

  it("splits the files between CI's machines, each on exactly one, the model checks spread evenly", async () => {
    for (const count of [2, 3, 4]) {
      const parts = await Promise.all(Array.from({ length: count }, (_, i) => sequencer({ index: i + 1, count }).shard(files)));
      expect(parts.flat().map(name).toSorted(), `${count} machines`).toEqual(names.toSorted());
      const shards = parts.map((part) => part.map(name).filter(isModelShard).length);
      expect(Math.max(...shards) - Math.min(...shards), `${count} machines`).toBeLessThanOrEqual(1);
    }
  });
});
