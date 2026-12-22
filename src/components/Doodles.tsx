import type { ComponentType, CSSProperties, ReactNode } from "react";

type DoodleProps = {
  size?: number;
  className?: string;
  style?: CSSProperties;
};

const STROKE = "#5a6196";

function Svg({
  size = 48,
  className = "",
  style,
  viewBox = "0 0 64 64",
  children,
}: DoodleProps & { viewBox?: string; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={viewBox}
      fill="none"
      className={`doodle ${className}`.trim()}
      style={style}
      aria-hidden="true"
      focusable="false"
      stroke={STROKE}
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/* ---------- Hand-drawn space and garden doodles ---------- */

export function StarDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <path
        d="M32 8l6.8 14.7 15.9 2-11.7 11.1 3 15.9L32 43.8 17.9 51.7l3-15.9L9.3 24.7l15.9-2L32 8Z"
        fill="#fbe4a4"
      />
      <path d="M27 24.5c2-2 5-2.5 7-2" stroke="#fffdf7" strokeWidth="2" />
    </Svg>
  );
}

export function SparkleDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <path
        d="M30 10c1.6 12.6 7.6 18.6 20.2 20.2C37.6 31.8 31.6 37.8 30 50.4 28.4 37.8 22.4 31.8 10 30.2 22.4 28.6 28.4 22.6 30 10Z"
        fill="#fbe4a4"
      />
      <circle cx="51" cy="13" r="2.4" fill="#f8c9ad" strokeWidth="1.8" />
      <circle cx="14" cy="51" r="2" fill="#d9ccf7" strokeWidth="1.8" />
    </Svg>
  );
}

export function MoonDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <path d="M41 10A23 23 0 1 0 54 43 19 19 0 0 1 41 10Z" fill="#fbe4a4" />
      <circle cx="24" cy="27" r="2.6" fill="#f3c76a" strokeWidth="1.6" />
      <circle cx="30" cy="42" r="2" fill="#f3c76a" strokeWidth="1.4" />
      <path d="M50 15c.7 3.4 2.4 5.1 5.8 5.8-3.4.7-5.1 2.4-5.8 5.8-.7-3.4-2.4-5.1-5.8-5.8 3.4-.7 5.1-2.4 5.8-5.8Z" fill="#fffdf7" strokeWidth="1.8" />
    </Svg>
  );
}

export function PlanetDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <circle cx="32" cy="32" r="16.5" fill="#e7def7" />
      <ellipse cx="32" cy="33" rx="27" ry="8" transform="rotate(-18 32 33)" />
      <circle cx="26.5" cy="26.5" r="3.2" fill="#cdbcf5" strokeWidth="1.8" />
      <circle cx="37" cy="38" r="2.2" fill="#cdbcf5" strokeWidth="1.6" />
      <circle cx="38" cy="25" r="1.2" fill="#fffdf7" stroke="none" />
    </Svg>
  );
}

export function UfoDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <path d="M21 31c1-9 5.6-14 11-14s10 5 11 14Z" fill="#d9ccf7" />
      <ellipse cx="32" cy="32" rx="24" ry="7.5" fill="#f7cb52" />
      <ellipse cx="32" cy="29.5" rx="11" ry="3" fill="#fffdf7" opacity="0.65" stroke="none" />
      <circle cx="21" cy="32" r="2" fill="#fffdf7" strokeWidth="1.8" />
      <circle cx="32" cy="33.5" r="2" fill="#fffdf7" strokeWidth="1.8" />
      <circle cx="43" cy="32" r="2" fill="#fffdf7" strokeWidth="1.8" />
      <path d="M24 42l-4 12M32 43v13M40 42l4 12" stroke="#b9a8ee" strokeWidth="2.2" strokeDasharray="2 6" />
    </Svg>
  );
}

