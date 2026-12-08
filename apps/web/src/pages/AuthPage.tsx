import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Database, ShieldCheck, Terminal } from 'lucide-react'
import {
  signInSchema,
  signUpSchema,
  type SignInInput,
  type SignUpInput,
} from '@leadx/shared'
import { apiRequest } from '@/lib/api'
import { authClient, signIn, signUp } from '@/lib/authClient'
import type { AuthProvidersInfo } from '@/types/domain'

export const AuthPage = (): React.JSX.Element => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [authError, setAuthError] = useState<string | null>(null)
  const navigate = useNavigate()

  const { data: providers } = useQuery({
    queryKey: ['workspace', 'providers'],
    queryFn: () => apiRequest<AuthProvidersInfo>('/api/workspace/providers'),
  })

  const signInForm = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: true,
    },
  })

  const signUpForm = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  })

  const handleSignIn = async (values: SignInInput): Promise<void> => {
    setAuthError(null)
    const { error } = await signIn.email({
      email: values.email,
      password: values.password,
      rememberMe: values.rememberMe,
    })

    if (error) {
      setAuthError(error.message ?? 'Invalid email or password')
      return
    }
    navigate('/')
  }

  const handleSignUp = async (values: SignUpInput): Promise<void> => {
    setAuthError(null)
    const { error } = await signUp.email({
      name: values.name,
      email: values.email,
      password: values.password,
    })

    if (error) {
      setAuthError(error.message ?? 'Unable to create account')
      return
    }
    navigate('/')
  }

  const handleSocialLogin = async (provider: 'google' | 'github'): Promise<void> => {
    setAuthError(null)
    await authClient.signIn.social({
      provider,
      callbackURL: window.location.origin,
    })
  }

  const fillDemoCredentials = (): void => {
    setMode('signin')
    signInForm.setValue('email', 'demo@leadx.app', { shouldValidate: true })
    signInForm.setValue('password', 'LeadXDemo#2026', { shouldValidate: true })
  }

  return (
    <div className="grid min-h-screen bg-[#F6F7F9] lg:grid-cols-12">
      {/* Left architectural briefing column */}
      <div className="hidden flex-col justify-between border-r border-slate-200 bg-white p-10 lg:col-span-6 lg:flex xl:p-14">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 font-mono text-xs font-bold text-white">
              LX
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900">LeadX</span>
            <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
              v1.0
            </span>
          </div>

          <h1 className="mt-10 max-w-md text-2xl font-bold tracking-tight text-slate-900">
            Find company contacts, HR numbers & verified emails in one workspace.
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
            Search any company name or website to extract phone numbers and team emails, verify
            DNS MX &amp; SPF/DMARC records before outreach, and export clean CSVs or webhooks.
          </p>

          <div className="mt-10 space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Search Dorking & Domain Extraction
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-600">
                  site:linear.app intitle:team &quot;Engineering&quot; -jobs -&gt; 4 contacts parsed
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Live DNS MX, SPF & Deduplication Pipeline
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-600">
                  MX: aspmx.l.google.com (prio 1) • SPF + DMARC • Confidence 95/100
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <Database className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Segmented Campaigns & Rate-Limited Exports
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Zod-validated ICP campaign lists with HMAC-SHA256 webhook batching and RFC-4180
                  CSV export jobs.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-6 border-t border-slate-200 pt-6 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 text-emerald-600" /> Better Auth 30-day HTTP-only
            sessions
          </span>
          <span className="flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 text-emerald-600" /> PostgreSQL + Prisma Migrations
          </span>
        </div>
      </div>

      {/* Right auth card */}
      <div className="flex items-center justify-center px-6 py-12 lg:col-span-6">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-7 shadow-xs sm:p-8">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded bg-slate-900 font-mono text-xs font-bold text-white">
                LX
              </div>
              <span className="text-sm font-bold text-slate-900">LeadX</span>
            </div>
          </div>

          <div className="mb-6 grid grid-cols-2 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('signin')
                setAuthError(null)
              }}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                mode === 'signin'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup')
                setAuthError(null)
              }}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                mode === 'signup'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Create account
            </button>
          </div>

          {authError && (
            <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {authError}
            </div>
          )}

          {mode === 'signin' ? (
            <form
              onSubmit={signInForm.handleSubmit(handleSignIn)}
              className="space-y-4"
              noValidate
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700">Work email</label>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  {...signInForm.register('email')}
                  className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
                />
                {signInForm.formState.errors.email && (
                  <p className="mt-1 text-xs text-red-600">
                    {signInForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Password</label>
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...signInForm.register('password')}
                  className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
                />
                {signInForm.formState.errors.password && (
                  <p className="mt-1 text-xs text-red-600">
                    {signInForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    {...signInForm.register('rememberMe')}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                  />
                  Keep 30-day session
                </label>

                <button
                  type="button"
                  onClick={fillDemoCredentials}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  Use seeded demo account
                </button>
              </div>

              <button
                type="submit"
                disabled={signInForm.formState.isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                <span>
                  {signInForm.formState.isSubmitting ? 'Signing in...' : 'Sign in to workspace'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <form
              onSubmit={signUpForm.handleSubmit(handleSignUp)}
              className="space-y-4"
              noValidate
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700">Full name</label>
                <input
                  type="text"
                  placeholder="Srusti Patel"
                  {...signUpForm.register('name')}
                  className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
                />
                {signUpForm.formState.errors.name && (
                  <p className="mt-1 text-xs text-red-600">
                    {signUpForm.formState.errors.name.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Work email</label>
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  {...signUpForm.register('email')}
                  className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
                />
                {signUpForm.formState.errors.email && (
                  <p className="mt-1 text-xs text-red-600">
                    {signUpForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Password</label>
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder="Min 8 chars, 1 uppercase, 1 number"
                  {...signUpForm.register('password')}
                  className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 focus:outline-none"
                />
                {signUpForm.formState.errors.password && (
                  <p className="mt-1 text-xs text-red-600">
                    {signUpForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={signUpForm.formState.isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
              >
                <span>
                  {signUpForm.formState.isSubmitting
                    ? 'Creating workspace...'
                    : 'Create LeadX account'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {(providers?.google || providers?.github) && (
            <div className="mt-6">
              <div className="relative mb-4 flex items-center justify-center">
                <div className="w-full border-t border-slate-200" />
                <span className="bg-white px-2.5 text-[11px] font-medium uppercase text-slate-400">
                  Or continue with
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {providers.google && (
                  <button
                    type="button"
                    onClick={() => {
                      void handleSocialLogin('google')
                    }}
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Google
                  </button>
                )}
                {providers.github && (
                  <button
                    type="button"
                    onClick={() => {
                      void handleSocialLogin('github')
                    }}
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    GitHub
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
