# Proposal

## Why

The free planner picks "major classes" by department: an Informatics student gets the best-matching INFO classes, not the ones the degree requires. A student can follow the plan and still miss required courses. The lead gathered the 2026–27 IU Bloomington bulletin sources and asked for the planner to use real degree requirements so it gives accurate classes.

## What Changes

- Add a collector, `scripts/collect/requirements.ts`, that reads the 2026–27 requirements for majors, minors and certificates from:
  - the College of Arts and Sciences bulletin program pages (`bulletin.college.indiana.edu/programs/4268/<code>/`, about 300 pages from the lead's list)
  - the Luddy bulletin pages (degree programs index, each major's requirements page, certificates and minors)
  - the Kelley undergraduate bulletin (`bulletin.kelley.iu.edu/Undergrad/Degree?year=2026-2027`)
  - the Education, Music, O'Neill and Public Health PDF bulletins
- Save the result as `shared/data/requirements.json`: for each program, its name, type (major, minor, certificate), degree, school, source URL, total credits, and requirement groups. Each group is "all of these", "N courses from these", "N credit hours from these", or a rule the collector can't turn into a course list (kept as text).
- Match each quiz major and minor to its collected program. Programs with no match keep today's department-based picks.
- The planner fills each semester in this order: classes the counselor named, then required major classes (one course per "choose one" group, lower levels first, spread so every group fits by graduation), then GenEd gaps, interest classes, and required minor classes. Rules kept as text become "Ask your advisor" items.
- The Progress view gets a "Major requirements" section (and "Minor requirements" when there's a minor) listing each group as met, planned or open.
- Spot-check PDF-derived programs by hand against the PDFs before they're used; programs that fail the check fall back to department picks.
- Record every source and the collect command in `docs/setup.md`.
- Follow-up (requested 2026-12-02): add courses the bulletins list but IU's course API lacks to the catalog, read the four PDF bulletins with a parser per school, and audit every collected program for parsing mistakes.

## Capabilities

### New Capabilities

- `degree-requirements`: collecting IU Bloomington degree requirements and using them to plan and track required classes.

### Modified Capabilities

None. The `free-rules-planner` change isn't archived, so its specs stay as they are; this change's spec states where the build order now differs.

## Impact

- New: `scripts/collect/requirements.ts`, `shared/data/requirements.json`, `shared/requirements.ts` (groups, matching, status), tests beside each.
- Changed: `shared/rules.ts` (build order), `web/Planner.tsx` (Progress sections), `docs/setup.md`.
- New tool for collection only: a PDF-to-text extractor (proposed: poppler's `pdftotext`). Not shipped with the site. Needs the lead's approval before installing.
- Bundle size: the requirements file ships to the browser. Design sets a size limit.
- Certificates are collected but the quiz doesn't ask for one, so they aren't used in plans yet.
