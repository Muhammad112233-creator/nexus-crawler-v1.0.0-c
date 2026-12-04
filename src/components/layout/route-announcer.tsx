import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { findNavItem } from '@/app/navigation'

/**
 * Screen-reader announcement after client-side navigation, since the browser does not
 * reload the page. Skips the initial render so it does not interrupt the first page read.
 */
export function RouteAnnouncer() {
  const { pathname } = useLocation()
  const [message, setMessage] = useState('')
  const isFirstRender = useRef(true)

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    setMessage(`Navigated to ${findNavItem(pathname)?.label ?? 'Page not found'}`)
  }, [pathname])

  return (
    <div role="status" aria-live="polite" className="sr-only">
      {message}
    </div>
  )
}
