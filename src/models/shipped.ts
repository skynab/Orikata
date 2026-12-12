import { readFileSync } from 'node:fs';
import { fromFoldFile } from '../fold/fold-format';
import type { OrigamiModel } from '../fold/types';

/**
 * A built-in model as the viewer reads it, from its file in public/models, for tests that need a whole model but not
 * its recipe. Made from its recipe, a model with bent steps solves each bend again: the crane's three reverse folds
 * take over a minute on their own, and four minutes on CI with other tests running (10 December 2026). The file keeps
 * the solved frames, and the model checks (model-checks.ts) keep each file the same as its recipe makes it.
 */
export const shipped = (id: string): OrigamiModel =>
  fromFoldFile(JSON.parse(readFileSync(new URL(`../../public/models/${id}.fold`, import.meta.url), 'utf8')));
