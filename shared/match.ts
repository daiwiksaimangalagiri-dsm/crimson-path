import type { Catalog } from "./catalog.ts";
import type { Course } from "./schemas.ts";

// Meaning-based matching. Course vectors are precomputed by scripts/collect/vectors.ts with this model;
// the browser embeds only the student's text with the same model and compares.
export const MODEL = "Xenova/all-MiniLM-L6-v2";
export const DIMS = 384;
export const courseText = (c: Course): string => `${c.title.toLowerCase()}. ${c.description.slice(0, 300)}`;
// "BUS-A 100" -> "BUS-A": the department plus its subject letter.
export const dept = (code: string): string => code.split(" ")[0] ?? "";

// One score per catalog course (catalog order), higher is a closer match.
export type Ranker = (query: string) => Promise<Float32Array>;

export function vectorScores(vectors: Int8Array, q: ArrayLike<number>): Float32Array {
  const n = vectors.length / DIMS;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < DIMS; k++) s += (vectors[i * DIMS + k] ?? 0) * (q[k] ?? 0);
    out[i] = s / 127;
  }
  return out;
}

const STOP = new Set("a about also an and are as at be but by career class classes course courses curious enjoy job get good help just learn least love lot maybe one pro team work working for from have i i'd i'm in into is it like love maybe me more my of on or really some something take than that the their them then this to want what with would you your".split(" "));
export const words = (s: string): string[] => s.toLowerCase().split(/[^a-z0-9&]+/).filter((w) => w.length > 2 && !STOP.has(w));

// Used when the model can't load (offline, old browser) and in tests: word overlap with title and description.
export const keywordRanker = (cat: Catalog): Ranker => async (query) => {
  const ws = words(query).map((w) => w.replace(/(ies|s)$/, ""));
  const out = new Float32Array(cat.courses.length);
  cat.courses.forEach((c, i) => {
    const title = c.title.toLowerCase();
    const desc = c.description.slice(0, 300).toLowerCase();
    let s = 0;
    for (const w of ws) s += title.includes(w) ? 0.3 : desc.includes(w) ? 0.1 : 0;
    out[i] = s;
  });
  return out;
};
