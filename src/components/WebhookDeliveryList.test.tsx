import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type WebhookDelivery } from '../api'
import { formatDate } from '../domain/money'
import { renderWithContent } from '../test/renderWithContent'
import { WebhookDeliveryList } from './WebhookDeliveryList'

afterEach(cleanup)

const delivery = (overrides: Partial<WebhookDelivery> = {}): WebhookDelivery => ({
  eventId: 'event-0001',
  eventType: 'PAYMENT_CAPTURED',
  amountMinor: 12500,
  status: 'PENDING',
  occurredAt: '2026-12-01T09:00:00Z',
  attemptCount: 0,
  nextAttemptAt: null,
  lastErrorCode: null,
  deliveredAt: null,
  resolvedBy: null,
  resolutionNote: null,
  resolvedAt: null,
  attempts: [],
  ...overrides,
})

type Props = Parameters<typeof WebhookDeliveryList>[0]

function renderList(overrides: Partial<Props> = {}) {
  const props: Props = {
    state: { status: 'ready', deliveries: [delivery()] },
    canOperate: true,
    onRetry: vi.fn(),
    onRedeliver: vi.fn().mockResolvedValue(undefined),
    onResolve: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
  return { ...renderWithContent(<WebhookDeliveryList {...props} />), props }
}

describe('webhook delivery list', () => {
  it('shows a polite loading note and no list while loading', () => {
    renderList({ state: { status: 'loading' } })

    expect(screen.getByRole('heading', { name: 'Webhook deliveries' })).toBeVisible()
    expect(screen.getByText('Loading webhook deliveries…')).toBeVisible()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('shows a retryable error that does not use an alert role', async () => {
    const user = userEvent.setup()
    const { props } = renderList({ state: { status: 'error' } })

    expect(screen.getByText('Webhook deliveries could not be loaded.')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(props.onRetry).toHaveBeenCalledTimes(1)
  })

  it('says plainly when nothing has been queued', () => {
    renderList({ state: { status: 'ready', deliveries: [] } })

    expect(screen.getByText('No webhook events have been queued for this payment.')).toBeVisible()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('shows each event with its status, attempt count, retry time, last error and attempt history', () => {
    renderList({
      state: {
        status: 'ready',
        deliveries: [
          delivery({
            eventId: 'event-pending',
            status: 'PENDING',
            attemptCount: 2,
            nextAttemptAt: '2026-12-01T09:05:00Z',
            lastErrorCode: 'WEBHOOK_AMOUNT_MISMATCH',
            attempts: [
              {
                attemptNo: 1,
                startedAt: '2026-12-01T09:00:00Z',
                finishedAt: '2026-12-01T09:00:01Z',
                outcome: 'ERROR',
                errorCode: 'ACK_FAILED',
              },
              {
                attemptNo: 2,
                startedAt: '2026-12-01T09:02:00Z',
                finishedAt: '2026-12-01T09:02:01Z',
                outcome: 'REJECTED',
                errorCode: 'WEBHOOK_AMOUNT_MISMATCH',
              },
            ],
          }),
          delivery({
            eventId: 'event-failed',
            eventType: 'PAYMENT_REFUNDED',
            amountMinor: 2500,
            status: 'FAILED',
            attemptCount: 8,
            lastErrorCode: 'SOMETHING_NEW',
          }),
          delivery({
            eventId: 'event-done',
            status: 'DELIVERED',
            attemptCount: 1,
            attempts: [
              {
                attemptNo: 1,
                startedAt: '2026-12-01T09:00:00Z',
                finishedAt: null,
                outcome: 'DELIVERED',
                errorCode: null,
              },
            ],
          }),
        ],
      },
    })

    const items = within(screen.getByRole('list', { name: 'Webhook deliveries for this payment' }))
      .getAllByRole('listitem', { name: undefined })
      .filter((item) => item.classList.contains('delivery-row'))
    expect(items).toHaveLength(3)

    const pending = within(items[0] as HTMLElement)
    expect(pending.getByText('Payment captured · $125.00')).toBeVisible()
    expect(pending.getByText('Pending')).toBeVisible()
    expect(pending.getByText('Attempts: 2')).toBeVisible()
    expect(pending.getByText(`Next retry: ${formatDate('2026-12-01T09:05:00Z')}`)).toBeVisible()
    expect(pending.getByText('Last error: The amount did not match the payment.')).toBeVisible()
    const attempts = within(pending.getByRole('list', { name: 'Attempts for this event' })).getAllByRole('listitem')
    expect(attempts).toHaveLength(2)
    expect(
      within(attempts[0] as HTMLElement).getByText(`Attempt 1 · ${formatDate('2026-12-01T09:00:00Z')}`),
    ).toBeVisible()
    expect(within(attempts[0] as HTMLElement).getByText('Delivery error')).toBeVisible()
    expect(within(attempts[1] as HTMLElement).getByText('Rejected by the receiver')).toBeVisible()

    const failed = within(items[1] as HTMLElement)
    expect(failed.getByText('Payment refunded · $25.00')).toBeVisible()
    expect(failed.getByText('Failed')).toBeVisible()
    expect(failed.getByText('No retry is scheduled.')).toBeVisible()
    expect(failed.getByText('Last error: An unrecognised delivery error.')).toBeVisible()

    const done = within(items[2] as HTMLElement)
    expect(done.getByText('Delivered', { selector: '.delivery-status' })).toBeVisible()
    expect(done.queryByText(/Next retry/)).not.toBeInTheDocument()
    expect(done.queryByText(/Last error/)).not.toBeInTheDocument()
  })

  it('says an event has not been attempted yet', () => {
    renderList({ canOperate: false })

    expect(screen.getByText('Not attempted yet.')).toBeVisible()
  })

  it('gives merchants and auditors the history but no controls', () => {
    renderList({
      canOperate: false,
      state: { status: 'ready', deliveries: [delivery({ status: 'FAILED' }), delivery({ eventId: 'event-2' })] },
    })

    expect(screen.queryByRole('button', { name: /Redeliver/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Resolve/ })).not.toBeInTheDocument()
  })

  it('offers operators redeliver and resolve only on pending and failed events', () => {
    renderList({
      state: {
        status: 'ready',
        deliveries: [
          delivery({ eventId: 'e-pending', status: 'PENDING' }),
          delivery({ eventId: 'e-failed', status: 'FAILED' }),
          delivery({ eventId: 'e-done', status: 'DELIVERED' }),
          delivery({
            eventId: 'e-resolved',
            status: 'RESOLVED',
            resolvedBy: 'user-operator-01',
            resolutionNote: 'Settled by phone',
            resolvedAt: '2026-12-01T10:00:00Z',
          }),
        ],
      },
    })

    expect(screen.getAllByRole('button', { name: /^Redeliver/ })).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: /^Resolve/ })).toHaveLength(2)
    expect(
      screen.getByText(`Resolved by Morgan Patel on ${formatDate('2026-12-01T10:00:00Z')}: Settled by phone`),
    ).toBeVisible()
  })

  it('redelivers one event, shows it working, and disables the controls until the server answers', async () => {
    const user = userEvent.setup()
    let finish: () => void = () => undefined
    const onRedeliver = vi.fn().mockImplementation(
      () =>
        new Promise<void>((done) => {
          finish = done
        }),
    )
    renderList({ onRedeliver })

    await user.click(screen.getByRole('button', { name: /^Redeliver/ }))

    expect(onRedeliver).toHaveBeenCalledWith('event-0001')
    expect(screen.getByText('Redelivering…')).toBeVisible()
    expect(screen.getByRole('button', { name: /^Resolve/ })).toBeDisabled()
    finish()
    await waitFor(() => expect(screen.queryByText('Redelivering…')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /^Redeliver/ })).toBeEnabled()
  })

  it('shows a failed redelivery in an alert, mapped from the error code and never the raw message', async () => {
    const user = userEvent.setup()
    renderList({ onRedeliver: vi.fn().mockRejectedValue(new ApiError('raw server text', 500, 'INTERNAL_ERROR', '')) })

    await user.click(screen.getByRole('button', { name: /^Redeliver/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The request could not be completed')
    expect(screen.queryByText('raw server text')).not.toBeInTheDocument()
  })

  it('tells the operator when the event changed underneath them', async () => {
    const user = userEvent.setup()
    renderList({
      onRedeliver: vi.fn().mockRejectedValue(new ApiError('x', 409, 'INVALID_WEBHOOK_STATE', '')),
    })

    await user.click(screen.getByRole('button', { name: /^Redeliver/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This event changed before your action')
  })

  it('resolves with a reason of at least four characters and closes the form on success', async () => {
    const user = userEvent.setup()
    const { props } = renderList()

    await user.click(screen.getByRole('button', { name: /^Resolve/ }))
    const reason = screen.getByRole('textbox', { name: 'Reason for resolving' })
    await user.type(reason, 'abc')
    await user.click(screen.getByRole('button', { name: 'Mark resolved' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Add a reason of at least 4 characters.')
    expect(props.onResolve).not.toHaveBeenCalled()

    await user.clear(reason)
    await user.type(reason, '  Settled by phone  ')
    await user.click(screen.getByRole('button', { name: 'Mark resolved' }))

    expect(props.onResolve).toHaveBeenCalledWith('event-0001', 'Settled by phone')
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Reason for resolving' })).not.toBeInTheDocument())
  })

  it('keeps the form and shows the error when resolving fails, and cancel discards it', async () => {
    const user = userEvent.setup()
    renderList({ onResolve: vi.fn().mockRejectedValue(new ApiError('x', 403, 'ROLE_REQUIRED', '')) })

    await user.click(screen.getByRole('button', { name: /^Resolve/ }))
    await user.type(screen.getByRole('textbox', { name: 'Reason for resolving' }), 'Settled by phone')
    await user.click(screen.getByRole('button', { name: 'Mark resolved' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Only an operator can do that.')
    expect(screen.getByRole('textbox', { name: 'Reason for resolving' })).toHaveValue('Settled by phone')

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('textbox', { name: 'Reason for resolving' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
