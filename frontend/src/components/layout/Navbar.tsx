import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, ShieldCheck, X } from 'lucide-react'

interface NavbarProps {
  variant?: 'landing' | 'app'
  onToggleSidebar?: () => void
  sidebarOpen?: boolean
}

export function BriefReadyLogo() {
  return (
    <Link to="/" className="group inline-flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#00D9FF]/40 bg-gradient-to-br from-[#00D9FF]/20 to-[#386BFF]/25 shadow-[0_0_20px_-6px_rgba(0,217,255,0.55)] transition-transform group-hover:scale-105">
        <ShieldCheck className="h-5 w-5 text-[#00D9FF]" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-base font-bold tracking-tight text-[#F5F7FF]">
          Brief<span className="text-[#00D9FF]">Ready</span>
        </span>
        <span className="text-[10px] font-medium tracking-wider text-[#94A3C8] uppercase">
          Scoping Firewall
        </span>
      </span>
    </Link>
  )
}

export function Navbar({ variant = 'landing', onToggleSidebar, sidebarOpen }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const location = useLocation()

  const isLanding = variant === 'landing'

  return (
    <header className="sticky top-0 z-40 border-b border-[#386BFF]/20 bg-[#080B1E]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          {!isLanding && onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="br-btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-lg lg:hidden"
            >
              {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          )}
          <BriefReadyLogo />
        </div>

        {isLanding ? (
          <>
            <nav className="hidden items-center gap-7 text-sm font-medium text-[#94A3C8] md:flex">
              <a href="#how-it-works" className="transition-colors hover:text-[#F5F7FF]">
                How It Works
              </a>
              <a href="#features" className="transition-colors hover:text-[#F5F7FF]">
                Features
              </a>
              <a href="#benefits" className="transition-colors hover:text-[#F5F7FF]">
                Benefits
              </a>
              <Link to="/workspace" className="transition-colors hover:text-[#00D9FF]">
                Workspace
              </Link>
            </nav>

            <div className="hidden items-center gap-3 md:flex">
              <Link
                to="/scope-guard"
                className="br-btn-secondary rounded-xl px-4 py-2 text-sm font-medium"
              >
                Scope Guard
              </Link>
              <Link
                to="/workspace"
                className="br-btn-primary rounded-xl px-4 py-2 text-sm"
              >
                Get Started
              </Link>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle menu"
              className="br-btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-lg md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <span className="hidden rounded-full border border-[#386BFF]/30 bg-[#111B38] px-3 py-1 font-mono text-xs text-[#94A3C8] sm:inline-flex">
              {location.pathname}
            </span>
            <Link
              to="/"
              className="br-btn-secondary rounded-xl px-3.5 py-1.5 text-xs font-medium"
            >
              Landing
            </Link>
          </div>
        )}
      </div>

      {isLanding && mobileMenuOpen && (
        <div className="border-t border-[#386BFF]/20 bg-[#0D1330] px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3 text-sm text-[#94A3C8]">
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1.5 hover:text-[#F5F7FF]"
            >
              How It Works
            </a>
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1.5 hover:text-[#F5F7FF]"
            >
              Features
            </a>
            <a
              href="#benefits"
              onClick={() => setMobileMenuOpen(false)}
              className="py-1.5 hover:text-[#F5F7FF]"
            >
              Benefits
            </a>
            <Link
              to="/workspace"
              onClick={() => setMobileMenuOpen(false)}
              className="br-btn-primary mt-2 rounded-xl px-4 py-2.5 text-center text-sm"
            >
              Get Started
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}
