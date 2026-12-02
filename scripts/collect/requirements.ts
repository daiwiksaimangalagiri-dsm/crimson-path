// Collects 2026–27 IU Bloomington degree requirements into shared/data/requirements.json.
// Run: node scripts/collect/requirements.ts   (add --refresh to download pages again instead of using the cache)
// Sources (public, no login):
//   College of Arts and Sciences program pages   bulletin.college.indiana.edu/programs/4268/<code>/
//   Luddy                                         bulletins.iu.edu/iub/sice/2026-2027/undergraduate/degree-programs/
//   Kelley                                        bulletin.kelley.iu.edu/Undergrad/Degree?year=2026-2027
//   Education, Music, O'Neill, Public Health PDFs bulletins.iu.edu/.../2026-2027/<school>-pdf.pdf
// PDFs are read with macOS PDFKit (scripts/collect/pdftext.swift), so this script runs on a Mac.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const UA = { "user-agent": "CrimsonPath prototype data collector" };
const CACHE = "scripts/collect/raw/bulletins";
const REFRESH = process.argv.includes("--refresh");

// Downloads a page once and keeps it, so parsing can be rerun without hitting the bulletins again.
export async function get(url: string, binary = false): Promise<string> {
  mkdirSync(CACHE, { recursive: true });
  const file = `${CACHE}/${createHash("sha256").update(url).digest("hex").slice(0, 16)}${binary ? ".pdf" : ".html"}`;
  if (!REFRESH && existsSync(file)) return binary ? file : readFileSync(file, "utf8");
  await new Promise((r) => setTimeout(r, 300)); // one request at a time, gently
  const res = await fetch(url, { headers: UA });
  if (!res.ok) throw new Error(`GET ${url} failed with ${res.status}`);
  const body = Buffer.from(await res.arrayBuffer());
  writeFileSync(file, body);
  return binary ? file : body.toString("utf8");
}

// Text of a PDF, one string, through macOS PDFKit (compiled once into the cache folder).
export function pdfText(file: string): string {
  const bin = `${CACHE}/pdftext`;
  if (!existsSync(bin)) execFileSync("swiftc", ["-O", "scripts/collect/pdftext.swift", "-o", bin]);
  const txt = file.replace(/\.pdf$/, ".txt");
  if (!REFRESH && existsSync(txt)) return readFileSync(txt, "utf8");
  const out = execFileSync(bin, [file], { maxBuffer: 64 * 1024 * 1024 }).toString("utf8");
  writeFileSync(txt, out);
  return out;
}

// ---- Parsing shared by every source ----

import { JSDOM } from "jsdom";
import { catalog, firstNum } from "../../shared/catalog.ts";
import { normName, RequirementsSchema, type Group, type Program } from "../../shared/requirements.ts";

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15 };
const num = (s: string): number => WORDS[s.toLowerCase()] ?? Number(s);
const CODE = /\b([A-Z]{2,5})[- ]?([A-Z])[- ]?(\d{3})\b/g;
const LEVEL_TEXT = /\b([A-Z]{2,5})-([A-Z]) (\d)XX\b/g;
const RANGE_TEXT = /\b([A-Z]{2,5})(?:-([A-Z]))? (\d)\d\d\s*[–-]\s*(\d)\d\d\b/g;
// Policies (grades, residency, campus, level totals) are kept as notes, not as classes to plan.
export const POLICY = /grade|GPA|minimum (of )?[A-D][+-]?\s|residen|campus|must be (completed|taken|earned)|in the (major|minor|certificate) must|at the 300|upper[- ]division|outside of|Addenda|apply and|admi(t|ssion)|double[- ]count|pass\/fail|repeat|approved by|individualized|exception/i;
const ws = (s: string) => s.replace(/\s+/g, " ").trim();
export const log: string[] = []; // flattened options and anything a person should look at

// Course codes and ranges in a piece of text. Ranges ("Any ENG-L 300–399", "PSY 300-499") are kept as ranges.
export function codesIn(raw: string): { courses: string[]; ranges: string[]; missing: string[] } {
  // Prerequisites ("P: BUS-F 370", "(P: MATH-M 118)", "R: ...") name other courses; they aren't options.
  const text = raw.replace(/\((?:P|R|C|P\/C)\s*:[^)]*\)/g, " ").replace(/\b(?:P|R|C|P\/C|Prerequisites?|Notes?)\s*:\s.*$/gim, " ");
  const ranges = [
    ...[...text.matchAll(RANGE_TEXT)].map((m) => `${m[1]}${m[2] ? `-${m[2]}` : ""} ${m[3]}00-${m[4]}99`),
    ...[...text.matchAll(LEVEL_TEXT)].map((m) => `${m[1]}-${m[2]} ${m[3]}00-${m[3]}99`), // "MATH-M 3XX"
  ];
  const rest = text.replace(RANGE_TEXT, " ").replace(LEVEL_TEXT, " ");
  const all = [...new Set([...rest.matchAll(CODE)].map((m) => `${m[1]}-${m[2]} ${m[3]}`))];
  return { courses: all.filter((c) => catalog.byCode.has(c)), ranges: [...new Set(ranges)], missing: all.filter((c) => !catalog.byCode.has(c)) };
}

// "One (1) course", "Three courses", "6 credit hours", "At least 15 credit hours" → what the group needs.
export function needOf(text: string, listed: number): Group["need"] {
  const cr = new RegExp(`(\\d+(?:\\.\\d+)?|\\b(?:${Object.keys(WORDS).join("|")})\\b)\\s*(?:\\(\\d+\\)\\s*)?(?:additional\\s+|total\\s+)?credit(?:s\\b|\\s+hours?)`, "i").exec(text);
  if (cr?.[1] && num(cr[1]) > 0) return { kind: "credits", n: num(cr[1]) };
  const co = /\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen)\b\s*(?:\(\d+\)\s*)?(?:additional\s+|more\s+)?(?:[a-z-]+\s+){0,2}?(?:courses?|of the following|following|from|class(?:es)?)\b/i.exec(text);
  if (co?.[1]) { const n = num(co[1]); return listed && n >= listed ? { kind: "all" } : { kind: "courses", n }; }
  if (/\b(or|one of)\b/i.test(text) && listed > 1) return { kind: "courses", n: 1 };
  return { kind: "all" };
}

export function group(title: string, needText: string, body: string): Group {
  // "Additional courses as necessary to complete remaining requirements": the amount depends on the rest, so an advisor checks it.
  if (/\bas (necessary|needed)\b.*\b(complete|fulfill|reach)\b/i.test(needText)) return { title, need: { kind: "text" }, courses: [], ranges: [], missing: [], text: ws(needText).slice(0, 1000) };
  const found = codesIn(body);
  const listed = found.courses.length + found.missing.length;
  // "45 hours including the core courses, drawn from the following list" counts other groups too: an advisor checks it.
  if ((!listed && !found.ranges.length) || /\bincluding\b/i.test(needText)) return { title, need: { kind: "text" }, courses: [], ranges: [], missing: [], text: ws(`${needText} ${body}`).slice(0, 1000) };
  let need = needOf(needText, found.ranges.length ? 0 : listed);
  if (need.kind === "all" && found.ranges.length) need = { kind: "courses", n: 1 };
  return { title, need, ...found, text: "" };
}

// ---- College of Arts and Sciences ----

const COLLEGE = "https://bulletin.college.indiana.edu";

