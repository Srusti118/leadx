import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Building2,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Phone,
  Search,
  Sliders,
} from 'lucide-react'
import type { QuickFindIntent } from '@leadx/shared'
import { apiRequest } from '@/lib/api'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/ToastProvider'
import type { LeadRecord } from '@/types/domain'

interface QuickFindPhone {
  number: string
  label: string
  sourceUrl: string
}

interface QuickFindResponse {
  company: {
    name: string
    domain: string
    websiteUrl: string
    industry: string
    description: string
    techStack: string[]
    linkedinUrl: string | null
  }
  intent: QuickFindIntent
  pagesCrawled: number
  phones: QuickFindPhone[]
  leads: LeadRecord[]
  errors: string[]
}

export interface QuickFinderPanelProps {
  showAdvancedDork: boolean
  onToggleAdvancedDork: () => void
  onSelectLead?: (lead: LeadRecord) => void
}

const INTENT_OPTIONS: Array<{ value: QuickFindIntent; label: string }> = [
  { value: 'HR_AND_CAREERS', label: 'HR & Careers' },
  { value: 'PHONES_AND_DESK', label: 'Phone Numbers' },
  { value: 'LEADERSHIP', label: 'Founders & Team' },
  { value: 'ALL_CONTACTS', label: 'All Contacts' },
]

const QUICK_EXAMPLES: Array<{ label: string; query: string; intent: QuickFindIntent }> = [
  { label: 'zoho.com (Phones & Emails)', query: 'zoho.com', intent: 'HR_AND_CAREERS' },
  { label: 'linear.app (Contacts)', query: 'linear.app', intent: 'ALL_CONTACTS' },
  { label: 'resend.com (Team)', query: 'resend.com', intent: 'LEADERSHIP' },
]

export const QuickFinderPanel = ({
  showAdvancedDork,
  onToggleAdvancedDork,
  onSelectLead,
}: QuickFinderPanelProps): React.JSX.Element => {
  const [companyOrDomain, setCompanyOrDomain] = useState('')
  const [intent, setIntent] = useState<QuickFindIntent>('HR_AND_CAREERS')
  const [location, setLocation] = useState('')
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const searchMutation = useMutation({
    mutationFn: (payload: {
      companyOrDomain: string
      intent: QuickFindIntent
      location: string
    }) =>
      apiRequest<QuickFindResponse>('/api/leads/quick-find', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['leads'] })
      const phoneCount = result.phones.length
      const leadCount = result.leads.length
      notify({
        tone: phoneCount > 0 || leadCount > 0 ? 'success' : 'info',
        title: `Finished scanning ${result.company.name}`,
        description: `Found ${phoneCount} phone number(s) and ${leadCount} email contact(s) across ${result.pagesCrawled} page(s).`,
      })
    },
    onError: (err) => {
      notify({
        tone: 'error',
        title: 'Search failed',
        description: err instanceof Error ? err.message : 'Unable to scan this website',
      })
    },
  })

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    if (!companyOrDomain.trim()) {
      notify({
        tone: 'info',
        title: 'Enter a company name or website',
        description: 'For example: zoho.com, freshworks.com, or Infosys',
      })
      return
    }
    searchMutation.mutate({
      companyOrDomain: companyOrDomain.trim(),
      intent,
      location: location.trim(),
    })
  }

  const copyValue = async (value: string, label: string): Promise<void> => {
    await navigator.clipboard.writeText(value)
    notify({ tone: 'info', title: `${label} copied`, description: value })
  }

  const result = searchMutation.data

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Find Company Contacts & HR Numbers
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Type any company name or domain. LeadX scans their contact, careers, and about pages for
            phone numbers and verified emails.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleAdvancedDork}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
            showAdvancedDork
              ? 'border-blue-600 bg-blue-50 text-blue-700'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          {showAdvancedDork ? 'Hide Advanced Dork Mode' : 'Advanced Search Dork'}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-slate-700">
              Company Name or Website
            </label>
            <div className="relative mt-1.5">
              <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={companyOrDomain}
                onChange={(e) => setCompanyOrDomain(e.target.value)}
                placeholder="e.g. zoho.com, freshworks.com, or Razorpay"
                className="w-full rounded-lg border border-slate-300 py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700">
              Location (Optional)
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Bengaluru, US"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
            />
          </div>

          <div className="flex items-end md:col-span-3">
            <button
              type="submit"
              disabled={searchMutation.isPending}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              {searchMutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Scanning pages...</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  <span>Find Contacts</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-500">Looking for:</span>
            {INTENT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setIntent(option.value)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  intent === option.value
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-400">Try:</span>
            {QUICK_EXAMPLES.map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => {
                  setCompanyOrDomain(ex.query)
                  setIntent(ex.intent)
                  searchMutation.mutate({
                    companyOrDomain: ex.query,
                    intent: ex.intent,
                    location: location.trim(),
                  })
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                {ex.label}
              </button>
            ))}
          </div>
        </div>
      </form>

      {/* Instant Results Card */}
      {result && (
        <div className="border-t border-slate-200 bg-slate-50/60 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white">
                <Building2 className="h-5 w-5 text-slate-600" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{result.company.name}</h3>
                  <span className="rounded bg-slate-200/70 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {result.company.industry}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Scanned {result.pagesCrawled} page(s) on{' '}
                  <a
                    href={result.company.websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-blue-700 hover:underline"
                  >
                    {result.company.domain}
                  </a>
                </p>
              </div>
            </div>
          </div>

          {result.errors.length > 0 && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              {result.errors[0]}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Phone Numbers Found */}
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <Phone className="h-3.5 w-3.5 text-blue-600" />
                  Phone Numbers Found ({result.phones.length})
                </h4>
              </div>

              {result.phones.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No public phone numbers were listed in the scanned HTML pages for this domain.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {result.phones.map((phone) => (
                    <li
                      key={`${phone.number}-${phone.label}`}
                      className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-semibold text-slate-900">
                          {phone.number}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-medium text-slate-700">{phone.label}</span>
                          <a
                            href={phone.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 text-blue-600 hover:underline"
                          >
                            Source <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void copyValue(phone.number, 'Phone number')
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Copy className="h-3 w-3" />
                        Copy
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Email Contacts Found */}
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <Mail className="h-3.5 w-3.5 text-emerald-600" />
                Verified Emails Saved ({result.leads.length})
              </h4>

              {result.leads.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No public email addresses were exposed in HTML (some companies use contact forms
                  only).
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {result.leads.slice(0, 6).map((lead) => (
                    <li
                      key={lead.id}
                      onClick={() => onSelectLead?.(lead)}
                      className="flex cursor-pointer items-center justify-between gap-3 py-2 first:pt-0 last:pb-0 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {lead.fullName}
                        </p>
                        <p className="truncate font-mono text-xs text-slate-600">{lead.email}</p>
                        {lead.jobTitle && (
                          <p className="text-xs text-slate-500">{lead.jobTitle}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={lead.verificationStatus} />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void copyValue(lead.email, 'Email')
                          }}
                          className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          title="Copy email"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
