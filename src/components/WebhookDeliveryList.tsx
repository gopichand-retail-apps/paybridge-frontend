import { useState, type FormEvent } from 'react'
import { LoaderCircle, RefreshCw } from 'lucide-react'
import type { WebhookAttempt, WebhookDelivery } from '../api'
import { useContent } from '../content-context'
import { dataCurrency, dataStringOr, errorMessage, type ContentModel, type Translate } from '../content-schema'
import { formatDate, formatMoney } from '../domain/money'
import type { WebhookDeliveriesState } from '../hooks/useWebhookDeliveries'

const MIN_REASON_LENGTH = 4
const MAX_REASON_LENGTH = 160

interface WebhookDeliveryListProps {
  state: WebhookDeliveriesState
  /** Operators may redeliver and resolve; everyone else only reads the history. */
  canOperate: boolean
  onRetry: () => void
  onRedeliver: (eventId: string) => Promise<void>
  onResolve: (eventId: string, reason: string) => Promise<void>
}

export function WebhookDeliveryList({ state, canOperate, onRetry, onRedeliver, onResolve }: WebhookDeliveryListProps) {
  const { t } = useContent()

  return (
    <section aria-labelledby="webhook-deliveries-title" className="drawer-section delivery-history">
      <div className="section-title-row">
        <h3 id="webhook-deliveries-title">{t('details.deliveries.title')}</h3>
      </div>
      {state.status === 'loading' && (
        <p aria-live="polite" className="working-note">
          <LoaderCircle aria-hidden="true" className="spin" size={15} /> {t('details.deliveries.loading')}
        </p>
      )}
      {state.status === 'error' && (
        <div aria-live="polite" className="refund-history-error">
          <p>{t('details.deliveries.error')}</p>
          <button className="secondary-button" onClick={onRetry} type="button">
            {t('details.deliveries.retry')}
          </button>
        </div>
      )}
      {state.status === 'ready' && state.deliveries.length === 0 && (
        <p className="refund-history-empty">{t('details.deliveries.empty')}</p>
      )}
      {state.status === 'ready' && state.deliveries.length > 0 && (
        <ul aria-label={t('details.deliveries.listLabel')} className="delivery-list">
          {state.deliveries.map((delivery) => (
            <DeliveryRow
              canOperate={canOperate}
              delivery={delivery}
              key={delivery.eventId}
              onRedeliver={onRedeliver}
              onResolve={onResolve}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

interface DeliveryRowProps {
  delivery: WebhookDelivery
  canOperate: boolean
  onRedeliver: (eventId: string) => Promise<void>
  onResolve: (eventId: string, reason: string) => Promise<void>
}

function DeliveryRow({ delivery, canOperate, onRedeliver, onResolve }: DeliveryRowProps) {
  const { model, t } = useContent()
  const [working, setWorking] = useState<'redeliver' | 'resolve' | null>(null)
  const [resolving, setResolving] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const currency = dataCurrency(model, 'currency.code')
  const eventLabel = t('details.deliveries.event', {
    type: dataStringOr(model, 'eventTypes', delivery.eventType, delivery.eventType),
    amount: formatMoney(delivery.amountMinor, currency, model.locale),
  })
  const isOpen = delivery.status === 'PENDING' || delivery.status === 'FAILED'

  async function redeliver() {
    setError('')
    setWorking('redeliver')
    try {
      await onRedeliver(delivery.eventId)
    } catch (cause) {
      setError(errorMessage(model, t, cause))
    } finally {
      setWorking(null)
    }
  }

  async function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = reason.trim()
    if (trimmed.length < MIN_REASON_LENGTH) {
      setError(t('details.deliveries.resolveInvalidReason'))
      return
    }
    setError('')
    setWorking('resolve')
    try {
      await onResolve(delivery.eventId, trimmed)
      setResolving(false)
      setReason('')
    } catch (cause) {
      setError(errorMessage(model, t, cause))
    } finally {
      setWorking(null)
    }
  }

  function cancelResolve() {
    setResolving(false)
    setReason('')
    setError('')
  }

  return (
    <li className="delivery-row">
      <div className="delivery-row-head">
        <strong>{eventLabel}</strong>
        <span className={`delivery-status delivery-status-${delivery.status.toLowerCase()}`}>
          {t(`details.deliveries.status.${delivery.status}`)}
        </span>
      </div>
      <p className="delivery-row-meta">
        <span>{t('details.deliveries.attemptCount', { count: delivery.attemptCount })}</span>
        <RetryNote delivery={delivery} />
      </p>
      {delivery.lastErrorCode !== null && delivery.status !== 'DELIVERED' && (
        <p className="delivery-row-error">
          {t('details.deliveries.lastError', { reason: errorCodeText(model, t, delivery.lastErrorCode) })}
        </p>
      )}
      <AttemptHistory attempts={delivery.attempts} />
      <ResolutionNote delivery={delivery} />
      {canOperate && isOpen && (
        <div className="delivery-actions">
          <button
            aria-label={t('details.deliveries.redeliverLabel', { event: eventLabel })}
            className="secondary-button"
            disabled={working !== null}
            onClick={() => void redeliver()}
            type="button"
          >
            <RefreshCw aria-hidden="true" size={15} /> {t('details.deliveries.redeliver')}
          </button>
          {!resolving && (
            <button
              aria-label={t('details.deliveries.resolveLabel', { event: eventLabel })}
              className="secondary-button"
              disabled={working !== null}
              onClick={() => setResolving(true)}
              type="button"
            >
              {t('details.deliveries.resolve')}
            </button>
          )}
        </div>
      )}
      {working && (
        <p aria-live="polite" className="working-note">
          <LoaderCircle aria-hidden="true" className="spin" size={15} />{' '}
          {t(working === 'redeliver' ? 'details.deliveries.redelivering' : 'details.deliveries.resolving')}
        </p>
      )}
      {canOperate && isOpen && resolving && (
        <form className="delivery-resolve-form" onSubmit={(event) => void resolve(event)}>
          <label>
            <span>{t('details.deliveries.resolveReason')}</span>
            <input
              disabled={working !== null}
              maxLength={MAX_REASON_LENGTH}
              onChange={(event) => setReason(event.target.value)}
              value={reason}
            />
          </label>
          <p className="sandbox-notice">{t('details.deliveries.resolveHelp')}</p>
          <div className="delivery-actions">
            <button className="secondary-button" disabled={working !== null} type="submit">
              {t('details.deliveries.resolveConfirm')}
            </button>
            <button className="secondary-button" disabled={working !== null} onClick={cancelResolve} type="button">
              {t('details.deliveries.resolveCancel')}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </li>
  )
}

function RetryNote({ delivery }: { delivery: WebhookDelivery }) {
  const { model, t } = useContent()
  if (delivery.status === 'PENDING' && delivery.nextAttemptAt !== null) {
    return <span>{t('details.deliveries.nextRetry', { time: formatDate(delivery.nextAttemptAt, model.locale) })}</span>
  }
  if (delivery.status === 'FAILED') return <span>{t('details.deliveries.noRetry')}</span>
  return null
}

function AttemptHistory({ attempts }: { attempts: WebhookAttempt[] }) {
  const { model, t } = useContent()
  if (attempts.length === 0) return <p className="delivery-row-meta">{t('details.deliveries.noAttempts')}</p>
  return (
    <ol aria-label={t('details.deliveries.attemptsLabel')} className="attempt-list">
      {attempts.map((attempt) => (
        <li className="attempt-row" key={attempt.attemptNo}>
          <span>
            {t('details.deliveries.attempt', {
              number: attempt.attemptNo,
              time: formatDate(attempt.startedAt, model.locale),
            })}
          </span>
          <strong>{t(`details.deliveries.outcome.${attempt.outcome}`)}</strong>
        </li>
      ))}
    </ol>
  )
}

function ResolutionNote({ delivery }: { delivery: WebhookDelivery }) {
  const { model, t } = useContent()
  if (delivery.status !== 'RESOLVED' || !delivery.resolvedBy || !delivery.resolvedAt || !delivery.resolutionNote) {
    return null
  }
  return (
    <p className="delivery-row-meta">
      {t('details.deliveries.resolvedBy', {
        actor: dataStringOr(model, 'userNames', delivery.resolvedBy, delivery.resolvedBy),
        time: formatDate(delivery.resolvedAt, model.locale),
        reason: delivery.resolutionNote,
      })}
    </p>
  )
}

/** Delivery error codes are explained by the content model; an unknown code gets a generic sentence. */
function errorCodeText(model: ContentModel, t: Translate, code: string): string {
  const key = `details.deliveries.errorCode.${code}`
  return t(Object.hasOwn(model.messages, key) ? key : 'details.deliveries.errorCode.unknown')
}
