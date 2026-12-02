// The free planner: builds and edits roadmaps with fixed rules over the catalog, no AI and no API key.
// Meaning-based matching comes in through `rank` (see shared/match.ts). Every plan still goes through checkPlan.
import termRows from "./data/terms.json" with { type: "json" };
import programDepts from "./data/program-depts.json" with { type: "json" };
import { catalog as defaultCatalog, detectCodes, firstNum, GENED_AREAS, genedOf, level, norm, parseCodes, type Catalog } from "./catalog.ts";
import { courseText, dept, type Ranker, words } from "./match.ts";
import { checkPlan } from "./plan.ts";
import { candidates, statusOf, type Program } from "./requirements.ts";
import type { Club, ClubIndex, ClubPick } from "./clubs.ts";
import { upcomingTerms } from "./programs.ts";
import type { ChatRequest, ChatResponse, Course, Detected, Mode, Plan, PlanItem, Profile, RoadmapResponse } from "./schemas.ts";

const DEGREE_CREDITS = 120;
const YEARS = ["Freshman", "Sophomore", "Junior", "Senior"];
const DEPTS: Record<string, string[]> = programDepts;
const NOT_LISTED = "Events and internships aren't in CrimsonPath's files yet.";
const CLUB_LINE = /\b(club|organization|org)s?\b/i;

// What each quiz interest means in course words.
const INTEREST_WORDS: Record<string, string> = {
  "Tech & software": "software computing programming technology systems",
  "UX & design": "user experience design interaction human computer interface",
  "Data & analytics": "data analytics statistics analysis visualization",
  "Business & finance": "business finance accounting economics management",
  "Marketing & media": "marketing advertising media communication branding",
  "Health & science": "health biology medicine science public health",
  "Education & social impact": "education teaching community social justice nonprofit",
  "Law & policy": "law policy government politics public affairs",
  "Arts & performance": "art music theatre dance performance studio",
};
const LEARN_WORDS: Record<string, RegExp> = {
  "Hands-on projects": /project|studio|design|workshop|practic/i,
  "Lectures & reading": /survey|principles|history|introduction/i,
  "Discussion & writing": /seminar|writing|discussion|composition/i,
  "Labs & research": /laborator|\blab\b|research|methods/i,
};
// "What would you rather keep to a minimum?" Matched on titles only; descriptions mention too much.
const AVOID: Record<string, RegExp> = {
  "Heavy math": /calculus|differential|linear algebra|discrete|mathematical|finite math|probability/i,
  "Lots of coding": /programming|software|algorithm|computer science|data structures|coding|web development/i,
  "Writing-heavy classes": /writing|composition|rhetoric|essay|journalism/i,
  "Lab sciences": /laborator|\blab\b|chemistry|physics|biology|anatomy/i,
  "Public speaking": /speech|public speaking|presentation|debate|oral communication/i,
};
// What med, law and grad school applications look for, added to the matcher's query.
const GOAL_WORDS: Record<string, string> = {
  "Med, dental or health school": "biology chemistry anatomy physiology health medicine",
  "Law school": "law legal reasoning argument writing ethics politics",
  "Grad school (master's or PhD)": "research methods theory analysis",
  "Starting my own business": "entrepreneurship startup business venture innovation management",
};
const RESEARCH_GOALS = new Set(["Med, dental or health school", "Law school", "Grad school (master's or PhD)"]);
const SKIP = /\b(topics|independent|internship|readings|thesis|practicum|special|directed|field|overseas|abroad|individual|variable)\b/i;
const HONORS = /\bhonors\b/i;
// Lower ends of the quiz ranges, so the plan never undercounts what's left.
const PRIOR: Record<string, number> = { "None": 0, "1–9": 3, "10–19": 10, "20–29": 20, "30 or more": 30 };
const LANGUAGES = ["Spanish", "French", "German", "Chinese", "Japanese"];

// Credits the student already has: IU classes taken plus AP, IB, dual or transfer credit.
export const creditsEarned = (p: Profile, cat: Catalog = defaultCatalog): number =>
  p.taken.reduce((a, code) => a + firstNum(cat.byCode.get(norm(code))?.[0]?.credits ?? ""), 0) + (PRIOR[p.priorCredits] ?? 0);

// GenEd areas the plan doesn't need to fill: finished ones, taken ones, and World Languages when the student skips languages.
const genedCovered = (p: Profile, cat: Catalog = defaultCatalog): Set<string> => new Set([
  ...p.genedDone,
  ...p.taken.flatMap((code) => genedOf(cat.byCode.get(norm(code))?.[0] ?? { attributes: "" })),
  ...(p.language === "No language classes" ? ["World Languages"] : []),
]);

const avoids = (p: Profile, c: Course): boolean => p.avoid.some((a) => AVOID[a]?.test(c.title));

export const loadOf = (p: Profile): number => Math.max(firstNum((p.credits.match(/\d+/g) ?? []).at(-1) ?? "15") - (p.time === "20+" ? 3 : 0), 9);

// Terms from next term through the graduation term; summers only when the student plans summer classes.
export function planTerms(p: Profile, now: Date): string[] {
  const all = upcomingTerms(now, 20);
  const end = all.indexOf(p.gradTerm);
  const span = end < 0 ? all.slice(0, 6) : all.slice(0, end + 1);
  return span.filter((t) => !t.startsWith("Summer") || p.summer.includes("Take summer classes"));
}

const deadlineOf = (term: string): string => {
  const d = /([A-Z][a-z]{2} \d{1,2}, \d{4})/.exec(termRows.find((t) => t.term === term)?.short ?? "")?.[1];
  return d ? `Before ${term} classes begin (${d})` : `Check One.IU for the ${term} registration date`;
};

// The level cap for a term: 100–200 level until the student's junior year.
// Required classes may start a year earlier, from sophomore year, so a degree's upper-level requirements fit.
const maxLevelFor = (p: Profile, termIndex: number, terms: string[], fromYear = 2): number => {
  const regular = terms.slice(0, termIndex).filter((t) => !t.startsWith("Summer")).length;
  return Math.max(YEARS.indexOf(p.year), 0) + Math.floor(regular / 2) >= fromYear ? 499 : 299;
};

const queryOf = (p: Profile, mode: Mode, text: string): string => [
  ...p.interests.map((i) => INTEREST_WORDS[i] ?? ""),
  text.replace(/\b[A-Z]{2,5}[-\s]?[A-Z][-\s]?\d{3}\b/g, ""),
  p.extra ?? "",
  p.extra ?? "", // the dream job counts twice: it's the most specific thing the student says
  GOAL_WORDS[p.goal] ?? "",
  mode === "interests" ? text : "",
].join(" ").trim();

type Ctx = { cat: Catalog; p: Profile; scores: Float32Array; taken: Set<string>; inPlan: Set<string> };

