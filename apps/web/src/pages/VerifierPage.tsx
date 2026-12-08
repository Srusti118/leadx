import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { CheckCircle2, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react'
import {
  verifyEmailInputSchema,
  type VerificationBreakdown,
  type VerificationStatus,
  type VerifyEmailInput,
} from '@leadx/shared'
import { apiRequest } from '@/lib/api'
import { ConfidenceMeter } from '@/components/ui/ConfidenceMeter'
import { StatusBadge } from '@/components/ui/StatusBadge'

interface VerifyResponse {
  email: string
  normalizedEmail: string
  verificationStatus: VerificationStatus
  confidenceScore: number
  breakdown: VerificationBreakdown
}

export const VerifierPage = (): React.JSX.Element => {
  const form = useForm<VerifyEmailInput>({
    resolver: zodResolver(verifyEmailInputSchema),
    defaultValues: {
      email: '',
    },
  })

  const mutation = useMutation({
    mutationFn: (values: VerifyEmailInput) =>
      apiRequest<VerifyResponse>('/api/leads/verify-email', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
  })

  const result = mutation.data

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-slate-900">Email Checker</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Check if an email address is real and deliverable using live DNS MX, SPF, and DMARC
          records.
        </p>
      </div>

      <form
        onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        className="rounded-lg border border-slate-200 bg-white p-5"
        noValidate
      >
        <label className="block text-xs font-semibold text-slate-700">
          Email Address to Diagnose
        </label>
        <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="email"
            {...form.register('email')}
            placeholder="karri@linear.app"
            className="flex-1 rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={mutation.isPending}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            {mutation.isPending ? 'Inspecting DNS...' : 'Run Verification'}
          </button>
        </div>
        {form.formState.errors.email && (
          <p className="mt-1.5 text-xs text-red-600">{form.formState.errors.email.message}</p>
        )}

        <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-500">
          <span>Quick test:</span>
          {['hello@linear.app', 'partnerships@razorpay.com', 'test@mailinator.com', 'bad@gmial.com'].map(
            (sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  form.setValue('email', sample, { shouldValidate: true })
                  mutation.mutate({ email: sample })
                }}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-slate-700 hover:bg-slate-100"
              >
                {sample}
              </button>
            ),
          )}
        </div>
      </form>

      {result && (
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <p className="font-mono text-base font-bold text-slate-900">
                {result.normalizedEmail}
              </p>
              <p className="mt-1 text-xs text-slate-600">{result.breakdown.reason}</p>
            </div>
            <div className="flex items-center gap-4">
              <StatusBadge status={result.verificationStatus} />
              <ConfidenceMeter score={result.confidenceScore} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
            {[
              { label: 'RFC Syntax Valid', ok: result.breakdown.syntaxValid },
              { label: 'Domain Resolves', ok: result.breakdown.domainValid },
              { label: 'MX Records Present', ok: result.breakdown.mxFound },
              { label: 'SPF Policy (TXT)', ok: result.breakdown.hasSpf },
              { label: 'DMARC Policy', ok: result.breakdown.hasDmarc },
              { label: 'Non-Disposable', ok: !result.breakdown.isDisposable },
            ].map((check) => (
              <div
                key={check.label}
                className="flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
              >
                {check.ok ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-500" />
                )}
                <span className="font-medium text-slate-800">{check.label}</span>
              </div>
            ))}
          </div>

          {result.breakdown.isRoleBased && (
            <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Role-based inbox detected (e.g. hello@, info@, support@) — lower deliverability
              confidence than named personal addresses.
            </div>
          )}

          {result.breakdown.mxRecords.length > 0 && (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Discovered MX Exchangers ({result.breakdown.mailProvider ?? 'Custom'})
              </h3>
              <div className="mt-2 overflow-hidden rounded-md border border-slate-200">
                <table className="w-full text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] text-slate-500">
                      <th className="px-3 py-2">Priority</th>
                      <th className="px-3 py-2">Mail Exchanger Host</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.breakdown.mxRecords.map((mx) => (
                      <tr key={mx.exchange}>
                        <td className="px-3 py-2 text-slate-500">{mx.priority}</td>
                        <td className="px-3 py-2 text-slate-900">{mx.exchange}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
