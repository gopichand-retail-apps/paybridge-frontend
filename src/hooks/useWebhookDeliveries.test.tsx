import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, type WebhookDelivery } from '../api'
import { useWebhookDeliveries } from './useWebhookDeliveries'

afterEach(() => {
  vi.restoreAllMocks()
})

function delivery(eventId: string, status: WebhookDelivery['status'] = 'PENDING'): WebhookDelivery {
  return {
    eventId,
    eventType: 'PAYMENT_CAPTURED',
    amountMinor: 12500,
    status,
    occurredAt: '2026-12-01T09:00:00Z',
    attemptCount: 0,
    nextAttemptAt: null,
    lastErrorCode: null,
    deliveredAt: null,
    resolvedBy: null,
    resolutionNote: null,
    resolvedAt: null,
    attempts: [],
  }
}

describe('useWebhookDeliveries', () => {
  it('loads the deliveries of an enabled payment', async () => {
    const spy = vi.spyOn(api, 'webhookDeliveries').mockResolvedValue({ webhookDeliveries: [delivery('event-1')] })

    const { result } = renderHook(() => useWebhookDeliveries('intent-1', 0, true))

    expect(result.current.state).toEqual({ status: 'loading' })
    await waitFor(() => expect(result.current.state.status).toBe('ready'))
    expect(spy).toHaveBeenCalledWith('intent-1')
  })

  it('does not call the API when there is nothing to show', () => {
    const spy = vi.spyOn(api, 'webhookDeliveries').mockResolvedValue({ webhookDeliveries: [] })

    renderHook(() => useWebhookDeliveries('intent-1', 0, false))
    renderHook(() => useWebhookDeliveries(null, 0, true))

    expect(spy).not.toHaveBeenCalled()
  })

  it('reports a failure and recovers on reload', async () => {
    const spy = vi
      .spyOn(api, 'webhookDeliveries')
      .mockRejectedValueOnce(new ApiError('Unavailable', 503, 'REQUEST_FAILED', ''))
      .mockResolvedValueOnce({ webhookDeliveries: [] })

    const { result } = renderHook(() => useWebhookDeliveries('intent-1', 0, true))
    await waitFor(() => expect(result.current.state).toEqual({ status: 'error' }))

    act(() => result.current.reload())

    expect(result.current.state).toEqual({ status: 'loading' })
    await waitFor(() => expect(result.current.state.status).toBe('ready'))
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('keeps showing the last list while the same payment refreshes, and never shows another payment', async () => {
    const spy = vi.spyOn(api, 'webhookDeliveries').mockImplementation(async (id: string) => ({
      webhookDeliveries: [delivery(`event-of-${id}`)],
    }))
    const { result, rerender } = renderHook(({ id, count }) => useWebhookDeliveries(id, count, true), {
      initialProps: { id: 'intent-1', count: 0 },
    })
    await waitFor(() => expect(result.current.state.status).toBe('ready'))

    rerender({ id: 'intent-1', count: 1 })
    expect(result.current.state).toMatchObject({ status: 'ready', deliveries: [{ eventId: 'event-of-intent-1' }] })
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2))
    rerender({ id: 'intent-2', count: 1 })
    expect(result.current.state).toEqual({ status: 'loading' })
    await waitFor(() => expect(result.current.state.status).toBe('ready'))

    expect(spy).toHaveBeenCalledTimes(3)
    expect(result.current.state).toMatchObject({ deliveries: [{ eventId: 'event-of-intent-2' }] })
  })

  it('redelivers and resolves through the API and reloads the list afterwards', async () => {
    const list = vi.spyOn(api, 'webhookDeliveries').mockResolvedValue({ webhookDeliveries: [delivery('event-1')] })
    const redeliver = vi
      .spyOn(api, 'redeliverWebhook')
      .mockResolvedValue({ delivery: delivery('event-1', 'DELIVERED') })
    const resolve = vi.spyOn(api, 'resolveWebhook').mockResolvedValue({ delivery: delivery('event-1', 'RESOLVED') })
    const { result } = renderHook(() => useWebhookDeliveries('intent-1', 0, true))
    await waitFor(() => expect(result.current.state.status).toBe('ready'))

    await act(async () => {
      await result.current.redeliver('event-1')
    })
    await act(async () => {
      await result.current.resolve('event-1', 'Settled by phone')
    })

    expect(redeliver).toHaveBeenCalledWith('intent-1', 'event-1')
    expect(resolve).toHaveBeenCalledWith('intent-1', 'event-1', 'Settled by phone')
    await waitFor(() => expect(list).toHaveBeenCalledTimes(3))
  })

  it('passes a failed action to the caller and still refreshes the list so a changed event shows its real state', async () => {
    const list = vi.spyOn(api, 'webhookDeliveries').mockResolvedValue({ webhookDeliveries: [delivery('event-1')] })
    vi.spyOn(api, 'redeliverWebhook').mockRejectedValue(new ApiError('x', 409, 'INVALID_WEBHOOK_STATE', ''))
    const { result } = renderHook(() => useWebhookDeliveries('intent-1', 0, true))
    await waitFor(() => expect(result.current.state.status).toBe('ready'))

    await act(async () => {
      await expect(result.current.redeliver('event-1')).rejects.toMatchObject({ code: 'INVALID_WEBHOOK_STATE' })
    })

    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  })

  it('refuses to act when there is no payment selected', async () => {
    const redeliver = vi.spyOn(api, 'redeliverWebhook')
    const { result } = renderHook(() => useWebhookDeliveries(null, 0, false))

    await act(async () => {
      await result.current.redeliver('event-1')
    })

    expect(redeliver).not.toHaveBeenCalled()
  })
})
