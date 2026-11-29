import { useEffect, useRef, useState, type RefObject } from "react";
import type { ChatMessage, Plan, Profile, SavedRoadmap } from "../shared/schemas.ts";
import { createChatReply } from "./api.ts";
import { Icon } from "./icons.tsx";

const QUICK = ["Make it lighter", "Swap in an easier class", "Add a class for my interests", "Why these classes?"];

type Line = ChatMessage & { kind?: "wait" | "bad" };

// The chat in the sidebar: questions and changes to the open roadmap.
export function Assistant({ built, profile, onReply, inputRef }: {
  built: SavedRoadmap | null; profile: Profile; onReply: (chat: ChatMessage[], plan: Plan | null) => void; inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const [lines, setLines] = useState<Line[]>(built?.chat ?? []);
  const [draft, setDraft] = useState("");
  const pending = useRef(false);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { setLines(built?.chat ?? []); }, [built?.id]); // only when another roadmap opens
  useEffect(() => { list.current?.scrollTo?.({ top: list.current.scrollHeight, behavior: "smooth" }); }, [lines]);

  const send = async (message: string) => {
    const m = message.trim();
    if (!m || pending.current || !built) return;
    pending.current = true;
    const history = lines.filter((l) => !l.kind).slice(-8).map(({ role, text }) => ({ role, text }));
    setDraft("");
    setLines((l) => [...l, { role: "user", text: m }, { role: "ai", text: "Working on it…", kind: "wait" }]);
    try {
      const r = await createChatReply({ message: m, profile, mode: built.mode, text: built.text, detected: built.detected, plan: built.plan, history });
      const said: ChatMessage[] = [{ role: "user", text: m }, { role: "ai", text: r.reply }];
      setLines((l) => [...l.slice(0, -2), ...said]);
      onReply([...built.chat, ...said].slice(-40), r.plan);
    } catch (err) {
      // Drop the failed question; show the error in its place.
      setLines((l) => [...l.slice(0, -2), { role: "ai", text: err instanceof Error ? err.message : String(err), kind: "bad" }]);
    } finally {
      pending.current = false;
    }
  };

  return (
    <section className="assistant" aria-label="Assistant">
      <header className="as-head"><Icon name="sparkle" /><span>Assistant</span></header>
      {!built
        ? <p className="as-empty">Build a roadmap, then ask here to change it.</p>
        : (
          <>
            <ol className="as-lines" ref={list} aria-live="polite">
              {lines.length === 0 && <li className="as-empty">{profile.name ? `Hi ${profile.name}. ` : ""}Ask a question or say what to change. Every change saves to this roadmap.</li>}
              {lines.map((l, n) => <li key={n} className={`as-line ${l.role} ${l.kind ?? ""}`}>{l.text}</li>)}
            </ol>
            <div className="as-quick">
              {QUICK.map((q) => <button key={q} type="button" className="chip-btn" onClick={() => void send(q)}>{q}</button>)}
            </div>
            <form className="as-input" onSubmit={(e) => { e.preventDefault(); void send(draft); }}>
              <textarea ref={inputRef} aria-label="Your question or change" rows={2} value={draft} placeholder='Try "add a photography class in fall 2027"'
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(draft); } }} />
              <button type="submit" className="icon-btn send" aria-label="Send" disabled={!draft.trim()}><Icon name="send" /></button>
            </form>
          </>
        )}
    </section>
  );
}
