import React, { memo } from 'react';

interface CalorieRingProps {
  consumed: number;
  target: number;
}

export const CalorieRing: React.FC<CalorieRingProps> = memo(({ consumed, target }) => {
  const safeTarget = Math.max(1, target);
  const ratio = consumed / safeTarget;
  const clampedRatio = Math.min(1, Math.max(0, ratio));
  const isOver = consumed > target;
  const diff = Math.round(Math.abs(target - consumed));

  const size = 168;
  const strokeWidth = 12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clampedRatio);

  // Adherence-neutral styling: Emerald while under/on target, calm indigo when over — NEVER harsh red!
  const ringColor = isOver ? '#818cf8' : '#10b981';

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#22222a"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1), stroke 250ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
        <span className="text-[11px] uppercase tracking-wider font-medium text-zinc-400">
          {isOver ? 'Above Target' : 'Remaining'}
        </span>
        <span
          className={`text-3xl font-bold tracking-tight tabular-nums leading-tight ${
            isOver ? 'text-indigo-300' : 'text-zinc-50'
          }`}
        >
          {isOver ? `+${diff}` : diff}
        </span>
        <span className="text-[11px] text-zinc-500 tabular-nums mt-0.5">
          {Math.round(consumed)} / {target} kcal
        </span>
      </div>
    </div>
  );
});
