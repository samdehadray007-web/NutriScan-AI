import React, { useEffect, useRef, useState } from 'react';

interface ExactGramsInputProps {
  value: number;
  min?: number;
  max?: number;
  unit?: string;
  label?: string;
  ariaLabel?: string;
  onChange: (value: number) => void;
  onInvalidChange?: (invalid: boolean) => void;
  onEnter?: () => void;
}

/**
 * Raw-string numeric input for gram/portion editing.
 * Allows empty `""` while typing/backspacing without snapping back to `1`,
 * selects all on focus, shows subtle validation when empty or `<= 0` (below min),
 * and only clamps to `[min, max]` on `onBlur`.
 */
export const ExactGramsInput: React.FC<ExactGramsInputProps> = ({
  value,
  min = 1,
  max = 5000,
  unit = 'g',
  label = 'Exact grams:',
  ariaLabel = 'Exact portion in grams',
  onChange,
  onInvalidChange,
  onEnter,
}) => {
  const [draft, setDraft] = useState<string>(() => String(Math.round(value)));
  const [invalid, setInvalid] = useState(false);
  const focusedRef = useRef(false);
  const onInvalidChangeRef = useRef(onInvalidChange);
  onInvalidChangeRef.current = onInvalidChange;

  // Sync draft from external changes (e.g., slider drag or switching item) when not typing
  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(String(Math.round(value)));
      if (invalid) {
        setInvalid(false);
        onInvalidChangeRef.current?.(false);
      }
    }
  }, [value, invalid]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow empty string or whole digits only
    if (!/^\d*$/.test(raw)) return;

    setDraft(raw);

    if (raw === '') {
      setInvalid(true);
      onInvalidChange?.(true);
      return;
    }

    const num = Number(raw);
    if (!Number.isFinite(num) || num < min || num > max) {
      setInvalid(true);
      onInvalidChange?.(true);
      return;
    }

    setInvalid(false);
    onInvalidChange?.(false);
    onChange(num);
  };

  const commitClamped = () => {
    const num = draft === '' ? NaN : Number(draft);
    const clamped =
      !Number.isFinite(num) || num < min
        ? Math.max(min, Math.min(max, Math.round(value) || min))
        : Math.min(max, Math.round(num));

    setDraft(String(clamped));
    setInvalid(false);
    onInvalidChange?.(false);
    if (clamped !== value) {
      onChange(clamped);
    }
  };

  const handleBlur = () => {
    focusedRef.current = false;
    commitClamped();
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = true;
    e.currentTarget.select();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !invalid && draft !== '' && onEnter) {
      e.preventDefault();
      e.currentTarget.blur();
      onEnter();
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-zinc-400">{label}</span>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            inputMode="numeric"
            aria-label={ariaLabel}
            aria-invalid={invalid}
            value={draft}
            placeholder={String(min)}
            onFocus={handleFocus}
            onBlur={handleBlur}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            className={`w-24 h-9 px-3 rounded-xl bg-zinc-900 border text-xs font-bold tabular-nums text-right focus:outline-none transition-colors ${
              invalid
                ? 'border-rose-500/80 text-rose-200 focus:border-rose-400'
                : 'border-zinc-800 text-zinc-100 focus:border-emerald-500'
            }`}
          />
          <span className="text-[11px] text-zinc-500 w-3">{unit}</span>
        </div>
      </div>
      {invalid && (
        <p className="text-[10px] text-rose-400 text-right">
          {draft === ''
            ? `Enter a value (${min}–${max}${unit})`
            : Number(draft) < min
              ? `Must be at least ${min}${unit}`
              : `Max ${max}${unit}`}
        </p>
      )}
    </div>
  );
};
