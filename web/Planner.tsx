import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import termRows from "../shared/data/terms.json" with { type: "json" };
import { catalog, firstNum, GENED_AREAS, genedOf, norm } from "../shared/catalog.ts";
import { upcomingTerms } from "../shared/programs.ts";
import { creditsEarned, fitToGrad, moveClass, planTerms } from "../shared/rules.ts";
import type { ChatMessage, Mode, Plan, Profile, SavedRoadmap } from "../shared/schemas.ts";
import { createRoadmap, deleteSavedRoadmap, getRequirements, listSavedRoadmaps, updateSavedRoadmap } from "./api.ts";
import { programsFor, statusOf, type GroupStatus, type Program, type Requirements } from "../shared/requirements.ts";
import { initials as clubInitials, logoUrl, type ClubPick } from "../shared/clubs.ts";
import { Assistant } from "./Assistant.tsx";
import { CommandMenu, type Command } from "./CommandMenu.tsx";
import { CourseMapView, trail, useCourseMap, type CourseMapState } from "./CourseMap.tsx";
import { Icon, type IconName } from "./icons.tsx";
import { Logo } from "./Logo.tsx";
import { getRanker } from "./semantic.ts";

const SAMPLE_NOTES = `Career coach meeting, Nov 20
- Student is an Informatics major interested in UX design and user research.
- Take INFO-I 201 next semester; it builds on INFO-I 101.
- Take CSCI-C 200 to get comfortable with programming, since a lot of UX roles want some coding.
- For research skills, take PSY-P 101.
- Coach also recommended INFO-H 400 for the design side.
- Look into a statistics class for next fall to help with analyzing survey data.
- Join a UX club and add a writing class at some point.`;
const SAMPLE_INTERESTS = "I love sports and numbers. I'd like to work in sports analytics or in marketing for a pro team. I'm also curious about photography and want at least one creative class. I'd rather avoid heavy coding.";
const TERM_SHORT = new Map(termRows.map((t) => [t.term, t.short]));
const DEGREE_CREDITS = 120;

type Built = SavedRoadmap;
type View = "semesters" | "map" | "progress";
type Selected = { code: string; from: "plan" | "map" } | null;
const VIEWS: { id: View; label: string; icon: IconName; key: string }[] = [
  { id: "semesters", label: "Semesters", icon: "calendar", key: "1" },
  { id: "map", label: "Course map", icon: "map", key: "2" },
  { id: "progress", label: "Progress", icon: "gauge", key: "3" },
];

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const course = (code: string) => catalog.byCode.get(norm(code))?.[0];
const creditsIn = (items: { credits: string }[]) => items.reduce((a, i) => a + firstNum(i.credits), 0);
// "World Cultures" -> "world-cultures": the hook for each GenEd area's color in styles.css.
const areaKey = (area: string): string => area.toLowerCase().replace(/&/g, "").replace(/\s+/g, "-");
const targetOf = (p: Profile) => Number(p.credits.match(/\d+/g)?.at(-1) ?? 15);

// Animates a state change with the View Transitions API where the browser has it.
export function transition(change: () => void): void {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (typeof document.startViewTransition !== "function" || reduce) return change();
  document.startViewTransition(() => flushSync(change));
}

// The sidebar's open state is a per-browser convenience; private windows may block storage.
const SIDEBAR = "crimsonpath_sidebar";
function readSidebar(): boolean {
  try { return localStorage.getItem(SIDEBAR) !== "closed"; } catch { return true; }
}
function writeSidebar(open: boolean): void {
  try { localStorage.setItem(SIDEBAR, open ? "open" : "closed"); } catch { /* storage blocked: the sidebar still toggles for this visit */ }
}

export function nextDeadline(plan: Plan, now: Date): { days: number; label: string } | null {
  let best: { d: Date; label: string } | null = null;
  for (const it of plan.semesters.flatMap((t) => t.items)) {
    const m = /([A-Z][a-z]{2,8}\.? \d{1,2}, \d{4})/.exec(it.deadline);
    if (!m?.[1]) continue;
    const d = new Date(m[1].replace(".", ""));
    if (!Number.isNaN(d.getTime()) && d >= now && (!best || d < best.d)) best = { d, label: m[1] };
  }
  return best && { days: Math.ceil((best.d.getTime() - now.getTime()) / 86400000), label: best.label };
}

// Credits already earned (IU classes plus credit brought in) and planned, plus regular semesters left until graduation.
export function progressOf(plan: Plan, profile: Profile, now: Date) {
  const taken = creditsEarned(profile);
  const planned = creditsIn(plan.semesters.flatMap((t) => t.items));
  const terms = upcomingTerms(now, 20);
  const end = terms.indexOf(profile.gradTerm);
  const left = end < 0 ? null : terms.slice(0, end + 1).filter((t) => !t.startsWith("Summer")).length;
  return { taken, planned, left };
}

// Classes per GenEd area, from classes already taken and classes in this plan.
export function genedCoverage(plan: Plan, profile: Profile) {
  const taken = profile.taken.flatMap((c) => genedOf(course(c) ?? { attributes: "" }));
  const planned = plan.semesters.flatMap((t) => t.items.flatMap((i) => i.gened));
  return GENED_AREAS.map((area) => ({
    area, done: profile.genedDone.includes(area), skipped: area === "World Languages" && profile.language === "No language classes",
    taken: taken.filter((a) => a === area).length, planned: planned.filter((a) => a === area).length,
  }));
}

// The semester whose classes changed between two plans, so the view can jump to it.
function changedTerm(before: Plan, after: Plan): string | undefined {
  const sig = (t?: { items: { code: string }[] }) => t?.items.map((i) => i.code).join() ?? "";
  return after.semesters.find((t) => sig(t) !== sig(before.semesters.find((x) => x.term === t.term)))?.term;
}

