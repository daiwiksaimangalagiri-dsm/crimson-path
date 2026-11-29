import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import termRows from "../shared/data/terms.json" with { type: "json" };
import { catalog, firstNum, GENED_AREAS, genedOf, norm } from "../shared/catalog.ts";
import { upcomingTerms } from "../shared/programs.ts";
import { creditsEarned } from "../shared/rules.ts";
import type { ChatMessage, Mode, Plan, Profile, SavedRoadmap } from "../shared/schemas.ts";
import { createChatReply, createRoadmap, deleteSavedRoadmap, listSavedRoadmaps, updateSavedRoadmap } from "./api.ts";
import { CourseMap } from "./CourseMap.tsx";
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
const QUICK = ["Make it lighter", "Swap in an easier class", "Add a class for my interests", "Why these classes?"];
const TERM_SHORT = new Map(termRows.map((t) => [t.term, t.short]));

type Built = SavedRoadmap;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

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

const DEGREE_CREDITS = 120;

// Credits already earned (from the catalog) and planned, plus regular semesters left until graduation.
export function progressOf(plan: Plan, profile: Profile, now: Date) {
  const taken = creditsEarned(profile);
  const planned = plan.semesters.flatMap((t) => t.items).reduce((a, i) => a + firstNum(i.credits), 0);
  const terms = upcomingTerms(now, 20);
  const end = terms.indexOf(profile.gradTerm);
  const left = end < 0 ? null : terms.slice(0, end + 1).filter((t) => !t.startsWith("Summer")).length;
  return { taken, planned, left };
}

// Classes per GenEd area, from classes already taken and classes in this plan.
export function genedCoverage(plan: Plan, profile: Profile) {
  const taken = profile.taken.flatMap((c) => genedOf(catalog.byCode.get(norm(c))?.[0] ?? { attributes: "" }));
  const planned = plan.semesters.flatMap((t) => t.items.flatMap((i) => i.gened));
  return GENED_AREAS.map((area) => ({
    area, done: profile.genedDone.includes(area), skipped: area === "World Languages" && profile.language === "No language classes",
    taken: taken.filter((a) => a === area).length, planned: planned.filter((a) => a === area).length,
  }));
}

