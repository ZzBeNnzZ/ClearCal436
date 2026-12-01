import type { Ref } from 'react'
import { NavLink } from 'react-router'
import { NAV_ITEMS } from './navItems'

export function NavMenu({ id, firstLinkRef, onNavigate }: {
  id?: string
  firstLinkRef?: Ref<HTMLAnchorElement> | undefined
  onNavigate?: () => void
}) {
  return (
    <nav id={id} aria-label="Main">
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map(({ to, label, icon: Icon }, index) => (
          <li key={to}>
            <NavLink
              to={to}
              ref={index === 0 ? firstLinkRef : undefined}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium ${
                  isActive ? 'bg-accent-soft text-accent ring-1 ring-accent' : 'text-ink hover:bg-muted-surface'
                }`
              }
            >
              <Icon aria-hidden="true" size={20} />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
