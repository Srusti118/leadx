import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Database,
  Plus,
  Search,
  ShieldCheck,
  FolderPlus,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Phone,
  Copy,
} from 'lucide-react'
import {
  companySizeBuckets,
  verificationStatuses,
  type VerificationStatus,
} from '@leadx/shared'
import { apiRequest } from '@/lib/api'
import { QuickFinderPanel } from '@/components/discovery/QuickFinderPanel'
import { DorkBuilderPanel } from '@/components/discovery/DorkBuilderPanel'
import { CreateLeadModal } from '@/components/discovery/CreateLeadModal'
import { LeadDetailDrawer } from '@/components/discovery/LeadDetailDrawer'
import { ConfidenceMeter } from '@/components/ui/ConfidenceMeter'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/ToastProvider'
import type { CampaignRecord, LeadRecord, LeadsResponse } from '@/types/domain'

export const DiscoveryPage = (): React.JSX.Element => {
  const [page, setPage] = useState(1)
  const [pageSize] = useState(15)
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [industry, setIndustry] = useState('')
  const [location, setLocation] = useState('')
  const [companySize, setCompanySize] = useState('')
  const [jobRole, setJobRole] = useState('')
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus | ''>('')
  const [minConfidence, setMinConfidence] = useState(0)
  const [sortBy, setSortBy] = useState<
    'createdAt' | 'confidenceScore' | 'fullName' | 'companyName'
  >('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  const [showAdvancedDork, setShowAdvancedDork] = useState(false)
  const [showMoreFilters, setShowMoreFilters] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [targetCampaignId, setTargetCampaignId] = useState('')
  const [inspectedLead, setInspectedLead] = useState<LeadRecord | null>(null)
  const [createOpen, setCreateOpen] = useState(false)

  const queryClient = useQueryClient()
  const { notify } = useToast()

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput)
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  const queryParams = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    sortBy,
    sortOrder,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    ...(industry ? { industry } : {}),
    ...(location ? { location } : {}),
    ...(companySize ? { companySize } : {}),
    ...(jobRole ? { jobRole } : {}),
    ...(verificationStatus ? { verificationStatus } : {}),
    ...(minConfidence > 0 ? { minConfidence: String(minConfidence) } : {}),
  })

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['leads', queryParams.toString()],
    queryFn: () => apiRequest<LeadsResponse>(`/api/leads?${queryParams.toString()}`),
    placeholderData: keepPreviousData,
  })

  const { data: campaignsData } = useQuery({
    queryKey: ['campaigns'],
    queryFn: () => apiRequest<{ items: CampaignRecord[] }>('/api/campaigns'),
  })

  const seedMutation = useMutation({
    mutationFn: () =>
      apiRequest('/api/workspace/seed-sample', {
        method: 'POST',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['leads'] })
      void queryClient.invalidateQueries({ queryKey: ['pipelines'] })
      notify({
        tone: 'success',
        title: 'Starter B2B contacts loaded',
        description: 'Prospects verified via live DNS MX lookups.',
      })
    },
  })

  const bulkVerifyMutation = useMutation({
    mutationFn: (leadIds: string[]) =>
      apiRequest<{ verifiedCount: number }>('/api/leads/bulk-verify', {
        method: 'POST',
        body: JSON.stringify({ leadIds }),
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['leads'] })
      setSelectedIds([])
      notify({
        tone: 'success',
        title: `Verified ${res.verifiedCount} contact(s)`,
      })
    },
  })

  const assignCampaignMutation = useMutation({
    mutationFn: ({ campaignId, leadIds }: { campaignId: string; leadIds: string[] }) =>
      apiRequest<{ addedCount: number }>(`/api/campaigns/${campaignId}/leads`, {
        method: 'POST',
        body: JSON.stringify({ leadIds }),
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] })
      setSelectedIds([])
      notify({
        tone: 'success',
        title: `Added ${res.addedCount} contact(s) to outreach list`,
      })
    },
  })

  const leads = data?.items ?? []
  const summary = data?.summary
  const pagination = data?.pagination
  const allVisibleSelected =
    leads.length > 0 && leads.every((lead) => selectedIds.includes(lead.id))

  const toggleSelectAll = (): void => {
    if (allVisibleSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(leads.map((lead) => lead.id))
    }
  }

  const toggleLead = (id: string): void => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const resetFilters = (): void => {
    setSearchInput('')
    setDebouncedSearch('')
    setIndustry('')
    setLocation('')
    setCompanySize('')
    setJobRole('')
    setVerificationStatus('')
    setMinConfidence(0)
    setPage(1)
  }

  const activeExtraFiltersCount =
    (location ? 1 : 0) + (companySize ? 1 : 0) + (jobRole ? 1 : 0) + (minConfidence > 0 ? 1 : 0)

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">Find Contacts</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Search any company to get HR phone numbers, verified emails, and outreach-ready lists.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(summary?.totalLeads ?? 0) === 0 && (
            <button
              type="button"
              onClick={() => seedMutation.mutate()}
              disabled={seedMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Database className="h-3.5 w-3.5 text-blue-600" />
              {seedMutation.isPending ? 'Loading sample...' : 'Load Sample Leads'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Manually
          </button>
        </div>
      </div>

      {/* Primary Plain-English Quick Finder */}
      <QuickFinderPanel
        showAdvancedDork={showAdvancedDork}
        onToggleAdvancedDork={() => setShowAdvancedDork((prev) => !prev)}
        onSelectLead={(lead) => setInspectedLead(lead)}
      />

      {/* Optional Advanced Search Dork Studio */}
      {showAdvancedDork && (
        <DorkBuilderPanel
          onApplyFilters={(filters) => {
            if (filters.industry !== undefined) setIndustry(filters.industry)
            if (filters.location !== undefined) setLocation(filters.location)
            if (filters.jobRole !== undefined) setJobRole(filters.jobRole)
            setPage(1)
          }}
        />
      )}

      {/* Compact Summary Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <span className="text-xs font-medium text-slate-500">Saved Contacts</span>
          <p className="mt-0.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {summary?.totalLeads ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <span className="text-xs font-medium text-slate-500">Verified Deliverable</span>
          <p className="mt-0.5 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
            {summary?.byStatus?.VERIFIED ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <span className="text-xs font-medium text-slate-500">Avg Email Confidence</span>
          <p className="mt-0.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {summary?.averageConfidence ?? 0}%
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <span className="text-xs font-medium text-slate-500">Outreach Lists</span>
          <p className="mt-0.5 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {campaignsData?.items.length ?? 0}
          </p>
        </div>
      </div>

      {/* Saved Contacts Table + Clean Filter Bar */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="border-b border-slate-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-[240px] flex-1 flex-wrap items-center gap-2.5">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Filter saved contacts by name, email, company, or role..."
                  className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <select
                value={verificationStatus}
                onChange={(e) => {
                  setVerificationStatus(e.target.value as VerificationStatus | '')
                  setPage(1)
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="">All Statuses</option>
                {verificationStatuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>

              <select
                value={industry}
                onChange={(e) => {
                  setIndustry(e.target.value)
                  setPage(1)
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="">All Industries</option>
                {(summary?.industries ?? []).map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.value} ({item.count})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowMoreFilters((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                  showMoreFilters || activeExtraFiltersCount > 0
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                More Filters
                {activeExtraFiltersCount > 0 && (
                  <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                    {activeExtraFiltersCount}
                  </span>
                )}
              </button>

              {(searchInput ||
                industry ||
                verificationStatus ||
                activeExtraFiltersCount > 0) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  Clear all
                </button>
              )}
            </div>
          </div>

          {showMoreFilters && (
            <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-slate-600">Location</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value)
                    setPage(1)
                  }}
                  placeholder="City or country..."
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">Job Role</label>
                <input
                  type="text"
                  value={jobRole}
                  onChange={(e) => {
                    setJobRole(e.target.value)
                    setPage(1)
                  }}
                  placeholder="HR, CTO, Founder..."
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">Company Size</label>
                <select
                  value={companySize}
                  onChange={(e) => {
                    setCompanySize(e.target.value)
                    setPage(1)
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Any Size</option>
                  {companySizeBuckets.map((size) => (
                    <option key={size} value={size}>
                      {size} employees
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="flex justify-between text-xs font-medium text-slate-600">
                  <span>Min Email Confidence</span>
                  <span className="font-mono font-semibold text-slate-900">{minConfidence}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={95}
                  step={5}
                  value={minConfidence}
                  onChange={(e) => {
                    setMinConfidence(Number(e.target.value))
                    setPage(1)
                  }}
                  className="mt-2.5 w-full accent-blue-600"
                />
              </div>
            </div>
          )}

          {/* Bulk selection bar */}
          {selectedIds.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-blue-900">
                {selectedIds.length} contact(s) selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => bulkVerifyMutation.mutate(selectedIds)}
                  disabled={bulkVerifyMutation.isPending}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  {bulkVerifyMutation.isPending ? 'Verifying...' : 'Re-verify Selected'}
                </button>

                <select
                  value={targetCampaignId}
                  onChange={(e) => setTargetCampaignId(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                >
                  <option value="">Choose outreach list...</option>
                  {(campaignsData?.items ?? []).map((campaign) => (
                    <option key={campaign.id} value={campaign.id}>
                      {campaign.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={!targetCampaignId || assignCampaignMutation.isPending}
                  onClick={() =>
                    assignCampaignMutation.mutate({
                      campaignId: targetCampaignId,
                      leadIds: selectedIds,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  Add to List
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('fullName')
                      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                    }}
                    className="hover:text-slate-900"
                  >
                    Contact & Email
                  </button>
                </th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('companyName')
                      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                    }}
                    className="hover:text-slate-900"
                  >
                    Company
                  </button>
                </th>
                <th className="px-4 py-3">Industry & Location</th>
                <th className="px-4 py-3">Email Status</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSortBy('confidenceScore')
                      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                    }}
                    className="hover:text-slate-900"
                  >
                    Confidence
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={7} className="px-4 py-4">
                      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <p className="text-sm font-semibold text-slate-800">No saved contacts yet</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Search a company in the box above or click &quot;Load Sample Leads&quot; to get
                      started.
                    </p>
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => setInspectedLead(lead)}
                    className="cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <td
                      className="px-4 py-3.5"
                      onClick={(e) => {
                        e.stopPropagation()
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(lead.id)}
                        onChange={() => toggleLead(lead.id)}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{lead.fullName}</p>
                      <p className="mt-0.5 font-mono text-xs text-slate-600">{lead.email}</p>
                      {lead.jobTitle && (
                        <p className="mt-0.5 text-xs text-slate-500">{lead.jobTitle}</p>
                      )}
                    </td>
                    <td
                      className="px-4 py-3.5"
                      onClick={(e) => {
                        e.stopPropagation()
                      }}
                    >
                      {lead.phone ? (
                        <div className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-blue-600" />
                          <span className="font-mono text-xs font-medium text-slate-800">
                            {lead.phone}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              await navigator.clipboard.writeText(lead.phone)
                              notify({ tone: 'info', title: 'Phone copied' })
                            }}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            title="Copy phone number"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{lead.companyName}</p>
                      <p className="mt-0.5 font-mono text-xs text-slate-500">
                        {lead.companyDomain}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {lead.industry || 'SaaS'}
                      </span>
                      <p className="mt-1 text-xs text-slate-500">
                        {lead.location || `${lead.companySize} employees`}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={lead.verificationStatus} />
                      {lead.company.mxProvider && (
                        <p className="mt-1 text-xs text-slate-500">{lead.company.mxProvider}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <ConfidenceMeter score={lead.confidenceScore} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>
              Page <strong className="tabular-nums">{pagination?.page ?? 1}</strong> of{' '}
              <strong className="tabular-nums">{pagination?.totalPages ?? 1}</strong> (
              <span className="tabular-nums">{pagination?.total ?? 0}</span> contacts)
            </span>
            {isFetching && <span className="text-blue-700">Updating...</span>}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={(pagination?.page ?? 1) <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={(pagination?.page ?? 1) >= (pagination?.totalPages ?? 1)}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <CreateLeadModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <LeadDetailDrawer
        lead={inspectedLead}
        onClose={() => setInspectedLead(null)}
        onLeadUpdated={(updated) => setInspectedLead(updated)}
        onLeadDeleted={() => setInspectedLead(null)}
      />
    </div>
  )
}
