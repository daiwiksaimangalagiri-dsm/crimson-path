# Crimson Path setup

How to get Crimson Path running on a new machine. Every tool, install and secret the project uses is listed here. Update this file in the same commit as any install or configuration change.

Status (2026-11-28): the prototype is live at https://daiwiksaimangalagiri-dsm.github.io/crimson-path/ (start from the beginning with `?start`). It runs free in the browser with no API key. The plans are in `openspec/changes/rebuild-crimsonpath-prototype/` and `openspec/changes/free-rules-planner/`.

**What's built:** welcome screen with an optional name, 16-question quiz with editable answers, classes taken, roadmap builder (counselor notes or interests), Semesters, Course map and Progress views, the assistant chat, class details, saved roadmaps with rename and delete, ⌘K command menu, light and dark themes, print or save as PDF.
**Not built yet:** clubs, events and internships data (rebuild tasks 5.x), Save to Google Drive (6.2), and a live Claude run with a real key (3.2).

## 1. Prerequisites

| Tool | Version checked | Why | Install | Verify |
|---|---|---|---|---|
| Node.js | 24.16.0 | Runs the frontend tooling and the server (runs `.ts` directly) | https://nodejs.org or `brew install node@24` | `node --version` |
| npm | 11.13.0 | Package manager (comes with Node) | with Node | `npm --version` |
| git | 2.50.1 | Version control | `xcode-select --install` | `git --version` |
| GitHub CLI | 2.102.0 | Clone and push | `brew install gh` then `gh auth login` | `gh auth status` |
| OpenSpec | 1.14.0 | Specs, designs, tasks | `npm install -g @fission-ai/openspec@1.14.0` | `openspec --version` |
| Google Chrome | any current | Browser tests and Playwright MCP | https://google.com/chrome | opens |
| Claude Code | current | AI pair; runs the `lead` agent | https://claude.com/claude-code | `claude --version` |
| Swift (Xcode Command Line Tools) | 6.3.3 | Reads the PDF bulletins with macOS's built-in PDFKit when collecting degree requirements. Only needed to re-collect; the site doesn't use it | `xcode-select --install` | `swiftc --version` |

Machine used for these versions: macOS 26 (Darwin 25.6.0).

## 2. Get the code

```bash
gh repo clone daiwiksaimangalagiri-dsm/crimson-path
cd crimson-path
```

## 3. Secrets

The repo is public. Secrets go in `.env`, which git ignores. Never commit it.

| Variable | Needed for | Where to get it |
|---|---|---|
| `ANTHROPIC_API_KEY` | Optional. Only for the Claude planner (each call is billed); the default free planner needs no key | https://console.anthropic.com → API keys |
| `VITE_PLANNER` | Optional. Set to `claude` to build with Claude instead of the free planner (needs `ANTHROPIC_API_KEY` and `npm run dev`) | Leave unset for the free planner, which needs no key |
| `VITE_GOOGLE_CLIENT_ID` | Optional. Shows "Save to Google Drive" | Google Cloud setup, section 6 |

`.env.example` lists them all.

## 4. Install, run, check

```bash
npm ci                  # installs the exact versions in package-lock.json
npm run dev             # app on http://localhost:5173 (free planner); also starts the optional Claude server on PORT (default 8787)
npm run check           # strict type check + unit tests (52); must pass before any commit
npm run e2e             # one browser walk through the whole app in Google Chrome (about 35s)
npm run build           # static site in dist/ (GitHub Pages builds with BASE_PATH=/crimson-path/)
```

`npm run e2e` starts Vite by itself and saves screenshots (375px and 1280px, light and dark) to `e2e/.results/`, which git ignores. Look at them after any UI change. It blocks huggingface.co so it runs offline on keyword matching; check the real matcher by hand on the live site.

Packages (exact versions, pinned in `package-lock.json`):