function fitOf(c: Course, p: Profile): string {
  const why = p.learn.filter((l) => LEARN_WORDS[l]?.test(`${c.title} ${c.description.slice(0, 300)}`));
  if (why[0]) return `Suits how you learn best: ${why[0].toLowerCase()}.`;
  const kept = p.avoid.filter((a) => AVOID[a]);
  if (kept[0]) return `Keeps ${kept.map((a) => a.toLowerCase()).join(" and ")} to a minimum, as you asked.`;
  return `Fits a ${p.credits.split(" ")[0]}-credit semester.`;
}

// Names what matched: a word the student wrote, then a quiz interest.
function interestReason(c: Course, p: Profile, mode: Mode, text: string): string {
  const hay = `${c.title} ${c.description.slice(0, 300)}`.toLowerCase();
  const w = words(text).find((x) => x.length > 3 && hay.includes(x.replace(/(ies|s)$/, "")));
  if (w) return mode === "notes" ? `Matches "${w}" from your notes.` : `Matches your interest in ${w}.`;
  const i = p.interests.find((x) => (INTEREST_WORDS[x] ?? "").split(" ").some((k) => hay.includes(k)));
  return i ? `Matches your interest in ${i.toLowerCase()}.` : "Close to the interests you described.";
}

// The best course passing `ok`, by meaning score plus small boosts for learning style and honors sections.
function best(ctx: Ctx, ok: (c: Course) => boolean, byLevel = false): Course | undefined {
  let top: Course | undefined;
  let topScore = -Infinity;
  ctx.cat.courses.forEach((c, i) => {
    if (!ok(c)) return;
    const text = `${c.title} ${c.description.slice(0, 300)}`;
    let s = ctx.scores[i] ?? 0;
    for (const l of ctx.p.learn) if (LEARN_WORDS[l]?.test(text)) s += 0.05;
    if (ctx.p.honors === "Yes" && HONORS.test(c.title)) s += 0.05;
    if (byLevel) s -= level(c.code) / 400; // lower-level classes first for the major
    if (s > topScore) { top = c; topScore = s; }
  });
  return top;
}

// `required` is for GenEd areas the student still needs: those ignore "keep to a minimum".
function eligible(ctx: Ctx, maxLevel: number, room: number, required = false) {
  return (c: Course): boolean => {
    const lvl = level(c.code);
    const cr = firstNum(c.credits);
    return lvl >= 100 && lvl <= maxLevel && cr >= 1 && cr <= room && !c.credits.includes("–") && !SKIP.test(c.title)
      && (ctx.p.honors === "Yes" || !HONORS.test(c.title))
      && (required || !avoids(ctx.p, c))
      && !ctx.taken.has(norm(c.code)) && !ctx.inPlan.has(norm(c.code));
  };
}

const itemOf = (c: Course, origin: "counselor" | "suggested", term: string, reason: string, fit: string): PlanItem => ({
  type: "class", origin, name: c.title, code: c.code, deadline: deadlineOf(term), reason, fit, credits: c.credits, offered: c.offered, gened: genedOf(c),
});

// The courses still needed for a program, best match first within each group: each "all" group's courses, and for
// "n courses" or "n credit hours" groups as many as are left, by interest score with lower levels first.
// Groups already met by taken or counselor classes are skipped; written requirements and missing courses go to `ask`.
function requiredQueue(prog: Program, ctx: Ctx, counselor: string[], label: string, ask: Plan["ask_advisor"]): { course: Course; why: string }[] {
  const queue: { course: Course; why: string; order: number }[] = [];
  const status = statusOf(prog, ctx.p.taken, counselor.map((code) => ({ code, term: "" })), ctx.cat);
  for (const [order, st] of status.entries()) {
    const g = st.group;
    if (st.state === "advisor") { ask.push({ need: `${label}: ${g.title}`.slice(0, 140), why: g.text && g.text !== g.title ? g.text : "The bulletin states this in words, not as a course list. Ask your advisor how to meet it." }); continue; }
    if (st.left <= 0) continue;
    if (g.need.kind === "all" && g.missing.length) ask.push({ need: `${label}: ${g.missing.join(", ")}`, why: `Required (${g.title}), but not in CrimsonPath's catalog. Check iGPS for when it's offered.` });
    // Courses already counted (taken, or named by the counselor) aren't queued again.
    const counted = new Set([...st.used, ...counselor].map(norm));
    const ok = (c: Course) => pool.has(c.code) && !counted.has(norm(c.code)) && !ctx.taken.has(norm(c.code)) && !ctx.inPlan.has(norm(c.code))
      && !queue.some((q) => q.course.code === c.code) && (ctx.p.honors === "Yes" || !HONORS.test(c.title)) && firstNum(c.credits) >= 1;
    const pool = new Set(candidates(g, ctx.cat).map((c) => c.code));
    if (g.need.kind === "all") {
      // Every listed course that's still needed, in the bulletin's order.
      for (const code of g.courses) { const c = ctx.cat.byCode.get(norm(code))?.[0]; if (c && ok(c)) queue.push({ course: c, why: `Required for your ${label}: ${g.title}.`, order }); }
      continue;
    }
    let left = st.left;
    while (left > 0) {
      // In a choice, prefer fixed-credit classes the student didn't ask to avoid; variable credit ("1–9") counts as its minimum.
      const choice = g.need.kind === "courses" || g.need.kind === "credits";
      const c = (choice ? best(ctx, (x) => ok(x) && !avoids(ctx.p, x) && !x.credits.includes("–"), true) : undefined) ?? best(ctx, ok, true);
      if (!c) break;
      queue.push({ course: c, why: `Required for your ${label}: ${g.title}.`, order });
      left -= g.need.kind === "credits" ? firstNum(c.credits) : 1;
    }
  }
  // 100–200 level first; then the bulletin's order, which puts foundations (Kelley's I-Core) before the major courses that follow them.
  const tier = (c: Course) => (level(c.code) < 300 ? 0 : 1);
  return queue.sort((a, b) => tier(a.course) - tier(b.course) || a.order - b.order || level(a.course.code) - level(b.course.code));
}

// ---- Clubs ----

// Short forms the keyword matcher would drop ("UX" is under three letters).
const EXPAND: Record<string, string> = { ux: "ux user experience design interaction", ui: "user interface design", ai: "artificial intelligence", cs: "computer science", pr: "public relations", hr: "human resources", stem: "science technology engineering math" };
const expand = (t: string) => t.replace(/\b(ux|ui|ai|cs|pr|hr|stem)\b/gi, (w) => EXPAND[w.toLowerCase()] ?? w);
// Greek life and faith groups are suggested only when the student's own words point to them; otherwise they crowd generic matches.
const NICHE = /Interfraternity|Pan-?Hellenic|Greek|Religious|Spiritual/i;
const NICHE_ASK = /\b(frat|fraternit|sororit|greek|faith|church|christian|catholic|muslim|islam|jewish|hindu|buddhis|bible|religio|spiritual|prayer)/i;
const clubNorm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const clubPick = (c: Club, term: string, origin: ClubPick["origin"], why: string): ClubPick =>
  ({ id: c.id, name: c.name, logo: c.logo, url: c.url, term, origin, why, joined: false });

