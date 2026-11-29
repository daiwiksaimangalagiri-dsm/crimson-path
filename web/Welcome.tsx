import { catalog } from "../shared/catalog.ts";
import { programs } from "../shared/programs.ts";
import { Icon, type IconName } from "./icons.tsx";

const STEPS: [IconName, string, string][] = [
  ["user", "Tell us about you", "Sixteen quick questions: your major, credit you bring, GenEds done, and what you're aiming for."],
  ["list", "Add classes you've taken", "So CrimsonPath never suggests them again and picks the right next level."],
  ["route", "Build your roadmap", "From your counselor's notes or your interests, then shape it with the assistant and the course map."],
];

export function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <main className="welcome">
      <h1>Plan every semester until graduation.</h1>
      <p className="lede">CrimsonPath turns one advising meeting into a semester-by-semester plan, checked against IU Bloomington's catalog. Free, and it runs in your browser.</p>
      <ol className="how">
        {STEPS.map(([icon, t, d]) => <li key={t}><Icon name={icon} /><span><b>{t}</b><span>{d}</span></span></li>)}
      </ol>
      <button type="button" className="btn primary big" onClick={onStart} autoFocus>Start<kbd>↵</kbd></button>
      <p className="foot-note">Plans from {catalog.courses.length.toLocaleString()} undergraduate courses and {programs.majors.length} majors. Your answers stay in this browser.</p>
    </main>
  );
}
