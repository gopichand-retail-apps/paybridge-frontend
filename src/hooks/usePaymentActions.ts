import { useState, type Dispatch, type SetStateAction } from 'react'
import { api, type CreateIntentRequest, type PaymentIntent } from '../api'
import type { PaymentAction } from '../components/PaymentDetailsDrawer'
import { useContent } from '../content-context'
import { isOutcomeUnknown } from '../domain/intentKeys'
import { errorMessage, isStateConflict, type Toast, type WorkspaceData } from '../workspace'
import type { useIntentAttempts } from './useIntentAttempts'

type PaymentActionsInput = {
  applyRefund: (payment: PaymentIntent) => void
  setStaleRefundId: (id: string) => void
  attempts: ReturnType<typeof useIntentAttempts>
  selectedPayment: PaymentIntent | null
  setSelectedPayment: Dispatch<SetStateAction<PaymentIntent | null>>
  refreshWorkspace: () => Promise<WorkspaceData>
  setPageError: Dispatch<SetStateAction<string>>
  setToast: Dispatch<SetStateAction<Toast | null>>
}

/**
 * Everything a user can do to payments: create an intent, run an action or a refund on the selected one, and retry
 * the write whose outcome is still unknown. Each write goes through the intent-attempt keys.
 */
export function usePaymentActions({
  attempts,
  applyRefund,
  setStaleRefundId,
  selectedPayment,
  setSelectedPayment,
  refreshWorkspace,
  setPageError,
  setToast,
}: PaymentActionsInput) {
  const { model, t } = useContent()
  const [showNewPayment, setShowNewPayment] = useState(false)
  const [isCreatingIntent, setIsCreatingIntent] = useState(false)
  const [creationError, setCreationError] = useState('')
  const [busyAction, setBusyAction] = useState<PaymentAction | 'refund' | null>(null)
  const [drawerError, setDrawerError] = useState('')

  async function handleCreateIntent(request: CreateIntentRequest, idempotencyKey: string): Promise<void> {
    setIsCreatingIntent(true)
    setCreationError('')
    try {
      const response = await api.createIntent(request, idempotencyKey)
      await refreshWorkspace()
      setSelectedPayment(response.paymentIntent)
      setShowNewPayment(false)
      setToast({
        message: t(response.duplicate ? 'app.duplicateIntent' : 'app.intentCreated'),
        kind: 'success',
      })
    } catch (cause) {
      setCreationError(errorMessage(cause, model, t))
    } finally {
      setIsCreatingIntent(false)
    }
  }

  async function handlePaymentAction(action: PaymentAction): Promise<boolean> {
    if (!selectedPayment) return false
    const paymentId = selectedPayment.id
    setBusyAction(action)
    setDrawerError('')
    try {
      if (action === 'deliver') {
        await api.deliverWebhooks(paymentId)
      } else {
        await attempts.run(
          {
            scope: `${paymentId}:${action}`,
            fingerprint: paymentId,
            awaiting: { paymentId, action },
          },
          (key) => sendKeyedAction(action, paymentId, key),
        )
      }
    } catch (cause) {
      // An unknown outcome is shown as "awaiting confirmation"; anything else is a definite answer.
      if (action === 'deliver' || !isOutcomeUnknown(cause)) {
        setDrawerError(errorMessage(cause, model, t))
      }
      if (isStateConflict(cause)) await resyncPayment(paymentId)
      setBusyAction(null)
      return false
    }

    try {
      const data = await refreshWorkspace()
      setSelectedPayment(data.payments.find((payment) => payment.id === paymentId) ?? null)
      setToast({ message: t(`app.action.${action}`), kind: 'success' })
    } catch (cause) {
      setDrawerError(errorMessage(cause, model, t))
    } finally {
      setBusyAction(null)
    }
    return true
  }

  /** After the server says the payment changed under us, show what the server now holds. */
  async function resyncPayment(paymentId: string): Promise<void> {
    try {
      const data = await refreshWorkspace()
      setSelectedPayment(data.payments.find((payment) => payment.id === paymentId) ?? null)
    } catch (cause) {
      setPageError(errorMessage(cause, model, t))
    }
  }

  async function sendKeyedAction(
    action: Exclude<PaymentAction, 'deliver'>,
    paymentId: string,
    key: string,
  ): Promise<void> {
    if (action === 'authorize') await api.authorize(paymentId, key)
    else if (action === 'capture') await api.capture(paymentId, key)
    else if (action === 'void') await api.void(paymentId, key)
    else await api.reconcile(paymentId, key)
  }

  /** Resolves true once the server confirmed the refund, false while its outcome is still unknown. */
  async function handleRefund(amountMinor: number, reason: string): Promise<boolean> {
    if (!selectedPayment || busyAction) return false
    const paymentId = selectedPayment.id
    setBusyAction('refund')
    setDrawerError('')
    try {
      const result = await attempts.run(
        {
          scope: `${paymentId}:refund`,
          fingerprint: `${amountMinor}|${reason}`,
          awaiting: { paymentId, action: 'refund', amountMinor, reason },
        },
        (key) => api.refund(paymentId, amountMinor, reason, key),
      )
      applyRefund(result.paymentIntent)
    } catch (cause) {
      if (isStateConflict(cause)) await resyncPayment(paymentId)
      setBusyAction(null)
      if (isOutcomeUnknown(cause)) return false
      throw cause
    }
    setToast({ message: t('app.refundRecorded'), kind: 'success' })
    // The write has settled. A failed read must never be a reason to resubmit it.
    void refreshWorkspace()
      .catch(() => {
        setStaleRefundId(paymentId)
        setPageError(t('app.refundStale'))
      })
      .finally(() => setBusyAction(null))
    return true
  }

  async function handleRetryAwaiting(): Promise<boolean> {
    const pending = selectedPayment ? attempts.awaitingFor(selectedPayment.id) : null
    if (!pending) return false
    if (pending.action !== 'refund') return handlePaymentAction(pending.action)
    try {
      return await handleRefund(pending.amountMinor, pending.reason)
    } catch (cause) {
      setDrawerError(errorMessage(cause, model, t))
      return false
    }
  }

  return {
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
  }
}
