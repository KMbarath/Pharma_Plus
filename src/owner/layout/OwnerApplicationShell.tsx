import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import ArrowLeft from 'lucide-react/icons/arrow-left'
import BellRing from 'lucide-react/icons/bell-ring'
import LayoutGrid from 'lucide-react/icons/layout-grid'
import LogOut from 'lucide-react/icons/log-out'
import MoreHorizontal from 'lucide-react/icons/more-horizontal'
import type { OwnerNavigationGroup, OwnerNavigationItem } from '../contracts'

const groupOrder: OwnerNavigationGroup[] = ['primary', 'business', 'clinical', 'administration']

const groupLabels: Record<OwnerNavigationGroup, string> = {
  primary: 'Workspace',
  business: 'Business',
  clinical: 'Clinical & communication',
  administration: 'Administration',
}

function sectionPath(section: string) {
  return section === 'home' ? '/dashboard' : `/dashboard/${section}`
}

export function OwnerApplicationShell({
  activeSection,
  navigation,
  showMore,
  showOverviewLink,
  showAccountName,
  isOwner,
  notificationCount,
  fontScale,
  pharmacyName,
  fullName,
  onOpenNotifications,
  onSignOut,
  inert = false,
  children,
}: {
  activeSection: string
  navigation: OwnerNavigationItem[]
  showMore: boolean
  showOverviewLink: boolean
  showAccountName: boolean
  isOwner: boolean
  notificationCount: number
  fontScale: number
  pharmacyName: string
  fullName: string
  onOpenNotifications: () => void
  onSignOut: () => void
  inert?: boolean
  children: ReactNode
}) {
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const primaryItems = navigation.filter(({ group }) => group === 'primary')
  const moreActive = activeSection === 'more' || (
    showMore && !primaryItems.some(({ section }) => section === activeSection)
  )

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    const updateKeyboardState = () => {
      setKeyboardOpen(window.innerHeight - viewport.height > 150 && viewport.scale <= 1.1)
    }

    updateKeyboardState()
    viewport.addEventListener('resize', updateKeyboardState)
    viewport.addEventListener('scroll', updateKeyboardState)
    return () => {
      viewport.removeEventListener('resize', updateKeyboardState)
      viewport.removeEventListener('scroll', updateKeyboardState)
    }
  }, [])

  return (
    <div
      className="owner-workspace-shell"
      style={{ '--owner-ui-scale': fontScale } as CSSProperties}
      inert={inert}
    >
      <aside className="owner-sidebar" aria-label="Pharmacy workspace navigation">
        <NavLink className="owner-brand" to="/dashboard" aria-label="Pharma Plus overview">
          <span className="owner-brand-mark" aria-hidden="true">P+</span>
          <span className="owner-brand-copy"><strong>Pharma Plus</strong><small>{pharmacyName}</small></span>
        </NavLink>
        <nav className="owner-sidebar-nav" aria-label="Workspace sections">
          {groupOrder.map((group) => {
            const items = navigation.filter((item) => item.group === group)
            if (items.length === 0) return null
            return (
              <section className="owner-nav-group" key={group} aria-label={groupLabels[group]}>
                {group !== 'primary' && <h2>{groupLabels[group]}</h2>}
                {items.map(({ label, section, icon: Icon }) => (
                  <NavLink
                    key={section}
                    end={section === 'home'}
                    to={sectionPath(section)}
                    className={({ isActive }) => `owner-nav-link${isActive ? ' active' : ''}`}
                  >
                    <Icon aria-hidden="true" />
                    <span>{section === 'home' ? 'Overview' : label}</span>
                    {section === 'notifications' && notificationCount > 0 && (
                      <span className="owner-nav-count" aria-label={`${notificationCount} unread`}>
                        {notificationCount > 9 ? '9+' : notificationCount}
                      </span>
                    )}
                  </NavLink>
                ))}
              </section>
            )
          })}
          {showMore && (
            <NavLink
              to="/dashboard/more"
              className={({ isActive }) => `owner-nav-link owner-more-link${isActive ? ' active' : ''}`}
            >
              <MoreHorizontal aria-hidden="true" />
              <span>More</span>
            </NavLink>
          )}
        </nav>
      </aside>

      <div className="owner-main">
        <header className="owner-app-bar">
          <div className="owner-app-bar-context">
            <LayoutGrid aria-hidden="true" />
            <span className="owner-app-bar-brand">Pharma Plus</span>
            {showOverviewLink && (
              <NavLink className="owner-overview-link" to="/dashboard">
                <ArrowLeft aria-hidden="true" /><span>Overview</span>
              </NavLink>
            )}
          </div>
          <div className="owner-app-bar-actions">
            {isOwner && (
              <button
                type="button"
                className="owner-icon-button"
                aria-label={`View notifications${notificationCount ? `, ${notificationCount} unread` : ''}`}
                onClick={onOpenNotifications}
              >
                <BellRing aria-hidden="true" />
                {notificationCount > 0 && <span className="owner-notification-dot">{notificationCount > 9 ? '9+' : notificationCount}</span>}
              </button>
            )}
            {showAccountName && <span className="owner-account-name">{fullName}</span>}
            <button type="button" className="owner-sign-out" onClick={onSignOut}>
              <LogOut aria-hidden="true" /><span>Sign out</span>
            </button>
          </div>
        </header>

        <main className="owner-route-main">{children}</main>

      </div>

      <nav
        className={`owner-bottom-nav${keyboardOpen ? ' keyboard-open' : ''}`}
        aria-label="Primary pharmacy navigation"
        style={{ gridTemplateColumns: `repeat(${primaryItems.length + (showMore ? 1 : 0)}, minmax(0, 1fr))` }}
      >
        {primaryItems.map(({ label, section, icon: Icon }) => (
          <NavLink
            key={section}
            end={section === 'home'}
            to={sectionPath(section)}
            aria-label={section === 'home' ? 'Overview' : label}
            className={({ isActive }) => `owner-bottom-nav-item${isActive ? ' active' : ''}`}
          >
            <Icon aria-hidden="true" />
            <span>{section === 'home' ? 'Home' : label}</span>
          </NavLink>
        ))}
        {showMore && (
          <NavLink
            to="/dashboard/more"
            className={() => `owner-bottom-nav-item${moreActive ? ' active' : ''}`}
            aria-current={activeSection === 'more' ? 'page' : undefined}
          >
            <MoreHorizontal aria-hidden="true" />
            <span>More</span>
          </NavLink>
        )}
      </nav>
    </div>
  )
}
