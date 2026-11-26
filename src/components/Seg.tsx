"use client";

// Botões segmentados do protótipo (.seg).
export function Seg<T extends string | number>({
  options,
  value,
  onChange,
  label = (v: T) => String(v),
  disabled,
  name,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label?: (v: T) => string;
  disabled?: (v: T) => boolean;
  name?: string;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button
          key={String(o)}
          type="button"
          role="radio"
          aria-checked={o === value}
          className={o === value ? "on" : ""}
          disabled={disabled?.(o)}
          style={disabled?.(o) ? { opacity: 0.45, cursor: "not-allowed" } : undefined}
          onClick={() => onChange(o)}
        >
          {label(o)}
        </button>
      ))}
    </div>
  );
}
