import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./icons.tsx";

export type Command = { id: string; label: string; group: string; icon: IconName; hint?: string; keywords?: string; run: () => void };

// ⌘K: type to filter, arrows to move, Enter to run, Escape to close.
export function CommandMenu({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = commands.filter((c) => words.every((w) => `${c.label} ${c.group} ${c.keywords ?? ""}`.toLowerCase().includes(w)));
  const run = (c: Command | undefined) => { if (!c) return; onClose(); c.run(); };
  const groups = [...new Set(hits.map((c) => c.group))];

  return (
    <div className="overlay" role="presentation" onMouseDown={onClose}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command menu" onMouseDown={(e) => e.stopPropagation()}>
        <div className="cmdk-input">
          <Icon name="search" />
          <input ref={input} role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={hits[active] ? `cmd-${hits[active].id}` : undefined}
            placeholder="Type a command or search" value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); run(hits[active]); }
              else if (e.key === "Escape") { e.preventDefault(); onClose(); }
            }} />
          <kbd>esc</kbd>
        </div>
        <div id="cmdk-list" role="listbox" className="cmdk-list" aria-label="Commands">
          {hits.length === 0 && <p className="cmdk-empty">No matches. Try "map", "new" or a roadmap's name.</p>}
          {groups.map((g) => (
            <div key={g} role="group" aria-label={g}>
              <p className="cmdk-group">{g}</p>
              {hits.filter((c) => c.group === g).map((c) => {
                const i = hits.indexOf(c);
                return (
                  <div key={c.id} id={`cmd-${c.id}`} role="option" aria-selected={i === active} className="cmdk-item"
                    onMouseMove={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); run(c); }}>
                    <Icon name={c.icon} /><span>{c.label}</span>{c.hint && <kbd>{c.hint}</kbd>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