export function SunflowerDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <path d="M32 33c0 10 0 15-3 22" stroke="#7f9d7f" strokeWidth="2.8" />
      <path d="M31 47c-7-1-10-5-11-6 1 6 5 9 11 8Z" fill="#a9c6a3" stroke="#6f8f72" strokeWidth="2" />
      <path d="M32 53c6-1 9-4 10-5-1 5-4 8-10 7Z" fill="#a9c6a3" stroke="#6f8f72" strokeWidth="2" />
      {Array.from({ length: 10 }).map((_, i) => (
        <ellipse
          key={i}
          cx="32"
          cy="14"
          rx="5"
          ry="8.5"
          transform={`rotate(${i * 36} 32 26)`}
          fill={i % 2 === 0 ? "#f7cb52" : "#f9d264"}
          stroke="#c99733"
          strokeWidth="1.7"
        />
      ))}
      <circle cx="32" cy="26" r="7.4" fill="#8a5a34" />
      <circle cx="29.5" cy="24" r="1.1" fill="#d9a066" stroke="none" />
      <circle cx="34.5" cy="27.5" r="1.1" fill="#d9a066" stroke="none" />
      <circle cx="32" cy="22.5" r="0.9" fill="#d9a066" stroke="none" />
      <circle cx="30" cy="29" r="0.9" fill="#d9a066" stroke="none" />
    </Svg>
  );
}

export function TinyFlowerDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <path d="M32 31c0 9 1 15 3 21" stroke="#7f9d7f" strokeWidth="2.6" />
      <path d="M34 46c6-.5 9-3 10-4-1 4-4 6-10 6Z" fill="#a9c6a3" stroke="#6f8f72" strokeWidth="1.8" />
      {[0, 72, 144, 216, 288].map((deg, i) => {
        const rad = ((deg - 90) * Math.PI) / 180;
        return (
          <circle
            key={i}
            cx={32 + Math.cos(rad) * 8}
            cy={24 + Math.sin(rad) * 8}
            r="5.4"
            fill={i % 2 === 0 ? "#f8c9ad" : "#d9ccf7"}
          />
        );
      })}
      <circle cx="32" cy="24" r="4.6" fill="#f7cb52" strokeWidth="2" />
    </Svg>
  );
}

export function CloudDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <path
        d="M19 43c-7 0-11-4.5-11-10s4.5-9.5 10-9.5c2-7 8-11 15-11 8 0 14 5.5 15 13 6 .5 10 4.5 10 9.5 0 5.5-4.5 8-9.5 8H19Z"
        fill="#fffdf8"
      />
      <path d="M15 38c2-2 5-2.5 7-2" stroke="#e7def7" strokeWidth="2.2" />
      <circle cx="48" cy="14" r="2" fill="#f8c9ad" strokeWidth="1.6" />
    </Svg>
  );
}

export function HeartDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <path
        d="M32 53C15 42 9 34 9 25.5 9 18 15 13 21.5 13c4.2 0 8 2 10.5 5.2C34.5 15 38.3 13 42.5 13 49 13 55 18 55 25.5 55 34 49 42 32 53Z"
        fill="#f8c9ad"
      />
      <path d="M20 24c.6-3 3-5 6-5" stroke="#fffdf7" strokeWidth="2.2" />
    </Svg>
  );
}

export function FootprintsDoodle(props: DoodleProps) {
  const print = (x: number, y: number, rot: number, key: string) => (
    <g key={key} transform={`translate(${x} ${y}) rotate(${rot})`}>
      <ellipse cx="0" cy="3" rx="5.2" ry="7" fill="#d9ccf7" />
      <circle cx="-4.4" cy="-5" r="1.7" fill="#d9ccf7" strokeWidth="1.8" />
      <circle cx="0" cy="-6.6" r="1.7" fill="#d9ccf7" strokeWidth="1.8" />
      <circle cx="4.4" cy="-5" r="1.7" fill="#d9ccf7" strokeWidth="1.8" />
    </g>
  );
  return (
    <Svg {...props}>
      {print(19, 42, -18, "a")}
      {print(34, 27, 8, "b")}
      {print(48, 15, -8, "c")}
    </Svg>
  );
}

export function CometDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <path
        d="M45 14c1.6 9.6 5.4 13.4 15 15-9.6 1.6-13.4 5.4-15 15-1.6-9.6-5.4-13.4-15-15 9.6-1.6 13.4-5.4 15-15Z"
        fill="#fbe4a4"
      />
      <path d="M14 44C22 40 28 34 31 26M10 32c6-1 10-4 13-8M22 52c5-3 8-6 10-10" stroke="#b9a8ee" strokeWidth="2.2" strokeDasharray="3 6" />
    </Svg>
  );
}