export function Planner({ profile, onRetake, onEditTaken, onStartOver, onEditAnswer, onRename, themeButton, theme, onToggleTheme }: {
  profile: Profile; onRetake: () => void; onEditTaken: () => void; onStartOver?: () => void; onEditAnswer?: (questionId: string) => void; onRename?: (name: string) => void;
  themeButton?: ReactNode; theme?: "light" | "dark"; onToggleTheme?: () => void;
}) {
  const [saved, setSaved] = useState<Built[]>(listSavedRoadmaps);
  const [built, setBuilt] = useState<Built | null>(() => saved[0] ?? null);
  const [view, setView] = useState<View>("semesters");
  const [term, setTerm] = useState(built?.plan.semesters[0]?.term ?? "");
  const [selected, setSelected] = useState<Selected>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(readSidebar);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [modal, setModal] = useState<"composer" | "profile" | "commands" | null>(null);
  const chatInput = useRef<HTMLTextAreaElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  // Opens a roadmap (if it isn't open) and puts the cursor in its name, ready to type.
  const rename = (r?: Built) => {
    if (r && r.id !== built?.id) open(r);
    setTimeout(() => { titleInput.current?.focus(); titleInput.current?.select(); }, 260);
  };
  useEffect(() => { void getRanker(); }, []); // start loading the course matcher right away

  // Every change to the open roadmap saves in this browser at once.
  const keep = (r: Built) => {
    const next = { ...r, savedAt: new Date().toISOString() };
    setBuilt(next);
    setSaved(updateSavedRoadmap(next));
  };
  // A roadmap never runs past graduation: classes after it (say the graduation term moved earlier) join the last semester left.
  useEffect(() => {
    if (!built) return;
    const plan = fitToGrad(built.plan, profile);
    if (plan !== built.plan) keep({ ...built, plan });
  }, [built?.id, profile.gradTerm]); // only on open and when graduation changes, not on every edit
  const open = (r: Built, v: View = "semesters") => transition(() => {
    setBuilt(r);
    setView(v);
    setTerm(r.plan.semesters[0]?.term ?? "");
    setSelected(null);
    setIsDrawerOpen(false);
  });
  const remove = (id: string) => {
    const list = deleteSavedRoadmap(id);
    setSaved(list);
    if (built?.id === id) {
      const next = list[0];
      if (next) open(next);
      else transition(() => { setBuilt(null); setSelected(null); });
    }
  };
  const go = (v: View) => transition(() => { setView(v); setSelected(null); setIsDrawerOpen(false); });
  const toggleSidebar = () => setIsSidebarOpen((o) => { writeSidebar(!o); return !o; });
  const focusChat = () => { setIsSidebarOpen(true); setIsDrawerOpen(true); writeSidebar(true); setTimeout(() => chatInput.current?.focus(), 220); };

  const cm = useCourseMap(built, profile, keep, (r) => { keep(r); open(r); });

  const onReply = (chat: ChatMessage[], plan: Plan | null) => {
    if (!built) return;
    keep({ ...built, chat, plan: plan ?? built.plan });
    const t = plan && changedTerm(built.plan, plan);
    if (t) transition(() => setTerm(t));
  };

  // Keyboard: ⌘K commands, [ sidebar, 1–3 views, Escape closes the top layer.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setModal((m) => (m === "commands" ? null : "commands")); return; }
      if (e.key === "Escape") { if (modal) setModal(null); else if (selected) setSelected(null); else setIsDrawerOpen(false); return; }
      const t = e.target;
      if (modal || e.metaKey || e.ctrlKey || e.altKey || (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
      if (e.key === "[") toggleSidebar();
      const v = VIEWS.find((x) => x.key === e.key);
      if (v && built) go(v.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const commands: Command[] = [
    ...(built ? VIEWS.map((v) => ({ id: v.id, label: `Go to ${v.label.toLowerCase()}`, group: "Views", icon: v.icon, hint: v.key, run: () => go(v.id) })) : []),
    ...(built ? [{ id: "rename", label: "Rename this roadmap", group: "Actions", icon: "edit" as const, keywords: "name title", run: () => rename() }] : []),
    { id: "new", label: "New roadmap", group: "Actions", icon: "plus", keywords: "build create", run: () => setModal("composer") },
    { id: "chat", label: "Ask the assistant", group: "Actions", icon: "sparkle", keywords: "chat change", run: focusChat },
    { id: "sidebar", label: isSidebarOpen ? "Collapse sidebar" : "Expand sidebar", group: "Actions", icon: "sidebar", hint: "[", run: toggleSidebar },
    ...(built ? [{ id: "print", label: "Print or save as PDF", group: "Actions", icon: "notes" as const, keywords: "export download pdf share", run: () => { transition(() => { setView("semesters"); setSelected(null); }); setTimeout(() => window.print(), 300); } }] : []),
    ...(onToggleTheme ? [{ id: "theme", label: theme === "dark" ? "Switch to light mode" : "Switch to dark mode", group: "Actions", icon: (theme === "dark" ? "sun" : "moon") as IconName, keywords: "theme dark light appearance", run: onToggleTheme }] : []),
    { id: "answers", label: "Edit your answers", group: "Actions", icon: "user", keywords: "quiz questions profile change", run: () => setModal("profile") },
    { id: "retake", label: "Retake the quiz", group: "Actions", icon: "undo", keywords: "profile questions", run: onRetake },
    { id: "taken", label: "Edit classes taken", group: "Actions", icon: "list", run: onEditTaken },
    ...(onStartOver ? [{ id: "start", label: "Start over from the welcome screen", group: "Actions", icon: "arrowRight" as const, keywords: "beginning intro home quiz", run: onStartOver }] : []),
    ...saved.map((r) => ({ id: `open-${r.id}`, label: r.name || "Untitled roadmap", group: "Roadmaps", icon: "route" as const, run: () => open(r) })),
  ];

  const selectedItem = selected && built?.plan.semesters.flatMap((t) => t.items.map((i) => ({ ...i, term: t.term }))).find((i) => i.code === selected.code);
  const select = (code: string, from: "plan" | "map") => setSelected({ code, from });

  return (
    <div className={`app${isSidebarOpen ? "" : " collapsed"}${isDrawerOpen ? " drawer" : ""}${selected ? " inspecting" : ""}`}>
      <Sidebar built={built} saved={saved} view={view} profile={profile} isOpen={isSidebarOpen}
        onToggle={toggleSidebar} onView={go} onOpen={open} onDelete={remove} onRename={rename} onNew={() => setModal("composer")} onProfile={() => setModal("profile")}
        onChat={focusChat} themeButton={themeButton}>
        <Assistant built={built} profile={profile} onReply={onReply} inputRef={chatInput} />
      </Sidebar>
      <div className="scrim" onClick={() => setIsDrawerOpen(false)} aria-hidden="true" />

      <main className="main">
        <TopBar built={built} view={view} term={term} cm={cm} profile={profile}
          onMenu={() => setIsDrawerOpen(true)} onView={go} onCommands={() => setModal("commands")} />
        <div className="content">
          {!built
            ? <div className="empty-wrap"><Composer profile={profile} onBuilt={(r) => { keep(r); open(r); }} title={profile.name ? `${profile.name}, build your first roadmap` : "Build your first roadmap"} /></div>
            : (
              <>
                <PageHeader built={built} onChange={keep} inputRef={titleInput} />
                {view === "semesters" && <SemestersView built={built} profile={profile} term={term} selected={selected?.code ?? null}
                  onTerm={(t) => transition(() => setTerm(t))} onSelect={(c) => select(c, "plan")} onProgress={() => go("progress")}
                  onClubs={(clubs) => keep({ ...built, plan: { ...built.plan, clubs } })} />}
                {view === "map" && <CourseMapView cm={cm} profile={profile} selected={selected?.from === "map" ? selected.code : null} onSelect={(c) => select(c, "map")} />}
                {view === "progress" && <ProgressView built={built} profile={profile} onClubs={(clubs) => keep({ ...built, plan: { ...built.plan, clubs } })} />}
              </>
            )}
        </div>
      </main>

      <Inspector built={built} profile={profile} selected={selected} item={selectedItem ?? null} cm={cm} onClose={() => setSelected(null)}
        onPlan={(plan, t) => { if (!built) return; keep({ ...built, plan }); if (t) setTerm(t); }} />

      {modal === "composer" && (
        <Modal label="New roadmap" onClose={() => setModal(null)}>
          <Composer profile={profile} onBuilt={(r) => { setModal(null); keep(r); open(r); }} title="New roadmap" onCancel={() => setModal(null)} />
        </Modal>
      )}
      {modal === "profile" && (
        <Modal label="Your answers" onClose={() => setModal(null)}>
          <ProfilePanel profile={profile} onRetake={onRetake} onEditTaken={onEditTaken} onStartOver={onStartOver} onEditAnswer={onEditAnswer} onRename={onRename} />
        </Modal>
      )}
      {modal === "commands" && <CommandMenu commands={commands} onClose={() => setModal(null)} />}
    </div>
  );
}

// ---- Sidebar ----

function Sidebar({ built, saved, view, profile, isOpen, onToggle, onView, onOpen, onDelete, onRename, onNew, onProfile, onChat, themeButton, children }: {
  built: Built | null; saved: Built[]; view: View; profile: Profile; isOpen: boolean; onToggle: () => void; onView: (v: View) => void;
  onOpen: (r: Built) => void; onDelete: (id: string) => void; onRename: (r: Built) => void; onNew: () => void; onProfile: () => void; onChat: () => void; themeButton?: ReactNode; children: ReactNode;
}) {
  const [isSwitching, setIsSwitching] = useState(false);
  return (
    <aside className="sidebar" aria-label="Sidebar">
      <div className="sb-top">
        <Logo />
        <span className="sb-brand hide-rail">CrimsonPath</span>
        <button type="button" className="icon-btn sb-toggle" onClick={onToggle} aria-label={isOpen ? "Collapse sidebar" : "Expand sidebar"} title="Toggle sidebar  [">
          <Icon name="sidebar" />
        </button>
      </div>

      {built && (
        <div className="switcher hide-rail">
          <button type="button" className="switch-btn" aria-label="Switch roadmap" aria-expanded={isSwitching} onClick={() => setIsSwitching((s) => !s)}>
            <Icon name="route" /><span className="ellipsis">{built.name || "Untitled roadmap"}</span><Icon name="chevronDown" size={14} />
          </button>
          {isSwitching && (
            <>
              <div className="menu-scrim" onClick={() => setIsSwitching(false)} aria-hidden="true" />
              <div className="menu" role="menu" aria-label="Saved roadmaps">
                <p className="menu-label">Saved in this browser</p>
                {saved.map((r) => (
                  <div key={r.id} className={`menu-row${r.id === built.id ? " on" : ""}`}>
                    <button type="button" role="menuitem" className="menu-item" onClick={() => { setIsSwitching(false); onOpen(r); }}>
                      <span className="ellipsis">{r.name || "Untitled roadmap"}</span><small>{day(r.savedAt)}</small>
                    </button>
                    <button type="button" className="icon-btn" aria-label={`Rename ${r.name || "Untitled roadmap"}`} title="Rename" onClick={() => { setIsSwitching(false); onRename(r); }}><Icon name="edit" size={14} /></button>
                    <button type="button" className="icon-btn" aria-label={`Delete ${r.name || "Untitled roadmap"}`} title="Delete" onClick={() => onDelete(r.id)}><Icon name="trash" size={14} /></button>
                  </div>
                ))}
                <button type="button" role="menuitem" className="menu-item new" onClick={() => { setIsSwitching(false); onNew(); }}><Icon name="plus" />New roadmap</button>
              </div>
            </>
          )}
        </div>
      )}

      <nav className="sb-nav" aria-label="Views">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" className="nav-item" aria-current={built && view === v.id ? "page" : undefined} disabled={!built}
            onClick={() => onView(v.id)} title={`${v.label}  ${v.key}`}>
            <Icon name={v.icon} /><span className="hide-rail">{v.label}</span><kbd className="hide-rail">{v.key}</kbd>
          </button>
        ))}
        <button type="button" className="nav-item" onClick={onNew} title="New roadmap"><Icon name="plus" /><span className="hide-rail">New roadmap</span></button>
        <button type="button" className="nav-item rail-only" onClick={onChat} title="Assistant" aria-label="Open the assistant"><Icon name="sparkle" /></button>
      </nav>

      <div className="sb-chat hide-rail">{children}</div>

      <div className="sb-foot">
        <button type="button" className="nav-item who" onClick={onProfile} title="Your profile" aria-label="Your profile">
          <span className="avatar" aria-hidden="true">{initials(profile)}</span>
          <span className="hide-rail who-text"><b className="ellipsis">{profile.name || "Your profile"}</b><small className="ellipsis">{profile.year}, {profile.major}</small></span>
        </button>
        {themeButton}
      </div>
    </aside>
  );
}

