import { useState, type ReactNode } from 'react'
import { BackendConnectionBanner } from '../ui/StateViews'
import { Navbar } from './Navbar'
import { Sidebar } from './Sidebar'

interface WorkspaceLayoutProps {
  title: string
  subtitle: string
  actions?: ReactNode
  children: ReactNode
}

export function WorkspaceLayout({
  title,
  subtitle,
  actions,
  children,
}: WorkspaceLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="br-grid-bg flex min-h-screen flex-col bg-[#080B1E] text-[#F5F7FF]">
      <Navbar
        variant="app"
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
      />

      <div className="flex flex-1">
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl space-y-5">
            <BackendConnectionBanner />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#F5F7FF] sm:text-3xl">
                  {title}
                </h1>
                <p className="mt-1 text-sm text-[#94A3C8]">{subtitle}</p>
              </div>
              {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
            </div>

            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
