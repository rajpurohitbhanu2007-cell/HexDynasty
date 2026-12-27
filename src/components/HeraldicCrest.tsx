interface HeraldicCrestProps {
  dynastyId: string;
  color: string;
  borderColor?: string;
  size?: number;
  title?: string;
}

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Procedural SVG medieval shield crest.
 * Each of the 5 starter dynasties gets a bespoke heraldic division & emblem charge;
 * any custom dynasty falls back to a deterministic procedural pattern.
 */
export function HeraldicCrest({
  dynastyId,
  color,
  borderColor = '#e2be68',
  size = 28,
  title,
}: HeraldicCrestProps) {
  const uid = `crest_${dynastyId.replace(/[^a-zA-Z0-9]/g, '_')}_${size}`;
  const clipId = `${uid}_clip`;
  const h = Math.round(size * 1.14);

  const normalized = dynastyId.toLowerCase();
  const isValen = normalized.includes('valen');
  const isSolis = normalized.includes('solis') || normalized.includes('solari');
  const isIronmarch = normalized.includes('ironmarch');
  const isEmerald = normalized.includes('emerald') || normalized.includes('voss');
  const isAshen = normalized.includes('ashen') || normalized.includes('seraph');

  const fallbackIdx = hashId(dynastyId) % 5;

  const variant: 'valen' | 'solis' | 'ironmarch' | 'emerald' | 'ashen' = isValen
    ? 'valen'
    : isSolis
      ? 'solis'
      : isIronmarch
        ? 'ironmarch'
        : isEmerald
          ? 'emerald'
          : isAshen
            ? 'ashen'
            : (['valen', 'solis', 'ironmarch', 'emerald', 'ashen'] as const)[fallbackIdx];

  return (
    <svg
      width={size}
      height={h}
      viewBox="0 0 40 46"
      role="img"
      aria-label={title ?? `Crest of ${dynastyId}`}
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M4 3 H36 V22 C36 33 27 40 20 43 C13 40 4 33 4 22 Z" />
        </clipPath>
      </defs>

      {/* Shield base & division */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="40" height="46" fill={color} />

        {variant === 'valen' && (
          <>
            {/* Dark iron chevron */}
            <path d="M0 32 L20 14 L40 32 L40 46 L0 46 Z" fill="#231c20" opacity="0.62" />
            <path d="M0 30 L20 12 L40 30" fill="none" stroke="#f2e2b6" strokeWidth="1.8" opacity="0.8" />
            {/* Castle keep charge */}
            <g fill="#f0e8d4" stroke="#1b1416" strokeWidth="1">
              <rect x="13" y="18" width="14" height="14" />
              <rect x="11" y="13" width="4.5" height="7" />
              <rect x="17.75" y="11" width="4.5" height="9" />
              <rect x="24.5" y="13" width="4.5" height="7" />
              <rect x="18" y="25" width="4" height="7" fill="#2a1f22" stroke="none" />
            </g>
          </>
        )}

        {variant === 'solis' && (
          <>
            {/* Radiant per-fess dark gold lower half */}
            <rect x="0" y="24" width="40" height="22" fill="#2b2110" opacity="0.45" />
            {/* Sunburst rays */}
            <g stroke="#fff2b8" strokeWidth="1.6" strokeLinecap="round">
              <line x1="20" y1="8" x2="20" y2="33" />
              <line x1="8" y1="20.5" x2="32" y2="20.5" />
              <line x1="11.5" y1="12" x2="28.5" y2="29" />
              <line x1="28.5" y1="12" x2="11.5" y2="29" />
            </g>
            <circle cx="20" cy="20.5" r="6.2" fill="#ffe07d" stroke="#573d0c" strokeWidth="1.2" />
            {/* Crown atop sun */}
            <path d="M13 13 L15 8 L20 11 L25 8 L27 13 Z" fill="#fff6d0" stroke="#573d0c" strokeWidth="0.9" />
          </>
        )}

        {variant === 'ironmarch' && (
          <>
            {/* Diagonal bend */}
            <path d="M-4 34 L34 -2 L44 8 L6 44 Z" fill="#182430" opacity="0.58" />
            {/* Crossed steel battle-axes */}
            <g stroke="#e3edf7" strokeWidth="2.1" strokeLinecap="round">
              <line x1="12" y1="30" x2="28" y2="12" />
              <line x1="28" y1="30" x2="12" y2="12" />
            </g>
            <path d="M23 11 Q31 12 29 20 Q25 17 23 11 Z" fill="#dce7f2" />
            <path d="M17 11 Q9 12 11 20 Q15 17 17 11 Z" fill="#dce7f2" />
            <circle cx="20" cy="21" r="2.2" fill="#8ebee8" />
          </>
        )}

        {variant === 'emerald' && (
          <>
            {/* Quartered sea-green division */}
            <rect x="0" y="0" width="20" height="23" fill="#0f3d28" opacity="0.42" />
            <rect x="20" y="23" width="20" height="23" fill="#0f3d28" opacity="0.42" />
            {/* Harbor anchor charge */}
            <g fill="none" stroke="#eefaf2" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="20" cy="11.5" r="2.6" />
              <line x1="20" y1="14" x2="20" y2="31" />
              <line x1="14" y1="18.5" x2="26" y2="18.5" />
              <path d="M12.5 25 C12.5 31 27.5 31 27.5 25" />
            </g>
            {/* Wave line */}
            <path d="M8 35 Q14 32 20 35 T32 35" fill="none" stroke="#a6f0cc" strokeWidth="1.5" opacity="0.85" />
          </>
        )}

        {variant === 'ashen' && (
          <>
            {/* Per pale sacred division */}
            <rect x="20" y="0" width="20" height="46" fill="#2c173d" opacity="0.52" />
            {/* Sacred star & rising flame */}
            <path
              d="M20 7 C25 14 28 20 26 26 C24.5 30 21 32 20 32 C19 32 15.5 30 14 26 C12 20 15 14 20 7 Z"
              fill="#f0d9ff"
              stroke="#3b1d54"
              strokeWidth="1"
            />
            <path
              d="M20 15 C22.5 19 23.5 22.5 22.5 25.5 C21.8 27.5 20.5 28.5 20 28.5 C19.5 28.5 18.2 27.5 17.5 25.5 C16.5 22.5 17.5 19 20 15 Z"
              fill="#f5c962"
            />
            <line x1="20" y1="32" x2="20" y2="37" stroke="#f0d9ff" strokeWidth="1.8" />
            <line x1="15" y1="34.5" x2="25" y2="34.5" stroke="#f0d9ff" strokeWidth="1.6" />
          </>
        )}

        {/* Subtle glossy bevel across top half */}
        <path d="M0 0 H40 V18 L0 26 Z" fill="rgba(255,255,255,0.12)" />
      </g>

      {/* Gold metallic shield border */}
      <path
        d="M4 3 H36 V22 C36 33 27 40 20 43 C13 40 4 33 4 22 Z"
        fill="none"
        stroke={borderColor}
        strokeWidth="2.4"
      />
      <path
        d="M6.2 5.2 H33.8 V21.5 C33.8 31.2 26 37.5 20 40.3 C14 37.5 6.2 31.2 6.2 21.5 Z"
        fill="none"
        stroke="rgba(10, 12, 16, 0.45)"
        strokeWidth="0.9"
      />
    </svg>
  );
}
