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

- [ ] 6.1 Document the sources and `node scripts/collect/requirements.ts` in `docs/setup.md`; update CLAUDE.md's file map. Verify `npm run check`, `npm run e2e`, `BASE_PATH=/crimson-path/ npm run build`, `openspec validate --all --strict`, and a live roadmap for Informatics and Economics in Chrome
