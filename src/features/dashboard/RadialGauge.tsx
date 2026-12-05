import { formatPercent } from '@/shared/utils/formatters';
import { useSettingsStore } from '@/features/settings/useSettingsStore';

interface RadialGaugeProps {
  score: number;
  label: string;
  color?: string;
  size?: number;
}

export function RadialGauge({
  score,
  label,
  color,
  size = 148,
}: RadialGaugeProps) {
  const persianDigits = useSettingsStore((s) => s.persianDigits);
  const clamped = Math.min(100, Math.max(0, score));
  const strokeWidth = 12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const resolvedColor =
    color ??
    (clamped >= 85 ? '#10B981' : clamped >= 60 ? '#F59E0B' : '#EF4444');

  return (
    <div className="relative inline-flex flex-col items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted/60"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={resolvedColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-extrabold tracking-tight tabular-nums">
          {formatPercent(clamped, { usePersianDigits: persianDigits })}
        </span>
        <span className="mt-0.5 max-w-[100px] truncate text-[11px] font-medium text-muted-foreground">
          {label}
        </span>
      </div>
    </div>
  );
}