export function Planner({ profile, onRetake, onEditTaken }: { profile: Profile; onRetake: () => void; onEditTaken: () => void }) {
  const [saved, setSaved] = useState<Built[]>(listSavedRoadmaps);
  const [built, setBuilt] = useState<Built | null>(() => saved[0] ?? null);
  const [mode, setMode] = useState<Mode>(built?.mode ?? "notes");
  const [texts, setTexts] = useState<Record<Mode, string>>({ notes: "", interests: "", ...(built && { [built.mode]: built.text }) });
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const text = texts[mode];
  useEffect(() => { void getRanker(); }, []); // start loading the course matcher while the student types

  const build = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return box.current?.focus();
    setBuilding(true);
    setError("");
    try {
      const r = await createRoadmap({ mode, text, profile });
      const now = new Date().toISOString();
      keep({ ...r, mode, text, id: crypto.randomUUID(), name: `${profile.major} roadmap, ${day(now)}`, savedAt: now, chat: [] });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBuilding(false);
    }
  };

  // Every change to the open roadmap is saved in this browser right away.
  const keep = (r: Built) => {
    const next = { ...r, savedAt: new Date().toISOString() };
    setBuilt(next);
    setSaved(updateSavedRoadmap(next));
  };
  const open = (r: Built) => {
    setBuilt(r);
    setMode(r.mode);
    setTexts((t) => ({ ...t, [r.mode]: r.text }));
    setError("");
  };
  const remove = (id: string) => {
    const list = deleteSavedRoadmap(id);
    setSaved(list);
    if (built?.id === id) setBuilt(list[0] ?? null);
  };

  const chips = [profile.year, profile.major + (profile.minor ? ` + ${profile.minor} minor` : ""), `Graduating ${profile.gradTerm}`, ...profile.interests, profile.goal, profile.credits, ...(profile.avoid.length ? [`Keeping to a minimum: ${profile.avoid.join(", ").toLowerCase()}`] : []),
    ...(profile.language !== "No language classes" ? [`Language: ${profile.language}`] : []), ...(profile.honors === "Yes" ? ["Hutton Honors"] : []),
    ...(profile.priorCredits !== "None" ? [`${profile.priorCredits} credits brought in`] : [])];
  const ideas = [...profile.interests.filter((x) => x !== "Not sure yet"), `More ${profile.major}`];
  const nTaken = profile.taken.length + profile.takenOther.length;

  return (
    <main className={`planner${built ? " has-plan" : ""}`}>
      <aside className="side">
        <section className="you" aria-label="Your profile">
          <div className="row"><h2>You</h2><button type="button" className="link" onClick={onRetake}>Retake quiz</button></div>
          <ul className="tags">{chips.map((c) => <li key={c}>{c}</li>)}</ul>
          <div className="row"><span>Classes taken: {nTaken || "none yet"}</span><button type="button" className="link" onClick={onEditTaken}>Edit</button></div>
        </section>

        <div className="tabs" role="tablist" aria-label="Build from">
          {(["notes", "interests"] as const).map((m) => (
            <button key={m} type="button" role="tab" id={`tab-${m}`} aria-controls="build-panel" aria-selected={mode === m} onClick={() => setMode(m)}>
              {m === "notes" ? "Counselor notes" : "My interests"}
            </button>
          ))}
        </div>
        <form id="build-panel" role="tabpanel" aria-labelledby={`tab-${mode}`} onSubmit={build}>
          <p className="hint">{mode === "notes"
            ? "Paste notes from a counselor or career coach meeting, including any classes they named."
            : "No counselor notes? Describe what you're into: subjects, hobbies, dream jobs. CrimsonPath will find classes for it."}</p>
          <textarea ref={box} aria-label={mode === "notes" ? "Counselor notes" : "Your interests"} rows={10} value={text}
            placeholder={mode === "notes" ? "e.g. Coach said take INFO-I 101 next spring, add a stats class, and join a UX club" : "e.g. I love sports and numbers, and I'm curious about photography"}
            onChange={(e) => setTexts({ ...texts, [mode]: e.target.value })} />
          {mode === "interests" && (
            <div className="ideas">{ideas.map((x) => (
              <button key={x} type="button" className="idea" onClick={() => setTexts({ ...texts, interests: text.trim() ? `${text.trim()}, ${x}` : `I'm interested in ${x}` })}>+ {x}</button>
            ))}</div>
          )}
          <div className="actions">
            <button type="submit" className="primary" disabled={building}>{building ? "Building…" : "Build my roadmap"}</button>
            <button type="button" className="ghost" onClick={() => setTexts({ ...texts, [mode]: mode === "notes" ? SAMPLE_NOTES : SAMPLE_INTERESTS })}>
              {mode === "notes" ? "Try sample notes" : "Try a sample"}
            </button>
          </div>
        </form>

        {saved.length > 0 && (
          <section className="saved" aria-label="Saved roadmaps">
            <h2>Saved roadmaps</h2>
            <ul>{saved.map((r) => (
              <li key={r.id} aria-current={r.id === built?.id ? "true" : undefined}>
                <button type="button" className="open" onClick={() => open(r)}>{r.name || "Untitled roadmap"}<small>Saved {day(r.savedAt)}</small></button>
                <button type="button" className="link" aria-label={`Delete ${r.name || "Untitled roadmap"}`} onClick={() => remove(r.id)}>Delete</button>
              </li>
            ))}</ul>
            <p className="muted small">Saved in this browser. Building again adds a new roadmap and keeps these.</p>
          </section>
        )}

        <dl className="sources">
          <dt>Classes</dt><dd className="on">{catalog.courses.length.toLocaleString()} undergrad courses, with credits and GenEd areas</dd>
          <dt>Clubs</dt><dd>not loaded</dd>
          <dt>Events and workshops</dt><dd>not loaded</dd>
          <dt>Internships</dt><dd>not loaded</dd>
          <dt>Planner</dt><dd>Runs in your browser. Free, no account.</dd>
        </dl>
      </aside>

      <section className="result" aria-live="polite" aria-busy={building}>
        {building && <p className="status"><span className="spin" aria-hidden="true" />{mode === "notes" ? "Reading your notes and checking every class against the catalog…" : "Matching your interests to the catalog…"} The first build loads the course matcher, which can take a few seconds.</p>}
        {!building && error && <p className="error-box" role="alert">{error}</p>}
        {!building && !error && !built && (
          <div className="empty">
            <PathGlyph />
            <p>Your roadmap will appear here, one semester at a time.</p>
          </div>
        )}
        {!building && built && <Roadmap key={built.id} built={built} profile={profile} onChange={keep} onCreate={keep} />}
      </section>
    </main>
  );
}

