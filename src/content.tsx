import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { bundledContentModel } from './content-bundled'
import { ContentContext } from './content-context'
import type { ContentContextValue } from './content-context'
import { contentModelSchema, type ContentModel } from './content-schema'

type ContentProviderProps = {
  appId: string
  modelUrl: string
  /** The last-known-valid copy shipped with the build. Overridable so tests can exercise an invalid one. */
  bundledModel?: unknown
  children: ReactNode
}

/** The one validation both the served and the bundled copy go through. Throws when the copy is unusable. */
function validate(payload: unknown, appId: string): ContentModel {
  const parsed = contentModelSchema.safeParse(payload)
  if (!parsed.success || parsed.data.appId !== appId) throw new Error('CONTENT_MODEL_INVALID')
  if (!parsed.data.messages['meta.title'] || !parsed.data.messages['meta.description']) {
    throw new Error('CONTENT_MODEL_METADATA_MISSING')
  }
  return parsed.data
}

function applyMetadata(contentModel: ContentModel) {
  document.documentElement.lang = contentModel.locale
  document.title = contentModel.messages['meta.title']
  const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')
  if (description) description.content = contentModel.messages['meta.description']
}

export function ContentProvider({
  appId,
  modelUrl,
  bundledModel = bundledContentModel,
  children,
}: ContentProviderProps) {
  const [model, setModel] = useState<ContentModel | null>(null)
  const [usingBundled, setUsingBundled] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [retrying, setRetrying] = useState(false)
  const shown = useRef(false)
  const bundled = useRef(bundledModel)

  useEffect(() => {
    const controller = new AbortController()
    void fetch(modelUrl, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('CONTENT_MODEL_REQUEST_FAILED')
        return validate(await response.json(), appId)
      })
      .then((contentModel) => {
        applyMetadata(contentModel)
        shown.current = true
        setModel(contentModel)
        setUsingBundled(false)
        setLoadFailed(false)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        // The served copy is unusable. Keep whatever is already shown; on first load fall back to the bundled copy.
        if (shown.current) return
        try {
          const fallback = validate(bundled.current, appId)
          applyMetadata(fallback)
          shown.current = true
          setModel(fallback)
          setUsingBundled(true)
        } catch {
          setLoadFailed(true)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRetrying(false)
      })
    return () => controller.abort()
  }, [appId, modelUrl, attempt])

  const retry = useCallback(() => {
    setRetrying(true)
    setAttempt((count) => count + 1)
  }, [])

  const value = useMemo<ContentContextValue | null>(() => {
    if (!model) return null
    return {
      model,
      t: (key, values = {}) => {
        const template = model.messages[key]
        if (template === undefined) throw new Error(`CONTENT_KEY_MISSING:${key}`)
        return template.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (_match, name: string) => {
          const replacement = values[name]
          if (replacement === undefined) throw new Error(`CONTENT_VALUE_MISSING:${name}`)
          return String(replacement)
        })
      },
    }
  }, [model])

  if (!model || !value) {
    return (
      <main className="boot-screen" role={loadFailed ? 'alert' : 'status'} aria-busy={!loadFailed}>
        {!loadFailed && <span className="brand-mark" aria-hidden="true" />}
      </main>
    )
  }

  return (
    <ContentContext.Provider value={value}>
      {usingBundled && (
        <div aria-live="polite" className="content-fallback-banner" role="status">
          <p>{value.t('content.fallback.message')}</p>
          <button className="secondary-button" disabled={retrying} onClick={retry} type="button">
            {value.t('content.fallback.retry')}
          </button>
        </div>
      )}
      {children}
    </ContentContext.Provider>
  )
}
