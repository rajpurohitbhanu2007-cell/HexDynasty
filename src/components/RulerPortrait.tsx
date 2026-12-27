import { useId } from 'react';
import { getEffectiveAttributes } from '../game/dynastyData';
import { HeraldicCrest } from './HeraldicCrest';
import type { Character, Dynasty, GovernmentType, House, Title, TitleTier } from '../game/types';

export type PortraitSize = 'xs' | 'sm' | 'md' | 'lg' | number;

const SIZE_MAP: Record<Exclude<PortraitSize, number>, number> = {
  xs: 24,
  sm: 32,
  md: 46,
  lg: 68,
};

const SKIN_TONES = ['#f2d2b6', '#e6be9a', '#d7a57c', '#c38c63', '#a6704c', '#7c5035'];
const HAIR_COLORS = ['#221814', '#3b281c', '#5d3d26', '#8a5d32', '#b98d4c', '#4c261d', '#1c1d21'];
const EYE_COLORS = ['#2e4a3d', '#344c6b', '#4d3523', '#5c5243', '#27303b', '#3f6354'];

function hashId(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function subHash(seed: number, salt: number): number {
  let h = (seed ^ Math.imul(salt + 1, 2654435761)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

function pick<T>(arr: readonly T[], seed: number, salt: number): T {
  return arr[subHash(seed, salt) % arr.length];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [90, 108, 128];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor)));
  return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;
}

function resolveSize(size: PortraitSize): number {
  return typeof size === 'number' ? size : SIZE_MAP[size];
}

function getTierRank(tier?: TitleTier | null): number {
  switch (tier) {
    case 'empire':
      return 5;
    case 'kingdom':
      return 4;
    case 'duchy':
      return 3;
    case 'county':
      return 2;
    case 'barony':
      return 1;
    default:
      return 0;
  }
}

function getDominantAttribute(char: Character): 'martial' | 'stewardship' | 'intrigue' | 'diplomacy' | 'learning' {
  const eff = getEffectiveAttributes(char);
  const entries: ['martial' | 'stewardship' | 'intrigue' | 'diplomacy' | 'learning', number][] = [
    ['martial', eff.martial],
    ['stewardship', eff.stewardship],
    ['intrigue', eff.intrigue],
    ['diplomacy', eff.diplomacy],
    ['learning', eff.learning],
  ];
  entries.sort((a, b) => b[1] - a[1]);
  return entries[0][0];
}

function resolveHairColor(base: string, age: number): string {
  if (age >= 64) return '#dadde2';
  if (age >= 56) return '#b4b8bf';
  if (age >= 49) {
    const [r, g, b] = hexToRgb(base);
    const mix = (v: number) => Math.round(v * 0.55 + 172 * 0.45);
    return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
  }
  return base;
}

export interface RulerPortraitDataProps {
  character: Character;
  dynasty?: Dynasty | null;
  house?: House | null;
  primaryTitle?: Title | null;
  showFrame?: boolean;
}

interface RulerPortraitSvgProps extends RulerPortraitDataProps {
  x?: number;
  y?: number;
  width: number;
  height: number;
  radius?: number;
}

/**
 * Pure SVG portrait element using React useId() so identical-size portraits
 * never collide on <clipPath>, <linearGradient>, or <filter> IDs.
 * Can be embedded directly inside SVG layouts like FamilyTreeView.
 */
