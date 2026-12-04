import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import { HashRouter } from 'react-router-dom'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@/styles/index.css'
import { App } from '@/App'
import { startPersistence } from '@/storage/persistence'

const container = document.getElementById('root')
if (!container) {
  throw new Error('Root element #root was not found in index.html')
}

// Load saved leads and history, then keep saving changes. Never called from tests.
void startPersistence()

createRoot(container).render(
  <StrictMode>
    {/* reducedMotion="user": Framer Motion skips transform/layout animations when the OS asks for less motion. */}
    <MotionConfig reducedMotion="user">
      {/* HashRouter keeps routes working on GitHub Pages and Cloudflare Pages without server rewrites. */}
      <HashRouter>
        <App />
      </HashRouter>
    </MotionConfig>
  </StrictMode>,
)
