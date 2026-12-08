import type { VerificationStatus } from '@leadx/shared'

export interface StatusBadgeProps {
  status: VerificationStatus | string
}

const STYLE_MAP: Record<string, { bg: string; dot: string; label: string }> = {
  VERIFIED: {
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    label: 'Verified',
  },
  RISKY: {
    bg: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    label: 'Risky',
  },
  INVALID: {
    bg: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
    label: 'Invalid',
  },
  UNVERIFIED: {
    bg: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Unverified',
  },
  COMPLETED: {
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    label: 'Completed',
  },
  RUNNING: {
    bg: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-600 animate-pulse',
    label: 'Running',
  },
  PROCESSING: {
    bg: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-600 animate-pulse',
    label: 'Processing',
  },
  QUEUED: {
    bg: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-500',
    label: 'Queued',
  },
  PARTIAL: {
    bg: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    label: 'Partial',
  },
  FAILED: {
    bg: 'bg-red-50 text-red-700 border-red-200',
    dot: 'bg-red-500',
    label: 'Failed',
  },
}

export const StatusBadge = ({ status }: StatusBadgeProps): React.JSX.Element => {
  const style = STYLE_MAP[status] ?? {
    bg: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
    label: status,
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${style.bg}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  )
}
