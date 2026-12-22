import { getInitials } from "../lib/utils";

type AvatarProps = {
  name?: string;
  size?: number;
  tone?: "sage" | "burgundy" | "ivory";
};

export function Avatar({ name = "", size = 40, tone = "sage" }: AvatarProps) {
  const initials = getInitials(name);
  return (
    <span
      className={`avatar avatar--${tone}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {initials || (
        <svg viewBox="0 0 24 24" width={Math.round(size * 0.52)} height={Math.round(size * 0.52)} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8.5" r="3.4" />
          <path d="M4.8 19.5c1.3-3 4-4.6 7.2-4.6s5.9 1.6 7.2 4.6" />
        </svg>
      )}
    </span>
  );
}
