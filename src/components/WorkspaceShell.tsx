import type { ReactNode } from 'react'
import { CheckCircle2, CreditCard, LogOut, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react'
import type { SessionUser } from '../api'
import { APP_VERSION } from '../app-version'
import { useContent } from '../content-context'
import { dataStringFrom } from '../content-schema'
import { OfflineNotice } from '../pages/OfflineNotice'
import { NAV_ITEMS, PAGE_TITLES, type WorkspacePage } from '../workspace'

interface WorkspaceShellProps {
  isMock: boolean
  page: WorkspacePage
  awaitingAuthorizationCount: number
  user: SessionUser
  offline: boolean
  isRefreshing: boolean
  pageError: string
  toast: { kind: 'success' | 'error'; message: string } | null
  onNavigate: (page: WorkspacePage) => void
  onRefresh: () => void
  onLogout: () => void
  onDismissError: () => void
  onDismissToast: () => void
  children: ReactNode
  dialogs?: ReactNode
}

export function WorkspaceShell({
  isMock,
  page,
  awaitingAuthorizationCount,
  user,
  offline,
  isRefreshing,
  pageError,
  toast,
  onNavigate,
  onRefresh,
  onLogout,
  onDismissError,
  onDismissToast,
  children,
  dialogs,
}: WorkspaceShellProps) {
  const { model, t } = useContent()
  const userDisplayName = dataStringFrom(model, 'userNames', user.id)
  const currentPageTitle = t(PAGE_TITLES[page])

  return (
    <div className="app-shell" data-mode={isMock ? 'mock' : 'server'}>
      <aside className="sidebar">
        <a
          aria-label={t('navigation.home')}
          className="brand-lockup"
          href="#overview"
          onClick={(event) => {
            event.preventDefault()
            onNavigate('overview')
          }}
        >
          <span className="brand-mark">
            <CreditCard aria-hidden="true" size={20} />
          </span>
          <span className="brand-name">{t('brand.name')}</span>
        </a>
        <div className="sidebar-label">{t('app.sidebarLabel')}</div>
        <nav aria-label={t('app.primaryNavigation')} className="side-nav">
          {NAV_ITEMS.map(({ id, key, icon: Icon }) => (
            <button
              aria-current={page === id ? 'page' : undefined}
              className={page === id ? 'nav-item is-active' : 'nav-item'}
              key={id}
              onClick={() => onNavigate(id)}
              type="button"
            >
              <Icon aria-hidden="true" size={18} />
              <span>{t(key)}</span>
              {id === 'payments' && awaitingAuthorizationCount > 0 && (
                <span className="nav-count">{awaitingAuthorizationCount}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sandbox-indicator">
            <span className="sandbox-indicator-dot" />
            <span>
              <strong>{t('app.processorSimulator')}</strong>
              <small>{t('app.noExternalFunds')}</small>
            </span>
          </div>
          <div className="account-control">
            <span className="account-avatar" aria-hidden="true">
              {userDisplayName.slice(0, 1)}
            </span>
            <span className="account-name">
              <small>{t('app.releaseVersion', { version: APP_VERSION })}</small>
              <strong>{userDisplayName}</strong>
              <small>{t(`role.${user.role}`)}</small>
            </span>
            <button
              aria-label={t('app.signOut')}
              className="icon-button sidebar-logout"
              onClick={onLogout}
              type="button"
            >
              <LogOut aria-hidden="true" size={17} />
            </button>
          </div>
        </div>
      </aside>

      <main className="workspace-main">
        <header className="topbar">
          <div className="breadcrumb">
            <span>{t('navigation.breadcrumb')}</span>
            <span aria-hidden="true">/</span>
            <strong>{currentPageTitle}</strong>
          </div>
          <div className="topbar-right">
            <div className="environment-pill">
              <span /> {t('app.environment')}
            </div>
            <button
              aria-label={t('app.refresh')}
              className="icon-button refresh-button"
              disabled={isRefreshing}
              onClick={onRefresh}
              title={t('app.refreshTitle')}
              type="button"
            >
              <RefreshCw aria-hidden="true" className={isRefreshing ? 'spin' : ''} size={17} />
            </button>
            <span className="topbar-divider" />
            <span className="topbar-role">
              <ShieldCheck aria-hidden="true" size={16} /> {t(`role.${user.role}`)}
            </span>
          </div>
        </header>

        <div className="workspace-content">
          {offline ? <OfflineNotice onRetry={onRefresh} /> : null}
          {pageError && (
            <div className="page-alert" role="alert">
              <TriangleAlert aria-hidden="true" size={17} />
              <span>{pageError}</span>
              <button
                aria-label={t('app.dismissError')}
                className="alert-dismiss"
                onClick={onDismissError}
                type="button"
              >
                {t('app.dismissError')}
              </button>
            </div>
          )}
          <div className="sandbox-banner">
            <ShieldCheck aria-hidden="true" size={17} />
            <span>
              <strong>{t('app.localProcessing')}</strong> · {t('app.sandboxNotice')}
            </span>
            <span className="sandbox-banner-tag">{t('app.sandboxTag')}</span>
          </div>

          {children}
        </div>
      </main>

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          {toast.kind === 'success' ? (
            <CheckCircle2 aria-hidden="true" size={18} />
          ) : (
            <TriangleAlert aria-hidden="true" size={18} />
          )}
          <span>{toast.message}</span>
          <button aria-label={t('app.dismissNotification')} onClick={onDismissToast} type="button">
            ×
          </button>
        </div>
      )}

      {dialogs}
    </div>
  )
}
