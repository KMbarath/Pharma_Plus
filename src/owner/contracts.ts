import type { OwnerSalesPoint } from '../OwnerSalesChart'

export type OwnerDashboardRange = 'today' | 'week' | 'month'

export type OwnerDashboardData = {
  kpis: {
    activeMedicines: number
    sellableUnits: number
    lowStock: number
    outOfStock: number
    pendingOrders: number
    todayOnlineOrders: number
    pendingOnlineOrders: number
    todayGrossSales: number
    batches7Days: number
    units7Days: number
    batches30Days: number
    units30Days: number
    batches90Days: number
    units90Days: number
    purchaseCostAtRisk7Days: number
    purchaseCostAtRisk30Days: number
    purchaseCostAtRisk90Days: number
  }
  pharmacyApprovalStatus: 'pending' | 'approved' | 'rejected' | 'revoked'
  sales: OwnerSalesPoint[]
  recentStockMovements: Array<{
    id: number
    type: string
    quantityChange: number
    note: string | null
    createdAt: string
    medicineId: number
    medicineName: string
  }>
  recentOrderEvents: Array<{
    id: number
    orderId: number
    orderNumber: string
    status: string
    actorName: string
    createdAt: string
    note: string | null
  }>
}

export type OwnerDashboardAlerts = {
  lowStock: Array<{ medicineId: number; name: string; reorderLevel: number; sellableStock: number }>
  outOfStock: Array<{ medicineId: number; name: string; reorderLevel: number; sellableStock: number }>
  expiringBatches: Array<{
    medicineId: number
    medicineName: string
    batchId: number
    batchNumber: string
    expiryDate: string
    daysUntilExpiry: number
    sellableQuantity: number
    purchasePrice: number
    purchaseCostAtRisk: number
  }>
  unsellableBatches?: Array<{
    medicineId: number
    medicineName: string
    batchId: number
    batchNumber: string
    expiryDate: string | null
    isExpired: boolean
    reason: 'expired' | 'blocked' | 'inactive'
    unsellableQuantity: number
    condition?: 'damaged' | 'quarantined' | 'unclassified'
  }>
}

export type OwnerApiFetcher = (
  path: string,
  token: string,
  init?: RequestInit,
) => Promise<Response>

export type OwnerNavigationGroup = 'primary' | 'business' | 'clinical' | 'administration'

export type OwnerNavigationItem = {
  label: string
  section: string
  icon: import('lucide-react').LucideIcon
  group: OwnerNavigationGroup
}
