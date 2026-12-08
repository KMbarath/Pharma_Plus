import type { ReactNode } from 'react'

export function OwnerPageHeader({
  title,
  description,
  actions,
  id,
}: {
  title: string
  description?: string
  actions?: ReactNode
  id?: string
}) {
  return (
    <header className="owner-page-heading">
      <div>
        <h1 id={id}>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="owner-page-heading-actions">{actions}</div>}
    </header>
  )
}

export function OwnerButton({
  children,
  onClick,
  variant = 'primary',
  type = 'button',
}: {
  children: ReactNode
  onClick: () => void
  variant?: 'primary' | 'secondary'
  type?: 'button' | 'submit'
}) {
  return (
    <button className={`owner-button ${variant}`} type={type} onClick={onClick}>
      {children}
    </button>
  )
}

export function OwnerCard({
  title,
  actions,
  children,
  className = '',
}: {
  title?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`owner-card${className ? ` ${className}` : ''}`}>
      {(title || actions) && (
        <header className="owner-card-heading">
          {title && <h2>{title}</h2>}
          {actions}
        </header>
      )}
      {children}
    </section>
  )
}

export function OwnerLoadingState({ children = 'Loading…' }: { children?: ReactNode }) {
  return <p className="owner-state-message" role="status">{children}</p>
}

export function OwnerErrorState({ children }: { children: ReactNode }) {
  return <p className="owner-state-message error" role="alert">{children}</p>
}

export function OwnerEmptyState({ children }: { children: ReactNode }) {
  return <p className="owner-state-message">{children}</p>
}
