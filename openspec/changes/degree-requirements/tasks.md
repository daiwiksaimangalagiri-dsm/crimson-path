# Tasks

## 1. Requirement data shape

- [x] 1.1 Add `shared/requirements.ts` with the zod program and group schemas, name normalization and quiz matching, and requirement status (met, planned, open) from a profile and plan. Verify `shared/requirements.test.ts` covers each group kind, matching with and without overrides, and status from taken and planned classes

## 2. Collect HTML bulletins

- [x] 2.1 Add `scripts/collect/requirements.ts` with the College parser over the lead's 274 program links (plus track pages), cross-checked against the College programs index. Verify on Economics BA (four choose-one groups as in the spec scenario), one minor and one certificate, and that a second run produces an identical file
- [x] 2.2 Add the Luddy parser (degree programs index, each major's requirements page, certificates and minors). Verify Informatics BS core groups match the bulletin, with INFO-I 224 reported in `missing`
- [x] 2.3 Add the Kelley parser for 2026–27 degrees, majors, co-majors, minors, certificates and the BIDS joint degree. Verify Accounting and Finance against their bulletin pages
- [x] 2.4 Run the full HTML collection, write `web/public/requirements.json` (767 KB, over the limit, so loaded on demand), print unmatched quiz majors and minors, and add overrides until every major from these schools matches or is listed for the lead. Record the file size in design.md and apply the 400 KB rule. Verify `npm run check`

## 3. Collect PDF bulletins

- [x] 3.1 Read PDFs with macOS PDFKit through a small Swift script (Homebrew isn't on this Mac, so poppler couldn't be installed; PDFKit needs nothing installed). Add Swift to `docs/setup.md`. Verify `swiftc --version` and text from all four PDFs
- [x] 3.2 Add the PDF parser for Education, Music, O'Neill and Public Health; their programs start `checked: false`. Verify every PDF program parses with at least one group
- [x] 3.3 Hand-check every PDF major and five minors per PDF against the PDF, mark passing ones `checked: true`, and list failures for the lead. Verify the checklist in this change folder (`pdf-check.md`)

## 4. Plan with requirements

- [x] 4.1 Replace the "two major classes" step in `buildRoadmap` with required groups (skip met groups, choose-n honored, spread over semesters, level cap, overflow to Ask your advisor, text groups to Ask your advisor), and minor groups after interests. Unmatched programs keep today's path. Verify `shared/rules.test.ts` with the four planner scenarios in the spec, and that existing rule tests still pass

## 5. Progress view

- [x] 5.1 Add "Major requirements" and "Minor requirements" sections to Progress with status, semester, missing-from-catalog courses, advisor-check text, source link and bulletin year; unmatched programs show the not-in-CrimsonPath note. Verify `web/roadmap.test.tsx` for the mixed-status scenario, `npm run e2e`, and screenshots at 375px and 1280px in light and dark

## 6. Finish

- [x] 6.1 Document the sources and `node scripts/collect/requirements.ts` in `docs/setup.md`; update CLAUDE.md's file map. Verify `npm run check`, `npm run e2e`, `BASE_PATH=/crimson-path/ npm run build`, `openspec validate --all --strict`, and a live roadmap for Informatics and Economics in Chrome

## 7. Fill the catalog from the bulletins (requested 2026-12-02)

- [x] 7.1 Add 100–499 level courses that the bulletins list but IU's course API lacks to `shared/data/courses.json`: title, credits and description from the College bulletin's course details and Kelley's course lines, GenEd areas from the official GenEd list. Rerun course vectors and requirements. Verify the missing count drops, `npm run check`, and a sample of added courses against their bulletin pages

## 8. Read the PDF bulletins properly (requested 2026-12-02)

- [x] 8.1 Replace the shared PDF line reader with a parser per PDF (O'Neill, Public Health, Education, Music) that follows its own headings and lists. Requirements taken every semester (Music lessons and ensembles) become advisor-check groups, since the planner holds each course once
- [x] 8.2 Hand-check every PDF major and five minors per PDF against the PDF; ship the ones that pass and list failures in `pdf-check.md`. Verify `npm run check` and a roadmap for one major per school

## 9. Check every program (requested 2026-12-02)

- [x] 9.1 Add an audit to the collector that flags suspicious programs (no plannable group, sentence-like titles, codes in text groups, "all of" groups with many courses, needs larger than their options, required credits far above the program's total, stray notes). Fix parser patterns that repeat, and list what's left for the lead in `audit.md`. Verify the flag count before and after, and `npm run check`

## 10. Hide requirement lists (requested 2026-12-02)

- [x] 10.1 Collapse the Major and Minor requirements sections on Progress behind Show (first removed, then kept collapsed at the lead's request); keep planning from requirements. Fix the Informatics Ethics group titled Statistics. Verify `web/roadmap.test.tsx`, `npm run e2e` and screenshots collapsed and open

## 11. Review fixes (2026-12-02)

- [x] 11.1 Required classes leave room for each semester's GenEd classes (they had crowded GenEd out: 4 of 7 areas for an Informatics + Business sophomore); restore the department-pick fallback to the major (it had moved under the minor). Verify the two new `shared/rules.test.ts` cases fail before and pass after
