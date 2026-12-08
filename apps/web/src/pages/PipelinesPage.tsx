import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Play, RefreshCw, Terminal } from 'lucide-react'
import {
  pipelineModes,
  runPipelineSchema,
  type PipelineMode,
} from '@leadx/shared'
import { z } from 'zod'
import { apiRequest } from '@/lib/api'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/ToastProvider'
import type { PipelineRunRecord } from '@/types/domain'

const pipelineFormSchema = z.object({
  name: z.string().trim().min(2, 'Pipeline name is required').max(120),
  mode: z.enum(pipelineModes),
  dorkQuery: z.string().trim().max(400).optional().default(''),
  domainsText: z.string().trim().max(800).optional().default(''),
  industry: z.string().trim().max(80).optional().default(''),
  location: z.string().trim().max(80).optional().default(''),
  jobRole: z.string().trim().max(80).optional().default(''),
  maxPagesPerDomain: z.coerce.number().int().min(1).max(6).default(3),
  verifyEmails: z.boolean().default(true),
})

type PipelineFormValues = z.infer<typeof pipelineFormSchema>

export const PipelinesPage = (): React.JSX.Element => {
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const { data, isLoading } = useQuery({
    queryKey: ['pipelines'],
    queryFn: () => apiRequest<{ items: PipelineRunRecord[] }>('/api/pipelines'),
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? []
      const hasActive = items.some((run) => run.status === 'QUEUED' || run.status === 'RUNNING')
      return hasActive ? 2000 : false
    },
  })

  const form = useForm<PipelineFormValues>({
    resolver: zodResolver(pipelineFormSchema),
    defaultValues: {
      name: 'SaaS & DevTools Crawl',
      mode: 'DIRECT_DOMAINS',
      dorkQuery: 'intitle:contact "Developer" "@"',
      domainsText: 'linear.app, resend.com, posthog.com',
      industry: 'Developer Tools',
      location: '',
      jobRole: '',
      maxPagesPerDomain: 3,
      verifyEmails: true,
    },
  })

  const runMutation = useMutation({
    mutationFn: (values: PipelineFormValues) => {
      const targetDomains = values.domainsText
        .split(/[\s,\n]+/)
        .map((d) => d.trim())
        .filter(Boolean)

      const payload = runPipelineSchema.parse({
        name: values.name,
        mode: values.mode,
        dorkQuery: values.dorkQuery,
        targetDomains,
        industry: values.industry,
        location: values.location,
        jobRole: values.jobRole,
        maxPagesPerDomain: values.maxPagesPerDomain,
        verifyEmails: values.verifyEmails,
      })

      return apiRequest<PipelineRunRecord>('/api/pipelines/run', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
    },
    onSuccess: (created) => {
      setSelectedRunId(created.id)
      void queryClient.invalidateQueries({ queryKey: ['pipelines'] })
      void queryClient.invalidateQueries({ queryKey: ['leads'] })
      notify({
        tone: 'success',
        title: 'Pipeline launched',
        description: `Tracking live execution logs for "${created.name}".`,
      })
    },
    onError: (err) => {
      notify({
        tone: 'error',
        title: 'Could not start pipeline',
        description: err instanceof Error ? err.message : 'Check input fields',
      })
    },
  })

  const runs = data?.items ?? []
  const activeRun = runs.find((run) => run.id === selectedRunId) ?? runs[0] ?? null
  const modeValue = form.watch('mode')

  const stageColor = (stage: string): string => {
    switch (stage) {
      case 'SEARCH':
        return 'bg-blue-100 text-blue-800'
      case 'CRAWL':
        return 'bg-slate-200 text-slate-800'
      case 'VERIFY':
        return 'bg-emerald-100 text-emerald-800'
      case 'DEDUPE':
        return 'bg-amber-100 text-amber-800'
      default:
        return 'bg-slate-100 text-slate-700'
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">Search History</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Run automated search dorks or multi-domain crawls and inspect live extraction logs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: ['pipelines'] })
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Status
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Launch Pipeline Form */}
        <form
          onSubmit={form.handleSubmit((values) => runMutation.mutate(values))}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5"
          noValidate
        >
          <h2 className="text-sm font-bold text-slate-900">Configure Pipeline Run</h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Pipeline Name *</label>
            <input
              type="text"
              {...form.register('name')}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
            />
            {form.formState.errors.name && (
              <p className="mt-1 text-xs text-red-600">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Execution Mode</label>
            <select
              {...form.register('mode')}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
            >
              {pipelineModes.map((mode: PipelineMode) => (
                <option key={mode} value={mode}>
                  {mode === 'DORK_AND_DOMAIN'
                    ? 'Search Dork + Domain Crawl'
                    : mode === 'DIRECT_DOMAINS'
                      ? 'Direct Domain Parsing'
                      : 'Curated Sample Dataset + Live MX'}
                </option>
              ))}
            </select>
          </div>

          {modeValue === 'DORK_AND_DOMAIN' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Search Dork Query
              </label>
              <input
                type="text"
                {...form.register('dorkQuery')}
                placeholder='site:*.io intitle:team "Engineering"'
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          {modeValue !== 'SAMPLE_DATASET' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Target Domains (comma or newline separated)
              </label>
              <textarea
                rows={3}
                {...form.register('domainsText')}
                placeholder="linear.app, resend.com, posthog.com"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Default Industry
              </label>
              <input
                type="text"
                {...form.register('industry')}
                placeholder="SaaS"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Pages / Domain (1–6)
              </label>
              <input
                type="number"
                min={1}
                max={6}
                {...form.register('maxPagesPerDomain')}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              {...form.register('verifyEmails')}
              className="h-3.5 w-3.5 rounded border-slate-300"
            />
            Run DNS MX, SPF & DMARC verification automatically
          </label>

          <button
            type="submit"
            disabled={runMutation.isPending}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {runMutation.isPending ? 'Queuing Pipeline...' : 'Start Pipeline Run'}
          </button>
        </form>

        {/* Pipeline History + Live Logs */}
        <div className="space-y-4 lg:col-span-7">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-bold text-slate-900">Recent Pipeline Executions</h2>
            </div>

            <div className="divide-y divide-slate-100">
              {isLoading ? (
                <div className="p-5 text-xs text-slate-500">Loading pipeline history...</div>
              ) : runs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No pipeline runs yet. Configure and launch one on the left.
                </div>
              ) : (
                runs.map((run) => (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => setSelectedRunId(run.id)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                      activeRun?.id === run.id ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold text-slate-900">
                          {run.name}
                        </span>
                        <StatusBadge status={run.status} />
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                        {run.dorkQuery || run.targetDomains.join(', ')}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-4 text-right font-mono text-[11px] text-slate-600 tabular-nums">
                      <div>
                        <span className="block text-[10px] text-slate-400">Domains</span>
                        {run.crawledDomainsCount}
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">Extracted</span>
                        {run.leadsExtractedCount}
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">Deduped</span>
                        {run.deduplicatedCount}
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-400">Verified</span>
                        <span className="font-semibold text-emerald-700">{run.verifiedCount}</span>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {activeRun && (
            <div className="rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Terminal className="h-3.5 w-3.5 text-slate-500" />
                  <h3 className="text-xs font-bold text-slate-900">
                    Execution Logs — {activeRun.name}
                  </h3>
                </div>
                <StatusBadge status={activeRun.status} />
              </div>
              <div className="max-h-72 space-y-1.5 overflow-y-auto bg-slate-950 p-4 font-mono text-[11px] text-slate-200">
                {(activeRun.logs ?? []).map((entry, index) => (
                  <div key={`${entry.timestamp}-${index}`} className="flex items-start gap-2">
                    <span className="shrink-0 text-slate-500">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.2 text-[10px] font-semibold ${stageColor(entry.stage)}`}
                    >
                      {entry.stage}
                    </span>
                    <span
                      className={
                        entry.level === 'error'
                          ? 'text-red-400'
                          : entry.level === 'warn'
                            ? 'text-amber-300'
                            : 'text-slate-200'
                      }
                    >
                      {entry.message}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
