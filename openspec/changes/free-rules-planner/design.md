# Design

## Context

The lead asked for a public, free version that keeps the roadmap, the chat and the saved roadmaps. No API key may be needed.

## Goals / Non-Goals

**Goals:** a useful roadmap for any IU Bloomington major with no server; free-form interests matched by meaning; common edits by typing.

**Non-Goals:** degree audits, prerequisites, open-ended questions, an AI model in the browser (the lead declined the 1–2GB option).

## Decisions

### Decision: Rules run in the browser, in `shared/`
`buildRoadmap` and `replyToChat` live in `shared/rules.ts` and take a `Ranker`, so tests use keyword matching and the browser uses the model. Reason: no server means free static hosting, and `shared/` keeps them next to `checkPlan`.

### Decision: Precomputed course vectors, query embedded in the browser
`scripts/collect/vectors.ts` embeds every course (title plus the first 300 characters of its description) with all-MiniLM-L6-v2 at q8, stores int8 vectors in catalog order, and maps each program name to the two closest department centroids. The browser embeds only the student's text. Reason: embedding 6,601 courses in a browser takes minutes; one query takes milliseconds. Rerun the script whenever `courses.json` changes; the browser rejects a vector file whose size doesn't match the catalog.

### Decision: Fill order and limits
Per semester: counselor codes (in order, skipping classes already taken), two major classes (lowest level first), GenEd gaps (enough per semester to cover every remaining area by graduation; an area with no class that fits is retried the next semester), one interest class, one minor class, then major and interest classes until the load is full. Load comes from the quiz (minus 3 credits at 20+ hours of other commitments; 6 in summer). Suggestions stay at 100–200 level before the junior year, skip topics, independent study and variable-credit courses, and skip honors courses unless the student is in Hutton Honors (who get a small boost toward them). Titles matching what the student wants to keep to a minimum are skipped, except for a GenEd area they still need. Planning stops at 120 credits counting IU classes taken plus the lower end of the credit they brought in. GenEd areas they finished are skipped; World Languages is skipped with no language and filled with their chosen language when the catalog has it. The dream job counts twice in the matcher's query, and med, law, grad school and business goals add their own words. Med, law and grad school students get a research or methods class in each of their last two semesters with classes, placed before filler so the credit cap can't crowd it out. Codes with several catalog matches go to Ask your advisor with the candidates.

### Decision: Chat by phrase rules
Order of checks: why, move, drop, swap or easier, lighter, graduation, GenEd, credits, add. Unmatched messages get the list of supported requests. Reason: predictable, instant and free; the help text keeps students on supported phrasing.

### Decision: GitHub Pages
A workflow builds with `BASE_PATH=/crimson-path/` after `npm run check` and deploys `dist/`. Reason: free, already where the repo lives, no new account.

