import { useState, type ReactNode } from "react";
import { Check, Plus, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";

/* ---------- Field wrapper ---------- */

type FieldProps = {
  label: string;
  htmlFor?: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
};

export function Field({ label, htmlFor, optional, hint, error, children, className = "" }: FieldProps) {
  return (
    <div className={`field ${error ? "field--error" : ""} ${className}`.trim()}>
      <div className="field__top">
        {htmlFor ? (
          <label className="field__label" htmlFor={htmlFor}>
            {label}
            {optional && <span className="field__optional">Optional</span>}
          </label>
        ) : (
          <span className="field__label">
            {label}
            {optional && <span className="field__optional">Optional</span>}
          </span>
        )}
        {hint && <span className="field__hint">{hint}</span>}
      </div>
      {children}
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---------- Single choice (card grid) ---------- */

type ChoiceOption = { value: string; label: string; hint?: string; icon?: LucideIcon };

type ChoiceGridProps = {
  label: string;
  options: ChoiceOption[];
  value: string;
  onChange: (value: string) => void;
  columns?: 2 | 3 | 4;
  error?: string;
  optional?: boolean;
  hint?: string;
};

export function ChoiceGrid({ label, options, value, onChange, columns = 3, error, optional, hint }: ChoiceGridProps) {
  return (
    <Field label={label} optional={optional} hint={hint} error={error}>
      <div className="choice-grid" style={{ ["--cols" as string]: String(columns) }} role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const selected = value === o.value;
          const Icon = o.icon;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`choice ${selected ? "is-selected" : ""}`.trim()}
              onClick={() => onChange(o.value)}
            >
              {Icon && (
                <span className="choice__icon" aria-hidden="true">
                  <Icon size={17} strokeWidth={1.6} />
                </span>
              )}
              <span className="choice__text">
                <span className="choice__label">{o.label}</span>
                {o.hint && <span className="choice__hint">{o.hint}</span>}
              </span>
              {selected && <Check className="choice__check" size={15} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

/* ---------- Multi choice (pills) ---------- */

type ChipMultiProps = {
  label: string;
  options: { value: string; label: string }[];
  values: string[];
  onChange: (values: string[]) => void;
  error?: string;
  optional?: boolean;
  hint?: string;
};

export function ChipMulti({ label, options, values, onChange, error, optional, hint }: ChipMultiProps) {
  const toggle = (v: string) =>
    onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);

  return (
    <Field label={label} optional={optional} hint={hint} error={error}>
      <div className="chip-group" role="group" aria-label={label}>
        {options.map((o) => {
          const selected = values.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={selected}
              className={`pick ${selected ? "is-selected" : ""}`.trim()}
              onClick={() => toggle(o.value)}
            >
              {selected && <Check size={13} strokeWidth={2.2} aria-hidden="true" />}
              {o.label}
            </button>
          );
        })}
      </div>
    </Field>
  );
}

/* ---------- Free-entry tags ---------- */

type TagInputProps = {
  id: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
  addLabel?: string;
};

export function TagInput({ id, values, onChange, placeholder, addLabel = "Add" }: TagInputProps) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const clean = draft.trim().replace(/,+$/, "").slice(0, 40);
    if (!clean) return;
    if (!values.some((v) => v.toLowerCase() === clean.toLowerCase())) onChange([...values, clean]);
    setDraft("");
  };

  return (
    <div className="tag-input">
      {values.length > 0 && (
        <ul className="tag-list">
          {values.map((v) => (
            <li key={v} className="tag">
              {v}
              <button
                type="button"
                aria-label={`Remove ${v}`}
                onClick={() => onChange(values.filter((x) => x !== v))}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="tag-input__row">
        <input
          id={id}
          className="input"
          value={draft}
          placeholder={placeholder}
          maxLength={40}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn btn--light btn--sm" onClick={add} disabled={!draft.trim()}>
          <Plus size={14} aria-hidden="true" />
          {addLabel}
        </button>
      </div>
    </div>
  );
}
