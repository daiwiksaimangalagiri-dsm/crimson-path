import { useState } from "react";

// Light by default; dark only when the student picks it. The choice is a per-browser convenience.
export type Theme = "light" | "dark";
const KEY = "crimsonpath_theme";

export function readTheme(): Theme {
  try { return localStorage.getItem(KEY) === "dark" ? "dark" : "light"; } catch { return "light"; }
}

export function applyTheme(t: Theme): void {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(KEY, t); } catch { /* storage blocked: the theme still applies for this visit */ }
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const toggle = () => setTheme((t) => { const next = t === "dark" ? "light" : "dark"; applyTheme(next); return next; });
  return [theme, toggle];
}
