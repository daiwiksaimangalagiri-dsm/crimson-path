// The CrimsonPath mark: an "I" for Indiana whose stem is a curvy path instead of a straight line.
const SERIFS = "M7 18.5h10 M7 5.5h10";
const STEM = "M12 18.5C9.8 16.3 14.2 14.2 12 12S9.8 7.7 12 5.5";

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
        <path d={SERIFS} />
        <path className="logo-trail" d={STEM} pathLength={1} />
      </svg>
    </span>
  );
}
