// IU Bloomington student organizations from beINvolved (collected by scripts/collect/clubs.ts into web/public/clubs.json).
import { z } from "zod";
import { words, type Ranker } from "./match.ts";

export const ClubSchema = z.object({
  id: z.string(),
  name: z.string(),
  summary: z.string().max(200),
  categories: z.array(z.string()),
  url: z.string().url(),
  logo: z.string(), // beINvolved image id, "" when the club has none
});
export type Club = z.infer<typeof ClubSchema>;

export const ClubsFileSchema = z.object({ collectedAt: z.string(), source: z.string(), clubs: z.array(ClubSchema) });
export type ClubsFile = z.infer<typeof ClubsFileSchema>;

// A club in a roadmap. Self-contained, so saved roadmaps show their clubs without loading clubs.json.
export const ClubPickSchema = z.object({
  id: z.string(),
  name: z.string(),
  logo: z.string().catch(""),
  url: z.string(),
  term: z.string(),
  origin: z.enum(["counselor", "suggested"]).catch("suggested"),
  why: z.string().catch(""),
  joined: z.boolean().catch(false), // the student checked that they joined it
});
export type ClubPick = z.infer<typeof ClubPickSchema>;

export const logoUrl = (logo: string): string => (logo ? `https://se-images.campuslabs.com/clink/images/${logo}?preset=small-sq` : "");

const FILLER = new Set(["iu", "the", "of", "at", "and", "for", "in", "a", "indiana", "university", "bloomington"]);
export const initials = (name: string): string =>
  name.split(/[^A-Za-z0-9]+/).filter((w) => w && !FILLER.has(w.toLowerCase())).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";

// What the meaning model and keyword matching see for a club.
export const clubText = (c: Club): string => `${c.name.toLowerCase()}. ${c.summary}`;

// Keyword matching over club names and summaries: the fallback when the model can't load, and the test ranker.
export const clubKeywordRanker = (clubs: Club[]): Ranker => async (query) => {
  const ws = words(query).map((w) => w.replace(/(ies|s)$/, ""));
  const out = new Float32Array(clubs.length);
  clubs.forEach((c, i) => {
    const name = c.name.toLowerCase();
    const text = `${c.summary} ${c.categories.join(" ")}`.toLowerCase();
    let s = 0;
    for (const w of ws) s += name.includes(w) ? 0.3 : text.includes(w) ? 0.1 : 0;
    out[i] = s;
  });
  return out;
};

// Clubs plus a ranker over them, as the planner takes them.
export type ClubIndex = { clubs: Club[]; rank: Ranker };