export function RulerPortraitSvg({
  character,
  dynasty,
  house,
  primaryTitle,
  showFrame = true,
  x = 0,
  y = 0,
  width,
  height,
  radius = 8,
}: RulerPortraitSvgProps) {
  const rawUid = useId();
  const uid = `rp_${rawUid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const clipId = `${uid}_clip`;
  const bgId = `${uid}_bg`;
  const garmentId = `${uid}_gar`;
  const vigId = `${uid}_vig`;
  const deadFilterId = `${uid}_dead`;

  const seed = hashId(character.id);
  const alive = character.alive;
  const age = character.age;
  const isChild = age < 16;
  const isElder = age >= 55;
  const isFemale = character.gender === 'female';
  const isMale = character.gender === 'male';

  const baseColor = house?.color ?? dynasty?.color ?? '#516278';
  const accentColor = house?.borderColor ?? dynasty?.borderColor ?? '#d9b153';
  const gov: GovernmentType = dynasty?.governmentTag ?? 'feudal';
  const tierRank = getTierRank(primaryTitle?.tier);
  const domStat = getDominantAttribute(character);
  const traits = new Set(character.traitIds);

  const skin = pick(SKIN_TONES, seed, 1);
  const skinDark = shadeHex(skin, 0.8);
  const baseHair = pick(HAIR_COLORS, seed, 2);
  const hair = resolveHairColor(baseHair, age);
  const hairHighlight = isElder ? '#eef0f4' : shadeHex(baseHair, 1.35);
  const eyeColor = pick(EYE_COLORS, seed, 3);
  const faceShape = subHash(seed, 4) % 4; // 0 oval, 1 square, 2 heart, 3 round
  const hairStyle = subHash(seed, 5) % 4;
  const beardStyle = isMale && age >= 19 ? subHash(seed, 6) % 5 : 0; // 0 clean, 1 stubble/short, 2 full, 3 goatee, 4 mustache
  const browStyle = subHash(seed, 7) % 3;
  const noseStyle = subHash(seed, 8) % 3;

  const hasBrave = traits.has('brave');
  const hasGreedy = traits.has('greedy');
  const hasGenius = traits.has('genius');
  const hasZealous = traits.has('zealous');
  const sternMood = traits.has('ambitious') || traits.has('brave') || traits.has('zealous');
  const smileMood = traits.has('gregarious') || traits.has('just');
  const smirkMood = traits.has('deceitful') || traits.has('schemer');

  // Face proportions tuned subtly for childhood vs adulthood
  const headY = isChild ? 40 : 37;
  const headRx = isChild ? 13.5 : faceShape === 1 ? 13.8 : faceShape === 3 ? 14.2 : 13;
  const headRy = isChild ? 15 : faceShape === 3 ? 15.5 : 16.5;
  const eyeY = isChild ? 41 : 38;
  const mouthY = isChild ? 49 : 47;

  const jawPath =
    faceShape === 1
      ? `M ${40 - headRx} ${headY - 2} C ${40 - headRx} ${headY - headRy} ${40 + headRx} ${headY - headRy} ${40 + headRx} ${headY - 2} L ${40 + headRx - 1.5} ${headY + 9} Q ${40} ${headY + headRy + 0.5} ${40 - headRx + 1.5} ${headY + 9} Z`
      : faceShape === 2
        ? `M ${40 - headRx} ${headY - 3} C ${40 - headRx} ${headY - headRy} ${40 + headRx} ${headY - headRy} ${40 + headRx} ${headY - 3} Q ${40 + headRx - 2} ${headY + 10} ${40} ${headY + headRy + 1.2} Q ${40 - headRx + 2} ${headY + 10} ${40 - headRx} ${headY - 3} Z`
        : '';

  const garmentPrimary = shadeHex(baseColor, 0.92);
  const garmentDeep = shadeHex(baseColor, 0.52);
  const frameStroke = alive ? accentColor : '#66707c';

  const renderFaceShape = () => {
    if (jawPath) {
      return <path d={jawPath} fill={skin} stroke={skinDark} strokeWidth="0.9" />;
    }
    return <ellipse cx="40" cy={headY} rx={headRx} ry={headRy} fill={skin} stroke={skinDark} strokeWidth="0.9" />;
  };

  const renderHeadgear = () => {
    if (tierRank === 0) return null;

    if (gov === 'clan') {
      if (tierRank >= 4) {
        return (
          <g>
            <path d="M22 30 Q21 12 40 11 Q59 12 58 30 Q40 24 22 30 Z" fill={garmentPrimary} stroke={accentColor} strokeWidth="1.2" />
            <path d="M24 25 Q40 18 56 25" fill="none" stroke="#efe3c0" strokeWidth="1.5" opacity="0.8" />
            <circle cx="40" cy="21" r="2.8" fill="#f5d061" stroke="#4f3510" strokeWidth="0.8" />
            <path d="M40 18 Q44 10 47 7 Q42 12 41 19" fill="#f7f1de" opacity="0.9" />
          </g>
        );
      }
      if (tierRank >= 2) {
        return (
          <g>
            <path d="M23 30 Q24 16 40 15 Q56 16 57 30 Q40 25 23 30 Z" fill={shadeHex(baseColor, 0.78)} stroke={accentColor} strokeWidth="1" />
            <path d="M25 26 Q40 20 55 26" fill="none" stroke={accentColor} strokeWidth="1.2" opacity="0.7" />
          </g>
        );
      }
      return <path d="M25 28 Q40 23 55 28 L55 31 Q40 26 25 31 Z" fill={garmentDeep} stroke={accentColor} strokeWidth="0.8" />;
    }

    if (gov === 'republic') {
      if (tierRank >= 4) {
        // Doge-style peaked bonnet
        return (
          <g>
            <path d="M25 29 L27 18 Q36 10 48 15 L52 13 L55 29 Q40 23 25 29 Z" fill={garmentPrimary} stroke="#f2cf72" strokeWidth="1.3" />
            <path d="M25 29 Q40 23 55 29" fill="none" stroke="#f2cf72" strokeWidth="2.4" />
            <circle cx="40" cy="25" r="1.8" fill="#f7e39c" />
          </g>
        );
      }
      if (tierRank >= 2) {
        return (
          <g>
            <path d="M24 29 Q25 18 40 18 Q55 18 56 29 Q40 24 24 29 Z" fill={garmentDeep} stroke={accentColor} strokeWidth="1.1" />
          </g>
        );
      }
      return null;
    }

    if (gov === 'theocracy') {
      if (tierRank >= 3) {
        return (
          <g>
            <path d="M26 29 L40 6 L54 29 Q40 24 26 29 Z" fill="#efe9da" stroke="#d9b153" strokeWidth="1.4" />
            <line x1="40" y1="8" x2="40" y2="27" stroke="#d9b153" strokeWidth="2" />
            <path d="M31 21 H49" stroke="#d9b153" strokeWidth="1.8" />
            <circle cx="40" cy="21" r="2" fill={baseColor} />
          </g>
        );
      }
      if (tierRank >= 1) {
        return <path d="M28 27 Q40 18 52 27 Q40 23 28 27 Z" fill={garmentDeep} stroke={accentColor} strokeWidth="0.9" />;
      }
      return null;
    }

    if (gov === 'tribal') {
      if (tierRank >= 4) {
        return (
          <g>
            <path d="M25 28 H55 L54 23 H26 Z" fill="#9a7a4f" stroke="#f0d188" strokeWidth="1" />
            <path d="M26 25 Q18 17 21 11 Q23 19 29 24 Z" fill="#e6dcc6" stroke="#665842" strokeWidth="0.8" />
            <path d="M54 25 Q62 17 59 11 Q57 19 51 24 Z" fill="#e6dcc6" stroke="#665842" strokeWidth="0.8" />
            <circle cx="40" cy="25.5" r="2" fill="#e06558" />
          </g>
        );
      }
      if (tierRank >= 2) {
        return (
          <g>
            <path d="M26 27 H54 V23 H26 Z" fill="#707882" stroke="#c8a862" strokeWidth="1" />
            <circle cx="40" cy="25" r="1.5" fill="#d9b153" />
          </g>
        );
      }
      return null;
    }

    // Feudal (default)
    if (tierRank >= 5) {
      return (
        <g>
          <path d="M25 27 L25 14 L32 20 L40 9 L48 20 L55 14 L55 27 Z" fill="#f2cf72" stroke="#6b4b12" strokeWidth="1" />
          <path d="M26 23 Q40 5 54 23" fill="none" stroke="#f5d980" strokeWidth="2" />
          <circle cx="40" cy="9" r="2" fill="#e0584f" stroke="#5b3b0e" strokeWidth="0.7" />
          <circle cx="33" cy="23.5" r="1.6" fill="#4f9cd9" />
          <circle cx="47" cy="23.5" r="1.6" fill="#59b879" />
        </g>
      );
    }
    if (tierRank === 4) {
      return (
        <g>
          <path d="M26 27 L27 15 L33 21 L40 12 L47 21 L53 15 L54 27 Z" fill="#e8bf5c" stroke="#614312" strokeWidth="1" />
          <circle cx="40" cy="23" r="1.8" fill="#d94e45" />
          <circle cx="32" cy="23.5" r="1.2" fill="#5d9fd6" />
          <circle cx="48" cy="23.5" r="1.2" fill="#5d9fd6" />
        </g>
      );
    }
    if (tierRank === 3) {
      return (
        <g>
          <path d="M27 27 L28 19 L34 23 L40 17 L46 23 L52 19 L53 27 Z" fill="#d8b058" stroke="#5b4118" strokeWidth="0.9" />
          <circle cx="40" cy="24" r="1.4" fill="#73c6f0" />
        </g>
      );
    }
    if (tierRank === 2) {
      return (
        <g>
          <path d="M26 27 Q40 23 54 27 L54 24 Q40 20 26 24 Z" fill="#c9a555" stroke="#4f3915" strokeWidth="0.8" />
          <circle cx="40" cy="24" r="1.3" fill={baseColor} />
        </g>
      );
    }
    return <path d="M27 27 Q40 24 53 27 L53 25 Q40 22 27 25 Z" fill="#8b95a1" stroke="#39414a" strokeWidth="0.7" />;
  };

  return (
    <svg
      x={x}
      y={y}
      width={width}
      height={height}
      viewBox="0 0 80 80"
      role="img"
      aria-label={`Portrait of ${character.name}`}
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="2" y="2" width="76" height="76" rx={radius} />
        </clipPath>
        <linearGradient id={bgId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={alive ? shadeHex(baseColor, 0.42) : '#26292e'} />
          <stop offset="55%" stopColor={alive ? '#1a2432' : '#1b1d20'} />
          <stop offset="100%" stopColor={alive ? '#0e141c' : '#121316'} />
        </linearGradient>
        <linearGradient id={garmentId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={garmentPrimary} />
          <stop offset="100%" stopColor={garmentDeep} />
        </linearGradient>
        <radialGradient id={vigId} cx="50%" cy="38%" r="60%">
          <stop offset="55%" stopColor="rgba(0,0,0,0)" />
          <stop offset="100%" stopColor={domStat === 'intrigue' ? 'rgba(5,4,10,0.68)' : 'rgba(6,9,14,0.42)'} />
        </radialGradient>
        {!alive && (
          <filter id={deadFilterId}>
            <feColorMatrix
              type="matrix"
              values="
                0.35 0.45 0.16 0 0.03
                0.31 0.41 0.15 0 0.01
                0.24 0.31 0.12 0 -0.01
                0    0    0    1 0
              "
            />
          </filter>
        )}
      </defs>

      <g clipPath={`url(#${clipId})`} filter={!alive ? `url(#${deadFilterId})` : undefined}>
        {/* Backdrop */}
        <rect x="0" y="0" width="80" height="80" fill={`url(#${bgId})`} />

        {/* Subtle heraldic halo behind noble head */}
        <circle
          cx="40"
          cy="37"
          r={domStat === 'learning' ? 27 : 23}
          fill={domStat === 'learning' ? 'rgba(125, 211, 252, 0.12)' : 'rgba(242, 207, 114, 0.08)'}
        />

        {/* Intrigue hood backing */}
        {domStat === 'intrigue' && (
          <path
            d="M16 78 C16 40 22 14 40 13 C58 14 64 40 64 78 Z"
            fill="#191624"
            stroke="#362c4a"
            strokeWidth="1.2"
          />
        )}

        {/* Back Hair */}
        {isFemale ? (
          hairStyle % 2 === 0 ? (
            <path d="M23 36 C21 52 20 64 25 70 L55 70 C60 64 59 52 57 36 C56 20 24 20 23 36 Z" fill={hair} />
          ) : (
            <path d="M24 35 C22 48 25 58 29 61 L51 61 C55 58 58 48 56 35 C55 21 25 21 24 35 Z" fill={hair} />
          )
        ) : hairStyle === 3 ? (
          <path d="M25 34 C24 44 26 52 29 55 L51 55 C54 52 56 44 55 34 C54 20 26 20 25 34 Z" fill={hair} />
        ) : (
          <path d="M26 35 C25 22 55 22 54 35 L54 44 H26 Z" fill={hair} />
        )}

        {/* Shoulders / Mantle */}
        <path
          d={
            gov === 'tribal'
              ? 'M8 80 Q13 55 31 53 L40 57 L49 53 Q67 55 72 80 Z'
              : 'M11 80 Q16 56 32 54 L40 58 L48 54 Q64 56 69 80 Z'
          }
          fill={`url(#${garmentId})`}
          stroke={shadeHex(baseColor, 0.35)}
          strokeWidth="1.2"
        />

        {/* Government mantle detail */}
        {gov === 'tribal' && (
          <path
            d="M15 62 Q24 52 40 56 Q56 52 65 62 Q61 68 40 64 Q19 68 15 62 Z"
            fill="#6c5d4c"
            stroke="#453a2e"
            strokeWidth="1"
          />
        )}
        {gov === 'republic' && (
          <path d="M29 55 L40 80 L51 55" fill="none" stroke="#f2cf72" strokeWidth="2.4" opacity="0.85" />
        )}
        {gov === 'theocracy' && (
          <>
            <rect x="29" y="54" width="6" height="26" fill="#f0e8d4" stroke="#d9b153" strokeWidth="0.9" />
            <rect x="45" y="54" width="6" height="26" fill="#f0e8d4" stroke="#d9b153" strokeWidth="0.9" />
          </>
        )}

        {/* Dominant attribute garment cues */}
        {domStat === 'martial' && (
          <g>
            <path d="M14 66 Q22 55 31 58 L28 67 Z" fill="#6f7c8a" stroke="#b9c6d4" strokeWidth="1" />
            <path d="M66 66 Q58 55 49 58 L52 67 Z" fill="#6f7c8a" stroke="#b9c6d4" strokeWidth="1" />
            <line x1="28" y1="56" x2="54" y2="80" stroke="#423226" strokeWidth="3.2" />
          </g>
        )}
        {domStat === 'diplomacy' && (
          <path d="M26 55 L58 80 L50 80 L22 58 Z" fill={accentColor} opacity="0.82" />
        )}
        {domStat === 'stewardship' && (
          <g>
            <path d="M24 58 Q40 65 56 58" fill="none" stroke="#d7ccb8" strokeWidth="4" strokeLinecap="round" />
            <circle cx="40" cy="62" r="3.4" fill="#f2cf72" stroke="#5e4312" strokeWidth="1" />
          </g>
        )}
        {domStat === 'learning' && (
          <path d="M31 55 Q40 64 49 55" fill="none" stroke="#9ec5e6" strokeWidth="2.8" />
        )}

        {/* Trait chest accents */}
        {hasGreedy && (
          <path d="M28 57 Q40 71 52 57" fill="none" stroke="#f5cb54" strokeWidth="2.2" strokeDasharray="3 1.5" />
        )}
        {hasZealous && (
          <g stroke="#f2e6c2" strokeWidth="1.5">
            <line x1="40" y1="61" x2="40" y2="71" />
            <line x1="36.5" y1="65" x2="43.5" y2="65" />
          </g>
        )}

        {/* Neck */}
        <rect x="34.5" y={headY + 11} width="11" height="11" rx="4" fill={skinDark} />

        {/* Ears */}
        <ellipse cx={40 - headRx + 0.3} cy={eyeY + 2} rx="2.3" ry="3.6" fill={skin} stroke={skinDark} strokeWidth="0.7" />
        <ellipse cx={40 + headRx - 0.3} cy={eyeY + 2} rx="2.3" ry="3.6" fill={skin} stroke={skinDark} strokeWidth="0.7" />

        {/* Head */}
        {renderFaceShape()}

        {/* Subtle cheek shadow */}
        <ellipse cx={40 - headRx + 4} cy={eyeY + 6} rx="3" ry="1.8" fill="rgba(160, 72, 62, 0.14)" />
        <ellipse cx={40 + headRx - 4} cy={eyeY + 6} rx="3" ry="1.8" fill="rgba(160, 72, 62, 0.14)" />

        {/* Elder age creases */}
        {isElder && (
          <g stroke={skinDark} strokeWidth="0.75" fill="none" opacity="0.65">
            <path d="M33 30 Q40 28.5 47 30" />
            <path d="M34 32.5 Q40 31.3 46 32.5" />
            <path d="M31 44 Q33 46.5 32 49" />
            <path d="M49 44 Q47 46.5 48 49" />
          </g>
        )}

        {/* Facial Hair */}
        {beardStyle === 1 && (
          <path d={`M${40 - headRx + 1.5} ${mouthY - 2} Q40 ${headY + headRy + 2} ${40 + headRx - 1.5} ${mouthY - 2} L${40 + headRx - 2.5} ${mouthY + 1} Q40 ${headY + headRy - 3} ${40 - headRx + 2.5} ${mouthY + 1} Z`} fill={hair} opacity="0.72" />
        )}
        {beardStyle === 2 && (
          <path d={`M${40 - headRx + 1} ${mouthY - 4} Q40 ${headY + headRy + 8} ${40 + headRx - 1} ${mouthY - 4} Q40 ${mouthY - 1} ${40 - headRx + 1} ${mouthY - 4} Z`} fill={hair} />
        )}
        {beardStyle === 3 && (
          <path d={`M36 ${mouthY + 1} L40 ${headY + headRy + 5} L44 ${mouthY + 1} Z`} fill={hair} />
        )}
        {(beardStyle === 2 || beardStyle === 4) && (
          <path d={`M33.5 ${mouthY - 2} Q37 ${mouthY - 4.2} 40 ${mouthY - 2.6} Q43 ${mouthY - 4.2} 46.5 ${mouthY - 2}`} fill="none" stroke={hair} strokeWidth="2.1" strokeLinecap="round" />
        )}

        {/* Eyes */}
        {alive ? (
          <g>
            <ellipse cx="34.5" cy={eyeY} rx={isChild ? 2.6 : 2.3} ry={isChild ? 1.9 : 1.5} fill="#f4f2ed" />
            <ellipse cx="45.5" cy={eyeY} rx={isChild ? 2.6 : 2.3} ry={isChild ? 1.9 : 1.5} fill="#f4f2ed" />
            <circle cx="34.5" cy={eyeY} r={isChild ? 1.3 : 1.15} fill={eyeColor} />
            <circle cx="45.5" cy={eyeY} r={isChild ? 1.3 : 1.15} fill={eyeColor} />
            <circle cx="34.9" cy={eyeY - 0.35} r="0.38" fill="#ffffff" />
            <circle cx="45.9" cy={eyeY - 0.35} r="0.38" fill="#ffffff" />
          </g>
        ) : (
          <g stroke="#2a2420" strokeWidth="1.2" fill="none" strokeLinecap="round">
            <path d={`M32 ${eyeY} Q34.5 ${eyeY + 1.8} 37 ${eyeY}`} />
            <path d={`M43 ${eyeY} Q45.5 ${eyeY + 1.8} 48 ${eyeY}`} />
          </g>
        )}

        {/* Brows */}
        <g stroke={hair} strokeWidth={isFemale ? 1.1 : 1.5} strokeLinecap="round" fill="none">
          {sternMood ? (
            <>
              <path d={`M31.5 ${eyeY - 3.6} L37.2 ${eyeY - 2.4}`} />
              <path d={`M48.5 ${eyeY - 3.6} L42.8 ${eyeY - 2.4}`} />
            </>
          ) : browStyle === 1 ? (
            <>
              <path d={`M31.8 ${eyeY - 3.2} Q34.5 ${eyeY - 4.4} 37.2 ${eyeY - 3.2}`} />
              <path d={`M42.8 ${eyeY - 3.2} Q45.5 ${eyeY - 4.4} 48.2 ${eyeY - 3.2}`} />
            </>
          ) : (
            <>
              <path d={`M31.8 ${eyeY - 3.1} L37.2 ${eyeY - 3.1}`} />
              <path d={`M42.8 ${eyeY - 3.1} L48.2 ${eyeY - 3.1}`} />
            </>
          )}
        </g>

        {/* Nose */}
        <path
          d={
            noseStyle === 0
              ? `M40 ${eyeY + 0.5} L38.8 ${eyeY + 5.2} L40.8 ${eyeY + 5.5}`
              : noseStyle === 1
                ? `M40 ${eyeY + 0.8} Q41.5 ${eyeY + 4.8} 39.2 ${eyeY + 5.4}`
                : `M39.5 ${eyeY + 1} L39.2 ${eyeY + 5} H41`
          }
          fill="none"
          stroke={skinDark}
          strokeWidth="1.05"
          strokeLinecap="round"
        />

        {/* Mouth */}
        <path
          d={
            !alive
              ? `M36.5 ${mouthY} Q40 ${mouthY - 0.2} 43.5 ${mouthY}`
              : smirkMood
                ? `M36 ${mouthY} Q40.5 ${mouthY + 1.4} 44.5 ${mouthY - 1.2}`
                : smileMood
                  ? `M36 ${mouthY - 0.5} Q40 ${mouthY + 2.4} 44 ${mouthY - 0.5}`
                  : sternMood
                    ? `M36.2 ${mouthY + 0.6} Q40 ${mouthY - 0.9} 43.8 ${mouthY + 0.6}`
                    : `M36.5 ${mouthY} H43.5`
          }
          fill="none"
          stroke={isFemale ? '#8e4542' : '#6c3a32'}
          strokeWidth="1.25"
          strokeLinecap="round"
        />

        {/* Brave scar */}
        {hasBrave && (
          <path d={`M42.5 ${eyeY - 2.5} L47.5 ${mouthY - 1.5}`} stroke="#8e403b" strokeWidth="1.05" opacity="0.72" strokeLinecap="round" />
        )}

        {/* Front Hair */}
        {isFemale ? (
          hairStyle === 0 ? (
            <path d={`M26 ${headY - 2} Q30 18 40 20 Q50 18 54 ${headY - 2} Q46 25 40 24 Q34 25 26 ${headY - 2} Z`} fill={hair} />
          ) : hairStyle === 1 ? (
            <path d={`M26 ${headY - 2} Q33 19 40 25 Q47 19 54 ${headY - 2} Q49 17 40 19 Q31 17 26 ${headY - 2} Z`} fill={hair} />
          ) : (
            <path d={`M26 ${headY - 1} Q28 19 40 19 Q52 19 54 ${headY - 1} Q48 26 40 22 Q32 26 26 ${headY - 1} Z`} fill={hair} />
          )
        ) : (
          hairStyle === 0 ? (
            <path d={`M26 ${headY - 2} Q28 19 40 19 Q52 19 54 ${headY - 2} Q48 25 40 25 Q32 25 26 ${headY - 2} Z`} fill={hair} />
          ) : hairStyle === 1 ? (
            <path d={`M26 ${headY - 3} Q32 20 40 21 Q48 20 54 ${headY - 3} Q47 28 33 23 Z`} fill={hair} />
          ) : hairStyle === 2 ? (
            <path d={`M26 ${headY - 1} Q29 22 40 22 Q51 22 54 ${headY - 1} L54 ${headY - 8} Q40 17 26 ${headY - 8} Z`} fill={hair} />
          ) : (
            <path d={`M26 ${headY - 2} Q31 18 40 18 Q49 18 54 ${headY - 2} Q49 23 40 24 Q31 23 26 ${headY - 2} Z`} fill={hair} />
          )
        )}

        {/* Hair highlight */}
        <path d="M32 23 Q40 19.5 48 23" fill="none" stroke={hairHighlight} strokeWidth="1" opacity="0.32" />

        {/* Genius golden laurel accent */}
        {hasGenius && (
          <g fill="none" stroke="#f5d061" strokeWidth="1.4" opacity="0.9">
            <path d="M24 31 Q21 24 27 19" />
            <path d="M56 31 Q59 24 53 19" />
          </g>
        )}

        {/* Headgear */}
        {renderHeadgear()}

        {/* Vignette overlay */}
        <rect x="0" y="0" width="80" height="80" fill={`url(#${vigId})`} />
      </g>

      {/* Double medieval portrait frame */}
      {showFrame && (
        <>
          <rect
            x="2"
            y="2"
            width="76"
            height="76"
            rx={radius}
            fill="none"
            stroke={frameStroke}
            strokeWidth="2.4"
          />
          <rect
            x="4.5"
            y="4.5"
            width="71"
            height="71"
            rx={Math.max(2, radius - 2)}
            fill="none"
            stroke="rgba(12, 16, 22, 0.55)"
            strokeWidth="1"
          />
        </>
      )}
    </svg>
  );
}

interface RulerPortraitProps extends RulerPortraitDataProps {
  size?: PortraitSize;
  showCrestBadge?: boolean;
  className?: string;
}

export function RulerPortrait({
  character,
  dynasty,
  house,
  primaryTitle,
  size = 'md',
  showCrestBadge = false,
  showFrame = true,
  className,
}: RulerPortraitProps) {
  const px = resolveSize(size);
  const crestSize = Math.max(14, Math.round(px * 0.34));
  const radius = px <= 26 ? 12 : 9;

  return (
    <span className={`portrait-wrap${className ? ` ${className}` : ''}`} style={{ width: px, height: px }}>
      <RulerPortraitSvg
        character={character}
        dynasty={dynasty}
        house={house}
        primaryTitle={primaryTitle}
        showFrame={showFrame}
        width={px}
        height={px}
        radius={radius}
      />
      {showCrestBadge && dynasty && (
        <span className="portrait-crest-badge">
          <HeraldicCrest
            dynastyId={dynasty.id}
            color={house?.color ?? dynasty.color}
            borderColor={house?.borderColor ?? dynasty.borderColor}
            size={crestSize}
            title={`Dynasty ${dynasty.name}`}
          />
        </span>
      )}
    </span>
  );
}
