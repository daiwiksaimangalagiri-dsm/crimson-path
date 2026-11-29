import { useEffect, useRef, useState } from "react";
import { catalog, firstNum, genedOf, norm } from "../shared/catalog.ts";
import { courseText } from "../shared/match.ts";
import { planFromPicks, relatedClasses, suggestClasses } from "../shared/rules.ts";
import type { CourseMap as Map_, MapNode, Plan, Profile, SavedRoadmap } from "../shared/schemas.ts";
import { getRanker } from "./semantic.ts";

const BRANCHES = { counselor: "Counselor's picks", suggested: "Suggested for you" } as const;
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

// Left-to-right tree from the focused node (or "You"). One column per level, one row per leaf;
// a parent sits beside the middle of its children.
const COL = 272;
const ROW = 92;
const PAD = 24;
const CARD = { hub: 132, branch: 168, leaf: 236 };
const H = { hub: 64, branch: 44, leaf: 78 };

type Kind = keyof typeof CARD;
type Placed = { id: string; kind: Kind; x: number; y: number; parent: string | null; node?: MapNode };

const kindOf = (id: string): Kind => (id === "you" ? "hub" : id in BRANCHES ? "branch" : "leaf");
const parentOf = (map: Map_, id: string): string | null => (id === "you" ? null : id in BRANCHES ? "you" : map.nodes.find((n) => n.code === id)?.parent ?? null);

// "You", then each step down to the focused node.
export function trail(map: Map_, focus: string): string[] {
  const out: string[] = [];
  for (let id = parentOf(map, focus); id; id = parentOf(map, id)) out.unshift(id);
  return out;
}

const INDENT = 22;
const WHOLE_DEPTH = 2; // the whole map stops at the plan's classes; select one to see what grew from it

function childrenOf(map: Map_, id: string): string[] {
  return id === "you"
    ? Object.keys(BRANCHES).filter((b) => map.nodes.some((n) => n.parent === b))
    : map.nodes.filter((n) => n.parent === id).map((n) => n.code);
}
const descendants = (map: Map_, id: string): number => childrenOf(map, id).reduce((a, k) => a + 1 + descendants(map, k), 0);

// Narrow screens: an outline, one node per row, indented by level, each card as wide as the screen allows.
function outline(map: Map_, root: string, stageWidth: number): { placed: (Placed & { w: number })[]; width: number; height: number } {
  const kids = (id: string, depth: number): string[] => (root === "you" && depth >= WHOLE_DEPTH ? [] : childrenOf(map, id));
  const placed: (Placed & { w: number })[] = [];
  let y = 12;
  const place = (id: string, depth: number, parent: string | null) => {
    const kind = kindOf(id);
    const x = 12 + depth * INDENT;
    placed.push({ id, kind, x, y: y + H[kind] / 2, parent, node: map.nodes.find((n) => n.code === id), w: Math.min(stageWidth - x - 12, CARD.leaf + 40) });
    y += H[kind] + 10;
    for (const k of kids(id, depth)) place(k, depth + 1, id);
  };
  place(root, 0, null);
  return { placed, width: stageWidth, height: y + 2 };
}

