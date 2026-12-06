import { useCallback, useEffect, useState } from 'react'
import { api, type WebhookDelivery } from '../api'

export type WebhookDeliveriesState =
  | { status: 'loading' }
  | { status: 'ready'; deliveries: WebhookDelivery[] }
  | { status: 'error' }

type Settled = { requestKey: string; paymentId: string | null; outcome: WebhookDelivery[] | 'error' }

/**
 * Loads the server's delivery history (status, attempts, next retry) for one payment. It reloads when the payment
 * changes, when the number of received events changes, and on demand. As with the refund history, the state is
 * derived from the request key, so a reply for another payment or an older request is never shown as current.
 * Operator actions go through the API and then reload; a failed action is passed to the caller and the list is
 * refreshed anyway so a changed event shows its real state.
 */
export function useWebhookDeliveries(paymentId: string | null, receivedEventCount: number, enabled: boolean) {
  const [reloads, setReloads] = useState(0)
  const [settled, setSettled] = useState<Settled | null>(null)
  const requestKey = `${paymentId}|${receivedEventCount}|${reloads}`

  useEffect(() => {
    if (!enabled || paymentId === null) return
    let current = true
    api
      .webhookDeliveries(paymentId)
      .then((result) => {
        if (current) setSettled({ requestKey, paymentId, outcome: result.webhookDeliveries })
      })
      .catch(() => {
        if (current) setSettled({ requestKey, paymentId, outcome: 'error' })
      })
    return () => {
      current = false
    }
  }, [enabled, paymentId, requestKey])

  const reload = useCallback(() => setReloads((count) => count + 1), [])

  const redeliver = useCallback(
    async (eventId: string) => {
      if (paymentId === null) return
      try {
        await api.redeliverWebhook(paymentId, eventId)
      } finally {
        reload()
      }
    },
    [paymentId, reload],
  )

  const resolve = useCallback(
    async (eventId: string, reason: string) => {
      if (paymentId === null) return
      try {
        await api.resolveWebhook(paymentId, eventId, reason)
      } finally {
        reload()
      }
    },
    [paymentId, reload],
  )

  return { state: stateFor(settled, requestKey, paymentId), reload, redeliver, resolve }
}

/** The last successful list of the same payment stays visible while a refresh is in flight. */
function stateFor(settled: Settled | null, requestKey: string, paymentId: string | null): WebhookDeliveriesState {
  if (settled === null) return { status: 'loading' }
  const current = settled.requestKey === requestKey
  if (!current && (settled.paymentId !== paymentId || settled.outcome === 'error')) return { status: 'loading' }
  return settled.outcome === 'error' ? { status: 'error' } : { status: 'ready', deliveries: settled.outcome }
}
