import {
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileCheck2,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import { IS_MOCK } from "./config";
import { APP_VERSION } from "./app-version";
import "./paybridge.css";
import {
  AuditEventsTable,
  ReconciliationTable,
  WebhookEventsTable,
} from "./components/OperationsTables";
import { WorkspaceSignIn } from "./components/WorkspaceSignIn";
import { NewPaymentDialog } from "./components/NewPaymentDialog";
import { PaymentDetailsDrawer } from "./components/PaymentDetailsDrawer";
import { useIntentAttempts } from "./hooks/useIntentAttempts";
import { usePaymentActions } from "./hooks/usePaymentActions";
import { useRefundHistory } from "./hooks/useRefundHistory";
import { useWebhookDeliveries } from "./hooks/useWebhookDeliveries";
import { useWorkspace } from "./hooks/useWorkspace";
import { useContent } from "./content-context";
import { dataStringFrom } from "./content-schema";
import { OfflineNotice } from "./pages/OfflineNotice";
import { OperationsPage } from "./pages/OperationsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PaymentsPage } from "./pages/PaymentsPage";
import type { WorkspacePage } from "./workspace";

const NAV_ITEMS: Array<{ id: WorkspacePage; key: string; icon: LucideIcon }> = [
  { id: "overview", key: "navigation.overview", icon: LayoutDashboard },
  { id: "payments", key: "navigation.payments", icon: CreditCard },
  { id: "webhooks", key: "navigation.webhooks", icon: Webhook },
  { id: "reconciliation", key: "navigation.reconciliation", icon: FileCheck2 },
  { id: "audit", key: "navigation.audit", icon: ClipboardList },
];

const PAGE_TITLES: Record<WorkspacePage, string> = {
  overview: "page.overview.title",
  payments: "page.payments.title",
  webhooks: "page.webhooks.title",
  reconciliation: "page.reconciliation.title",
  audit: "page.audit.title",
};

function App() {
  const { model, t } = useContent();
  const isMock = IS_MOCK;
  const attempts = useIntentAttempts();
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
    refreshWorkspace,
    handleLogin,
    handleLogout,
    handleRefresh,
  } = useWorkspace({ onSignedOut: attempts.reset });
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
    refreshWorkspace,
    setPageError,
    setToast,
  });
  const refundHistory = useRefundHistory(
    selectedPayment?.id ?? null,
    selectedPayment?.refundedAmountMinor ?? 0,
    (selectedPayment?.capturedAmountMinor ?? 0) > 0,
  );
  const webhookDeliveries = useWebhookDeliveries(
    selectedPayment?.id ?? null,
    selectedPayment?.webhookEventCount ?? 0,
    (selectedPayment?.capturedAmountMinor ?? 0) > 0,
  );
  const canCreateIntent = user?.role === "MERCHANT";
  const userDisplayName = user
    ? dataStringFrom(model, "userNames", user.id)
    : "";

  if (isBooting) {
    return (
      <main
        className="boot-screen"
        data-mode={isMock ? "mock" : "server"}
        aria-live="polite"
      >
        <span className="brand-mark">
          <CreditCard aria-hidden="true" size={21} />
        </span>
        <LoaderCircle aria-hidden="true" className="spin" size={20} />
        <p>{t("app.loading")}</p>
      </main>
    );
  }

  if (!user) {
    return (
      <>
        <WorkspaceSignIn
          accounts={accounts}
          error={pageError}
          busy={isLoggingIn}
          isMock={isMock}
          offlineNotice={
            offline ? (
              <OfflineNotice onRetry={() => window.location.reload()} />
            ) : null
          }
          onLogin={handleLogin}
        />
        {accounts.length === 0 && pageError && (
          <div className="login-retry">
            <button
              className="secondary-button"
              onClick={() => window.location.reload()}
              type="button"
            >
              <RefreshCw aria-hidden="true" size={16} />{" "}
              {t("app.retryConnection")}
            </button>
          </div>
        )}
      </>
    );
  }

  if (!workspace) {
    return (
      <main className="connection-error" data-mode={isMock ? "mock" : "server"}>
        <span className="brand-mark">
          <CreditCard aria-hidden="true" size={21} />
        </span>
        <TriangleAlert aria-hidden="true" size={23} />
        <h1>{t("app.workspaceUnavailable")}</h1>
        <p role="alert">
          {pageError || t("app.workspaceUnavailableDescription")}
        </p>
        <button
          className="primary-button"
          onClick={() => void handleRefresh()}
          type="button"
        >
          <RefreshCw aria-hidden="true" size={16} /> {t("app.tryAgain")}
        </button>
      </main>
    );
  }

  const currentPageTitle = t(PAGE_TITLES[page]);

  return (
    <div className="app-shell" data-mode={isMock ? "mock" : "server"}>
      <aside className="sidebar">
        <a
          aria-label={t("navigation.home")}
          className="brand-lockup"
          href="#overview"
          onClick={(event) => {
            event.preventDefault();
            setPage("overview");
          }}
        >
          <span className="brand-mark">
            <CreditCard aria-hidden="true" size={20} />
          </span>
          <span className="brand-name">{t("brand.name")}</span>
        </a>
        <div className="sidebar-label">{t("app.sidebarLabel")}</div>
        <nav aria-label={t("app.primaryNavigation")} className="side-nav">
          {NAV_ITEMS.map(({ id, key, icon: Icon }) => (
            <button
              aria-current={page === id ? "page" : undefined}
              className={page === id ? "nav-item is-active" : "nav-item"}
              key={id}
              onClick={() => setPage(id)}
              type="button"
            >
              <Icon aria-hidden="true" size={18} />
              <span>{t(key)}</span>
              {id === "payments" &&
                workspace.overview.awaitingAuthorizationCount > 0 && (
                  <span className="nav-count">
                    {workspace.overview.awaitingAuthorizationCount}
                  </span>
                )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sandbox-indicator">
            <span className="sandbox-indicator-dot" />
            <span>
              <strong>{t("app.processorSimulator")}</strong>
              <small>{t("app.noExternalFunds")}</small>
            </span>
          </div>
          <div className="account-control">
            <span className="account-avatar" aria-hidden="true">
              {userDisplayName.slice(0, 1)}
            </span>
            <span className="account-name">
              <small>{t("app.releaseVersion", { version: APP_VERSION })}</small>
              <strong>{userDisplayName}</strong>
              <small>{t(`role.${user.role}`)}</small>
            </span>
            <button
              aria-label={t("app.signOut")}
              className="icon-button sidebar-logout"
              onClick={() => void handleLogout()}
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
            <span>{t("navigation.breadcrumb")}</span>
            <span aria-hidden="true">/</span>
            <strong>{currentPageTitle}</strong>
          </div>
          <div className="topbar-right">
            <div className="environment-pill">
              <span /> {t("app.environment")}
            </div>
            <button
              aria-label={t("app.refresh")}
              className="icon-button refresh-button"
              disabled={isRefreshing}
              onClick={() => void handleRefresh()}
              title={t("app.refreshTitle")}
              type="button"
            >
              <RefreshCw
                aria-hidden="true"
                className={isRefreshing ? "spin" : ""}
                size={17}
              />
            </button>
            <span className="topbar-divider" />
            <span className="topbar-role">
              <ShieldCheck aria-hidden="true" size={16} />{" "}
              {t(`role.${user.role}`)}
            </span>
          </div>
        </header>

        <div className="workspace-content">
          {offline ? (
            <OfflineNotice onRetry={() => void handleRefresh()} />
          ) : null}
          {pageError && (
            <div className="page-alert" role="alert">
              <TriangleAlert aria-hidden="true" size={17} />
              <span>{pageError}</span>
              <button
                aria-label={t("app.dismissError")}
                className="alert-dismiss"
                onClick={() => setPageError("")}
                type="button"
              >
                {t("app.dismissError")}
              </button>
            </div>
          )}
          <div className="sandbox-banner">
            <ShieldCheck aria-hidden="true" size={17} />
            <span>
              <strong>{t("app.localProcessing")}</strong> ·{" "}
              {t("app.sandboxNotice")}
            </span>
            <span className="sandbox-banner-tag">{t("app.sandboxTag")}</span>
          </div>

          {page === "overview" && (
            <OverviewPage
              canCreateIntent={Boolean(canCreateIntent)}
              data={workspace}
              onCreateIntent={() => setShowNewPayment(true)}
              onOpenPayment={setSelectedPayment}
              onShowAll={() => setPage("payments")}
            />
          )}
          {page === "payments" && (
            <PaymentsPage
              canCreateIntent={Boolean(canCreateIntent)}
              payments={workspace.payments}
              search={search}
              statusFilter={statusFilter}
              onCreateIntent={() => setShowNewPayment(true)}
              onOpenPayment={setSelectedPayment}
              onSearchChange={setSearch}
              onStatusChange={setStatusFilter}
            />
          )}
          {page === "webhooks" && (
            <OperationsPage
              descriptionKey="page.webhooks.description"
              eyebrowKey="page.webhooks.eyebrow"
              icon={Webhook}
              titleKey="page.webhooks.title"
            >
              <WebhookEventsTable events={workspace.webhooks} />
            </OperationsPage>
          )}
          {page === "reconciliation" && (
            <OperationsPage
              descriptionKey="page.reconciliation.description"
              eyebrowKey="page.reconciliation.eyebrow"
              icon={FileCheck2}
              titleKey="page.reconciliation.title"
            >
              <ReconciliationTable rows={workspace.reconciliations} />
            </OperationsPage>
          )}
          {page === "audit" && (
            <OperationsPage
              descriptionKey="page.audit.description"
              eyebrowKey="page.audit.eyebrow"
              icon={ClipboardList}
              titleKey="page.audit.title"
            >
              <AuditEventsTable events={workspace.auditEvents} />
            </OperationsPage>
          )}
        </div>
      </main>

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          {toast.kind === "success" ? (
            <CheckCircle2 aria-hidden="true" size={18} />
          ) : (
            <TriangleAlert aria-hidden="true" size={18} />
          )}
          <span>{toast.message}</span>
          <button
            aria-label={t("app.dismissNotification")}
            onClick={() => setToast(null)}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      {showNewPayment && (
        <NewPaymentDialog
          busy={isCreatingIntent}
          error={creationError}
          onClose={() => {
            setShowNewPayment(false);
            setCreationError("");
          }}
          onCreate={handleCreateIntent}
        />
      )}
      {selectedPayment && (
        <PaymentDetailsDrawer
          awaiting={attempts.awaitingFor(selectedPayment.id)}
          busyAction={busyAction}
          error={drawerError}
          events={workspace.webhooks}
          intent={selectedPayment}
          onAction={async (action) => {
            await handlePaymentAction(action);
          }}
          onClose={() => {
            setSelectedPayment(null);
            setDrawerError("");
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
    </div>
  );
}

export default App;