function layout(map: Map_, root: string, stageWidth: number): { placed: (Placed & { w: number })[]; width: number; height: number } {
  const kids = (id: string, depth: number): string[] => (root === "you" && depth >= WHOLE_DEPTH ? [] : childrenOf(map, id));
  const placed: (Placed & { w: number })[] = [];
  let row = 0;
  const place = (id: string, depth: number, parent: string | null): number => {
    const ys = kids(id, depth).map((k) => place(k, depth + 1, id));
    const y = ys.length ? ((ys[0] ?? 0) + (ys.at(-1) ?? 0)) / 2 : PAD + H.leaf / 2 + ROW * row++;
    placed.push({ id, kind: kindOf(id), x: PAD + depth * COL, y, parent, node: map.nodes.find((n) => n.code === id), w: CARD[kindOf(id)] });
    return y;
  };
  place(root, 0, null);
  // Fit the columns to the stage when they can stay at least 200px apart.
  const cols = Math.max(...placed.map((p) => (p.x - PAD) / COL));
  const col = cols > 0 ? Math.max(200, Math.min(COL, (stageWidth - 2 * PAD - CARD.leaf) / cols)) : COL;
  for (const p of placed) p.x = PAD + ((p.x - PAD) / COL) * col;
  return { placed, width: Math.max(...placed.map((p) => p.x + p.w)) + PAD, height: PAD * 2 + Math.max(row - 1, 0) * ROW + H.leaf };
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
  const [selected, setSelected] = useState<string | null>(null); // the focused class or branch; null shows the whole map
  const [isGrowing, setIsGrowing] = useState(false);
  const busy = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  // On narrow screens the map scrolls sideways; start centered on "You".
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

  const choose = (code: string) => {
    const n = map.nodes.find((x) => x.code === code);
    if (n?.picked) setSelected(code);
    else void toggle(code);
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
    setSelected(n.parent); // back to the branch, where the replacement now sits
  });

  const more = () => run(async () => {
    const found = await suggestClasses(taste(), profile, await getRanker(), shown(), GROW);
    save({ ...map, nodes: [...map.nodes, ...found.map((c) => ({ code: c.code, parent: "suggested", picked: false, why: "Chosen to match what you've picked so far." }))] });
    setSelected("suggested");
  });

  const create = () => {
    const now = new Date();
    const plan = planFromPicks(picked.map((n) => n.code), built, profile, now);
    onCreate({ ...built, id: crypto.randomUUID(), name: `My course map, ${now.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`, savedAt: now.toISOString(), plan, chat: [], map });
  };

  const root = selected && (selected in BRANCHES || map.nodes.some((n) => n.code === selected)) ? selected : "you";
  const [stageWidth, setStageWidth] = useState(0);
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setStageWidth(e?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = stageWidth > 0 && stageWidth < 600;
  const { placed, width, height } = narrow ? outline(map, root, stageWidth) : layout(map, root, stageWidth || 900);
  // A new focus starts at its left edge; the whole map starts with "You" in the middle of the view.
  useEffect(() => {
    const el = stage.current;
    if (el) el.scrollTo?.({ left: 0, top: root === "you" && !narrow ? (el.scrollHeight - el.clientHeight) / 2 : 0 });
  }, [root, narrow]);
  const nameOf = (id: string) => (id === "you" ? "You" : id in BRANCHES ? BRANCHES[id as keyof typeof BRANCHES] : id);
  const byId = new Map(placed.map((p) => [p.id, p]));
  const sel = selected ? map.nodes.find((n) => n.code === selected) : undefined;
  const selCourse = sel && course(sel.code);
  const credits = picked.reduce((a, n) => a + firstNum(course(n.code)?.credits ?? ""), 0);
  const areas = [...new Set(picked.flatMap((n) => genedOf(course(n.code) ?? { attributes: "" })))];
  const stageH = narrow ? height : Math.max(height, 300);
  const top = (stageH - height) / 2;

  return (
    <section className="coursemap" aria-label="Course map">
      <p className="hint">Pick a class and the map follows it: everything else steps aside and related classes grow from your pick. Use the path above the map to step back.</p>
      <nav className="map-bar" aria-label="Map path">
        {root === "you"
          ? <span>Showing your whole map</span>
          : <>
            <ol>{trail(map, root).map((id) => <li key={id}><button type="button" onClick={() => setSelected(id === "you" ? null : id)}>{nameOf(id)}</button></li>)}<li aria-current="location">{nameOf(root)}</li></ol>
            <button type="button" className="link" onClick={() => setSelected(null)}>Show whole map</button>
          </>}
      </nav>
      <div className="map-stage" ref={stage} aria-busy={isGrowing}>
        <div className="map-canvas" style={{ width, height: stageH }}>
          <svg width={width} height={stageH} aria-hidden="true">
            {placed.filter((p) => p.parent).map((p) => {
              const q = byId.get(p.parent ?? "");
              if (!q) return null;
              const d = narrow
                ? `M${q.x + 11},${q.y + H[q.kind] / 2} V${p.y - 8} Q${q.x + 11},${p.y} ${q.x + 19},${p.y} H${p.x}`
                : (() => {
                  const x1 = q.x + q.w;
                  const y1 = q.y + top;
                  const x2 = p.x;
                  const y2 = p.y + top;
                  const mx = (x1 + x2) / 2;
                  return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
                })();
              return <path key={`e-${p.id}`} className={`edge${p.node?.picked ? " on" : ""}`} style={{ d: `path("${d}")` }} d={d} />;
            })}
          </svg>
          {placed.map((p) => {
            const style = { left: p.x, top: p.y + (narrow ? 0 : top) - H[p.kind] / 2, width: p.w, height: H[p.kind] };
            if (p.kind === "hub") {
              return (
                <button key="you" type="button" className="mnode hub" style={style} onClick={() => setSelected(null)} aria-label="You: show the whole map">
                  <b>You</b><span>{profile.major}</span>
                </button>
              );
            }
            if (p.kind === "branch") {
              return (
                <button key={p.id} type="button" className={`mnode branch${selected === p.id ? " sel" : ""}`} style={style} onClick={() => setSelected(p.id)}>
                  {BRANCHES[p.id as keyof typeof BRANCHES]}
                </button>
              );
            }
            const n = p.node;
            const c = n && course(n.code);
            if (!n || !c) return null;
            return (
              <button key={p.id} type="button" className={`mnode leaf${n.picked ? " picked" : ""}${selected === n.code ? " sel" : ""}${n.parent === "counselor" ? " c" : ""}`}
                style={style} aria-pressed={n.picked} aria-label={`${n.code} ${c.title.toLowerCase()}, ${n.picked ? "picked" : "not picked"}`}
                onClick={() => choose(n.code)}>
                <span className="top"><b>{n.code}</b><small>{c.credits} cr</small>
                  {root === "you" && descendants(map, n.code) > 0 && <em className="more">+{descendants(map, n.code)}</em>}
                  {n.picked && <i className="tick" aria-hidden="true">✓</i>}</span>
                <span className="name">{c.title.toLowerCase()}</span>
              </button>
            );
          })}
        </div>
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
          ) : <p className="muted">Select a class to pick it. Its details show here.</p>}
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
