import { X } from 'lucide-react'
import type { PaymentIntent, Reconciliation, SessionUser, WebhookEvent } from '../api'
import { useContent } from '../content-context'
import { dataStringFrom, dataStringOr } from '../content-schema'
import { formatDate, formatMoney, formatReference } from '../domain/money'
import { useDialogFocus } from '../hooks/useDialogFocus'
import type { AwaitingIntent } from '../hooks/useIntentAttempts'
import type { RefundHistoryState } from '../hooks/useRefundHistory'
import type { WebhookDeliveriesState } from '../hooks/useWebhookDeliveries'
import { PaymentActionsSection } from './PaymentActionsSection'
import { PaymentWorkflowSection } from './PaymentWorkflowSection'
import { RefundHistoryList } from './RefundHistoryList'
import { StatusBadge } from './StatusBadge'
import { WebhookDeliveryList } from './WebhookDeliveryList'

export type PaymentAction = 'authorize' | 'capture' | 'void' | 'deliver' | 'reconcile'

interface PaymentDetailsDrawerProps {
  intent: PaymentIntent
  user: SessionUser
  events: WebhookEvent[]
  reconciliations: Reconciliation[]
  busyAction: PaymentAction | 'refund' | null
  error: string
  /** A write on this payment whose outcome is still unconfirmed, if any. */
  awaiting: AwaitingIntent | null
  refundHistory: RefundHistoryState
  onRetryRefresh?: (() => Promise<void>) | undefined
  onClose: () => void
  onAction: (action: PaymentAction) => Promise<void>
  /** Resolves true once the server confirmed the refund; false while its outcome is still unknown. */
  onRefund: (amountMinor: number, reason: string) => Promise<boolean>
  /** Retries the awaiting write on its original key. Resolves true once the server confirmed it. */
  onRetryAwaiting: () => Promise<boolean>
  onReloadRefundHistory: () => void
  webhookDeliveries: WebhookDeliveriesState
  onReloadWebhookDeliveries: () => void
  /** Operators only. Rejects with the API error so the list can show it next to the event. */
  onRedeliverWebhook: (eventId: string) => Promise<void>
  onResolveWebhook: (eventId: string, reason: string) => Promise<void>
}

export function PaymentDetailsDrawer({
  intent,
  user,
  events,
  reconciliations,
  busyAction,
  error,
  awaiting,
  refundHistory,
  onRetryRefresh,
  onClose,
  onAction,
  onRefund,
  onRetryAwaiting,
  onReloadRefundHistory,
  webhookDeliveries,
  onReloadWebhookDeliveries,
  onRedeliverWebhook,
  onResolveWebhook,
}: PaymentDetailsDrawerProps) {
  const { model, t } = useContent()
  const dialogRef = useDialogFocus<HTMLElement>()
  const isOperator = user.role === 'OPERATOR'
  const isCaptured = intent.capturedAmountMinor > 0
  const remainingRefundMinor = intent.capturedAmountMinor - intent.refundedAmountMinor
  const paymentEvents = events.filter((event) => event.paymentIntentId === intent.id)
  const paymentReconciliations = reconciliations.filter((row) => row.paymentIntentId === intent.id)

  return (
    <div
      className="drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busyAction) onClose()
      }}
    >
      <aside
        aria-labelledby="payment-details-title"
        aria-modal="true"
        className="payment-drawer"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !busyAction) onClose()
        }}
        ref={dialogRef}
        role="dialog"
      >
        <header className="drawer-header">
          <div>
            <span className="eyebrow">{t('details.eyebrow')}</span>
            <p className="drawer-id">{formatReference(intent.id, 'PI')}</p>
          </div>
          <button aria-label={t('details.close')} className="icon-button" onClick={onClose} type="button">
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <div className="drawer-scroll">
          <section className="drawer-payment-heading">
            <div>
              <h2 id="payment-details-title">
                {dataStringOr(model, 'paymentDescriptions', intent.id, intent.description)}
              </h2>
              <p>{dataStringFrom(model, 'merchantNames', intent.merchantId)}</p>
            </div>
            <StatusBadge status={intent.status} />
          </section>

          <section className="amount-overview" aria-label={t('details.amountLabel')}>
            <span>{t('details.intentAmount')}</span>
            <strong>{formatMoney(intent.amountMinor, intent.currency, model.locale)}</strong>
            <div className="amount-subline">
              <span>
                {t('details.captured', {
                  amount: formatMoney(intent.capturedAmountMinor, intent.currency, model.locale),
                })}
              </span>
              <span>
                {t('details.refunded', {
                  amount: formatMoney(intent.refundedAmountMinor, intent.currency, model.locale),
                })}
              </span>
            </div>
          </section>

          <PaymentWorkflowSection
            intent={intent}
            paymentEvents={paymentEvents}
            paymentReconciliations={paymentReconciliations}
          />

          {onRetryRefresh && (
            <div role="alert">
              {t('app.refundStale')}{' '}
              <button className="secondary-button" onClick={() => void onRetryRefresh()} type="button">
                {t('app.refresh')}
              </button>
            </div>
          )}
          <PaymentActionsSection
            awaiting={awaiting}
            busyAction={busyAction}
            error={error}
            intent={intent}
            onAction={onAction}
            onRefund={onRefund}
            onReloadWebhookDeliveries={onReloadWebhookDeliveries}
            onRetryAwaiting={onRetryAwaiting}
            user={user}
          />

          {isCaptured && (
            <RefundHistoryList
              onRetry={onReloadRefundHistory}
              remainingRefundableMinor={remainingRefundMinor}
              state={refundHistory}
            />
          )}

          {isCaptured && (
            <WebhookDeliveryList
              canOperate={isOperator}
              onRedeliver={onRedeliverWebhook}
              onResolve={onResolveWebhook}
              onRetry={onReloadWebhookDeliveries}
              state={webhookDeliveries}
            />
          )}

          <section className="drawer-section detail-list">
            <h3>{t('details.intentDetails')}</h3>
            <div>
              <span>{t('details.currency')}</span>
              <strong>{intent.currency}</strong>
            </div>
            <div>
              <span>{t('details.created')}</span>
              <strong>{formatDate(intent.createdAt, model.locale)}</strong>
            </div>
            <div>
              <span>{t('details.lastUpdated')}</span>
              <strong>{formatDate(intent.updatedAt, model.locale)}</strong>
            </div>
            <div>
              <span>{t('details.webhookCount')}</span>
              <strong>{intent.webhookEventCount}</strong>
            </div>
            <div>
              <span>{t('details.latestReconciliation')}</span>
              <strong>
                {intent.latestReconciliationResult
                  ? t(`status.${intent.latestReconciliationResult}`)
                  : t('details.notRun')}
              </strong>
            </div>
          </section>
          <p className="drawer-safety-note">{t('details.safety')}</p>
        </div>
      </aside>
    </div>
  )
}
