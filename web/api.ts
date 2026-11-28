import type { z } from "zod";
import {
  ChatResponseSchema, ErrorResponseSchema, ProfileSchema, RoadmapResponseSchema, SavedRoadmapSchema,
  type ChatRequest, type ChatResponse, type Profile, type RoadmapRequest, type RoadmapResponse, type SavedRoadmap,
} from "../shared/schemas.ts";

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

export const createRoadmap = (r: RoadmapRequest): Promise<RoadmapResponse> => call("/api/roadmap", r, RoadmapResponseSchema);
export const createChatReply = (r: ChatRequest): Promise<ChatResponse> => call("/api/chat", r, ChatResponseSchema);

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
