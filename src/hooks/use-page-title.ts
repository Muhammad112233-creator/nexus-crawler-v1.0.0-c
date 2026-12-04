import { useEffect } from 'react'
import { APP_NAME } from '@/app/navigation'

/** Sets document.title to "<title> · NEXUS CRAWLER" while the calling page is mounted. */
export function usePageTitle(title: string): void {
  useEffect(() => {
    const previous = document.title
    document.title = `${title} · ${APP_NAME}`
    return () => {
      document.title = previous
    }
  }, [title])
}