async function collegeCodes(): Promise<string[]> {
  const codes = new Set<string>();
  for (let s = 1; s < 60; s++) {
    const found = [...(await get(`${COLLEGE}/programs/?bulletin-filter-start=${s}`)).matchAll(/\/programs\/4268\/([A-Za-z0-9_-]+)\//g)].map((m) => m[1] ?? "");
    const before = codes.size;
    found.forEach((c) => codes.add(c));
    if (codes.size === before) break;
  }
  return [...codes].filter((c) => !c.endsWith("-PATH")); // pathways are advising tracks, not programs
}

const typeOf = (code: string, name: string): Program["type"] =>
  /MIN$/.test(code) || /^Minor/i.test(name) ? "minor" : /CRT|CR\d?$/.test(code) || /Certificate/i.test(name) ? "certificate" : "major";

export function parseCollege(code: string, url: string, html: string, parent?: { name: string; track: string }): Program {
  const d = new JSDOM(html).window.document;
  d.querySelectorAll(".rvt-dialog, button, svg").forEach((e) => e.remove());
  const name = parent?.name ?? ws(d.querySelector("h1")?.textContent ?? code);
  const root = d.querySelector("#tab-cred_tabs_reqs-tab_1") ?? [...d.querySelectorAll("h2")].find((h) => ws(h.textContent ?? "") === "Requirements")?.parentElement;
  if (!root) throw new Error(`${url}: no Requirements section`);
  const groups: Group[] = [];
  const notes: string[] = [];
  const own = (li: Element) => ws([...li.childNodes].filter((n) => n.nodeType === 3 || ["STRONG", "EM", "A", "SPAN", "B"].includes((n as Element).tagName)).map((n) => n.textContent).join(" "));
  const kids = (el: Element, tag: string) => [...el.children].filter((c) => c.tagName === tag);

  const item = (li: Element, prefix: string): void => {
    const title = ws(kids(li, "STRONG")[0]?.textContent ?? "").replace(/[.:]$/, "");
    const full = prefix && title ? `${prefix}: ${title}` : title || prefix;
    const text = own(li);
    const needText = text.replace(kids(li, "STRONG")[0]?.textContent ?? "", "");
    const lists = kids(li, "UL").filter((u) => /bulletin-course-list/.test(u.className));
    const subs = kids(li, "OL");
    const options = kids(li, "UL").filter((u) => !/bulletin-course-list/.test(u.className));
    if (lists.length) {
      groups.push(group(full || "Courses", needText, lists.map((u) => u.textContent ?? "").join("\n")));
    } else if (subs.length) {
      subs.forEach((o) => kids(o, "LI").forEach((x) => item(x, full)));
    } else if (options.length) {
      const opts = options.flatMap((o) => kids(o, "LI"));
      const first = opts[0];
      // "One (1) course from two (2) of the four (4) subfields": that many courses from the listed areas together.
      // "Three (3) courses from one (1) of the following focal areas": that many from one area (the first is planned).
      const across = new RegExp(`(${Object.keys(WORDS).join("|")}|\\d+)\\s*(?:\\(\\d+\\)\\s*)?courses?\\s+(?:each\\s+)?from\\s+(${Object.keys(WORDS).join("|")}|\\d+)\\s*(?:\\(\\d+\\)\\s*)?(?:of|different)`, "i").exec(needText);
      if (across?.[1] && across[2] && opts.every((o) => kids(o, "UL").some((u) => /bulletin-course-list/.test(u.className)))) {
        const per = num(across[1]);
        const areas = num(across[2]);
        const pool = areas > 1 ? opts : opts.slice(0, 1);
        const g = group(full, "", pool.map((o) => o.textContent ?? "").join("\n"));
        if (g.need.kind !== "text") g.need = { kind: "courses", n: per * areas };
        groups.push(g);
        log.push(`${code} "${full}": ${per} course(s) from ${areas} of ${opts.length} areas${areas > 1 ? ", any area counted" : ", planned from the first"}`);
        return;
      }
      // "Two (2) additional courses:" or "15 credit hours:" over category lists: that many from all of them together.
      const allLists = opts.length > 0 && opts.every((o) => o.querySelector("ul.bulletin-course-list-no-hide, ul[class*=bulletin-course-list]"));
      const union = needOf(needText, 0);
      if (allLists && /\bas needed|remaining requirement/i.test(needText)) {
        groups.push({ title: full || "Electives", need: { kind: "text" }, courses: [], ranges: [], missing: [], text: ws(needText).slice(0, 1000) });
        return;
      }
      if (allLists && union.kind !== "all" && !/\bof the following options\b/i.test(needText)) {
        const g = group(full || "Electives", "", opts.map((o) => o.textContent ?? "").join("\n"));
        if (g.need.kind !== "text") g.need = union;
        groups.push(g);
        return;
      }
      if (first) {
        log.push(`${code} "${full}": ${opts.length} options, planned with the first (${ws(own(first)).slice(0, 60)})`);
        if (kids(first, "STRONG").length || kids(first, "UL").length || kids(first, "OL").length) item(first, full);
        else groups.push(group(full, needText, first.textContent ?? ""));
      }
    } else if (POLICY.test(text)) {
      notes.push(text);
    } else {
      groups.push(group(full || "Requirement", needText, text.replace(title, "")));
    }
  };
  const top = root.querySelector("ol");
  if (top) kids(top, "LI").forEach((li) => item(li, ""));
  const intro = ws(root.textContent ?? "");
  const credits = /requires at least (\d+) credit hours/i.exec(intro)?.[1];
  const degree = /\(([^)]*Bachelor[^)]*|[^)]*Certificate[^)]*)\)/.exec(name)?.[1] ?? "";
  return { id: code, name, type: typeOf(code, name), degree, track: parent?.track ?? "", school: "College of Arts and Sciences", url, credits: credits ? Number(credits) : null, checked: true, groups, notes };
}

export async function college(): Promise<Program[]> {
  const out: Program[] = [];
  for (const code of await collegeCodes()) {
    const url = `${COLLEGE}/programs/4268/${code}/`;
    const html = await get(url);
    // Programs split into tracks keep requirements on each track's page.
    const tracks = [...new Set([...html.matchAll(/href="\/programs\/4268\/([A-Za-z0-9_-]+)"/g)].map((m) => m[1] ?? "").filter((t) => t !== code))];
    if (/<h2>Requirements<\/h2>/.test(html) || !tracks.length) { out.push(parseCollege(code, url, html)); continue; }
    const name = ws(new JSDOM(html).window.document.querySelector("h1")?.textContent ?? code);
    for (const t of tracks) {
      const tUrl = `${COLLEGE}/programs/4268/${t}/`;
      const tHtml = await get(tUrl);
      const track = ws(new JSDOM(tHtml).window.document.querySelector("h1")?.textContent ?? t);
      out.push(parseCollege(t, tUrl, tHtml, { name, track }));
    }
    log.push(`${code}: ${tracks.length} tracks, planned with the first (${tracks[0]})`);
  }
  return out;
}

// ---- Free-form pages and PDF text (Luddy, Kelley, Education, Music, O'Neill, Public Health) ----

export type Line = { text: string; heading: boolean };
const QUANT = /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b\s*(\(\d+\)\s*)?(additional\s+)?(of the following|courses?\b.*:|credit(s|\s+hours?)\b.*(from|:|follow)|from the following)|\b(select|choose|complete)\b.*\b(from|of)\b|\ball (of )?the following|\bthe following (two|three|four|\d+) courses|\bone of\b|\bfrom the following\b|\bfollowing list\b/i;
const hasCode = (s: string) => /\b[A-Z]{2,5}[- ]?[A-Z][- ]?\d{3}\b/.test(s);

