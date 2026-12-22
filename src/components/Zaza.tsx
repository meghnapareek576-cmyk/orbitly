import { useId } from "react";

export type ZazaPose = "happy" | "celebrate" | "encourage" | "proud" | "curious" | "wink" | "sassy" | "strict" | "gentle";

type ZazaProps = {
  pose?: ZazaPose;
  /** Height in pixels. Width follows the 200 × 210 view box. */
  size?: number;
  className?: string;
  /** When set, the alien is announced as an image with this label. */
  title?: string;
};

const OUTLINE = "#3a3f6b";

type ArmSpec = {
  d: string;
  hand: [number, number];
  fingers?: [number, number][];
};

type PoseSpec = {
  tilt: number;
  lift: number;
  left: ArmSpec;
  right: ArmSpec;
};

const POSES: Record<ZazaPose, PoseSpec> = {
  happy: {
    tilt: 0,
    lift: 0,
    left: { d: "M46 130 C36 138 30 146 27 154", hand: [25, 158] },
    right: {
      d: "M154 130 C166 122 175 112 179 102",
      hand: [181, 97],
      fingers: [
        [2, -11],
        [7, -8],
        [9, -3],
      ],
    },
  },
  celebrate: {
    tilt: -2,
    lift: -8,
    left: {
      d: "M46 130 C36 118 28 104 24 92",
      hand: [22, 86],
      fingers: [
        [-7, -8],
        [-2, -11],
        [4, -9],
      ],
    },
    right: {
      d: "M154 130 C164 118 172 104 176 92",
      hand: [178, 86],
      fingers: [
        [7, -8],
        [2, -11],
        [-4, -9],
      ],
    },
  },
  encourage: {
    tilt: 0,
    lift: 0,
    left: { d: "M46 132 C52 130 58 126 63 122", hand: [67, 119] },
    right: { d: "M154 132 C166 136 176 142 183 148", hand: [187, 152] },
  },
  proud: {
    tilt: 0,
    lift: 0,
    left: { d: "M46 128 C38 140 42 152 56 158", hand: [61, 159] },
    right: { d: "M154 128 C162 140 158 152 144 158", hand: [139, 159] },
  },
  curious: {
    tilt: -5,
    lift: 0,
    left: { d: "M46 132 C36 140 30 148 27 156", hand: [25, 160] },
    right: {
      d: "M154 130 C164 120 172 110 176 99",
      hand: [178, 93],
      fingers: [
        [2, -12],
        [7, -8],
      ],
    },
  },
  wink: {
    tilt: 0,
    lift: 0,
    left: { d: "M46 130 C36 138 30 146 27 154", hand: [25, 158] },
    right: {
      d: "M154 130 C166 122 175 112 179 102",
      hand: [181, 97],
      fingers: [
        [2, -11],
        [7, -8],
        [9, -3],
      ],
    },
  },
  sassy: {
    tilt: -3,
    lift: 0,
    left: { d: "M46 130 C36 138 30 146 27 154", hand: [25, 158] },
    right: { d: "M154 132 C166 136 176 142 183 148", hand: [187, 152] },
  },
  strict: {
    tilt: 0,
    lift: 0,
    left: { d: "M46 128 C38 140 42 152 56 158", hand: [61, 159] },
    right: { d: "M154 128 C162 140 158 152 144 158", hand: [139, 159] },
  },
  gentle: {
    tilt: 0,
    lift: -2,
    left: { d: "M46 132 C52 130 58 126 63 122", hand: [67, 119] },
    right: { d: "M154 132 C166 136 176 142 183 148", hand: [187, 152] },
  },
};

function HeartAccent({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <path
      d="M12 21s-8-4.9-8-10.4C4 7.6 6 5.5 8.6 5.5c1.6 0 2.8.8 3.4 1.8.6-1 1.8-1.8 3.4-1.8C18 5.5 20 7.6 20 10.6 20 16.1 12 21 12 21Z"
      transform={`translate(${x} ${y}) scale(${scale}) translate(-12 -16)`}
      fill="#f8c9ad"
      stroke={OUTLINE}
      strokeWidth={2.4 / scale}
      strokeLinejoin="round"
    />
  );
}

