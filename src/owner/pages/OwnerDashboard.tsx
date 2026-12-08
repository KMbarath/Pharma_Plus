import { useEffect, useState } from 'react'
import { lazy, Suspense } from 'react'
import ArrowUpRight from 'lucide-react/icons/arrow-up-right'
import BadgeAlert from 'lucide-react/icons/badge-alert'
import ClipboardList from 'lucide-react/icons/clipboard-list'
import PackagePlus from 'lucide-react/icons/package-plus'
import Pill from 'lucide-react/icons/pill'
import ShoppingBag from 'lucide-react/icons/shopping-bag'
import { OwnerButton, OwnerCard, OwnerEmptyState, OwnerErrorState, OwnerLoadingState, OwnerPageHeader } from '../components/OwnerUi'
import type { OwnerApiFetcher, OwnerDashboardAlerts, OwnerDashboardData, OwnerDashboardRange } from '../contracts'
import { formatOwnerCurrency, formatOwnerDate, formatOwnerDateTime } from '../format'

const OwnerSalesChart = lazy(() => import('../../OwnerSalesChart'))

type DashboardSession = {
  token: string
  pharmacyName: string
}

type AlertEntry = {
  key: string
  label: string
  description: string
}

async function readOwnerJson<T>(response: Response, fallback: string): Promise<T> {
  const result = await response.json() as T & { error?: string }
  if (!response.ok) throw new Error(result.error || fallback)
  return result
}

function dashboardAlerts(alerts: OwnerDashboardAlerts): AlertEntry[] {
  return [
    ...alerts.outOfStock.map((item) => ({
      key: `out-${item.medicineId}`,
      label: `${item.name} is out of stock`,
      description: 'No sellable units available',
    })),
    ...alerts.lowStock.map((item) => ({
      key: `low-${item.medicineId}`,
      label: `${item.name} is running low`,
      description: `${item.sellableStock} sellable units · reorder at ${item.reorderLevel}`,
    })),
    ...alerts.expiringBatches.map((item) => ({
      key: `expiry-${item.batchId}`,
      label: `${item.medicineName} batch ${item.batchNumber}`,
      description: `Expires ${formatOwnerDate(item.expiryDate)}`,
    })),
    ...(alerts.unsellableBatches ?? []).map((item) => ({
      key: `blocked-${item.batchId}`,
      label: `${item.medicineName} stock is unavailable`,
      description: item.isExpired ? 'Expired batch' : item.reason === 'blocked' ? 'Blocked batch' : 'Inactive medicine',
    })),
  ]
}

