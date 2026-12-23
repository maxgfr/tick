import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './components/tokens.css'
import { App } from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { UpdatePrompt } from './features/pwa/UpdatePrompt.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
    {/* Outside the boundary: a crash may be what the new version repairs. */}
    <UpdatePrompt />
  </StrictMode>,
)
