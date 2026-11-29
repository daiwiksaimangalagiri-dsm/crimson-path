import { useState, type FormEvent } from "react";
import { catalog } from "../shared/catalog.ts";
import { programs } from "../shared/programs.ts";
import { Icon, type IconName } from "./icons.tsx";

const STEPS: [IconName, string, string][] = [
  ["user", "Tell us about you", "Sixteen quick questions: your major, credit you bring, GenEds done, and what you're aiming for."],
  ["list", "Add classes you've taken", "So CrimsonPath never suggests them again and picks the right next level."],
  ["route", "Build your roadmap", "From your counselor's notes or your interests, then shape it with the assistant and the course map."],
];
const WHY: [IconName, string][] = [
  ["checkCircle", "Every class is checked against IU Bloomington's catalog, so nothing in your plan is made up."],
  ["gauge", "Credits and GenEd areas are tracked all the way to your graduation term."],
  ["alert", "Anything unclear, like a code that isn't in the catalog, goes on a list to ask your advisor."],
];

export function Welcome({ initialName = "", onStart }: { initialName?: string; onStart: (name: string) => void }) {
  const [name, setName] = useState(initialName);
  const start = (e: FormEvent) => { e.preventDefault(); onStart(name.trim()); };
  return (
    <main className="welcome">
      <div className="welcome-main">
        <h1>Plan every semester until graduation.</h1>
        <p className="lede">CrimsonPath turns one advising meeting into a semester-by-semester plan, checked against IU Bloomington's catalog. Free, and it runs in your browser.</p>
        <ol className="how">
          {STEPS.map(([icon, t, d]) => <li key={t}><Icon name={icon} /><span><b>{t}</b><span>{d}</span></span></li>)}
        </ol>
        <form className="name-form" onSubmit={start}>
          <label htmlFor="name" className="label">What should we call you? <span className="muted">Optional</span></label>
          <div className="name-row">
            <input id="name" value={name} maxLength={60} autoComplete="given-name" placeholder="Your first name" autoFocus onChange={(e) => setName(e.target.value)} />
            <button type="submit" className="btn primary big">Start<kbd>↵</kbd></button>
          </div>
        </form>
        <p className="foot-note">Plans from {catalog.courses.length.toLocaleString()} undergraduate courses and {programs.majors.length} majors. Your answers stay in this browser.</p>
      </div>
      <aside className="why" aria-labelledby="why-title">
        <h2 id="why-title">Why it helps</h2>
        <p>Advising appointments are short, and notes end up in a notebook or an email you never reopen. CrimsonPath turns them into a plan you can check and change all semester.</p>
        <ul>{WHY.map(([icon, t]) => <li key={t}><Icon name={icon} /><span>{t}</span></li>)}</ul>
        <p className="why-foot">It doesn't replace your advisor. It helps you walk into the next meeting with better questions.</p>
      </aside>
    </main>
  );
}
