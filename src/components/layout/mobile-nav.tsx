import { useEffect } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Menu, X } from 'lucide-react'
import { LogoMark, Wordmark } from '@/components/brand/logo'
import { NavList } from '@/components/layout/nav-list'
import { Button } from '@/components/ui/button'
import { useUiStore } from '@/store/ui-store'

const DESKTOP_QUERY = '(min-width: 1024px)'
const MOBILE_NAV_OPENER_ID = 'mobile-nav-opener'

/** Top bar with the menu button. Visible below the lg breakpoint only. */
export function Topbar() {
  const setOpen = useUiStore((state) => state.setMobileNavOpen)
  return (
    <header className="glass sticky top-0 z-30 flex h-14 items-center gap-3 border-0 border-b px-4 lg:hidden">
      <Button id={MOBILE_NAV_OPENER_ID} variant="ghost" size="icon" aria-label="Open navigation" onClick={() => setOpen(true)}>
        <Menu aria-hidden="true" />
      </Button>
      <LogoMark className="size-7" />
      <span className="text-sm font-bold tracking-[0.16em]">NEXUS</span>
    </header>
  )
}

/** Off-canvas navigation drawer. Radix Dialog supplies the focus trap, Escape handling and ARIA. */
export function MobileNav() {
  const open = useUiStore((state) => state.mobileNavOpen)
  const setOpen = useUiStore((state) => state.setMobileNavOpen)

  // If the window is resized up to desktop width while the drawer is open, close it.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(DESKTOP_QUERY)
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [setOpen])

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 lg:hidden" />
        <Dialog.Content
          onCloseAutoFocus={(event) => {
            // The opener is a plain button, not a Dialog.Trigger, so Radix cannot return focus to it by itself.
            const opener = document.getElementById(MOBILE_NAV_OPENER_ID)
            if (opener) {
              event.preventDefault()
              opener.focus()
            }
          }}
          className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col gap-4 border-r bg-popover p-3 shadow-2xl outline-none data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:animate-in data-[state=open]:slide-in-from-left lg:hidden">
          <Dialog.Title className="sr-only">Navigation</Dialog.Title>
          <Dialog.Description className="sr-only">Links to every NEXUS CRAWLER page.</Dialog.Description>
          <div className="flex h-10 items-center justify-between px-1.5">
            <Wordmark size="sm" />
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close navigation">
                <X aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          <NavList idPrefix="mobile" onNavigate={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
