# Proposal

## Why

Counselor notes often say "join a UX club", and today CrimsonPath can only send that line to Ask your advisor because it has no clubs. The lead supplied a printout of IU's beINvolved organization list and asked for a club section beside the classes in every roadmap, with each club's logo.

## What Changes

- Add a collector, `scripts/collect/clubs.ts`, that reads IU Bloomington's public beINvolved organization listing (939 organizations; the lead's Dec 1 PDF printout was used to confirm the list) into `web/public/clubs.json`: name, short summary, categories, page link and logo reference, plus precomputed meaning vectors in `web/public/club-vectors.bin`.
- Roadmaps get clubs: one Clubs card on the Semesters page (the same whatever semester is open) and the same list on Progress, each club with a "Joined" checkbox that saves with the roadmap. Clubs are matched by the same in-browser matching the classes use, on the student's interests, dream job, major and notes. A club a counselor names (by name, or as "a UX club") comes first and is marked as the counselor's pick; that line no longer goes to Ask your advisor.
- Logos load from beINvolved's image server when shown; a club with no logo, or a logo that fails to load, shows its initials. Each club links to its beINvolved page.
- Chat can suggest, add and remove clubs ("find a club for photography", "add a club in fall 2027", "drop Rap Society", "what clubs are in my plan?").
- **Plan contract:** `Plan` gains a `clubs` list. Saved roadmaps without it load with no clubs.

## Capabilities

### New Capabilities

- `student-clubs`: collecting IU student organizations and suggesting them in roadmaps and chat.

### Modified Capabilities

None (earlier changes aren't archived; this change's spec says where club behavior replaces "clubs go to Ask your advisor").

## Impact

- New: `scripts/collect/clubs.ts`, `shared/clubs.ts` (+ test), `web/public/clubs.json`, `web/public/club-vectors.bin`.
- Changed: `shared/schemas.ts` (Plan.clubs), `shared/rules.ts` (build, chat, course map, graduation trim), `web/semantic.ts`, `web/api.ts`, `web/Planner.tsx`, `web/styles.css`, `docs/setup.md`.
- Visitors' browsers request logos from `se-images.campuslabs.com` (beINvolved's image host), with no referrer sent.
- No new dependencies.