// The best club for a query that passes `ok` and isn't taken, or undefined when nothing matches at all.
// `scores` from index.rank(expand(query)), computed once per query.
function bestClub(index: ClubIndex, scores: Float32Array, query: string, ok: (c: Club) => boolean, min = 0): Club | undefined {
  const niche = NICHE_ASK.test(query);
  let top: Club | undefined;
  let topScore = min;
  index.clubs.forEach((c, i) => {
    const s = scores[i] ?? 0;
    if (s > topScore && ok(c) && (niche || !c.categories.some((k) => NICHE.test(k)))) { top = c; topScore = s; }
  });
  return top;
}

// Why a suggested club fits: a word the student used that the club mentions, else their major.
function clubReason(c: Club, query: string, p: Profile): string {
  const hay = `${c.name} ${c.summary}`.toLowerCase();
  const w = words(expand(query)).find((x) => x.length > 3 && !/^(experience|human|interface|student|community|people|social|things|taking)$/.test(x) && hay.includes(x.replace(/(ies|s)$/, "")));
  if (w) return `Matches your interest in ${w}.`;
  return hay.includes(p.major.toLowerCase()) ? `Connects with your ${p.major} major.` : "Close to the interests you described.";
}

// Two clubs in the first semester and one in each later one (summers skipped). Clubs a counselor names come first,
// by name or by the kind of club ("a UX club"). Returns the note lines it handled, so they leave Ask your advisor.
async function planClubs(index: ClubIndex, p: Profile, mode: Mode, text: string, lines: string[], terms: string[]): Promise<{ picks: ClubPick[]; handled: Set<string> }> {
  const slots = terms.filter((t) => !t.startsWith("Summer"));
  const want = slots.length ? slots.length + 1 : 0;
  const picks: ClubPick[] = [];
  const handled = new Set<string>();
  const used = new Set<string>();
  const nextTerm = () => slots[picks.length === 0 ? 0 : Math.max(picks.length - 1, 0)] ?? slots.at(-1) ?? "";
  const take = (c: Club, origin: ClubPick["origin"], why: string) => { picks.push(clubPick(c, nextTerm(), origin, why)); used.add(c.id); };
  if (mode === "notes") {
    for (const line of lines.filter((l) => CLUB_LINE.test(l))) {
      if (picks.length >= want) break;
      const named = index.clubs.find((c) => clubNorm(c.name).length > 5 && clubNorm(line).includes(clubNorm(c.name)) && !used.has(c.id));
      // Only the part about the club: "Join a UX club and look for a summer internship" -> "UX".
      const clause = line.split(/,|;|\band\b/).find((part) => CLUB_LINE.test(part)) ?? line;
      const topic = clause.replace(/\b(join|joining|a|an|the|club|clubs|organization|organizations|org|orgs|student|at some point|look for|consider|some)\b/gi, " ");
      const c = named ?? bestClub(index, await index.rank(expand(topic)), topic, (x) => !used.has(x.id));
      if (!c) continue;
      take(c, "counselor", named ? "Your counselor named this club." : `Your counselor suggested ${/\ba ([\w ]{2,30}?) club\b/i.exec(line)?.[0] ?? "a club like this"}.`);
      handled.add(line);
    }
  }
  const query = [...p.interests.map((i) => INTEREST_WORDS[i] ?? ""), p.extra ?? "", p.major, mode === "interests" ? text : lines.filter((l) => !CLUB_LINE.test(l)).join(" ")].join(" ");
  // Pasted interests are the student's own words: the first two suggestions come from them alone.
  const own = mode === "interests" && words(text).length ? text : "";
  const ownScores = own ? await index.rank(expand(own)) : null;
  const scores = await index.rank(expand(query));
  // ...as long as they match well (at least half the best match for them); weaker ones give way to the full profile.
  const ownMin = ownScores ? Math.max(...ownScores) / 2 : 0;
  while (picks.length < want) {
    const useOwn = ownScores && picks.filter((x) => x.origin === "suggested").length < 2;
    const c = (useOwn ? bestClub(index, ownScores, own, (x) => !used.has(x.id), ownMin) : undefined) ?? bestClub(index, scores, query, (x) => !used.has(x.id));
    if (!c) break;
    take(c, "suggested", clubReason(c, `${own} ${query}`, p));
  }
  return { picks, handled };
}

