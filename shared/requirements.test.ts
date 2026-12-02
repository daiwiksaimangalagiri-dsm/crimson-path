import { describe, expect, it } from "vitest";
import { catalog } from "./catalog.ts";
import { candidates, matchProgram, normName, statusOf, type Program } from "./requirements.ts";

const program: Program = {
  id: "TEST", name: "Major in Informatics (Bachelor of Science)", type: "major", degree: "Bachelor of Science", track: "", school: "Luddy School of Informatics, Computing, and Engineering",
  url: "https://example.edu", credits: 30, checked: true, notes: [],
  groups: [
    { title: "Core", need: { kind: "all" }, courses: ["INFO-I 101", "INFO-I 201"], ranges: [], missing: [], text: "" },
    { title: "Sociotechnical", need: { kind: "courses", n: 1 }, courses: ["INFO-I 202", "INFO-I 222"], ranges: [], missing: ["INFO-I 224"], text: "" },
    { title: "Upper electives", need: { kind: "credits", n: 6 }, courses: [], ranges: ["INFO-I 300-399"], missing: [], text: "" },
    { title: "Capstone", need: { kind: "text" }, courses: [], ranges: [], missing: [], text: "A capstone approved by your advisor." },
  ],
};

describe("requirements", () => {
  it("normalizes bulletin and quiz names the same way", () => {
    expect(normName("Major in Economics (Bachelor of Arts)")).toBe("economics");
    expect(normName("Cybersecurity & Global Policy")).toBe(normName("Cybersecurity and Global Policy"));
    expect(normName("Minor in Anthropology")).toBe("anthropology");
  });

  it("matches a quiz program by name, type and degree, or by override", () => {
    const ba = { ...program, id: "BA", name: "Major in Informatics (Bachelor of Arts)", degree: "Bachelor of Arts" };
    expect(matchProgram([ba, program], "Informatics", "major", ["Bachelor of Science"])?.id).toBe("TEST");
    expect(matchProgram([ba, program], "Informatics", "minor", [])).toBeUndefined();
    expect(matchProgram([program], "Info Science", "major", [], { "Info Science": "TEST" })?.id).toBe("TEST");
    const empty = { ...program, id: "EMPTY", groups: [program.groups[3]].filter((g) => g !== undefined) }; // only a written requirement
    expect(matchProgram([empty, program], "Informatics", "major", [])?.id).toBe("TEST");
  });

  it("expands ranges to catalog courses", () => {
    const g = program.groups[2];
    expect(g).toBeDefined();
    const cs = g ? candidates(g, catalog) : [];
    expect(cs.length).toBeGreaterThan(3);
    expect(cs.every((c) => /^INFO-I 3\d\d$/.test(c.code))).toBe(true);
  });

  it("reports met, planned and open, each course counting once", () => {
    const s = statusOf(program, ["INFO-I 101", "INFO-I 202"], [{ code: "INFO-I 201", term: "Spring 2027" }, { code: "INFO-I 300", term: "Fall 2027" }], catalog);
    expect(s.map((g) => g.state)).toEqual(["planned", "met", "open", "advisor"]);
    expect(s[0]?.terms).toEqual(["Spring 2027"]);
    expect(s[2]?.left).toBe(3); // 6 credit hours needed, INFO-I 300 is 3
  });
});
