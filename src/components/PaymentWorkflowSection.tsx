import type { PaymentIntent, Reconciliation, WebhookEvent } from '../api'
import { useContent } from '../content-context'
import { formatDate } from '../domain/money'

interface PaymentWorkflowSectionProps {
  intent: PaymentIntent
  paymentEvents: WebhookEvent[]
  paymentReconciliations: Reconciliation[]
}

export function PaymentWorkflowSection({ intent, paymentEvents, paymentReconciliations }: PaymentWorkflowSectionProps) {
  const { t } = useContent()
  const simulationOutcome = t(intent.simulationOutcome === 'APPROVE' ? 'payment.approved' : 'payment.declined')

  return (
    <section className="drawer-section">
      <div className="section-title-row">
        <h3>{t('details.workflow')}</h3>
        <span className="simulation-label">
          {t('details.simulation', { outcome: simulationOutcome.toLowerCase() })}
        </span>
      </div>
      <div className="workflow-timeline">
        <TimelineRow title={t('details.intentCreated')} time={intent.createdAt} done />
        <TimelineRow
          title={t(intent.status === 'DECLINED' ? 'details.authorizationDeclined' : 'details.authorization')}
          time={intent.authorizedAt}
          done={Boolean(intent.authorizedAt) || intent.status === 'DECLINED'}
        />
        <TimelineRow title={t('details.capture')} time={intent.capturedAt} done={Boolean(intent.capturedAt)} />
        <TimelineRow
          title={t('details.webhook')}
          time={paymentEvents[0]?.receivedAt ?? null}
          done={paymentEvents.length > 0}
        />
        <TimelineRow
          title={t('details.reconciliation')}
          time={paymentReconciliations[0]?.reconciledAt ?? null}
          done={paymentReconciliations.length > 0}
        />
      </div>
    </section>
  )
}

function TimelineRow({ title, time, done }: { title: string; time: string | null; done: boolean }) {
  const { model, t } = useContent()
  return (
    <div className={done ? 'timeline-row is-done' : 'timeline-row'}>
      <span className="timeline-mark" aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        <span>{time ? formatDate(time, model.locale) : t('details.pending')}</span>
      </div>
    </div>
  )
}
