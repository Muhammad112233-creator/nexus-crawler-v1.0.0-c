import type { ReactNode } from 'react'
import { usePageTitle } from '@/hooks/use-page-title'

interface PageHeaderProps {
  title: string
  description?: string
  /** Status badges shown beside the title. */
  badges?: ReactNode
  /** Primary actions, right-aligned on wide screens. */
  actions?: ReactNode
}

/** Standard page heading. Also sets the browser tab title. Every page renders exactly one. */
export function PageHeader({ title, description, badges, actions }: PageHeaderProps) {
  usePageTitle(title)
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
          {badges}
        </div>
        {description ? <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}

/** Shared page container so every route has the same width and spacing. */
export function PageContainer({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">{children}</div>
}
