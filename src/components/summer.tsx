// Original summer illustrations. Decorative only: hidden from screen readers, never carry meaning.
type P = { className?: string; style?: React.CSSProperties };

export function Sun({ className, style }: P) {
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg viewBox="0 0 120 120" className={className} style={style} aria-hidden focusable="false">
      <g stroke="var(--color-tangerine)" strokeWidth="7" strokeLinecap="round">
        {rays.map((a) => (
          <line key={a} x1="60" y1="10" x2="60" y2="22" transform={`rotate(${a} 60 60)`} />
        ))}
      </g>
      <circle cx="60" cy="60" r="31" fill="var(--color-sunshine)" stroke="var(--color-tangerine)" strokeWidth="4" />
      <circle cx="49" cy="56" r="3.6" fill="#5a2a00" />
      <circle cx="71" cy="56" r="3.6" fill="#5a2a00" />
      <circle cx="43" cy="66" r="5" fill="var(--color-hot-pink)" opacity="0.45" />
      <circle cx="77" cy="66" r="5" fill="var(--color-hot-pink)" opacity="0.45" />
      <path d="M50 68 Q60 77 70 68" fill="none" stroke="#5a2a00" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

export function Popsicle({ className, style, flavor = "pink" }: P & { flavor?: "pink" | "orange" | "lime" }) {
  const top = { pink: "var(--color-hot-pink)", orange: "var(--color-tangerine)", lime: "var(--color-lime)" }[flavor];
  const bottom = { pink: "var(--color-bubblegum)", orange: "var(--color-sunshine)", lime: "var(--color-pool)" }[flavor];
  return (
    <svg viewBox="0 0 80 140" className={className} style={style} aria-hidden focusable="false">
      <rect x="33" y="92" width="14" height="42" rx="7" fill="#e9c08a" stroke="#c9975a" strokeWidth="2" />
      <clipPath id={`pop-${flavor}`}>
        <path d="M12 34 a28 28 0 0 1 56 0 V92 a8 8 0 0 1 -8 8 H20 a8 8 0 0 1 -8 -8 Z" />
      </clipPath>
      <g clipPath={`url(#pop-${flavor})`}>
        <rect x="0" y="0" width="80" height="60" fill={top} />
        <rect x="0" y="60" width="80" height="60" fill={bottom} />
      </g>
      {/* bite */}
      <circle cx="64" cy="18" r="10" fill="var(--color-canvas)" />
      <circle cx="54" cy="10" r="7" fill="var(--color-canvas)" />
      <path d="M22 40 V82" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.6" />
      <circle cx="31" cy="60" r="3" fill="#5a1235" />
      <circle cx="49" cy="60" r="3" fill="#5a1235" />
      <path d="M33 69 Q40 75 47 69" fill="none" stroke="#5a1235" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function BeachBall({ className, style }: P) {
  // Six panels around a center point, alternating theme colors with white.
  const colors = ["var(--color-hot-pink)", "#fff", "var(--color-pool)", "#fff", "var(--color-sunshine)", "#fff"];
  const panels = colors.map((c, i) => {
    const a0 = (i * 60 - 90) * (Math.PI / 180);
    const a1 = ((i + 1) * 60 - 90) * (Math.PI / 180);
    const p = (a: number) => `${(60 + 48 * Math.cos(a)).toFixed(2)} ${(60 + 48 * Math.sin(a)).toFixed(2)}`;
    return <path key={i} d={`M60 60 L${p(a0)} A48 48 0 0 1 ${p(a1)} Z`} fill={c} />;
  });
  return (
    <svg viewBox="0 0 120 120" className={className} style={style} aria-hidden focusable="false">
      <ellipse cx="60" cy="114" rx="34" ry="5" fill="#000" opacity="0.08" />
      <g>{panels}</g>
      <circle cx="60" cy="60" r="48" fill="none" stroke="var(--color-glitter-base)" strokeWidth="3" />
      <circle cx="60" cy="60" r="8" fill="var(--color-lime)" stroke="var(--color-glitter-base)" strokeWidth="2.5" />
      <path d="M30 38 Q38 24 54 20" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}

/** A small summery trio for empty pages. */
export function SummerScene({ className }: { className?: string }) {
  return (
    <div className={`flex items-end gap-3 ${className ?? ""}`} aria-hidden>
      <Popsicle className="h-20 w-auto -rotate-12" flavor="orange" />
      <Sun className="h-24 w-24" />
      <BeachBall className="h-16 w-16" />
    </div>
  );
}
