import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { BriefProvider } from './context/BriefContext'
import { BaselinePage } from './pages/BaselinePage'
import { ClarityLinkPage } from './pages/ClarityLinkPage'
import { ClientClarificationPage } from './pages/ClientClarificationPage'
import { LandingPage } from './pages/LandingPage'
import { ProvenancePage } from './pages/ProvenancePage'
import { ScopeGuardPage } from './pages/ScopeGuardPage'
import { WorkspacePage } from './pages/WorkspacePage'

function NotFoundPage() {
  return (
    <div className="br-grid-bg flex min-h-screen flex-col items-center justify-center bg-[#080B1E] px-4 text-center text-[#F5F7FF]">
      <div className="br-glass-card-glow max-w-md rounded-2xl p-8">
        <p className="font-mono text-xs font-semibold text-[#00D9FF]">404 — ROUTE NOT FOUND</p>
        <h1 className="mt-2 text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-sm text-[#94A3C8]">
          Return to the BriefReady landing page or open the main workspace.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link to="/" className="br-btn-secondary rounded-xl px-4 py-2 text-xs font-medium">
            Home
          </Link>
          <Link to="/workspace" className="br-btn-primary rounded-xl px-4 py-2 text-xs">
            Workspace
          </Link>
        </div>
      </div>
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <BriefProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/workspace" element={<WorkspacePage />} />
          <Route path="/clarity-link" element={<ClarityLinkPage />} />
          <Route path="/c/:token" element={<ClientClarificationPage />} />
          <Route path="/baseline" element={<BaselinePage />} />
          <Route path="/scope-guard" element={<ScopeGuardPage />} />
          <Route path="/provenance" element={<ProvenancePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BriefProvider>
    </BrowserRouter>
  )
}

export default App
