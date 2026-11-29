import { useState } from "react";
import type { Profile } from "../shared/schemas.ts";
import { getSavedProfile, saveProfile } from "./api.ts";
import { Icon } from "./icons.tsx";
import { useTheme } from "./theme.ts";
import { QUIZ, Quiz, Taken } from "./Intake.tsx";
import { Planner, transition } from "./Planner.tsx";
import { Welcome } from "./Welcome.tsx";

type Step = "welcome" | "quiz" | "taken" | "plan";
const STEPS: [Step, string][] = [["quiz", "About you"], ["taken", "Classes taken"], ["plan", "Roadmap"]];

// ?start opens the welcome screen with a blank quiz. Saved answers and roadmaps stay until the new quiz is finished.
function readStart(): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("start")) return false;
  url.searchParams.delete("start");
  window.history.replaceState(null, "", url); // a reload shouldn't restart again
  return true;
}

export function App() {
  const [isFresh] = useState(readStart);
  const [profile, setProfile] = useState<Profile | null>(getSavedProfile);
  const [step, setStep] = useState<Step>(() => (isFresh || !profile ? "welcome" : profile.takenDone ? "plan" : "taken"));
  const [question, setQuestion] = useState(0);
  const [isBlank, setIsBlank] = useState(isFresh);
  const [name, setName] = useState(isFresh ? "" : profile?.name ?? "");
  const [theme, toggleTheme] = useTheme();
  const themeButton = (
    <button type="button" className="icon-btn theme-btn" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}>
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );

  const go = (next: Step, p: Profile | null = profile) => {
    if (p) saveProfile(p);
    transition(() => { setProfile(p); setStep(next); });
    window.scrollTo?.(0, 0);
  };
  const editAnswer = (id: string) => {
    setQuestion(Math.max(QUIZ.findIndex((q) => q.id === id), 0));
    setIsBlank(false);
    go("quiz");
  };

  if (step === "plan" && profile) {
    return <Planner profile={profile} onRetake={() => editAnswer("year")} onEditTaken={() => go("taken")} onStartOver={() => { setIsBlank(false); setQuestion(0); go("welcome"); }} onEditAnswer={editAnswer}
      onRename={(n) => { setName(n); go("plan", { ...profile, name: n.trim() || undefined }); }} themeButton={themeButton} theme={theme} onToggleTheme={toggleTheme} />;
  }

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
        {themeButton}
      </header>
      {step === "welcome" && (
        <Welcome initialName={name} onStart={(n) => {
          setName(n);
          setQuestion(0);
          // Returning students keep their answers; the name updates right away.
          go("quiz", profile && !isBlank ? { ...profile, name: n || undefined } : profile);
        }} />
      )}
      {step === "quiz" && (
        <Quiz initial={isBlank ? null : profile} start={question} onDone={(p) => { setIsBlank(false); go("taken", { ...p, name: name || undefined }); }}
          onSave={!isBlank && profile?.takenDone ? (p) => go("plan", { ...p, name: name || undefined, takenDone: true }) : undefined} />
      )}
      {step === "taken" && profile && <Taken profile={profile} onBack={() => go("quiz")} onDone={(p) => go("plan", { ...p, takenDone: true })} />}
    </div>
  );
}
