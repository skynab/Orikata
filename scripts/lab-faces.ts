import { readFileSync } from 'node:fs';
import { framesOf, facePositions } from '../src/fold/frames';
import { fromFoldFile } from '../src/fold/fold-format';
import { joinedSegment } from '../src/fold/geometry2d';
import { affine } from '../src/fold/animate';
const [id, kArg] = process.argv.slice(2);
const model = fromFoldFile(JSON.parse(readFileSync(`public/models/${id}.fold`, 'utf8')));
const f = framesOf(model)[Number(kArg)];
const pose = facePositions(f);
const paper = f.faces_vertices.map((face) => face.map((v) => f.vertices_paper[v]));
f.faces_vertices.forEach((_, i) => {
  const joins: string[] = [];
  paper.forEach((_, j) => { if (j === i) return; const e = joinedSegment(paper[i], paper[j], f.cuts); if (e) { const w = e.map(affine(paper[i], pose[i])); joins.push(`${j}@(${w.map((p) => `${p[0].toFixed(2)},${p[2].toFixed(2)}`).join('>')})`); } });
  console.log(`${i} L${f.faces_layer?.[i]} table ${pose[i].map((p) => `${p[0].toFixed(3)},${p[2].toFixed(3)}`).join(' ')} joins ${joins.join(' ')}`);
});
