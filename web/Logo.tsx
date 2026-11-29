// The CrimsonPath mark: a winding path from where you start (dot) to graduation (flag).
export const LOGO_PATH = "M5.5 19C9.5 19 13.5 18 13.5 15S8 12.5 8 10.2 12.5 8.6 16.5 8.6";

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path className="logo-trail" d={LOGO_PATH} pathLength={1} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="5.5" cy="19" r="2.1" fill="currentColor" />
        <path className="logo-flag" d="M16.5 8.6V3.2l4.2 1.8-4.2 1.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="currentColor" />
      </svg>
    </span>
  );
}
