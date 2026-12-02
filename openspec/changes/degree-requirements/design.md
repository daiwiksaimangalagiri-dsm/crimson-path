# Design

## Context

See proposal.md for why. Current state that shapes the approach:

- Majors in the quiz come from `shared/data/programs.json` (225 majors from IU's degree API, each with an `academics.iu.edu` link) and minors (198, each already linked to a College bulletin page). Neither holds requirements.
- `shared/rules.ts` `buildRoadmap` fills each semester: counselor classes, then two classes from the major's two closest departments (`program-depts.json`), then GenEd gaps, interest and minor classes. `checkPlan` drops anything not in the 6,601-course catalog.
- College program pages (`bulletin.college.indiana.edu/programs/4268/<code>/`) put requirements in an ordered list: each item has a `<strong>` heading such as "Fundamentals of Economics I. One (1) course:" followed by `ul.bulletin-course-list-no-hide` of course codes. Free-text items (no list) also appear.
- Luddy requirement pages (`bulletins.iu.edu/iub/sice/2026-2027/...`) are plain HTML with headings, "Select 6 credit hours from the following:" lines and course lines.
- Kelley 2026–27 lives at `bulletin.kelley.iu.edu/Undergrad/Degree?year=2026-2027`, with per-degree and per-major pages linked from it.
- Education, Music, O'Neill and Public Health publish only PDFs (110 KB to 750 KB). No PDF text tool is installed.
- Some listed courses aren't in the catalog (INFO-I 224, a Luddy sociotechnical option, is one).
- The main JS bundle is already 1.6 MB, 1.1 MB of which is the course list.

## Goals / Non-Goals

**Goals:**
- One collected, checked-in requirements file that the browser planner and Progress both read.
- Required classes in every plan for matched majors, with "choose one" honored.
- A student can see which requirements are met, planned or open, and where they came from.

**Non-Goals:**
- Prerequisite ordering beyond "lower levels first". The bulletin pages carry prerequisites; using them is a later change.
- Degree-wide College rules (foreign language, CASE breadth, Addenda, residency, upper-level credit totals). These go under "Ask your advisor" as one line, not modeled.
- A certificate question in the quiz. Certificates are collected only.
- Grade minimums ("must complete with a C") beyond showing the text.
- Keeping requirements current automatically. Re-collection is a manual command.

## Decisions

### Decision: One collector script with a parser per source
`scripts/collect/requirements.ts` runs four parsers (College HTML, Luddy HTML, Kelley HTML, PDF text) that all emit the same program shape, validated with zod before writing. Matches how `courses.ts` and `programs.ts` already work. Requests run one at a time with a short pause, using the existing collector user agent; about 350 page fetches total. The College list comes from the lead's 300 links; the script also re-reads the College programs index so a missing link is caught, and reports any difference rather than guessing.

### Decision: Group shape
```
{ title, need: { kind: "all" } | { kind: "courses", n } | { kind: "credits", n } | { kind: "text" },
  courses: string[], missing: string[], text: string }
```
`missing` keeps listed codes that aren't in the catalog, so Progress can still show them and the collector can report them. Requirement groups that nest ("one of: A and B, or C") are flattened to the simplest form that's still correct for planning (choose the first option set); the collector logs every flattening so the lead can review them. If a nested group can't be flattened safely, it becomes `text`.

### Decision: PDFs via macOS PDFKit, checked by hand
The plan was poppler's `pdftotext`, and the lead approved installing it, but Homebrew isn't on this Mac. macOS already ships PDFKit, so `scripts/collect/pdftext.swift` (three lines, compiled once by `swiftc` from the Xcode Command Line Tools) prints a PDF's text. Nothing is installed and no package is added; the cost is that re-collecting needs a Mac. It runs only in the collector, never in the app or CI. Each PDF program carries `checked: false` until a person compares it against the PDF and flips it; the planner ignores unchecked programs. The check covers every PDF major and a sample of five minors per PDF.

### Decision: Match quiz programs by normalized name, with a manual override list
Program names differ between the degree API ("Informatics", degree "Bachelor of Science") and bulletins ("Major in Informatics (Bachelor of Science)"). Matching normalizes both (drop "Major in", "Minor in", degree suffixes, "&" vs "and", punctuation) and compares name plus degree type. A small `MATCH_OVERRIDES` map in the collector covers the rest. The collector prints every unmatched quiz major and minor; the target is every major from a collected school matched, and the lead sees the leftover list.

### Decision: Ship the file to the browser with a size limit
The requirements file holds codes and short text only, no course descriptions. Limit: 400 KB raw, or it loads on demand from `web/public/` the way course vectors load. Measured after the first full collection: 767 KB raw, 83 KB compressed, for 333 programs. So it lives at `web/public/requirements.json` and the browser fetches it once when it first builds a roadmap or opens Progress; the shared planner takes the matched programs as an argument instead of importing the file.

### Decision: Build order in `buildRoadmap`
Counselor classes stay first. The counselor named them for this student, and the lead's request said "required classes first" against GenEd and interests, not against the counselor. Required groups replace the "two major classes" step:
1. Groups met by taken or counselor classes are dropped.
2. For each open group, candidates are its catalog courses not taken or planned, honors filtered as today, ranked by the interest score with lower levels first (same `best` used now).
3. Each semester takes required classes until it has `ceil(requiredCreditsLeft / semestersLeft)` credits from them or the load is full, so they spread instead of front-loading.
4. Upper-level (300+) required courses wait until the junior-year level cap allows them (`maxLevelFor`, unchanged).
5. Whatever doesn't fit by graduation goes to `ask_advisor` with the group title.
Minor groups take the place of today's single minor-class step, after interest classes. Unmatched programs run today's code path unchanged.

### Decision: Requirements collapsed on Progress (2026-12-02)
The lead first asked to keep requirements known but not displayed, then to keep them viewable on request, like the counselor's suggestions. The Major and Minor requirements sections stay, collapsed in a native `<details>` behind "Show N requirements"; the header still shows how many are met and planned. Each required class's reason still names its requirement.

### Decision (superseded above): Progress reads requirement status from the plan, not stored state
Status is computed from the profile's taken classes and the open plan each time (`shared/requirements.ts`), so chat edits and course map picks update it with no extra saving. The Progress section reuses the existing section shape.

## Risks / Trade-offs

- [Bulletin markup changes] → the collector fails loudly on a page with no requirement list, and the checked-in file stays as it was.
- [Flattened nested groups plan a valid but not the best option] → logged for review; the Progress note and "Ask your advisor" stay.
- [PDF text loses table structure] → hand check gates every PDF program; failures keep department picks.
- [Required classes crowd out interests for students with little time left] → expected; interests fill whatever load remains.
- [Listed courses missing from the catalog] → kept in `missing`, shown on Progress, never planned.
- [Larger bundle] → 400 KB limit with the on-demand fallback.

## Migration Plan

Saved roadmaps keep the plans they were built with (as today). New roadmaps use requirements. Progress shows requirement status for saved roadmaps too, since it's computed from the plan. Rollback is reverting the commit; no stored data changes shape.

## Open Questions

- How many quiz majors end up unmatched. Known after the first collection; the plan doesn't change either way.

### Decision: Tracks, options and Kelley's shared core
Found while collecting. Seven College programs keep requirements on track pages (Mathematics BS Program I and II, Journalism and Media concentrations, East Asian Languages tracks); each track is its own entry under the parent's name and the first track is planned, with the track named on Progress. Requirements written as "one of the following options" are planned with the first option and logged in the report (96 of them). Every Kelley major is the B.S. in Business core (AI courses, I-Core prerequisites, other required courses, Standard I-Core) plus the major's own page; Honors I-Core is left out as the honors alternative, and the quiz's "Business" major is the core alone. Kelley's minors and certificates are collected too, since the quiz offers four of them.

### Decision: A layout-aware PDF parser, and what still doesn't ship
Superseded the first pass (below) on 2026-12-02 at the lead's request. One parser for all four PDFs, aware of their shared layout: wrapped bullets rejoined (an item ends at its "(3 cr.)"), "The following N courses" (each required) versus "N of the following" (one choice), lettered and roman sub-requirements (only the first of several "options" is planned), "(Select one)" headings, list labels and topic sub-lists kept inside one choice, degree cores shared by the majors under them, "Up to six credits of" and pathway or sample-schedule sections skipped, and a credit-hour block whose leading courses add up exactly to its credits read as required. Lessons and ensembles taken every semester become advisor checks, since a plan holds each course once. Programs ship only after a hand check (`pdf-check.md`): 49 do; Music doesn't, because its methods courses have no heading and its text merges Education course codes into Music ones. The PDF text is cached next to the PDF so the parser reruns in seconds.

### Decision: PDF programs don't ship yet (first pass, superseded)
None of the PDF programs passed the hand check (`pdf-check.md`): the shared line parser can't follow wrapped bullet lists, multi-line degree headings or Music's every-semester lessons. Rather than ship plans the lead would have to distrust, those schools keep department picks and Progress says their requirements aren't in CrimsonPath yet. A per-PDF parser is a follow-up change.

### Decision: Audit every program, and prefer programs that can plan
Requested 2026-12-02. The collector flags parse patterns that usually mean a misread (`audit.md` lists the rules and what each remaining flag is). Fixing the patterns that repeated took flagged programs from 84 to 48; the rest were checked by hand and either confirmed correct or listed for a person. Matching now skips a program with nothing to plan, because the College's pointer pages (Environmental Science) were matching ahead of the real program in another school.

### Decision: Policies are notes, not groups
College pages list rules such as minimum grades, residency and upper-level credit totals as numbered requirements. These go into the program's `notes` and show on Progress as written, instead of becoming "Ask your advisor" items for every student (the spec's text groups stay for real requirements without a course list, such as "one concentration").
