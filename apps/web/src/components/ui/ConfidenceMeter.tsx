export interface ConfidenceMeterProps {
  score: number
}

export const ConfidenceMeter = ({ score }: ConfidenceMeterProps): React.JSX.Element => {
  const clamped = Math.max(0, Math.min(100, score))
  const barColor =
    clamped >= 75
      ? 'bg-emerald-600'
      : clamped >= 45
        ? 'bg-amber-500'
        : 'bg-red-500'

  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <span className="font-mono text-xs font-medium text-slate-700 tabular-nums">
        {clamped}%
      </span>
    </div>
  )
}