function PathGlyph() {
  return (
    <svg width="160" height="40" viewBox="0 0 160 40" aria-hidden="true">
      <path d="M10 20 H150" stroke="currentColor" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" />
      {[10, 56, 104, 150].map((x) => <circle key={x} cx={x} cy="20" r="7" fill="var(--paper)" stroke="currentColor" strokeWidth="3" />)}
    </svg>
  );
}

function Roadmap({ built, profile, onChange, onCreate }: { built: Built; profile: Profile; onChange: (r: Built) => void; onCreate: (r: Built) => void }) {
  const { plan, mode } = built;
  const [view, setView] = useState<"semesters" | "map">("semesters");
  const onPlan = (p: Plan) => onChange({ ...built, plan: p });
  const drop = (term: string, code: string, name: string) => onPlan({
    ...plan,
    semesters: plan.semesters.map((t) => t.term !== term ? t : { ...t, items: t.items.filter((i) => i.code !== code || i.name !== name) }).filter((t) => t.items.length > 0),
  });
  const all = plan.semesters.flatMap((t) => t.items);
  const nC = all.filter((i) => i.origin === "counselor").length;
  const nd = nextDeadline(plan, new Date());
  const target = Number(profile.credits.match(/\d+/g)?.at(-1) ?? 15);
  const prog = progressOf(plan, profile, new Date());
  const pct = (n: number) => `${Math.min((n / DEGREE_CREDITS) * 100, 100)}%`;

  // One semester open at a time. A chat change jumps to the semester it touched.
  const [open, setOpen] = useState(plan.semesters[0]?.term ?? "");
  const prev = useRef(plan);
  useEffect(() => {
    const sig = (t?: { items: { code: string }[] }) => t?.items.map((i) => i.code).join() ?? "";
    const changed = plan.semesters.find((t) => sig(t) !== sig(prev.current.semesters.find((x) => x.term === t.term)));
    prev.current = plan;
    if (changed) setOpen(changed.term);
  }, [plan]);
  const current = plan.semesters.find((t) => t.term === open) ?? plan.semesters[0];
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = plan.semesters.findIndex((t) => t.term === current?.term);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? plan.semesters.length - 1 : null;
    const t = next === null ? undefined : plan.semesters[Math.max(0, Math.min(next, plan.semesters.length - 1))];
    if (!t) return;
    e.preventDefault();
    setOpen(t.term);
    tabs.current[plan.semesters.indexOf(t)]?.focus();
  };
  const creditsIn = (t: { items: { credits: string }[] }) => t.items.reduce((a, i) => a + firstNum(i.credits), 0);

  return (
    <article className="roadmap">
      <header className="overview">
        <div className="title">
          <input aria-label="Roadmap name" value={built.name} maxLength={80} placeholder="Name this roadmap" onChange={(e) => onChange({ ...built, name: e.target.value })} />
          <span className="muted small">Saved {new Date(built.savedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
        </div>
        {plan.profile_summary && <p className="summary">{plan.profile_summary}</p>}
        <div className="grad" aria-label={`${prog.taken} credits taken and ${prog.planned} planned, of ${DEGREE_CREDITS}`}>
          <div className="grad-bar" aria-hidden="true"><i className="taken" style={{ width: pct(prog.taken) }} /><i className="planned" style={{ width: pct(prog.planned) }} /></div>
          <p>
            <span><i className="key taken" aria-hidden="true" />{prog.taken} credits so far</span>
            <span><i className="key planned" aria-hidden="true" />{prog.planned} in this plan</span>
            <span className="muted">of {DEGREE_CREDITS} to graduate{prog.left !== null && `, ${prog.left} ${prog.left === 1 ? "semester" : "semesters"} until ${profile.gradTerm}`}</span>
          </p>
        </div>
        <dl className="figures">
          <div><dt>Classes</dt><dd>{all.length}</dd></div>
          {mode === "notes" && <div className="c"><dt>Counselor's picks</dt><dd>{nC}</dd></div>}
          <div className="s"><dt>Suggested for you</dt><dd>{all.length - nC}</dd></div>
          <div><dt>{nd ? `Days until ${nd.label}` : "Next deadline"}</dt><dd>{nd ? nd.days : "–"}</dd></div>
        </dl>
      </header>

      {plan.semesters.length > 0 && (
        <div className="views" role="radiogroup" aria-label="View">
          {([["semesters", "Semesters"], ["map", "Course map"]] as const).map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)}>{label}</button>
          ))}
        </div>
      )}

      {view === "map" && plan.semesters.length > 0 ? <CourseMap built={built} profile={profile} onChange={onChange} onCreate={onCreate} /> : plan.semesters.length === 0 || !current
        ? <p className="hint">No matching classes were found in the catalog. Ask your advisor which courses fit these goals.</p>
        : (
          <section className="semesters" aria-label="Semesters">
            <div className="termtabs" role="tablist" aria-label="Semesters" onKeyDown={onKey}>
              {plan.semesters.map((t, i) => {
                const cr = creditsIn(t);
                const style: CSSProperties & Record<"--load", number> = { "--load": Math.min(cr / target, 1) };
                const on = t.term === current.term;
                return (
                  <button key={t.term} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`term-${i}`} aria-controls={`termpanel-${i}`}
                    aria-selected={on} tabIndex={on ? 0 : -1} className={cr > target ? "over" : ""} style={style} onClick={() => setOpen(t.term)}>
                    <b>{t.term}</b>
                    <span>{cr} credits</span>
                    <i aria-hidden="true" />
                  </button>
                );
              })}
            </div>
            {plan.semesters.map((t, i) => {
              const cr = creditsIn(t);
              return (
                <div key={t.term} className="termpanel" role="tabpanel" id={`termpanel-${i}`} aria-labelledby={`term-${i}`} hidden={t.term !== current.term}>
                  <div className="termhead">
                    <h3>{t.term}</h3>
                    <p className="when">{TERM_SHORT.get(t.term) || "Dates: check One.IU"}</p>
                    <p className={`load${cr > target ? " over" : ""}`}>{cr} credits planned{cr > target ? `, over your ${target}-credit target` : ` of about ${target}`}</p>
                  </div>
                  <ul className="classes">{t.items.map((it) => (
                    <li key={it.code + it.name}>
                      <details className={`class ${it.origin === "counselor" ? "c" : "s"}`}>
                        <summary>
                          <i className={`stop ${it.origin === "counselor" ? "c" : "s"}`} aria-label={it.origin === "counselor" ? "Counselor's pick" : "Suggested for you"} />
                          <span className="code">{it.code}</span><span className="cr">{it.credits} cr</span>
                          <span className="name">{it.name.toLowerCase()}</span>
                          {it.gened.length > 0 && <span className="ge">{it.gened.map((g) => <em key={g}>{g}</em>)}</span>}
                        </summary>
                        <p><b>Deadline</b> {it.deadline}</p>
                        <p><b>Why</b> {it.reason}</p>
                        {it.origin === "suggested" && it.fit && <p><b>Fits you</b> {it.fit}</p>}
                        {!it.offered && <p className="muted">Confirm the term in iGPS.</p>}
                        <button type="button" className="link" aria-label={`Remove ${it.code} from this plan`} onClick={() => drop(t.term, it.code, it.name)}>Remove from plan</button>
                      </details>
                    </li>
                  ))}</ul>
                </div>
              );
            })}
            <p className="legend">
              {mode === "notes" && <span><i className="stop c" aria-hidden="true" /> Counselor's pick</span>}
              <span><i className="stop s" aria-hidden="true" /> Suggested for you</span>
              <span className="muted">Select a class for its deadline and why it's there.</span>
            </p>
          </section>
        )}

      <section className="gened" aria-label="GenEd areas covered">
        <h3>GenEd areas</h3>
        <ul>
          {genedCoverage(plan, profile).map((g) => (
            <li key={g.area} className={g.done || g.taken + g.planned ? "has" : ""}>
              <b>{g.area}</b>
              <span>{g.done ? "done before IU" : g.taken + g.planned ? `${g.taken ? `${g.taken} taken` : ""}${g.taken && g.planned ? ", " : ""}${g.planned ? `${g.planned} planned` : ""}` : g.skipped ? "skipped: no language classes" : "none yet"}</span>
            </li>
          ))}
        </ul>
        <p className="muted small">From IU Bloomington's 2026–27 approved GenEd list. Check your exact requirements with your advisor.</p>
      </section>

      {(plan.suggestions.length > 0 || plan.ask_advisor.length > 0) && (
        <div className="notes">
          {plan.suggestions.length > 0 && (
            <section>
              <h3>{mode === "interests" ? "What you're interested in" : "What your counselor suggested"}</h3>
              <ul className="said">{plan.suggestions.map((s) => <li key={s}>{s}</li>)}</ul>
            </section>
          )}
          {plan.ask_advisor.length > 0 && (
            <section>
              <h3>Ask your advisor</h3>
              <ul className="advisor">{plan.ask_advisor.map((a) => <li key={a.need + a.why}><b>{a.need}</b> {a.why}</li>)}</ul>
            </section>
          )}
        </div>
      )}
      <Chat built={built} profile={profile} onReply={(chat, p) => onChange({ ...built, chat, plan: p ?? plan })} />
    </article>
  );
}