export async function buildRoadmap(
  { mode, text, profile: p }: { mode: Mode; text: string; profile: Profile },
  rank: Ranker, now: Date, cat: Catalog = defaultCatalog,
  reqs: { major?: Program | undefined; minor?: Program | undefined } = {},
  clubIndex?: ClubIndex,
): Promise<RoadmapResponse> {
  const detected: Detected[] = mode === "notes" ? detectCodes(cat, text) : [];
  const query = queryOf(p, mode, text);
  const scores = query ? await rank(query) : new Float32Array(cat.courses.length);
  const ctx: Ctx = { cat, p, scores, taken: new Set(p.taken.map(norm)), inPlan: new Set() };
  const terms = planTerms(p, now);
  const majorDepts = DEPTS[p.major] ?? [];
  const minorDepts = p.minor ? DEPTS[p.minor] ?? [] : [];
  const covered = genedCovered(p, cat);
  const counselor = detected.flatMap((d) => (d.status === "found" && d.course ? [d.course.code] : []));
  const takenNamed: Course[] = [];
  let credits = creditsEarned(p, cat);
  // Required classes from the bulletin, when the major (or minor) has collected requirements.
  const reqAsk: Plan["ask_advisor"] = [];
  const majorQueue = reqs.major ? requiredQueue(reqs.major, ctx, counselor, `${p.major} major`, reqAsk) : null;
  const minorQueue = reqs.minor && p.minor ? requiredQueue(reqs.minor, ctx, counselor, `${p.minor} minor`, reqAsk) : null;
  const queueCredits = (q: { course: Course }[]) => q.reduce((a, x) => a + firstNum(x.course.credits), 0);

  const semesters = terms.map((term, i) => {
    const items: PlanItem[] = [];
    const target = term.startsWith("Summer") ? 6 : loadOf(p);
    let load = 0;
    const room = () => Math.min(target - load, DEGREE_CREDITS - credits);
    const add = (c: Course | undefined, origin: "counselor" | "suggested", reason: string): boolean => {
      if (!c) return false;
      items.push(itemOf(c, origin, term, reason, origin === "suggested" ? fitOf(c, p) : ""));
      ctx.inPlan.add(norm(c.code));
      load += firstNum(c.credits);
      credits += firstNum(c.credits);
      for (const g of genedOf(c)) covered.add(g);
      return true;
    };
    const maxLevel = maxLevelFor(p, i, terms);
    const pickIn = (depts: string[]) => best(ctx, (c) => depts.includes(dept(c.code)) && eligible(ctx, maxLevel, room())(c), true);

    // 1. Classes the counselor named, in the order they were named.
    while (counselor[0] && room() > 0) {
      const c = cat.byCode.get(norm(counselor[0]))?.[0];
      counselor.shift();
      // Already taken: skip it here so it doesn't use up this semester's room; checkPlan explains it under Ask your advisor.
      if (c && ctx.taken.has(norm(c.code))) { takenNamed.push(c); continue; }
      add(c, "counselor", "Your counselor named this class.");
    }
    // Takes required classes from a queue, lowest level first, up to `share` credits (or the room left), within the level cap.
    // `keep` credits stay free for later steps (this semester's GenEd classes).
    const takeRequired = (queue: { course: Course; why: string }[] | null, share: number, keep = 0): boolean => {
      let took = false;
      let used = 0;
      for (let k = 0; queue && k < queue.length && used < share;) {
        const q = queue[k];
        if (!q) break;
        const cr = firstNum(q.course.credits);
        if (level(q.course.code) > maxLevelFor(p, i, terms, 1) || cr > room() - keep || ctx.inPlan.has(norm(q.course.code))) { k++; continue; }
        queue.splice(k, 1);
        add(q.course, "suggested", q.why);
        used += cr;
        took = true;
      }
      return took;
    };
    const termsLeft = terms.length - i;
    // Room this semester's GenEd classes need (step 3), so required classes can't crowd every area out before graduation.
    const genedRoom = Math.ceil(GENED_AREAS.filter((a) => !covered.has(a)).length / Math.max(termsLeft, 1)) * 3;
    // 2. The major: required classes, spread so all of them fit by graduation; otherwise two classes from its departments.
    if (majorQueue) takeRequired(majorQueue, Math.ceil(queueCredits(majorQueue) / termsLeft), genedRoom);
    else for (let n = 0; n < 2; n++) add(pickIn(majorDepts), "suggested", `Builds your ${p.major} major.`);
    // The minor's required classes get their share next, so a full major doesn't push the whole minor past graduation.
    if (minorQueue) takeRequired(minorQueue, Math.ceil(queueCredits(minorQueue) / termsLeft), genedRoom);
    // 3. Classes for GenEd areas not covered yet, spread over the semesters left so every area fits before graduation.
    const gapsLeft = GENED_AREAS.filter((a) => !covered.has(a)).length;
    const tried = new Set<string>(); // areas with no class that fits this semester; they're tried again next semester
    for (let n = Math.ceil(gapsLeft / Math.max(terms.length - i, 1)); n > 0; n--) {
      const gap = GENED_AREAS.find((a) => !covered.has(a) && !tried.has(a));
      if (!gap) break;
      // World Languages uses the language the student chose.
      const lang = gap === "World Languages" ? LANGUAGES.find((l) => l === p.language)?.toUpperCase() : undefined;
      const c = (lang && best(ctx, (x) => x.title.includes(lang) && genedOf(x).includes(gap) && eligible(ctx, maxLevel, room(), true)(x), true))
        || best(ctx, (x) => genedOf(x).includes(gap) && eligible(ctx, maxLevel, room(), true)(x));
      if (!c) { tried.add(gap); n++; continue; } // nothing fits this semester's room; try the next area instead
      add(c, "suggested", lang && c.title.includes(lang) ? `Starts your ${p.language} and covers World Languages.` : `Covers ${gap}, a GenEd area you haven't covered yet.`);
    }
    // 4. One class for the student's interests.
    const interest = () => {
      const c = best(ctx, eligible(ctx, maxLevel, room()));
      return add(c, "suggested", c ? interestReason(c, p, mode, text) : "");
    };
    // Required minor classes come before the optional interest class.
    if (query) interest();
    // 5. Without collected minor requirements: one class from the minor's departments.
    if (!minorQueue && minorDepts.length) add(pickIn(minorDepts), "suggested", `Counts toward your ${p.minor} minor.`);
    // 5b. Med, law or grad school: a research class in each of the last two semesters, before filler takes the room.
    // "Last two" means near the end of the credits too: credit brought in can finish the degree before the graduation term.
    if (RESEARCH_GOALS.has(p.goal) && (i >= terms.length - 2 || DEGREE_CREDITS - credits <= 2 * loadOf(p))) {
      add(best(ctx, (c) => /research|methods/i.test(c.title) && eligible(ctx, 499, Math.min(4, DEGREE_CREDITS - credits))(c)), "suggested", `Research experience helps ${p.goal.toLowerCase().replace(/ \(.*\)/, "")} applications.`);
    }
    // 6. Fill the rest of the load: major first, then interests.
    while (room() >= 1 && ((majorQueue ? takeRequired(majorQueue, 1) : add(pickIn(majorDepts), "suggested", `Builds your ${p.major} major.`))
      || takeRequired(minorQueue, 1) || interest()));
    return { term, items };
  });

  const lines = text.split("\n").map((l) => l.replace(/^[\s\-•*]+/, "").trim()).filter(Boolean);
  const clubs = clubIndex ? await planClubs(clubIndex, p, mode, text, lines, semesters.map((t) => t.term)) : { picks: [], handled: new Set<string>() };
  // Lines about clubs, events, internships go to Ask your advisor; a club the plan now holds is taken out of its line.
  const ask = mode === "notes"
    ? lines.filter((l) => /\b(club|internship|event|workshop|organization|career fair)s?\b/i.test(l)).flatMap((l) => {
      if (!clubs.handled.has(l)) return [{ need: l.slice(0, 140), why: NOT_LISTED }];
      const rest = l.split(/,|;|\band\b/).filter((part) => !CLUB_LINE.test(part) && /\b(internship|event|workshop|career fair)s?\b/i.test(part)).map((x) => x.trim()).join(", ");
      return rest ? [{ need: rest.slice(0, 140), why: NOT_LISTED }] : [];
    })
    : [];
  ask.push(...reqAsk);
  // Required classes that didn't fit before graduation (or the 120 credits).
  for (const [queue, label] of [[majorQueue, `${p.major} major`], [minorQueue, `${p.minor} minor`]] as const) {
    const left = queue?.filter((q) => !ctx.inPlan.has(norm(q.course.code))) ?? []; // planned anyway (say, as an interest class) counts
    if (left.length) ask.push({ need: `${label}: ${left.map((q) => q.course.code).join(", ")}`.slice(0, 300), why: "Required, but they didn't fit before graduation at your credit load. Ask your advisor about heavier semesters, summer classes or a later graduation term." });
  }
  for (const d of detected) {
    if (d.status === "similar") ask.push({ need: d.mentioned, why: `The catalog has more than one class like this (${[...new Set((d.candidates ?? []).map((c) => c.code))].join(", ")}). Ask your counselor which one they meant.` });
  }
  const suggestions = mode === "notes"
    ? lines.filter((l) => /\b(take|add|join|look|consider|recommend|try)\b/i.test(l)).slice(0, 6)
    : [...p.interests.filter((i) => INTEREST_WORDS[i]), ...words(text).slice(0, 4)];
  const plan: Plan = {
    profile_summary: `Built from your ${mode === "notes" ? "counselor's notes" : "interests"} and your ${p.major} major, planned through ${terms.at(-1) ?? p.gradTerm} at about ${loadOf(p)} credits a semester${p.avoid.length ? `, keeping ${p.avoid.map((a) => a.toLowerCase()).join(" and ")} to a minimum` : ""}.`,
    suggestions, semesters, ask_advisor: ask, clubs: clubs.picks,
  };
  // Taken classes the counselor named go through checkPlan too, which moves them to Ask your advisor with the reason.
  const first = plan.semesters[0];
  if (first) first.items.push(...takenNamed.map((c) => itemOf(c, "counselor", first.term, "Your counselor named this class.", "")));
  return { plan: checkPlan(cat, plan, detected, mode, p.taken), detected };
}

