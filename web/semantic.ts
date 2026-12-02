import { catalog } from "../shared/catalog.ts";
import { clubKeywordRanker, type Club } from "../shared/clubs.ts";
import { DIMS, keywordRanker, MODEL, type Ranker, vectorScores } from "../shared/match.ts";

type Embed = (query: string) => Promise<Float32Array>;
let model: Promise<Embed> | null = null;

// Loads the meaning model once (~25MB from Hugging Face, cached by the browser after the first visit).
function getEmbed(): Promise<Embed> {
  model ??= (async (): Promise<Embed> => {
    const { pipeline } = await import("@huggingface/transformers");
    const embed = await pipeline("feature-extraction", MODEL, { dtype: "q8" });
    return async (query) => {
      const t = await embed(query, { pooling: "mean", normalize: true });
      if (!(t.data instanceof Float32Array)) throw new Error("The matcher returned an unexpected result");
      return t.data;
    };
  })();
  model.catch(() => { model = null; }); // a network blip shouldn't stick: the next build tries again
  return model;
}

// A ranker over precomputed vectors (`file`, one row per item), or keyword matching when the model or file can't load.
function vectorRanker(file: string, count: number, fallback: () => Ranker): Promise<Ranker> {
  return (async (): Promise<Ranker> => {
    const [embed, res] = await Promise.all([getEmbed(), fetch(`${import.meta.env.BASE_URL}${file}`)]);
    if (!res.ok) throw new Error(`${file} answered ${res.status}`);
    const vectors = new Int8Array(await res.arrayBuffer());
    if (vectors.length !== count * DIMS) throw new Error(`${file} doesn't match its list; rerun its collector`);
    return async (query) => vectorScores(vectors, await embed(query));
  })().catch((err: unknown) => {
    console.warn(JSON.stringify({ event: "matcher_fallback", file, reason: err instanceof Error ? err.message : String(err) }));
    return fallback();
  });
}

let courses: Promise<Ranker> | null = null;
export function getRanker(): Promise<Ranker> {
  courses ??= vectorRanker("course-vectors.bin", catalog.courses.length, () => { courses = null; return keywordRanker(catalog); });
  return courses;
}

let clubs: Promise<Ranker> | null = null;
export function getClubRanker(list: Club[]): Promise<Ranker> {
  clubs ??= vectorRanker("club-vectors.bin", list.length, () => { clubs = null; return clubKeywordRanker(list); });
  return clubs;
}
