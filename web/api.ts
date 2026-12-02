import type { z } from "zod";
import {
  ChatResponseSchema, ErrorResponseSchema, ProfileSchema, RoadmapResponseSchema, SavedRoadmapSchema,
  type ChatRequest, type ChatResponse, type Profile, type RoadmapRequest, type RoadmapResponse, type SavedRoadmap,
} from "../shared/schemas.ts";
import { buildRoadmap, replyToChat } from "../shared/rules.ts";
import { programsFor, RequirementsSchema, type Requirements } from "../shared/requirements.ts";
import { getClubRanker, getRanker } from "./semantic.ts";
import { ClubsFileSchema, type ClubIndex } from "../shared/clubs.ts";

async function call<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Can't reach the CrimsonPath server. Check that `npm run dev` is running, then try again.");
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = ErrorResponseSchema.safeParse(json);
    throw new Error(err.success ? err.data.error.message : `The server answered ${res.status}. Check the server log.`);
  }
  return schema.parse(json);
}

// The free planner runs in the browser. Set VITE_PLANNER=claude (with the server and an API key) to use Claude instead.
const useClaude = import.meta.env.VITE_PLANNER === "claude";

// Degree requirements (web/public/requirements.json, too big to bundle) load once, the first time they're needed.
let requirements: Promise<Requirements> | null = null;
export function getRequirements(): Promise<Requirements> {
  requirements ??= fetch(`${import.meta.env.BASE_URL}requirements.json`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Degree requirements didn't load (requirements.json answered ${res.status}). Check your connection, then try again.`);
      return RequirementsSchema.parse(await res.json());
    })
    .catch((err: unknown) => { requirements = null; throw err; }); // let the next try fetch again
  return requirements;
}

// Clubs (web/public/clubs.json) load once, like requirements. If they can't load, plans are built without clubs.
let clubIndex: Promise<ClubIndex | undefined> | null = null;
export function getClubIndex(): Promise<ClubIndex | undefined> {
  clubIndex ??= fetch(`${import.meta.env.BASE_URL}clubs.json`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`clubs.json answered ${res.status}`);
      const { clubs } = ClubsFileSchema.parse(await res.json());
      return { clubs, rank: await getClubRanker(clubs) };
    })
    .catch((err: unknown) => {
      console.warn(JSON.stringify({ event: "clubs_unavailable", reason: err instanceof Error ? err.message : String(err) }));
      clubIndex = null; // try again next time
      return undefined;
    });
  return clubIndex;
}

export const createRoadmap = async (r: RoadmapRequest): Promise<RoadmapResponse> =>
  useClaude ? call("/api/roadmap", r, RoadmapResponseSchema)
    : buildRoadmap(r, await getRanker(), new Date(), undefined, programsFor(await getRequirements(), r.profile), await getClubIndex());
export const createChatReply = async (r: ChatRequest): Promise<ChatResponse> =>
  useClaude ? call("/api/chat", r, ChatResponseSchema) : replyToChat(r, await getRanker(), new Date(), undefined, await getClubIndex());

const KEY = "crimsonpath_profile_v4";

export function getSavedProfile(): Profile | null {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    const p = ProfileSchema.safeParse(JSON.parse(raw));
    return p.success ? p.data : null;
  } catch {
    return null; // corrupt JSON: start the quiz over (spec: "Saved profile is unreadable")
  }
}

export const saveProfile = (p: Profile): void => localStorage.setItem(KEY, JSON.stringify(p));

const ROADMAPS = "crimsonpath_roadmaps_v1";
const MAX_SAVED = 20; // ponytail: localStorage holds ~5MB; a roadmap is ~10KB, so 20 stays far under it

// Newest first. Unreadable entries are skipped rather than wiping the rest.
export function listSavedRoadmaps(): SavedRoadmap[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(ROADMAPS) ?? "[]");
    return Array.isArray(raw) ? raw.flatMap((r) => { const p = SavedRoadmapSchema.safeParse(r); return p.success ? [p.data] : []; }) : [];
  } catch {
    return []; // corrupt JSON: no saved roadmaps, the next save rewrites the list
  }
}

// Creates or replaces a saved roadmap by id, moves it to the top and returns the new list.
export function updateSavedRoadmap(r: SavedRoadmap): SavedRoadmap[] {
  const list = [r, ...listSavedRoadmaps().filter((x) => x.id !== r.id)].slice(0, MAX_SAVED);
  localStorage.setItem(ROADMAPS, JSON.stringify(list));
  return list;
}

export function deleteSavedRoadmap(id: string): SavedRoadmap[] {
  const list = listSavedRoadmaps().filter((x) => x.id !== id);
  localStorage.setItem(ROADMAPS, JSON.stringify(list));
  return list;
}
