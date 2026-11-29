import { catalog } from "../shared/catalog.ts";
import { DIMS, keywordRanker, MODEL, type Ranker, vectorScores } from "../shared/match.ts";

let ready: Promise<Ranker> | null = null;

// Loads the meaning model (~25MB from Hugging Face, cached by the browser after the first visit) and the
// precomputed course vectors. If either fails (offline, blocked, old browser) that build uses keyword matching
// and the next build tries again.
export function getRanker(): Promise<Ranker> {
  ready ??= (async (): Promise<Ranker> => {
    const [{ pipeline }, res] = await Promise.all([import("@huggingface/transformers"), fetch(`${import.meta.env.BASE_URL}course-vectors.bin`)]);
    if (!res.ok) throw new Error(`course-vectors.bin answered ${res.status}`);
    const vectors = new Int8Array(await res.arrayBuffer());
    if (vectors.length !== catalog.courses.length * DIMS) throw new Error("course-vectors.bin doesn't match the catalog; run node scripts/collect/vectors.ts");
    const embed = await pipeline("feature-extraction", MODEL, { dtype: "q8" });
    return async (query) => {
      const t = await embed(query, { pooling: "mean", normalize: true });
      if (!(t.data instanceof Float32Array)) throw new Error("The matcher returned an unexpected result");
      return vectorScores(vectors, t.data);
    };
  })().catch((err: unknown) => {
    console.warn(JSON.stringify({ event: "matcher_fallback", reason: err instanceof Error ? err.message : String(err) }));
    ready = null; // a network blip shouldn't stick: the next build tries the model again
    return keywordRanker(catalog);
  });
  return ready;
}
