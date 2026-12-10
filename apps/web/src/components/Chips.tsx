export function Chips<T extends string | number>({
  options,
  value,
  onChange,
  label,
  next,
  disabled,
}: {
  options: readonly (readonly [T, string])[];
  value: T | undefined;
  onChange: (v: T | undefined) => void;
  label: string;
  next?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={String(v)} type="button" disabled={disabled} className={`chip${next && value === undefined ? ' next' : ''}`} aria-pressed={value === v} onClick={() => onChange(value === v ? undefined : v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function MultiChips<T extends string>({ options, value, onChange, label, disabled }: { options: readonly (readonly [T, string])[]; value: T[]; onChange: (v: T[]) => void; label: string; disabled?: boolean }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          disabled={disabled}
          className="chip"
          aria-pressed={value.includes(v)}
          onClick={() => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
