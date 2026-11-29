// The CrimsonPath mark: an "I" for Indiana whose stem is a playful squiggle instead of a straight line.
const SERIFS = "M8 18.5h8 M8 5.5h8";
const STEM = "M12 18.5c-2.2-.7-2.2-1.5 0-2.2s2.2-1.5 0-2.2-2.2-1.5 0-2.2 2.2-1.5 0-2.2-2.2-1.5 0-2.2 2.2-1.5 0-2.2";

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d={SERIFS} />
        <path className="logo-trail" d={STEM} pathLength={1} />
      </svg>
    </span>
  );
}
