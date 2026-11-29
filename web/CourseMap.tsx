import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { catalog, firstNum, genedOf, norm } from "../shared/catalog.ts";
import { courseText } from "../shared/match.ts";
import { planFromPicks, relatedClasses, suggestClasses } from "../shared/rules.ts";
import type { CourseMap as Map_, MapNode, Plan, Profile, SavedRoadmap } from "../shared/schemas.ts";
import { getRanker } from "./semantic.ts";

const BRANCHES = { counselor: "Counselor's picks", suggested: "Suggested for you" } as const;
const RADII = [0, 135, 255, 355, 450, 540];
const MAX_DEPTH = 5; // branch is 1, the plan's classes are 2
const GROW = 3;
const MAX_NODES = 120;
const SEEDS = 10;

// The first map: the plan's counselor picks and up to 10 suggestions, none picked yet.
export function seedMap(plan: Plan): Map_ {
  const all = plan.semesters.flatMap((t) => t.items);
  return {
    nodes: [
      ...all.filter((i) => i.origin === "counselor").map((i) => ({ code: i.code, parent: "counselor", picked: false, why: i.reason })),
      ...all.filter((i) => i.origin === "suggested").slice(0, SEEDS).map((i) => ({ code: i.code, parent: "suggested", picked: false, why: i.reason })),
    ],
    dismissed: [],
  };
}

type Placed = { id: string; label: string; x: number; y: number; angle: number; depth: number; parent: string | null; node?: MapNode };

// Radial tree: each subtree gets an angle range in proportion to its leaves.
function layout(map: Map_): Placed[] {
  const kids = (id: string) => (id === "you" ? (Object.keys(BRANCHES) as string[]).filter((b) => map.nodes.some((n) => n.parent === b)) : map.nodes.filter((n) => n.parent === id).map((n) => n.code));
  const weight = (id: string): number => { const k = kids(id); return k.length ? k.reduce((a, c) => a + weight(c), 0) : 1; };
  const out: Placed[] = [];
  const place = (id: string, depth: number, a0: number, a1: number, parent: string | null) => {
    const angle = (a0 + a1) / 2;
    const r = RADII[depth] ?? 0;
    const node = map.nodes.find((n) => n.code === id);
    out.push({ id, label: id in BRANCHES ? BRANCHES[id as keyof typeof BRANCHES] : id, x: r * Math.cos(angle), y: r * Math.sin(angle), angle, depth, parent, node });
    let a = a0;
    const total = weight(id);
    for (const k of kids(id)) {
      const span = ((a1 - a0) * weight(k)) / total;
      place(k, depth + 1, a, a + span, id);
      a += span;
    }
  };
  place("you", 0, -Math.PI / 2, (3 * Math.PI) / 2, null);
  return out;
}

const depthOf = (map: Map_, code: string): number => {
  let d = 1;
  for (let n = map.nodes.find((x) => x.code === code); n; n = map.nodes.find((x) => x.code === n?.parent)) d++;
  return d;
};

// Unpicking or dismissing drops the node's branches unless something further out was picked.
function prune(map: Map_, from: string): MapNode[] {
  const keep = (code: string): boolean => map.nodes.some((n) => n.parent === code && (n.picked || keep(n.code)));
  const drop = new Set<string>();
  const walk = (code: string) => { for (const n of map.nodes.filter((x) => x.parent === code)) { if (!n.picked && !keep(n.code)) { drop.add(n.code); walk(n.code); } } };
  walk(from);
  return map.nodes.filter((n) => !drop.has(n.code));
}

