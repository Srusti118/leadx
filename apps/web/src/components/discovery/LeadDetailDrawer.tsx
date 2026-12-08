import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Mail,
  Phone,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from 'lucide-react'
import { apiRequest } from '@/lib/api'
import { ConfidenceMeter } from '@/components/ui/ConfidenceMeter'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/ToastProvider'
import type { LeadRecord } from '@/types/domain'

export interface LeadDetailDrawerProps {
  lead: LeadRecord | null
  onClose: () => void
  onLeadUpdated: (lead: LeadRecord) => void
  onLeadDeleted: (id: string) => void
}

export const LeadDetailDrawer = ({
  lead,
  onClose,
  onLeadUpdated,
  onLeadDeleted,
}: LeadDetailDrawerProps): React.JSX.Element | null => {
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const verifyMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<LeadRecord>(`/api/leads/${id}/verify`, { method: 'POST' }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['leads'] })
      onLeadUpdated(updated)
      notify({
        tone: 'success',
        title: 'MX verification updated',
        description: `${updated.email} -> ${updated.verificationStatus} (${updated.confidenceScore}%)`,
      })
    },
    onError: (err) => {
      notify({
        tone: 'error',
        title: 'Verification failed',
        description: err instanceof Error ? err.message : 'Unable to verify email',
      })
    },
  })

  const enrichMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ lead: LeadRecord; pagesCrawled: number }>(`/api/leads/${id}/enrich`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['leads'] })
      onLeadUpdated(res.lead)
      notify({
        tone: 'success',
        title: 'Domain metadata refreshed',
        description: `Crawled ${res.pagesCrawled} page(s) on ${res.lead.companyDomain}.`,
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/api/leads/${id}`, { method: 'DELETE' }),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: ['leads'] })
      onLeadDeleted(id)
      onClose()
      notify({ tone: 'info', title: 'Lead removed from workspace' })
    },
  })

  if (!lead) return null

  const breakdown = lead.verificationBreakdown

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30">
      <div className="fixed inset-0" onClick={onClose} />
      <aside className="relative z-50 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-bold text-slate-900">{lead.fullName}</h2>
              <StatusBadge status={lead.verificationStatus} />
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {lead.jobTitle || 'Role unlisted'} at{' '}
              <span className="font-semibold text-slate-800">{lead.companyName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Primary contact card */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-sm font-medium text-slate-900">
                <Mail className="h-4 w-4 text-slate-500" />
                <span>{lead.email}</span>
              </div>
              <ConfidenceMeter score={lead.confidenceScore} />
            </div>

            {lead.phone && (
              <div className="mt-2.5 flex items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2">
                <div className="flex items-center gap-2 font-mono text-sm font-semibold text-slate-900">
                  <Phone className="h-4 w-4 text-blue-600" />
                  <span>{lead.phone}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(lead.phone)
                    notify({ tone: 'info', title: 'Phone number copied' })
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => verifyMutation.mutate(lead.id)}
                disabled={verifyMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${verifyMutation.isPending ? 'animate-spin' : ''}`}
                />
                Re-verify MX
              </button>
              <button
                type="button"
                onClick={() => enrichMutation.mutate(lead.id)}
                disabled={enrichMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Globe className="h-3 w-3" />
                {enrichMutation.isPending ? 'Crawling...' : 'Re-enrich Domain'}
              </button>
            </div>
          </div>

          {/* Email verification breakdown */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Email & DNS Verification Pipeline
            </h3>
            {breakdown ? (
              <div className="mt-2.5 space-y-3 rounded-lg border border-slate-200 p-4">
                <p className="text-xs text-slate-700">{breakdown.reason}</p>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    {breakdown.syntaxValid ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-red-600" />
                    )}
                    <span>RFC Syntax</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {breakdown.mxFound ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-red-600" />
                    )}
                    <span>MX Records Found</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {breakdown.hasSpf ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                    )}
                    <span>SPF Record</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {breakdown.hasDmarc ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                    )}
                    <span>DMARC Policy</span>
                  </div>
                </div>

                {breakdown.mxRecords.length > 0 && (
                  <div className="border-t border-slate-100 pt-2.5">
                    <span className="text-[11px] font-semibold text-slate-500">
                      Mail Exchangers ({breakdown.mailProvider ?? 'Custom'})
                    </span>
                    <ul className="mt-1 space-y-1 font-mono text-[11px] text-slate-700">
                      {breakdown.mxRecords.map((mx) => (
                        <li key={mx.exchange} className="flex justify-between">
                          <span className="truncate">{mx.exchange}</span>
                          <span className="text-slate-400">prio {mx.priority}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                Verification has not been executed yet.
              </p>
            )}
          </div>

          {/* Company metadata */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Company Enrichment
            </h3>
            <div className="mt-2.5 space-y-2.5 rounded-lg border border-slate-200 p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">{lead.companyName}</span>
                <a
                  href={`https://${lead.companyDomain}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-blue-700 hover:underline"
                >
                  {lead.companyDomain}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              {lead.company.description && (
                <p className="leading-relaxed text-slate-600">{lead.company.description}</p>
              )}
              <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
                <div>
                  <span className="block text-slate-400">Industry</span>
                  <span className="font-medium text-slate-800">{lead.industry || '—'}</span>
                </div>
                <div>
                  <span className="block text-slate-400">Headcount</span>
                  <span className="font-medium text-slate-800">{lead.companySize || '—'}</span>
                </div>
                <div>
                  <span className="block text-slate-400">Location</span>
                  <span className="font-medium text-slate-800">{lead.location || '—'}</span>
                </div>
              </div>

              {lead.company.techStack.length > 0 && (
                <div className="border-t border-slate-100 pt-2.5">
                  <span className="block text-[11px] text-slate-400">Detected Stack</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {lead.company.techStack.map((tech) => (
                      <span
                        key={tech}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Discovery provenance */}
          {(lead.dorkQuery || lead.sourceUrl) && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Discovery Provenance
              </h3>
              <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700">
                {lead.dorkQuery && <p className="break-all">Query: {lead.dorkQuery}</p>}
                {lead.sourceUrl && (
                  <a
                    href={lead.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 break-all text-blue-700 hover:underline"
                  >
                    {lead.sourceUrl}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3.5">
          <button
            type="button"
            onClick={() => deleteMutation.mutate(lead.id)}
            disabled={deleteMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Lead
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  )
}
