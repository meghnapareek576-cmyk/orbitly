type SpinnerProps = {
  size?: number;
  light?: boolean;
};

export function Spinner({ size = 16, light = false }: SpinnerProps) {
  return (
    <span
      className={`spinner ${light ? "spinner--light" : ""}`.trim()}
      style={{ width: size, height: size }}
      role="status"
      aria-label="Loading"
    />
  );
}
