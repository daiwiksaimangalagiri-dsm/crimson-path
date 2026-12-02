# Design

## Context

See proposal.md. Classes are ranked by `Ranker` (query → one score per catalog course) using precomputed int8 vectors and the in-browser MiniLM model, with keyword fallback. Large data (requirements) loads on demand from `web/public/`. Plans are saved whole in localStorage.

## Decisions

### Decision: beINvolved's public listing, not the PDF
The lead chose it. beINvolved's public search endpoint returns all 939 organizations with summaries, categories and logo ids; the PDF is a print of the same list with shortened text. The collector pages through the listing (100 at a time) and is rerun for a new year. The PDF was used once to confirm coverage.

### Decision: Logos load from beINvolved at view time
The lead chose it over copying logos into the public repo. `<img src="https://se-images.campuslabs.com/clink/images/<id>?preset=small-sq" referrerpolicy="no-referrer" loading="lazy">`, about 1 KB each. Initials when missing or broken.

### Decision: Clubs live on the plan, self-contained
`Plan.clubs: { id, name, logo, url, term, origin, why }[]` (`.catch([])`). Storing name, logo and link means saved roadmaps render without loading `clubs.json`; the file is only fetched to build or change plans.

### Decision: Matching
A club ranker shares the class matcher's model: `web/semantic.ts` embeds the query once and scores `club-vectors.bin` (club name + summary); keyword matching over the same text is the fallback and the test ranker. Query: quiz interests, dream job, major, and the notes or interests text. Counselor lines that mention a club or organization are matched on their own: an exact club name wins, otherwise the best match for the line. Greek life and religious organizations are only suggested when the student's words match them directly (they otherwise crowd generic matches).

### Decision: Two clubs to start, then one a semester
The lead chose clubs per semester plus a Progress section. Two in the first semester gives a choice early; one a semester after keeps the section short.

### Decision: No clubs in summer terms
Found while building: most organizations meet during the academic year, so summer terms get no clubs; their slots go to the fall and spring terms.

### Decision: The student's own words first
Found while building: in interests mode, quiz interests outweighed what the student pasted, so a photography lover got design clubs. The first two suggestions now come from the pasted text alone when it matches well (at least half the best match for it), then from the full profile. Counselor club lines are matched on the club clause only ("Join a UX club and look for an internship" → "UX"), and common short forms are expanded (UX, AI, PR…).

### Decision: One clubs card with checkboxes (2026-12-02)
The lead asked for all club recommendations in one place that doesn't change with the semester, and checkboxes to record which clubs the student joined. The per-semester "Clubs to try" lists are gone; one Clubs card sits below the semester panel and the same list is on Progress. Each club keeps its suggested semester in its line. `ClubPick.joined` (`.catch(false)`, so older saves load) holds the checkbox and saves with the roadmap like any other edit.

## Risks / Trade-offs

- [beINvolved's endpoint changes] → the collector fails loudly; the checked-in file stays.
- [Logo host down or blocked] → initials show.
- [Inactive clubs listed] → only `Status: Active` organizations are kept; each club links to its page.
