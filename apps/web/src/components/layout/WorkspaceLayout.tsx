import { useState, type ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import {
  Compass,
  Workflow,
  ListFilter,
  Send,
  ShieldCheck,
  FileCode2,
  LogOut,
  Menu,
  X,
} from 'lucide-react'
import { buildApiUrl } from '@/lib/api'
import { signOut, useSession } from '@/lib/authClient'

export interface WorkspaceLayoutProps {
  children: ReactNode
}

const NAV_ITEMS = [
  { to: '/', label: 'Find Contacts', icon: Compass, end: true },
  { to: '/pipelines', label: 'Search History', icon: Workflow, end: false },
  { to: '/campaigns', label: 'Outreach Lists', icon: ListFilter, end: false },
  { to: '/exports', label: 'Exports & Webhooks', icon: Send, end: false },
  { to: '/verifier', label: 'Email Checker', icon: ShieldCheck, end: false },
]

export const WorkspaceLayout = ({ children }: WorkspaceLayoutProps): React.JSX.Element => {
  const { data: session } = useSession()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)

  const handleSignOut = async (): Promise<void> => {
    await signOut()
    navigate('/auth')
  }

  const initials = (session?.user?.name ?? 'LX')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white px-3 py-4">
      <div>
        <div className="flex items-center justify-between px-2 pb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 font-mono text-xs font-bold tracking-tight text-white">
              LX
            </div>
            <div>
              <span className="block text-sm font-bold tracking-tight text-slate-900">
                LeadX
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                B2B Enrichment
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Workspace
        </div>
        <nav className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="mt-6 mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Developer
        </div>
        <a
          href={buildApiUrl('/api-docs')}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <FileCode2 className="h-4 w-4 shrink-0" />
          <span>Swagger API Docs</span>
        </a>
      </div>

      <div className="border-t border-slate-200 pt-3">
        <div className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono text-xs font-semibold text-slate-700">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900">
              {session?.user?.name ?? 'Workspace Member'}
            </p>
            <p className="truncate text-[11px] text-slate-500">
              {session?.user?.email ?? ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            void handleSignOut()
          }}
          className="mt-2 flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[#F6F7F9]">
      {/* Desktop rail */}
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 w-64 border-r border-slate-200 bg-white">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded bg-slate-900 font-mono text-xs font-bold text-white">
              LX
            </div>
            <span className="text-sm font-bold text-slate-900">LeadX</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md border border-slate-200 p-1.5 text-slate-600"
          >
            <Menu className="h-4 w-4" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  )
}