// Up to two initials from the name, or the major's first letter.
const initials = (p: Profile): string => (p.name ? p.name.split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2) : p.major[0] ?? "?").toUpperCase();


// ---- Top bar with breadcrumbs ----

function TopBar({ built, view, term, cm, profile, onMenu, onView, onCommands }: {
  built: Built | null; view: View; term: string; cm: CourseMapState; profile: Profile; onMenu: () => void; onView: (v: View) => void; onCommands: () => void;
}) {
  const crumbs: { label: string; run?: () => void }[] = !built
    ? [{ label: "New roadmap" }]
    : [
      { label: built.name || "Untitled roadmap", run: () => onView("semesters") },
      { label: VIEWS.find((v) => v.id === view)?.label ?? "", run: view === "map" ? () => cm.setFocus(null) : undefined },
      ...(view === "semesters" && term ? [{ label: term }] : []),
      ...(view === "map" && cm.focus ? [...trail(cm.map, cm.focus).map((c) => ({ label: c, run: () => cm.setFocus(c) })), { label: cm.focus }] : []),
    ];
  const prog = built && progressOf(built.plan, profile, new Date());
  const pct = prog ? Math.min((prog.taken + prog.planned) / DEGREE_CREDITS, 1) : 0;
  return (
    <header className="topbar">
      <button type="button" className="icon-btn only-narrow" onClick={onMenu} aria-label="Open menu"><Icon name="menu" /></button>
      <nav className="crumbs" aria-label="Breadcrumb">
        <ol>
          {crumbs.map((c, i) => (
            <li key={`${i}-${c.label}`}>
              {i > 0 && <Icon name="chevronRight" size={13} className="sep" />}
              {c.run && i < crumbs.length - 1
                ? <button type="button" onClick={c.run}>{c.label}</button>
                : <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>}
            </li>
          ))}
        </ol>
      </nav>
      <div className="tb-right">
        {prog && (
          <span className="tb-credits" title={`${prog.taken} credits so far and ${prog.planned} planned, of ${DEGREE_CREDITS}`}>
            <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="10" cy="10" r="8" className="ring-bg" />
              <circle cx="10" cy="10" r="8" className="ring" strokeDasharray={`${pct * 50.3} 50.3`} transform="rotate(-90 10 10)" />
            </svg>
            {Math.round(prog.taken + prog.planned)}<span className="muted">/{DEGREE_CREDITS}</span>
          </span>
        )}
        <button type="button" className="tb-search" onClick={onCommands} aria-label="Open command menu">
          <Icon name="search" /><span className="hide-narrow">Search or jump to</span><kbd>⌘K</kbd>
        </button>
      </div>
    </header>
  );
}