// ---- Chat: phrase rules over the open plan ----

const SEASON = /\b(spring|summer|fall)\b\s*(\d{4})?/i;

function termIn(message: string, plan: Plan, now: Date): string | undefined {
  const m = SEASON.exec(message);
  if (!m?.[1]) return undefined;
  const season = m[1][0]?.toUpperCase() + m[1].slice(1).toLowerCase();
  const want = (t: string) => t.startsWith(season) && (!m[2] || t.endsWith(m[2]));
  return plan.semesters.map((t) => t.term).find(want) ?? upcomingTerms(now, 20).find(want);
}

const creditsOf = (items: PlanItem[]): number => items.reduce((a, i) => a + firstNum(i.credits), 0);
const ORDER = (t: string) => upcomingTerms(new Date(2026, 0, 1), 40).indexOf(t);
const sortTerms = (plan: Plan): Plan => ({ ...plan, semesters: [...plan.semesters].filter((t) => t.items.length).sort((a, b) => ORDER(a.term) - ORDER(b.term)) });
const without = (plan: Plan, code: string): Plan => sortTerms({ ...plan, semesters: plan.semesters.map((t) => ({ ...t, items: t.items.filter((i) => i.code !== code) })) });
const termOf = (plan: Plan, code: string) => plan.semesters.find((t) => t.items.some((i) => i.code === code));

// True when `term` comes after the student's graduation term.
const afterGrad = (term: string, p: Profile): boolean => ORDER(p.gradTerm) >= 0 && ORDER(term) > ORDER(p.gradTerm);

// Pulls classes planned after graduation (say the student moved their graduation earlier) into the semesters still
// allowed, lightest first, so none are lost. Returns the same plan when nothing needs to move.
export function fitToGrad(plan: Plan, p: Profile): Plan {
  const late = plan.semesters.filter((t) => afterGrad(t.term, p));
  const lateClubs = plan.clubs.filter((c) => afterGrad(c.term, p));
  if (!late.length && !lateClubs.length) return plan;
  if (!late.length) return { ...plan, clubs: moveClubsIn(plan.clubs, plan.semesters.map((t) => t.term), p) };
  const kept = plan.semesters.filter((t) => !afterGrad(t.term, p)).map((t) => ({ ...t, items: [...t.items] }));
  if (!kept.length) kept.push({ term: p.gradTerm, items: [] });
  for (const item of late.flatMap((t) => t.items)) {
    const regular = kept.filter((t) => !t.term.startsWith("Summer"));
    const into = (regular.length ? regular : kept).reduce((a, b) => (creditsOf(b.items) <= creditsOf(a.items) ? b : a));
    into.items.push({ ...item, deadline: deadlineOf(into.term) });
  }
  return sortTerms({ ...plan, semesters: kept, clubs: moveClubsIn(plan.clubs, kept.map((t) => t.term), p) });
}

// Clubs planned after graduation move to the semesters left with the fewest clubs.
function moveClubsIn(clubs: ClubPick[], terms: string[], p: Profile): ClubPick[] {
  const allowed = terms.filter((t) => !afterGrad(t, p) && !t.startsWith("Summer"));
  const out = clubs.filter((c) => !afterGrad(c.term, p));
  for (const c of clubs.filter((x) => afterGrad(x.term, p))) {
    const term = [...allowed].sort((a, b) => out.filter((x) => x.term === a).length - out.filter((x) => x.term === b).length || ORDER(a) - ORDER(b))[0];
    if (term) out.push({ ...c, term });
  }
  return out;
}

// Moves a planned class to another semester (creating it if needed), with that semester's deadline.
export function moveClass(plan: Plan, code: string, term: string): Plan | null {
  const item = plan.semesters.flatMap((t) => t.items).find((i) => i.code === code);
  if (!item) return null;
  const base = without(plan, code);
  const moved = { ...item, deadline: deadlineOf(term) };
  const semesters = base.semesters.some((t) => t.term === term)
    ? base.semesters.map((t) => (t.term === term ? { ...t, items: [...t.items, moved] } : t))
    : [...base.semesters, { term, items: [moved] }];
  return sortTerms({ ...plan, semesters });
}

const HELP = "I can change your plan with requests like \"add a photography class\", \"add STAT-S 303\", \"move STAT-S 300 to Fall 2027\", \"drop CSCI-C 200\", \"make spring lighter\", \"make fall heavier\", \"swap in an easier class\", \"find a club for photography\", or answer \"what should I take to become a data analyst?\", \"what is INFO-I 201?\", \"which semester is hardest?\", \"what do I take first?\", \"why these classes?\", \"how many credits?\", \"which GenEd areas are left?\" and \"can I graduate early?\"";
const GRAD_LIMIT = (term: string, p: Profile) => `${term} is after you graduate in ${p.gradTerm}. Pick a semester up to ${p.gradTerm}, or change your graduation term in Your answers.`;
// Codes named in the last assistant reply, so "add the second one" or "add it" works after a suggestion.
const ORDINAL: Record<string, number> = { first: 0, "1st": 0, second: 1, "2nd": 1, third: 2, "3rd": 2 };
function lastSuggested(m: string, history: ChatRequest["history"]): string | undefined {
  const prev = [...history].reverse().find((h) => h.role === "ai");
  const codes = prev ? parseCodes(prev.text) : [];
  const nth = /\b(first|1st|second|2nd|third|3rd)\b/i.exec(m)?.[1]?.toLowerCase();
  return nth ? codes[ORDINAL[nth] ?? 0] : /\b(it|that|this|that one|this one)\b/i.test(m) ? codes[0] : undefined;
}
const describeCourse = (c: Course): string => {
  const g = genedOf(c);
  const desc = c.description.trim();
  return `${c.code} ${c.title.toLowerCase()}: ${c.credits} credits${g.length ? `, counts for ${g.join(" and ")}` : ""}${c.offered ? `, offered ${c.offered}` : ""}.${desc ? `\n${desc.length > 320 ? `${desc.slice(0, 320).replace(/\s+\S*$/, "")}…` : desc}` : " The catalog has no description for it; check iGPS for details."}`;
};

