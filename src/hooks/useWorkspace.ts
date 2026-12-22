import { useDeferredValue, useEffect, useState } from 'react'
import { api, ApiError, type PaymentIntent, type PaymentStatus, type SessionUser, type WorkspaceProfile } from '../api'
import { IS_MOCK } from '../config'
import { useContent } from '../content-context'
import { loadWorkspaceProfiles } from '../profile-source'
import { errorMessage, fetchWorkspaceData, type Toast, type WorkspaceData, type WorkspacePage } from '../workspace'

/**
 * The signed-in workspace: session, the loaded data, the selected payment and page, and everything that keeps them in
 * step with the server (first load, going online again, search and status filters, sign-in and sign-out).
 */
export function useWorkspace({ onSignedOut }: { onSignedOut: () => void }) {
  const { model, t } = useContent()
  const isMock = IS_MOCK
  const [accounts, setAccounts] = useState<WorkspaceProfile[]>([])
  const [user, setUser] = useState<SessionUser | null>(null)
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null)
  const [page, setPage] = useState<WorkspacePage>('overview')
  const [selectedPayment, setSelectedPayment] = useState<PaymentIntent | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'ALL'>('ALL')
  const [isBooting, setIsBooting] = useState(true)
  const [offline, setOffline] = useState(() => !navigator.onLine)
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [pageError, setPageError] = useState('')
  const [staleRefundId, setStaleRefundId] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const deferredSearch = useDeferredValue(search.trim())

  useEffect(() => {
    let active = true

    async function bootstrap() {
      try {
        await api.csrf()
        try {
          const session = await api.currentUser()
          if (!active) return
          setUser(session.user)
          setWorkspace(await fetchWorkspaceData())
        } catch (cause) {
          if (!(cause instanceof ApiError) || cause.status !== 401) throw cause
          const profiles = await loadWorkspaceProfiles()
          if (active) setAccounts(profiles)
        }
      } catch (cause) {
        if (active) setPageError(errorMessage(cause, model, t))
      } finally {
        if (active) setIsBooting(false)
      }
    }

    void bootstrap()
    return () => {
      active = false
    }
  }, [isMock, model, t])

  useEffect(() => {
    let active = true
    const handleOffline = () => setOffline(true)
    const handleOnline = () => {
      setOffline(false)
      if (!user) return
      setIsRefreshing(true)
      void fetchWorkspaceData()
        .then((data) => {
          if (!active) return
          setWorkspace(data)
          setSelectedPayment((current) =>
            current ? (data.payments.find((payment) => payment.id === current.id) ?? null) : null,
          )
          setStaleRefundId(null)
          setPageError('')
        })
        .catch((cause: unknown) => {
          if (active) setPageError(errorMessage(cause, model, t))
        })
        .finally(() => {
          if (active) setIsRefreshing(false)
        })
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      active = false
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [model, t, user])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!user || page !== 'payments') return
    let active = true
    void api
      .payments({
        q: deferredSearch,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        limit: 100,
      })
      .then((response) => {
        if (active) {
          setWorkspace((current) => (current ? { ...current, payments: response.paymentIntents } : current))
        }
      })
      .catch((cause: unknown) => {
        if (active) setPageError(errorMessage(cause, model, t))
      })

    return () => {
      active = false
    }
  }, [deferredSearch, model, page, statusFilter, t, user])

  async function refreshWorkspace(): Promise<WorkspaceData> {
    const next = await fetchWorkspaceData()
    setWorkspace(next)
    setStaleRefundId(null)
    setPageError('')
    return next
  }

  async function handleLogin(accountId: string): Promise<void> {
    setIsLoggingIn(true)
    setPageError('')
    try {
      const session = await api.login(accountId)
      const data = await fetchWorkspaceData()
      setUser(session.user)
      setWorkspace(data)
      setPage('overview')
      setToast({
        message: t('app.welcome', {
          role: t(`role.${session.user.role}`).toLowerCase(),
        }),
        kind: 'success',
      })
    } catch (cause) {
      setPageError(errorMessage(cause, model, t))
    } finally {
      setIsLoggingIn(false)
    }
  }

  async function handleLogout(): Promise<void> {
    try {
      await api.logout()
      onSignedOut()
      setStaleRefundId(null)
      setPageError('')
      await api.csrf()
      setAccounts(await loadWorkspaceProfiles())
      setUser(null)
      setWorkspace(null)
      setSelectedPayment(null)
      setPage('overview')
      setToast(null)
    } catch (cause) {
      setToast({ message: errorMessage(cause, model, t), kind: 'error' })
    }
  }

  async function handleRefresh(): Promise<void> {
    setIsRefreshing(true)
    try {
      const data = await refreshWorkspace()
      if (selectedPayment) {
        setSelectedPayment(data.payments.find((payment) => payment.id === selectedPayment.id) ?? null)
      }
      setToast({ message: t('app.refreshed'), kind: 'success' })
    } catch (cause) {
      setPageError(errorMessage(cause, model, t))
    } finally {
      setIsRefreshing(false)
    }
  }

  return {
    accounts,
    user,
    workspace,
    page,
    setPage,
    selectedPayment,
    setSelectedPayment,
    staleRefundId,
    setStaleRefundId,
    applyRefund(payment: PaymentIntent) {
      setSelectedPayment((current) => (current?.id === payment.id ? payment : current))
      setWorkspace(
        (current) =>
          current && { ...current, payments: current.payments.map((row) => (row.id === payment.id ? payment : row)) },
      )
    },
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    isBooting,
    offline,
    isLoggingIn,
    isRefreshing,
    pageError,
    setPageError,
    toast,
    setToast,
    refreshWorkspace,
    handleLogin,
    handleLogout,
    handleRefresh,
  }
}
