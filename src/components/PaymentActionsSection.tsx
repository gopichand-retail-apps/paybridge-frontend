import { useState, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowUpRight, BadgeCheck, Ban, FileCheck2, LoaderCircle } from 'lucide-react'
import type { PaymentIntent, SessionUser } from '../api'
import { useContent } from '../content-context'
import type { AwaitingIntent } from '../hooks/useIntentAttempts'
import { AwaitingConfirmation } from './AwaitingConfirmation'
import type { PaymentAction } from './PaymentDetailsDrawer'
import { PaymentRefundForm } from './PaymentRefundForm'

interface PaymentActionsSectionProps {
  intent: PaymentIntent
  user: SessionUser
  busyAction: PaymentAction | 'refund' | null
  error: string
  awaiting: AwaitingIntent | null
  onAction: (action: PaymentAction) => Promise<void>
  onRefund: (amountMinor: number, reason: string) => Promise<boolean>
  onRetryAwaiting: () => Promise<boolean>
  onReloadWebhookDeliveries: () => void
}

export function PaymentActionsSection({
  intent,
  user,
  busyAction,
  error,
  awaiting,
  onAction,
  onRefund,
  onRetryAwaiting,
  onReloadWebhookDeliveries,
}: PaymentActionsSectionProps) {
  const { t } = useContent()
  const [refundAmount, setRefundAmount] = useState('')
  const isOperator = user.role === 'OPERATOR'
  const canMutate = user.role !== 'AUDITOR'
  const isCaptured = intent.capturedAmountMinor > 0
  const remainingRefundMinor = intent.capturedAmountMinor - intent.refundedAmountMinor
  const refundAwaiting = awaiting?.action === 'refund'

  async function retryAwaiting() {
    if ((await onRetryAwaiting()) && awaiting?.action === 'refund') setRefundAmount('')
  }

  return (
    <section className="drawer-section action-section">
      <div className="section-title-row">
        <h3>{t('details.actions')}</h3>
        <span className="role-note">{t(`role.${user.role}`).toLowerCase()}</span>
      </div>
      {awaiting && (
        <AwaitingConfirmation awaiting={awaiting} busy={busyAction === awaiting.action} onRetry={retryAwaiting} />
      )}
      {intent.status === 'CREATED' && canMutate && (
        <ActionButton
          busy={busyAction === 'authorize'}
          disabled={busyAction !== null}
          icon={<BadgeCheck aria-hidden="true" size={17} />}
          label={t('details.action.authorize')}
          onClick={() => void onAction('authorize')}
          primary
        />
      )}
      {intent.status === 'AUTHORIZED' && canMutate && (
        <div className="action-grid">
          <ActionButton
            busy={busyAction === 'capture'}
            disabled={busyAction !== null}
            icon={<ArrowDownToLine aria-hidden="true" size={17} />}
            label={t('details.action.capture')}
            onClick={() => void onAction('capture')}
            primary
          />
          {isOperator && (
            <ActionButton
              busy={busyAction === 'void'}
              disabled={busyAction !== null}
              icon={<Ban aria-hidden="true" size={17} />}
              label={t('details.action.void')}
              onClick={() => void onAction('void')}
            />
          )}
        </div>
      )}
      {isCaptured && canMutate && (
        <ActionButton
          busy={busyAction === 'deliver'}
          disabled={busyAction !== null}
          icon={<ArrowUpRight aria-hidden="true" size={17} />}
          label={t('details.action.deliver')}
          onClick={() => void onAction('deliver').finally(onReloadWebhookDeliveries)}
        />
      )}
      {isOperator && isCaptured && (
        <ActionButton
          busy={busyAction === 'reconcile'}
          disabled={busyAction !== null}
          icon={<FileCheck2 aria-hidden="true" size={17} />}
          label={t('details.action.reconcile')}
          onClick={() => void onAction('reconcile')}
        />
      )}
      {isOperator && remainingRefundMinor > 0 && isCaptured && (
        <PaymentRefundForm
          amount={refundAmount}
          busy={busyAction === 'refund'}
          currency={intent.currency}
          disabled={refundAwaiting}
          externalError={error}
          onAmountChange={setRefundAmount}
          onRefund={onRefund}
          remainingRefundMinor={remainingRefundMinor}
        />
      )}
      {error && !isOperator && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {user.role === 'AUDITOR' && <p className="permission-note">{t('details.auditorReadOnly')}</p>}
      {busyAction && busyAction !== 'refund' && (
        <p className="working-note">
          <LoaderCircle className="spin" aria-hidden="true" size={15} /> {t('details.working')}
        </p>
      )}
    </section>
  )
}

function ActionButton({
  busy,
  disabled,
  icon,
  label,
  onClick,
  primary = false,
}: {
  busy: boolean
  disabled: boolean
  icon: ReactNode
  label: string
  onClick: () => void
  primary?: boolean
}) {
  const { t } = useContent()
  return (
    <button
      className={primary ? 'primary-button action-button' : 'secondary-button action-button'}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {busy ? <LoaderCircle aria-hidden="true" className="spin" size={17} /> : icon}
      <span>{busy ? t('details.working') : label}</span>
    </button>
  )
}
