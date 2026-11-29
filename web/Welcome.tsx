import { useState, type FormEvent } from "react";
import { catalog } from "../shared/catalog.ts";
import { programs } from "../shared/programs.ts";
import { Icon, type IconName } from "./icons.tsx";

const STEPS: [IconName, string, string][] = [
  ["user", "Tell us about you", "Sixteen quick questions: your major, credit you bring, GenEds done, and what you're aiming for."],
  ["list", "Add classes you've taken", "So CrimsonPath never suggests them again and picks the right next level."],
  ["route", "Build your roadmap", "From your counselor's notes or your interests, then shape it with the assistant and the course map."],
];
const WHY: [IconName, string, string][] = [
  ["route", "See the whole path", "Every semester to graduation on one screen, so the next four years feel planned instead of piled up."],
  ["calendar", "Register with confidence", "Know what to sign up for before your registration date, and spot a heavy semester while there's still time to move a class."],
  ["sparkle", "Find classes you'd love", "Explore courses that fit your interests and dream job, not just the requirements."],
  ["user", "Get more from advising", "Walk into each meeting with a plan and real questions, so the time goes to decisions instead of catching up."],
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
        <p>A plan you made yourself is one you'll actually use. CrimsonPath gives you one in minutes, and it changes as you do.</p>
        <ul>{WHY.map(([icon, t, d]) => <li key={t}><Icon name={icon} /><span><b>{t}</b>{d}</span></li>)}</ul>
        <p className="why-foot">Change your mind about a class, a major or a summer, and your plan updates with you.</p>
      </aside>
    </main>
  );
}
