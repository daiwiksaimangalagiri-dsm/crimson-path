// The CrimsonPath mark: an "I" whose stem is a winding road, from a start dot at the base to a flag on top.
const SERIFS = "M7 20h10 M7 6.2h10";
const ROAD = "M12 20C9.4 17.7 14.6 15.4 12 13.1S9.4 8.5 12 6.2";
const FLAG = "M17 6.2V2.6l3.2 1.4L17 5.4";

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path d={SERIFS} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <path className="logo-trail" d={ROAD} pathLength={1} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="12" cy="20" r="1.9" fill="currentColor" />
        <path className="logo-flag" d={FLAG} stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" fill="currentColor" />
      </svg>
    </span>
  );
}
