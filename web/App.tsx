import { useState } from "react";
import type { Profile } from "../shared/schemas.ts";
import { getSavedProfile, saveProfile } from "./api.ts";
import { Icon } from "./icons.tsx";
import { Quiz, Taken } from "./Intake.tsx";
import { Planner, transition } from "./Planner.tsx";
import { Welcome } from "./Welcome.tsx";

type Step = "welcome" | "quiz" | "taken" | "plan";
const STEPS: [Step, string][] = [["quiz", "About you"], ["taken", "Classes taken"], ["plan", "Roadmap"]];

export function App() {
  const [profile, setProfile] = useState<Profile | null>(getSavedProfile);
  const [step, setStep] = useState<Step>(() => (!profile ? "welcome" : profile.takenDone ? "plan" : "taken"));

  const go = (next: Step, p: Profile | null = profile) => {
    if (p) saveProfile(p);
    transition(() => { setProfile(p); setStep(next); });
    window.scrollTo?.(0, 0);
  };

  if (step === "plan" && profile) return <Planner profile={profile} onRetake={() => go("quiz")} onEditTaken={() => go("taken")} onStartOver={() => go("welcome")} />;

  return (
    <div className="flow">
      <header className="flow-top">
        <span className="logo" aria-hidden="true">
          <svg width="13" height="16" viewBox="0 0 22 26"><path d="M4 2h14M4 24h14M7 2v22M15 2v22M7 8h-3v10h3M15 8h3v10h-3" stroke="currentColor" strokeWidth="2.6" fill="none" strokeLinecap="round" /></svg>
        </span>
        <span className="brand">CrimsonPath</span>
        {step !== "welcome" && (
          <ol className="steps" aria-label="Progress">
            {STEPS.map(([s, label], i) => (
              <li key={s} aria-current={s === step ? "step" : undefined}>{i > 0 && <Icon name="chevronRight" size={12} className="sep" />}{label}</li>
            ))}
          </ol>
        )}
      </header>
      {step === "welcome" && <Welcome onStart={() => go("quiz")} />}
      {step === "quiz" && <Quiz initial={profile} onDone={(p) => go("taken", p)} />}
      {step === "taken" && profile && <Taken profile={profile} onBack={() => go("quiz")} onDone={(p) => go("plan", { ...p, takenDone: true })} />}
    </div>
  );
}
