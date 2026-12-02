# Tasks

## 1. Club data

- [x] 1.1 Add `shared/clubs.ts` (club and club-pick schemas, logo URL, initials, keyword ranker) with `shared/clubs.test.ts`, and `scripts/collect/clubs.ts` writing `web/public/clubs.json` and `web/public/club-vectors.bin`. Verify the count against the listing, a few clubs against the lead's PDF, and `npm run check`

## 2. Plan with clubs

- [x] 2.1 Add `Plan.clubs`; plan clubs in `buildRoadmap` (counselor clubs first, two then one per semester), keep them through the course map and the graduation trim, and handle clubs in chat. Verify `shared/rules.test.ts` with the spec scenarios

## 3. Show clubs

- [x] 3.1 Load clubs and the club ranker in the browser; show clubs per semester and in a Progress section with logos or initials and beINvolved links. Verify `web/roadmap.test.tsx`, `npm run e2e`, screenshots at 375px and 1280px in light and dark, and a live roadmap in Chrome

## 4. Finish

- [x] 4.1 Document the source and `node scripts/collect/clubs.ts` in `docs/setup.md` and CLAUDE.md. Verify all checks and the build

## 5. One clubs list with checkboxes (requested 2026-12-02)

- [x] 5.1 Replace per-semester club lists with one Clubs card on Semesters (and the same list on Progress), with a saved "Joined" checkbox per club. Verify `web/roadmap.test.tsx` (same list across semesters, checkbox saved after reload), `npm run e2e`, and screenshots at 375px and 1280px in light and dark

## 6. Review fixes (2026-12-02)

- [x] 6.1 Chat describes a named club instead of adding it, suggests three on a general question, refuses a duplicate add; the clubs list sorts by semester; Your answers shows "Not answered" for empty answers. Verify the new chat assertions fail before and pass after
