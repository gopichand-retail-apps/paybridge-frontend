import { ClipboardList, FileCheck2, Webhook } from 'lucide-react'
import type { PaymentIntent, PaymentStatus } from '../api'
import { AuditEventsTable, ReconciliationTable, WebhookEventsTable } from '../components/OperationsTables'
import type { WorkspaceData, WorkspacePage } from '../workspace'
import { OperationsPage } from './OperationsPage'
import { OverviewPage } from './OverviewPage'
import { PaymentsPage } from './PaymentsPage'

interface WorkspaceRoutesProps {
  page: WorkspacePage
  canCreateIntent: boolean
  workspace: WorkspaceData
  search: string
  statusFilter: PaymentStatus | 'ALL'
  onCreateIntent: () => void
  onOpenPayment: (payment: PaymentIntent) => void
  onShowPayments: () => void
  onSearchChange: (value: string) => void
  onStatusChange: (value: PaymentStatus | 'ALL') => void
}

export function WorkspaceRoutes({
  page,
  canCreateIntent,
  workspace,
  search,
  statusFilter,
  onCreateIntent,
  onOpenPayment,
  onShowPayments,
  onSearchChange,
  onStatusChange,
}: WorkspaceRoutesProps) {
  switch (page) {
    case 'overview':
      return (
        <OverviewPage
          canCreateIntent={canCreateIntent}
          data={workspace}
          onCreateIntent={onCreateIntent}
          onOpenPayment={onOpenPayment}
          onShowAll={onShowPayments}
        />
      )
    case 'payments':
      return (
        <PaymentsPage
          canCreateIntent={canCreateIntent}
          payments={workspace.payments}
          search={search}
          statusFilter={statusFilter}
          onCreateIntent={onCreateIntent}
          onOpenPayment={onOpenPayment}
          onSearchChange={onSearchChange}
          onStatusChange={onStatusChange}
        />
      )
    case 'webhooks':
      return (
        <OperationsPage
          descriptionKey="page.webhooks.description"
          eyebrowKey="page.webhooks.eyebrow"
          icon={Webhook}
          titleKey="page.webhooks.title"
        >
          <WebhookEventsTable events={workspace.webhooks} />
        </OperationsPage>
      )
    case 'reconciliation':
      return (
        <OperationsPage
          descriptionKey="page.reconciliation.description"
          eyebrowKey="page.reconciliation.eyebrow"
          icon={FileCheck2}
          titleKey="page.reconciliation.title"
        >
          <ReconciliationTable rows={workspace.reconciliations} />
        </OperationsPage>
      )
    case 'audit':
      return (
        <OperationsPage
          descriptionKey="page.audit.description"
          eyebrowKey="page.audit.eyebrow"
          icon={ClipboardList}
          titleKey="page.audit.title"
        >
          <AuditEventsTable events={workspace.auditEvents} />
        </OperationsPage>
      )
  }
}
