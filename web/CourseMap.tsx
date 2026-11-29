import { useEffect, useRef, useState } from "react";
import { catalog, firstNum, genedOf, norm } from "../shared/catalog.ts";
import { courseText } from "../shared/match.ts";
import { planFromPicks, relatedClasses, suggestClasses } from "../shared/rules.ts";
import type { CourseMap as Map_, MapNode, Plan, Profile, SavedRoadmap } from "../shared/schemas.ts";
import { Icon } from "./icons.tsx";
import { getRanker } from "./semantic.ts";

export const BRANCHES = { counselor: "Counselor's picks", suggested: "Suggested for you" } as const;
const MAX_DEPTH = 5; // branch is 1, the plan's classes are 2
const GROW = 3;
const MAX_NODES = 120;
const SEEDS = 10;

const course = (code: string) => catalog.byCode.get(norm(code))?.[0];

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

const isBranch = (id: string): boolean => id in BRANCHES;
const childrenOf = (map: Map_, id: string): MapNode[] => map.nodes.filter((n) => n.parent === id);
const descendants = (map: Map_, id: string): number => childrenOf(map, id).reduce((a, k) => a + 1 + descendants(map, k.code), 0);
const depthOf = (map: Map_, code: string): number => {
  let d = 1;
  for (let n = map.nodes.find((x) => x.code === code); n; n = map.nodes.find((x) => x.code === n?.parent)) d++;
  return d;
};

// The classes above the focused one, top first, for the breadcrumb.
export function trail(map: Map_, focus: string): string[] {
  const out: string[] = [];
  for (let id = map.nodes.find((n) => n.code === focus)?.parent; id && !isBranch(id); id = map.nodes.find((n) => n.code === id)?.parent) out.unshift(id);
  return out;
}

// Unpicking or dismissing drops what grew from a class unless something further out was picked.
function prune(map: Map_, from: string): MapNode[] {
  const keep = (code: string): boolean => map.nodes.some((n) => n.parent === code && (n.picked || keep(n.code)));
  const drop = new Set<string>();
  const walk = (code: string) => { for (const n of childrenOf(map, code)) { if (!n.picked && !keep(n.code)) { drop.add(n.code); walk(n.code); } } };
  walk(from);
  return map.nodes.filter((n) => !drop.has(n.code));
}

export type CourseMapState = ReturnType<typeof useCourseMap>;

// Map state and actions, shared by the map view, the breadcrumb and the class details panel.
export function useCourseMap(built: SavedRoadmap | null, profile: Profile, onChange: (r: SavedRoadmap) => void, onCreate: (r: SavedRoadmap) => void) {
  const map: Map_ = built ? built.map ?? seedMap(built.plan) : { nodes: [], dismissed: [] };
  const [focus, setFocus] = useState<string | null>(null);
  const [isGrowing, setIsGrowing] = useState(false);
  const busy = useRef(false);
  useEffect(() => setFocus(null), [built?.id]);

  const picked = map.nodes.filter((n) => n.picked);
  const save = (m: Map_) => { if (built) onChange({ ...built, map: m }); };
  const shown = () => new Set([...map.nodes.map((n) => n.code), ...map.dismissed]);
  const taste = () => picked.map((n) => { const c = course(n.code); return c ? courseText(c) : ""; }).join(" ") || [...profile.interests, profile.major].join(" ");
  const run = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setIsGrowing(true);
    try { await work(); } finally { busy.current = false; setIsGrowing(false); }
  };

  const toggle = (code: string) => run(async () => {
    const n = map.nodes.find((x) => x.code === code);
    if (!n) return;
    setFocus(code);
    if (n.picked) {
      save({ ...map, nodes: prune(map, code).map((x) => (x.code === code ? { ...x, picked: false } : x)) });
      return;
    }
    const nodes = map.nodes.map((x) => (x.code === code ? { ...x, picked: true } : x));
    const canGrow = depthOf(map, code) < MAX_DEPTH && !childrenOf(map, code).length && nodes.length < MAX_NODES;
    const grown = canGrow ? await relatedClasses(code, profile, await getRanker(), shown(), GROW) : [];
    save({ ...map, nodes: [...nodes, ...grown.map((c) => ({ code: c.code, parent: code, picked: false, why: `Related to ${code}, which you picked.` }))] });
  });

  // Selecting a class that isn't picked picks it; a picked one just takes focus.
  const choose = (code: string) => {
    if (map.nodes.find((x) => x.code === code)?.picked) setFocus(code);
    else void toggle(code);
  };

  const dismiss = (code: string) => run(async () => {
    const n = map.nodes.find((x) => x.code === code);
    if (!n || n.picked) return;
    const rest = prune(map, code).filter((x) => x.code !== code);
    const [swap] = await suggestClasses(taste(), profile, await getRanker(), shown(), 1);
    save({ nodes: swap ? [...rest, { code: swap.code, parent: n.parent, picked: false, why: "Chosen to match what you've picked so far." }] : rest, dismissed: [...map.dismissed, code] });
    setFocus(isBranch(n.parent) ? null : n.parent);
  });

  const more = () => run(async () => {
    const found = await suggestClasses(taste(), profile, await getRanker(), shown(), GROW);
    save({ ...map, nodes: [...map.nodes, ...found.map((c) => ({ code: c.code, parent: "suggested", picked: false, why: "Chosen to match what you've picked so far." }))] });
    setFocus(null);
  });

  const create = () => {
    if (!built) return;
    const now = new Date();
    const plan = planFromPicks(picked.map((n) => n.code), built, profile, now);
    onCreate({ ...built, id: crypto.randomUUID(), name: `My course map, ${now.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`, savedAt: now.toISOString(), plan, chat: [], map });
  };

  const credits = picked.reduce((a, n) => a + firstNum(course(n.code)?.credits ?? ""), 0);
  const areas = [...new Set(picked.flatMap((n) => genedOf(course(n.code) ?? { attributes: "" })))];
  return { map, focus, setFocus, picked, credits, areas, isGrowing, canGrowMore: map.nodes.length < MAX_NODES, toggle, choose, dismiss, more, create };
}

