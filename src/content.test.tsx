import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContentProvider } from './content'
import { bundledContentModel } from './content-bundled'
import { useContent } from './content-context'
import { contentModelSchema, type Translate } from './content-schema'
import { testModel } from './test/renderWithContent'

function ContentProbe({ onTranslate }: { onTranslate?: (translate: Translate) => void }) {
  const { t } = useContent()
  onTranslate?.(t)
  return <p>{t('app.localProcessing')}</p>
}

function renderProvider(modelUrl = '/paybridge-model.json', appId = 'paybridge') {
  return render(
    <ContentProvider appId={appId} modelUrl={modelUrl}>
      <ContentProbe />
    </ContentProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.querySelector('meta[name="description"]')?.remove()
})

describe('content provider', () => {
  it('fetches without caching, updates document metadata, and interpolates model copy', async () => {
    const meta = document.createElement('meta')
    meta.name = 'description'
    document.head.append(meta)

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(testModel), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    let translate: Translate = () => ''

    render(
      <ContentProvider appId="paybridge" modelUrl="/paybridge-model.json">
        <ContentProbe
          onTranslate={(value) => {
            translate = value
          }}
        />
      </ContentProvider>,
    )

    expect(await screen.findByText('Local processing')).toBeVisible()
    expect(fetchMock).toHaveBeenCalledWith('/paybridge-model.json', {
      cache: 'no-store',
      signal: expect.any(AbortSignal),
    })
    expect(document.documentElement.lang).toBe('en-US')
    expect(document.title).toBe('PayBridge | Payment operations')
    expect(meta.content).toContain('Synthetic payment')
    expect(translate('app.welcome', { role: 'merchant' })).toBe('Welcome to the merchant workspace.')
    expect(() => translate('unknown.message')).toThrow('CONTENT_KEY_MISSING:unknown.message')
    expect(() => translate('app.welcome')).toThrow('CONTENT_VALUE_MISSING:role')
  })

  it('fails closed when neither the server copy nor the bundled copy belongs to this application', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(testModel), { status: 200 })),
    )

    renderProvider('/model.json', 'another-app')

    expect(await screen.findByRole('alert')).toHaveAttribute('aria-busy', 'false')
    expect(screen.queryByText('Local processing')).not.toBeInTheDocument()
  })

  it('fails closed when the bundled copy itself is invalid', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('network down')))

    render(
      <ContentProvider appId="paybridge" bundledModel={{ version: 2 }} modelUrl="/model.json">
        <ContentProbe />
      </ContentProvider>,
    )

    expect(await screen.findByRole('alert')).toHaveAttribute('aria-busy', 'false')
    expect(screen.queryByText('Local processing')).not.toBeInTheDocument()
  })

  it.each([
    ['non-success response', 503, testModel],
    ['invalid schema', 200, { ...testModel, version: 2 }],
    ['wrong application', 200, { ...testModel, appId: 'another-app' }],
    [
      'missing title',
      200,
      {
        ...testModel,
        messages: Object.fromEntries(Object.entries(testModel.messages).filter(([key]) => key !== 'meta.title')),
      },
    ],
    [
      'missing description',
      200,
      {
        ...testModel,
        messages: Object.fromEntries(Object.entries(testModel.messages).filter(([key]) => key !== 'meta.description')),
      },
    ],
  ])('renders from the bundled copy with a banner for a %s model response', async (_label, status, model) => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(model), { status })))

    renderProvider('/model.json')

    expect(await screen.findByText('Local processing')).toBeVisible()
    const banner = screen.getByRole('status')
    expect(banner).toHaveAttribute('aria-live', 'polite')
    expect(banner).toHaveTextContent(testModel.messages['content.fallback.message'] as string)
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(document.title).toBe('PayBridge | Payment operations')
  })

  it('renders from the bundled copy with a banner when the response is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(new Response('<html>gateway error</html>', { status: 200 })),
    )

    renderProvider()

    expect(await screen.findByText('Local processing')).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent(testModel.messages['content.fallback.message'] as string)
  })

  it('renders from the bundled copy with a banner when the network request fails', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')))

    renderProvider()

    expect(await screen.findByText('Local processing')).toBeVisible()
    expect(screen.getByRole('status')).toHaveTextContent(testModel.messages['content.fallback.message'] as string)
  })

  it('removes the banner once Retry loads the server copy, still fetching without caching', async () => {
    const user = userEvent.setup()
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(new Response(JSON.stringify(testModel), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    renderProvider()
    await user.click(await screen.findByRole('button', { name: 'Retry' }))

    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
    expect(screen.getByText('Local processing')).toBeVisible()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenLastCalledWith('/paybridge-model.json', {
      cache: 'no-store',
      signal: expect.any(AbortSignal),
    })
  })

  it('keeps the banner and the bundled copy when Retry fails again, and disables Retry while it runs', async () => {
    const user = userEvent.setup()
    let settle: (response: Response) => void = () => undefined
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            settle = resolve
          }),
      )
    vi.stubGlobal('fetch', fetchMock)

    renderProvider()
    await user.click(await screen.findByRole('button', { name: 'Retry' }))
    expect(screen.getByRole('button', { name: 'Retry' })).toBeDisabled()
    settle(new Response('nope', { status: 500 }))

    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled())
    expect(screen.getByRole('status')).toBeVisible()
    expect(screen.getByText('Local processing')).toBeVisible()
  })

  it('ships a bundled copy that passes the same schema and carries the banner copy', () => {
    const parsed = contentModelSchema.safeParse(bundledContentModel)

    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data.appId).toBe('paybridge')
    expect(parsed.success && parsed.data.messages['content.fallback.message']).toBeTruthy()
    expect(parsed.success && parsed.data.messages['content.fallback.retry']).toBe('Retry')
  })

  it('stays in loading state while the model is pending and aborts a replaced provider', async () => {
    let signal: AbortSignal | undefined
    const fetchMock = vi.fn<typeof fetch>().mockImplementation((_input, init) => {
      signal = init?.signal ?? undefined
      return new Promise<Response>(() => undefined)
    })
    vi.stubGlobal('fetch', fetchMock)

    const view = renderProvider()
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true')
    view.unmount()

    expect(signal?.aborted).toBe(true)
  })

  it('does not render a content context outside its provider', () => {
    function MissingProviderProbe() {
      return <p>{useContent().t('app.localProcessing')}</p>
    }

    expect(() => render(<MissingProviderProbe />)).toThrow('CONTENT_PROVIDER_MISSING')
  })
})
