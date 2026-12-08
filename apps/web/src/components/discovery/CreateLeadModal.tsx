import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import {
  companySizeBuckets,
  createLeadSchema,
  type CreateLeadInput,
} from '@leadx/shared'
import { apiRequest } from '@/lib/api'
import { useToast } from '@/components/ui/ToastProvider'
import type { LeadRecord } from '@/types/domain'

export interface CreateLeadModalProps {
  open: boolean
  onClose: () => void
}

export const CreateLeadModal = ({
  open,
  onClose,
}: CreateLeadModalProps): React.JSX.Element | null => {
  const queryClient = useQueryClient()
  const { notify } = useToast()

  const form = useForm<CreateLeadInput>({
    resolver: zodResolver(createLeadSchema),
    defaultValues: {
      fullName: '',
      email: '',
      jobTitle: '',
      companyName: '',
      companyDomain: '',
      industry: 'SaaS',
      location: '',
      companySize: '11-50',
      linkedinUrl: '',
      sourceUrl: '',
      phone: '',
      notes: '',
    },
  })

  const mutation = useMutation({
    mutationFn: (values: CreateLeadInput) =>
      apiRequest<LeadRecord>('/api/leads', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['leads'] })
      notify({
        tone: 'success',
        title: 'Lead added & MX verified',
        description: `${created.fullName} scored ${created.confidenceScore}/100 (${created.verificationStatus}).`,
      })
      form.reset()
      onClose()
    },
    onError: (err) => {
      notify({
        tone: 'error',
        title: 'Unable to create lead',
        description: err instanceof Error ? err.message : 'Validation failed',
      })
    },
  })

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Add & Verify Prospect</h2>
            <p className="text-xs text-slate-500">
              Automatically deduplicates email and executes live DNS MX verification.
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

        <form
          onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
          className="space-y-3.5 p-5"
          noValidate
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Full Name *</label>
              <input
                type="text"
                {...form.register('fullName')}
                placeholder="Aarav Shah"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
              {form.formState.errors.fullName && (
                <p className="mt-1 text-xs text-red-600">
                  {form.formState.errors.fullName.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Work Email *</label>
              <input
                type="email"
                {...form.register('email')}
                placeholder="aarav@acme.com"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
              {form.formState.errors.email && (
                <p className="mt-1 text-xs text-red-600">
                  {form.formState.errors.email.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Company Name *</label>
              <input
                type="text"
                {...form.register('companyName')}
                placeholder="Acme Cloud"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
              {form.formState.errors.companyName && (
                <p className="mt-1 text-xs text-red-600">
                  {form.formState.errors.companyName.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Company Domain *</label>
              <input
                type="text"
                {...form.register('companyDomain')}
                placeholder="acme.com"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
              {form.formState.errors.companyDomain && (
                <p className="mt-1 text-xs text-red-600">
                  {form.formState.errors.companyDomain.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Job Title</label>
              <input
                type="text"
                {...form.register('jobTitle')}
                placeholder="VP of Engineering"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Industry</label>
              <input
                type="text"
                {...form.register('industry')}
                placeholder="SaaS"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Company Size</label>
              <select
                {...form.register('companySize')}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              >
                {companySizeBuckets.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Location</label>
              <input
                type="text"
                {...form.register('location')}
                placeholder="Bengaluru, IN"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Source URL</label>
              <input
                type="url"
                {...form.register('sourceUrl')}
                placeholder="https://acme.com/team"
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="rounded-md bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {mutation.isPending ? 'Verifying & Saving...' : 'Save & Verify Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
