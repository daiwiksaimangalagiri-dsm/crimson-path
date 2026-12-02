// Degree requirements from the 2026–27 IU Bloomington bulletins (collected by scripts/collect/requirements.ts),
// matched to the quiz's majors and minors, and checked against a student's taken and planned classes.
import { z } from "zod";
import { firstNum, level, norm, type Catalog } from "./catalog.ts";
import programsFile from "./data/programs.json" with { type: "json" };
import type { Course, Profile } from "./schemas.ts";

// A requirement group. "all": every listed course. "courses"/"credits": n courses or credit hours from the list.
// "text": a requirement the bulletin states in words with no course list; an advisor checks it.
export const GroupSchema = z.object({
  title: z.string().max(300),
  need: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("all") }),
    z.object({ kind: z.literal("courses"), n: z.number().int().min(1).max(40) }),
    z.object({ kind: z.literal("credits"), n: z.number().min(1).max(130) }),
    z.object({ kind: z.literal("text") }),
  ]),
  courses: z.array(z.string()), // catalog codes
  ranges: z.array(z.string()), // "PSY-P 300-399": any catalog course in that department and level range; "PSY 300-499": any PSY course
  missing: z.array(z.string()), // listed codes that aren't in CrimsonPath's catalog
  text: z.string().max(1000),
});
export type Group = z.infer<typeof GroupSchema>;

export const ProgramSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(["major", "minor", "certificate"]),
  degree: z.string(),
  track: z.string(), // "" for programs without tracks; otherwise the track, and the first track is the one planned
  school: z.string(),
  url: z.string().url(),
  credits: z.number().nullable(),
  checked: z.boolean(), // false until a person has compared it with the bulletin (PDF sources)
  groups: z.array(GroupSchema),
  notes: z.array(z.string().max(1000)), // policies such as minimum grades and residency, shown as written
});
export type Program = z.infer<typeof ProgramSchema>;

export const RequirementsSchema = z.object({
  collectedAt: z.string(),
  year: z.string(),
  programs: z.array(ProgramSchema),
  overrides: z.record(z.string(), z.string()), // quiz program name → program id, where names differ
});

// "Major in Economics (Bachelor of Arts)" and "Economics" both become "economics".
// Interdepartmental names keep their order ("Economics/Mathematics" ≠ "Mathematics/Economics": different home departments).
export const normName = (s: string): string => s.toLowerCase()
  .replace(/\([^)]*\)/g, " ").replace(/&/g, " and ")
  .replace(/^\s*(interdepartmental\s+)?(major|minor|certificate|undergraduate certificate)\s+in\s+/, "")
  .replace(/\bst\b/g, "studies").replace(/\b(and|of|the)\b/g, " ")
  .replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();

export function matchProgram(programs: Program[], name: string, type: "major" | "minor", degrees: string[], overrides: Record<string, string> = {}): Program | undefined {
  const byId = overrides[name];
  if (byId) return programs.find((p) => p.id === byId);
  // A program whose page lists no courses (the College's pointer to a joint degree, say) can't plan anything: prefer one that can.
  const same = programs.filter((p) => p.checked && p.type === type && normName(p.name) === normName(name) && p.groups.some((g) => g.need.kind !== "text"));
  return same.find((p) => degrees.some((d) => p.degree.startsWith(d))) ?? same[0];
}

const RANGE = /^([A-Z]{2,5})(?:-([A-Z]))? (\d)\d\d-(\d)\d\d$/;
// The catalog courses a group can be met with: its listed courses plus everything in its ranges.
export function candidates(g: Group, cat: Catalog): Course[] {
  const out = new Map<string, Course>();
  for (const code of g.courses) { const c = cat.byCode.get(norm(code))?.[0]; if (c) out.set(c.code, c); }
  for (const r of g.ranges) {
    const m = RANGE.exec(r);
    if (!m) continue;
    const [, subj, letter, lo, hi] = m;
    const prefix = letter ? `${subj}-${letter} ` : `${subj}-`;
    for (const c of cat.courses) {
      const lv = level(c.code);
      if (c.code.startsWith(prefix) && lv >= Number(lo) * 100 && lv <= Number(hi) * 100 + 99) out.set(c.code, c);
    }
  }
  return [...out.values()];
}

export type GroupStatus = { group: Group; state: "met" | "planned" | "open" | "advisor"; terms: string[]; used: string[]; left: number };

// Each group's status. A course counts toward one group only, in bulletin order. `left` is courses or credits still open.
export function statusOf(p: Program, taken: string[], planned: { code: string; term: string }[], cat: Catalog): GroupStatus[] {
  const done = new Set(taken.map(norm));
  const when = new Map(planned.map((i) => [norm(i.code), i.term]));
  const used = new Set<string>();
  return p.groups.map((group) => {
    if (group.need.kind === "text") return { group, state: "advisor", terms: [], used: [], left: 0 };
    const cs = candidates(group, cat).filter((c) => !used.has(c.code));
    const pick = (have: (code: string) => boolean) => cs.filter((c) => have(c.code));
    const tk = pick((c) => done.has(c));
    const pl = pick((c) => !done.has(c) && when.has(c));
    const need = group.need;
    const size = (cs2: Course[]) => need.kind === "credits" ? cs2.reduce((a, c) => a + firstNum(c.credits), 0) : cs2.length;
    const target = need.kind === "all" ? group.courses.length : need.n;
    // Use taken classes first, then planned, only as many as the group needs.
    const chosen: Course[] = [];
    for (const c of [...tk, ...pl]) { if (size(chosen) >= target) break; chosen.push(c); }
    chosen.forEach((c) => used.add(c.code));
    const fromTaken = chosen.filter((c) => done.has(c.code));
    const state = size(fromTaken) >= target ? "met" : size(chosen) >= target ? "planned" : "open";
    const terms = [...new Set(chosen.flatMap((c) => when.get(c.code) ?? []))];
    return { group, state, terms, used: chosen.map((c) => c.code), left: Math.max(target - size(chosen), 0) };
  });
}

export type Requirements = z.infer<typeof RequirementsSchema>;

// The collected programs for a student's quiz major and minor (undefined where CrimsonPath has none).
export function programsFor(reqs: Requirements, p: Profile): { major: Program | undefined; minor: Program | undefined } {
  const degrees = programsFile.majors.find((m) => m.name === p.major)?.degrees ?? [];
  return {
    major: matchProgram(reqs.programs, p.major, "major", degrees, reqs.overrides),
    minor: p.minor ? matchProgram(reqs.programs, p.minor, "minor", [], reqs.overrides) : undefined,
  };
}
