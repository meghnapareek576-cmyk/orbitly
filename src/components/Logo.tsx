import { Link } from "react-router-dom";

type LogoProps = {
  tone?: "light" | "dark";
  onClick?: () => void;
};

/** Brand mark: a cosmic-blue tile with a sunflower and a tiny sparkle. */
export function Logo({ tone = "light", onClick }: LogoProps) {
  return (
    <Link to="/" className={`brand brand--${tone}`} onClick={onClick} aria-label="ORBITLY — Your space, at your pace. Home">
      <span className="brand__mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          {Array.from({ length: 12 }).map((_, i) => (
            <ellipse
              key={i}
              cx="16"
              cy="7.8"
              rx="2.3"
              ry="4.2"
              transform={`rotate(${i * 30} 16 13.6)`}
              fill={i % 2 === 0 ? "#fbd45f" : "#f7c64a"}
            />
          ))}
          <path d="M16 20c0 4-.5 6.4-2.6 8.6" stroke="#bfe3b4" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M15.4 25.4c-2.8-.4-4.2-2-4.8-2.6.5 2.4 2 3.6 4.8 3.2Z" fill="#bfe3b4" />
          <path d="M16 27.2c2.4-.3 3.6-1.6 4.1-2.1-.4 2-1.7 3-4.1 2.7Z" fill="#bfe3b4" />
          <circle cx="16" cy="13.6" r="4.3" fill="#8a5a34" />
          <circle cx="14.7" cy="12.4" r="0.9" fill="#e0ad74" />
          <circle cx="17.2" cy="14.6" r="0.9" fill="#e0ad74" />
          <path
            d="M26 4.6c.7 3.6 2.4 5.3 6 6-3.6.7-5.3 2.4-6 6-.7-3.6-2.4-5.3-6-6 3.6-.7 5.3-2.4 6-6Z"
            transform="translate(-2 -1) scale(0.5)"
            fill="#fbe4a4"
          />
        </svg>
      </span>
      <span className="brand__text">
        <span className="brand__name">ORBITLY</span>
        <span className="brand__sub">Your space, at your pace.</span>
      </span>
    </Link>
  );
}