export function OrbitDoodle(props: DoodleProps) {
  return (
    <Svg {...props}>
      <ellipse cx="32" cy="34" rx="25" ry="12" transform="rotate(-24 32 34)" strokeDasharray="3 5" />
      <circle cx="32" cy="32" r="9" fill="#cfe3d2" />
      <path d="M26 29c2-2.5 5-3 8-2" stroke="#fffdf7" strokeWidth="2" />
      <circle cx="53" cy="17" r="3" fill="#f7cb52" strokeWidth="1.8" />
    </Svg>
  );
}

/* ---------- Motivational handwritten-style notes ---------- */

type DoodleNoteProps = {
  children: ReactNode;
  icon?: "star" | "sunflower" | "heart" | "sparkle";
  className?: string;
};

const NOTE_ICONS: Record<NonNullable<DoodleNoteProps["icon"]>, ComponentType<DoodleProps>> = {
  star: StarDoodle,
  sunflower: SunflowerDoodle,
  heart: HeartDoodle,
  sparkle: SparkleDoodle,
};

export function DoodleNote({ children, icon = "sparkle", className = "" }: DoodleNoteProps) {
  const Icon = NOTE_ICONS[icon];
  return (
    <p className={`doodle-note ${className}`.trim()}>
      <Icon size={16} className="doodle-note__icon" />
      <span>{children}</span>
    </p>
  );
}

/* ---------- Fixed cosmic background doodles (visible behind every page) ---------- */

type BackdropItem = {
  C: ComponentType<DoodleProps>;
  size: number;
  style: CSSProperties;
  hide?: "sm" | "md";
};

const BACKDROP_ITEMS: BackdropItem[] = [
  { C: MoonDoodle, size: 56, style: { top: "4%", right: "3%", opacity: 0.65, transform: "rotate(10deg)" } },
  { C: CloudDoodle, size: 64, style: { top: "9%", left: "31%", opacity: 0.5 }, hide: "md" },
  { C: StarDoodle, size: 32, style: { top: "23%", left: "33%", opacity: 0.5, transform: "rotate(-14deg)" }, hide: "sm" },
  { C: PlanetDoodle, size: 50, style: { top: "28%", right: "2.4%", opacity: 0.6, transform: "rotate(-10deg)" } },
  { C: UfoDoodle, size: 72, style: { top: "43%", left: "28.5%", opacity: 0.5, transform: "rotate(-8deg)" }, hide: "md" },
  { C: SparkleDoodle, size: 26, style: { top: "56%", right: "4.5%", opacity: 0.55 } },
  { C: FootprintsDoodle, size: 46, style: { top: "66%", left: "30%", opacity: 0.45, transform: "rotate(16deg)" }, hide: "sm" },
  { C: CometDoodle, size: 46, style: { top: "72%", right: "5%", opacity: 0.5 } },
  { C: TinyFlowerDoodle, size: 40, style: { bottom: "18%", left: "29%", opacity: 0.5 }, hide: "md" },
  { C: HeartDoodle, size: 32, style: { bottom: "28%", right: "3.4%", opacity: 0.45, transform: "rotate(8deg)" }, hide: "sm" },
  { C: StarDoodle, size: 28, style: { bottom: "9%", left: "33%", opacity: 0.45, transform: "rotate(8deg)" } },
  { C: SunflowerDoodle, size: 76, style: { bottom: "3%", right: "4%", opacity: 0.62, transform: "rotate(10deg)" } },
  { C: OrbitDoodle, size: 46, style: { top: "84%", left: "34%", opacity: 0.45 }, hide: "md" },
  { C: SparkleDoodle, size: 22, style: { bottom: "15%", right: "14%", opacity: 0.4 }, hide: "sm" },
];

export function CosmicBackdrop() {
  return (
    <div className="cosmos" aria-hidden="true">
      {BACKDROP_ITEMS.map(({ C, size, style, hide }, i) => (
        <C
          key={i}
          size={size}
          style={style}
          className={`cosmos__doodle ${hide === "sm" ? "cosmos__doodle--hide-sm" : hide === "md" ? "cosmos__doodle--hide-md" : ""}`.trim()}
        />
      ))}
    </div>
  );
}

