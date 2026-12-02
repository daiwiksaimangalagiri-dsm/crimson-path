import { describe, expect, it } from "vitest";
import { catalog, firstNum, genedOf, level } from "./catalog.ts";
import { keywordRanker } from "./match.ts";
import { buildRoadmap, fitToGrad, loadOf, planFromPicks, relatedClasses, replyToChat } from "./rules.ts";
import type { Plan, Profile } from "./schemas.ts";
import reqFile from "../web/public/requirements.json" with { type: "json" };
import { RequirementsSchema, type Program } from "./requirements.ts";
import clubsFile from "../web/public/clubs.json" with { type: "json" };
import { clubKeywordRanker, ClubsFileSchema } from "./clubs.ts";

const now = new Date("2026-11-28T12:00:00");
const rank = keywordRanker(catalog);
const profile: Profile = {
  year: "Sophomore", school: "Luddy School of Informatics, Computing, and Engineering", major: "Informatics", minor: "Business",
  gradTerm: "Spring 2029", summer: ["Internship or job"], interests: ["UX & design", "Data & analytics"], goal: "A full-time job",
  credits: "14–15 (typical)", learn: ["Hands-on projects"], priorCredits: "None", genedDone: [], language: "Spanish", avoid: [], honors: "No", time: "5–10", taken: ["INFO-I 101", "ENG-W 131"], takenOther: [],
};
const NOTES = `Career coach meeting
- Take INFO-I 201 next semester.
- Take CSCI-C 200 and INFO-I 101 again if needed.
- Coach mentioned BUS-M 999 for later.
- Join a UX club and look for a summer internship.
- Look into a statistics class for next fall.`;
const items = (plan: Plan) => plan.semesters.flatMap((t) => t.items);

