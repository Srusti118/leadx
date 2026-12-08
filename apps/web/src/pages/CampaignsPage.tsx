import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Copy, Plus, Send, Trash2, Users } from 'lucide-react'
import {
  campaignChannels,
  createCampaignSchema,
  verificationStatuses,
  type CreateCampaignInput,
} from '@leadx/shared'
import { apiRequest } from '@/lib/api'
import { ConfidenceMeter } from '@/components/ui/ConfidenceMeter'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/ToastProvider'
import type { CampaignDetailRecord, CampaignRecord } from '@/types/domain'

export const CampaignsPage = (): React.JSX.Element => {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { notify } = useToast()

  const { data: campaignsData, isLoading } = useQuery({
    queryKey: ['campaigns'],
    queryFn: () => apiRequest<{ items: CampaignRecord[] }>('/api/campaigns'),
  })

  const campaigns = campaignsData?.items ?? []
  const activeId = selectedId ?? campaigns[0]?.id ?? null

  const { data: detailData } = useQuery({
    queryKey: ['campaigns', activeId],
    queryFn: () => apiRequest<CampaignDetailRecord>(`/api/campaigns/${activeId}`),
    enabled: Boolean(activeId),
  })

  const form = useForm<CreateCampaignInput>({
    resolver: zodResolver(createCampaignSchema),
    defaultValues: {
      name: '',
      description: '',
      channel: 'EMAIL_OUTREACH',
      targetIndustry: '',
      targetRole: '',
      minConfidence: 75,
      allowedStatuses: ['VERIFIED'],
      webhookUrl: '',
      autoPopulate: true,
    },
  })

  const createMutation = useMutation({
    mutationFn: (values: CreateCampaignInput) =>
      apiRequest<CampaignRecord>('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
      setSelectedId(created.id)
      form.reset()
      notify({
        tone: 'success',
        title: 'Campaign list created',
        description: `"${created.name}" is ready for segmentation and export.`,
      })
    },
    onError: (err) => {
      notify({
        tone: 'error',
        title: 'Campaign creation failed',
        description: err instanceof Error ? err.message : 'Check fields',
      })
    },
  })

  const removeLeadMutation = useMutation({
    mutationFn: ({ campaignId, leadId }: { campaignId: string; leadId: string }) =>
      apiRequest<void>(`/api/campaigns/${campaignId}/leads/${leadId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
      if (activeId) {
        void queryClient.invalidateQueries({ queryKey: ['campaigns', activeId] })
      }
      notify({ tone: 'info', title: 'Removed lead from campaign' })
    },
  })

  const deleteCampaignMutation = useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/api/campaigns/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
      setSelectedId(null)
      notify({ tone: 'info', title: 'Campaign deleted' })
    },
  })

  const allowedStatuses = form.watch('allowedStatuses')

  const toggleAllowedStatus = (status: (typeof verificationStatuses)[number]): void => {
    const current = allowedStatuses ?? []
    const next = current.includes(status)
      ? current.filter((item) => item !== status)
      : [...current, status]
    if (next.length > 0) {
      form.setValue('allowedStatuses', next, { shouldValidate: true })
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-slate-900">Outreach Lists</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Organize verified contacts into segmented outreach lists ready for CSV or webhook export.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Create Campaign Form */}
        <form
          onSubmit={form.handleSubmit((values) => createMutation.mutate(values))}
          className="space-y-3.5 rounded-lg border border-slate-200 bg-white p-5 lg:col-span-4"
          noValidate
        >
          <h2 className="text-sm font-bold text-slate-900">New Campaign Segment</h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Campaign Name *</label>
            <input
              type="text"
              {...form.register('name')}
              placeholder="Q1 SaaS CTO Outreach"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
            />
            {form.formState.errors.name && (
              <p className="mt-1 text-xs text-red-600">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              rows={2}
              {...form.register('description')}
              placeholder="Verified engineering leaders matching our ICP"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Channel</label>
              <select
                {...form.register('channel')}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              >
                {campaignChannels.map((channel) => (
                  <option key={channel} value={channel}>
                    {channel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Min Confidence (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                {...form.register('minConfidence')}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Target Industry
              </label>
              <input
                type="text"
                {...form.register('targetIndustry')}
                placeholder="Developer Tools"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Target Role</label>
              <input
                type="text"
                {...form.register('targetRole')}
                placeholder="Founder, VP"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Allowed Verification Statuses
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {verificationStatuses.map((status) => {
                const active = allowedStatuses?.includes(status)
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => toggleAllowedStatus(status)}
                    className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    {status}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Webhook Destination (Optional)
            </label>
            <input
              type="url"
              {...form.register('webhookUrl')}
              placeholder="https://hooks.yourcrm.com/leadx"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
            />
            {form.formState.errors.webhookUrl && (
              <p className="mt-1 text-xs text-red-600">
                {form.formState.errors.webhookUrl.message}
              </p>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              {...form.register('autoPopulate')}
              className="h-3.5 w-3.5 rounded border-slate-300"
            />
            Auto-populate matching verified leads on creation
          </label>

          <button
            type="submit"
            disabled={createMutation.isPending}
            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {createMutation.isPending ? 'Creating...' : 'Create Campaign List'}
          </button>
        </form>

        {/* Campaign Lists & Detail */}
        <div className="space-y-4 lg:col-span-8">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {isLoading ? (
              <div className="rounded-lg border border-slate-200 bg-white p-5 text-xs text-slate-500">
                Loading campaigns...
              </div>
            ) : campaigns.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-white p-6 text-xs text-slate-500 sm:col-span-2">
                No campaigns created yet. Create a segmented list on the left.
              </div>
            ) : (
              campaigns.map((campaign) => (
                <button
                  key={campaign.id}
                  type="button"
                  onClick={() => setSelectedId(campaign.id)}
                  className={`rounded-lg border bg-white p-4 text-left transition-colors ${
                    activeId === campaign.id
                      ? 'border-blue-600 ring-2 ring-blue-600/10'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{campaign.name}</h3>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700">
                      {campaign.channel}
                    </span>
                  </div>
                  {campaign.description && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {campaign.description}
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-4 border-t border-slate-100 pt-2.5 font-mono text-[11px] text-slate-600 tabular-nums">
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3 text-slate-400" />
                      {campaign.metrics.totalLeads} leads
                    </span>
                    <span className="text-emerald-700">
                      {campaign.metrics.verifiedLeads} verified
                    </span>
                    <span>Avg {campaign.metrics.avgConfidence}%</span>
                  </div>
                </button>
              ))
            )}
          </div>

          {detailData && (
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{detailData.name}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span>Min score: {detailData.minConfidence}%</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(detailData.webhookSecret)
                        notify({ tone: 'info', title: 'Webhook signing secret copied' })
                      }}
                      className="inline-flex items-center gap-1 font-mono text-slate-600 hover:text-slate-900"
                    >
                      <Copy className="h-3 w-3" />
                      Secret: {detailData.webhookSecret.slice(0, 14)}...
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/exports?campaignId=${detailData.id}`)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Export Segment
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCampaignMutation.mutate(detailData.id)}
                    className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                    title="Delete campaign"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                      <th className="px-4 py-2.5">Lead</th>
                      <th className="px-4 py-2.5">Company</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Confidence</th>
                      <th className="px-4 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailData.leads.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                          No leads in this segment yet. Select leads in Discovery and add them
                          here.
                        </td>
                      </tr>
                    ) : (
                      detailData.leads.map(({ lead }) => (
                        <tr key={lead.id}>
                          <td className="px-4 py-2.5">
                            <p className="font-semibold text-slate-900">{lead.fullName}</p>
                            <p className="font-mono text-[11px] text-slate-600">{lead.email}</p>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">{lead.companyName}</td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={lead.verificationStatus} />
                          </td>
                          <td className="px-4 py-2.5">
                            <ConfidenceMeter score={lead.confidenceScore} />
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                removeLeadMutation.mutate({
                                  campaignId: detailData.id,
                                  leadId: lead.id,
                                })
                              }
                              className="text-xs font-medium text-red-600 hover:underline"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
