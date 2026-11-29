// Line icons: 24px grid, 1.6 stroke, round caps, drawn to sit at 16px next to 13px text.
const PATHS = {
  sidebar: "M4 5h16v14H4z M9 5v14",
  plus: "M12 5v14 M5 12h14",
  calendar: "M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4",
  map: "M6 12h4 M14 7h4 M14 17h4 M10 12c2 0 2-5 4-5 M10 12c2 0 2 5 4 5 M3 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  gauge: "M4 18a8 8 0 1 1 16 0 M12 18l4-6",
  sparkle: "M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6z M18 16l.7 1.8 1.8.7-1.8.7L18 21l-.7-1.8-1.8-.7 1.8-.7z",
  send: "M5 12l14-7-5 14-2.5-5.5z M11.5 13.5L19 5",
  x: "M6 6l12 12 M18 6L6 18",
  chevronDown: "M7 10l5 5 5-5",
  chevronRight: "M10 7l5 5-5 5",
  search: "M11 18a7 7 0 1 0 0-14a7 7 0 1 0 0 14z M16 16l4 4",
  user: "M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8z M5 20c1.5-3.5 4-5 7-5s5.5 1.5 7 5",
  trash: "M5 7h14 M10 7V4h4v3 M7 7l1 13h8l1-13",
  check: "M5 12.5l4.5 4.5L19 7",
  checkCircle: "M12 21a9 9 0 1 0 0-18a9 9 0 1 0 0 18z M8 12.5l2.7 2.7L16 10",
  circle: "M12 21a9 9 0 1 0 0-18a9 9 0 1 0 0 18z",
  halfCircle: "M12 21a9 9 0 1 0 0-18a9 9 0 1 0 0 18z M12 7a5 5 0 0 1 0 10z",
  alert: "M12 21a9 9 0 1 0 0-18a9 9 0 1 0 0 18z M12 8v5 M12 16.5v.01",
  arrowRight: "M5 12h14 M13 6l6 6-6 6",
  notes: "M6 3h9l3 3v15H6z M9 10h6 M9 14h6 M9 18h3",
  undo: "M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3",
  layers: "M12 4l8 4-8 4-8-4z M4 12l8 4 8-4 M4 16l8 4 8-4",
  route: "M6 19a2 2 0 1 0 0-4a2 2 0 1 0 0 4z M18 9a2 2 0 1 0 0-4a2 2 0 1 0 0 4z M8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  list: "M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01",
  menu: "M4 7h16 M4 12h16 M4 17h16",
  sun: "M12 16a4 4 0 1 0 0-8a4 4 0 1 0 0 8z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z",
  edit: "M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={`icon${className ? ` ${className}` : ""}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