// Turns ordered lines into groups: a counted line ("Select 6 credit hours from the following:") opens a group that
// the course lines under it fill; a course line on its own is a required course ("X or Y" means one of them).
export function parseLines(lines: Line[]): { groups: Group[]; notes: string[] } {
  const groups: Group[] = [];
  const notes: string[] = [];
  let heading = "";
  let open: { title: string; need: string; body: string[] } | null = null;
  const flush = () => {
    // A list has lines that start with a course ("CSCI-C 335 Computer Structures"); a sentence that only mentions one is text.
    const isList = open?.body.some((l) => /^\s*(?:•\s*)?(?:\d+\.\s*)?(?:Any\s+)?[A-Z]{2,5}[- ]?[A-Z][- ]?\d(?:\d\d|XX)\b/.test(l)) ?? false;
    if (open && !isList && open.body.length) groups.push({ title: open.title || "Requirement", need: { kind: "text" }, courses: [], ranges: [], missing: [], text: ws(`${open.need} ${open.body.join(" ")}`).slice(0, 1000) });
    else if (open && open.body.some(hasCode)) groups.push(group(open.title || "Courses", open.need, open.body.join("\n")));
    else if (open && !(open.body.length === 0 && /:\s*$/.test(open.need))) groups.push(group(open.title || "Requirement", open.need, open.body.join("\n")));
    open = null;
  };
  for (const { text, heading: marked } of lines) {
    const t = ws(text);
    // A short Title Case line with no course and no punctuation ("Informatics Electives") labels what follows.
    const isHeading = marked || (t.length < 40 && !hasCode(t) && !/[.:;,)]$/.test(t) && /^([A-Z][\w&'-]*\s?)+$/.test(t));
    if (!t) continue;
    // A counted line opens a group only when it reads as an instruction; "One 3 credit hour INFO course" inside a list is an option,
    // and a course line may say "complete with a grade of C".
    const counted = QUANT.test(t) && (/:\s*$/.test(t) || /follow|select|choose|complete|fulfill|fullfill/i.test(t)) && !(hasCode(t) && open);
    if (open && open.body.length && !hasCode(t) && !counted && /:$/.test(t) && t.length < 80) continue; // a topic label inside a list
    // A topic heading inside "Select one course from the following" ("Artificial Intelligence and Data Analytics") keeps the choice open.
    // A heading with its own credit count ("Ethics (3 cr.)") is a new section, never a topic label.
    if (open && (open.body.length || /:\s*$/.test(open.need)) && isHeading && !hasCode(t) && !counted && !POLICY.test(t) && t.length < 70 && !/^\d+\./.test(t) && !/\(\s*\d+(\.\d+)?\s*(cr|credit)/i.test(t)
      && /\b(one|two|three|select|choose|from)\b/i.test(open.need) && !/\ball\b|\bthe following (required )?courses\b/i.test(open.need)) continue;
    if (isHeading && !hasCode(t) && !counted) {
      flush();
      if (POLICY.test(t) && !/honors/i.test(t)) { notes.push(t); continue; }
      heading = t.replace(/[.:]$/, "");
      continue;
    }
    if (/\bwith honors\b|honors (program|degree|track)/i.test(heading)) continue; // honors versions aren't the standard degree
    // Inside "Select one of the following options", sub-instructions ("Take one of the following combinations") are options too.
    if (counted && open && /\boptions?\b/i.test(open.need) && !isHeading) { open.body.push(t); continue; }
    if (counted && !(open && open.body.length === 0)) {
      flush();
      open = { title: isHeading ? t.replace(/^\d+\.\s*/, "").slice(0, 120) : heading, need: t, body: hasCode(t) ? [t] : [] };
      continue;
    }
    if (counted && open) { open.need += ` ${t}`; continue; }
    if (/^(Prerequisites?|Notes?)\s*:/i.test(t)) continue; // about other courses, not a requirement
    // "DSCI-D 321 Data Representation OR approved 3/400 level course ... including:" then "OR" and a list: one choice.
    if (hasCode(t) && /\bOR\b.*including:?\s*$/.test(t)) { flush(); open = { title: heading || "Required courses", need: "one of", body: [t] }; continue; }
    if (/^OR$/.test(t)) continue;
    if (open?.need === "one of" && hasCode(t) && !/\bOR\b/.test(t) && /including:?\s*$/.test(open.body[0] ?? "")) {
      // The list after "including" ends where a plain required course resumes: a course already listed, or the next instruction.
      if (open.body.length > 1 && open.body.some((b) => b.slice(0, 10) === t.slice(0, 10))) { flush(); }
      else { open.body.push(t); continue; }
    }
    if (hasCode(t)) {
      if (open) { open.body.push(t); continue; }
      const code = /\b[A-Z]{2,5}[- ]?[A-Z][- ]?\d{3}\b/.exec(t)?.[0] ?? t;
      groups.push(group(heading || "Required courses", / or /i.test(t) ? "one of" : "", t));
      continue;
    }
    // A short label inside a list ("Business courses") keeps the list going; a sentence ends it.
    if (open && open.body.length && (t.length > 140 || /\.$/.test(t))) flush();
    if (POLICY.test(t) && t.length < 400) notes.push(t);
  }
  flush();
  return { groups: groups.filter((g) => g.need.kind !== "text" || g.text.length > 0), notes };
}

// Lines of an HTML page in reading order: headings and the text of each block that holds no other block.
export function htmlLines(html: string, scope = "body"): Line[] {
  const d = new JSDOM(html).window.document;
  d.querySelectorAll("script, style, nav, header, footer, .rvt-dialog, button, svg").forEach((e) => e.remove());
  const root = d.querySelector(scope) ?? d.body;
  const BLOCK = "H1,H2,H3,H4,H5,H6,P,LI,TR,DT,DD,DIV,TD,UL,OL,TABLE,SECTION";
  const out: Line[] = [];
  const walk = (el: Element) => {
    const blocks = [...el.children].some((c) => BLOCK.includes(c.tagName));
    if (blocks && el.tagName !== "TR") {
      // Text sitting directly in a block that also holds blocks ("<li>BUS-A 310 … <ul><li>note</li></ul></li>").
      const own = [...el.childNodes].filter((n) => n.nodeType === 3 || !BLOCK.includes((n as Element).tagName ?? "")).map((n) => n.textContent).join(" ");
      if (ws(own)) out.push({ text: own, heading: false });
    }
    if (!blocks || el.tagName === "TR") out.push({ text: el.textContent ?? "", heading: /^H\d$/.test(el.tagName) || (el.tagName === "P" && el.children.length === 1 && el.children[0]?.tagName === "STRONG" && !hasCode(el.textContent ?? "")) });
    else [...el.children].forEach(walk);
  };
  walk(root);
  return out;
}

// ---- Luddy ----

const LUDDY = "https://bulletins.iu.edu/iub/sice/2026-2027/undergraduate/degree-programs";
const LUDDY_SCHOOL = "Luddy School of Informatics, Computing, and Engineering";
// Each major's requirement page, from the degree programs index. Robotics (starts Fall 2027) has no requirements published
// yet, and Business Intelligence and Data Science is collected from Kelley's joint degree page.
const LUDDY_MAJORS: { id: string; name: string; degree: string; pages: string[] }[] = [
  { id: "LUDDY-CE", name: "Computer Engineering", degree: "Bachelor of Science in Computer Engineering", pages: ["bs-computer-engineering/luddy-degree-and-major-requirements.shtml"] },
  { id: "LUDDY-CS", name: "Computer Science", degree: "Bachelor of Science in Computer Science", pages: ["bs-computer-science/luddy-degree-major-req.shtml"] },
  { id: "LUDDY-DS", name: "Data Science", degree: "Bachelor of Science in Data Science", pages: ["bs-data-science/luddy-degree-major-requirements.shtml"] },
  { id: "LUDDY-INFO", name: "Informatics", degree: "Bachelor of Science in Informatics", pages: ["bs-informatics/luddy-degree-major-req.shtml"] },
  { id: "LUDDY-ISE", name: "Intelligent Systems Engineering", degree: "Bachelor of Science in Intelligent Systems Engineering", pages: ["bs-intellgient-systems-engineering/luddy-degree-major-req.shtml"] },
];

export async function luddy(): Promise<Program[]> {
  const out: Program[] = [];
  for (const m of LUDDY_MAJORS) {
    const lines: Line[] = [];
    for (const page of m.pages) lines.push(...htmlLines(await get(`${LUDDY}/${page}`), "#main-content, main, #content"));
    const { groups, notes } = parseLines(lines);
    out.push({ id: m.id, name: m.name, type: "major", degree: m.degree, track: "", school: LUDDY_SCHOOL, url: `${LUDDY}/${m.pages[0]}`, credits: 120, checked: true, groups, notes });
  }
  out.push(...splitPrograms(htmlLines(await get(`${LUDDY}/certificates-minors.shtml`), "#content"), `${LUDDY}/certificates-minors.shtml`, LUDDY_SCHOOL, "LUDDY"));
  return out;
}

// A page (or PDF) holding several programs, each starting at a heading such as "3. Minor in Data Science".
const PROGRAM_HEAD = /^(?:\d+\.\s*)?((?:Specialized\s+)?(?:Minor|Certificate|Undergraduate Certificate)\s+in\s+.+)$/i;
export function splitPrograms(lines: Line[], url: string, school: string, prefix: string): Program[] {
  const out: Program[] = [];
  let name = "";
  let part: Line[] = [];
  const done = () => {
    if (!name) return;
    const { groups, notes } = parseLines(part);
    const credits = /(\d+)\s+credit hours/i.exec(part.map((l) => l.text).join(" "))?.[1];
    const type = /^(?:Specialized\s+)?Minor/i.test(name) ? "minor" : "certificate";
    out.push({ id: `${prefix}-${type.toUpperCase()}-${normName(name).replace(/ /g, "-").toUpperCase()}`, name, type, degree: "", track: "", school, url, credits: credits ? Number(credits) : null, checked: true, groups, notes });
  };
  for (const l of lines) {
    const m = PROGRAM_HEAD.exec(ws(l.text));
    if (l.heading && m?.[1]) { done(); name = ws(m[1]); part = []; continue; }
    if (name) part.push(l);
  }
  done();
  return out;
}

// ---- Kelley ----

const KELLEY = "https://bulletin.kelley.iu.edu";
const YEAR = "2026-2027";

// Kelley pages put each requirement under an h4 ("Elective Accounting Courses (Choose one of the following)")
// with one course per list item, prerequisites in <em>.
export function parseKelley(html: string): { groups: Group[]; notes: string[] } {
  const d = new JSDOM(html).window.document;
  d.querySelectorAll("em, script, style").forEach((e) => e.remove());
  const groups: Group[] = [];
  const notes: string[] = [];
  const LEAD = /^\*?([A-Z]{2,5}-[A-Z] \d{3})/;
  const ownText = (li: Element) => ws([...li.childNodes].filter((n) => n.nodeType === 3 || (n as Element).tagName !== "UL").map((n) => n.textContent).join(" "));
  for (const h of d.querySelectorAll("h4")) {
    const title = ws(h.textContent ?? "").replace(/[:\s]+$/, "");
    // Honors I-Core is the honors alternative to Standard I-Core; substitutions and policies aren't requirements.
    if (/substitution|additional information|other permitted|policies|required grades|^honors\b/i.test(title)) continue;
    const box = h.closest(".rvt-row") ?? h.parentElement;
    const lists = box ? [...box.querySelectorAll("ul")].filter((u) => u.parentElement?.tagName !== "LI") : [];
    const required: string[] = [];
    const prose: string[] = [];
    for (const li of lists.flatMap((u) => [...u.children])) {
      const own = ownText(li);
      const nested = [...li.children].find((c) => c.tagName === "UL");
      if (/^(or\b|accepted substitutes|note\b)/i.test(own)) continue;
      if (nested && /one of|choose|select/i.test(own)) {
        const opts = [...nested.children].map(ownText).filter((t) => LEAD.test(t) && !/^accepted/i.test(t)).map((t) => LEAD.exec(t)?.[1] ?? "");
        if (opts.length) groups.push(group(own.replace(/:.*$/, "") || title, "one of", opts.join("\n")));
        continue;
      }
      const code = LEAD.exec(own)?.[1];
      if (code) required.push(code);
      else if (own) prose.push(own);
    }
    if (required.length) {
      // "(12 credit hours)" is a choice when the listed courses add up to more than that; "(9 credit hours)" over 9 credits is all of them.
      const paren = /\(([^)]*)\)?/.exec(title)?.[1] ?? "";
      const listed = required.reduce((a, c) => a + firstNum(catalog.byCode.get(c)?.[0]?.credits ?? "3"), 0);
      const asked = Number(/(\d+(?:\.\d+)?)\s*(?:total\s+)?credit/i.exec(paren)?.[1] ?? 0);
      const isChoice = /required|choose|select|from/i.test(paren) || (asked > 0 && listed > asked + 0.5);
      const g = group(title.replace(/\s*(\(|-{2,}|—).*$/, "") || title, isChoice ? paren : "", required.join("\n"));
      groups.push(g);
    } else if (prose.length && !groups.length) {
      groups.push({ title, need: { kind: "text" }, courses: [], ranges: [], missing: [], text: prose.join(" ").slice(0, 1000) });
    }
    notes.push(...prose.filter((t) => POLICY.test(t) && t.length < 400));
  }
  return { groups, notes };
}

export async function kelley(): Promise<Program[]> {
  const school = "Kelley School of Business";
  // Every Kelley major shares the degree core: I-Core prerequisites, other required courses and I-Core (General Education is planned separately).
  const core = { groups: [] as Group[], notes: [] as string[] };
  for (const n of [2, 3, 5]) {
    const r = parseKelley(await get(`${KELLEY}/Undergrad/Degree/Detail/${n}?year=${YEAR}`));
    core.groups.push(...r.groups);
    core.notes.push(...r.notes);
  }
  const index = await get(`${KELLEY}/Undergrad/Degree/Majors?year=${YEAR}`);
  const out: Program[] = [{ id: "KELLEY-BSB", name: "Business", type: "major", degree: "Bachelor of Science in Business", track: "", school, url: `${KELLEY}/Undergrad/Degree?year=${YEAR}`, credits: 120, checked: true, ...core }];
  for (const m of index.matchAll(/href="\/Undergrad\/Plan\/Detail\?planCode=([A-Z]+)&amp;year=2026-2027">([^<]+)</g)) {
    const [, plan, rawName] = m;
    if (!plan || !rawName) continue;
    const url = `${KELLEY}/Undergrad/Plan/Detail?planCode=${plan}&year=${YEAR}`;
    const r = parseKelley(await get(url));
    out.push({ id: `KELLEY-${plan}`, name: ws(rawName), type: "major", degree: "Bachelor of Science in Business", track: "", school, url, credits: 120, checked: true, groups: [...core.groups, ...r.groups], notes: [...core.notes, ...r.notes] });
  }
  // Minors and certificates for non-business students (no shared core).
  const minors = await get(`${KELLEY}/Undergrad/Plan?year=${YEAR}`);
  for (const m of minors.matchAll(/href="\/Undergrad\/Plan\/Detail\?planCode=([A-Z]+)&amp;year=2026-2027">([^<]+)</g)) {
    const [, plan, rawName] = m;
    if (!plan || !rawName) continue;
    const url = `${KELLEY}/Undergrad/Plan/Detail?planCode=${plan}&year=${YEAR}`;
    const type = plan.endsWith("MIN") ? "minor" : "certificate";
    out.push({ id: `KELLEY-${plan}`, name: ws(rawName), type, degree: "", track: "", school, url, credits: null, checked: true, ...parseKelley(await get(url)) });
  }
  // Business Intelligence and Data Science: Kelley and Luddy's joint degree.
  const bids = { groups: [] as Group[], notes: [] as string[] };
  for (const n of [2, 3]) { const r = parseKelley(await get(`${KELLEY}/Undergrad/JointDegree/Detail/${n}?year=${YEAR}`)); bids.groups.push(...r.groups); bids.notes.push(...r.notes); }
  out.push({ id: "KELLEY-BIDS", name: "Business Intelligence and Data Science", type: "major", degree: "Bachelor of Science in Business Intelligence and Data Science", track: "", school, url: `${KELLEY}/Undergrad/JointDegree?year=${YEAR}`, credits: 120, checked: true, ...bids });
  return out;
}

// ---- PDF bulletins (Education, Music, O'Neill, Public Health) ----

const PDFS = [
  { key: "EDUC", school: "School of Education", url: "https://bulletins.iu.edu/iub/educ-ugrad/2026-2027/educ-ugrad-pdf.pdf", bare: "" },
  { key: "MUS", school: "Jacobs School of Music", url: "https://bulletins.iu.edu/iub/music/2026-2027/music-pdf.pdf", bare: "MUS" },
  { key: "SPEA", school: "O'Neill School of Public and Environmental Affairs", url: "https://bulletins.iu.edu/iu/spea-ugrad/2026-2027/spea-ugrad-pdf.pdf", bare: "" },
  { key: "SPH", school: "School of Public Health", url: "https://bulletins.iu.edu/iub/phb/2026-2027/phb-pdf.pdf", bare: "" },
];
// Hand-checked against the PDF (see openspec/changes/degree-requirements/pdf-check.md). Everything else stays unchecked.
const PDF_CHECKED = new Set<string>([
  // O'Neill (2026-12-02): group counts compared with each program's instructions in the PDF
  "SPEA-MAJOR-ARTS-MANAGEMENT", "SPEA-MAJOR-ENVIRONMENTAL-SCIENCE", "SPEA-MAJOR-ENVIRONMENTAL-MANAGEMENT", "SPEA-MAJOR-HUMAN-RESOURCE-MANAGEMENT", "SPEA-MAJOR-LAW-PUBLIC-POLICY", "SPEA-MAJOR-MANAGEMENT", "SPEA-MAJOR-NONPROFIT-MANAGEMENT-LEADERSHIP", "SPEA-MAJOR-POLICY-ANALYSIS", "SPEA-MAJOR-PUBLIC-FINANCIAL-MANAGEMENT", "SPEA-MAJOR-PUBLIC-MANAGEMENT-LEADERSHIP", "SPEA-MAJOR-HEALTHCARE-MANAGEMENT-POLICY",
  "SPEA-MINOR-ARTS-MANAGEMENT", "SPEA-MINOR-EDUCATION-POLICY", "SPEA-MINOR-ENVIRONMENTAL-MANAGEMENT", "SPEA-MINOR-ENVIRONMENTAL-SCIENCE", "SPEA-MINOR-ENVIRONMENTAL-SCIENCE-HEALTH", "SPEA-MINOR-HEALTHCARE-MANAGEMENT-POLICY", "SPEA-MINOR-HOMELAND-SECURITY", "SPEA-MINOR-HUMAN-RESOURCE-MANAGEMENT", "SPEA-MINOR-INFORMATION-SYSTEMS", "SPEA-MINOR-LAW-PUBLIC-POLICY", "SPEA-MINOR-NONPROFIT-MANAGEMENT-LEADERSHIP", "SPEA-MINOR-POLICY-STUDIES", "SPEA-MINOR-PUBLIC-FINANCIAL-MANAGEMENT", "SPEA-MINOR-PUBLIC-MANAGEMENT-LEADERSHIP", "SPEA-MINOR-URBAN-PLANNING-COMMUNITY-DEVELOPMENT",
  "SPEA-CERTIFICATE-HEALTHCARE-MANAGEMENT-POLICY", "SPEA-CERTIFICATE-PUBLIC-MANAGEMENT-LEADERSHIP", "SPEA-CERTIFICATE-URBAN-STUDIES",
  // Public Health (2026-12-02): section credit totals and choices compared with the PDF
  "SPH-MAJOR-DIETETICS", "SPH-MAJOR-YOUTH-DEVELOPMENT", "SPH-MAJOR-SPORT-MARKETING-MANAGEMENT", "SPH-MAJOR-COMMUNITY-HEALTH",
  "SPH-MAJOR-ENVIRONMENTAL-HEALTH", "SPH-MAJOR-EPIDEMIOLOGY", "SPH-MAJOR-HUMAN-DEVELOPMENT-FAMILY-STUDIES",
  "SPH-MINOR-EPIDEMIOLOGY", "SPH-MINOR-EVENT-PLANNING", "SPH-MINOR-EXERCISE-SCIENCE", "SPH-MINOR-FITNESS-INSTRUCTION", "SPH-MINOR-ENVIRONMENTAL-HEALTH",
  "SPH-MINOR-HOSPITALITY-SERVICES", "SPH-MINOR-OBESITY-HEALTH", "SPH-MINOR-PUBLIC-HEALTH", "SPH-MINOR-RECREATIONAL-SPORT-MANAGEMENT", "SPH-MINOR-YOUTH-DEVELOPMENT",
  // Education (2026-12-02): content choices, professional education blocks and student teaching compared with the PDF
  "EDUC-MAJOR-ELEMENTARY-EDUCATION", "EDUC-MAJOR-ELEMENTARY-SPECIAL-EDUCATION", "EDUC-MAJOR-EARLY-CHILDHOOD-EDUCATION",
]);

const ITEM = /^(•|\d+\.\s)/;
const SUB_ITEM = /^([a-h]|i{1,3}|iv|vi{0,3})\.\s+[A-Z]/;
const CODE_AT = /[A-Z]{2,5}-?[A-Z]\s?\d{3}/;
// PDF text wraps long lines: join a line onto the item or heading it continues. Page footers ("June 12, 2026 11") go.
export function pdfLines(text: string): string[] {
  const out: string[] = [];
  // A program heading glued onto the previous line ("• Youth Tobacco Prevention Coordinator Bachelor of Science in Public Health - ...").
  const split = text.split("\n").map(ws).filter(Boolean).flatMap((l) => {
    const at = l.search(/\s(Bachelor of (Science|Arts|Music|Fine Arts) in [A-Z])/);
    return at > 0 && !/\b(the|a|an|of|in|for|and|or|to)$/i.test(l.slice(0, at)) ? [l.slice(0, at), l.slice(at + 1)] : [l];
  });
  for (const raw of split) {
    if (/^(\d+ )?[A-Z][a-z]+ \d{1,2}, \d{4}( \d+)?$/.test(raw)) continue;
    const prev = out.at(-1) ?? "";
    // An item is finished once it has its credits ("(3 cr.)", maybe followed by prerequisites) or ends with a colon.
    const openItem = (ITEM.test(prev) || SUB_ITEM.test(prev)) && !/cr\.\)(\s*\([^)]*\))*(\s*\+?(N&M|S&H|A&H|MM|WL|WC|EC|IW|DUS)\b)*\s*\*?$/.test(prev) && !(/:$/.test(prev) && !CODE_AT.test(prev)) && prev.length < 400;
    const instruction = new RegExp(`^(The following|Up to|${Object.keys(WORDS).join("|")})\\b`, "i").test(raw) && /\b(courses?|following|credit)/i.test(raw);
    // "Bachelor of Science in Applied" / "Health Science (B.S.A.H.S.), Human" / "Development and Family Studies Major"
    const headingGoesOn = /^Bachelor\b/.test(prev) && !/\b(Major|Degree|Degrees)$/.test(prev) && prev.length < 160 && raw.length < 70 && !CODE_AT.test(raw) && !/^(The|This|Students|Admission|Description)\b/.test(raw);
    const unclosed = (prev.match(/\(/g) ?? []).length > (prev.match(/\)/g) ?? []).length; // a parenthesis wrapped onto this line
    const continuation = /^\(?\d[\d.-]* cr\.\)|^\(|^[a-z]|^or\b|^-or-|^\+?(N&M|S&H|A&H|MM|WL|WC|EC)\b/.test(raw) || (unclosed && prev.length < 300);
    if (out.length && !ITEM.test(raw) && !SUB_ITEM.test(raw) && !instruction && !/^Bachelor of /.test(raw) && (openItem || continuation || headingGoesOn)) out[out.length - 1] = `${prev} ${raw}`;
    else out.push(raw);
  }
  return out.map((l) => l.replace(/\b([A-Z]{2,5})-\s+([A-Z])\s?(\d{3})\b/g, "$1-$2 $3")); // "SPEA- A 450" wrapped mid-code
}

// The courses one list item stands for: "SPEA-A 439 Fund Development (3 cr.) or SPEA-V 458 ..." is a choice of two.
// Only each alternative's leading code counts; codes in prerequisites and notes don't.
function itemCodes(item: string): string[] {
  // Prerequisites and recommendations ("(P: SPEA-V 261 or BUS-K 201)", "(SPEA-V 373)") name other courses.
  const body = item.replace(ITEM, "").replace(/\((?:P|R|C|P\/C)\s*:[^)]*\)?/g, " ").replace(/\(\s*[A-Z]{2,5}-?[A-Z]\s?\d{3}[^)]*\)/g, " ").trim();
  const alts = body.split(/-?\bor\b-?\s+(?=[A-Z]{2,5}[- ]?[A-Z]?\s?\d{3}\b)/);
  return alts.map((a) => /^\s*([A-Z]{2,5})[- ]?([A-Z])\s?(\d{3})\b/.exec(a)).filter((m) => m !== null).map((m) => `${m[1]}-${m[2]} ${m[3]}`);
}
const anyCourse = (t: string): string[] => [...t.matchAll(/\bAny ([A-Z]{2,5})-([A-Z]) course/g)].map((m) => `${m[1]}-${m[2]} 100-499`);