// ---- Layout ----

const CARD_W = 220;
const CARD_H = 66;
const ROW = 76;
const GAP = 64;
const HUB = { w: 132, h: 48 };

type Box = { id: string; x: number; y: number; w: number; h: number; node?: MapNode; hub?: boolean; focus?: boolean };
type Edge = { id: string; d: string; on: boolean };
type Layout = { boxes: Box[]; edges: Edge[]; w: number; h: number };

const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const mx = (x1 + x2) / 2;
  return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
};

// Whole map: "You" in the middle, the plan's classes split evenly left and right (counselor's picks first).
function wholeLayout(map: Map_): Layout {
  const seeds = map.nodes.filter((n) => isBranch(n.parent)).sort((a, b) => Number(b.parent === "counselor") - Number(a.parent === "counselor"));
  const half = Math.ceil(seeds.length / 2);
  const sides = [seeds.slice(0, half), seeds.slice(half)] as const;
  const h = Math.max(HUB.h, ...sides.map((s) => s.length * ROW - (ROW - CARD_H)));
  const w = CARD_W * 2 + GAP * 2 + HUB.w;
  const hub: Box = { id: "you", x: CARD_W + GAP, y: (h - HUB.h) / 2, w: HUB.w, h: HUB.h, hub: true };
  const boxes: Box[] = [hub];
  const edges: Edge[] = [];
  sides.forEach((side, s) => {
    const top = (h - (side.length * ROW - (ROW - CARD_H))) / 2;
    side.forEach((n, i) => {
      const b: Box = { id: n.code, x: s === 0 ? 0 : hub.x + HUB.w + GAP, y: top + i * ROW, w: CARD_W, h: CARD_H, node: n };
      boxes.push(b);
      edges.push({
        id: n.code, on: n.picked,
        d: s === 0 ? curve(hub.x, h / 2, CARD_W, b.y + CARD_H / 2) : curve(hub.x + HUB.w, h / 2, b.x, b.y + CARD_H / 2),
      });
    });
  });
  return { boxes, edges, w, h };
}

// Focused: the class on the left and everything that grew from it, as a left-to-right tree.
function focusLayout(map: Map_, root: string): Layout {
  const boxes: Box[] = [];
  const edges: Edge[] = [];
  let row = 0;
  let depthMax = 0;
  const place = (code: string, depth: number): number => {
    depthMax = Math.max(depthMax, depth);
    const ys = childrenOf(map, code).map((k) => place(k.code, depth + 1));
    const y = ys.length ? ((ys[0] ?? 0) + (ys.at(-1) ?? 0)) / 2 : row++ * ROW;
    boxes.push({ id: code, x: depth * (CARD_W + GAP), y, w: CARD_W, h: CARD_H, node: map.nodes.find((n) => n.code === code), focus: depth === 0 });
    return y;
  };
  place(root, 0);
  const at = new Map(boxes.map((b) => [b.id, b]));
  for (const b of boxes) {
    const parent = b.node && at.get(b.node.parent);
    if (parent && !b.focus) edges.push({ id: b.id, on: !!b.node?.picked, d: curve(parent.x + CARD_W, parent.y + CARD_H / 2, b.x, b.y + CARD_H / 2) });
  }
  return { boxes, edges, w: (depthMax + 1) * CARD_W + depthMax * GAP, h: Math.max(row, 1) * ROW - (ROW - CARD_H) };
}

