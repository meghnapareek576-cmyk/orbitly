type ScaleInputProps = {
  id: string;
  label: string;
  value: number | null;
  onChange: (value: number) => void;
  lowLabel: string;
  highLabel: string;
  hint?: string;
  error?: string;
};

/** 1–10 picker used for energy and mood in the daily check-in. */
export function ScaleInput({ id, label, value, onChange, lowLabel, highLabel, hint, error }: ScaleInputProps) {
  return (
    <div className={`field checkin-scale ${error ? "field--error" : ""}`.trim()}>
      <div className="field__top">
        <span className="field__label" id={`${id}-label`}>
          {label}
        </span>
        {hint && <span className="field__hint">{hint}</span>}
      </div>
      <div className="scale" role="radiogroup" aria-labelledby={`${id}-label`}>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${label}: ${n} out of 10`}
            className={`scale__btn ${value === n ? "is-selected" : ""}`.trim()}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="scale__ends" aria-hidden="true">
        <span>{lowLabel}</span>
        <span>{highLabel}</span>
      </div>
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