| Package | Version | Why |
|---|---|---|
| react, react-dom | 19.3.1 | UI |
| zod | 4.6.7 | Parses every request, the AI's answer and saved profiles |
| @anthropic-ai/sdk | 1.10.0 | Calls Claude from the server (newest release at least 7 days old at install) |
| @huggingface/transformers | 4.3.2 | Runs the free planner's matching model (all-MiniLM-L6-v2) in the browser, and precomputes course vectors in `scripts/collect/vectors.ts`. Approved 2026-11-28: 4.3M weekly downloads, 5 maintainers |
| vite, @vitejs/plugin-react | 8.3.8, 6.3.0 | Dev server and build |
| typescript | 7.0.2 | Strict type check (`tsc --noEmit`) |
| vitest | 5.1.1 | Unit tests (5.1.2 was a day old at install) |
| @testing-library/react, @testing-library/dom, jsdom | 16.3.3, 10.4.2, 31.0.1 | Component tests |
| @playwright/test | 1.65.1 | Browser test |
| @types/react, @types/react-dom, @types/node | 19.3.0, 19.3.0, 24.19.2 | Type definitions only |

The server runs TypeScript directly with Node 24, so it needs no build step. Imports inside `server/` and `shared/` use `.ts` extensions for that reason.

## 5. Claude Code for this repo

- Project MCP server `playwright-chrome` (`.mcp.json`) asks for approval the first time you open Claude Code here. Approve it.
- Lead workflow: `claude --agent lead` runs the active OpenSpec change's tasks, delegates to subagents, and pushes each milestone. Defined in `.claude/agents/lead.md`.
- OpenSpec commands: `/opsx:propose`, `/opsx:apply`, `/opsx:archive`.

## 6. Google Drive export (optional)

Not built yet (rebuild task 6.2); Print or save as PDF covers export for now. Outline for whoever builds it: create a Google Cloud project, enable the Drive API, configure the OAuth consent screen (External, testing), create a Web client ID with origin `http://localhost:5173`, and put it in `.env` as `VITE_GOOGLE_CLIENT_ID`.

## 7. Data sources

