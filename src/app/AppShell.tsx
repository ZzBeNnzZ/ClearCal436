import { Accessibility, Menu, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, ViewTransition } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { focusFallback } from '../shared/a11y/focus'
import { useMediaQuery } from '../shared/a11y/useMediaQuery'
import { SkipLink } from '../shared/ui/SkipLink'
import { MyCalendars } from '../features/calendars'
import { EventEditorProvider, useEventEditor } from '../features/event-editor'
import { PreviewProvider } from '../features/event-preview'
import { useFocusMode } from '../features/focus-mode'
import { CalendarLegend } from '../features/legend'
import { ViewOptionsPanel, ViewOptionsProvider } from '../features/view-options'
import { NavMenu } from './NavMenu'

const NAV_ID = 'main-nav'

/** Unified shell (FR-001): skip link, header, main navigation, one main region per page, optional detail panel. */
export function AppShell() {
  return (
    <EventEditorProvider>
      <PreviewProvider>
        <ViewOptionsProvider>
          <ShellLayout />
        </ViewOptionsProvider>
      </PreviewProvider>
    </EventEditorProvider>
  )
}

function ShellLayout() {
  const editor = useEventEditor()
  const focus = useFocusMode()
  const location = useLocation()
  const narrow = useMediaQuery('(max-width: 767px)')
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const firstLinkRef = useRef<HTMLAnchorElement>(null)
  const firstRender = useRef(true)

  // After client-side navigation, move focus to the new page's h1 (not on first load, so the skip link stays first).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    focusFallback()
  }, [location.pathname])

  useEffect(() => {
    if (!menuOpen) return
    firstLinkRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      menuButtonRef.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  // Focus Mode hides the navigation, calendars and legend; the brand link, Accessibility and Exit stay (FR-021, A11Y-014).
  const showNav = !focus.active && (!narrow || menuOpen)

  return (
    <div className="min-h-dvh">
      <SkipLink targetId="main-content" />
      <header className="sticky top-0 z-30 border-b border-line bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          {narrow && !focus.active && (
            <button
              ref={menuButtonRef}
              type="button"
              aria-expanded={menuOpen}
              aria-controls={NAV_ID}
              onClick={() => {
                setMenuOpen((open) => !open)
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-control px-3 font-medium"
            >
              {menuOpen ? <X aria-hidden="true" size={20} /> : <Menu aria-hidden="true" size={20} />}
              Menu
            </button>
          )}
          <Link to="/today" aria-label="ClearCal, go to Today" className="rounded-lg px-1 text-xl font-semibold text-accent">
            ClearCal
          </Link>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {focus.active && (
              <>
                <span className="font-medium">Focus Mode on</span>
                <button
                  type="button"
                  onClick={() => void focus.exit()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-control px-3 font-medium text-ink hover:bg-muted-surface"
                >
                  Exit Focus Mode
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                editor.openCreate()
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-4 font-medium text-on-accent hover:bg-accent-hover"
            >
              <Plus aria-hidden="true" size={20} />
              Add event
            </button>
            <Link to="/accessibility" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-control px-3 font-medium text-ink hover:bg-muted-surface">
              <Accessibility aria-hidden="true" size={20} />
              Accessibility <span className="sr-only">settings</span>
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-[90rem] flex-col gap-6 px-4 py-6 md:flex-row">
        {showNav && (
          <div className="md:w-60 md:shrink-0">
            <NavMenu
              id={NAV_ID}
              firstLinkRef={narrow ? firstLinkRef : undefined}
              onNavigate={() => {
                setMenuOpen(false)
              }}
            />
            <MyCalendars />
            <CalendarLegend />
          </div>
        )}
        {/* Bottom padding keeps content clear of the toast region (A11Y-012). */}
        {/* React's ViewTransition names <main> only while a page transition runs; motion.css styles it (FR-025). */}
        <ViewTransition name="page">
          <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 pb-32 focus:outline-none">
            <Outlet />
          </main>
        </ViewTransition>
        {/* The 288 px right column holds View options; event details open in a centered dialog (ADR-044). */}
        <div className="min-w-0 empty:hidden lg:w-72 lg:shrink-0 lg:self-start">
          <ViewOptionsPanel />
        </div>
      </div>
    </div>
  )
}