const COUNT = /\b(the following|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|\d{1,2})\b[^.]{0,40}?\b(of the following|following|courses?|credit hours?|credits)\b/i;
const EVERY_TERM = /\beach (fall and spring )?semester|every semester|each term|\b\d(-\d){2,}\s*cr\b/i;
const SKIP_SECTION = /^(Common Ground|General Education|General Electives|Admission|Minimum Hours|Overseas|Honors|Notes?|Grade|Academic Standing|Degree Requirements$|Suggested|Sample|Recommended|Four-Year|Thematic|Pathways?\b)|Pathways$|Plan of Study|Semester$|^Year \d|First-?$|^Special Opportunities|^Careers?$|^Program Learning|^Description of Program|^Additional Electives|\(if needed\)/i;

// Turns one program's lines into groups.
// - "The following courses:" then bullets: each bullet is required on its own ("X or Y": one of them).
// - "Eleven of the following courses." / "(One of the following courses)": the bullets after it form one choice.
// - "3. SPEA-K 300 Statistical Techniques (3 cr.)": a required course (or a choice when it says "or").
// - Lessons and ensembles taken every semester can't be planned once; they become advisor checks.
export function parsePdfProgram(lines: string[]): { groups: Group[]; notes: string[] } {
  const groups: Group[] = [];
  const notes: string[] = [];
  let section = "";
  let open: { title: string; need: Group["need"]; courses: string[]; ranges: string[]; each: boolean; text?: string } | null = null;
  const flush = () => {
    if (open && open.each === false && (open.courses.length || open.ranges.length)) {
      let courses = [...new Set(open.courses)];
      let need: Group["need"] = open.need.kind === "courses" && open.need.n >= courses.length && !open.ranges.length ? { kind: "all" } : open.need;
      // "27 credit hours" over a list whose first courses add up to exactly 27: those are required; the rest are alternates.
      if (need.kind === "credits" && !/\b(from|selected|choose|select|of the following)\b/i.test(open.text ?? "")) {
        const target = need.n;
        let sum = 0;
        const k = courses.findIndex((c) => (sum += firstNum(catalog.byCode.get(c)?.[0]?.credits ?? "0")) >= target);
        if (k >= 0 && sum === target) { courses = courses.slice(0, k + 1); need = { kind: "all" }; }
      }
      groups.push({ title: open.title, need, courses: courses.filter((c) => catalog.byCode.has(c)), ranges: open.ranges, missing: courses.filter((c) => !catalog.byCode.has(c)), text: "" });
    }
    open = null;
  };
  const single = (title: string, codes: string[]) => {
    const uniq = [...new Set(codes)];
    if (!uniq.length) return;
    groups.push({ title, need: uniq.length > 1 ? { kind: "courses", n: 1 } : { kind: "all" }, courses: uniq.filter((c) => catalog.byCode.has(c)), ranges: [], missing: uniq.filter((c) => !catalog.byCode.has(c)), text: "" });
  };
  const needFrom = (raw: string): Group["need"] | null => {
    // "List 2: One of the following" counts one, not two; "(18 credit hours)" is a section total, not a choice.
    const t = raw.replace(/^(List \d+\s*:?|\d+\.)\s*/i, "").replace(/\(\s*[\d.–-]+\s*(?:cr\.?|credits?|credit hours?)\s*\)/gi, " ");
    if (/\b(each|all) of the following\b|\bcomplete (each|all)\b|\bcomplete the following\b/i.test(t)) return { kind: "all" };
    const sel = new RegExp(`\\(\\s*select (${Object.keys(WORDS).join("|")}|\\d+)\\s*\\)`, "i").exec(t); // "US History (Select one)"
    if (sel?.[1]) return { kind: "courses", n: WORDS[sel[1].toLowerCase()] ?? Number(sel[1]) };
    // An explicit count wins: "One (1) of the following", "Six credits of the following", "Five courses from".
    const num = `(${Object.keys(WORDS).join("|")}|\\d{1,2})`;
    const counted = new RegExp(`\\b${num}\\s*(?:\\(\\d+\\)\\s*)?(?:additional\\s+)?(credits?|credit hours?|hours?|courses?|classes)?\\s*(?:[a-z]+\\s+){0,6}?(?:of|from|in)\\s+(?:the\\s+)?(?:(?:above list|list above) or the\\s+)?following\\b|\\b${num}\\s*(?:\\(\\d+\\)\\s*)?(credits?|credit hours?)\\b`, "i").exec(t);
    if (counted?.[1] || counted?.[3]) {
      const word = (counted[1] ?? counted[3] ?? "").toLowerCase();
      const n = WORDS[word] ?? Number(word);
      return /credit|hour/i.test(counted[2] ?? counted[4] ?? "") ? { kind: "credits", n } : { kind: "courses", n };
    }
    if (/\bthe following( \w+){0,3} courses?\b|\ball of the following\b|\bthe following:|\bboth of the following\b|\bthe following\)?$/i.test(t)) return { kind: "all" };
    const m = COUNT.exec(t);
    if (!m?.[1] || /the following/i.test(m[1])) return null;
    const n = WORDS[m[1].toLowerCase()] ?? Number(m[1]);
    if (n < 1) return null;
    return /credit/i.test(m[2] ?? "") ? { kind: "credits", n } : { kind: "courses", n };
  };
  let skipBlock = false; // "Thematic Pathways" (the same electives regrouped by topic) and "PATH 2" alternatives, until the next numbered item
  let skipOptions = false; // after the first of several options ("i." of "One of the following:"), skip "ii.", "iii."...
  let inOptions = false;
  for (const [idx, line] of lines.entries()) {
    const item = ITEM.test(line);
    const codes = item ? itemCodes(line) : [];
    // Lettered and roman sub-requirements: "a. Calculus. One (1) of the following:", "i. Calculus I. One (1) course from the list."
    const sub = /^([a-h]|i{1,3}|iv|vi{0,3})\.\s+(.*)$/.exec(line);
    if (sub?.[1] && sub[2]) {
      const roman = /^[iv]+$/.test(sub[1]) && inOptions;
      if (roman && sub[1] !== "i") { flush(); skipOptions = true; continue; }
      if (!roman) { skipOptions = false; inOptions = false; }
      flush();
      const label = /^([^.]{2,80})\.\s*(.*)$/.exec(sub[2]);
      const rest = label?.[2] ?? sub[2];
      if (/\bof the following:?\s*$/i.test(rest) && !/courses?|credit/i.test(rest) && /^i\.\s/.test(lines[idx + 1] ?? "")) { inOptions = true; continue; }
      const need = needFrom(rest) ?? (/[A-Z]{2,5}-[A-Z] \d{3}/.test(rest) ? null : null);
      if (need) open = { title: [section.replace(/^~/, ""), label?.[1] ?? ""].filter(Boolean).join(": "), need, courses: [], ranges: anyCourse(rest), each: need.kind === "all" };
      else if (!CODE_AT.test(rest) && rest.length > 20) groups.push({ title: label?.[1] ?? section, need: { kind: "text" }, courses: [], ranges: [], missing: [], text: rest.slice(0, 1000) });
      continue;
    }
    if (/^\d+\.\s/.test(line) && !item) skipBlock = false;
    if (/^\d+\.\s/.test(line)) skipBlock = false;
    if (!item && /^(Thematic Pathways|Pathways)\b|^PATH [2-9]\b|^OPTION [2-9]\b|^Area of Concentration|^Minors offered|^Additional Electives \(if needed\)|^Suggested\b/i.test(line)) { flush(); skipBlock = true; continue; }
    // OPTION 2 and later end at the next section heading ("Public Health Core (15 cr.)").
    if (skipBlock && !item && /^OPTION|\(\d+(-\d+)?\s*(cr|credit)/i.test(line) && !/^OPTION [2-9]/i.test(line) && line.length < 90) skipBlock = false;
    if (/^OPTION 1\b/i.test(line)) { flush(); open = { title: section.replace(/^~/, "") || "Option 1", need: { kind: "all" }, courses: [], ranges: [], each: true }; continue; }
    if (skipBlock) continue;
    if (skipOptions && (item || !/^\d+\./.test(line))) continue;
    if (!item) {
      if (/^\*|^Note:|^\(/.test(line)) continue;
      // "Up to six credit hours of any of the following" allows, it doesn't require: skip its list.
      if (/^Up to\b/i.test(line)) { flush(); section = `~${section.replace(/^~/, "")}`; continue; }
      // A heading is a short label: not a policy ("A minimum grade of C- is required in each"), not part of a sentence ("Management. Graduation…").
      const heading = line.length < 90 && !CODE_AT.test(line) && !/[.;,]$/.test(line) && !/\.\s/.test(line)
        && !POLICY.test(line) && !/^(A |An |At least|Students|Graduation|This |These |If |All |Each |No )/.test(line);
      // "Arts Management Core (39 credit hours)": a section, its total in parentheses.
      if (heading && new RegExp(`\\((\\d+(\\.\\d+)?|${Object.keys(WORDS).join("|")})\\s*(credit|cr|courses?)`, "i").test(line) && !/following|complete|choose|select/i.test(line)) { flush(); section = line.replace(/\s*\(.*$/, ""); if (SKIP_SECTION.test(section)) section = `~${section}`; continue; }
      if (EVERY_TERM.test(line) && CODE_AT.test(line)) { flush(); groups.push({ title: section || "Every semester", need: { kind: "text" }, courses: [], ranges: [], missing: [], text: line.slice(0, 1000) }); continue; }
      // Grade and GPA rules ("a GPA of 2.0 is required in this category of courses") aren't counts.
      const need = POLICY.test(line) && !/\b(complete|choose|select)\b/i.test(line) ? null : needFrom(line);
      // A second count before any course ("at least one course from each category") is a condition on the first: keep the first.
      if (need && open && !open.each && !open.courses.length && !open.ranges.length && /\b(at least|must|each|no more than)\b/i.test(line)) continue;
      // "Five of the following, at least two from Context and two from Skills" then "Two of the following Skills courses:": a label.
      const categories = [...(open?.text ?? "").matchAll(/\bfrom (?:the )?([A-Z][a-z]+)/g)].map((m) => m[1] ?? "");
      if (need && open && !open.each && categories.some((c) => line.includes(c))) continue;
      if (need && (/:$|\.$|courses?\)?$|following\)?$/.test(line) || line.length < 200)) {
        flush();
        if (heading && !/following/i.test(line)) section = line.replace(/\s*\(.*$/, "").replace(/[:.]$/, ""); // "Public Affairs Core (Six courses)"
        open = { title: heading && !/following/i.test(line) ? section : section.replace(/^~/, "") || "Courses", need, courses: [], ranges: anyCourse(line), each: need.kind === "all", text: line };
        continue;
      }
      // A topic label inside a choice ("List 2:", "Agriculture, Food Systems, and Land") is followed by more bullets.
      if (open && !open.each && !need && line.length < 80 && !CODE_AT.test(line) && (/^List \d|:$/.test(line) || /^•/.test(lines[idx + 1] ?? "") || /^•/.test(lines[idx + 2] ?? "") && (lines[idx + 1] ?? "").length < 60)) continue;
      if (open && anyCourse(line).length) { open.ranges.push(...anyCourse(line)); continue; }
      if (heading) { flush(); section = line.replace(/\s*\([^)]*credit[^)]*\)\s*$/i, "").replace(/:$/, ""); if (SKIP_SECTION.test(section)) section = `~${section}`; continue; }
      // A rule worth showing is a sentence, not a label ("Admission", "GPA Requirement", "Language Arts (2.0 GPA)").
      if (POLICY.test(line) && line.length < 400 && line.length > 40 && /\s\S+\s\S+\s/.test(line)) notes.push(line);
      continue;
    }
    if (section.startsWith("~")) continue; // Common Ground and similar: planned elsewhere
    if (/^\d+\./.test(line)) { flush(); skipOptions = false; inOptions = false; } // numbered items are siblings
    // A numbered item that is itself an instruction: "1. Oral Communication (One of the following courses)".
    const itemNeed = /^\d+\./.test(line) && !codes.length ? needFrom(line) : null;
    // "2. BSES Foundations: Mathematics" names a section; "4. Take and pass the national RD exam. Note: ..." is just a sentence.
    if (/^\d+\./.test(line) && !codes.length && !itemNeed) { if (line.length < 90 && !/\.\s/.test(line.replace(/^\d+\.\s*/, "")) && !/\.$/.test(line)) section = line.replace(/^\d+\.\s*/, "").replace(/[:.]$/, ""); continue; }
    if (itemNeed) { flush(); open = { title: line.replace(/^\d+\.\s*/, "").replace(/\s*\(.*$/, ""), need: itemNeed, courses: [], ranges: anyCourse(line), each: itemNeed.kind === "all" }; continue; }
    if (EVERY_TERM.test(line)) { groups.push({ title: section || "Every semester", need: { kind: "text" }, courses: [], ranges: [], missing: [], text: line.replace(ITEM, "").slice(0, 1000) }); continue; }
    if (!codes.length) { if (open) open.ranges.push(...anyCourse(line)); continue; }
    if (open?.each) single(open.title, codes);
    else if (open) open.courses.push(...codes);
    else if (/^\d+\./.test(line)) single(section || "Required", codes);
    else single(section || "Required", codes);
  }
  flush();
  return { groups, notes };
}