export function CourseMap({ built, profile, onChange, onCreate }: {
  built: SavedRoadmap; profile: Profile; onChange: (r: SavedRoadmap) => void; onCreate: (r: SavedRoadmap) => void;
}) {
  const map = built.map ?? seedMap(built.plan);
  const [selected, setSelected] = useState<string | null>(null);
  const [isGrowing, setIsGrowing] = useState(false);
  const busy = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  // On narrow screens the map scrolls sideways; start centered on "You".
  useEffect(() => {
    const center = () => { const el = stage.current; if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2; };
    center();
    window.addEventListener("resize", center);
    return () => window.removeEventListener("resize", center);
  }, []);
  const save = (m: Map_) => onChange({ ...built, map: m });
  const course = (code: string) => catalog.byCode.get(norm(code))?.[0];
  const picked = map.nodes.filter((n) => n.picked);
  const shown = () => new Set([...map.nodes.map((n) => n.code), ...map.dismissed]);
  const taste = () => picked.map((n) => { const c = course(n.code); return c ? courseText(c) : ""; }).join(" ") || [...profile.interests, profile.major].join(" ");

  const run = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setIsGrowing(true);
    try { await work(); } finally { busy.current = false; setIsGrowing(false); }
  };

  const toggle = (code: string) => run(async () => {
    setSelected(code);
    const n = map.nodes.find((x) => x.code === code);
    if (!n) return;
    if (n.picked) {
      save({ ...map, nodes: prune(map, code).map((x) => (x.code === code ? { ...x, picked: false } : x)) });
      return;
    }
    const nodes = map.nodes.map((x) => (x.code === code ? { ...x, picked: true } : x));
    const canGrow = depthOf(map, code) < MAX_DEPTH && !map.nodes.some((x) => x.parent === code) && nodes.length < MAX_NODES;
    const grown = canGrow ? await relatedClasses(code, profile, await getRanker(), shown(), GROW) : [];
    save({ ...map, nodes: [...nodes, ...grown.map((c) => ({ code: c.code, parent: code, picked: false, why: `Related to ${code}, which you picked.` }))] });
  });

  const dismiss = (code: string) => run(async () => {
    const n = map.nodes.find((x) => x.code === code);
    if (!n || n.picked) return;
    const rest = prune(map, code).filter((x) => x.code !== code);
    const [swap] = await suggestClasses(taste(), profile, await getRanker(), shown(), 1);
    save({ nodes: swap ? [...rest, { code: swap.code, parent: n.parent, picked: false, why: "Chosen to match what you've picked so far." }] : rest, dismissed: [...map.dismissed, code] });
    setSelected(swap?.code ?? null);
  });

  const more = () => run(async () => {
    const found = await suggestClasses(taste(), profile, await getRanker(), shown(), GROW);
    save({ ...map, nodes: [...map.nodes, ...found.map((c) => ({ code: c.code, parent: "suggested", picked: false, why: "Chosen to match what you've picked so far." }))] });
  });

  const create = () => {
    const now = new Date();
    const plan = planFromPicks(picked.map((n) => n.code), built, profile, now);
    onCreate({ ...built, id: crypto.randomUUID(), name: `My course map, ${now.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`, savedAt: now.toISOString(), plan, chat: [], map });
  };

  const placed = layout(map);
  const byId = new Map(placed.map((p) => [p.id, p]));
  const ext = Math.max(...placed.map((p) => Math.hypot(p.x, p.y))) + 125;
  const sel = selected ? map.nodes.find((n) => n.code === selected) : undefined;
  const selCourse = sel && course(sel.code);
  const credits = picked.reduce((a, n) => a + firstNum(course(n.code)?.credits ?? ""), 0);
  const areas = [...new Set(picked.flatMap((n) => genedOf(course(n.code) ?? { attributes: "" })))];
  const onKey = (e: KeyboardEvent, code: string) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void toggle(code); } };

  return (
    <section className="coursemap" aria-label="Course map">
      <p className="hint">Pick the classes you want. Each pick grows related classes from it. Not for you? Dismiss it and the map offers something closer to your picks.</p>
      <div className="map-stage" ref={stage} aria-busy={isGrowing}>
        <svg viewBox={`${-ext} ${-ext} ${ext * 2} ${ext * 2}`} role="group" aria-label={`Course map with ${map.nodes.length} classes, ${picked.length} picked`}>
          {RADII.slice(2).filter((r) => r < ext).map((r) => <circle key={r} r={r} className="orbit" />)}
          {placed.filter((p) => p.parent).map((p) => {
            const q = byId.get(p.parent ?? "");
            if (!q) return null;
            const rm = ((RADII[q.depth] ?? 0) + (RADII[p.depth] ?? 0)) / 2;
            const d = `M${q.x},${q.y} C${rm * Math.cos(q.angle)},${rm * Math.sin(q.angle)} ${rm * Math.cos(p.angle)},${rm * Math.sin(p.angle)} ${p.x},${p.y}`;
            return <path key={`e-${p.id}`} d={d} className={`edge${p.node?.picked ? " on" : ""}`} pathLength={1} />;
          })}
          {placed.map((p) => {
            if (p.depth === 0) {
              return (
                <g key="you" className="hub">
                  <circle r="46" />
                  <text y="-6">You</text>
                  <text y="14" className="sub">{profile.major.length > 18 ? `${profile.major.slice(0, 17)}…` : profile.major}</text>
                </g>
              );
            }
            if (!p.node) {
              return (
                <g key={p.id} className="branch" transform={`translate(${p.x},${p.y})`}>
                  <rect x={-70} y={-15} width={140} height={30} rx={15} />
                  <text y="5">{p.label}</text>
                </g>
              );
            }
            const n = p.node;
            const right = Math.cos(p.angle) >= 0;
            const deg = (p.angle * 180) / Math.PI;
            const c = course(n.code);
            return (
              <g key={p.id} className={`leaf${n.picked ? " picked" : ""}${selected === n.code ? " sel" : ""}${n.parent === "counselor" ? " c" : ""}`}
                transform={`translate(${p.x},${p.y})`} role="button" tabIndex={0} aria-pressed={n.picked}
                aria-label={`${n.code} ${c?.title.toLowerCase() ?? ""}, ${n.picked ? "picked" : "not picked"}`}
                onClick={() => void toggle(n.code)} onKeyDown={(e) => onKey(e, n.code)} onFocus={() => setSelected(n.code)}>
                <circle className="halo" r="24" />
                <circle className="dot" r="14" />
                {n.picked && <path className="tick" d="M-6,0 l4,4 l8,-9" />}
                <text transform={`rotate(${right ? deg : deg + 180})`} x={right ? 22 : -22} dy="4" textAnchor={right ? "start" : "end"}>{n.code}</text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="map-side">
        <div className="map-detail" aria-live="polite">
          {sel && selCourse ? (
            <>
              <p className="code">{sel.code} <span className="muted">{selCourse.credits} cr</span></p>
              <h3 className="name">{selCourse.title.toLowerCase()}</h3>
              {genedOf(selCourse).length > 0 && <p className="ge">{genedOf(selCourse).map((g) => <em key={g}>{g}</em>)}</p>}
              <p className="why">{sel.why}</p>
              <div className="actions">
                <button type="button" className={sel.picked ? "ghost" : "primary"} onClick={() => void toggle(sel.code)}>{sel.picked ? "Unpick" : "Pick this class"}</button>
                {!sel.picked && <button type="button" className="ghost" onClick={() => void dismiss(sel.code)}>Not for me</button>}
              </div>
            </>
          ) : <p className="muted">Select a class on the map to see what it is. Selecting it picks it.</p>}
        </div>
        <div className="map-tally">
          <p><b>{picked.length}</b> picked, <b>{credits}</b> credits{areas.length > 0 && <>, covering {areas.join(", ")}</>}</p>
          <div className="actions">
            <button type="button" className="ghost" onClick={() => void more()} disabled={isGrowing || map.nodes.length >= MAX_NODES}>More like my picks</button>
            <button type="button" className="primary" onClick={create} disabled={picked.length === 0}>Make my picks a roadmap</button>
          </div>
          <p className="muted small">Your map saves with this roadmap. Making a roadmap from it adds a new saved roadmap and keeps this one.</p>
        </div>
      </div>
    </section>
  );
}