type Line = ChatMessage & { kind?: "wait" | "bad" };

function Chat({ built, profile, onReply }: { built: Built; profile: Profile; onReply: (chat: ChatMessage[], plan: Plan | null) => void }) {
  const [lines, setLines] = useState<Line[]>(built.chat);
  const [draft, setDraft] = useState("");
  const pending = useRef(false);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { list.current?.scrollTo?.(0, list.current.scrollHeight); }, [lines]);

  const send = async (message: string) => {
    const m = message.trim();
    if (!m || pending.current) return;
    pending.current = true;
    const history = lines.filter((l) => !l.kind).slice(-8).map(({ role, text }) => ({ role, text }));
    setDraft("");
    setLines((l) => [...l, { role: "user", text: m }, { role: "ai", text: "Thinking…", kind: "wait" }]);
    try {
      const r = await createChatReply({ message: m, profile, mode: built.mode, text: built.text, detected: built.detected, plan: built.plan, history });
      const said: ChatMessage[] = [{ role: "user", text: m }, { role: "ai", text: r.reply }];
      setLines((l) => [...l.slice(0, -2), ...said]);
      onReply([...built.chat, ...said].slice(-40), r.plan);
    } catch (err) {
      // Drop the failed question from history; show the error in its place.
      setLines((l) => [...l.slice(0, -2), { role: "ai", text: err instanceof Error ? err.message : String(err), kind: "bad" }]);
    } finally {
      pending.current = false;
    }
  };

  return (
    <section className="chat">
      <h3>Change your plan</h3>
      <p className="hint">Say what to change, like "add a photography class", "move STAT-S 300 to fall" or "make spring lighter".</p>
      <ol className="lines" ref={list} aria-live="polite">
        {lines.map((l, n) => <li key={n} className={`line ${l.role} ${l.kind ?? ""}`}>{l.text}</li>)}
      </ol>
      <form className="ask" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
        <textarea aria-label="Your question or change" rows={2} value={draft} placeholder="Type a question or a change"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(draft); } }} />
        <button type="submit" className="primary">Send</button>
      </form>
      <div className="quick">{QUICK.map((q) => <button key={q} type="button" className="idea" onClick={() => void send(q)}>{q}</button>)}</div>
    </section>
  );
}
