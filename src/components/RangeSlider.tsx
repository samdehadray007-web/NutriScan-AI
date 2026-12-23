import React, { useId } from 'react';

interface RangeSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
  accentColor?: string;
  valueText?: string;
}

export const RangeSlider: React.FC<RangeSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 5,
  unit = 'g',
  onChange,
  accentColor = '#10b981',
  valueText,
}) => {
  const id = useId();
  const clamped = Math.max(min, Math.min(max, value));

  const style = {
    '--attr-min': min,
    '--attr-max': max,
    '--control-value': clamped,
    '--slider-fill-color': accentColor,
  } as React.CSSProperties;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between text-xs mb-0.5">
        <label htmlFor={id} className="font-medium text-zinc-300">
          {label}
        </label>
        <span className="font-semibold text-zinc-50 tabular-nums">
          {valueText || `${Math.round(clamped)}${unit}`}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamped}
        aria-valuetext={valueText || `${Math.round(clamped)} ${unit}`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="nutri-slider"
        style={style}
      />
    </div>
  );
};