/* ---------- Per-page corner doodles (subtle, behind content) ---------- */

type PageDoodleVariant =
  | "dashboard"
  | "missions"
  | "checkin"
  | "companion"
  | "progress"
  | "vision"
  | "profile"
  | "onboarding";

type PageDoodleItem = {
  C: ComponentType<DoodleProps>;
  size: number;
  style: CSSProperties;
};

const PAGE_DOODLES: Record<PageDoodleVariant, PageDoodleItem[]> = {
  dashboard: [
    { C: SunflowerDoodle, size: 58, style: { top: 6, right: 10, transform: "rotate(12deg)", opacity: 0.7 } },
    { C: SparkleDoodle, size: 22, style: { top: 74, right: 78, opacity: 0.65 } },
    { C: UfoDoodle, size: 56, style: { top: 188, left: -20, transform: "rotate(-8deg)", opacity: 0.55 } },
    { C: FootprintsDoodle, size: 42, style: { top: 760, right: -10, transform: "rotate(-16deg)", opacity: 0.45 } },
  ],
  missions: [
    { C: PlanetDoodle, size: 48, style: { top: 18, right: 8, opacity: 0.65, transform: "rotate(12deg)" } },
    { C: StarDoodle, size: 24, style: { top: 90, right: 74, opacity: 0.6 } },
    { C: TinyFlowerDoodle, size: 40, style: { top: 152, left: -18, opacity: 0.6 } },
  ],
  checkin: [
    { C: MoonDoodle, size: 44, style: { top: 14, right: 10, opacity: 0.65, transform: "rotate(-8deg)" } },
    { C: HeartDoodle, size: 28, style: { top: 88, right: 70, opacity: 0.55, transform: "rotate(10deg)" } },
    { C: CloudDoodle, size: 48, style: { top: 168, left: -20, opacity: 0.55 } },
  ],
  companion: [
    { C: UfoDoodle, size: 54, style: { top: 12, right: 8, opacity: 0.62, transform: "rotate(6deg)" } },
    { C: SparkleDoodle, size: 24, style: { top: 86, right: 74, opacity: 0.6 } },
    { C: SunflowerDoodle, size: 46, style: { top: 160, left: -18, opacity: 0.58, transform: "rotate(-10deg)" } },
  ],
  progress: [
    { C: SunflowerDoodle, size: 56, style: { top: 6, right: 8, opacity: 0.68, transform: "rotate(10deg)" } },
    { C: CometDoodle, size: 40, style: { top: 84, right: 72, opacity: 0.55 } },
    { C: StarDoodle, size: 26, style: { top: 170, left: -12, opacity: 0.55, transform: "rotate(-12deg)" } },
  ],
  vision: [
    { C: SunflowerDoodle, size: 54, style: { top: 8, right: 10, opacity: 0.68, transform: "rotate(10deg)" } },
    { C: MoonDoodle, size: 38, style: { top: 86, right: 76, opacity: 0.55 } },
    { C: HeartDoodle, size: 28, style: { top: 170, left: -10, opacity: 0.55, transform: "rotate(-8deg)" } },
  ],
  profile: [
    { C: TinyFlowerDoodle, size: 48, style: { top: 8, right: 8, opacity: 0.65 } },
    { C: StarDoodle, size: 24, style: { top: 82, right: 66, opacity: 0.55, transform: "rotate(10deg)" } },
    { C: FootprintsDoodle, size: 40, style: { top: 178, left: -14, opacity: 0.45, transform: "rotate(12deg)" } },
  ],
  onboarding: [
    { C: UfoDoodle, size: 40, style: { top: "76%", right: 0, opacity: 0.5, transform: "rotate(-8deg)" } },
    { C: StarDoodle, size: 22, style: { bottom: 92, left: 6, opacity: 0.45 } },
  ],
};

export function PageDoodles({ variant }: { variant: PageDoodleVariant }) {
  return (
    <div className={`page-doodles page-doodles--${variant}`} aria-hidden="true">
      {PAGE_DOODLES[variant].map(({ C, size, style }, i) => (
        <C key={i} size={size} style={style} />
      ))}
    </div>
  );
}