export async function replyToChat(r: ChatRequest, rank: Ranker, now: Date, cat: Catalog = defaultCatalog, clubIndex?: ClubIndex): Promise<ChatResponse> {
  const { message: m, plan, profile: p } = r;
  const all = plan.semesters.flatMap((t) => t.items);
  const named = parseCodes(m);
  const codes = named.filter((c) => all.some((i) => i.code === c));
  const known = named.map((c) => cat.byCode.get(norm(c))?.[0]).find((c) => c !== undefined);
  const term = termIn(m, plan, now);
  const ctx: Ctx = { cat, p, scores: new Float32Array(cat.courses.length), taken: new Set(p.taken.map(norm)), inPlan: new Set(all.map((i) => norm(i.code))) };
  const say = (reply: string, next: Plan | null = null): ChatResponse => ({ reply, plan: next });

  if (/^\s*(hi|hey|hello|yo|thanks|thank you|thx|ok|okay|cool)\b[\s!.?]*$/i.test(m)) {
    return say(/thank|thx/i.test(m) ? "Happy to help. Ask me anything else about your plan." : `Hi! ${HELP}`);
  }

  // Clubs: drop one by name, list them, or find and add one on a topic.
  const namedClub = plan.clubs.find((c) => clubNorm(m).includes(clubNorm(c.name)));
  if (namedClub && /\b(drop|remove|delete|cut|take out|get rid|quit|leave)\b/i.test(m)) {
    return say(`Removed ${namedClub.name} from your clubs.`, { ...plan, clubs: plan.clubs.filter((c) => c.id !== namedClub.id) });
  }
  if (CLUB_LINE.test(m) && !/\b(internships?|career fair|jobs?)\b/i.test(m)) {
    if (/\b(what|which|list|show)\b.*\b(my|in my|plan)\b/i.test(m) || /^\s*(my )?clubs\??\s*$/i.test(m)) {
      return say(plan.clubs.length ? plan.clubs.map((c) => `${c.term}: ${c.name}`).join("\n") : `No clubs in this plan yet. Try "find a club for photography".`);
    }
    if (!clubIndex) return say("Clubs are still loading. Try again in a moment.");
    const taken = new Set(plan.clubs.map((c) => c.id));
    // A club named in full: describe it when asked about it, add it when asked to.
    const exact = clubIndex.clubs.find((c) => clubNorm(c.name).length > 5 && clubNorm(m).includes(clubNorm(c.name)));
    const wantsAdd = /\b(add|join|find|put|include|sign me up)\b/i.test(m) && !/^\s*(which|what|should|any)\b/i.test(m);
    if (exact && wantsAdd && taken.has(exact.id)) return say(`${exact.name} is already in your clubs.`);
    if (exact && !wantsAdd) return say(`${exact.name}: ${exact.summary}\n${exact.url}${taken.has(exact.id) ? "" : `\nSay "add ${exact.name}" to add it.`}`);
    const topic = m.replace(/\b(add|find|join|suggest|recommend|want|need|a|an|the|club|clubs|organization|organizations|org|orgs|for|about|on|me|please|can you|could you|i'd like|in|to|my|plan|which|what|should|i|any|some|good|best|great|there|are|is|do|you|have|would|fit|me)\b/gi, " ")
      .replace(SEASON, " ");
    // No topic ("which clubs should I join?"): suggest three from the student's profile without changing the plan.
    if (!exact && !words(expand(topic)).length) {
      const query = [...p.interests.map((i) => INTEREST_WORDS[i] ?? ""), p.extra ?? "", p.major].join(" ");
      const scores = await clubIndex.rank(expand(query));
      const picks: Club[] = [];
      for (let k = 0; k < 3; k++) { const c = bestClub(clubIndex, scores, query, (x) => !taken.has(x.id) && !picks.includes(x)); if (c) picks.push(c); }
      return say(picks.length ? `These clubs fit you and aren't in your plan yet:\n${picks.map((c) => `${c.name}: ${c.summary}`).join("\n")}\nSay "add ${picks[0]?.name ?? ""}" to add one.` : `What should the club be about? Try "find a club for photography".`);
    }
    const c = exact && !taken.has(exact.id) ? exact : bestClub(clubIndex, await clubIndex.rank(expand(topic)), topic, (x) => !taken.has(x.id));
    if (!c) return say("I couldn't find a club for that. Try other words, or browse beINvolved.");
    const slots = plan.semesters.map((t) => t.term).filter((t) => !t.startsWith("Summer") && !afterGrad(t, p));
    const into = term ?? [...slots].sort((a, b) => plan.clubs.filter((x) => x.term === a).length - plan.clubs.filter((x) => x.term === b).length || ORDER(a) - ORDER(b))[0] ?? "";
    if (afterGrad(into, p)) return say(GRAD_LIMIT(into, p));
    return say(`Added ${c.name} to your clubs for ${into}. ${c.summary}`, { ...plan, clubs: [...plan.clubs, clubPick(c, into, "suggested", clubReason(c, topic, p))] });
  }

  if (known && !codes.includes(known.code) && /\b(what|tell|about|describe|cover|info|learn)\b/i.test(m) && !/\b(add|put|take it)\b/i.test(m)) {
    return say(`${describeCourse(known)}\nIt isn't in your plan. Say "add ${known.code}" to add it.`);
  }
  if (codes[0] && /\b(what is|what's|what does|tell me about|describe|cover|about)\b/i.test(m) && !/\bwhy\b/i.test(m)) {
    const where = termOf(plan, codes[0])?.term;
    return say(`${describeCourse(cat.byCode.get(norm(codes[0]))?.[0] ?? { code: codes[0], title: all.find((i) => i.code === codes[0])?.name ?? "", credits: "", offered: "", attributes: "", description: "", dept: "" })}${where ? `\nIt's planned for ${where}.` : ""}`);
  }

  if (/\bwhy\b/i.test(m)) {
    const list = (codes.length ? all.filter((i) => codes.includes(i.code)) : all).slice(0, 12);
    return say(list.map((i) => `${i.code}: ${i.reason}`).join("\n") || "There are no classes in this plan yet.");
  }

  const code = codes[0];
  if (code && /\b(move|push|shift|switch|put)\b/i.test(m)) {
    if (!term) return say(`Which semester should ${code} move to? Try "move ${code} to Fall 2027".`);
    if (afterGrad(term, p)) return say(GRAD_LIMIT(term, p));
    const moved = moveClass(plan, code, term);
    return moved ? say(`Moved ${code} to ${term}.`, moved) : say(HELP);
  }
  if (code && /\b(drop|remove|delete|cut|take out|get rid)\b/i.test(m)) return say(`Removed ${code} from your plan.`, without(plan, code));

  if (/\b(easier|simpler|less (hard|difficult)|swap|replace)\b/i.test(m) && !/\b(load|semester|schedule)\b/i.test(m)) {
    const old = code ? all.find((i) => i.code === code) : [...all].filter((i) => i.origin === "suggested").sort((a, b) => level(b.code) - level(a.code))[0];
    if (!old) return say("Every class here was named by your counselor. Ask them before swapping one.");
    const where = termOf(plan, old.code)?.term ?? "";
    const area = old.gened[0];
    const alt = best(ctx, (c) => level(c.code) < level(old.code) && (area ? genedOf(c).includes(area) : dept(c.code) === dept(old.code))
      && eligible(ctx, level(old.code), 5)(c), true);
    if (!alt) return say(`I couldn't find an easier class to replace ${old.code}. Ask your advisor for options.`);
    const swapped = { ...itemOf(alt, "suggested", where, area ? `Covers ${area}, at a lower level than ${old.code}.` : `An easier class in the same department as ${old.code}.`, fitOf(alt, p)) };
    return say(`Swapped ${old.code} for ${alt.code} ${alt.title.toLowerCase()}, a ${level(alt.code)}-level class.`,
      { ...plan, semesters: plan.semesters.map((t) => ({ ...t, items: t.items.map((i) => i.code === old.code ? swapped : i) })) });
  }

  const heft = (t: Plan["semesters"][number]) => creditsOf(t.items) + t.items.reduce((a, i) => a + Math.max(level(i.code) - 200, 0) / 100, 0);
  if (/\b(hardest|toughest|heaviest|busiest|easiest|lightest)\b/i.test(m)) {
    const ranked = [...plan.semesters].filter((t) => t.items.length).sort((a, b) => heft(b) - heft(a));
    const easy = /\b(easiest|lightest)\b/i.test(m);
    const t = easy ? ranked.at(-1) : ranked[0];
    if (!t) return say("There are no classes in this plan yet.");
    const upper = t.items.filter((i) => level(i.code) >= 300).length;
    return say(`${t.term} looks ${easy ? "lightest" : "hardest"}: ${creditsOf(t.items)} credits${upper ? ` with ${upper} upper-level ${upper === 1 ? "class" : "classes"}` : ""} (${t.items.map((i) => i.code).join(", ")}). ${easy ? `Say "make ${t.term} heavier" to add a class.` : `Say "make ${t.term} lighter" to take one out.`}`);
  }
  if (/\b(first|start with|begin with|next semester|right now|this semester|register for)\b/i.test(m) && !/\b(add|move|drop)\b/i.test(m)) {
    const t = plan.semesters.find((x) => x.items.length);
    return say(t ? `Start with ${t.term}:\n${t.items.map((i) => `${i.code} ${i.name.toLowerCase()} (${i.credits} cr)`).join("\n")}\n${t.items[0]?.deadline ?? ""}` : "There are no classes in this plan yet.");
  }
  if (/\b(too hard|too difficult|realistic|manageable|doable|workload|lot of work|is this (plan )?(ok|good|hard))\b/i.test(m)) {
    const target = loadOf(p);
    const over = plan.semesters.filter((t) => creditsOf(t.items) > target);
    const upper = all.filter((i) => level(i.code) >= 300).length;
    return say(`${over.length ? `${over.map((t) => `${t.term} (${creditsOf(t.items)} cr)`).join(", ")} ${over.length === 1 ? "is" : "are"} above your ${target}-credit target. ` : `Every semester is at or under your ${target}-credit target. `}${upper} of ${all.length} classes are 300-level or higher. Say "make it lighter" or "swap in an easier class" to ease it.`);
  }
  if (/\b(internships?|jobs? fair|career fair|study abroad|research position|professor|rate ?my|scholarship)/i.test(m)) {
    return say(`${NOT_LISTED} IU's career services and your advisor can help with that. I can add classes that build toward it: try "what should I take to become a UX designer?"`);
  }
  if (/\b(minor|double major|second major|switch(ing)? major|change (my )?major)\b/i.test(m)) {
    return say(p.minor
      ? `Your plan already includes classes for your ${p.minor} minor. To change your major or minor, edit Your answers and build a new roadmap; ask your advisor which courses the program requires.`
      : "Your plan doesn't include a minor. Add one in Your answers and build a new roadmap, and ask your advisor which courses it requires.");
  }

  if (/\b(lighter|lighten|less|fewer|too (much|many|heavy)|easier (load|semester|schedule)|overloaded)\b/i.test(m)) {
    const target = plan.semesters.filter((t) => !term || t.term === term);
    const dropped: string[] = [];
    const semesters = plan.semesters.map((t) => {
      if (!target.includes(t)) return t;
      const last = [...t.items].reverse().find((i) => i.origin === "suggested");
      if (!last || t.items.length < 3) return t;
      dropped.push(`${last.code} from ${t.term}`);
      return { ...t, items: t.items.filter((i) => i !== last) };
    });
    return dropped.length ? say(`Took out ${dropped.join(", ")}.`, { ...plan, semesters })
      : say("Those semesters are already light, or every class left is one your counselor named.");
  }

  const taken = creditsEarned(p, cat);
  const planned = creditsOf(all);
  if (/\b(graduat|on track|finish|early)/i.test(m)) {
    const left = DEGREE_CREDITS - taken - planned;
    return say(left > 0
      ? `You have ${taken} credits so far (IU classes plus credit you brought) and ${planned} planned, so ${left} more are needed for ${DEGREE_CREDITS}. Graduating early would mean heavier semesters or summer classes. Check with your advisor, since your degree also has required courses.`
      : `Your taken and planned classes reach ${taken + planned} credits, at least the ${DEGREE_CREDITS} IU needs. Ask your advisor whether your degree requirements are met too.`);
  }
  if (/\bgen ?eds?\b|\brequirement|\bareas?\b/i.test(m)) {
    const have = new Set([...all.flatMap((i) => i.gened), ...genedCovered(p, cat)]);
    const missing = GENED_AREAS.filter((a) => !have.has(a));
    return say(missing.length ? `Not covered yet: ${missing.join(", ")}. Ask "add an ${missing[0]} class" to add one.` : "Your taken and planned classes touch every GenEd area. Check the exact counts with your advisor.");
  }
  if (/\b(credits?|hours|load)\b/i.test(m)) {
    return say(`${plan.semesters.map((t) => `${t.term}: ${creditsOf(t.items)} credits`).join("\n")}\nTotal: ${taken} taken + ${planned} planned.`);
  }

  const career = /\b(?:become|(?:to|wanna) be) an? ([a-z ]{3,40})|\bcareer (?:in|as) ([a-z ]{3,40})|\b(?:job|work) (?:as|in) an? ?([a-z ]{3,40})/i.exec(m);
  if (career && !/\badd\b/i.test(m)) {
    const goal = (career[1] ?? career[2] ?? career[3] ?? "").replace(/\b(what|which|should|classes?|courses?|take|do|i|need)\b.*$/i, "").trim();
    ctx.scores = await rank(goal);
    const picks: Course[] = [];
    for (let i = 0; i < 3; i++) {
      const c = best(ctx, eligible(ctx, maxLevelFor(p, 2, []), 5));
      if (!c) break;
      picks.push(c);
      ctx.inPlan.add(norm(c.code));
    }
    if (!picks.length) return say(`I couldn't find classes for "${goal}" that you haven't taken or planned. Try other words.`);
    return say(`For ${goal}, these classes fit and aren't in your plan yet:\n${picks.map((c) => `${c.code} ${c.title.toLowerCase()} (${c.credits} cr)`).join("\n")}\nSay "add the first one" or "add ${picks[0]?.code}" to put one in. Ask your advisor which ones your degree counts.`);
  }

  const pick = (known && !codes.includes(known.code) ? known.code : undefined) ?? (/\badd|put|take\b/i.test(m) ? lastSuggested(m, r.history) : undefined);
  const exact = pick ? cat.byCode.get(norm(pick))?.[0] : undefined;
  if (exact && /\b(add|put|take|include|want)\b/i.test(m)) {
    if (ctx.taken.has(norm(exact.code))) return say(`You've already taken ${exact.code}.`);
    const into = term ?? [...plan.semesters].sort((a, b) => creditsOf(a.items) - creditsOf(b.items))[0]?.term ?? planTerms(p, now)[0] ?? "";
    if (afterGrad(into, p)) return say(GRAD_LIMIT(into, p));
    const item = itemOf(exact, "suggested", into, "You asked for this class.", fitOf(exact, p));
    const has = plan.semesters.some((t) => t.term === into);
    const semesters = has ? plan.semesters.map((t) => t.term === into ? { ...t, items: [...t.items, item] } : t) : [...plan.semesters, { term: into, items: [item] }];
    return say(`Added ${exact.code} ${exact.title.toLowerCase()} (${exact.credits} cr) to ${into}.`, sortTerms({ ...plan, semesters }));
  }

  const heavier = /\b(heavier|busier|harder|fill|more classes|another class)\b/i.test(m);
  if (heavier || /\b(add|want|need|interested|something|more|class (on|about|in|for)|course (on|about|in|for))\b/i.test(m)) {
    const forInterests = heavier || /my interests?/i.test(m);
    const area = GENED_AREAS.find((a) => m.toLowerCase().includes(a.toLowerCase()));
    const topic = forInterests ? queryOf(p, "interests", "") : m.replace(/\b(add|want|need|please|can you|could you|i'd like|interested in|something|about|more)\b/gi, " ");
    if (!area && !words(topic).length) return say(`What should the class be about? ${HELP}`);
    ctx.scores = await rank(topic);
    const into = term ?? [...plan.semesters].sort((a, b) => creditsOf(a.items) - creditsOf(b.items))[0]?.term ?? planTerms(p, now)[0] ?? "";
    if (afterGrad(into, p)) return say(GRAD_LIMIT(into, p));
    const c = best(ctx, (x) => (!area || genedOf(x).includes(area)) && eligible(ctx, maxLevelFor(p, 2, []), 5)(x));
    if (!c) return say("I couldn't find a matching class you haven't taken. Try other words.");
    const item = itemOf(c, "suggested", into, area ? `Covers ${area}, which you asked for.` : `You asked for ${words(topic).slice(0, 4).join(" ")}.`, fitOf(c, p));
    const has = plan.semesters.some((t) => t.term === into);
    const semesters = has ? plan.semesters.map((t) => t.term === into ? { ...t, items: [...t.items, item] } : t) : [...plan.semesters, { term: into, items: [item] }];
    return say(`Added ${c.code} ${c.title.toLowerCase()} (${c.credits} cr) to ${into}.`, sortTerms({ ...plan, semesters }));
  }

  return say(`I didn't catch that. ${HELP}`);
}

// ---- Course map ----

// The best classes for a query (a picked class's text, or everything picked so far) that aren't excluded.
export async function suggestClasses(query: string, p: Profile, rank: Ranker, exclude: Set<string>, n: number, cat: Catalog = defaultCatalog): Promise<Course[]> {
  const ctx: Ctx = { cat, p, scores: await rank(query), taken: new Set(p.taken.map(norm)), inPlan: new Set([...exclude].map(norm)) };
  const out: Course[] = [];
  for (let i = 0; i < n; i++) {
    const c = best(ctx, eligible(ctx, 499, 5));
    if (!c) break;
    out.push(c);
    ctx.inPlan.add(norm(c.code));
  }
  return out;
}

export const relatedClasses = (code: string, p: Profile, rank: Ranker, exclude: Set<string>, n: number, cat: Catalog = defaultCatalog): Promise<Course[]> => {
  const c = cat.byCode.get(norm(code))?.[0];
  return c ? suggestClasses(courseText(c), p, rank, new Set([...exclude, code]), n, cat) : Promise.resolve([]);
};

// A roadmap made of only the picked classes. Classes already in the plan keep their semester;
// new ones go to the lightest semester through graduation.
export function planFromPicks(picks: string[], base: { plan: Plan; detected: Detected[]; mode: Mode }, p: Profile, now: Date, cat: Catalog = defaultCatalog): Plan {
  const terms = [...new Set([...base.plan.semesters.map((t) => t.term), ...planTerms(p, now)])].sort((a, b) => ORDER(a) - ORDER(b));
  const semesters = terms.map((term) => ({ term, items: [] as PlanItem[] }));
  const inPlan = new Map(base.plan.semesters.flatMap((t) => t.items.map((i) => [i.code, { term: t.term, item: i }] as const)));
  const fresh: Course[] = [];
  for (const code of picks) {
    const had = inPlan.get(code);
    const c = cat.byCode.get(norm(code))?.[0];
    if (had) semesters.find((t) => t.term === had.term)?.items.push(had.item);
    else if (c) fresh.push(c);
  }
  for (const c of fresh) {
    const term = [...semesters].filter((t) => !t.term.startsWith("Summer")).sort((a, b) => creditsOf(a.items) - creditsOf(b.items) || ORDER(a.term) - ORDER(b.term))[0];
    term?.items.push(itemOf(c, "suggested", term.term, "You picked this on your course map.", fitOf(c, p)));
  }
  const plan: Plan = {
    profile_summary: `Your own roadmap: ${picks.length} ${picks.length === 1 ? "class" : "classes"} you picked on your course map, through ${terms.at(-1) ?? p.gradTerm}.`,
    suggestions: base.plan.suggestions, semesters, ask_advisor: base.plan.ask_advisor, clubs: base.plan.clubs,
  };
  return checkPlan(cat, plan, base.detected, base.mode, p.taken);
}