// Program headings in a PDF: "Epidemiology Major", "Arts Management Minor", "Minor in Composition",
// "Certificate in Safety Management", "Bachelor of Science in Applied Health Science, Nutrition Science Major".
type Segment = { name: string; type: "major" | "minor" | "certificate" | "degree"; from: number; to: number };
const SEGMENT_HEADS: [RegExp, Segment["type"]][] = [
  [/^(?:Bachelor of [A-Za-z&,() .]+? in )?(.{3,80}?) Major$/, "major"],
  [/^(.{3,80}?) Minor$/, "minor"],
  [/^Minor in (.{3,80})$/, "minor"],
  [/^(?:Undergraduate )?Certificate in (.{3,80})$/, "certificate"],
  [/^Bachelor of [A-Za-z&() .]+? in ([A-Z][^,]{2,80})$/, "degree"],
];
// "Bachelor of Science in Public Health - Epidemiology Degree", "Bachelor of Science in Applied Health Science (B.S.A.H.S.), Nutrition
// Science Major": the major is what follows the degree's own name.
const DEGREE_PREFIX = /^Bachelor of (?:Science|Arts|Music|Fine Arts)(?: in (?:Applied Health Science|Kinesiology|Public Health|Health & Wellness Design|Education|Music Education))?(?:\s*\([^)]*\))?\s*(?:[,/:]|\s[-–]|\sin)\s+(.+?)\s*(?:Major|Degree)?$/;
export function pdfSegments(lines: string[], names: { name: string; type: "major" | "minor" }[] = []): Segment[] {
  const out: Segment[] = [];
  // Names that have a proper heading somewhere ("Public Health Minor") don't also match as bare mentions elsewhere.
  const explicit = new Set(lines.flatMap((l) => (l.length < 110 && !ITEM.test(l) ? SEGMENT_HEADS : [])
    .map(([re, type]) => { const x = re.exec(l)?.[1]; return x ? `${type}:${normName(x)}` : ""; }).filter(Boolean)));
  const known = new Map(names.filter((n) => !explicit.has(`${n.type}:${normName(n.name)}`)).map((n) => [normName(n.name), n]));
  const push = (raw: string, type: Segment["type"], i: number) => {
    const name = raw.replace(/^Education\/\s*/, ""); // "Bachelor of Science in Education/Elementary Education"
    const prev = out.at(-1);
    if (prev && prev.from >= i - 2 && normName(prev.name) === normName(name)) return; // the same heading twice in a row
    if (prev) prev.to = i;
    out.push({ name, type, from: i + 1, to: lines.length });
  };
  lines.forEach((l, i) => {
    if (ITEM.test(l) || l.length > 160 || CODE_AT.test(l) || /[.:;]$/.test(l)) return;
    // A degree heading ends in "Major"/"Degree", or is followed by the program's "• Description of Program" menu.
    const deg = /(Major|Degree)$/.test(l) || /^•\s*Description/.test(lines[i + 1] ?? "") ? DEGREE_PREFIX.exec(l)?.[1] : undefined;
    // Music: "Bachelor Music in Performance, Organ", "Bachelor of Music Education, Choral Teaching", "Bachelor of Music in Jazz Studies".
    const mus = /^Bachelor (?:of )?(?:Music Education|Music|Fine Arts)(?: in)?[ ,]+(?:Performance, )?([A-Z][^.:]{2,60})$/.exec(l)?.[1];
    if (mus && !/Degrees$/.test(l)) { push(mus.replace(/\s+(Major Ensemble|Concentration).*$/, " Concentration").trim(), "major", i); return; }
    if (deg && !/^Degree/i.test(deg)) { push(deg.replace(/\s*\(.*?\)\s*$/, "").replace(/^Education\/\s*/, "").trim(), "major", i); return; }
    // A bare quiz program name as a heading ("Obesity and Health"), when requirements follow soon.
    const bare = known.get(normName(l.replace(/\s+Minor$/, "")));
    if (bare?.type === "minor" && l.length < 80 && /^(Admission|Requirements|Description of Program|• Description)/i.test(lines[i + 1] ?? "")) { push(bare.name, bare.type, i); return; }
    if (l.length > 110) return;
    for (const [re, type] of SEGMENT_HEADS) {
      const name = re.exec(l)?.[1]?.replace(/\s*\(.*?\)\s*$/, "").trim();
      if (!name || /requirements?|^the |courses?$|electives?$|^Degree|graduate|doctoral|master/i.test(name)) continue;
      push(name, type, i);
      return;
    }
  });
  return out;
}