function PageHeader({ built, onChange, inputRef }: { built: Built; onChange: (r: Built) => void; inputRef: RefObject<HTMLInputElement | null> }) {
  return (
    <div className="page-head">
      <div className="title-row">
        <input ref={inputRef} className="page-title" aria-label="Roadmap name" value={built.name} maxLength={80} placeholder="Name this roadmap"
          size={Math.max(built.name.length, 16)}
          onChange={(e) => onChange({ ...built, name: e.target.value })}
          onBlur={() => { if (!built.name.trim()) onChange({ ...built, name: "Untitled roadmap" }); }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur(); }} />
        <button type="button" className="icon-btn" aria-label="Rename this roadmap" title="Rename" onClick={() => { inputRef.current?.focus(); inputRef.current?.select(); }}>
          <Icon name="edit" size={14} />
        </button>
      </div>
      {built.plan.profile_summary && <p className="page-sub">{built.plan.profile_summary}</p>}
    </div>
  );
}

// ---- Semesters ----

function SemestersView({ built, profile, term, selected, onTerm, onSelect, onProgress, onClubs }: {
  built: Built; profile: Profile; term: string; selected: string | null; onTerm: (t: string) => void; onSelect: (code: string) => void; onProgress: () => void;
  onClubs: (clubs: ClubPick[]) => void;
}) {
  const { plan, mode } = built;
  const target = targetOf(profile);
  const current = plan.semesters.find((t) => t.term === term) ?? plan.semesters[0];
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  if (!current) return <p className="empty-note">No matching classes were found in the catalog. Ask your advisor which courses fit these goals.</p>;

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = plan.semesters.indexOf(current);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? plan.semesters.length - 1 : null;
    const t = next === null ? undefined : plan.semesters[Math.max(0, Math.min(next, plan.semesters.length - 1))];
    if (!t) return;
    e.preventDefault();
    onTerm(t.term);
    tabs.current[plan.semesters.indexOf(t)]?.focus();
  };

  return (
    <div className="sem-layout">
    <div className="semesters">
      <div className="term-strip" role="tablist" aria-label="Semesters" onKeyDown={onKey}>
        {plan.semesters.map((t, i) => {
          const cr = creditsIn(t.items);
          const on = t === current;
          const style: CSSProperties & Record<"--load", number> = { "--load": Math.min(cr / target, 1) };
          return (
            <button key={t.term} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`term-${i}`} aria-controls={`termpanel-${i}`}
              aria-selected={on} tabIndex={on ? 0 : -1} className={cr > target ? "over" : ""} style={style} onClick={() => onTerm(t.term)}>
              <span>{t.term}</span><small>{cr} cr</small><i aria-hidden="true" />
            </button>
          );
        })}
      </div>

      {plan.semesters.map((t, i) => {
        const cr = creditsIn(t.items);
        return (
          <section key={t.term} className="term-panel" role="tabpanel" id={`termpanel-${i}`} aria-labelledby={`term-${i}`} hidden={t !== current}>
            <header className="group-head">
              <h2>{t.term}</h2>
              <span className="muted">{TERM_SHORT.get(t.term) || "Dates: check One.IU"}</span>
              <span className={`g-load${cr > target ? " over" : ""}`}>{cr > target && <Icon name="alert" size={14} />}{cr} of {target} credits</span>
            </header>
            <ul className="rows">
              {t.items.map((it) => (
                <li key={it.code + it.name}>
                  <button type="button" className={`row${selected === it.code ? " sel" : ""}`} onClick={() => onSelect(it.code)}>
                    <i className={`dot ${it.origin === "counselor" ? "c" : "s"}`} aria-label={it.origin === "counselor" ? "Counselor's pick" : "Suggested for you"} />
                    <span className="code">{it.code}</span>
                    <span className="r-main"><span className="r-title cap">{it.name.toLowerCase()}</span><span className="r-why">{it.reason}</span></span>
                    <span className="r-tags">{it.gened.map((g) => <em key={g} data-area={areaKey(g)}>{g}</em>)}</span>
                    <span className="r-cr">{it.credits} cr</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <section className="card section clubs-card" aria-labelledby="sem-clubs">
        <header className="sec-head"><Icon name="user" /><h2 id="sem-clubs">Clubs</h2><span className="sec-meta">{clubsMeta(plan.clubs)}</span></header>
        <div className="sec-body"><ClubsList clubs={plan.clubs} onChange={onClubs} /></div>
        <p className="foot-note">{CLUBS_NOTE}</p>
      </section>

      <footer className="sem-foot">
        <span className="legend">
          {mode === "notes" && <span><i className="dot c" />Counselor's pick</span>}
          <span><i className="dot s" />Suggested for you</span>
        </span>
        <button type="button" className="text-btn" onClick={() => window.print()}><Icon name="notes" size={14} />Print or save as PDF</button>
        {plan.ask_advisor.length > 0 && (
          <button type="button" className="callout" onClick={onProgress}>
            <Icon name="alert" size={14} />{plan.ask_advisor.length} {plan.ask_advisor.length === 1 ? "thing" : "things"} to ask your advisor<Icon name="arrowRight" size={14} />
          </button>
        )}
      </footer>
    </div>
    <aside className="sem-aside" aria-label="Plan at a glance">
      <TimelineCard plan={plan} target={target} current={current.term} onTerm={onTerm} />
      <CreditsCard built={built} profile={profile} />
      <GenEdCard built={built} profile={profile} />
    </aside>
    </div>
  );
}

// Every semester at a glance: credits against the target, with the open one marked.
function TimelineCard({ plan, target, current, onTerm }: { plan: Plan; target: number; current: string; onTerm: (t: string) => void }) {
  return (
    <section className="card">
      <h2 className="card-title">All semesters</h2>
      <ul className="timeline">
        {plan.semesters.map((t) => {
          const cr = creditsIn(t.items);
          return (
            <li key={t.term}>
              <button type="button" className={t.term === current ? "on" : ""} onClick={() => onTerm(t.term)}>
                <span>{t.term}</span>
                <span className="tl-bar" aria-hidden="true"><i style={{ width: `${Math.min(cr / target, 1) * 100}%` }} className={cr > target ? "over" : ""} /></span>
                <span className="tl-cr">{cr} cr, {t.items.length} {t.items.length === 1 ? "class" : "classes"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---- Progress ----

function CreditsCard({ built, profile }: { built: Built; profile: Profile }) {
  const { plan, mode } = built;
  const all = plan.semesters.flatMap((t) => t.items);
  const nC = all.filter((i) => i.origin === "counselor").length;
  const prog = progressOf(plan, profile, new Date());
  const nd = nextDeadline(plan, new Date());
  const pct = (n: number) => `${Math.min((n / DEGREE_CREDITS) * 100, 100)}%`;
  return (
    <section className="card">
      <h2 className="card-title">Credits</h2>
      <p className="big"><b>{Math.round(prog.taken + prog.planned)}</b><span className="muted"> of {DEGREE_CREDITS}</span></p>
      <div className="bar" aria-label={`${prog.taken} credits so far and ${prog.planned} planned, of ${DEGREE_CREDITS}`}>
        <i className="taken" style={{ width: pct(prog.taken) }} /><i className="planned" style={{ width: pct(prog.planned) }} />
      </div>
      <p className="keys">
        <span><i className="key taken" />{prog.taken} so far</span>
        <span><i className="key planned" />{prog.planned} planned</span>
        {prog.left !== null && <span className="muted">{prog.left} {prog.left === 1 ? "semester" : "semesters"} until {profile.gradTerm}</span>}
      </p>
      <dl className="stats">
        <div><dt>Classes</dt><dd>{all.length}</dd></div>
        {mode === "notes" && <div><dt>Counselor's picks</dt><dd>{nC}</dd></div>}
        <div><dt>Suggested</dt><dd>{all.length - nC}</dd></div>
        <div><dt>{nd ? `Days until ${nd.label}` : "Next deadline"}</dt><dd>{nd ? nd.days : "–"}</dd></div>
      </dl>
    </section>
  );
}

// GenEd areas with a status icon; shared by the Semesters sidebar card and the Progress view.
function GenEdList({ built, profile }: { built: Built; profile: Profile }) {
  return (
    <ul className="list">
      {genedCoverage(built.plan, profile).map((g) => {
        const has = g.done || g.taken + g.planned > 0;
        const status = g.done ? "done before IU" : g.taken + g.planned ? [g.taken && `${g.taken} taken`, g.planned && `${g.planned} planned`].filter(Boolean).join(", ") : g.skipped ? "skipped, no language classes" : "none yet";
        return (
          <li key={g.area} className={has ? "has" : ""}>
            <Icon name={g.done || g.taken ? "checkCircle" : g.planned ? "halfCircle" : "circle"} />
            <span className="area" data-area={areaKey(g.area)}>{g.area}</span><span className="muted">{status}</span>
          </li>
        );
      })}
    </ul>
  );
}

function GenEdCard({ built, profile }: { built: Built; profile: Profile }) {
  return (
    <section className="card" aria-label="GenEd areas covered">
      <h2 className="card-title">GenEd areas</h2>
      <GenEdList built={built} profile={profile} />
    </section>
  );
}

// A club's logo from beINvolved, or its initials when it has none or the logo doesn't load.
function ClubLogo({ club }: { club: ClubPick }) {
  const [isBroken, setIsBroken] = useState(false);
  const src = logoUrl(club.logo);
  return (
    <span className="club-logo" aria-hidden="true">
      {src && !isBroken ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" width={32} height={32} onError={() => setIsBroken(true)} /> : clubInitials(club.name)}
    </span>
  );
}

function ClubRow({ club, onJoined }: { club: ClubPick; onJoined: (joined: boolean) => void }) {
  return (
    <li className={`club${club.joined ? " joined" : ""}`}>
      <input type="checkbox" checked={club.joined} onChange={(e) => onJoined(e.target.checked)} aria-label={`Joined ${club.name}`} />
      <ClubLogo club={club} />
      <span className="club-main">
        <a href={club.url} target="_blank" rel="noreferrer">{club.name}</a>
        <span className="muted">{club.why} Try it {club.term}.</span>
      </span>
      {club.origin === "counselor" && <i className="dot c" aria-label="Counselor's pick" />}
    </li>
  );
}

// Every recommended club in one list, with a checkbox for the ones the student joined. Saved with the roadmap.
function ClubsList({ clubs, onChange }: { clubs: ClubPick[]; onChange: (clubs: ClubPick[]) => void }) {
  if (!clubs.length) return <p className="empty-line">No clubs yet. Ask the assistant to "find a club for photography", or browse beINvolved.</p>;
  return (
    <ul className="club-list">
      {[...clubs].sort((a, b) => termOrder(a.term) - termOrder(b.term)).map((c) => <ClubRow key={c.id} club={c} onJoined={(joined) => onChange(clubs.map((x) => (x.id === c.id ? { ...x, joined } : x)))} />)}
    </ul>
  );
}
// Semester order for sorting clubs, whatever order they were added in.
const termOrder = (t: string) => upcomingTerms(new Date(2026, 0, 1), 40).indexOf(t);
const clubsMeta = (clubs: ClubPick[]) => (clubs.length ? `${clubs.filter((c) => c.joined).length} of ${clubs.length} joined` : "None yet");
const CLUBS_NOTE = "From IU's beINvolved organization list. Check the ones you join; each name opens the club's page.";

// A program's requirement groups with their status, for the Progress view.
function RequirementList({ program, status, planned, profile }: { program: Program; status: GroupStatus[]; planned: { code: string; term: string }[]; profile: Profile }) {
  const needOf = (st: GroupStatus): string => {
    const g = st.group;
    const n = g.need;
    if (n.kind === "text") return g.text && g.text !== g.title ? g.text : "Stated in words in the bulletin";
    if (n.kind === "all") return g.courses.length > 4 ? `All of ${g.courses.slice(0, 4).join(", ")} and ${g.courses.length - 4} more` : `All of ${g.courses.join(", ")}`;
    const options = g.courses.length + g.ranges.length;
    const from = `from ${options} ${options === 1 ? "option" : "options"}`;
    return n.kind === "credits" ? `${n.n} credit hours ${from}` : `${n.n} ${n.n === 1 ? "course" : "courses"} ${from}`;
  };
  const stateOf = (st: GroupStatus): string => {
    if (st.state === "advisor") return "Check with your advisor";
    const taken = st.used.filter((c) => profile.taken.includes(c));
    const ahead = st.used.filter((c) => !profile.taken.includes(c)).map((c) => `${c} (${planned.find((x) => x.code === c)?.term ?? ""})`);
    const parts = [taken.length ? `Taken: ${taken.join(", ")}` : "", ahead.length ? `Planned: ${ahead.join(", ")}` : ""].filter(Boolean).join(". ");
    if (st.state === "met") return `Met. ${parts}`;
    if (st.state === "planned") return parts;
    const unit = st.group.need.kind === "credits" ? "credit hours" : st.left === 1 ? "course" : "courses";
    return `Open: ${st.left} ${unit} left${parts ? `. ${parts}` : ""}`;
  };
  const icon = (st: GroupStatus): IconName => st.state === "met" ? "checkCircle" : st.state === "planned" ? "halfCircle" : st.state === "advisor" ? "alert" : "circle";
  return (
    <details className="reveal">
      <summary>Show {status.length} {status.length === 1 ? "requirement" : "requirements"}</summary>
      <ul className="list reqs">
        {status.map((st, k) => (
          <li key={`${st.group.title}-${k}`} className={st.state}>
            <Icon name={icon(st)} />
            <span>
              <b>{st.group.title}</b>
              <span className="muted">{needOf(st)}</span>
              <span className="req-state">{stateOf(st)}</span>
              {st.group.missing.length > 0 && (st.group.need.kind === "all"
                ? <span className="muted">Not in CrimsonPath's catalog: {st.group.missing.join(", ")}</span>
                : <span className="muted">{st.group.missing.length} more {st.group.missing.length === 1 ? "option isn't" : "options aren't"} in CrimsonPath's catalog</span>)}
            </span>
          </li>
        ))}
      </ul>
      {program.notes.length > 0 && (
        <details className="reveal"><summary>Show {program.notes.length} {program.notes.length === 1 ? "rule" : "rules"} from the bulletin</summary>
          <ul className="list plain">{program.notes.map((n, k) => <li key={k}><Icon name="notes" /><span>{n}</span></li>)}</ul>
        </details>
      )}
      <p className="foot-note">{program.track ? `${program.track}. ` : ""}From the <a href={program.url} target="_blank" rel="noreferrer">2026–27 bulletin</a>. Check your exact requirements with your advisor.</p>
    </details>
  );
}

// A Progress section for the major or minor: its requirements, or why CrimsonPath doesn't have them.
function requirementSection(kind: "Major" | "Minor", name: string, program: Program | undefined, isLoaded: boolean, error: string, built: Built, profile: Profile): ProgressSection {
  const planned = built.plan.semesters.flatMap((t) => t.items.map((i) => ({ code: i.code, term: t.term })));
  const status = program ? statusOf(program, profile.taken, planned, catalog) : [];
  const counted = status.filter((g) => g.state !== "advisor");
  return {
    id: kind.toLowerCase(), title: `${kind} requirements`, icon: "list", wide: true,
    meta: program ? `${counted.filter((g) => g.state === "met").length} of ${counted.length} met, ${counted.filter((g) => g.state === "planned").length} planned` : "",
    body: error ? <p className="empty-line">{error}</p>
      : !isLoaded ? <p className="empty-line">Loading the bulletin's requirements…</p>
      : program ? <RequirementList program={program} status={status} planned={planned} profile={profile} />
      : <p className="empty-line">{name} requirements aren't in CrimsonPath yet, so this plan picks {kind.toLowerCase()} classes from its departments. Your advisor has the full list.</p>,
  };
}

// One Progress section. Every section has the same shape, so new data only needs a new entry in `sections`.
type ProgressSection = { id: string; title: string; icon: IconName; meta: string; wide?: boolean; body: ReactNode; note?: string };

function ProgressView({ built, profile, onClubs }: { built: Built; profile: Profile; onClubs: (clubs: ClubPick[]) => void }) {
  const { plan, mode } = built;
  const now = new Date();
  const all = plan.semesters.flatMap((t) => t.items);
  const nC = all.filter((i) => i.origin === "counselor").length;
  const prog = progressOf(plan, profile, now);
  const nd = nextDeadline(plan, now);
  const target = targetOf(profile);
  const gened = genedCoverage(plan, profile);
  const covered = gened.filter((g) => g.done || g.taken + g.planned > 0).length;
  const over = plan.semesters.filter((t) => creditsIn(t.items) > target).length;
  const pct = (n: number) => `${Math.min((n / DEGREE_CREDITS) * 100, 100)}%`;
  const [reqs, setReqs] = useState<Requirements | null>(null);
  const [reqError, setReqError] = useState("");
  useEffect(() => { getRequirements().then(setReqs, (e: unknown) => setReqError(e instanceof Error ? e.message : String(e))); }, []);
  const programs = reqs ? programsFor(reqs, profile) : { major: undefined, minor: undefined };

  const stats: { label: string; value: string; sub?: string; icon: IconName; tone: string }[] = [
    { label: "Credits", value: `${Math.round(prog.taken + prog.planned)}`, sub: `of ${DEGREE_CREDITS}`, icon: "gauge", tone: "crimson" },
    { label: "Classes planned", value: `${all.length}`, sub: mode === "notes" ? `${nC} from counselor` : undefined, icon: "list", tone: "blue" },
    { label: "Semesters left", value: prog.left === null ? "–" : `${prog.left}`, sub: `until ${profile.gradTerm}`, icon: "calendar", tone: "teal" },
    { label: "GenEd areas", value: `${covered}`, sub: `of ${gened.length} covered`, icon: "checkCircle", tone: "plum" },
    { label: "Next deadline", value: nd ? `${nd.days}` : "–", sub: nd ? `days, ${nd.label}` : "none dated yet", icon: "alert", tone: "amber" },
  ];

  const suggestionList = <ul className="list plain">{plan.suggestions.map((s) => <li key={s}><Icon name="notes" /><span>{s}</span></li>)}</ul>;
  const sections: ProgressSection[] = [
    {
      id: "credits", title: "Credits by semester", icon: "calendar", wide: true,
      meta: over ? `${over} over your ${target}-credit load` : `About ${target} a semester`,
      body: (
        <>
          <div className="bar" aria-label={`${prog.taken} credits so far and ${prog.planned} planned, of ${DEGREE_CREDITS}`}>
            <i className="taken" style={{ width: pct(prog.taken) }} /><i className="planned" style={{ width: pct(prog.planned) }} />
          </div>
          <p className="keys">
            <span><i className="key taken" />{prog.taken} so far</span>
            <span><i className="key planned" />{prog.planned} planned</span>
            <span className="muted">{Math.max(DEGREE_CREDITS - prog.taken - prog.planned, 0)} still open</span>
          </p>
          <ul className="timeline static">
            {plan.semesters.map((t) => {
              const cr = creditsIn(t.items);
              return (
                <li key={t.term}>
                  <span>{t.term}</span>
                  <span className="tl-bar" aria-hidden="true"><i style={{ width: `${Math.min(cr / target, 1) * 100}%` }} className={cr > target ? "over" : ""} /></span>
                  <span className="tl-cr">{cr} cr, {t.items.length} {t.items.length === 1 ? "class" : "classes"}</span>
                </li>
              );
            })}
          </ul>
        </>
      ),
    },
    requirementSection("Major", profile.major, programs.major, reqs !== null, reqError, built, profile),
    ...(profile.minor ? [requirementSection("Minor", profile.minor, programs.minor, reqs !== null, reqError, built, profile)] : []),
    {
      id: "gened", title: "GenEd areas", icon: "checkCircle", meta: `${covered} of ${gened.length} covered`,
      body: <GenEdList built={built} profile={profile} />,
      note: "From IU Bloomington's 2026–27 approved GenEd list. Check your exact requirements with your advisor.",
    },
    {
      id: "advisor", title: "Ask your advisor", icon: "alert",
      meta: plan.ask_advisor.length ? `${plan.ask_advisor.length} to check` : "Nothing to check",
      body: plan.ask_advisor.length
        ? <ul className="list advisor">{plan.ask_advisor.map((a) => <li key={a.need + a.why}><Icon name="alert" /><span><b>{a.need}</b><span className="muted">{a.why}</span></span></li>)}</ul>
        : <p className="empty-line">Every class in this plan is in IU's catalog, and nothing needs a second look.</p>,
    },
    {
      id: "clubs", title: "Clubs", icon: "user",
      meta: clubsMeta(plan.clubs),
      body: <ClubsList clubs={plan.clubs} onChange={onClubs} />,
      note: CLUBS_NOTE,
    },
    {
      id: "notes", title: mode === "interests" ? "What you're interested in" : "What your counselor suggested", icon: "notes",
      meta: `From ${day(built.builtAt ?? built.savedAt)}`,
      body: plan.suggestions.length
        ? <details className="reveal"><summary>Show {plan.suggestions.length} {mode === "notes" ? "suggestion" : "point"}{plan.suggestions.length === 1 ? "" : "s"}</summary>{suggestionList}</details>
        : <p className="empty-line">No suggestions were picked out of the text this roadmap was built from.</p>,
    },
  ];

  return (
    <div className="progress-view">
      <dl className="stat-strip">
        {stats.map((s) => <div key={s.label} data-tone={s.tone}><dt><Icon name={s.icon} size={14} />{s.label}</dt><dd><b>{s.value}</b>{s.sub && <span>{s.sub}</span>}</dd></div>)}
      </dl>
      <div className="sections">
        {sections.map((s) => (
          <section key={s.id} className={`card section${s.wide ? " wide" : ""}`} aria-labelledby={`sec-${s.id}`}>
            <header className="sec-head">
              <Icon name={s.icon} />
              <h2 id={`sec-${s.id}`}>{s.title}</h2>
              <span className="sec-meta">{s.meta}</span>
            </header>
            <div className="sec-body">{s.body}</div>
            {s.note && <p className="foot-note">{s.note}</p>}
          </section>
        ))}
      </div>
      <p className="foot-note">CrimsonPath plans from {catalog.courses.length.toLocaleString()} IU Bloomington courses, in your browser. Confirm when a class is offered in iGPS, and check your plan with your academic advisor.</p>
    </div>
  );
}

// ---- Class details ----

function Inspector({ built, profile, selected, item, cm, onClose, onPlan }: {
  built: Built | null; profile: Profile; selected: Selected; item: (Plan["semesters"][number]["items"][number] & { term: string }) | null;
  cm: CourseMapState; onClose: () => void; onPlan: (plan: Plan, term?: string) => void;
}) {
  const c = selected && course(selected.code);
  const node = selected && cm.map.nodes.find((n) => n.code === selected.code);
  const isOpen = !!(c && built);
  const terms = built ? [...new Set([...built.plan.semesters.map((t) => t.term), ...planTerms(profile, new Date())])] : [];
  return (
    <aside className="inspector" aria-label="Class details" inert={!isOpen}>
      {c && built && selected && (
        <div className="ins-body" key={selected.code}>
          <header className="ins-head">
            <span className="code">{c.code}</span>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close details"><Icon name="x" /></button>
          </header>
          <h2 className="ins-title cap">{c.title.toLowerCase()}</h2>
          <dl className="props">
            <div className="prop"><dt>Semester</dt>
              <dd>
                {item && selected.from === "plan"
                  ? (
                    <select aria-label="Move to semester" value={item.term} onChange={(e) => { const p = moveClass(built.plan, item.code, e.target.value); if (p) onPlan(p, e.target.value); }}>
                      {terms.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  )
                  : item ? item.term : <span className="muted">Not in this plan</span>}
              </dd>
            </div>
            <div className="prop"><dt>Credits</dt><dd>{c.credits}</dd></div>
            <div className="prop"><dt>GenEd</dt><dd>{genedOf(c).length ? <span className="r-tags">{genedOf(c).map((g) => <em key={g} data-area={areaKey(g)}>{g}</em>)}</span> : <span className="muted">None</span>}</dd></div>
            {item && <div className="prop"><dt>Source</dt><dd>{item.origin === "counselor" ? "Counselor's pick" : "Suggested for you"}</dd></div>}
            {item && <div className="prop"><dt>Deadline</dt><dd>{item.deadline}</dd></div>}
            <div className="prop"><dt>Offered</dt><dd>{c.offered || <span className="muted">Confirm the term in iGPS</span>}</dd></div>
          </dl>
          {(item?.reason || node?.why) && <section className="ins-sec"><h3>Why</h3><p>{selected.from === "map" && node ? node.why : item?.reason}</p></section>}
          {item?.origin === "suggested" && item.fit && <section className="ins-sec"><h3>Fits you</h3><p>{item.fit}</p></section>}
          {c.description && <section className="ins-sec"><h3>About</h3><p className="muted">{c.description.slice(0, 420)}{c.description.length > 420 ? "…" : ""}</p></section>}
          <div className="ins-actions">
            {selected.from === "map" && node && (
              <>
                <button type="button" className={`btn${node.picked ? "" : " primary"}`} onClick={() => void cm.toggle(node.code)}>
                  <Icon name={node.picked ? "undo" : "check"} />{node.picked ? "Unpick" : "Pick this class"}
                </button>
                {!node.picked && <button type="button" className="btn" onClick={() => { void cm.dismiss(node.code); onClose(); }}><Icon name="x" />Not for me</button>}
              </>
            )}
            {selected.from === "plan" && item && (
              <button type="button" className="btn danger" aria-label={`Remove ${item.code} from this plan`} onClick={() => {
                onPlan({ ...built.plan, semesters: built.plan.semesters.map((t) => (t.term !== item.term ? t : { ...t, items: t.items.filter((i) => i.code !== item.code) })).filter((t) => t.items.length > 0) });
                onClose();
              }}><Icon name="trash" />Remove from plan</button>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}

// ---- Build a roadmap ----

function Composer({ profile, onBuilt, title, onCancel }: { profile: Profile; onBuilt: (r: Built) => void; title: string; onCancel?: () => void }) {
  const [mode, setMode] = useState<Mode>("notes");
  const [texts, setTexts] = useState<Record<Mode, string>>({ notes: "", interests: "" });
  const [isBuilding, setIsBuilding] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const text = texts[mode];
  const ideas = [...profile.interests.filter((x) => x !== "Not sure yet"), `More ${profile.major}`];

  const build = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim()) return box.current?.focus();
    setIsBuilding(true);
    setError("");
    try {
      const r = await createRoadmap({ mode, text, profile });
      const now = new Date().toISOString();
      onBuilt({ ...r, mode, text, id: crypto.randomUUID(), name: `${profile.major} roadmap, ${day(now)}`, savedAt: now, builtAt: now, chat: [] });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsBuilding(false);
    }
  };

  return (
    <form className="composer" onSubmit={build} aria-busy={isBuilding}>
      <h1>{title}</h1>
      <p className="muted">Start from a counselor's notes or from what you're into. CrimsonPath checks every class against IU's catalog.</p>
      <div className="seg" role="tablist" aria-label="Build from">
        {(["notes", "interests"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}>
            <Icon name={m === "notes" ? "notes" : "sparkle"} />{m === "notes" ? "Counselor notes" : "My interests"}
          </button>
        ))}
      </div>
      <textarea ref={box} aria-label={mode === "notes" ? "Counselor notes" : "Your interests"} rows={8} value={text}
        placeholder={mode === "notes" ? "Paste notes from a counselor or career coach, including any classes they named" : "Subjects, hobbies, dream jobs. For example: I love sports and numbers, and I'm curious about photography"}
        onChange={(e) => setTexts({ ...texts, [mode]: e.target.value })}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void build(); }} />
      {mode === "interests" && (
        <div className="ideas">{ideas.map((x) => (
          <button key={x} type="button" className="chip-btn" onClick={() => setTexts({ ...texts, interests: text.trim() ? `${text.trim()}, ${x}` : `I'm interested in ${x}` })}><Icon name="plus" size={12} />{x}</button>
        ))}</div>
      )}
      {error && <p className="error-box" role="alert">{error}</p>}
      {isBuilding && <p className="status" role="status"><span className="spin" aria-hidden="true" />Matching your {mode === "notes" ? "notes" : "interests"} to the catalog. The first build loads the course matcher.</p>}
      <div className="composer-actions">
        <button type="button" className="btn ghost" onClick={() => setTexts({ ...texts, [mode]: mode === "notes" ? SAMPLE_NOTES : SAMPLE_INTERESTS })}>
          {mode === "notes" ? "Try sample notes" : "Try a sample"}
        </button>
        <span className="spacer" />
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="btn primary" disabled={isBuilding}>{isBuilding ? "Building…" : "Build my roadmap"}<kbd>⌘↵</kbd></button>
      </div>
    </form>
  );
}

// ---- Profile ----

function ProfilePanel({ profile, onRetake, onEditTaken, onStartOver, onEditAnswer, onRename }: {
  profile: Profile; onRetake: () => void; onEditTaken: () => void; onStartOver?: () => void; onEditAnswer?: (questionId: string) => void; onRename?: (name: string) => void;
}) {
  const [name, setName] = useState(profile.name ?? "");
  // [label, answer, quiz question id]; "taken" opens the classes-taken step.
  const rows: [string, string, string][] = [
    ["Year", profile.year, "year"], ["School", profile.school, "school"], ["Major", profile.major + (profile.minor ? `, ${profile.minor} minor` : ""), "major"],
    ["Graduating", profile.gradTerm, "gradTerm"], ["Credit brought in", profile.priorCredits, "priorCredits"], ["GenEd done", profile.genedDone.join(", ") || "None yet", "genedDone"],
    ["Interests", profile.interests.join(", "), "interests"], ["Goal", profile.goal, "goal"], ["Load", profile.credits, "credits"], ["Summers", profile.summer.join(", ") || "Not answered", "summer"],
    ["Language", profile.language, "language"], ["Learns best", profile.learn.join(", ") || "Not answered", "learn"], ["Keep to a minimum", profile.avoid.join(", ") || "Nothing in particular", "avoid"],
    ["Hutton Honors", profile.honors, "honors"], ["Other commitments", `${profile.time} hours a week`, "time"], ["Dream job", profile.extra || "Not added", "extra"],
    ["Classes taken", `${profile.taken.length + profile.takenOther.length}`, "taken"],
  ];
  return (
    <div className="profile">
      <h1>Your answers</h1>
      <p className="muted small">Change any answer. New roadmaps use your updated answers; roadmaps you already built stay as they are.</p>
      <dl className="props">
        {onRename && (
          <div className="prop editable">
            <dt><label htmlFor="pname">Name</label></dt>
            <dd><input id="pname" className="inline-input" value={name} maxLength={60} placeholder="Add your name"
              onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() !== (profile.name ?? "")) onRename(name); }}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></dd>
            <span />
          </div>
        )}
        {rows.map(([k, v, id]) => (
          <div key={k} className="prop editable">
            <dt>{k}</dt>
            <dd className="ellipsis" title={v}>{v}</dd>
            <button type="button" className="icon-btn edit" aria-label={`Edit ${k.toLowerCase()}`}
              onClick={() => (id === "taken" ? onEditTaken() : onEditAnswer ? onEditAnswer(id) : onRetake())}>
              <Icon name="edit" size={14} />
            </button>
          </div>
        ))}
      </dl>
      <div className="composer-actions">
        {onStartOver && <button type="button" className="btn ghost" onClick={onStartOver}><Icon name="arrowRight" />Start over</button>}
        <span className="spacer" />
        <button type="button" className="btn primary" onClick={onRetake}><Icon name="undo" />Go through every question</button>
      </div>
    </div>
  );
}

function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="overlay" role="presentation" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={label} onMouseDown={(e) => e.stopPropagation()}>
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        {children}
      </div>
    </div>
  );
}