describe("free planner", () => {
  it("builds a checked plan from counselor notes", async () => {
    const { plan, detected } = await buildRoadmap({ mode: "notes", text: NOTES, profile }, rank, now);
    const terms = plan.semesters.map((t) => t.term);
    expect(terms[0]).toBe("Spring 2027");
    expect(terms.at(-1)).toBe("Spring 2029");
    expect(terms.some((t) => t.startsWith("Summer"))).toBe(false); // no summer classes picked
    expect(plan.semesters[0]?.items.slice(0, 2).map((i) => [i.code, i.origin])).toEqual([["INFO-I 201", "counselor"], ["CSCI-C 200", "counselor"]]);
    const codes = items(plan).map((i) => i.code);
    expect(codes).not.toContain("INFO-I 101"); // taken
    expect(plan.ask_advisor.some((a) => a.need.startsWith("INFO-I 101") && /already taken/.test(a.why))).toBe(true);
    // The taken class didn't use up Spring 2027's room.
    expect(plan.semesters[0]?.items.reduce((a, i) => a + firstNum(i.credits), 0)).toBeGreaterThanOrEqual(12);
    expect(new Set(codes).size).toBe(codes.length); // no duplicates
    expect(plan.ask_advisor.map((a) => a.need).join(" ")).toMatch(/INFO-I 101.*|BUS-M 999/);
    expect(plan.ask_advisor.some((a) => a.need.includes("BUS-M 999"))).toBe(true);
    expect(plan.ask_advisor.some((a) => /UX club/.test(a.need))).toBe(true);
    expect(detected.find((d) => d.mentioned === "BUS-M 999")?.status).toBe("not_in_catalog");
    for (const t of plan.semesters) expect(t.items.reduce((a, i) => a + firstNum(i.credits), 0)).toBeLessThanOrEqual(loadOf(profile));
    // Sophomore: no 300-level suggestions before junior year (Fall 2027)
    expect(plan.semesters[0]?.items.filter((i) => i.origin === "suggested").every((i) => level(i.code) < 300)).toBe(true);
    // Fills GenEd gaps and picks major and minor classes
    // Every GenEd area fits before graduation, even with only 5 semesters for 7 areas.
    const takenAreas = profile.taken.flatMap((c) => genedOf(catalog.byCode.get(c)?.[0] ?? { attributes: "" }));
    expect(new Set([...items(plan).flatMap((i) => i.gened), ...takenAreas]).size).toBe(7);
    expect(codes.some((c) => c.startsWith("INFO-I"))).toBe(true);
    expect(items(plan).some((i) => /Business minor/.test(i.reason))).toBe(true);
  });

  it("follows interests and keeps what the student asked to minimize out of suggestions", async () => {
    const p: Profile = { ...profile, avoid: ["Heavy math", "Lots of coding"], summer: ["Take summer classes"] };
    const { plan } = await buildRoadmap({ mode: "interests", text: "photography and sports marketing", profile: p }, rank, now);
    expect(plan.semesters.some((t) => t.term === "Summer 2027")).toBe(true);
    expect(items(plan).every((i) => i.origin === "suggested")).toBe(true);
    expect(items(plan).some((i) => /photograph|sport/i.test(i.name))).toBe(true);
    // GenEd areas the student still needs are exempt; everything else skips math- and coding-heavy titles.
    expect(items(plan).filter((i) => !i.reason.startsWith("Covers")).some((i) => /calculus|programming/i.test(i.name))).toBe(false);
  });

  it("plans the major's required classes first, honoring choose-one and classes taken", async () => {
    const reqs = RequirementsSchema.parse(reqFile);
    const info = reqs.programs.find((x) => x.id === "LUDDY-INFO");
    expect(info).toBeDefined();
    const p = { ...profile, minor: undefined, taken: [] };
    const { plan } = await buildRoadmap({ mode: "interests", text: "I like design and games", profile: p }, rank, now, catalog, { major: info });
    const codes = items(plan).map((i) => i.code);
    for (const c of ["INFO-I 101", "INFO-I 201", "INFO-I 210", "INFO-I 211"]) expect(codes).toContain(c);
    expect(codes.filter((c) => ["INFO-I 202", "INFO-I 222", "INFO-I 224"].includes(c))).toHaveLength(1); // one of, not all
    // Within a semester, required classes come before interest classes.
    for (const t of plan.semesters) {
      const kinds = t.items.filter((i) => i.origin === "suggested").map((i) => /^Required for your/.test(i.reason));
      expect(kinds.indexOf(false) === -1 || kinds.lastIndexOf(true) < kinds.indexOf(false)).toBe(true);
    }
    // Already taken: INFO-I 101 isn't planned again.
    const again = await buildRoadmap({ mode: "interests", text: "design", profile: { ...p, taken: ["INFO-I 101"] } }, rank, now, catalog, { major: info });
    expect(items(again.plan).map((i) => i.code)).not.toContain("INFO-I 101");
    // Too little time: a senior graduating next term gets what fits, and the rest under Ask your advisor.
    const rush = await buildRoadmap({ mode: "interests", text: "design", profile: { ...p, year: "Senior", gradTerm: "Spring 2027" } }, rank, now, catalog, { major: info });
    expect(rush.plan.semesters).toHaveLength(1);
    expect(rush.plan.ask_advisor.some((a) => /didn't fit before graduation/.test(a.why))).toBe(true);
    // A class reported as not fitting is never also in the plan (it can be planned earlier as an interest class).
    const kelley = reqs.programs.find((x) => x.id === "KELLEY-MGMTBSB");
    for (const r of [rush, await buildRoadmap({ mode: "interests", text: "leadership teams organizations", profile: { ...p, major: "Management", year: "Freshman", gradTerm: "Spring 2030" } }, rank, now, catalog, { major: kelley })]) {
      const planned = new Set(items(r.plan).map((i) => i.code));
      const notFit = r.plan.ask_advisor.filter((a) => /didn't fit/.test(a.why)).flatMap((a) => a.need.match(/[A-Z]{2,5}-[A-Z] \d{3}/g) ?? []);
      expect(notFit.filter((c) => planned.has(c))).toEqual([]);
    }
    // Written requirements go to Ask your advisor.
    expect(plan.ask_advisor.some((a) => /minor, certificate, or additional degree/i.test(`${a.need} ${a.why}`))).toBe(true);
  });

  it("suggests clubs: the counselor's first, two then one a semester, and handles them in chat", async () => {
    const list = ClubsFileSchema.parse(clubsFile).clubs;
    const clubs = { clubs: list, rank: clubKeywordRanker(list) };
    const { plan, detected } = await buildRoadmap({ mode: "notes", text: NOTES, profile }, rank, now, catalog, {}, clubs);
    const terms = plan.semesters.map((t) => t.term);
    expect(plan.clubs.filter((c) => c.term === terms[0])).toHaveLength(2);
    for (const t of terms.slice(1)) expect(plan.clubs.filter((c) => c.term === t)).toHaveLength(1);
    expect(new Set(plan.clubs.map((c) => c.id)).size).toBe(plan.clubs.length);
    const first = plan.clubs[0];
    expect(first?.origin).toBe("counselor");
    expect(first?.why).toMatch(/counselor/i);
    expect(plan.ask_advisor.some((a) => /UX club/.test(a.need))).toBe(false); // the club line is handled
    expect(plan.ask_advisor.some((a) => /internship/.test(a.need))).toBe(true); // internships still go to the advisor

    const hobby = await buildRoadmap({ mode: "interests", text: "I love photography and taking pictures", profile }, rank, now, catalog, {}, clubs);
    expect(hobby.plan.clubs.some((c) => /photo/i.test(c.name))).toBe(true);

    const ask = (message: string, pl: Plan = plan) => replyToChat({ message, profile, mode: "notes", text: NOTES, detected, plan: pl, history: [] }, rank, now, catalog, clubs);
    const added = await ask("add a club for photography in fall 2027");
    const photo = added.plan?.clubs.find((c) => /photo/i.test(c.name) && c.term === "Fall 2027");
    expect(photo).toBeDefined();
    const dropped = await ask(`drop ${photo?.name ?? ""}`, added.plan ?? plan);
    expect(dropped.plan?.clubs.some((c) => c.id === photo?.id)).toBe(false);
    expect((await ask("what clubs are in my plan?")).reply).toContain(first?.name ?? "?");
    expect((await ask("where can I find an internship?")).reply).toMatch(/career services/);
    // Asking about a club describes it without adding it; a general question suggests clubs without changing the plan.
    const about = await ask("tell me about PhotoFocus Photography Club");
    expect(about.plan).toBeNull();
    expect(about.reply).toMatch(/^PhotoFocus Photography Club: .*beinvolved\.indiana\.edu/s);
    const which = await ask("which clubs should I join?");
    expect(which.plan).toBeNull();
    expect(which.reply).toMatch(/Say "add /);
    const withPhoto = await ask("add PhotoFocus Photography Club");
    expect(withPhoto.plan?.clubs.some((c) => c.name === "PhotoFocus Photography Club")).toBe(true);
    const twice = await ask("add PhotoFocus Photography Club", withPhoto.plan ?? plan);
    expect(twice.plan).toBeNull();
    expect(twice.reply).toMatch(/already in your clubs/);
  });

  it("keeps clubs within graduation and through the course map", async () => {
    const list = ClubsFileSchema.parse(clubsFile).clubs;
    const { plan, detected } = await buildRoadmap({ mode: "notes", text: NOTES, profile }, rank, now, catalog, {}, { clubs: list, rank: clubKeywordRanker(list) });
    const short = fitToGrad(plan, { ...profile, gradTerm: "Spring 2028" });
    expect(short.clubs.every((c) => ["Spring 2027", "Fall 2027", "Spring 2028"].includes(c.term))).toBe(true);
    expect(short.clubs).toHaveLength(plan.clubs.length);
    const picked = planFromPicks(items(plan).slice(0, 3).map((i) => i.code), { plan, detected, mode: "notes" }, profile, now);
    expect(picked.clubs).toEqual(plan.clubs);
  });

  it("leaves room for every GenEd area when the major and minor have requirements", async () => {
    const reqs = RequirementsSchema.parse(reqFile);
    const p = { ...profile, taken: ["INFO-I 101"] }; // no English Composition yet
    const { plan } = await buildRoadmap({ mode: "notes", text: NOTES, profile: p }, rank, now, catalog,
      { major: reqs.programs.find((x) => x.id === "LUDDY-INFO"), minor: reqs.programs.find((x) => x.id === "KELLEY-BUSUGMIN") });
    const takenAreas = p.taken.flatMap((c) => genedOf(catalog.byCode.get(c)?.[0] ?? { attributes: "" }));
    expect(new Set([...items(plan).flatMap((i) => i.gened), ...takenAreas]).size).toBe(7);
  });

  it("adds department major classes only when the major has no collected requirements", async () => {
    const reqs = RequirementsSchema.parse(reqFile);
    const info = reqs.programs.find((x) => x.id === "LUDDY-INFO");
    const noMinor = { ...profile, minor: undefined };
    const withReqs = await buildRoadmap({ mode: "notes", text: NOTES, profile: noMinor }, rank, now, catalog, { major: info });
    expect(items(withReqs.plan).some((i) => /^Builds your Informatics major/.test(i.reason))).toBe(false);
    const minorOnly = await buildRoadmap({ mode: "notes", text: NOTES, profile }, rank, now, catalog, { minor: reqs.programs.find((x) => x.id === "KELLEY-BUSUGMIN") });
    expect(items(minorOnly.plan).filter((i) => /^Builds your Informatics major/.test(i.reason)).length).toBeGreaterThanOrEqual(4);
  });

  it("keeps department picks for majors without collected requirements", async () => {
    const none: Program | undefined = undefined;
    const { plan } = await buildRoadmap({ mode: "notes", text: NOTES, profile }, rank, now, catalog, { major: none });
    expect(items(plan).some((i) => /Builds your Informatics major/.test(i.reason))).toBe(true);
  });

  it("answers and changes the plan from chat phrases", async () => {
    const { plan, detected } = await buildRoadmap({ mode: "notes", text: NOTES, profile }, rank, now);
    const ask = (message: string, p: Plan = plan) => replyToChat({ message, profile, mode: "notes", text: NOTES, detected, plan: p, history: [] }, rank, now);

    const moved = await ask("move CSCI-C 200 to fall 2027");
    expect(moved.plan?.semesters.find((t) => t.term === "Fall 2027")?.items.some((i) => i.code === "CSCI-C 200")).toBe(true);
    expect(moved.plan?.semesters.find((t) => t.term === "Spring 2027")?.items.some((i) => i.code === "CSCI-C 200")).toBe(false);

    expect(items((await ask("drop CSCI-C 200")).plan ?? plan).some((i) => i.code === "CSCI-C 200")).toBe(false);

    const added = await ask("add a photography class in spring 2028");
    expect(added.plan?.semesters.find((t) => t.term === "Spring 2028")?.items.some((i) => /photograph/i.test(i.name))).toBe(true);

    const lighter = await ask("Make it lighter");
    expect(items(lighter.plan ?? plan).length).toBeLessThan(items(plan).length);

    const easier = await ask("Swap in an easier class");
    expect(easier.reply).toMatch(/Swapped|couldn't find/);

    const area = await ask("add an A&H class");
    expect(items(area.plan ?? plan).length).toBe(items(plan).length + 1);
    expect(items(area.plan ?? plan).filter((i) => genedOf({ attributes: i.gened.join(", ") }).includes("A&H")).length).toBeGreaterThan(0);

    expect((await ask("Why these classes?")).reply).toContain("INFO-I 201: Your counselor named this class.");
    expect((await ask("can I graduate early?")).reply).toMatch(/credits so far/);
    expect((await ask("which gen ed areas are left?")).reply).toMatch(/Not covered|every GenEd area/);
    const lost = await ask("tell me a joke");
    expect(lost.plan).toBeNull();
    expect(lost.reply).toMatch(/didn't catch that/);
  });

  it("adapts chat to questions, follow-ups and career goals", async () => {
    const { plan, detected } = await buildRoadmap({ mode: "notes", text: NOTES, profile }, rank, now);
    const ask = (message: string, history: { role: "user" | "ai"; text: string }[] = []) => replyToChat({ message, profile, mode: "notes", text: NOTES, detected, plan, history }, rank, now);

    expect((await ask("hi")).reply).toMatch(/^Hi!/);
    expect((await ask("what is STAT-S 303?")).reply).toMatch(/^STAT-S 303 .*: 3 credits/);
    expect((await ask("what's my hardest semester?")).reply).toMatch(/looks hardest: \d+ credits/);
    expect((await ask("what should I take first?")).reply).toMatch(/^Start with Spring 2027:/);
    expect((await ask("is this plan too hard?")).reply).toMatch(/credit target/);
    expect((await ask("where can I find an internship?")).reply).toMatch(/career services/);
    expect((await ask("can I add a second major?")).reply).toMatch(/Your answers/);

    const career = await ask("what should I take to become a data analyst?");
    expect(career.plan).toBeNull();
    const second = /\n[^\n]+\n([A-Z]+-[A-Z] \d{3})/.exec(career.reply)?.[1];
    expect(second).toBeTruthy();
    const added = await ask("add the second one", [{ role: "ai", text: career.reply }]);
    expect(items(added.plan ?? plan).some((i) => i.code === second)).toBe(true);

    expect(items((await ask("add STAT-S 303 in fall 2027")).plan ?? plan).some((i) => i.code === "STAT-S 303")).toBe(true);
    const heavier = await ask("make fall 2027 heavier");
    expect(heavier.plan?.semesters.find((t) => t.term === "Fall 2027")?.items.length).toBeGreaterThan(plan.semesters.find((t) => t.term === "Fall 2027")?.items.length ?? 0);
  });

  it("keeps every class on or before the graduation term", async () => {
    const p = { ...profile, gradTerm: "Spring 2028" };
    const { plan, detected } = await buildRoadmap({ mode: "notes", text: NOTES, profile: p }, rank, now);
    expect(plan.semesters.map((t) => t.term)).toEqual(["Spring 2027", "Fall 2027", "Spring 2028"]);
    const ask = (message: string) => replyToChat({ message, profile: p, mode: "notes", text: NOTES, detected, plan, history: [] }, rank, now);
    for (const m of ["add a photography class in fall 2029", "move CSCI-C 200 to spring 2030"]) {
      const r = await ask(m);
      expect(r.plan).toBeNull();
      expect(r.reply).toMatch(/after you graduate in Spring 2028/);
    }
    // A roadmap built for Spring 2029 shrinks to Spring 2028 without losing a class.
    const long = (await buildRoadmap({ mode: "notes", text: NOTES, profile }, rank, now)).plan;
    const fit = fitToGrad(long, p);
    expect(fit.semesters.at(-1)?.term).toBe("Spring 2028");
    expect(items(fit).length).toBe(items(long).length);
    const loads = fit.semesters.map((t) => t.items.reduce((n, i) => n + firstNum(i.credits), 0));
    expect(Math.max(...loads) - Math.min(...loads)).toBeLessThanOrEqual(5); // spread out, not piled into the last semester
    expect(fitToGrad(fit, p)).toBe(fit);
  });

  it("grows related classes and turns picks into a roadmap", async () => {
    const built = await buildRoadmap({ mode: "notes", text: NOTES, profile }, rank, now);
    const related = await relatedClasses("SOAD-S 290", profile, rank, new Set(["SOAD-N 198"]), 3);
    expect(related).toHaveLength(3);
    expect(related.map((c) => c.code)).not.toContain("SOAD-N 198");
    expect(related.map((c) => c.code)).not.toContain("SOAD-S 290");

    const picks = ["INFO-I 201", ...related.map((c) => c.code)];
    const plan = planFromPicks(picks, { ...built, mode: "notes" }, profile, now);
    expect(items(plan).map((i) => i.code).sort()).toEqual([...picks].sort());
    expect(plan.semesters.find((t) => t.term === "Spring 2027")?.items.some((i) => i.code === "INFO-I 201" && i.origin === "counselor")).toBe(true);
    expect(items(plan).filter((i) => i.reason === "You picked this on your course map.")).toHaveLength(3);
  });

  it("uses prior credit, finished GenEds, the chosen language, honors and the goal", async () => {
    const base = await buildRoadmap({ mode: "interests", text: "user research", profile: { ...profile, year: "Freshman", gradTerm: "Spring 2030" } }, rank, now);
    // A freshman graduating Spring 2030 would plan past 120 credits without the credit they bring.
    const p: Profile = { ...profile, year: "Freshman", gradTerm: "Spring 2030", priorCredits: "30 or more", genedDone: ["A&H", "S&H"], language: "French", honors: "Yes", goal: "Med, dental or health school" };
    const { plan } = await buildRoadmap({ mode: "interests", text: "user research", profile: p }, rank, now);
    const credits = (pl: Plan) => items(pl).reduce((a, i) => a + firstNum(i.credits), 0);
    expect(credits(plan)).toBeLessThanOrEqual(120 - 30 - 4); // 30 brought in, INFO-I 101 taken
    expect(credits(plan)).toBeLessThan(credits(base.plan));
    expect(items(plan).some((i) => i.reason === "Covers A&H, a GenEd area you haven't covered yet.")).toBe(false);
    expect(items(plan).some((i) => /FRENCH/.test(i.name) && /French/.test(i.reason))).toBe(true);
    expect(items(plan).some((i) => /med, dental or health school applications/.test(i.reason))).toBe(true);

    const none = await buildRoadmap({ mode: "interests", text: "user research", profile: { ...profile, language: "No language classes" } }, rank, now);
    expect(items(none.plan).some((i) => i.gened.includes("World Languages") && i.reason.startsWith("Covers"))).toBe(false);
  });
});
