import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface TabDef {
  id: string
  label: string
  panel: ReactNode
}

/** Accessible tabs: arrow keys, Home and End move between tabs; only the active tab is in the Tab order. */
export function Tabs({ tabs, value, onChange, label }: { tabs: readonly TabDef[]; value: string; onChange: (id: string) => void; label: string }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const index = Math.max(0, tabs.findIndex((tab) => tab.id === value))

  function onKeyDown(event: KeyboardEvent) {
    const last = tabs.length - 1
    let next = index
    if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1
    else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    else return
    event.preventDefault()
    const tab = tabs[next]
    if (tab) {
      onChange(tab.id)
      refs.current[next]?.focus()
    }
  }

  const active = tabs[index]
  return (
    <div className="space-y-6">
      <div role="tablist" aria-label={label} className="flex gap-1 border-b" onKeyDown={onKeyDown}>
        {tabs.map((tab, i) => {
          const selected = i === index
          return (
            <button
              key={tab.id}
              ref={(node) => { refs.current[i] = node }}
              role="tab"
              id={`tab-${tab.id}`}
              type="button"
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              className={cn(
                '-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                selected ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
      {active ? (
        <div role="tabpanel" id={`panel-${active.id}`} aria-labelledby={`tab-${active.id}`} tabIndex={-1}>
          {active.panel}
        </div>
      ) : null}
    </div>
  )
}
