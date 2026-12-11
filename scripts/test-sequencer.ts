import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Rough seconds each slow test file takes on CI's runners, with all four of its workers busy (10 and 11 December 2026).
 * Every other file takes a few seconds or less. The model checks' shards are each weighed the same: building and
 * checking their models is most of the run, and src/models/model-checks.ts deals the models out so that the shards
 * come out about even, but for the frog's.
 *
 * These only set the order the files start in and how CI splits them between its machines: a figure out of date makes
 * the run slower, never wrong. `npm test -- --reporter=verbose` gives each file's time, after its name.
 */
const SLOW: [RegExp, number][] = [
  [/^src\/models\/models-\d+\.test\.ts$/, 300],
  [/^src\/fold\/collisions\.test\.ts$/, 45],
  [/^src\/fold\/bend\/frame\.test\.ts$/, 35],
  [/^src\/fold\/animate\.test\.ts$/, 25],
  [/^src\/fold\/bend\/checks\.test\.ts$/, 15],
  [/^src\/fold\/bend\/op\.test\.ts$/, 8],
  [/^src\/fold\/bend\/solver\.test\.ts$/, 6],
  [/^supabase\/tests\/rls\.test\.ts$/, 5],
];

/**
 * The order the unit tests run in, and how `vitest --shard` splits them between CI's machines
 * (.github/workflows/test.yml).
 *
 * Vitest starts the files it has no timings for largest first, and on CI it never has any. The model checks' shard
 * files are four lines each, so they started last, and the run waited on them long after the rest had finished: 37
 * minutes on 10 December 2026, 12 of them on one shard alone. And `--shard` splits by count, by a hash of each file's
 * path, which can put the heavy files together on one machine.
 *
 * So the files go heaviest first, by the figures in `SLOW`, the rest after them. Split between machines, each file in
 * that order goes to the machine with the least so far. Every machine works the split out the same way from the same
 * files, so each file runs on exactly one.
 */
export class TestSequencer extends BaseSequencer {
  async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!;
    const load = Array.from({ length: count }, () => 0);
    const mine: TestSpecification[] = [];
    for (const spec of this.heaviestFirst(files)) {
      const least = load.indexOf(Math.min(...load));
      load[least] += this.weight(spec);
      if (least === index - 1) mine.push(spec);
    }
    return mine;
  }

  async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return this.heaviestFirst(files);
  }

  private heaviestFirst(files: TestSpecification[]): TestSpecification[] {
    return [...files].sort((a, b) => this.weight(b) - this.weight(a) || (this.path(a) < this.path(b) ? -1 : 1));
  }

  private path(spec: TestSpecification): string {
    return relative(this.ctx.config.root, spec.moduleId).replaceAll('\\', '/');
  }

  /** Seconds, roughly, as `SLOW` says, or 1 for a file it doesn't list. */
  private weight(spec: TestSpecification): number {
    const path = this.path(spec);
    return SLOW.find(([pattern]) => pattern.test(path))?.[1] ?? 1;
  }
}
