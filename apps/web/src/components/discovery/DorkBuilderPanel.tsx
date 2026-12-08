import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Copy, Play, Sparkles, ChevronDown, ChevronUp } from 'lucide-react'
import {
  DORK_PRESETS,
  buildDorkQueryString,
  type DorkBuilderInput,
  type DorkPreset,
} from '@leadx/shared'
import { apiRequest } from '@/lib/api'
import { useToast } from '@/components/ui/ToastProvider'
import type { PipelineRunRecord } from '@/types/domain'

export interface DorkBuilderPanelProps {
  onApplyFilters?: (filters: {
    industry?: string
    location?: string
    jobRole?: string
  }) => void
  onPipelineStarted?: (run: PipelineRunRecord) => void
}

const INITIAL_DORK: DorkBuilderInput = {
  site: '',
  intitle: 'contact',
  inurl: '',
  exactPhrases: 'B2B SaaS',
  emailPattern: '@',
  excludeTerms: 'jobs careers',
  filetype: '',
  industry: 'SaaS',
  location: '',
  jobRole: '',
}

export const DorkBuilderPanel = ({
  onApplyFilters,
  onPipelineStarted,
}: DorkBuilderPanelProps): React.JSX.Element => {
  const [expanded, setExpanded] = useState(true)
  const [builder, setBuilder] = useState<DorkBuilderInput>(INITIAL_DORK)
  const [domainsInput, setDomainsInput] = useState('linear.app, resend.com')
  const { notify } = useToast()
  const queryClient = useQueryClient()

  const compiledQuery = useMemo(() => buildDorkQueryString(builder), [builder])

  const runMutation = useMutation({
    mutationFn: () => {
      const targetDomains = domainsInput
        .split(/[\s,]+/)
        .map((item) => item.trim())
        .filter(Boolean)

      return apiRequest<PipelineRunRecord>('/api/pipelines/run', {
        method: 'POST',
        body: JSON.stringify({
          name: builder.industry
            ? `${builder.industry} Dork Discovery`
            : 'Targeted Dork Discovery',
          mode: targetDomains.length > 0 && !compiledQuery ? 'DIRECT_DOMAINS' : 'DORK_AND_DOMAIN',
          dorkQuery: compiledQuery,
          targetDomains,
          industry: builder.industry,
          location: builder.location,
          jobRole: builder.jobRole,
          maxPagesPerDomain: 3,
          verifyEmails: true,
        }),
      })
    },
    onSuccess: (run) => {
      void queryClient.invalidateQueries({ queryKey: ['pipelines'] })
      notify({
        tone: 'success',
        title: 'Discovery pipeline queued',
        description: `Crawling & MX verification running for "${run.name}".`,
      })
      onPipelineStarted?.(run)
    },
    onError: (err) => {
      notify({
        tone: 'error',
        title: 'Failed to launch pipeline',
        description: err instanceof Error ? err.message : 'Check query parameters',
      })
    },
  })

  const applyPreset = (preset: DorkPreset): void => {
    setBuilder(preset.builder)
    setDomainsInput(preset.suggestedDomains.join(', '))
    onApplyFilters?.({
      industry: preset.builder.industry || undefined,
      location: preset.builder.location || undefined,
      jobRole: preset.builder.jobRole || undefined,
    })
  }

  const copyDork = async (): Promise<void> => {
    if (!compiledQuery) return
    await navigator.clipboard.writeText(compiledQuery)
    notify({ tone: 'info', title: 'Dork query copied to clipboard' })
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-semibold uppercase tracking-wide text-blue-700">
            Dork Studio
          </span>
          <span className="text-xs text-slate-500">
            Compose search dorking operators & target domains
          </span>
        </div>

        <div className="flex items-center gap-2">
          {DORK_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="hidden items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 md:inline-flex"
            >
              <Sparkles className="h-3 w-3 text-blue-600" />
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            {expanded ? (
              <>
                <span>Collapse</span>
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <span>Expand</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-4 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block font-mono text-[11px] font-medium text-slate-500">
                site:
              </label>
              <input
                type="text"
                value={builder.site}
                onChange={(e) => setBuilder((p) => ({ ...p, site: e.target.value }))}
                placeholder="e.g. linear.app"
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] font-medium text-slate-500">
                intitle:
              </label>
              <input
                type="text"
                value={builder.intitle}
                onChange={(e) => setBuilder((p) => ({ ...p, intitle: e.target.value }))}
                placeholder="contact, team"
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] font-medium text-slate-500">
                inurl:
              </label>
              <input
                type="text"
                value={builder.inurl}
                onChange={(e) => setBuilder((p) => ({ ...p, inurl: e.target.value }))}
                placeholder="about, team"
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] font-medium text-slate-500">
                &quot;exact phrases&quot;
              </label>
              <input
                type="text"
                value={builder.exactPhrases}
                onChange={(e) => setBuilder((p) => ({ ...p, exactPhrases: e.target.value }))}
                placeholder="B2B SaaS, API"
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] font-medium text-slate-500">
                -exclude terms
              </label>
              <input
                type="text"
                value={builder.excludeTerms}
                onChange={(e) => setBuilder((p) => ({ ...p, excludeTerms: e.target.value }))}
                placeholder="jobs careers intern"
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-500">
                Target Industry
              </label>
              <input
                type="text"
                value={builder.industry}
                onChange={(e) => setBuilder((p) => ({ ...p, industry: e.target.value }))}
                placeholder="SaaS, FinTech, Developer Tools"
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500">
                Target Job Role
              </label>
              <input
                type="text"
                value={builder.jobRole}
                onChange={(e) => setBuilder((p) => ({ ...p, jobRole: e.target.value }))}
                placeholder="VP of Engineering, CTO"
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500">Location</label>
              <input
                type="text"
                value={builder.location}
                onChange={(e) => setBuilder((p) => ({ ...p, location: e.target.value }))}
                placeholder="San Francisco, Bengaluru"
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500">
                Seed Domains to Parse (comma-separated)
              </label>
              <input
                type="text"
                value={domainsInput}
                onChange={(e) => setDomainsInput(e.target.value)}
                placeholder="linear.app, posthog.com"
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Compiled Search Dork
              </span>
              <code className="mt-0.5 block truncate font-mono text-xs text-slate-800">
                {compiledQuery || 'Enter operators above to compile a dork query'}
              </code>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void copyDork()
                }}
                disabled={!compiledQuery}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
              <button
                type="button"
                onClick={() => runMutation.mutate()}
                disabled={runMutation.isPending || (!compiledQuery && !domainsInput.trim())}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {runMutation.isPending ? 'Queuing...' : 'Run Discovery Pipeline'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
