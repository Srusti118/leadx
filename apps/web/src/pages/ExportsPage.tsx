import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Download, RefreshCw, Send, Webhook } from 'lucide-react'
import {
  createExportJobSchema,
  exportColumns,
  exportFormats,
  type CreateExportJobInput,
} from '@leadx/shared'
import { apiRequest, buildApiUrl } from '@/lib/api'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/ToastProvider'
import type { CampaignRecord, ExportJobRecord } from '@/types/domain'

interface SandboxReceipt {
  id: string
  receivedAt: string
  signatureHeader: string
  eventHeader: string
  payload: unknown
}

export const ExportsPage = (): React.JSX.Element => {
  const [searchParams] = useSearchParams()
  const initialCampaignId = searchParams.get('campaignId') ?? ''
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const { data: campaignsData } = useQuery({
    queryKey: ['campaigns'],
    queryFn: () => apiRequest<{ items: CampaignRecord[] }>('/api/campaigns'),
  })

  const { data: exportsData } = useQuery({
    queryKey: ['exports'],
    queryFn: () => apiRequest<{ items: ExportJobRecord[] }>('/api/exports'),
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? []
      const hasActive = items.some(
        (job) => job.status === 'QUEUED' || job.status === 'PROCESSING',
      )
      return hasActive ? 1500 : false
    },
  })

  const { data: sandboxData, refetch: refetchSandbox } = useQuery({
    queryKey: ['exports', 'webhook-sandbox'],
    queryFn: () => apiRequest<{ items: SandboxReceipt[] }>('/api/exports/webhook-sandbox'),
  })

  const form = useForm<CreateExportJobInput>({
    resolver: zodResolver(createExportJobSchema),
    defaultValues: {
      campaignId: initialCampaignId,
      format: 'CSV',
      webhookUrl: '',
      minConfidence: 70,
      allowedStatuses: ['VERIFIED'],
      columns: [
        'fullName',
        'email',
        'jobTitle',
        'companyName',
        'companyDomain',
        'industry',
        'location',
        'verificationStatus',
        'confidenceScore',
      ],
      batchSize: 25,
      rateLimitPerSecond: 5,
    },
  })

  const exportMutation = useMutation({
    mutationFn: (values: CreateExportJobInput) =>
      apiRequest<ExportJobRecord>('/api/exports', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['exports'] })
      setExpandedJobId(created.id)
      notify({
        tone: 'success',
        title: `${created.format} export queued`,
        description: 'Rate-limited background worker started processing records.',
      })
    },
    onError: (err) => {
      notify({
        tone: 'error',
        title: 'Export job rejected',
        description: err instanceof Error ? err.message : 'Rate limit or validation error',
      })
    },
  })

  const formatValue = form.watch('format')
  const selectedColumns = form.watch('columns')
  const jobs = exportsData?.items ?? []
  const receipts = sandboxData?.items ?? []

  const toggleColumn = (col: (typeof exportColumns)[number]): void => {
    const next = selectedColumns.includes(col)
      ? selectedColumns.filter((item) => item !== col)
      : [...selectedColumns, col]
    if (next.length > 0) {
      form.setValue('columns', next, { shouldValidate: true })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-slate-900">
          Exports & Webhooks
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Download clean CSV spreadsheets or push verified leads to a webhook URL in batches.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Queue Export Form */}
        <form
          onSubmit={form.handleSubmit((values) => exportMutation.mutate(values))}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5"
          noValidate
        >
          <h2 className="text-sm font-bold text-slate-900">Queue New Export Job</h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Format</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {exportFormats.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => form.setValue('format', fmt, { shouldValidate: true })}
                  className={`rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                    formatValue === fmt
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {fmt === 'CSV' ? 'CSV File Download' : 'Signed Webhook Push'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Source Scope</label>
            <select
              {...form.register('campaignId')}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            >
              <option value="">All Workspace Leads</option>
              {(campaignsData?.items ?? []).map((campaign) => (
                <option key={campaign.id} value={campaign.id}>
                  Campaign: {campaign.name} ({campaign.metrics.totalLeads} leads)
                </option>
              ))}
            </select>
          </div>

          {formatValue === 'WEBHOOK' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  Target Webhook URL
                </label>
                <button
                  type="button"
                  onClick={() =>
                    form.setValue(
                      'webhookUrl',
                      `${import.meta.env.VITE_API_URL || window.location.origin}/api/exports/webhook-sandbox`,
                      { shouldValidate: true },
                    )
                  }
                  className="text-[11px] font-medium text-blue-700 hover:underline"
                >
                  Use local sandbox receiver
                </button>
              </div>
              <input
                type="url"
                {...form.register('webhookUrl')}
                placeholder="https://api.yourcrm.com/webhooks/leadx"
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
              {form.formState.errors.webhookUrl && (
                <p className="text-xs text-red-600">
                  {form.formState.errors.webhookUrl.message}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Min Score</label>
              <input
                type="number"
                min={0}
                max={100}
                {...form.register('minConfidence')}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Batch Size</label>
              <input
                type="number"
                min={1}
                max={100}
                {...form.register('batchSize')}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Rate / sec</label>
              <input
                type="number"
                min={1}
                max={20}
                {...form.register('rateLimitPerSecond')}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
          </div>

          {formatValue === 'CSV' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">CSV Columns</label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {exportColumns.map((col) => {
                  const active = selectedColumns.includes(col)
                  return (
                    <button
                      key={col}
                      type="button"
                      onClick={() => toggleColumn(col)}
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
                        active
                          ? 'border-blue-700 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-500'
                      }`}
                    >
                      {col}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={exportMutation.isPending}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {exportMutation.isPending ? 'Queuing Export...' : 'Queue Background Export'}
          </button>
        </form>

        {/* Export Queue & Webhook Sandbox */}
        <div className="space-y-5 lg:col-span-7">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-bold text-slate-900">Export Job Queue</h2>
              <button
                type="button"
                onClick={() => {
                  void queryClient.invalidateQueries({ queryKey: ['exports'] })
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {jobs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No export jobs queued yet.
                </div>
              ) : (
                jobs.map((job) => (
                  <div key={job.id} className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {job.format}
                        </span>
                        <span className="text-xs font-semibold text-slate-900">
                          {job.campaign?.name ?? 'All Workspace Leads'}
                        </span>
                        <StatusBadge status={job.status} />
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs text-slate-600 tabular-nums">
                          {job.processedRecords}/{job.totalRecords} records
                        </span>

                        {job.format === 'CSV' && job.status === 'COMPLETED' && (
                          <a
                            href={buildApiUrl(`/api/exports/${job.id}/download`)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Download CSV
                          </a>
                        )}

                        {job.format === 'WEBHOOK' && job.deliveries.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedJobId((prev) => (prev === job.id ? null : job.id))
                            }
                            className="text-xs font-medium text-blue-700 hover:underline"
                          >
                            {expandedJobId === job.id ? 'Hide batches' : 'Inspect batches'}
                          </button>
                        )}
                      </div>
                    </div>

                    {job.errorMessage && (
                      <p className="mt-1.5 text-xs text-red-600">{job.errorMessage}</p>
                    )}

                    {expandedJobId === job.id && job.deliveries.length > 0 && (
                      <div className="mt-3 overflow-x-auto rounded border border-slate-200 bg-slate-50">
                        <table className="w-full text-left font-mono text-[11px]">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="px-3 py-1.5">Batch</th>
                              <th className="px-3 py-1.5">Records</th>
                              <th className="px-3 py-1.5">HTTP</th>
                              <th className="px-3 py-1.5">Latency</th>
                              <th className="px-3 py-1.5">Outcome</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {job.deliveries.map((del) => (
                              <tr key={del.id}>
                                <td className="px-3 py-1.5">#{del.batchNumber}</td>
                                <td className="px-3 py-1.5">{del.recordsCount}</td>
                                <td className="px-3 py-1.5">{del.httpStatus ?? 'ERR'}</td>
                                <td className="px-3 py-1.5">{del.latencyMs}ms</td>
                                <td className="px-3 py-1.5">
                                  {del.success ? (
                                    <span className="text-emerald-700">200 OK</span>
                                  ) : (
                                    <span className="text-red-600">{del.errorMessage}</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Built-in Webhook Sandbox Receiver */}
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <Webhook className="h-4 w-4 text-slate-500" />
                <h3 className="text-xs font-bold text-slate-900">
                  Webhook Sandbox Receiver Log
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  void refetchSandbox()
                }}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                Poll receipts
              </button>
            </div>
            <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto p-4">
              {receipts.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No webhook payloads received yet. Select &quot;Signed Webhook Push&quot; and
                  click &quot;Use local sandbox receiver&quot; to test HMAC delivery.
                </p>
              ) : (
                receipts.map((rcpt) => (
                  <div key={rcpt.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="font-semibold text-emerald-700">{rcpt.eventHeader}</span>
                      <span className="text-slate-400">
                        {new Date(rcpt.receivedAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-[10px] text-slate-500">
                      X-LeadX-Signature: {rcpt.signatureHeader}
                    </p>
                    <pre className="mt-1.5 max-h-28 overflow-auto rounded bg-slate-950 p-2 font-mono text-[10px] text-slate-200">
                      {JSON.stringify(rcpt.payload, null, 2)}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