function SparkleAccent({ x, y, s = 1, fill = "#f5c64f" }: { x: number; y: number; s?: number; fill?: string }) {
  return (
    <path
      d="M0 -9 C1 -3 3 -1 9 0 C3 1 1 3 0 9 C-1 3 -3 1 -9 0 C-3 -1 -1 -3 0 -9 Z"
      transform={`translate(${x} ${y}) scale(${s})`}
      fill={fill}
      stroke={OUTLINE}
      strokeWidth={2.2 / s}
      strokeLinejoin="round"
    />
  );
}

/**
 * Zaza — an original blue-lavender alien buddy with big glossy eyes, two mismatched
 * antennae (a star and a ringed glow-bud), tiny three-fingered hands, crescent "moon boots"
 * and a sunflower crown. The same character art is reused with different poses and faces.
 */
export function Zaza({ pose = "happy", size = 140, className = "", title }: ZazaProps) {
  const uid = useId().replace(/:/g, "");
  const bodyGrad = `zaza-body-${uid}`;
  const bellyGrad = `zaza-belly-${uid}`;
  const spec = POSES[pose];
  const width = Math.round((size * 200) / 210);

  const eyebrow = (() => {
    if (pose === "celebrate") {
      return (
        <>
          <path d="M65 66 Q79 57 94 65" />
          <path d="M106 65 Q121 57 135 66" />
        </>
      );
    }
    if (pose === "encourage") {
      return (
        <>
          <path d="M65 73 Q77 64 92 66" />
          <path d="M108 66 Q123 64 135 73" />
        </>
      );
    }
    if (pose === "proud") {
      return (
        <>
          <path d="M65 70 Q79 65 93 71" />
          <path d="M108 65 Q122 58 135 65" />
        </>
      );
    }
    if (pose === "curious") {
      return (
        <>
          <path d="M65 70 Q79 64 93 70" />
          <path d="M107 61 Q122 53 135 61" />
        </>
      );
    }
    if (pose === "wink") {
      return (
        <>
          <path d="M65 70 Q79 64 93 70" />
          <path d="M106 58 Q121 50 135 61" />
        </>
      );
    }
    if (pose === "sassy") {
      return (
        <>
          <path d="M65 72 Q79 68 93 74" />
          <path d="M106 60 Q121 54 135 60" />
        </>
      );
    }
    if (pose === "strict") {
      return (
        <>
          <path d="M64 66 Q78 72 94 78" />
          <path d="M106 78 Q122 72 136 66" />
        </>
      );
    }
    if (pose === "gentle") {
      return (
        <>
          <path d="M65 68 Q79 62 93 66" />
          <path d="M107 66 Q121 62 135 68" />
        </>
      );
    }
    return (
      <>
        <path d="M65 70 Q79 64 93 70" />
        <path d="M107 70 Q121 64 135 70" />
      </>
    );
  })();

  const openEye = (cx: number, cy: number, rx = 15.5, ry = 18.5) => (
    <g>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#2f3461" />
      <ellipse cx={cx} cy={cy + 2} rx={rx - 4} ry={ry - 5} fill="#545e9f" opacity="0.85" />
      <circle cx={cx - 5} cy={cy - 7} r="4.8" fill="#fffdf7" />
      <circle cx={cx + 4.5} cy={cy + 6} r="2.2" fill="#ffe38a" />
      <circle cx={cx + 7} cy={cy - 4} r="1.4" fill="#fffdf7" opacity="0.85" />
    </g>
  );

  const closedEye = (cx: number) => (
    <path
      d={`M${cx - 13} 97 Q${cx} 82 ${cx + 13} 97`}
      stroke={OUTLINE}
      strokeWidth="4"
      strokeLinecap="round"
      fill="none"
    />
  );

  const eyes = (() => {
    if (pose === "celebrate") {
      return (
        <>
          {closedEye(79)}
          {closedEye(121)}
        </>
      );
    }
    if (pose === "proud") {
      return (
        <>
          {openEye(79, 95)}
          {closedEye(121)}
        </>
      );
    }
    if (pose === "curious") {
      return (
        <>
          {openEye(78, 96, 15, 18)}
          {openEye(123, 94, 18, 21)}
        </>
      );
    }
    if (pose === "wink") {
      return (
        <>
          {closedEye(79)}
          {openEye(121, 95)}
        </>
      );
    }
    if (pose === "sassy") {
      return (
        <>
          {openEye(78, 98, 15, 16)}
          {openEye(122, 98, 15, 16)}
        </>
      );
    }
    if (pose === "strict") {
      return (
        <>
          {openEye(79, 96, 14, 17)}
          {openEye(121, 96, 14, 17)}
        </>
      );
    }
    if (pose === "gentle") {
      return (
        <>
          {openEye(79, 95, 16, 19)}
          {openEye(121, 95, 16, 19)}
        </>
      );
    }
    return (
      <>
        {openEye(79, 95)}
        {openEye(121, 95)}
      </>
    );
  })();

  const mouth = (() => {
    if (pose === "celebrate") {
      return (
        <g>
          <path d="M83 114 Q100 142 117 114 Z" fill="#4b3461" stroke={OUTLINE} strokeWidth="3" strokeLinejoin="round" />
          <ellipse cx="100" cy="131" rx="7.5" ry="4.2" fill="#f2909e" />
        </g>
      );
    }
    if (pose === "curious") {
      return <ellipse cx="105" cy="121" rx="5.2" ry="6.4" fill="#4b3461" stroke={OUTLINE} strokeWidth="2.4" />;
    }
    if (pose === "wink") {
      return <path d="M88 118 Q100 129 112 118" stroke={OUTLINE} strokeWidth="3" strokeLinecap="round" fill="none" />;
    }
    if (pose === "sassy") {
      return <path d="M86 120 Q102 128 116 115" stroke={OUTLINE} strokeWidth="3" strokeLinecap="round" fill="none" />;
    }
    if (pose === "strict") {
      return <path d="M88 121 Q100 118 112 121" stroke={OUTLINE} strokeWidth="3" strokeLinecap="round" fill="none" />;
    }
    if (pose === "gentle") {
      return <path d="M88 118 Q100 126 112 118" stroke={OUTLINE} strokeWidth="3" strokeLinecap="round" fill="none" />;
    }
    if (pose === "proud") {
      return <path d="M88 120 Q101 128 114 114" stroke={OUTLINE} strokeWidth="3" strokeLinecap="round" fill="none" />;
    }
    if (pose === "encourage") {
      return <path d="M90 119 Q100 127 110 119" stroke={OUTLINE} strokeWidth="3" strokeLinecap="round" fill="none" />;
    }
    return <path d="M88 118 Q100 129 112 118" stroke={OUTLINE} strokeWidth="3" strokeLinecap="round" fill="none" />;
  })();

  const drawArm = (arm: ArmSpec, key: string) => {
    const [hx, hy] = arm.hand;
    return (
      <g key={key}>
        <path d={arm.d} stroke={OUTLINE} strokeWidth="13" strokeLinecap="round" fill="none" />
        <path d={arm.d} stroke="#a3b1f2" strokeWidth="7.5" strokeLinecap="round" fill="none" />
        {(arm.fingers ?? []).map(([fx, fy], i) => (
          <g key={i}>
            <line x1={hx} y1={hy} x2={hx + fx} y2={hy + fy} stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" />
            <line x1={hx} y1={hy} x2={hx + fx} y2={hy + fy} stroke="#b7a6f5" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        ))}
        <circle cx={hx} cy={hy} r="7.4" fill="#b7a6f5" stroke={OUTLINE} strokeWidth="2.6" />
      </g>
    );
  };

  const footPath =
    "M60 180 C58 189 65 195 76 195 C86 195 91 189 90 181 C86 184 81 185 75 184 C69 184 64 183 60 180 Z";

  return (
    <svg
      width={width}
      height={size}
      viewBox="0 0 200 210"
      fill="none"
      className={`zaza ${className}`.trim()}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient id={bodyGrad} x1="30" y1="20" x2="170" y2="190" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c4b4fa" />
          <stop offset="0.5" stopColor="#a5aef5" />
          <stop offset="1" stopColor="#8ea7ee" />
        </linearGradient>
        <linearGradient id={bellyGrad} x1="70" y1="108" x2="130" y2="172" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fffaf0" />
          <stop offset="1" stopColor="#fbe8c6" />
        </linearGradient>
      </defs>

      {/* soft ground shadow */}
      <ellipse cx="100" cy="198" rx="44" ry="6.5" fill="#3a3f6b" opacity={pose === "celebrate" ? 0.07 : 0.11} />

      <g transform={`translate(0 ${spec.lift}) rotate(${spec.tilt} 100 170)`}>
        {/* unusual feet: little crescent moon-boots with peach toe beans */}
        <g>
          <path d={footPath} fill="#93a9ef" stroke={OUTLINE} strokeWidth="2.8" strokeLinejoin="round" />
          <circle cx="64" cy="184" r="2.4" fill="#f8c9ad" />
          <circle cx="68" cy="189" r="2" fill="#f8c9ad" />
          <g transform="translate(200 0) scale(-1 1)">
            <path d={footPath} fill="#93a9ef" stroke={OUTLINE} strokeWidth="2.8" strokeLinejoin="round" />
            <circle cx="64" cy="184" r="2.4" fill="#f8c9ad" />
            <circle cx="68" cy="189" r="2" fill="#f8c9ad" />
          </g>
        </g>

        {/* side fins (ears) */}
        <g>
          <path d="M48 86 C34 78 24 86 25 98 C26 108 38 111 49 104 Z" fill="#9fb1f2" stroke={OUTLINE} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M42 96 C36 94 33 97 34 101" stroke="#d8ccf7" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M152 86 C166 78 176 86 175 98 C174 108 162 111 151 104 Z" fill="#9fb1f2" stroke={OUTLINE} strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M158 96 C164 94 167 97 166 101" stroke="#d8ccf7" strokeWidth="2.4" strokeLinecap="round" />
        </g>

        {/* antennae behind head: one ends in a star, one in a ringed glow-bud */}
        <g>
          <path d="M74 44 C58 38 44 36 36 26" stroke={OUTLINE} strokeWidth="7" strokeLinecap="round" fill="none" />
          <path d="M74 44 C58 38 44 36 36 26" stroke="#9fb1f2" strokeWidth="3.4" strokeLinecap="round" fill="none" />
          <path
            d="M35 12 C36.6 18 40 21.4 46 23 C40 24.6 36.6 28 35 34 C33.4 28 30 24.6 24 23 C30 21.4 33.4 18 35 12 Z"
            fill="#f7cb52"
            stroke={OUTLINE}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M126 44 C142 38 156 36 164 26" stroke={OUTLINE} strokeWidth="7" strokeLinecap="round" fill="none" />
          <path d="M126 44 C142 38 156 36 164 26" stroke="#9fb1f2" strokeWidth="3.4" strokeLinecap="round" fill="none" />
          <ellipse cx="166" cy="21" rx="12" ry="4.2" transform="rotate(-24 166 21)" fill="none" stroke="#f7cb52" strokeWidth="2.4" />
          <circle cx="166" cy="21" r="8" fill="#d3c2fa" stroke={OUTLINE} strokeWidth="2.6" />
          <circle cx="166" cy="21" r="2.8" fill="#f7cb52" />
        </g>

        {/* body */}
        <path
          d="M100 20 C131 20 153 43 154 74 C166 92 168 122 160 144 C151 170 128 187 100 187 C72 187 49 170 40 144 C32 122 34 92 46 74 C47 43 69 20 100 20 Z"
          fill={`url(#${bodyGrad})`}
          stroke={OUTLINE}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {/* soft top highlight */}
        <ellipse cx="76" cy="48" rx="20" ry="10" transform="rotate(-24 76 48)" fill="#fffdf7" opacity="0.26" />

        {/* body freckles */}
        <circle cx="59" cy="158" r="2.5" fill="#7b86d8" opacity="0.4" />
        <circle cx="67" cy="167" r="1.8" fill="#7b86d8" opacity="0.35" />
        <circle cx="142" cy="152" r="2.2" fill="#7b86d8" opacity="0.38" />
        <circle cx="151" cy="122" r="1.8" fill="#7b86d8" opacity="0.32" />
        <circle cx="118" cy="62" r="2" fill="#7b86d8" opacity="0.38" />
        <circle cx="88" cy="64" r="1.6" fill="#7b86d8" opacity="0.32" />

        {/* belly */}
        <ellipse cx="100" cy="142" rx="33" ry="31" fill={`url(#${bellyGrad})`} stroke="#ead9ba" strokeWidth="1.6" />
        {/* tiny sunflower on the belly */}
        <g transform="translate(100 144)">
          {Array.from({ length: 8 }).map((_, i) => (
            <ellipse
              key={i}
              cx="0"
              cy="-7.5"
              rx="2.6"
              ry="4.6"
              transform={`rotate(${i * 45})`}
              fill="#f7cb52"
              stroke="#d9a43a"
              strokeWidth="0.8"
            />
          ))}
          <circle cx="0" cy="0" r="3.4" fill="#8a5a34" />
          <circle cx="0" cy="0" r="1.1" fill="#e0ad74" />
        </g>

        {/* cheeks */}
        <ellipse cx="57" cy="115" rx="10" ry="6" fill="#f8b99c" opacity="0.68" />
        <ellipse cx="143" cy="115" rx="10" ry="6" fill="#f8b99c" opacity="0.68" />

        {/* eyes, brows, mouth */}
        <g stroke={OUTLINE} strokeWidth="2.8" strokeLinecap="round" fill="none">
          {eyebrow}
        </g>
        {eyes}
        {mouth}

        {/* arms and tiny hands */}
        {drawArm(spec.left, "left")}
        {drawArm(spec.right, "right")}

        {/* sunflower crown */}
        <g transform="translate(100 26)">
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(0)" fill="#f7cb52" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(30)" fill="#f9d264" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(60)" fill="#f7cb52" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(90)" fill="#f9d264" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(120)" fill="#f7cb52" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(150)" fill="#f9d264" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(180)" fill="#f7cb52" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(210)" fill="#f9d264" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(240)" fill="#f7cb52" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(270)" fill="#f9d264" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(300)" fill="#f7cb52" stroke="#c99733" strokeWidth="1.6" />
          <ellipse cx="0" cy="-14" rx="5.4" ry="9.4" transform="rotate(330)" fill="#f9d264" stroke="#c99733" strokeWidth="1.6" />
          <circle cx="0" cy="0" r="8" fill="#8a5a34" stroke={OUTLINE} strokeWidth="2.4" />
          <circle cx="-2.6" cy="-2.4" r="1.2" fill="#d9a066" />
          <circle cx="2.6" cy="1.6" r="1.2" fill="#d9a066" />
          <circle cx="2" cy="-3.4" r="0.9" fill="#d9a066" />
          <circle cx="-1.6" cy="3.2" r="0.9" fill="#d9a066" />
          <path d="M-11 15 C-18 13 -24 15 -28 19" stroke="#7f9d7f" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M11 15 C18 13 24 15 28 19" stroke="#7f9d7f" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M-27 18 C-33 13 -38 13 -41 14 C-37 19 -32 21 -27 19 Z" fill="#a9c6a3" stroke="#6f8f72" strokeWidth="1.6" />
          <path d="M27 18 C33 13 38 13 41 14 C37 19 32 21 27 19 Z" fill="#a9c6a3" stroke="#6f8f72" strokeWidth="1.6" />
        </g>
      </g>

      {/* pose accents */}
      {pose === "celebrate" && (
        <g>
          <HeartAccent x={24} y={66} scale={1} />
          <HeartAccent x={176} y={58} scale={0.85} />
          <SparkleAccent x={18} y={116} s={0.9} fill="#fbe4a4" />
          <SparkleAccent x={184} y={112} s={0.8} fill="#fffdf7" />
          <circle cx="44" cy="18" r="3" fill="#f8c9ad" />
          <circle cx="160" cy="38" r="2.6" fill="#f5c64f" />
          <circle cx="152" cy="72" r="2.2" fill="#b9a8ee" />
          <circle cx="48" cy="66" r="2.2" fill="#b9a8ee" />
        </g>
      )}
      {pose === "encourage" && (
        <g>
          <HeartAccent x={188} y={132} scale={0.72} />
          <SparkleAccent x={172} y={76} s={0.7} fill="#fbe4a4" />
          <SparkleAccent x={24} y={96} s={0.55} fill="#fffdf7" />
        </g>
      )}
      {pose === "proud" && (
        <g>
          <SparkleAccent x={26} y={84} s={0.85} fill="#f5c64f" />
          <SparkleAccent x={178} y={92} s={0.7} fill="#fffdf7" />
          <SparkleAccent x={168} y={58} s={0.6} fill="#b9a8ee" />
          <SparkleAccent x={34} y={124} s={0.5} fill="#fffdf7" />
        </g>
      )}
      {pose === "curious" && (
        <g>
          <SparkleAccent x={178} y={66} s={0.75} fill="#fbe4a4" />
          <circle cx="20" cy="104" r="2.4" fill="#b9a8ee" />
        </g>
      )}
      {pose === "happy" && (
        <g>
          <SparkleAccent x={188} y={72} s={0.8} fill="#f5c64f" />
          <SparkleAccent x={24} y={110} s={0.55} fill="#fffdf7" />
        </g>
      )}
    </svg>
  );
}