export async function pdfs(): Promise<Program[]> {
  const out: Program[] = [];
  for (const src of PDFS) {
    let text = pdfText(await get(src.url, true));
    // Music lists courses without the department ("M407 Survey of Organ Literature"): add it so the catalog can match them.
    if (src.bare) text = text.replace(/(^|[\s•(,/])([A-Z])(\d{3})\b/g, `$1${src.bare}-$2 $3`);
    const lines = pdfLines(text);
    const quiz = [
      ...programsFile.majors.filter((m) => m.school === src.school).map((m) => ({ name: m.name, type: "major" as const })),
      ...programsFile.minors.filter((m) => m.school === src.school).map((m) => ({ name: m.name, type: "minor" as const })),
    ];
    const segs = pdfSegments(lines, quiz);
    let degree: { name: string; groups: Group[] } | null = null;
    for (const seg of segs) {
      const body = parsePdfProgram(lines.slice(seg.from, Math.min(seg.to, seg.from + 600)));
      if (seg.type === "degree") {
        degree = { name: seg.name, groups: body.groups };
        // A degree with no majors under it is a program itself (B.S. in Arts Management).
        const nextMajor = segs.find((s) => s.from > seg.from && (s.type === "major" || s.type === "degree"));
        if (nextMajor?.type === "major" && nextMajor.from - seg.to < 5) continue;
      }
      const type = seg.type === "degree" ? "major" : seg.type;
      const all = seg.type === "major" && degree ? [...degree.groups.map((g) => ({ ...g, title: `${degree?.name}: ${g.title}` })), ...body.groups] : body.groups;
      // The same requirement listed twice (a summary repeated later in the PDF) counts once.
      const seen = new Set<string>();
      const groups = all.map((g) => ({ ...g, title: g.title.length > 120 ? `${g.title.slice(0, 117).replace(/\s+\S*$/, "")}…` : g.title })).filter((g) => {
        const k = `${g.need.kind}:${"n" in g.need ? g.need.n : ""}:${[...g.courses, ...g.missing].sort().join(",")}:${g.text}`;
        return !seen.has(k) && !!seen.add(k);
      });
      if (!groups.some((g) => g.need.kind !== "text")) continue; // a table-of-contents entry or a description, not the program
      const id = `${src.key}-${type.toUpperCase()}-${normName(seg.name).replace(/ /g, "-").toUpperCase()}`;
      if (out.some((p) => p.id === id)) continue;
      out.push({ id, name: seg.name, type, degree: seg.type === "degree" ? `Bachelor in ${seg.name}` : degree ? `Bachelor in ${degree.name}` : "", track: "", school: src.school, url: src.url, credits: null, checked: PDF_CHECKED.has(id), groups, notes: body.notes });
    }
    log.push(`${src.key}: ${segs.length} program headings in the PDF`);
  }
  return out;
}

// ---- Courses the bulletins describe, for filling catalog gaps (used by scripts/collect/courses.ts) ----

export type BulletinCourse = { code: string; title: string; credits: string; description: string };

// College program pages carry a details box per listed course; Kelley lines read "BUS-X 201: AI Skills in Business (1.5 credits)".
export async function bulletinCourses(): Promise<Map<string, BulletinCourse>> {
  const out = new Map<string, BulletinCourse>();
  const credits = (s: string) => ws(s).replace(/\s*-\s*/g, "–").replace(/\s*credits?$/i, "");
  const pages: string[] = [];
  for (const code of await collegeCodes()) {
    const html = await get(`${COLLEGE}/programs/4268/${code}/`);
    pages.push(html);
    for (const m of html.matchAll(/href="\/programs\/4268\/([A-Za-z0-9_-]+)"/g)) if (m[1] && m[1] !== code) pages.push(await get(`${COLLEGE}/programs/4268/${m[1]}/`));
  }
  for (const html of pages) {
    if (!html.includes("rvt-dialog__title")) continue;
    for (const dlg of new JSDOM(html).window.document.querySelectorAll(".rvt-dialog")) {
      const m = /^([A-Z]{2,5}-[A-Z] \d{3})\s+(.+)$/.exec(ws(dlg.querySelector(".rvt-dialog__title")?.textContent ?? ""));
      if (!m?.[1] || !m[2]) continue;
      const field = (k: string) => [...dlg.querySelectorAll("dt")].find((dt) => ws(dt.textContent ?? "") === k)?.nextElementSibling?.textContent ?? "";
      out.set(m[1], { code: m[1], title: m[2], credits: credits(field("Credits")), description: ws(field("Description")) });
    }
  }
  // Luddy course listings: "INFO-I 224 Robots in Society (3 cr.) This course examines ...".
  for (const page of ["computer-science", "data-science", "engineering", "informatics", "information and library science"]) {
    for (const l of htmlLines(await get(`${LUDDY.replace("/degree-programs", "/courses")}/${page}.shtml`), "#content")) {
      const m = /^([A-Z]{2,5}-[A-Z] \d{3})\s+(.+?)\s*\((\d+(?:\s*-\s*\d+)?)\s*cr\.\)\s*(.*)$/.exec(ws(l.text));
      if (m?.[1] && m[2] && m[3] && !out.has(m[1])) out.set(m[1], { code: m[1], title: m[2], credits: credits(m[3]), description: (m[4] ?? "").replace(/^(P|R|C):[^.]*\.\s*/, "").slice(0, 1200) });
    }
  }
  const kelleyPages = [`${KELLEY}/Undergrad/Degree/Detail/2?year=${YEAR}`, `${KELLEY}/Undergrad/Degree/Detail/3?year=${YEAR}`, `${KELLEY}/Undergrad/Degree/Detail/5?year=${YEAR}`];
  for (const index of [`${KELLEY}/Undergrad/Degree/Majors?year=${YEAR}`, `${KELLEY}/Undergrad/Plan?year=${YEAR}`]) {
    for (const m of (await get(index)).matchAll(/href="\/Undergrad\/Plan\/Detail\?planCode=([A-Z]+)&amp;year=2026-2027"/g)) kelleyPages.push(`${KELLEY}/Undergrad/Plan/Detail?planCode=${m[1] ?? ""}&year=${YEAR}`);
  }
  for (const url of kelleyPages) {
    for (const m of new JSDOM(await get(url)).window.document.body.textContent?.matchAll(/\*?([A-Z]{2,5}-[A-Z] \d{3})(?:\s*\/\s*[A-Z]?\d{3}\s*\(H\))?:\s*([^()\n]{3,120}?)\s*\((\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?)\s*credits?\)/gi) ?? []) {
      if (m[1] && m[2] && m[3] && !out.has(m[1])) out.set(m[1], { code: m[1], title: ws(m[2]), credits: credits(m[3]), description: "" });
    }
  }
  return out;
}

// ---- Audit: patterns that usually mean the parser misread a page ----

export function audit(p: Program): string[] {
  const flags: string[] = [];
  const cr = (c: string) => firstNum(catalog.byCode.get(c)?.[0]?.credits ?? "3") || 3;
  const plannable = p.groups.filter((g) => g.need.kind !== "text");
  if (!plannable.length) flags.push("no plannable requirement");
  for (const g of p.groups) {
    const t = g.title;
    // Long nested titles ("Concentration or Electives: Electives Option: Laboratory Courses") are accurate; sentences aren't.
    if ((/^[a-z(]/.test(t) || /\b(must|should|may|students|required in each|requirements include)\b/i.test(t)) && t.length > 30) flags.push(`sentence-like title: "${t.slice(0, 70)}"`);
    if (/^[A-Z]{2,5}-[A-Z] \d{3}$/.test(t)) flags.push(`course code as title: ${t}`);
    if (g.need.kind === "text" && /\b[A-Z]{2,5}-[A-Z] \d{3}\b/.test(g.text)) flags.push(`courses inside a written requirement: "${t.slice(0, 50)}"`);
    if (g.need.kind === "all" && g.courses.length + g.missing.length > 12) flags.push(`"all of" ${g.courses.length + g.missing.length} courses: "${t.slice(0, 50)}"`);
    const options = g.courses.length + g.missing.length + g.ranges.length * 5;
    if (g.need.kind === "courses" && g.need.n > options) flags.push(`needs ${g.need.n} courses from ${options} options: "${t.slice(0, 50)}"`);
    if (g.need.kind === "credits" && !g.ranges.length && g.need.n > [...g.courses, ...g.missing].reduce((a, c) => a + cr(c), 0)) flags.push(`needs ${g.need.n} credits from fewer: "${t.slice(0, 50)}"`);
  }
  const keys = p.groups.map((g) => `${g.need.kind}:${[...g.courses].sort().join(",")}`).filter((k) => !k.endsWith(":"));
  const dup = keys.filter((k, i) => keys.indexOf(k) !== i).length;
  if (dup) flags.push(`${dup} repeated requirement${dup === 1 ? "" : "s"}`);
  const required = plannable.reduce((a, g) => a + (g.need.kind === "all" ? [...g.courses, ...g.missing].reduce((x, c) => x + cr(c), 0) : g.need.kind === "credits" ? g.need.n : g.need.kind === "courses" ? g.need.n * 3 : 0), 0);
  const limit = p.type === "major" ? 110 : 40;
  if (required > limit) flags.push(`about ${required} required credits, more than a ${p.type} usually needs`);
  for (const n of p.notes) if (n.length < 25 || /^[a-z]/.test(n)) flags.push(`stray note: "${n.slice(0, 50)}"`);
  return flags;
}

// ---- Write the file and report what the quiz can't match ----

import programsFile from "../../shared/data/programs.json" with { type: "json" };
import { matchProgram } from "../../shared/requirements.ts";

// Quiz names that differ from the bulletin's (quiz name → program id).
const OVERRIDES: Record<string, string> = {
  "Bosnian, Serbian, and Croatian (LLC BA)": "LLCBA_M05",
  "Cognitive Sci (Psychology BA)": "PSYBA_M01",
  "East Asian Languages & Cultures": "EALCCHTRK1",
  "East Asian Languages and Cultures": "EALANMIN",
  "Hispanic Literature and Culture (Spanish & Portuguese Major)": "SPANBA",
  "Interdept Mathematics Major: Mathematics/Economics": "MATHBA_M01",
  "Liberal Studies": "LBSTBLS",
  "Relig Studies/African American &Afr Diaspora St (History BA)": "HISTBA_M05",
  "Special Education - Elementary": "EDUC-MAJOR-ELEMENTARY-SPECIAL-EDUCATION",
  "Nonprofit Management": "SPEA-MINOR-NONPROFIT-MANAGEMENT-LEADERSHIP",
  "Public Finance": "SPEA-MINOR-PUBLIC-FINANCIAL-MANAGEMENT",
  "Public Management": "SPEA-MINOR-PUBLIC-MANAGEMENT-LEADERSHIP",
  "Homeland Security Studies": "SPEA-MINOR-HOMELAND-SECURITY",
};

const OUT = "web/public/requirements.json"; // loaded on demand: too big to bundle (see design.md)
if (import.meta.url === `file://${process.argv[1]}`) {
  const sources = [await college(), await luddy(), await kelley(), await pdfs()];
  // Only checked programs ship; PDF programs wait for a hand check (pdf-check.md) and are listed in the report.
  const all = sources.flat().sort((a, b) => a.id.localeCompare(b.id));
  const programs = all.filter((p) => p.checked);
  log.push(`Unchecked (not shipped): ${all.filter((p) => !p.checked).map((p) => `${p.id} (${p.groups.length} groups)`).join(", ")}`);
  const ids = new Set<string>();
  for (const p of programs) { if (ids.has(p.id)) throw new Error(`Duplicate program id ${p.id}`); ids.add(p.id); }
  const file = RequirementsSchema.parse({ collectedAt: new Date().toISOString().slice(0, 10), year: YEAR, programs, overrides: OVERRIDES });
  const json = `${JSON.stringify(file)}\n`;
  writeFileSync(OUT, json);
  const unmatched = (list: { name: string; degrees?: string[]; school: string }[], type: "major" | "minor") =>
    list.filter((q) => !matchProgram(programs, q.name, type, q.degrees ?? [], OVERRIDES)).map((q) => `${q.name} (${q.school})`);
  const um = unmatched(programsFile.majors, "major");
  const un = unmatched(programsFile.minors, "minor");
  console.log(JSON.stringify({ programs: programs.length, kb: Math.round(json.length / 1024), unmatchedMajors: um.length, unmatchedMinors: un.length }));
  const audited = programs.map((p) => ({ p, flags: audit(p) })).filter((x) => x.flags.length);
  console.log(JSON.stringify({ flaggedPrograms: audited.length, flags: audited.reduce((n, x) => n + x.flags.length, 0) }));
  writeFileSync(`${CACHE}/../audit.txt`, audited.map((x) => `${x.p.id} (${x.p.name}${x.p.track ? `, ${x.p.track}` : ""})\n  ${x.flags.join("\n  ")}`).join("\n"));
  writeFileSync(`${CACHE}/../report.txt`, [`Unmatched majors (${um.length}):`, ...um, "", `Unmatched minors (${un.length}):`, ...un, "", "Flattened options and tracks:", ...log].join("\n"));
}
