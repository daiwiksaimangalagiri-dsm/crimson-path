# Tasks

## 1. Free planner

- [x] 1.1 Add `scripts/collect/vectors.ts`, `shared/match.ts` and the generated `course-vectors.bin` and `program-depts.json`. Verify the department map for a sample of majors
- [x] 1.2 Add `shared/rules.ts` (build and chat rules). Verify `shared/rules.test.ts`
- [x] 1.3 Route the web app to the free planner with the browser matcher and keyword fallback; vertical path for long plans. Verify `web/roadmap.test.tsx`, `npm run e2e`, and a real-model build in Chrome

## 2. Public site

- [x] 2.1 Add `npm run build` and `.github/workflows/pages.yml`, and document hosting in `docs/setup.md`
- [x] 2.2 Turn on GitHub Pages (Actions source) and verify the live site builds a roadmap

## 3. Semester tabs and IU look (requested 2026-11-28)

- [x] 3.1 Replace the path with semester tabs (keyboard, print, jump to changed term), restyle in IU Crimson and Cream, roadmap first on phones. Verify tests, `npm run e2e` and screenshots at 375px and 1280px, light and dark

## 4. Course map (requested 2026-11-28)

- [x] 4.1 Add the Course map view (pick, grow, dismiss, more like my picks, make a roadmap from picks), saved with the roadmap. Verify `shared/rules.test.ts`, `web/roadmap.test.tsx`, `npm run e2e` and screenshots at 375px and 1280px
- [x] 4.2 Rework the map as a focused card tree with titles, a breadcrumb path, +N counts and a phone outline (requested 2026-11-28). Verify tests, `npm run e2e` and screenshots at 375px and 1280px

## 5. Better quiz (requested 2026-11-28)

- [x] 5.1 Replace the math question and expand the quiz to 16 questions (prior credit, finished GenEds, language, keep to a minimum, honors, specific goals, dream job), and use every answer in the rules and the Claude prompt. Verify tests, `npm run e2e` and quiz screenshots at 375px and 1280px

## 6. App shell redesign (requested 2026-11-28)

- [x] 6.1 Rebuild the layout as an app shell (collapsible sidebar with switcher, views and assistant; breadcrumbs; ⌘K; class details panel; Progress view), restyle with Inter and line icons, fit the course map to the view, and animate view changes. Verify tests, `npm run e2e`, and screenshots at 375px and 1280px, light and dark, sidebar collapsed and drawer open
- [x] 6.2 Fill the page: full-width views, an at-a-glance column beside the semester, reasons in class rows, a semester chart in Progress (requested 2026-11-28). Verify tests, `npm run e2e` and screenshots at 375px and 1280px
- [x] 6.3 Mark suggestions in blue and counselor's picks in crimson; add Start over to the profile and command menu (requested 2026-11-28). Verify tests and `npm run e2e`
- [x] 6.4 Edit any answer from Your answers with Save and return; add the `?start` link (requested 2026-11-28). Verify tests and `npm run e2e`
- [x] 6.6 Final polish (requested 2026-11-28): optional name on the welcome screen with a Why it helps panel, IU Cream warmth and GenEd area colors, initials badge, Print or save as PDF, CLAUDE.md commands and file map. Verify tests, `npm run e2e` and screenshots at 375px and 1280px, light and dark
- [x] 6.7 Vibrant crimson and blue, white by default, light/dark toggle remembered per browser (requested 2026-11-28). Verify tests, `npm run e2e` and screenshots in both themes
- [x] 6.8 Benefit-focused Why it helps, winding-path logo and favicon, rename from title, switcher and ⌘K (requested 2026-11-28). Verify tests, `npm run e2e` and header screenshots
- [x] 6.9 Final cleanup (2026-11-28): private web helpers, current setup guide and CLAUDE.md, clean install with 0 vulnerabilities, live run with no console errors; fixed GenEd areas left uncovered and taken counselor classes using up room. Verify all checks, `npm run e2e`, build and spec
- [x] 6.10 Collapse the counselor's suggestions on Progress behind Show, dated with the roadmap's build date (requested 2026-11-30). Verify tests, `npm run e2e` and section screenshots
- [x] 6.11 Collapse pasted interests on Progress the same way, dated (requested 2026-11-30). Verify tests, `npm run e2e` and section screenshots in both themes
- [x] 6.12 Chat answers career, class, hardest-semester, first-semester, workload, heavier and follow-up questions; nothing planned past graduation, and saved roadmaps trimmed on open (requested 2026-12-01). Verify tests, `npm run e2e` and a live chat run