| File | Source | How it's refreshed |
|---|---|---|
| `shared/data/courses.json` | 7,302 IU Bloomington undergrad courses: the original catalog paste (3,407), 3,196 from IU's public course API, and 699 degree options that only the 2026–27 bulletins describe (College course details, Luddy course listings, Kelley course lines), with official credits and 2026–27 GenEd areas from gened.indiana.edu | `node scripts/collect/courses.ts` (keeps every original course; no login; fails loudly if sources change). Order after a new bulletin year: `requirements.ts`, then `courses.ts`, then `vectors.ts`, then `requirements.ts` again |
| `shared/data/programs.json` | IU Bloomington majors (IU's public degree API) and minors (College of Arts and Sciences bulletin, including minors from other schools) | `node scripts/collect/programs.ts` (no login; fails loudly if the sources change) |
| `shared/data/terms.json` | Known term dates (Spring 2027 only so far) | Edit by hand from the Registrar's academic calendar |
| `web/public/course-vectors.bin`, `shared/data/program-depts.json` | Meaning vectors for every course, and each major's and minor's two closest departments | `node scripts/collect/vectors.ts` after any change to `courses.json` (downloads the ~25MB model once; about 30 seconds) |
| `web/public/requirements.json` | 2026–27 degree requirements for 382 programs: every College of Arts and Sciences major, minor and certificate (bulletin.college.indiana.edu, 274 program pages plus track pages), Luddy majors, minors and certificates (bulletins.iu.edu/iub/sice), and Kelley majors, co-majors, minors, certificates and the BIDS joint degree (bulletin.kelley.iu.edu). Loaded by the browser only when needed (767 KB, 83 KB compressed) | `node scripts/collect/requirements.ts` (no login; downloads pages once into `scripts/collect/raw/bulletins/`, add `--refresh` to download again; prints unmatched quiz programs to `scripts/collect/raw/report.txt` and parse-audit flags to `scripts/collect/raw/audit.txt`; what each flag means is in `openspec/changes/degree-requirements/audit.md`). Mac only, for the PDF step |
| Education, Music, O'Neill, Public Health requirements | 2026–27 PDF bulletins on bulletins.iu.edu | Read by the same command (text cached next to each PDF). Only hand-checked programs ship: 49 so far, none from Music; the list and reasons are in `openspec/changes/degree-requirements/pdf-check.md`. To ship another, check it against the PDF and add its id to `PDF_CHECKED` in the collector |
| `web/public/clubs.json`, `web/public/club-vectors.bin` | 939 active IU Bloomington student organizations from beINvolved's public listing (beinvolved.indiana.edu): name, short summary, categories, page link and logo id, plus meaning vectors for matching. Logos aren't copied: the browser loads them from beINvolved's image host (se-images.campuslabs.com) with no referrer | `node scripts/collect/clubs.ts` (no login; downloads the ~25MB model once; fails loudly if the listing changes) |
| Events, internships | Planned: beINvolved, IU events, Handshake exports | Not collected yet (rebuild tasks 5.1–5.3); the app sends these to Ask your advisor |

## 7b. Free planner and public site

The app builds roadmaps with the free rules planner (`shared/rules.ts`) by default. It runs in the browser and needs no API key. To use Claude locally instead, set `VITE_PLANNER=claude` and `ANTHROPIC_API_KEY` in `.env`, then run `npm run dev`.

- `npm run build` writes the static site to `dist/`. `BASE_PATH=/crimson-path/ npm run build && npx vite preview` previews it as GitHub Pages serves it.
- `.github/workflows/pages.yml` publishes to https://daiwiksaimangalagiri-dsm.github.io/crimson-path/ on every push to `main`, after `npm run check` passes.
- One-time setup, done by the repo owner: GitHub → Settings → Pages → Source: GitHub Actions. Or run `gh api -X POST repos/daiwiksaimangalagiri-dsm/crimson-path/pages -f build_type=workflow`.
- The first build on a visitor's browser downloads the matching model from huggingface.co. If that fails, the planner falls back to keyword matching and logs `matcher_fallback` in the browser console.

## 7c. A tour of the app, for demos

1. Open `/?start`, type a name, and answer the quiz (number keys pick answers, Enter moves on).
2. Add a class you've taken, then choose Try sample notes and Build my roadmap.
3. Semesters: pick a semester tab, select a class to open its details, move it with the Semester field.
4. Assistant (left sidebar): try "Make it lighter" or "add a photography class in fall 2027".
5. Course map: pick a class to grow related ones, follow the breadcrumb back, then Make my picks a roadmap.
6. Progress: credits, GenEd areas, advisor questions. Press ⌘K for anything else, and the moon icon for dark mode.

Everything a student enters stays in their browser's localStorage (`crimsonpath_profile_v4`, `crimsonpath_roadmaps_v1`, `crimsonpath_theme`, `crimsonpath_sidebar`). Nothing is sent to a server unless `VITE_PLANNER=claude`.

## 8. Troubleshooting

- A new roadmap looks generic, or the console shows `matcher_fallback`: the model couldn't load (offline, or huggingface.co blocked). The next build retries. If it says the vector file doesn't match the catalog, rerun `node scripts/collect/vectors.ts`.
- The site opens on an old roadmap instead of the welcome screen: that browser has saved answers. Use `?start`, a private window, or Your profile → Start over.
- Blank page and 404s for `/api.ts` in the browser: the Vite proxy must match `/api/`, not `/api`, or it forwards the frontend's own `api.ts` to the server.
- With `VITE_PLANNER=claude`, a roadmap says the server has no Claude API key: add `ANTHROPIC_API_KEY` to `.env` and restart `npm run dev`.
