import { useId, useMemo, type ReactNode } from "react";

/**
 * Identity is the interface: anonymous is cool, frosted and out of focus;
 * revealed is warm and sharp. An anonymous avatar is worked out from the
 * username alone, so both people see the same one and it says nothing
 * about who is behind it.
 */

function seeded(text: string): () => number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/* Cool, desaturated slate tones only; warmth is reserved for reveal. */
const tones = ["#7d8ea3", "#64748b", "#8fa3b8", "#5b7186", "#93a5b5", "#6e8299"];

export function AnonymousAvatar({ name, size = 44 }: { name: string; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const blobs = useMemo(() => {
    const rand = seeded(name);
    return Array.from({ length: 4 }, () => ({
      cx: 12 + rand() * 24,
      cy: 12 + rand() * 24,
      r: 9 + rand() * 11,
      fill: tones[Math.floor(rand() * tones.length)]!,
      opacity: 0.35 + rand() * 0.4,
    }));
  }, [name]);
  return (
    <svg
      className="anon-avatar"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={`Anonymous, ${name}`}
      style={{ width: size, height: size }}
    >
      <defs>
        <clipPath id={`clip-${uid}`}><circle cx="24" cy="24" r="24" /></clipPath>
        <filter id={`frost-${uid}`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <g clipPath={`url(#clip-${uid})`}>
        <rect width="48" height="48" className="anon-bg" />
        <g filter={`url(#frost-${uid})`}>
          {blobs.map((b, i) => (
            <circle key={i} cx={b.cx} cy={b.cy} r={b.r} fill={b.fill} opacity={b.opacity} />
          ))}
        </g>
        <circle cx="24" cy="24" r="23.25" className="anon-ring" fill="none" />
      </g>
    </svg>
  );
}

/**
 * The mark: an aperture resolving left to right: the left half is frosted
 * (halftone dots in cool slate, so it still reads as texture at 16px where a
 * blur filter would vanish), the right half is clear, and one sharp amber
 * point sits in focus. Same geometry as public/icon.svg.
 */
export function LogoMark({ size = 32 }: { size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const dots: Array<[number, number]> = [];
  for (let x = 9; x <= 21; x += 4) for (let y = 9; y <= 39; y += 4) {
    if ((x - 24) ** 2 + (y - 24) ** 2 < 19 ** 2) dots.push([x + ((y / 4) % 2) * 2, y]);
  }
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <clipPath id={`logo-clip-${uid}`}><circle cx="24" cy="24" r="20" /></clipPath>
      </defs>
      <g clipPath={`url(#logo-clip-${uid})`}>
        <rect x="4" y="4" width="20" height="40" className="logo-frost" />
        {dots.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.15" className="logo-grain" />)}
      </g>
      <circle cx="24" cy="24" r="20" className="logo-ring" fill="none" />
      <line x1="24" y1="4" x2="24" y2="44" className="logo-ring" strokeWidth="1.5" />
      <circle cx="33" cy="24" r="5" className="logo-dot" />
    </svg>
  );
}

export function Wordmark({ size = 36 }: { size?: number }) {
  return (
    <span className="wordmark">
      <LogoMark size={size} />
      <span>Touch Grass</span>
    </span>
  );
}

const iconProps = {
  width: 21,
  height: 21,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export const CompassIcon = () => (
  <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></svg>
);
export const SearchIcon = () => (
  <svg {...iconProps}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" /></svg>
);
export const ChatIcon = () => (
  <svg {...iconProps}><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5Z" /></svg>
);
export const UserIcon = () => (
  <svg {...iconProps}><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></svg>
);
export const EyeIcon = () => (
  <svg {...iconProps} width={17} height={17}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="3" /></svg>
);
export const EyeOffIcon = () => (
  <svg {...iconProps} width={17} height={17}><path d="M4 4l16 16" /><path d="M10.6 6.2A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.3 3.7M6.6 7.4A16.4 16.4 0 0 0 2.5 12S6 18 12 18c1.5 0 2.8-.3 4-.9" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>
);

export const MoreIcon = () => (
  <svg {...iconProps}><circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none" /></svg>
);
export const BackIcon = () => (
  <svg {...iconProps}><path d="m14.5 5.5-6 6.5 6 6.5" /></svg>
);
export const SendIcon = () => (
  <svg {...iconProps}><path d="M12 19V5" /><path d="m5.5 11.5 6.5-6.5 6.5 6.5" /></svg>
);
export const ShieldIcon = () => (
  <svg {...iconProps} width={17} height={17}><path d="M12 3.5 5 6v5.5c0 4.4 2.9 7.4 7 9 4.1-1.6 7-4.6 7-9V6Z" /><path d="m9 11.8 2.2 2.2L15.5 9.5" /></svg>
);
export const CloseIcon = () => (
  <svg {...iconProps} width={18} height={18}><path d="m6 6 12 12M18 6 6 18" /></svg>
);
export const LinkIcon = () => (
  <svg {...iconProps} width={17} height={17}><path d="M10 14a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 10a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>
);

export const MenuIcon = () => (
  <svg {...iconProps}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
);
export const LogoutIcon = () => (
  <svg {...iconProps}><path d="M14 5H7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h7" /><path d="m11 15 3-3-3-3" /><path d="M14 12H4" /></svg>
);

export const GearIcon = () => (
  <svg {...iconProps}><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" /></svg>
);
export const MoonIcon = () => (
  <svg {...iconProps}><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" /></svg>
);
export const ChevronIcon = () => (
  <svg {...iconProps} width={17} height={17}><path d="m9.5 5.5 6 6.5-6 6.5" /></svg>
);
export const InfoIcon = () => (
  <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><circle cx="12" cy="8" r="0.6" fill="currentColor" /></svg>
);

/**
 * Default avatars for known people without a photo: luminous, warm gradient
 * mesh orbs generated deterministically from the name, contrasting with the
 * cool frosted slate used for anonymous usernames. No initials, no external
 * requests.
 */
const orbPalettes: Array<[string, string, string, string]> = [
  ["#26190f", "#f0a832", "#d96b3a", "#ffe2a6"], // amber honey
  ["#2b171b", "#e5735f", "#c95b7a", "#ffd4c8"], // terracotta rose
  ["#241a2e", "#d98bb8", "#f0a832", "#fce0ee"], // plum sunset
  ["#172622", "#5fb8a6", "#e0b354", "#daf5ec"], // sage gold
  ["#1c2330", "#6fa8c9", "#e59a5b", "#e0f0fb"], // dusk apricot
  ["#2a1f14", "#f0c75e", "#c97a4a", "#fff2cc"], // saffron sand
  ["#291815", "#e8846b", "#9b6b9e", "#ffe0d4"], // coral twilight
  ["#222416", "#a8c66c", "#e6a94b", "#eef6d4"], // moss ochre
  ["#2b1a24", "#c86d8e", "#f09c5a", "#f9dce6"], // berry amber
  ["#1f1c2e", "#8e8fd9", "#e59572", "#e8e6ff"], // twilight glow
];

export function IllustratedAvatar({ name, size = 44 }: { name: string; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const orb = useMemo(() => {
    const rand = seeded(name.toLowerCase());
    const palette = orbPalettes[Math.floor(rand() * orbPalettes.length)]!;
    const angle = rand() * Math.PI * 2;
    const spread = 10 + rand() * 5;
    return {
      bg: palette[0],
      c1: palette[1],
      c2: palette[2],
      core: palette[3],
      x1: 24 + Math.cos(angle) * spread,
      y1: 24 + Math.sin(angle) * spread,
      r1: 15 + rand() * 5,
      x2: 24 + Math.cos(angle + 2.35) * (spread + 1.5),
      y2: 24 + Math.sin(angle + 2.35) * (spread + 1.5),
      r2: 14 + rand() * 5,
      xc: 24 + Math.cos(angle + 4.3) * 6,
      yc: 24 + Math.sin(angle + 4.3) * 6 - 3,
      rc: 9 + rand() * 3,
      hx: 17 + rand() * 4,
      hy: 14 + rand() * 3,
    };
  }, [name]);

  return (
    <svg className="face revealed illustrated" width={size} height={size} viewBox="0 0 48 48"
      role="img" aria-label={name} style={{ width: size, height: size }}>
      <defs>
        <clipPath id={`ill-${uid}`}><circle cx="24" cy="24" r="24" /></clipPath>
        <filter id={`orb-blur-${uid}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6.5" />
        </filter>
        <radialGradient id={`orb-bg-${uid}`} cx="32%" cy="28%" r="78%">
          <stop offset="0%" stopColor={orb.c1} stopOpacity="0.42" />
          <stop offset="100%" stopColor={orb.bg} />
        </radialGradient>
        <radialGradient id={`orb-core-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={orb.core} stopOpacity="0.95" />
          <stop offset="55%" stopColor={orb.c1} stopOpacity="0.45" />
          <stop offset="100%" stopColor={orb.c1} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`orb-sheen-${uid}`} cx="30%" cy="22%" r="55%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.32" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#ill-${uid})`}>
        <rect width="48" height="48" fill={orb.bg} />
        <rect width="48" height="48" fill={`url(#orb-bg-${uid})`} />
        <g filter={`url(#orb-blur-${uid})`}>
          <circle cx={orb.x1} cy={orb.y1} r={orb.r1} fill={orb.c1} opacity="0.92" />
          <circle cx={orb.x2} cy={orb.y2} r={orb.r2} fill={orb.c2} opacity="0.88" />
        </g>
        <circle cx={orb.xc} cy={orb.yc} r={orb.rc + 5} fill={`url(#orb-core-${uid})`} />
        <circle cx={orb.hx} cy={orb.hy} r="18" fill={`url(#orb-sheen-${uid})`} />
        <circle cx="24" cy="24" r="23.25" fill="none" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="1" />
      </g>
    </svg>
  );
}

export const PencilIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /><path d="m15 5 4 4" />
  </svg>
);

const menuIcon = (paths: ReactNode) => ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths}</svg>
);
export const FlagIcon = menuIcon(<><path d="M5 21V4" /><path d="M5 4h13l-2.5 4L18 12H5" /></>);
export const BanIcon = menuIcon(<><circle cx="12" cy="12" r="9" /><path d="m5.5 5.5 13 13" /></>);
export const TrashIcon = menuIcon(<><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /><path d="M10 11v6M14 11v6" /></>);
export const BellIcon = menuIcon(<><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6" /><path d="M10 20a2.2 2.2 0 0 0 4 0" /></>);
export const BellOffIcon = menuIcon(<><path d="M6 9a6 6 0 0 1 10.5-4M18 9c0 5 2 6 2 6H9" /><path d="M10 20a2.2 2.2 0 0 0 4 0" /><path d="m3 3 18 18" /></>);
export const EraserIcon = menuIcon(<><path d="m7 21-4.3-4.3a2.4 2.4 0 0 1 0-3.4L12 4l8 8-6.3 6.3" /><path d="M7 21h13" /><path d="m9 11 6 6" /></>);
export const GlobeIcon = menuIcon(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" /></>);
export const TypeIcon = menuIcon(<><path d="M5 6V4h14v2M12 4v16M9 20h6" /></>);
export const SparklesIcon = menuIcon(<><path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7Z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z" /></>);
export const DatabaseIcon = menuIcon(<><ellipse cx="12" cy="5.5" rx="8" ry="3" /><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13" /><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>);