// ---- View ----

export function CourseMapView({ cm, profile, selected, onSelect }: { cm: CourseMapState; profile: Profile; selected: string | null; onSelect: (code: string) => void }) {
  const { map, focus } = cm;
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stage.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e?.contentRect.width ?? 0, h: e?.contentRect.height ?? 0 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const root = focus && map.nodes.some((n) => n.code === focus) ? focus : null;
  const lay = root ? focusLayout(map, root) : wholeLayout(map);
  // Scale to fit the whole map in view; below 55% it scrolls instead so text stays readable.
  const pad = 28;
  const fit = size.w ? Math.min(1, (size.w - pad * 2) / lay.w, (size.h - pad * 2) / lay.h) : 1;
  const scale = Math.max(0.55, fit);
  const ox = Math.max(pad, (size.w - lay.w * scale) / 2);
  const oy = Math.max(pad, (size.h - lay.h * scale) / 2);

  return (
    <div className="mapview">
      <div className="map-toolbar">
        <p className="muted">
          {cm.picked.length
            ? <><b>{cm.picked.length}</b> picked, <b>{cm.credits}</b> credits{cm.areas.length > 0 && <>, covers {cm.areas.join(", ")}</>}</>
            : "Select a class to pick it. Related classes grow from each pick."}
        </p>
        <div className="map-actions">
          {root && <button type="button" className="btn" onClick={() => cm.setFocus(null)}><Icon name="undo" />Show whole map</button>}
          <button type="button" className="btn" onClick={() => void cm.more()} disabled={cm.isGrowing || !cm.canGrowMore}><Icon name="sparkle" />More like my picks</button>
          <button type="button" className="btn primary" onClick={cm.create} disabled={!cm.picked.length}><Icon name="route" />Make my picks a roadmap</button>
        </div>
      </div>
      <div className="map-stage" ref={stage} aria-busy={cm.isGrowing}>
        <div className="map-sizer" style={{ width: Math.max(size.w, lay.w * scale + ox * 2), height: Math.max(size.h, lay.h * scale + oy * 2) }}>
          <div className="map-canvas" style={{ width: lay.w, height: lay.h, transform: `translate(${ox}px, ${oy}px) scale(${scale})` }}>
            <svg width={lay.w} height={lay.h} aria-hidden="true">
              {lay.edges.map((e) => <path key={e.id} className={`edge${e.on ? " on" : ""}`} style={{ d: `path("${e.d}")` }} d={e.d} />)}
            </svg>
            {lay.boxes.map((b) => {
              const style = { left: b.x, top: b.y, width: b.w, height: b.h };
              if (b.hub) {
                return (
                  <div key="you" className="mnode hub" style={style}>
                    <b>You</b><span>{profile.major}</span>
                  </div>
                );
              }
              const n = b.node;
              const c = n && course(n.code);
              if (!n || !c) return null;
              const more = !root ? descendants(map, n.code) : 0;
              return (
                <button key={b.id} type="button" style={style}
                  className={`mnode${n.picked ? " picked" : ""}${b.focus ? " focus" : ""}${selected === n.code ? " sel" : ""}${n.parent === "counselor" ? " c" : " s"}`}
                  aria-pressed={n.picked} aria-label={`${n.code} ${c.title.toLowerCase()}, ${n.picked ? "picked" : "not picked"}`}
                  onClick={() => { cm.choose(n.code); onSelect(n.code); }}>
                  <span className="m-top">
                    <b>{n.code}</b><small>{c.credits} cr</small>
                    {more > 0 && <em className="more">+{more}</em>}
                    {n.picked && <Icon name="check" size={14} className="m-check" />}
                  </span>
                  <span className="m-name cap">{c.title.toLowerCase()}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <p className="map-legend muted"><span><i className="lg c" />Counselor's pick</span><span><i className="lg s" />Suggested for you</span><span><i className="lg p" />Picked</span>{!root && <span><em className="more">+3</em> grew from it, select to open</span>}</p>
    </div>
  );
}