### Decision: Semester tabs and a quieter IU look
The vertical path got long once plans ran to graduation, so semesters became tabs (WAI-ARIA tabs pattern, all panels rendered and hidden so print shows every semester). The tab strip is the one bold element: the selected tab fills crimson and every tab carries a load meter. Everything else uses IU Cream (#EEEDEB) panels, white cards and thin lines; suggested classes use an open crimson ring instead of blue, so crimson is the only accent. Reason: the lead asked for a shorter, cleaner, trendier page in IU colors.

### Decision: Course map as a focused card tree
The first radial version crowded labels and couldn't fit course titles, so the map is a left-to-right tree of HTML cards (code, credits, two-line title) over SVG curves, laid out by the component itself with no package. Selecting a class makes it the root of the view; its ancestors move into a breadcrumb path, so the canvas holds one class and what grew from it. The whole map stops at the plan's classes and shows a +N count where more grew. Columns shrink to fit the stage (never under 200px apart); below 600px the map becomes an indented outline. Cards glide to new positions and edges morph (CSS `d` transitions where supported). Related classes come from the same matcher with the picked class's text as the query; replacements use all picks together, so the map leans further toward the student's choices with each pick. The map saves in `SavedRoadmap.map`, so it survives reloads with the roadmap. Picks become a new saved roadmap rather than replacing the current one, so nothing is lost. Motion: a new branch draws in and its node pops, as a response to the student's pick.

### Decision: App shell in the style of 2026 work tools
The lead found the stacked page overwhelming and asked for a collapsible chat panel, smooth transitions, a map that fits on screen, breadcrumbs, and Linear-style minimal type and icons. Following Linear's 2026 refresh (dimmer sidebar so content leads, compact tabs, softer separators) and the 2026 pattern of an assistant you open and dismiss plus a ⌘K menu, the page became a three-column grid: sidebar (288px, or a 52px rail), main view, and a 344px details panel that slides in by animating `grid-template-columns`. The plan, map and progress moved into separate views so each screen has one job. Icons are hand-drawn inline SVG on a 24px grid at 1.6 stroke (`web/icons.tsx`) rather than a package. Inter replaces Libre Franklin. View changes use `document.startViewTransition` with `flushSync`, falling back to an instant change. The whole map became a mind map centered on the student (balanced left and right) scaled to fit, since a one-sided tree couldn't fit; map state moved into `useCourseMap` so the breadcrumb and details panel share it. Sources: linear.app/changelog/2026-03-12-ui-refresh, linear.app/now/behind-the-latest-design-refresh.

### Decision: Fill the page
The lead found too much empty space. Views dropped their 1000px caps, and the Semesters view gained an at-a-glance column (all semesters, credits, GenEd areas) beside the classes, using a container query on the content area so it moves below the list whenever the details panel or a small screen leaves too little room. Rows show each class's reason under its title, and Progress adds a semester-by-semester credit chart. The Credits and GenEd cards are shared between Semesters and Progress.

### Decision: Final polish, from a short review panel
For the last pass the lead asked for a name field, a "why it helps" panel, and less monotone color without overdoing it. Design, student, accessibility, engineering and product views agreed on: IU Cream (#f4f1ea, warmed) for the sidebar and the welcome panel; one muted hue per GenEd area so color carries meaning (always with the area's name, dark text on light tints); a faint crimson glow behind the welcome screen; colored icons in the Progress stats. The name is optional, lives on the welcome screen so the quiz stays at 16 questions, and shows as an initials badge in the sidebar. Print or save as PDF reuses the existing print styles as a stand-in for the unbuilt export (task group 6 of the rebuild change). The project's CLAUDE.md got its check commands, request path and file map.

### Decision: Brighter colors and an explicit theme
The lead asked for a more vibrant red and blue, a white background, and dark mode as an option. Crimson moved from #990000 to #d0102c (still IU's hue, brighter on screens; white text on it stays above 4.5:1) and suggestion blue from #2f6db0 to #1f6feb. Dark mode no longer follows `prefers-color-scheme`; it applies only when `data-theme="dark"` is set on `<html>` by the toggle (`web/theme.ts`, saved in localStorage, read by an inline script in `index.html` before first paint). Dark mode uses #ff4458 and #4d94ff so both stay vivid on the dark surfaces.

### Decision: A path for a logo, and renaming in plain sight
The block "I" stood in for a brand mark; the lead asked for something more engaging, like a curvy path. The mark is an "I" for Indiana with straight top and bottom bars and a squiggly stem of tight waves, on the crimson tile (the lead asked for a plain I with the straight line made curvy and fun; wide S-curves read as S or Σ, so the stem stays vertical overall and wiggles) (one shared `web/Logo.tsx` plus the same SVG as the favicon). It draws itself once on load, then stays still. Roadmap names were already editable but nothing said so, so the title got a Rename button, the switcher a Rename action per roadmap, and ⌘K a Rename command; blank names fall back to "Untitled roadmap".

### Decision: Counselor suggestions collapse, dated by build
The lead asked for the counselor's suggestions on Progress to start collapsed, with a date and a way to reveal them. The notes themselves carry no date, and `savedAt` changes on every edit, so a saved roadmap gets an optional `builtAt` set once when it's built; roadmaps saved before this fall back to `savedAt`. The collapse is a native `<details>`, so it needs no state and works from the keyboard. Pasted interests collapse the same way (the lead asked for this after first keeping them open), with "Show N points" since they're the student's own words, not suggestions.

### Decision: A chat that answers what students ask, still without AI
The lead found the chat wasn't adapting to questions: career goals, "what is X", "which semester is hardest", "what first", "make fall heavier" and greetings all got the same help text. The lead chose to keep the free rules planner over hosting Claude (which needs a server holding a key and costs money per message). New phrase rules cover those questions; career questions rank the catalog by the goal and suggest three classes at the student's level, and "add the first one" or "add it" reads the codes in the last reply from the chat history the request already carries. Internships, clubs and minors get a pointer to career services, the advisor or Your answers instead of a guess. Unusual phrasings still fall through to the help list.

### Decision: Nothing past graduation
Chat could add or move classes into any future term, so a student graduating in Spring 2028 could end up with a Fall 2029. Chat now refuses terms after the graduation term and says why. A saved roadmap that runs past graduation (the student moved it earlier in Your answers) has those classes spread into the remaining semesters when it opens, lightest first, rather than dropped (the lead's choice) or piled into the last semester (a first try put 44.5 credits there). Those semesters can end up above the student's load; Progress already flags that.

## Risks / Trade-offs

- [Model download blocked or slow] → keyword matching takes over, logged as `matcher_fallback`.
- [Department mapping is by meaning] → a few programs map to a neighbor department; the advisor note on every screen stands.
- [Phrase rules miss phrasings] → the fallback reply lists what works.
