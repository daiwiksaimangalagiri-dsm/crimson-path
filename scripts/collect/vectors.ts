// Precomputes meaning vectors for every course, and each major's and minor's closest departments.
// Run after courses.ts: node scripts/collect/vectors.ts  (downloads the ~25MB model once from Hugging Face)
// Writes web/public/course-vectors.bin (int8, catalog order) and shared/data/program-depts.json.
import { mkdirSync, writeFileSync } from "node:fs";
import { pipeline } from "@huggingface/transformers";
import { catalog } from "../../shared/catalog.ts";
import { MODEL, DIMS, courseText, dept } from "../../shared/match.ts";
import programs from "../../shared/data/programs.json" with { type: "json" };

const embed = await pipeline("feature-extraction", MODEL, { dtype: "q8" });
const vec = async (texts: string[]): Promise<Float32Array[]> => {
  const out = await embed(texts, { pooling: "mean", normalize: true });
  const flat = out.data;
  if (!(flat instanceof Float32Array)) throw new Error("The model returned an unexpected tensor type");
  return texts.map((_, i) => flat.subarray(i * DIMS, (i + 1) * DIMS));
};

const courses = catalog.courses;
const all = new Int8Array(courses.length * DIMS);
for (let i = 0; i < courses.length; i += 64) {
  const batch = await vec(courses.slice(i, i + 64).map(courseText));
  batch.forEach((v, j) => v.forEach((x, k) => { all[(i + j) * DIMS + k] = Math.round(x * 127); }));
  if (i % 1024 === 0) console.log(JSON.stringify({ embedded: i, of: courses.length }));
}
mkdirSync("web/public", { recursive: true });
writeFileSync("web/public/course-vectors.bin", all);

// Department centroids (departments with at least 5 undergrad courses), then the 2 closest to each program name.
const sums = new Map<string, { v: Float32Array; n: number }>();
courses.forEach((c, i) => {
  const d = dept(c.code);
  const s = sums.get(d) ?? { v: new Float32Array(DIMS), n: 0 };
  for (let k = 0; k < DIMS; k++) s.v[k] = (s.v[k] ?? 0) + (all[i * DIMS + k] ?? 0);
  s.n++;
  sums.set(d, s);
});
const depts = [...sums].filter(([, s]) => s.n >= 5).map(([d, s]) => {
  const len = Math.hypot(...s.v);
  return { d, v: s.v.map((x) => x / len) };
});
const names = [...new Set([...programs.majors, ...programs.minors].map((p) => p.name))];
const map: Record<string, string[]> = {};
const pv = await vec(names);
names.forEach((name, i) => {
  const q = pv[i];
  if (!q) return;
  map[name] = depts.map(({ d, v }) => ({ d, s: v.reduce((a, x, k) => a + x * (q[k] ?? 0), 0) }))
    .sort((a, b) => b.s - a.s).slice(0, 2).map((x) => x.d);
});
writeFileSync("shared/data/program-depts.json", `${JSON.stringify(map, null, 1)}\n`);
console.log(JSON.stringify({ courses: courses.length, bytes: all.length, programs: names.length }));
