import { CreditCard, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react'
import { IS_MOCK } from './config'
import './paybridge.css'
import { WorkspaceSignIn } from './components/WorkspaceSignIn'
import { NewPaymentDialog } from './components/NewPaymentDialog'
import { PaymentDetailsDrawer } from './components/PaymentDetailsDrawer'
import { WorkspaceShell } from './components/WorkspaceShell'
import { useIntentAttempts } from './hooks/useIntentAttempts'
import { usePaymentActions } from './hooks/usePaymentActions'
import { useRefundHistory } from './hooks/useRefundHistory'
import { useWebhookDeliveries } from './hooks/useWebhookDeliveries'
import { useWorkspace } from './hooks/useWorkspace'
import { useContent } from './content-context'
import { OfflineNotice } from './pages/OfflineNotice'
import { WorkspaceRoutes } from './pages/WorkspaceRoutes'

function App() {
  const { t } = useContent()
  const isMock = IS_MOCK
  const attempts = useIntentAttempts()
  const {
    accounts,
    user,
    workspace,
    page,
    setPage,
    selectedPayment,
    setSelectedPayment,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    isBooting,
    offline,
    isLoggingIn,
    isRefreshing,
    pageError,
    setPageError,
    toast,
    setToast,
    applyRefund,
    staleRefundId,
    setStaleRefundId,
    refreshWorkspace,
    handleLogin,
    handleLogout,
    handleRefresh,
  } = useWorkspace({ onSignedOut: attempts.reset })
  const {
    showNewPayment,
    setShowNewPayment,
    isCreatingIntent,
    creationError,
    setCreationError,
    busyAction,
    drawerError,
    setDrawerError,
    handleCreateIntent,
    handlePaymentAction,
    handleRefund,
    handleRetryAwaiting,
  } = usePaymentActions({
    attempts,
    selectedPayment,
    setSelectedPayment,
    applyRefund,
    setStaleRefundId,
    refreshWorkspace,
    setPageError,
    setToast,
  })
  const refundHistory = useRefundHistory(
    selectedPayment?.id ?? null,
    selectedPayment?.refundedAmountMinor ?? 0,
    (selectedPayment?.capturedAmountMinor ?? 0) > 0,
  )
  const webhookDeliveries = useWebhookDeliveries(
    selectedPayment?.id ?? null,
    selectedPayment?.webhookEventCount ?? 0,
    (selectedPayment?.capturedAmountMinor ?? 0) > 0,
  )

  if (isBooting) {
    return (
      <main className="boot-screen" data-mode={isMock ? 'mock' : 'server'} aria-live="polite">
        <span className="brand-mark">
          <CreditCard aria-hidden="true" size={21} />
        </span>
        <LoaderCircle aria-hidden="true" className="spin" size={20} />
        <p>{t('app.loading')}</p>
      </main>
    )
  }

  if (!user) {
    return (
      <>
        <WorkspaceSignIn
          accounts={accounts}
          error={pageError}
          busy={isLoggingIn}
          isMock={isMock}
          offlineNotice={offline ? <OfflineNotice onRetry={() => window.location.reload()} /> : null}
          onLogin={handleLogin}
        />
        {accounts.length === 0 && pageError && (
          <div className="login-retry">
            <button className="secondary-button" onClick={() => window.location.reload()} type="button">
              <RefreshCw aria-hidden="true" size={16} /> {t('app.retryConnection')}
            </button>
          </div>
        )}
      </>
    )
  }

  if (!workspace) {
    return (
      <main className="connection-error" data-mode={isMock ? 'mock' : 'server'}>
        <span className="brand-mark">
          <CreditCard aria-hidden="true" size={21} />
        </span>
        <TriangleAlert aria-hidden="true" size={23} />
        <h1>{t('app.workspaceUnavailable')}</h1>
        <p role="alert">{pageError || t('app.workspaceUnavailableDescription')}</p>
        <button className="primary-button" onClick={() => void handleRefresh()} type="button">
          <RefreshCw aria-hidden="true" size={16} /> {t('app.tryAgain')}
        </button>
      </main>
    )
  }

  const canCreateIntent = user.role === 'MERCHANT'

  return (
    <WorkspaceShell
      awaitingAuthorizationCount={workspace.overview.awaitingAuthorizationCount}
      dialogs={
        <>
          {showNewPayment && (
            <NewPaymentDialog
              busy={isCreatingIntent}
              error={creationError}
              onClose={() => {
                setShowNewPayment(false)
                setCreationError('')
              }}
              onCreate={handleCreateIntent}
            />
          )}
          {selectedPayment && (
            <PaymentDetailsDrawer
              awaiting={attempts.awaitingFor(selectedPayment.id)}
              busyAction={busyAction}
              onRetryRefresh={selectedPayment.id === staleRefundId && !isRefreshing ? handleRefresh : undefined}
              error={drawerError}
              events={workspace.webhooks}
              intent={selectedPayment}
              onAction={async (action) => {
                await handlePaymentAction(action)
              }}
              onClose={() => {
                setSelectedPayment(null)
                setDrawerError('')
              }}
              onRefund={handleRefund}
              onReloadRefundHistory={refundHistory.reload}
              onReloadWebhookDeliveries={webhookDeliveries.reload}
              onRedeliverWebhook={webhookDeliveries.redeliver}
              onResolveWebhook={webhookDeliveries.resolve}
              onRetryAwaiting={handleRetryAwaiting}
              reconciliations={workspace.reconciliations}
              refundHistory={refundHistory.state}
              user={user}
              webhookDeliveries={webhookDeliveries.state}
            />
          )}
        </>
      }
      isMock={isMock}
      isRefreshing={isRefreshing}
      offline={offline}
      onDismissError={() => setPageError('')}
      onDismissToast={() => setToast(null)}
      onLogout={() => void handleLogout()}
      onNavigate={setPage}
      onRefresh={() => void handleRefresh()}
      page={page}
      pageError={pageError}
      toast={toast}
      user={user}
    >
      <WorkspaceRoutes
        canCreateIntent={canCreateIntent}
        onCreateIntent={() => setShowNewPayment(true)}
        onOpenPayment={setSelectedPayment}
        onSearchChange={setSearch}
        onShowPayments={() => setPage('payments')}
        onStatusChange={setStatusFilter}
        page={page}
        search={search}
        statusFilter={statusFilter}
        workspace={workspace}
      />
    </WorkspaceShell>
  )
}

export default App