function DashboardActivity({
  dashboard,
  onOpenOrders,
  onOpenInventory,
}: {
  dashboard: OwnerDashboardData
  onOpenOrders: () => void
  onOpenInventory: () => void
}) {
  const activities = [
    ...dashboard.recentOrderEvents.map((event) => ({
      key: `order-${event.id}`,
      type: 'Order',
      description: `${event.orderNumber} · ${event.status.replaceAll('_', ' ')}`,
      date: event.createdAt,
      onClick: onOpenOrders,
    })),
    ...dashboard.recentStockMovements.map((movement) => ({
      key: `stock-${movement.id}`,
      type: 'Inventory',
      description: `${movement.medicineName} · ${movement.quantityChange > 0 ? '+' : ''}${movement.quantityChange}`,
      date: movement.createdAt,
      onClick: onOpenInventory,
    })),
  ].sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime()).slice(0, 5)

  return (
    <OwnerCard title="Recent activity" className="owner-dashboard-activity">
      {activities.length === 0 ? (
        <OwnerEmptyState>No recent order or stock activity.</OwnerEmptyState>
      ) : (
        <ul className="owner-activity-list">
          {activities.map((activity) => (
            <li key={activity.key}>
              <button type="button" onClick={activity.onClick}>
                <span className="owner-activity-kind">{activity.type}</span>
                <span className="owner-activity-description">{activity.description}</span>
                <time dateTime={activity.date}>{formatOwnerDateTime(activity.date)}</time>
                <ArrowUpRight aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </OwnerCard>
  )
}

export function OwnerDashboard({
  session,
  fetchOwnerApi,
  onOpenInventory,
  onOpenAddMedicine,
  onOpenOrders,
  onOpenFinance,
  onOpenAlerts,
  onOpenVerification,
  onOpenApplicationStatus,
  onOpenPos,
  onOpenPurchases,
}: {
  session: DashboardSession
  fetchOwnerApi: OwnerApiFetcher
  onOpenInventory: (filter?: string) => void
  onOpenAddMedicine: () => void
  onOpenOrders: (filter?: string) => void
  onOpenFinance: () => void
  onOpenAlerts: () => void
  onOpenVerification: () => void
  onOpenApplicationStatus: () => void
  onOpenPos: () => void
  onOpenPurchases: () => void
}) {
  const [range, setRange] = useState<OwnerDashboardRange>('week')
  const [dashboard, setDashboard] = useState<OwnerDashboardData | null>(null)
  const [alerts, setAlerts] = useState<OwnerDashboardAlerts | null>(null)
  const [dashboardLoading, setDashboardLoading] = useState(true)
  const [alertsLoading, setAlertsLoading] = useState(true)
  const [dashboardError, setDashboardError] = useState('')
  const [alertsError, setAlertsError] = useState('')

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    // oxlint-disable-next-line react/set-state-in-effect
    setDashboardLoading(true)
    setDashboardError('')

    void fetchOwnerApi(`/api/owner/dashboard?range=${range}`, session.token, { signal: controller.signal })
      .then((response) => readOwnerJson<OwnerDashboardData>(response, 'Could not load your dashboard.'))
      .then((result) => {
        if (!cancelled) setDashboard(result)
      })
      .catch((error: unknown) => {
        if (!cancelled) setDashboardError(error instanceof Error ? error.message : 'Could not load your dashboard.')
      })
      .finally(() => {
        if (!cancelled) setDashboardLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [fetchOwnerApi, range, session.token])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    // oxlint-disable-next-line react/set-state-in-effect
    setAlertsLoading(true)
    setAlertsError('')

    void fetchOwnerApi('/api/owner/alerts', session.token, { signal: controller.signal })
      .then((response) => readOwnerJson<OwnerDashboardAlerts>(response, 'Could not load inventory alerts.'))
      .then((result) => {
        if (!cancelled) setAlerts(result)
      })
      .catch((error: unknown) => {
        if (!cancelled) setAlertsError(error instanceof Error ? error.message : 'Could not load inventory alerts.')
      })
      .finally(() => {
        if (!cancelled) setAlertsLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [fetchOwnerApi, session.token])

  const alertCount = alerts
    ? alerts.lowStock.length + alerts.outOfStock.length + alerts.expiringBatches.length + (alerts.unsellableBatches?.length ?? 0)
    : null
  const approvalStatus = dashboard?.pharmacyApprovalStatus
  const attentionItems = alerts ? dashboardAlerts(alerts).slice(0, 4) : []

  return (
    <section className="owner-dashboard" aria-labelledby="owner-dashboard-title">
      <OwnerPageHeader
        id="owner-dashboard-title"
        title="Overview"
      />

      {approvalStatus && approvalStatus !== 'approved' && (
        <section className={`owner-approval-notice ${approvalStatus}`} role="status">
          <div>
            <strong>
              {approvalStatus === 'pending'
                ? 'Pharmacy application under review'
                : approvalStatus === 'rejected'
                  ? 'Pharmacy application needs attention'
                  : 'Pharmacy approval is not active'}
            </strong>
            <p>
              {approvalStatus === 'pending'
                ? 'The public listing remains unavailable until approval.'
                : 'Review your verification details and application status.'}
            </p>
          </div>
          <OwnerButton
            variant="secondary"
            onClick={approvalStatus === 'pending' ? onOpenApplicationStatus : onOpenVerification}
          >
            {approvalStatus === 'pending' ? 'View status' : 'Review'}
          </OwnerButton>
        </section>
      )}

      <section className="owner-kpi-grid" aria-label="Pharmacy performance summary">
        <button type="button" className="owner-kpi-card" onClick={onOpenFinance}>
          <span>Gross sales today</span>
          <strong>{dashboardLoading || !dashboard ? '—' : formatOwnerCurrency(dashboard.kpis.todayGrossSales)}</strong>
          <small>Gross order value</small>
        </button>
        <button type="button" className="owner-kpi-card" onClick={() => onOpenOrders('status=pending')}>
          <span>Pending online orders</span>
          <strong>{dashboardLoading || !dashboard ? '—' : dashboard.kpis.pendingOnlineOrders.toLocaleString('en-IN')}</strong>
          <small>Awaiting owner action</small>
        </button>
        <button type="button" className="owner-kpi-card" onClick={() => onOpenInventory()}>
          <span>Active medicines</span>
          <strong>{dashboardLoading || !dashboard ? '—' : dashboard.kpis.activeMedicines.toLocaleString('en-IN')}</strong>
          <small>Current pharmacy listings</small>
        </button>
        <button type="button" className="owner-kpi-card" onClick={onOpenAlerts}>
          <span>Stock alerts</span>
          <strong>{alertsLoading || alertCount === null ? '—' : alertCount.toLocaleString('en-IN')}</strong>
          <small>Low, expiring and unavailable</small>
        </button>
      </section>

      {dashboardError && <OwnerErrorState>{dashboardError}</OwnerErrorState>}

      <div className="owner-dashboard-grid">
        <OwnerCard
          title="Sales"
          className="owner-dashboard-sales"
          actions={(
            <label className="owner-range-control">
              <span>Period</span>
              <select value={range} onChange={(event) => setRange(event.target.value as OwnerDashboardRange)}>
                <option value="today">Today</option>
                <option value="week">This week</option>
                <option value="month">This month</option>
              </select>
            </label>
          )}
        >
          {dashboardLoading && <OwnerLoadingState>Loading sales data…</OwnerLoadingState>}
          {!dashboardLoading && dashboard && (
            <>
              <div className="owner-dashboard-chart" role="img" aria-label={`${range} gross sales and collected payments`}>
                <Suspense fallback={<OwnerLoadingState>Loading chart…</OwnerLoadingState>}>
                  <OwnerSalesChart data={dashboard.sales} range={range} />
                </Suspense>
              </div>
              <div className="owner-chart-legend">
                <span><i className="gross" />Gross order value</span>
                <span><i className="collected" />Collected payments</span>
              </div>
            </>
          )}
          {!dashboardLoading && !dashboard && !dashboardError && <OwnerEmptyState>Sales data is unavailable.</OwnerEmptyState>}
          <button type="button" className="owner-inline-link" onClick={onOpenFinance}>Open finance <ArrowUpRight aria-hidden="true" /></button>
        </OwnerCard>

        <OwnerCard title="Needs attention" className="owner-dashboard-attention">
          {alertsLoading && <OwnerLoadingState>Loading inventory alerts…</OwnerLoadingState>}
          {alertsError && <OwnerErrorState>{alertsError}</OwnerErrorState>}
          {!alertsLoading && !alertsError && attentionItems.length === 0 && <OwnerEmptyState>No current inventory alerts.</OwnerEmptyState>}
          {attentionItems.length > 0 && (
            <ul className="owner-attention-list">
              {attentionItems.map((item) => (
                <li key={item.key}>
                  <BadgeAlert aria-hidden="true" />
                  <span><strong>{item.label}</strong><small>{item.description}</small></span>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="owner-inline-link" onClick={onOpenAlerts}>Review alerts <ArrowUpRight aria-hidden="true" /></button>
        </OwnerCard>

        {dashboard && (
          <DashboardActivity
            dashboard={dashboard}
            onOpenOrders={() => onOpenOrders()}
            onOpenInventory={() => onOpenInventory()}
          />
        )}

        <OwnerCard title="Quick actions" className="owner-dashboard-actions">
          <div className="owner-quick-actions">
            <OwnerButton onClick={onOpenPos}><ShoppingBag aria-hidden="true" />New POS bill</OwnerButton>
            <OwnerButton variant="secondary" onClick={onOpenAddMedicine}><Pill aria-hidden="true" />Add medicine</OwnerButton>
            <OwnerButton variant="secondary" onClick={() => onOpenOrders()}><ClipboardList aria-hidden="true" />View orders</OwnerButton>
            <OwnerButton variant="secondary" onClick={onOpenPurchases}><PackagePlus aria-hidden="true" />Create purchase</OwnerButton>
          </div>
        </OwnerCard>
      </div>
    </section>
  )
}
