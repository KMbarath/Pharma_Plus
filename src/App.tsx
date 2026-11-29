import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import ArrowLeft from 'lucide-react/icons/arrow-left'
import ArrowUpRight from 'lucide-react/icons/arrow-up-right'
import BadgeAlert from 'lucide-react/icons/badge-alert'
import Bell from 'lucide-react/icons/bell'
import BellRing from 'lucide-react/icons/bell-ring'
import Camera from 'lucide-react/icons/camera'
import Check from 'lucide-react/icons/check'
import Heart from 'lucide-react/icons/heart'
import Home from 'lucide-react/icons/home'
import Minus from 'lucide-react/icons/minus'
import Pill from 'lucide-react/icons/pill'
import Plus from 'lucide-react/icons/plus'
import Search from 'lucide-react/icons/search'
import ShoppingBag from 'lucide-react/icons/shopping-bag'
import Star from 'lucide-react/icons/star'
import Truck from 'lucide-react/icons/truck'
import User from 'lucide-react/icons/user'
import X from 'lucide-react/icons/x'
import Users from 'lucide-react/icons/users'
import ClipboardList from 'lucide-react/icons/clipboard-list'
import LogOut from 'lucide-react/icons/log-out'
import LogIn from 'lucide-react/icons/log-in'
import LayoutGrid from 'lucide-react/icons/layout-grid'
import MoreHorizontal from 'lucide-react/icons/more-horizontal'
import PackageCheck from 'lucide-react/icons/package-check'
import MapPin from 'lucide-react/icons/map-pin'
import Phone from 'lucide-react/icons/phone'
import Mail from 'lucide-react/icons/mail'
import MessageCircle from 'lucide-react/icons/message-circle'
import ImagePlus from 'lucide-react/icons/image-plus'
import Send from 'lucide-react/icons/send'
import CalendarDays from 'lucide-react/icons/calendar-days'
import Package from 'lucide-react/icons/package'
import CircleCheck from 'lucide-react/icons/circle-check'
import Pencil from 'lucide-react/icons/pencil'
import Trash2 from 'lucide-react/icons/trash-2'
import type { LucideIcon } from 'lucide-react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { customerText, supportedCustomerLocales, type CustomerLocale } from './i18n'
import type { OwnerSalesPoint } from './OwnerSalesChart'
import './ReferenceDesign.css'

const OwnerSalesChart = lazy(() => import('./OwnerSalesChart'))

type Product = {
  id: number
  pharmacyId: number
  pharmacyName: string
  name: string
  brandName: string | null
  genericName: string | null
  strength: string | null
  dosageForm: string | null
  packQuantity: number | null
  packUnit: string | null
  deliveryFee?: number | null
  pickupAvailable?: boolean
  category: string
  pack: string
  price: number
  stock: number
  originalPrice?: number
  image: string
  imageUrl?: string | null
  rating?: number
  reviewCount?: number
  description: string
  manufacturer?: string | null
  batchNumber?: string | null
  expiryDate?: string | null
  prescriptionRequired?: boolean
  available?: boolean
  availabilityReason?: string | null
  warnings?: string[]
  badge?: string
}

type CartItem = Product & {
  pharmacy_id: number
  quantity: number
}

type InventoryRecord = {
  id: number
  pharmacyId: number
  pharmacyName: string
  name: string
  brandName: string | null
  strength: string | null
  dosageForm: string | null
  packQuantity: number | null
  packUnit: string | null
  deliveryFee?: number | null
  pickupAvailable?: boolean
  category: string
  pack: string
  price: number
  stock: number
  availableQuantity: number
  availableStock?: number
  reorderLevel: number
  expiry: string | null
  sku: string | null
  genericName: string | null
  manufacturer: string | null
  batchNumber: string | null
  gstRate: number
  hsnCode: string | null
  prescriptionRequired: boolean
  description: string | null
  imageUrl: string | null
  available: boolean
  rating?: number
  reviewCount?: number
}

type StockMovement = {
  id: number
  type: string
  quantityChange: number
  note: string | null
  createdAt: string
  actorUserId: number | null
  actorName: string | null
  actorEmail: string | null
  medicineId: number
  medicineName: string
  sku: string | null
}

type InventoryBatch = {
  id: number
  medicineId: number
  batchNumber: string
  supplierName: string | null
  quantityReceived: number
  quantityRemaining: number
  quantityBlocked: number
  sellableQuantity: number
  purchasePrice: number
  expiryDate: string | null
  receivedAt: string
  isExpired: boolean
  isSellable: boolean
}

type InventoryCountLine = {
  batchId: number
  batchNumber: string
  expiryDate: string | null
  isExpired: boolean
  systemQuantity: number
  systemSellableQuantity: number
  countedQuantity: string
  countedSellableQuantity: string
}

type SupplierRecord = {
  id: number
  name: string
  contactName: string | null
  phone: string | null
  email: string | null
  address: string | null
  gstin: string | null
  isActive: boolean
}

type PurchaseOrderLine = {
  id: number
  medicineId: number
  medicineName: string
  orderedQuantity: number
  receivedQuantity: number
  remainingQuantity: number
  quotedUnitCost: number
}

type PurchaseOrderReceipt = {
  id: number
  receiptNumber: string
  supplierInvoiceNumber: string
  supplierInvoiceDate: string
  supplierInvoiceTotal: number
  itemSubtotal: number
  otherCharges: number
  reconciliationVariance: number
  reconciliationStatus: string
  reconciliationNote: string | null
  receivedAt: string
  lines: Array<{
    id: number
    medicineName: string
    batchNumber: string
    quantity: number
    unitCost: number
    expiryDate: string | null
  }>
}

type PurchaseOrderRecord = {
  id: number
  orderNumber: string
  status: string
  approvalStatus: string
  supplierId: number
  supplierName: string
  supplierPhone: string | null
  supplierEmail: string | null
  createdAt: string
  submittedAt: string | null
  approvedAt: string | null
  rejectionReason: string | null
  lines: PurchaseOrderLine[]
  receipts: PurchaseOrderReceipt[]
}

type OwnerFinanceRow = {
  periodStart: string | null
  channel: 'ONLINE' | 'POS'
  orderCount: number
  paidOrderCount: number
  pendingOrderCount: number
  failedOrderCount: number
  refundedOrderCount: number
  paidMerchandiseRevenue: number
  paidDiscounts: number
  paidTax: number
  paidDeliveryFees: number
  pendingAmount: number
  failedAmount: number
  refundedAmount: number
  cogs: number | null
  grossProfit: number | null
  grossMarginPercent: number | null
}

type OwnerFinanceTotals = Omit<OwnerFinanceRow, 'periodStart' | 'channel'>

type OwnerInvoice = {
  id: number
  orderId: number
  orderNumber: string
  channel: 'ONLINE' | 'POS'
  paymentStatus: string
  invoiceNumber: string
  currency: string
  subtotal: number
  discountAmount: number
  discountCode: string | null
  taxAmount: number
  deliveryFee: number
  total: number
  issuedAt: string
  customerName: string | null
}

type OwnerInvoiceDetails = OwnerInvoice & {
  taxBreakdown: Array<{ rate: number; taxableAmount: number; taxAmount: number }>
  items: Array<{
    medicineId: number | null
    name: string
    sku: string | null
    hsnCode: string | null
    quantity: number
    quantityUnit: string
    packQuantity: number | null
    packUnit: string | null
    baseUnitQuantity: number | null
    unitPrice: number
    discountAmount: number
    taxableAmount: number
    gstRate: number
    taxAmount: number
    lineTotal: number
  }>
  pharmacy: Record<string, string | null>
  customer: Record<string, string | null>
}

type OwnerDiscount = {
  id: number
  code: string
  campaignName: string | null
  description: string | null
  discountType: 'percentage' | 'fixed'
  discountValue: number
  minimumOrder: number
  startsAt: string | null
  expiresAt: string | null
  isActive: boolean
  createdAt: string
}

type StockMovementSummary = StockMovement & {
  changeCount: number
}

function summarizeRecentStockMovements(movements: StockMovement[]): StockMovementSummary[] {
  const summaries: StockMovementSummary[] = []
  const adjustmentGroups = new Map<string, StockMovementSummary>()

  for (const movement of movements) {
    if (movement.type !== 'adjustment') {
      summaries.push({ ...movement, changeCount: 1 })
      continue
    }

    const timestamp = Date.parse(movement.createdAt)
    const key = `${movement.medicineId}:${movement.type}:${movement.note ?? ''}:${movement.actorUserId ?? 'unknown'}`
    const existing = adjustmentGroups.get(key)
    const previousTimestamp = existing ? Date.parse(existing.createdAt) : Number.NaN
    if (
      existing &&
      Number.isFinite(timestamp) &&
      Number.isFinite(previousTimestamp) &&
      previousTimestamp >= timestamp &&
      previousTimestamp - timestamp <= 30_000
    ) {
      existing.quantityChange += movement.quantityChange
      existing.changeCount += 1
      continue
    }

    const summary = { ...movement, changeCount: 1 }
    adjustmentGroups.set(key, summary)
    summaries.push(summary)
  }

  return summaries
}

type MedicineForm = {
  name: string
  brandName: string
  category: string
  pack: string
  strength: string
  dosageForm: string
  packQuantity: string
  packUnit: string
  price: string
  stock: string
  reorderLevel: string
  expiry: string
  sku: string
  genericName: string
  manufacturer: string
  batchNumber: string
  gstRate: string
  hsnCode: string
  prescriptionRequired: boolean
  description: string
  imageUrl: string
}

type StockReceiptForm = {
  supplierName: string
  batchNumber: string
  quantityReceived: string
  purchasePrice: string
  expiryDate: string
}

type StaffRole = 'cashier' | 'inventory' | 'pharmacist'
type AccountRole = 'customer' | 'pharmacy_owner' | 'pharmacy_staff' | 'admin'

type AccountUser = {
  id: number
  role: AccountRole
  staffRole: StaffRole | null
  mustChangePassword: boolean
  fullName: string
  email: string
  phone: string | null
  pharmacyId: number | null
  pharmacyName: string | null
  pharmacyPhone: string | null
  pharmacyAddress: string | null
  pharmacyCity: string | null
  pharmacyState: string | null
  pharmacyPostalCode: string | null
  drugLicenseNumber: string | null
}

type AccountSession = {
  token: string
  expiresAt?: string
  user: AccountUser
}

type CustomerAddress = {
  id: number
  label: string
  contactPhone: string | null
  address: string | null
  city: string | null
  state: string | null
  postalCode: string | null
  latitude: number | null
  longitude: number | null
  isDefault: boolean
}

type PharmacyStaffRecord = {
  id: number
  fullName: string
  email: string
  phone: string | null
  role: StaffRole
  isActive: boolean
  pharmacistRegistrationNumber: string | null
  credentialStatus: 'not_required' | 'pending' | 'verified' | 'rejected'
  credentialVerifiedAt: string | null
  credentialVerificationNote: string | null
  createdAt: string
  updatedAt: string
}

type PrescriptionItem = {
  medicineId: number
  name: string
  requestedQuantity: number
  approvedQuantity: number | null
  remainingQuantity: number
  medicineMatches?: boolean | null
}

type PrescriptionRecord = {
  id: number
  status: 'pending' | 'approved' | 'rejected' | 'correction_required'
  submittedAt: string
  prescriptionDate: string | null
  validUntil: string | null
  reviewReason: string | null
  retentionUntil: string
  documentAvailable: boolean
  customerName?: string
  items: PrescriptionItem[]
}

type PharmacyChoice = {
  id: number
  name: string
  city: string | null
  state: string | null
}

type MedicineEnquiryAttachment = {
  id: number
  mimeType: string
  fileSize: number
  createdAt: string
}

type MedicineEnquiryMessage = {
  id: number
  body: string
  senderRole: AccountRole
  senderName: string
  createdAt: string
  attachments: MedicineEnquiryAttachment[]
}

type MedicineEnquirySummary = {
  id: number
  status: 'open' | 'answered'
  createdAt: string
  updatedAt: string
  pharmacyName: string
  lastMessage: string | null
  lastSenderRole: AccountRole | null
  messageCount: number
}

type MedicineEnquiry = Omit<MedicineEnquirySummary, 'lastMessage' | 'lastSenderRole' | 'messageCount'> & {
  messages: MedicineEnquiryMessage[]
}

type ProductComparisonListing = {
  medicineId: number
  pharmacyId: number
  pharmacyName: string
  address: string | null
  city: string | null
  state: string | null
  phone: string | null
  name: string
  brandName: string
  genericName: string
  strength: string
  dosageForm: string
  packQuantity: number
  packUnit: string
  pack: string
  price: number
  prescriptionRequired: boolean
  available: boolean
  availableStock: number
  pickupAvailable: boolean
  deliveryFee: number | null
  estimatedDeliveryTotal: number | null
  distanceKm: number | null
  description: string | null
  imageUrl: string | null
  category: string
}

type NonIdenticalListing = {
  medicineId: number
  pharmacyId: number
  pharmacyName: string
  name: string
  brandName: string | null
  genericName: string | null
  strength: string | null
  dosageForm: string | null
  packQuantity: number | null
  packUnit: string | null
  pack: string
  price: number
  available: boolean
  availableStock: number
  nonIdentical: true
}

type ProductComparison = {
  product: {
    id: number
    pharmacyId: number
    pharmacyName: string
    name: string
    brandName: string | null
    genericName: string | null
    strength: string | null
    dosageForm: string | null
    packQuantity: number | null
    packUnit: string | null
    pack: string
    category: string
    price: number
    availableStock: number
    description: string | null
    imageUrl: string | null
    identityComplete: boolean
  }
  listings: ProductComparisonListing[]
  nonIdenticalListings: NonIdenticalListing[]
}

type OrderEvent = {
  status: string
  createdAt: string
  actorRole: string
  actorName: string
  note: string | null
}

type CustomerReturnRequest = {
  id: number
  type: 'cancellation' | 'return'
  status: 'requested' | 'approved' | 'rejected'
  reason: string
  decisionReason: string | null
  refundAmount: number
  refundStatus: 'not_required' | 'pending_reconciliation' | 'reconciled'
  createdAt: string
  items: Array<{
    id: number
    orderItemId: number
    name: string
    requestedQuantity: number
    receivedQuantity: number
    disposition: 'quarantine' | 'damaged' | 'non_returnable' | 'inspected' | null
    restockSellable: boolean
    prescriptionRequired: boolean
  }>
}

type OrderNotification = {
  id: number
  type: 'order_placed' | 'order_status' | 'refill_reminder' | 'stock_available'
  title: string
  message: string
  referenceType: 'sales_order' | 'medicine'
  referenceId: number
  isRead: boolean
  createdAt: string
  eventStatus?: string
  eventTime?: string
  orderNumber?: string
  currentStatus?: string
  medicineName?: string
  medicinePharmacyId?: number
}

type CustomerOrder = {
  id: number
  orderNumber: string
  status: string
  pharmacyId: number
  pharmacyName: string
  customerName?: string
  customerPhone?: string | null
  total: number
  subtotal: number
  discountAmount: number
  discountCode: string | null
  taxAmount: number
  deliveryFee: number
  paymentMethod: string
  paymentStatus: 'pending' | 'paid' | 'refunded' | 'failed'
  deliveryAddress: string | null
  fulfillmentMethod: 'delivery' | 'pickup'
  deliveryLatitude: number | null
  deliveryLongitude: number | null
  createdAt: string
  updatedAt: string
  items: Array<{
    orderItemId: number
    medicineId: number
    name: string
    quantity: number
    prescriptionId: number | null
    prescriptionRequired: boolean
    packQuantity: number | null
    baseUnitQuantity: number | null
    baseUnitName: string | null
    unitPrice: number
    discountAmount: number
    taxAmount: number
    lineTotal: number
    snapshot?: Record<string, unknown>
  }>
  events: OrderEvent[]
  returnRequests: CustomerReturnRequest[]
  idempotentReplay?: boolean
}

type ProductReview = {
  id: number
  rating: number
  comment: string
  createdAt: string
  customerName: string
  verifiedPurchase: boolean
}

type CheckoutQuoteLine = {
  medicineId: number
  pharmacyId: number
  prescriptionId: number | null
  prescriptionRequired: boolean
  prescriptionValidUntil: string | null
  name: string
  quantity: number
  availableQuantity: number
  packQuantity: number | null
  packUnit: string | null
  baseUnitQuantity: number | null
  unitPrice: number
  lineSubtotal: number
  taxRate: number
  discountAmount: number
  taxAmount: number
  lineTotal: number
}

type CheckoutQuote = {
  quoteId: string
  expiresAt: string
  pharmacyId: number
  pharmacyName: string
  items: CheckoutQuoteLine[]
  fulfillmentMethod: 'delivery' | 'pickup'
  addressId: number | null
  deliveryAddress: string | null
  paymentMethod: string
  discount: { code: string; description: string | null; type: string; value: number } | null
  discountCode: string | null
  subtotal: number
  discountAmount: number
  taxAmount: number
  deliveryFee: number
  total: number
}

const SESSION_STORAGE_KEY = 'pharma-plus-session-token'
const SESSION_EXPIRY_KEY = 'pharma-plus-session-expires-at'

type CustomerProfile = {
  user: AccountUser
  addresses: CustomerAddress[]
}

type CustomerSettings = {
  language: CustomerLocale
  theme: 'system' | 'light' | 'dark'
  textScale: number
  orderNotificationsEnabled: boolean
  medicineNotificationsEnabled: boolean
}

const defaultCustomerSettings: CustomerSettings = {
  language: 'en',
  theme: 'system',
  textScale: 1,
  orderNotificationsEnabled: true,
  medicineNotificationsEnabled: true,
}

type FamilyProfile = {
  id: number
  displayName: string
  relationship: string
  memberType: 'adult' | 'minor'
  authorizationType: 'adult_consent' | 'guardian_authorization'
  authorizationVersion: string
  authorizationConfirmedAt: string
  authorizationRevokedAt: string | null
  removedAt: string | null
  status: 'active' | 'revoked' | 'removed'
  createdAt: string
  updatedAt: string
}

type FamilyProfileForm = {
  displayName: string
  relationship: string
  memberType: 'adult' | 'minor'
  authorizationConfirmed: boolean
}

type OwnerSession = AccountSession

type SessionResponse = {
  user: AccountUser
  error?: string
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''
const apiUrl = (path: string) => `${API_BASE_URL}${path}`
const normalizeMobileNumber = (value: string) => value.replace(/\D/g, '').slice(0, 10)
const mobileNetworkHelp = API_BASE_URL
  ? 'Check that your phone and the Mac running the Pharma Plus API are on the same Wi-Fi, then start `npm run api:mobile` on the Mac.'
  : 'Check that the Pharma Plus API is running and accessible.'

async function apiFetch(path: string, init: RequestInit = {}) {
  try {
    return await fetch(apiUrl(path), init)
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Cannot reach the Pharma Plus API. ${mobileNetworkHelp}`)
    }
    throw error
  }
}

const productImageSource = (imageUrl: string | null | undefined) => {
  if (!imageUrl) return '/pharma-plus-icon.png'
  if (/^(https?:|data:|blob:)/i.test(imageUrl)) return imageUrl
  return imageUrl.startsWith('/api/') ? apiUrl(imageUrl) : imageUrl
}

type ProfileForm = {
  fullName: string
  phone: string
}

type AddressForm = {
  label: string
  contactPhone: string
  address: string
  city: string
  state: string
  postalCode: string
  latitude: number | null
  longitude: number | null
  isDefault: boolean
}

const emptyProfileForm = (): ProfileForm => ({
  fullName: '',
  phone: '',
})

const emptyAddressForm = (): AddressForm => ({
  label: 'Home',
  contactPhone: '',
  address: '',
  city: '',
  state: '',
  postalCode: '',
  latitude: null,
  longitude: null,
  isDefault: false,
})

const formatCustomerAddress = (address?: CustomerAddress | null) => {
  if (!address) return ''
  const text = [address.address, address.city, address.state, address.postalCode].filter(Boolean).join(', ')
  const coordinates = address.latitude !== null && address.longitude !== null
    ? `GPS coordinates: ${address.latitude.toFixed(5)}, ${address.longitude.toFixed(5)}`
    : ''
  return [text, coordinates].filter(Boolean).join(' · ')
}

const formatOrderLocation = (order: CustomerOrder) => {
  const coordinates = order.deliveryLatitude !== null && order.deliveryLatitude !== undefined &&
      order.deliveryLongitude !== null && order.deliveryLongitude !== undefined
    ? `GPS coordinates: ${order.deliveryLatitude.toFixed(5)}, ${order.deliveryLongitude.toFixed(5)}`
    : ''
  return [order.deliveryAddress, coordinates].filter(Boolean).join(' · ') ||
    (order.fulfillmentMethod === 'pickup' ? 'Pickup at pharmacy' : 'No delivery location details')
}

const formatOrderItemQuantity = (item: CustomerOrder['items'][number]) =>
  `${item.quantity} pack(s)${item.baseUnitQuantity !== null ? ` / ${item.baseUnitQuantity} ${item.baseUnitName}` : ''}`

const sessionStorageToken = () => localStorage.getItem(SESSION_STORAGE_KEY)

function saveAccountSession(session: AccountSession) {
  localStorage.setItem(SESSION_STORAGE_KEY, session.token)
  if (session.expiresAt) localStorage.setItem(SESSION_EXPIRY_KEY, session.expiresAt)
}

function authenticatedApiFetch(path: string, token: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  return apiFetch(path, { ...init, headers })
}

function getOrderIdempotencyKey(customerId: number, cart: CartItem[], paymentMethod: string) {
  const fingerprint = JSON.stringify({
    pharmacyId: cart[0]?.pharmacyId ?? null,
    paymentMethod,
    items: cart
      .map((item) => ({ medicineId: item.id, quantity: item.quantity, unitPrice: item.price }))
      .sort((left, right) => left.medicineId - right.medicineId),
  })
  const storageKey = `pharma-plus-order-idempotency-${customerId}-${btoa(fingerprint)}`
  const saved = localStorage.getItem(storageKey)
  if (saved) return saved
  const key = crypto.randomUUID()
  localStorage.setItem(storageKey, key)
  return key
}

function clearOrderIdempotencyKey(customerId: number, cart: CartItem[], paymentMethod: string, key: string) {
  const fingerprint = JSON.stringify({
    pharmacyId: cart[0]?.pharmacyId ?? null,
    paymentMethod,
    items: cart
      .map((item) => ({ medicineId: item.id, quantity: item.quantity, unitPrice: item.price }))
      .sort((left, right) => left.medicineId - right.medicineId),
  })
  const storageKey = `pharma-plus-order-idempotency-${customerId}-${btoa(fingerprint)}`
  const saved = localStorage.getItem(storageKey)
  if (saved === key) localStorage.removeItem(storageKey)
}

function ownerApiFetch(path: string, token: string, init: RequestInit = {}) {
  return authenticatedApiFetch(path, token, init)
}

function useRetryingPolling(load: () => Promise<boolean>, enabled = true) {
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let timer = 0
    let retryDelay = 2000

    const poll = async () => {
      const succeeded = await load()
      if (cancelled) return
      if (succeeded) {
        retryDelay = 2000
        timer = window.setTimeout(() => void poll(), 15000)
      } else {
        timer = window.setTimeout(() => void poll(), retryDelay)
        retryDelay = Math.min(retryDelay * 2, 60000)
      }
    }

    void poll()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [enabled, load])
}

function useUnreadNotificationCount(
  path: string,
  token: string,
  fetcher: typeof authenticatedApiFetch,
  enabled = true,
) {
  const [unreadCount, setUnreadCount] = useState(0)
  const [error, setError] = useState('')
  const loadUnreadCount = useCallback(async () => {
    try {
      const response = await fetcher(path, token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load notifications.')
      setUnreadCount(Number(result.unreadCount) || 0)
      setError('')
      return true
    } catch {
      setError('Could not refresh notifications. Showing the last known count; retrying automatically.')
      return false
    }
  }, [fetcher, path, token])
  useRetryingPolling(loadUnreadCount, enabled)
  return { unreadCount, error }
}

const emptyMedicineForm = (): MedicineForm => ({
  name: '',
  brandName: '',
  category: '',
  pack: '',
  strength: '',
  dosageForm: '',
  packQuantity: '',
  packUnit: '',
  price: '',
  stock: '0',
  reorderLevel: '10',
  expiry: '',
  sku: '',
  genericName: '',
  manufacturer: '',
  batchNumber: '',
  gstRate: '0',
  hsnCode: '',
  prescriptionRequired: false,
  description: '',
  imageUrl: '',
})

function isValidOwnerImageUrl(imageUrl: string) {
  if (imageUrl.startsWith('/') && !imageUrl.startsWith('//') && !imageUrl.includes('\\')) {
    return !imageUrl.split('/').includes('..')
  }
  try {
    const url = new URL(imageUrl)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

const categories = [
  { name: 'Tablets', icon: '💊' },
  { name: 'Capsules', icon: '🧴' },
  { name: 'Syrups', icon: '🥤' },
  { name: 'First Aid', icon: '🩹' },
  { name: 'Syringes', icon: '💉' },
  { name: 'ORS', icon: '🧃' },
  { name: 'Sprays', icon: '🧪' },
  { name: 'Vitamins', icon: '🌿' },
  { name: 'Medical Devices', icon: '🩺' },
]

type OwnerNavigationItem = {
  label: string
  section: string
  icon: LucideIcon
  group?: 'business' | 'clinical'
}

const sidebarItems: OwnerNavigationItem[] = [
  { label: 'Home', section: 'home', icon: LayoutGrid },
  { label: 'Orders', section: 'orders', icon: ClipboardList },
  { label: 'Inventory', section: 'medicines', icon: Pill },
  { label: 'POS', section: 'pos', icon: ShoppingBag },
  { label: 'Finance', section: 'finance', icon: ClipboardList, group: 'business' },
  { label: 'Prescriptions', section: 'prescriptions', icon: ClipboardList, group: 'clinical' },
  { label: 'Medicine enquiries', section: 'medicine-enquiries', icon: MessageCircle, group: 'clinical' },
  { label: 'Notifications', section: 'notifications', icon: BellRing, group: 'clinical' },
  { label: 'Suppliers', section: 'suppliers', icon: Users, group: 'business' },
  { label: 'Purchases', section: 'purchases', icon: PackageCheck, group: 'business' },
  { label: 'Delivery', section: 'delivery', icon: Truck, group: 'business' },
  { label: 'Verification', section: 'verification', icon: BadgeAlert, group: 'clinical' },
  { label: 'Staff', section: 'staff', icon: Users, group: 'clinical' },
]

const mobilePrimarySections = new Set(['home', 'orders', 'medicines', 'pos'])

const customerTabs = ['Home', 'Search', 'Favorites', 'Cart', 'Profile']

function App() {
  const [cart, setCart] = useState<CartItem[]>([])
  const [cartError, setCartError] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [pharmacies, setPharmacies] = useState<PharmacyChoice[]>([])
  const [selectedPharmacyId, setSelectedPharmacyId] = useState('')
  const [storeCategories, setStoreCategories] = useState(categories)
  const [catalogError, setCatalogError] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All medicines')
  const [paymentMethod, setPaymentMethod] = useState('Cash on Delivery')

  const refreshCatalog = async () => {
    try {
      const [medicinesResponse, categoriesResponse, pharmaciesResponse] = await Promise.all([
        apiFetch('/api/catalog/medicines'),
        apiFetch('/api/catalog/categories'),
        apiFetch('/api/catalog/pharmacies'),
      ])
      const [medicinesResult, categoriesResult, pharmaciesResult] = await Promise.all([
        medicinesResponse.json(),
        categoriesResponse.json(),
        pharmaciesResponse.json(),
      ])
      if (!medicinesResponse.ok) throw new Error(medicinesResult.error || 'Could not load the medicine catalog.')
      if (!categoriesResponse.ok) throw new Error(categoriesResult.error || 'Could not load medicine categories.')
      if (!pharmaciesResponse.ok) throw new Error(pharmaciesResult.error || 'Could not load pharmacies.')
      setProducts((medicinesResult as InventoryRecord[]).map((item) => ({
        id: item.id,
        pharmacyId: item.pharmacyId,
        pharmacyName: item.pharmacyName,
        name: item.name,
        brandName: item.brandName,
        genericName: item.genericName,
        strength: item.strength,
        dosageForm: item.dosageForm,
        packQuantity: item.packQuantity,
        packUnit: item.packUnit,
        deliveryFee: item.deliveryFee,
        pickupAvailable: item.pickupAvailable,
        category: item.category,
        pack: item.pack,
        price: item.price,
        stock: item.stock,
        image: productImageSource(item.imageUrl),
        description: item.description || '',
        rating: item.rating,
        reviewCount: item.reviewCount,
        prescriptionRequired: item.prescriptionRequired,
      })))
      setStoreCategories((categoriesResult as Array<{ name: string }>).map(({ name }) => ({
        name,
        icon: categories.find((category) => category.name === name)?.icon ?? '💊',
      })))
      setPharmacies(pharmaciesResult as PharmacyChoice[])
      setCatalogError('')
    } catch (requestError) {
      setCatalogError(requestError instanceof Error ? requestError.message : 'Could not load the medicine catalog.')
    }
  }

  useEffect(() => {
    // Load the catalog from the PostgreSQL-backed API when the app mounts.
    // oxlint-disable-next-line react/set-state-in-effect
    void refreshCatalog()
  }, [])

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity * item.price, 0),
    [cart],
  )

  const handleAddToCart = (product: Product, quantity: number) => {
    if (!Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(product.pharmacyId) || product.pharmacyId < 1) {
      setCartError('Choose a valid medicine quantity and pharmacy.')
      return false
    }
    if (product.stock < 1 || quantity > product.stock) {
      setCartError(`Only ${Math.max(0, product.stock)} pack(s) are currently available for ${product.name}. Refresh stock before adding more.`)
      return false
    }
    if (cart.some((item) => item.pharmacy_id !== product.pharmacyId)) {
      setCartError('Your cart contains medicines from another pharmacy. Place that order first or clear your cart.')
      return false
    }
    const existing = cart.find((item) => item.id === product.id)
    if (existing && existing.quantity + quantity > product.stock) {
      setCartError(`Only ${Math.max(0, product.stock - existing.quantity)} additional pack(s) of ${product.name} are currently available.`)
      return false
    }
    setCartError('')
    setCart((current) => {
      const currentItem = current.find((item) => item.id === product.id)
      if (currentItem) {
        return current.map((item) =>
          item.id === product.id ? { ...item, quantity: Math.min(item.stock, item.quantity + quantity) } : item,
        )
      }
      return [...current, { ...product, pharmacy_id: product.pharmacyId, quantity: Math.min(product.stock, quantity) }]
    })
    return true
  }

  const updateCartQuantity = (id: number, adjustment: number) => {
    setCart((current) =>
      current
        .filter((item) => item.id !== id || item.quantity + adjustment > 0)
        .map((item) =>
          item.id === id ? { ...item, quantity: Math.min(item.stock, Math.max(1, item.quantity + adjustment)) } : item,
        ),
    )
  }

  const total = subtotal + (cart[0]?.deliveryFee ?? 0) +
    (subtotal > 0 ? Math.round(subtotal * 0.05 * 100) / 100 : 0)

  return (
    <BrowserRouter>
      <ApplicationRoutes
        cart={cart}
        catalogError={catalogError}
        categories={storeCategories}
        onAddToCart={handleAddToCart}
        onClearCart={() => setCart([])}
        cartError={cartError}
        onCatalogChange={() => void refreshCatalog()}
        onSelectPharmacy={setSelectedPharmacyId}
        onSelectCategory={setSelectedCategory}
        onUpdateCartQuantity={updateCartQuantity}
        paymentMethod={paymentMethod}
        pharmacies={pharmacies}
        products={products}
        selectedCategory={selectedCategory}
        selectedPharmacyId={selectedPharmacyId}
        setPaymentMethod={setPaymentMethod}
        total={total}
        subtotal={subtotal}
      />
    </BrowserRouter>
  )
}

type ApplicationRoutesProps = {
  cart: CartItem[]
  cartError: string
  catalogError: string
  categories: Array<{ name: string; icon: string }>
  onAddToCart: (product: Product, quantity: number) => boolean
  onClearCart: () => void
  onCatalogChange: () => void
  onSelectPharmacy: (value: string) => void
  onSelectCategory: (value: string) => void
  onUpdateCartQuantity: (id: number, adjustment: number) => void
  paymentMethod: string
  pharmacies: PharmacyChoice[]
  products: Product[]
  selectedCategory: string
  selectedPharmacyId: string
  setPaymentMethod: (value: string) => void
  subtotal: number
  total: number
}

function ApplicationRoutes({
  cart,
  cartError,
  catalogError,
  categories: storeCategories,
  onAddToCart,
  onClearCart,
  onCatalogChange,
  onSelectPharmacy,
  onSelectCategory,
  onUpdateCartQuantity,
  paymentMethod,
  pharmacies,
  products,
  selectedCategory,
  selectedPharmacyId,
  setPaymentMethod,
  subtotal,
  total,
}: ApplicationRoutesProps) {
  const navigate = useNavigate()
  const [accountSession, setAccountSession] = useState<AccountSession | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState('')
  const [favoriteIds, setFavoriteIds] = useState<number[]>([])
  const [favoritesError, setFavoritesError] = useState('')
  const [customerSettings, setCustomerSettings] = useState<CustomerSettings>(defaultCustomerSettings)
  const [customerSettingsError, setCustomerSettingsError] = useState('')

  useEffect(() => {
    let cancelled = false
    if (!accountSession || accountSession.user.role !== 'customer') {
      return () => { cancelled = true }
    }

    const loadCustomerSettings = async () => {
      try {
        const response = await authenticatedApiFetch('/api/me/settings', accountSession.token)
        const result = await response.json() as { settings?: CustomerSettings; error?: string }
        if (!response.ok || !result.settings) throw new Error(result.error || 'Could not load customer preferences.')
        if (!cancelled) {
          setCustomerSettings(result.settings)
          setCustomerSettingsError('')
        }
      } catch (requestError) {
        if (!cancelled) {
          setCustomerSettingsError(requestError instanceof Error ? requestError.message : 'Could not load customer preferences.')
        }
      }
    }
    void loadCustomerSettings()
    return () => { cancelled = true }
  }, [accountSession])

  useEffect(() => {
    const root = document.documentElement
    const isCustomer = accountSession?.user.role === 'customer'
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
    const applyPreferences = () => {
      if (!isCustomer) return
      root.dataset.customerTheme = customerSettings.theme === 'system'
        ? systemTheme.matches ? 'dark' : 'light'
        : customerSettings.theme
      root.lang = customerSettings.language
      root.style.setProperty('--customer-font-scale', String(customerSettings.textScale))
    }
    applyPreferences()
    if (isCustomer && customerSettings.theme === 'system') {
      systemTheme.addEventListener('change', applyPreferences)
    }
    return () => {
      systemTheme.removeEventListener('change', applyPreferences)
      delete root.dataset.customerTheme
      root.lang = 'en'
      root.style.removeProperty('--customer-font-scale')
    }
  }, [accountSession, customerSettings])

  useEffect(() => {
    let cancelled = false
    const loadFavorites = async () => {
      if (!accountSession || accountSession.user.role !== 'customer') {
        setFavoriteIds([])
        return
      }
      try {
        const response = await authenticatedApiFetch('/api/me/favorites', accountSession.token)
        const result = await response.json() as { medicineIds?: number[]; error?: string }
        if (!response.ok) throw new Error(result.error || 'Could not load your favorites.')
        if (!cancelled) {
          setFavoriteIds(result.medicineIds ?? [])
          setFavoritesError('')
        }
      } catch (requestError) {
        if (!cancelled) setFavoritesError(requestError instanceof Error ? requestError.message : 'Could not load your favorites.')
      }
    }
    // Load server-persisted favorites when the customer session is restored or changed.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadFavorites()
    return () => { cancelled = true }
  }, [accountSession])

  const toggleFavorite = async (medicineId: number): Promise<boolean> => {
    if (!accountSession || accountSession.user.role !== 'customer') {
      setFavoritesError('Sign in with a customer account to save favorites.')
      return false
    }
    setFavoritesError('')
    const removing = favoriteIds.includes(medicineId)
    try {
      const response = await authenticatedApiFetch(
        removing ? `/api/me/favorites/${medicineId}` : '/api/me/favorites',
        accountSession.token,
        removing
          ? { method: 'DELETE' }
          : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ medicineId }) },
      )
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not update your favorites.')
      setFavoriteIds((current) => removing
        ? current.filter((id) => id !== medicineId)
        : current.includes(medicineId) ? current : [...current, medicineId])
      return true
    } catch (requestError) {
      setFavoritesError(requestError instanceof Error ? requestError.message : 'Could not update your favorites.')
      return false
    }
  }
  const onToggleFavorite = toggleFavorite

  useEffect(() => {
    let cancelled = false
    const restoreSession = async () => {
      const token = sessionStorageToken()
      if (!token) {
        setAuthReady(true)
        return
      }
      const expiresAt = localStorage.getItem(SESSION_EXPIRY_KEY)
      if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
        localStorage.removeItem(SESSION_STORAGE_KEY)
        localStorage.removeItem(SESSION_EXPIRY_KEY)
        setAuthReady(true)
        return
      }
      try {
        const response = await authenticatedApiFetch('/api/auth/session', token)
        const result = await response.json().catch(() => {
          throw new Error('The Pharma Plus API is unavailable. Restart the app with npm run dev and check the API terminal for startup errors.')
        }) as SessionResponse
        if (response.status === 401) {
          localStorage.removeItem(SESSION_STORAGE_KEY)
          localStorage.removeItem(SESSION_EXPIRY_KEY)
          return
        }
        if (!response.ok) throw new Error(result.error || 'Could not restore your sign-in.')
        if (!cancelled) {
          setAccountSession({ token, user: result.user })
          if (result.user.role === 'customer') setCustomerSettings(defaultCustomerSettings)
        }
      } catch (requestError) {
        if (!cancelled) setAuthError(requestError instanceof Error ? requestError.message : 'Could not restore your sign-in.')
      } finally {
        if (!cancelled) setAuthReady(true)
      }
    }
    // Restore the signed-in role before exposing either workspace.
    // oxlint-disable-next-line react/set-state-in-effect
    void restoreSession()
    return () => {
      cancelled = true
    }
  }, [])

  const handleAuthenticated = (session: AccountSession) => {
    saveAccountSession(session)
    if (session.user.role === 'customer') {
      setCustomerSettings(defaultCustomerSettings)
      setCustomerSettingsError('')
    }
    setAccountSession(session)
    setAuthError('')
    navigate(
      session.user.role === 'pharmacy_owner' || session.user.role === 'pharmacy_staff'
        ? '/dashboard'
        : '/',
      { replace: true },
    )
  }

  const signOut = async () => {
    if (accountSession) {
      try {
        const response = await authenticatedApiFetch('/api/auth/logout', accountSession.token, { method: 'POST' })
        if (!response.ok) throw new Error('The server could not end this session.')
      } catch (requestError) {
        setAuthError(requestError instanceof Error ? requestError.message : 'Could not end this session.')
      }
    }
    localStorage.removeItem(SESSION_STORAGE_KEY)
    localStorage.removeItem(SESSION_EXPIRY_KEY)
    setCustomerSettings(defaultCustomerSettings)
    setAccountSession(null)
    navigate('/welcome', { replace: true })
  }

  if (!authReady) {
    return (
      <div className="app-shell auth-shell">
        <div className="app-frame auth-frame">
          <main className="auth-loading" role="status">Connecting to your account…</main>
        </div>
      </div>
    )
  }

  if (!accountSession) {
    return (
      <div className="app-shell auth-shell">
        <div className="app-frame auth-frame">
          <Routes>
            <Route path="/welcome" element={<WelcomePage />} />
            <Route path="/account-type" element={<AccountTypeSelectionPage />} />
            <Route path="/auth" element={<AuthenticationPage onAuthenticated={handleAuthenticated} connectionError={authError} />} />
            <Route path="*" element={<Navigate to="/welcome" replace />} />
          </Routes>
        </div>
      </div>
    )
  }

  if (accountSession.user.role === 'admin') {
    return <AdminPage session={accountSession} onSignOut={() => void signOut()} />
  }

  if (accountSession.user.role === 'pharmacy_staff' && accountSession.user.mustChangePassword) {
    return (
      <div className="app-shell auth-shell">
        <div className="app-frame auth-frame">
          <StaffPasswordChangeGate
            session={accountSession}
            onUpdated={(session) => {
              saveAccountSession(session)
              setAccountSession(session)
            }}
            onSignOut={() => void signOut()}
          />
        </div>
      </div>
    )
  }

  if (accountSession.user.role === 'pharmacy_owner' || accountSession.user.role === 'pharmacy_staff') {
    return (
      <div className="app-shell owner-app-shell">
        <div className="app-frame owner-app-frame">
          <Routes>
            <Route path="/dashboard/orders/:orderId" element={<DashboardPage ownerSession={accountSession} onCatalogChange={onCatalogChange} onSignOut={() => void signOut()} />} />
            <Route
              path="/dashboard/:section?"
              element={<DashboardPage ownerSession={accountSession} onCatalogChange={onCatalogChange} onSignOut={() => void signOut()} />}
            />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </div>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <div className="app-frame">
        {customerSettingsError && <p className="owner-form-error" role="alert">{customerSettingsError}</p>}
        <Routes>
          <Route
            path="/"
            element={
              <CustomerHomePage
                session={accountSession}
                locale={customerSettings.language}
                categories={storeCategories}
                products={products}
                pharmacies={pharmacies}
                selectedPharmacyId={selectedPharmacyId}
                onSelectPharmacy={onSelectPharmacy}
                selectedCategory={selectedCategory}
                onSelectCategory={onSelectCategory}
                favoriteIds={favoriteIds}
                onToggleFavorite={onToggleFavorite}
                favoritesError={favoritesError}
                catalogError={catalogError}
              />
            }
          />
          <Route
            path="/favorites"
            element={
              <CustomerCollectionPage
                title="Your Favorites"
                description="Your saved wellness essentials, all in one place."
                products={products.filter((product) => favoriteIds.includes(product.id))}
                onToggleFavorite={onToggleFavorite}
                favoritesError={favoritesError}
                emptyMessage="Products you save will appear here."
              />
            }
          />
          <Route
            path="/cart"
            element={
              <CustomerCartPage
                cart={cart}
                cartError={cartError}
                subtotal={subtotal}
                total={total}
                updateCartQuantity={onUpdateCartQuantity}
              />
            }
          />
          <Route
            path="/medicine-enquiries"
            element={
              <CustomerMedicineEnquiriesPage
                session={accountSession}
                locale={customerSettings.language}
                pharmacies={pharmacies}
                selectedPharmacyId={selectedPharmacyId}
              />
            }
          />
          <Route
            path="/compare/:id"
            element={
              <CustomerProductComparePage
                products={products}
                session={accountSession}
                onAddToCart={onAddToCart}
              />
            }
          />
          <Route path="/orders/:orderId" element={<CustomerOrderTrackingPage session={accountSession} />} />
          <Route path="/notifications" element={<OrderNotificationsPage session={accountSession} isOwner={false} />} />
          <Route path="/orders" element={<CustomerOrdersPage session={accountSession} />} />
          <Route
            path="/profile"
            element={
              <CustomerProfilePage
                session={accountSession}
                settings={customerSettings}
                onSettingsChange={(settings) => {
                  setCustomerSettings(settings)
                  setCustomerSettingsError('')
                }}
                onSignOut={() => void signOut()}
              />
            }
          />
          <Route path="/product/:id/reviews" element={
            <ProductDetailPage
              products={products}
              session={accountSession}
              onAddToCart={onAddToCart}
              onToggleFavorite={onToggleFavorite}
              favoriteIds={favoriteIds}
              favoritesError={favoritesError}
              onReviewsChanged={onCatalogChange}
              reviewsOnly
            />
          } />
          <Route path="/product/:id" element={
            <ProductDetailPage
              products={products}
              session={accountSession}
              onAddToCart={onAddToCart}
              onToggleFavorite={onToggleFavorite}
              favoriteIds={favoriteIds}
              favoritesError={favoritesError}
              onReviewsChanged={onCatalogChange}
            />
          } />
          <Route
            path="/checkout"
            element={
              <CheckoutPage
                cart={cart}
                cartError={cartError}
                session={accountSession}
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
                onClearCart={onClearCart}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  )
}

function CustomerHomePage({
  session,
  locale,
  categories,
  products,
  pharmacies,
  selectedPharmacyId,
  onSelectPharmacy,
  selectedCategory,
  onSelectCategory,
  favoriteIds,
  onToggleFavorite,
  favoritesError,
  catalogError,
}: {
  session: AccountSession
  locale: CustomerLocale
  categories: Array<{ name: string; icon: string }>
  products: Product[]
  pharmacies: PharmacyChoice[]
  selectedPharmacyId: string
  onSelectPharmacy: (value: string) => void
  selectedCategory: string
  onSelectCategory: (value: string) => void
  favoriteIds: number[]
  onToggleFavorite: (productId: number) => Promise<boolean>
  favoritesError: string
  catalogError: string
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [pharmacyQuery, setPharmacyQuery] = useState('')
  const [pharmacyPickerOpen, setPharmacyPickerOpen] = useState(false)
  const { unreadCount: notificationCount, error: notificationError } = useUnreadNotificationCount(
    '/api/me/notifications',
    session.token,
    authenticatedApiFetch,
  )
  const [profilePhoto] = useState(() => localStorage.getItem(`pharma-plus-profile-photo-${session.user.id}`) || '')
  const [greeting] = useState(() => {
    const hour = new Date().getHours()
    return hour < 12 ? 'Good Morning' : hour < 18 ? 'Good Afternoon' : 'Good Evening'
  })
  const filteredProducts = products.filter((product) => {
    const matchesPharmacy = !selectedPharmacyId || product.pharmacyId === Number(selectedPharmacyId)
    const matchesCategory = selectedCategory === 'All medicines' || product.category === selectedCategory
    const matchesQuery = !query.trim() || `${product.name} ${product.brandName ?? ''} ${product.genericName ?? ''} ${product.strength ?? ''} ${product.dosageForm ?? ''} ${product.category} ${product.pharmacyName}`.toLowerCase().includes(query.trim().toLowerCase())
    return matchesPharmacy && matchesCategory && matchesQuery
  })
  const pharmacyOptions = pharmacies.filter((pharmacy) =>
    pharmacy.name.toLowerCase().includes(pharmacyQuery.trim().toLowerCase()),
  )

  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }} className="screen customer-screen">
      <header className="topbar customer-topbar">
        <button type="button" className="home-menu-button" onClick={() => navigate('/profile')} aria-label="Open profile">
          <span className="customer-initial-avatar" aria-hidden="true">
            {profilePhoto ? <img src={profilePhoto} alt="" /> : session.user.fullName.trim().charAt(0).toUpperCase() || 'U'}
          </span>
        </button>
        <div className="home-brand"><span className="brand-mark">P+</span><strong>Pharma <span>Plus</span></strong></div>
        <div className="home-header-actions">
          <button type="button" className="icon-button notification-button" aria-label={`Notifications${notificationCount ? `, ${notificationCount} unread` : ''}`} onClick={() => navigate('/notifications')}>
            <Bell className="icon" />
            {notificationCount > 0 && <span className="notification-badge">{notificationCount > 9 ? '9+' : notificationCount}</span>}
          </button>
          <button type="button" className="icon-button" aria-label="Open favorites" onClick={() => navigate('/favorites')}><Heart className="icon" /></button>
        </div>
      </header>

      <section className="hero-copy">
        <small>{greeting}, {session.user.fullName.split(' ')[0]}</small>
        <h1>Your health essentials,<br /><span className="light">close to home.</span></h1>
      </section>
      {notificationError && <p className="owner-form-error" role="status">{notificationError}</p>}

      <div className="search-row">
        <div className="search-field">
          <Search className="search-icon" />
          <input type="search" placeholder="Search medicines..." value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <button className="search-action" aria-label="Search">
          <Camera className="icon" />
        </button>
      </div>

      <section className="section-block">
        <div className="section-header">
          <h3>Categories</h3>
          <button type="button" onClick={() => onSelectCategory('All medicines')}>See All</button>
        </div>
        <div className="pill-row horizontal-scroll">
          <button
            className={selectedCategory === 'All medicines' ? 'category-pill active' : 'category-pill'}
            onClick={() => onSelectCategory('All medicines')}
          >
            <span className="category-icon">🛍️</span>
            <span>All medicines</span>
          </button>
          {categories.map((category) => (
            <button
              key={category.name}
              className={selectedCategory === category.name ? 'category-pill active' : 'category-pill'}
              onClick={() => onSelectCategory(category.name)}
            >
              <span className="category-icon">{category.icon}</span>
              <span>{category.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="section-block">
        <div className="section-header pharmacy-section-header">
          <div><h3>Select pharmacy</h3><small>Browse every store or choose one nearby</small></div>
          <div className="pharmacy-picker">
            <button type="button" className="pharmacy-picker-trigger" aria-expanded={pharmacyPickerOpen} onClick={() => setPharmacyPickerOpen((open) => !open)}>
              <MapPin className="icon" />
              <span>{pharmacies.find((pharmacy) => String(pharmacy.id) === selectedPharmacyId)?.name ?? 'All pharmacies'}</span>
              <span className="pharmacy-picker-chevron">⌄</span>
            </button>
            {pharmacyPickerOpen && (
              <div className="pharmacy-picker-menu">
                <label className="pharmacy-picker-search"><Search className="icon" /><input autoFocus placeholder="Search pharmacy name" value={pharmacyQuery} onChange={(event) => setPharmacyQuery(event.target.value)} /></label>
                <button type="button" className={!selectedPharmacyId ? 'pharmacy-option selected' : 'pharmacy-option'} onClick={() => {
                  onSelectPharmacy('')
                  setPharmacyQuery('')
                  setPharmacyPickerOpen(false)
                }}>All pharmacies <small>Browse every store</small></button>
                {pharmacyOptions.map((pharmacy) => (
                  <button type="button" key={pharmacy.id} className={selectedPharmacyId === String(pharmacy.id) ? 'pharmacy-option selected' : 'pharmacy-option'} onClick={() => {
                    onSelectPharmacy(String(pharmacy.id))
                    setPharmacyQuery('')
                    setPharmacyPickerOpen(false)
                  }}>
                    {pharmacy.name}<small>{[pharmacy.city, pharmacy.state].filter(Boolean).join(', ') || 'Local pharmacy'}</small>
                  </button>
                ))}
                {pharmacyOptions.length === 0 && <p className="pharmacy-option-empty">No pharmacy matches that name.</p>}
              </div>
            )}
          </div>
        </div>
        {catalogError && <p className="owner-form-error" role="alert">{catalogError}</p>}
        {favoritesError && <p className="owner-form-error" role="alert">{favoritesError}</p>}
      </section>

      <section className="customer-enquiry-prompt">
        <span className="customer-enquiry-prompt-icon"><MessageCircle className="icon" aria-hidden="true" /></span>
        <div>
          <strong>{customerText(locale, 'enquiry.promptTitle')}</strong>
          <small>{customerText(locale, 'enquiry.promptDescription')}</small>
        </div>
        <button type="button" onClick={() => navigate('/medicine-enquiries')}>
          {customerText(locale, 'enquiry.ask')} <ArrowUpRight className="icon" />
        </button>
      </section>

      <section className="home-promo-banner">
        <div><small>EVERYDAY HEALTH ESSENTIALS</small><h2>Care from your<br />neighborhood pharmacy</h2><button type="button" onClick={() => onSelectCategory('All medicines')}>Shop now <ArrowUpRight className="icon" /></button></div>
        <span className="promo-bag" aria-hidden="true"><Plus className="icon" /><Pill className="icon" /></span>
      </section>

      <section className="section-block">
        <div className="section-header">
          <div><h3>Explore pharmacy listings</h3><small>Products currently listed by verified pharmacies</small></div>
          <button type="button" onClick={() => onSelectCategory('All medicines')}>See all</button>
        </div>
        <div className="product-row horizontal-scroll">
          {filteredProducts.map((product) => (
            <motion.article
              key={product.id}
              whileHover={{ y: -4, scale: 1.01 }}
              className="product-card"
              onClick={() => navigate(`/product/${product.id}`)}
            >
              {product.badge ? <span className="discount-badge">{product.badge}</span> : null}
              <button
                className={favoriteIds.includes(product.id) ? 'wish-button selected' : 'wish-button'}
                aria-label={favoriteIds.includes(product.id) ? 'Remove from favorites' : 'Add to favorites'}
                onClick={(event) => {
                  event.stopPropagation()
                  onToggleFavorite(product.id)
                }}
              >
                <Heart className="icon" />
              </button>
              <img src={product.image} alt={product.name} />
              <div className="product-copy">
                <h4>{product.name}</h4>
                <small>{product.category} · {product.pharmacyName}</small>
                {product.description && <p className="product-short-description">{product.description}</p>}
                {product.rating ? <span className="catalog-rating"><Star className="star-icon" /> {product.rating.toFixed(1)}{product.reviewCount ? ` (${product.reviewCount})` : ''}</span> : null}
                <div className="price-row-card">
                  <strong>₹{product.price.toLocaleString('en-IN')}</strong>
                  <button className="mini-arrow" aria-label={`View ${product.name}`}>
                    <ArrowUpRight className="icon" />
                  </button>
                </div>
              </div>
            </motion.article>
          ))}
          {filteredProducts.length === 0 && !catalogError && <p className="empty-state-card compact-empty">{products.length ? 'No medicines match these filters.' : 'No medicines are listed yet. The pharmacy owner can add products from the dashboard.'}</p>}
        </div>
      </section>

      <CustomerBottomNav />
    </motion.div>
  )
}

function CustomerBottomNav() {
  const navigate = useNavigate()
  const location = useLocation()
  const navIcons = [Home, Search, Heart, ShoppingBag, User]
  const navPaths = ['/', '/?focus=search', '/favorites', '/cart', '/profile']

  return createPortal(
    <nav className="bottom-nav" aria-label="Customer navigation">
      {customerTabs.map((tab, index) => {
        const Icon = navIcons[index]
        const active = tab === 'Home'
          ? location.pathname === '/' && location.search === ''
          : tab === 'Search'
            ? location.pathname === '/' && new URLSearchParams(location.search).get('focus') === 'search'
            : tab === 'Profile'
              ? location.pathname === '/profile' || location.pathname === '/medicine-enquiries'
              : location.pathname === navPaths[index]
        return (
          <button
            key={tab}
            type="button"
            className={active ? 'bottom-nav-item active' : 'bottom-nav-item'}
            aria-current={active ? 'page' : undefined}
            onClick={() => navigate(navPaths[index])}
          >
            <NavigationItemIcon icon={Icon} active={active} />
            <span className="nav-label">{tab}</span>
          </button>
        )
      })}
    </nav>,
    document.body,
  )
}

function CustomerMedicineEnquiriesPage({
  session,
  locale,
  pharmacies: initialPharmacies,
  selectedPharmacyId,
}: {
  session: AccountSession
  locale: CustomerLocale
  pharmacies: PharmacyChoice[]
  selectedPharmacyId: string
}) {
  const cameraInput = useRef<HTMLInputElement>(null)
  const galleryInput = useRef<HTMLInputElement>(null)
  const [fetchedPharmacies, setFetchedPharmacies] = useState<PharmacyChoice[] | null>(null)
  const pharmacies = initialPharmacies.length ? initialPharmacies : fetchedPharmacies ?? []
  const [pharmacyOverride, setPharmacyOverride] = useState('')
  const pharmacyId = pharmacyOverride || selectedPharmacyId
  const [question, setQuestion] = useState('')
  const [selectedImage, setSelectedImage] = useState<{ file: File; preview: string } | null>(null)
  const [enquiries, setEnquiries] = useState<MedicineEnquirySummary[]>([])
  const [enquiry, setEnquiry] = useState<MedicineEnquiry | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const text = (key: Parameters<typeof customerText>[1]) => customerText(locale, key)

  const selectedImagePreview = selectedImage?.preview
  useEffect(() => () => {
    if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview)
  }, [selectedImagePreview])

  const loadEnquiries = useCallback(async () => {
    try {
      const response = await authenticatedApiFetch('/api/me/medicine-enquiries', session.token)
      const result = await response.json() as MedicineEnquirySummary[] & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not load your medicine enquiries.')
      setEnquiries(result)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load your medicine enquiries.')
    } finally {
      setLoading(false)
    }
  }, [session.token])

  const loadThread = async (id: number) => {
    try {
      const response = await authenticatedApiFetch(`/api/me/medicine-enquiries/${id}`, session.token)
      const result = await response.json() as MedicineEnquiry & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not open this enquiry.')
      setEnquiry(result)
      setSelectedId(id)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not open this enquiry.')
    }
  }

  useEffect(() => {
    void loadEnquiries()
  }, [loadEnquiries])

  useEffect(() => {
    if (!initialPharmacies.length) {
      let cancelled = false
      void apiFetch('/api/catalog/pharmacies').then(async (response) => {
        const result = await response.json() as PharmacyChoice[] & { error?: string }
        if (!response.ok) throw new Error(result.error || 'Could not load approved pharmacies.')
        if (!cancelled) setFetchedPharmacies(result)
      }).catch((requestError: unknown) => {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load approved pharmacies.')
      })
      return () => { cancelled = true }
    }
  }, [initialPharmacies.length])

  const submitEnquiry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedImage) {
      setError('Choose a JPEG, PNG, or WebP image to attach.')
      return
    }
    if (selectedImage.file.size > 5 * 1024 * 1024) {
      setError('Enquiry images must be 5 MB or smaller.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      form.set('pharmacyId', pharmacyId)
      form.set('message', question)
      form.set('file', selectedImage.file)
      const response = await authenticatedApiFetch('/api/me/medicine-enquiries', session.token, {
        method: 'POST',
        body: form,
      })
      const result = await response.json() as { id?: number; error?: string }
      if (!response.ok || !result.id) throw new Error(result.error || 'Could not send your enquiry.')
      setQuestion('')
      setSelectedImage(null)
      if (cameraInput.current) cameraInput.current.value = ''
      if (galleryInput.current) galleryInput.current.value = ''
      await loadEnquiries()
      await loadThread(result.id)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not send your enquiry.')
    } finally {
      setBusy(false)
    }
  }

  const submitReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!enquiry) return
    setBusy(true)
    setError('')
    try {
      const response = await authenticatedApiFetch(`/api/me/medicine-enquiries/${enquiry.id}/messages`, session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: reply }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not send your reply.')
      setReply('')
      await loadEnquiries()
      await loadThread(enquiry.id)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not send your reply.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <motion.main initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="screen customer-screen customer-enquiries-screen">
      <header className="customer-page-header">
        <BackButton fallback="/" />
        <div><h1>{text('enquiry.title')}</h1><p>{text('enquiry.disclaimer')}</p></div>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      <div className="customer-enquiries-layout">
        <form className="medicine-enquiry-form" onSubmit={submitEnquiry}>
          <div className="medicine-enquiry-heading">
            <span className="medicine-enquiry-icon"><MessageCircle className="icon" aria-hidden="true" /></span>
            <div><h2>{text('enquiry.start')}</h2><p>{text('enquiry.imageGuidance')}</p></div>
          </div>
          <label>
            {text('enquiry.selectPharmacy')}
            <select required value={pharmacyId} onChange={(event) => setPharmacyOverride(event.target.value)}>
              <option value="">{text('enquiry.selectPharmacy')}</option>
              {pharmacies.map((pharmacy) => (
                <option key={pharmacy.id} value={pharmacy.id}>
                  {pharmacy.name}{pharmacy.city ? ` · ${pharmacy.city}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            {text('enquiry.question')}
            <textarea required minLength={1} maxLength={2000} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={text('enquiry.questionPlaceholder')} />
          </label>
          <input
            ref={cameraInput}
            className="medicine-enquiry-file-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            aria-label={text('enquiry.camera')}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) setSelectedImage({ file, preview: URL.createObjectURL(file) })
            }}
          />
          <input
            ref={galleryInput}
            className="medicine-enquiry-file-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label={text('enquiry.gallery')}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) setSelectedImage({ file, preview: URL.createObjectURL(file) })
            }}
          />
          <div className="medicine-enquiry-image-actions">
            <button type="button" className="medicine-enquiry-secondary-button" onClick={() => cameraInput.current?.click()}><Camera className="icon" />{text('enquiry.camera')}</button>
            <button type="button" className="medicine-enquiry-secondary-button" onClick={() => galleryInput.current?.click()}><ImagePlus className="icon" />{text('enquiry.gallery')}</button>
          </div>
          {selectedImage && (
            <div className="medicine-enquiry-local-preview">
              <img src={selectedImage.preview} alt="Selected medicine image preview" />
              <div><strong>{selectedImage.file.name}</strong><small>{(selectedImage.file.size / 1024).toFixed(0)} KB</small></div>
              <button type="button" aria-label="Remove selected image" onClick={() => setSelectedImage(null)}><X className="icon" /></button>
            </div>
          )}
          {pharmacies.length === 0 && <p className="medicine-enquiry-hint">{text('enquiry.noPharmacies')}</p>}
          <button type="submit" className="accept-action" disabled={busy || pharmacies.length === 0}>
            <Send className="icon" />{busy ? text('enquiry.sending') : text('enquiry.send')}
          </button>
        </form>

        <section className="medicine-enquiry-list-panel" aria-labelledby="medicine-enquiry-history-title">
          <div className="medicine-enquiry-panel-heading">
            <h2 id="medicine-enquiry-history-title">{text('enquiry.history')}</h2>
            <button type="button" className="text-action" onClick={() => void loadEnquiries()} disabled={loading}>Refresh</button>
          </div>
          {loading ? <p className="medicine-enquiry-hint">Loading…</p> : enquiries.length ? (
            <div className="medicine-enquiry-list">
              {enquiries.map((item) => (
                <button type="button" key={item.id} className={selectedId === item.id ? 'medicine-enquiry-list-item selected' : 'medicine-enquiry-list-item'} onClick={() => void loadThread(item.id)}>
                  <span className="medicine-enquiry-list-icon"><MessageCircle className="icon" /></span>
                  <span className="medicine-enquiry-list-copy"><strong>{item.pharmacyName}</strong><small>{item.lastMessage || text('enquiry.selectThread')}</small><time>{new Date(item.updatedAt).toLocaleString()}</time></span>
                  <span className={`medicine-enquiry-status ${item.status}`}>{text(item.status === 'answered' ? 'enquiry.answered' : 'enquiry.open')}</span>
                </button>
              ))}
            </div>
          ) : <p className="medicine-enquiry-hint">{text('enquiry.noHistory')}</p>}
        </section>

        <section className="medicine-enquiry-thread-panel" aria-label={text('enquiry.title')}>
          {enquiry ? (
            <>
              <div className="medicine-enquiry-panel-heading">
                <div><h2>{enquiry.pharmacyName}</h2><small>{text(enquiry.status === 'answered' ? 'enquiry.answered' : 'enquiry.open')}</small></div>
              </div>
              <MedicineEnquiryMessages
                messages={enquiry.messages}
                token={session.token}
                endpoint="/api/me/medicine-enquiries/attachments"
              />
              <form className="medicine-enquiry-reply" onSubmit={submitReply}>
                <label htmlFor="customer-enquiry-reply">{text('enquiry.reply')}</label>
                <textarea id="customer-enquiry-reply" required maxLength={2000} value={reply} onChange={(event) => setReply(event.target.value)} placeholder={text('enquiry.replyPlaceholder')} />
                <button type="submit" className="accept-action" disabled={busy}><Send className="icon" />{text('enquiry.sendReply')}</button>
              </form>
            </>
          ) : <p className="medicine-enquiry-hint">{text('enquiry.selectThread')}</p>}
        </section>
      </div>
      <CustomerBottomNav />
    </motion.main>
  )
}

function PharmacyMedicineEnquiriesScreen({ token }: { token: string }) {
  const [enquiries, setEnquiries] = useState<MedicineEnquirySummary[]>([])
  const [enquiry, setEnquiry] = useState<MedicineEnquiry | null>(null)
  const [reply, setReply] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const loadEnquiries = useCallback(async () => {
    try {
      const response = await ownerApiFetch('/api/owner/medicine-enquiries', token)
      const result = await response.json() as MedicineEnquirySummary[] & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not load pharmacy medicine enquiries.')
      setEnquiries(result)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load pharmacy medicine enquiries.')
    } finally {
      setLoading(false)
    }
  }, [token])

  const loadThread = async (id: number) => {
    try {
      const response = await ownerApiFetch(`/api/owner/medicine-enquiries/${id}`, token)
      const result = await response.json() as MedicineEnquiry & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not open this enquiry.')
      setEnquiry(result)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not open this enquiry.')
    }
  }

  useEffect(() => {
    void loadEnquiries()
  }, [loadEnquiries])

  const sendReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!enquiry) return
    setBusy(true)
    setError('')
    try {
      const response = await ownerApiFetch(`/api/owner/medicine-enquiries/${enquiry.id}/messages`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: reply }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not send the pharmacy reply.')
      setReply('')
      await loadEnquiries()
      await loadThread(enquiry.id)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not send the pharmacy reply.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="owner-medicine-enquiries">
      <div className="owner-medicine-enquiries-heading">
        <div><h3>Customer medicine enquiries</h3><p>Respond to customers who selected this pharmacy.</p></div>
        <button type="button" className="quiet-action" disabled={loading} onClick={() => void loadEnquiries()}>Refresh</button>
      </div>
      <p className="medicine-enquiry-disclaimer">Replies do not authorize dispensing prescription-only medicines. Follow the existing prescription verification process.</p>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      <div className="owner-medicine-enquiries-layout">
        <section className="medicine-enquiry-list-panel" aria-label="Customer enquiries">
          {loading ? <p className="medicine-enquiry-hint">Loading enquiries…</p> : enquiries.length ? (
            <div className="medicine-enquiry-list">
              {enquiries.map((item) => (
                <button type="button" key={item.id} className={enquiry?.id === item.id ? 'medicine-enquiry-list-item selected' : 'medicine-enquiry-list-item'} onClick={() => void loadThread(item.id)}>
                  <span className="medicine-enquiry-list-icon"><MessageCircle className="icon" /></span>
                  <span className="medicine-enquiry-list-copy"><strong>{item.lastSenderRole === 'customer' ? 'Customer follow-up' : 'Customer enquiry'} · #{item.id}</strong><small>{item.lastMessage}</small><time>{new Date(item.updatedAt).toLocaleString()}</time></span>
                  <span className={`medicine-enquiry-status ${item.status}`}>{item.status === 'answered' ? 'Answered' : 'Needs reply'}</span>
                </button>
              ))}
            </div>
          ) : <p className="medicine-enquiry-hint">No customer enquiries yet.</p>}
        </section>
        <section className="medicine-enquiry-thread-panel" aria-label="Selected customer enquiry">
          {enquiry ? (
            <>
              <div className="medicine-enquiry-panel-heading"><div><h2>Enquiry #{enquiry.id}</h2><small>{enquiry.status === 'answered' ? 'Answered' : 'Awaiting pharmacy reply'}</small></div></div>
              <MedicineEnquiryMessages
                messages={enquiry.messages}
                token={token}
                endpoint="/api/owner/medicine-enquiries/attachments"
              />
              <form className="medicine-enquiry-reply" onSubmit={sendReply}>
                <label htmlFor="owner-enquiry-reply">Pharmacy reply</label>
                <textarea id="owner-enquiry-reply" required maxLength={2000} value={reply} onChange={(event) => setReply(event.target.value)} placeholder="Write a reply…" />
                <button type="submit" className="accept-action" disabled={busy}><Send className="icon" />{busy ? 'Sending…' : 'Send reply'}</button>
              </form>
            </>
          ) : <p className="medicine-enquiry-hint">Select an enquiry to view its messages.</p>}
        </section>
      </div>
    </section>
  )
}

function MedicineEnquiryMessages({
  messages,
  token,
  endpoint,
}: {
  messages: MedicineEnquiryMessage[]
  token: string
  endpoint: string
}) {
  return (
    <div className="medicine-enquiry-messages" aria-live="polite">
      {messages.map((message) => (
        <article className={`medicine-enquiry-message ${message.senderRole === 'customer' ? 'from-customer' : 'from-pharmacy'}`} key={message.id}>
          <header><strong>{message.senderName}</strong><time>{new Date(message.createdAt).toLocaleString()}</time></header>
          <p>{message.body}</p>
          {message.attachments.map((attachment) => (
            <MedicineEnquiryAttachmentImage key={attachment.id} attachment={attachment} token={token} endpoint={endpoint} />
          ))}
        </article>
      ))}
    </div>
  )
}

function MedicineEnquiryAttachmentImage({
  attachment,
  token,
  endpoint,
}: {
  attachment: MedicineEnquiryAttachment
  token: string
  endpoint: string
}) {
  const [source, setSource] = useState('')
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => {
    let cancelled = false
    let objectUrl = ''
    void authenticatedApiFetch(`${endpoint}/${attachment.id}/file`, token).then(async (response) => {
      if (!response.ok) throw new Error('Image request failed.')
      const object = await response.blob()
      objectUrl = URL.createObjectURL(object)
      if (!cancelled) setSource(objectUrl)
      else URL.revokeObjectURL(objectUrl)
    }).catch(() => {
      if (!cancelled) setUnavailable(true)
    })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [attachment.id, endpoint, token])
  if (unavailable) return <p className="medicine-enquiry-image-error">Image unavailable</p>
  return source
    ? <img className="medicine-enquiry-attachment" src={source} alt="Customer-provided medicine image" />
    : <span className="medicine-enquiry-image-loading">Loading private image…</span>
}

function NavigationItemIcon({
  icon: Icon,
  active,
  layoutId,
}: {
  icon: LucideIcon
  active: boolean
  layoutId?: string
}) {
  return (
    <span className="nav-icon-slot">
      <motion.span
        className={active ? 'nav-icon-bubble active' : 'nav-icon-bubble'}
        layoutId={layoutId}
        animate={{ scale: active ? 1 : 0.94 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      >
        <Icon className="icon" aria-hidden="true" />
      </motion.span>
    </span>
  )
}

function CustomerCollectionPage({
  title,
  description,
  products,
  onToggleFavorite,
  favoritesError,
  emptyMessage,
}: {
  title: string
  description: string
  products: Product[]
  onToggleFavorite: (productId: number) => Promise<boolean>
  favoritesError: string
  emptyMessage: string
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const visibleProducts = products.filter((product) =>
    `${product.name} ${product.brandName ?? ''} ${product.genericName ?? ''} ${product.strength ?? ''} ${product.dosageForm ?? ''} ${product.category} ${product.pharmacyName}`.toLowerCase().includes(query.trim().toLowerCase()),
  )

  return (
    <motion.main className="screen customer-page-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="customer-page-header">
        <BackButton fallback="/" />
        <p className="eyebrow">PHARMA PLUS</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </header>
      <label className="search-field collection-search"><Search className="search-icon" /><input type="search" placeholder="Search within favorites…" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      {favoritesError && <p className="owner-form-error" role="alert">{favoritesError}</p>}
      {visibleProducts.length > 0 ? (
        <div className="customer-product-grid">
          {visibleProducts.map((product) => (
            <article key={product.id} className="customer-product-card" onClick={() => navigate(`/product/${product.id}`)}>
              <button
                className="wish-button selected"
                aria-label="Remove from favorites"
                onClick={(event) => {
                  event.stopPropagation()
                  onToggleFavorite(product.id)
                }}
              >
                <Heart className="icon" />
              </button>
              <img src={product.image} alt={product.name} />
              <div>
                <h3>{product.name}</h3>
                <p>{product.pharmacyName} · {product.pack}</p>
                {product.rating ? <span className="catalog-rating"><Star className="star-icon" /> {product.rating.toFixed(1)}{product.reviewCount ? ` (${product.reviewCount})` : ''}</span> : null}
                <strong>₹{product.price.toLocaleString('en-IN')}</strong>
                <button type="button" className="mini-cart-button" onClick={(event) => {
                  event.stopPropagation()
                  navigate(`/compare/${product.id}`)
                }} aria-label={`Compare pharmacies for ${product.name}`}>
                  <ShoppingBag className="icon" /> Compare & choose pharmacy
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state-card">
          <Heart className="empty-state-icon" />
          <h2>Nothing saved yet</h2>
          <p>{emptyMessage}</p>
          <NavLink to="/" className="text-action">Browse medicines</NavLink>
        </div>
      )}
      <CustomerBottomNav />
    </motion.main>
  )
}

function CustomerCartPage({
  cart,
  cartError,
  subtotal,
  total,
  updateCartQuantity,
}: {
  cart: CartItem[]
  cartError: string
  subtotal: number
  total: number
  updateCartQuantity: (id: number, adjustment: number) => void
}) {
  const navigate = useNavigate()
  const pharmacyName = cart[0]?.pharmacyName

  return (
    <motion.main className="screen customer-page-screen cart-page-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="customer-page-header">
        <BackButton fallback="/" />
        <p className="eyebrow">PHARMA PLUS</p>
        <h1>Your Cart</h1>
        <p>Review your medicines before checkout.</p>
      </header>
      {cartError && <p className="owner-form-error" role="alert">{cartError}</p>}
      {cart.length ? (
        <>
          <section className="cart-pharmacy-card">
            <span className="cart-pharmacy-icon"><PackageCheck className="icon" /></span>
            <div><small>ORDERING FROM</small><strong>{pharmacyName}</strong></div>
            <CircleCheck className="icon cart-ready-icon" />
          </section>
          <p className="cart-pharmacy-notice">Medicines from different pharmacies need separate orders.</p>
          <section className="cart-items-section">
            <h2>Cart items <span>{cart.length}</span></h2>
            <div className="items-stack">
              {cart.map((item) => (
                <article className="cart-item-card" key={item.id}>
                  <img src={item.image} alt={item.name} />
                  <div className="cart-copy">
                    <h4>{item.name}</h4>
                    <small>{item.pack} · {item.quantity} pack(s){item.packQuantity && item.packUnit ? ` / ${item.quantity * item.packQuantity} ${item.packUnit}` : ''}</small>
                    <strong>₹{item.price.toLocaleString('en-IN')} / pack</strong>
                  </div>
                  <div className="mini-quantity">
                    <button type="button" onClick={() => updateCartQuantity(item.id, -1)} aria-label={`Decrease ${item.name} quantity`}><Minus className="icon" /></button>
                    <span>{item.quantity}</span>
                    <button type="button" onClick={() => updateCartQuantity(item.id, 1)} aria-label={`Increase ${item.name} quantity`}><Plus className="icon" /></button>
                  </div>
                  <button type="button" className="delete-btn" onClick={() => updateCartQuantity(item.id, -item.quantity)} aria-label={`Remove ${item.name}`}><X className="icon" /></button>
                </article>
              ))}
            </div>
          </section>
          <section className="cart-context-card">
            <div><MapPin className="icon" /><span><strong>Delivery details</strong><small>Choose or update your address at checkout.</small></span><button type="button" onClick={() => navigate('/profile')}>Edit</button></div>
            <div><Truck className="icon" /><span><strong>Delivery or pickup</strong><small>Availability and fees are confirmed at checkout.</small></span></div>
          </section>
          <section className="cart-total-card">
            <div><span>Subtotal</span><strong>₹{subtotal.toLocaleString('en-IN')}</strong></div>
            <div><span>Disclosed delivery fee</span><strong>{cart[0]?.deliveryFee === null || cart[0]?.deliveryFee === undefined ? 'Not provided' : `₹${cart[0].deliveryFee.toLocaleString('en-IN')}`}</strong></div>
            <div><span>Tax estimate</span><strong>₹{(subtotal > 0 ? Math.round(subtotal * 0.05 * 100) / 100 : 0).toLocaleString('en-IN')}</strong></div>
            <div className="cart-total-row"><span>Estimated total</span><strong>₹{total.toLocaleString('en-IN')}</strong></div>
          </section>
          <button type="button" className="accept-action checkout-next-button" onClick={() => navigate('/checkout')}>
            Proceed to checkout <ArrowUpRight className="icon" />
          </button>
        </>
      ) : (
        <div className="empty-state-card checkout-empty">
          <ShoppingBag className="empty-state-icon" />
          <h2>Your cart is empty</h2>
          <p>Choose medicines from a local pharmacy to continue.</p>
          <button type="button" className="accept-action" onClick={() => navigate('/')}>Browse medicines</button>
        </div>
      )}
      <CustomerBottomNav />
    </motion.main>
  )
}

function BackButton({ fallback = '/' }: { fallback?: string }) {
  const navigate = useNavigate()
  return (
    <button type="button" className="page-back-button" onClick={() => {
      if (window.history.state?.idx > 0) navigate(-1)
      else navigate(fallback)
    }}>
      <ArrowLeft className="icon" /> <span>Back</span>
    </button>
  )
}

const orderSteps = ['pending', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered']
const orderStatusLabel: Record<string, string> = {
  pending: 'Order placed',
  accepted: 'Accepted by pharmacy',
  preparing: 'Preparing / Packed',
  ready: 'Ready for dispatch',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  declined: 'Declined',
  cancelled: 'Cancelled',
}

function OrderTimeline({ order }: { order: CustomerOrder }) {
  return (
    <div className="order-timeline" aria-label="Order status timeline">
      {orderSteps.map((status) => {
        const event = order.events.find((entry) => entry.status === status)
        const reached = Boolean(event)
        const active = order.status === status
        return (
          <div className={`order-timeline-step ${reached ? 'reached' : ''} ${active ? 'current' : ''}`} key={status}>
            <span className="order-timeline-marker">{reached ? <Check className="icon" /> : null}</span>
            <div>
              <strong>{orderStatusLabel[status]}</strong>
              {event && <small>{new Date(event.createdAt).toLocaleString()}</small>}
              {event && <small>Updated by {event.actorName}</small>}
              {event?.note && <small className="order-timeline-note">{event.note}</small>}
            </div>
          </div>
        )
      })}
      {['declined', 'cancelled'].includes(order.status) && (
        <div className="order-timeline-step reached current">
          <span className="order-timeline-marker"><X className="icon" /></span>
          <div><strong>{orderStatusLabel[order.status]}</strong>{order.events.at(-1) && <small>{new Date(order.events.at(-1)!.createdAt).toLocaleString()}</small>}</div>
        </div>
      )}
    </div>
  )
}

function OrderNotificationsPage({
  session,
  isOwner,
}: {
  session: AccountSession
  isOwner: boolean
}) {
  const navigate = useNavigate()
  const [notifications, setNotifications] = useState<OrderNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const endpoint = isOwner ? '/api/owner/notifications' : '/api/me/notifications'
  const fetcher = isOwner ? ownerApiFetch : authenticatedApiFetch
  const loadNotifications = useCallback(async () => {
    try {
      const response = await fetcher(endpoint, session.token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load notifications.')
      setNotifications(result.notifications as OrderNotification[])
      setUnreadCount(Number(result.unreadCount) || 0)
      setError('')
      return true
    } catch {
      setError('Could not refresh notifications. Showing the last known updates; retrying automatically.')
      return false
    } finally {
      setLoading(false)
    }
  }, [endpoint, fetcher, session.token])

  useRetryingPolling(loadNotifications)

  const openNotification = async (notification: OrderNotification) => {
    if (!notification.isRead) {
      try {
        const response = await fetcher(
          `${endpoint}/${notification.id}`,
          session.token,
          { method: 'PATCH' },
        )
        if (!response.ok) {
          const result = await response.json()
          throw new Error(result.error || 'Could not mark this notification as read.')
        }
        setNotifications((current) => current.map((item) =>
          item.id === notification.id ? { ...item, isRead: true } : item,
        ))
        setUnreadCount((current) => Math.max(0, current - 1))
      } catch {
        setError('Could not update this notification. Check your connection and try again.')
        return
      }
    }
    if (!isOwner && notification.referenceType === 'medicine') {
      navigate(`/product/${notification.referenceId}`)
      return
    }
    navigate(isOwner ? `/dashboard/orders/${notification.referenceId}` : `/orders/${notification.referenceId}`)
  }

  return (
    <main className={`screen customer-page-screen notifications-screen ${isOwner ? 'owner-notifications-screen' : ''}`}>
      <header className="customer-page-header">
        <BackButton fallback={isOwner ? '/dashboard' : '/'} />
        <p className="eyebrow">{isOwner ? 'PHARMACY WORKSPACE' : 'PHARMA PLUS'}</p>
        <h1>Notifications</h1>
        <p>{unreadCount ? `${unreadCount} unread order update${unreadCount === 1 ? '' : 's'}.` : 'Order updates appear here after they are committed.'}</p>
      </header>
      {error && <p className="owner-form-error" role="status">{error}</p>}
      {loading && !notifications.length ? (
        <p className="inventory-note">Loading notifications…</p>
      ) : notifications.length ? (
        <div className="notification-inbox-list">
          {notifications.map((notification) => (
            <button
              type="button"
              className={`notification-card ${notification.isRead ? 'read' : 'unread'}`}
              key={notification.id}
              onClick={() => void openNotification(notification)}
            >
              <span className="notification-card-icon"><BellRing className="icon" /></span>
              <span className="notification-card-content">
                <strong>{notification.title}</strong>
                <span>{notification.message}</span>
                {notification.referenceType === 'sales_order' ? (
                  <small>
                    {notification.orderNumber} · Current status: {orderStatusLabel[notification.currentStatus ?? ''] ?? notification.currentStatus}
                  </small>
                ) : (
                  <small>{notification.medicineName ?? 'Medicine'} · Open the current catalog</small>
                )}
                <small>{new Date(notification.eventTime ?? notification.createdAt).toLocaleString()}</small>
              </span>
              {!notification.isRead && <span className="notification-unread-dot" aria-label="Unread" />}
            </button>
          ))}
        </div>
      ) : (
        <div className="empty-state-card compact-empty">
          <Bell className="empty-state-icon" />
          <h2>No notifications yet</h2>
          <p>Order updates will appear here as soon as the pharmacy changes the order status.</p>
        </div>
      )}
      {!isOwner && <CustomerBottomNav />}
    </main>
  )
}

function CustomerOrderActions({
  order,
  token,
  onUpdated,
}: {
  order: CustomerOrder
  token: string
  onUpdated: (order: CustomerOrder) => void
}) {
  const [cancelReason, setCancelReason] = useState('')
  const [returnReason, setReturnReason] = useState('')
  const [returnQuantities, setReturnQuantities] = useState<Record<number, string>>({})
  const [showReturnForm, setShowReturnForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const returnRequests = order.returnRequests ?? []
  const hasValidReturnQuantity = order.items.some((item) => {
    const quantity = Number(returnQuantities[item.orderItemId] ?? 0)
    return Number.isSafeInteger(quantity) && quantity > 0 && quantity <= item.quantity
  })
  const activeReturn = returnRequests.some((request) =>
    request.type === 'return' && ['requested', 'approved'].includes(request.status),
  )

  const submit = async (kind: 'cancel' | 'return') => {
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const body = kind === 'cancel'
        ? { reason: cancelReason.trim() }
        : {
          orderId: order.id,
          reason: returnReason.trim(),
          items: order.items
            .map((item) => ({
              orderItemId: item.orderItemId,
              quantity: Number(returnQuantities[item.orderItemId] ?? 0),
            }))
            .filter((item) => item.quantity > 0),
        }
      const response = await authenticatedApiFetch(
        kind === 'cancel' ? `/api/me/orders/${order.id}/cancel` : '/api/me/returns',
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save your request.')
      onUpdated(result as CustomerOrder)
      setMessage(kind === 'cancel' ? 'Your order was cancelled.' : 'Your return request was sent to the pharmacy.')
      setCancelReason('')
      setReturnReason('')
      setReturnQuantities({})
      setShowReturnForm(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save your request.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="customer-order-actions" aria-label="Cancellation and return options">
      {order.status === 'pending' && !returnRequests.some((request) => request.type === 'cancellation') && (
        <form className="order-request-form" onSubmit={(event) => { event.preventDefault(); void submit('cancel') }}>
          <label>
            Cancel reason
            <textarea required minLength={3} maxLength={1000} rows={2} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} />
          </label>
          <button type="submit" className="decline-action" disabled={saving || cancelReason.trim().length < 3}>
            {saving ? 'Cancelling…' : 'Cancel pending order'}
          </button>
        </form>
      )}
      {order.status === 'delivered' && !activeReturn && (
        <div className="order-request-form">
          {!showReturnForm ? (
            <button type="button" className="order-secondary-action" onClick={() => setShowReturnForm(true)}>Request a return</button>
          ) : (
            <form onSubmit={(event) => { event.preventDefault(); void submit('return') }}>
              <p>Return requests must be submitted within 24 hours of delivery. You can return part of an item quantity; the pharmacy will confirm received quantities.</p>
              {order.items.map((item) => (
                <label className="return-quantity-row" key={item.orderItemId}>
                  <span>{item.name} (ordered: {item.quantity})</span>
                  <input
                    type="number"
                    min="0"
                    max={item.quantity}
                    step="1"
                    value={returnQuantities[item.orderItemId] ?? '0'}
                    onChange={(event) => setReturnQuantities((current) => ({ ...current, [item.orderItemId]: event.target.value }))}
                  />
                </label>
              ))}
              <label>
                Return reason
                <textarea required minLength={3} maxLength={1000} rows={2} value={returnReason} onChange={(event) => setReturnReason(event.target.value)} />
              </label>
              <div className="order-request-actions">
                <button type="button" className="order-secondary-action" onClick={() => setShowReturnForm(false)}>Keep order</button>
                <button
                  type="submit"
                  className="accept-action"
                  disabled={saving || returnReason.trim().length < 3 || !hasValidReturnQuantity}
                >
                  {saving ? 'Sending…' : 'Send return request'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
      {returnRequests.map((request) => (
        <div className="order-return-status" key={request.id}>
          <strong>{request.type === 'cancellation' ? 'Cancellation' : 'Return'} · {request.type === 'cancellation' && request.status === 'approved' ? 'cancelled' : request.status.replace('_', ' ')}</strong>
          <span>{request.reason}</span>
          {request.items.map((item) => (
            <small key={item.id}>{item.name}: requested {item.requestedQuantity}{request.status !== 'requested' ? `, received ${item.receivedQuantity}` : ''}{item.restockSellable ? ' · inspected and restocked' : item.receivedQuantity > 0 ? ' · held non-sellable' : ''}</small>
          ))}
          {request.decisionReason && <small>Pharmacy: {request.decisionReason}</small>}
          {request.refundStatus === 'pending_reconciliation' && (
            <small>Refund of ₹{request.refundAmount.toLocaleString('en-IN')} is awaiting payment-provider reconciliation; it has not been marked paid.</small>
          )}
          {request.refundStatus === 'reconciled' && <small>Refund reconciled: ₹{request.refundAmount.toLocaleString('en-IN')}</small>}
        </div>
      ))}
      {message && <p className="order-request-message" role="status">{message}</p>}
      {error && <p className="owner-form-error" role="alert">{error}</p>}
    </section>
  )
}

function CustomerOrdersPage({ session }: { session: AccountSession }) {
  const navigate = useNavigate()
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [deliveryCodes, setDeliveryCodes] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'active' | 'delivered'>('all')

  const loadOrders = useCallback(async () => {
    try {
      const response = await authenticatedApiFetch('/api/customer/orders', session.token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load your orders.')
      const nextOrders = result as CustomerOrder[]
      setOrders(nextOrders)
      for (const order of nextOrders) {
        localStorage.removeItem(`pharma-plus-delivery-otp-${session.user.id}-${order.id}`)
      }
      const codes = await Promise.all(nextOrders
        .filter((order) => order.status === 'out_for_delivery')
        .map(async (order) => {
          const codeResponse = await authenticatedApiFetch(`/api/me/orders/${order.id}/delivery-code`, session.token)
          const codeResult = await codeResponse.json()
          if (codeResponse.status === 409) return [order.id, ''] as const
          if (!codeResponse.ok) throw new Error(codeResult.error || 'Could not load a delivery code.')
          return [order.id, codeResult.code as string] as const
        }))
      setDeliveryCodes(Object.fromEntries(codes.filter(([, code]) => code)))
      setError('')
      return true
    } catch (requestError) {
      setError(requestError instanceof Error
        ? `${requestError.message} Showing the last known order status and retrying automatically.`
        : 'Could not refresh orders. Showing the last known status and retrying automatically.')
      return false
    } finally {
      setLoading(false)
    }
  }, [session.token, session.user.id])

  useRetryingPolling(loadOrders)

  const visibleOrders = orders.filter((order) => {
    if (filter === 'active') return !['delivered', 'declined', 'cancelled'].includes(order.status)
    if (filter === 'delivered') return order.status === 'delivered'
    return true
  })

  return (
    <motion.main className="screen customer-page-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="customer-page-header">
        <BackButton fallback="/" />
        <p className="eyebrow">PHARMA PLUS</p>
        <h1>My Orders</h1>
        <p>Delivery updates and order history for {session.user.fullName}.</p>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      <div className="order-filter-tabs" role="group" aria-label="Filter orders">
        {(['all', 'active', 'delivered'] as const).map((value) => (
          <button type="button" key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>
            {value === 'all' ? 'All orders' : value === 'active' ? 'Active' : 'Delivered'}
          </button>
        ))}
      </div>
      {loading ? <div className="empty-state-card compact-empty">Loading your orders…</div> : visibleOrders.length ? (
        <div className="customer-orders-list">
          {visibleOrders.map((order) => {
            const code = deliveryCodes[order.id]
            return (
              <article className="customer-order-card" key={order.id}>
                <header className="customer-order-header">
                  <div><small>DELIVERY ID</small><strong>{order.orderNumber}</strong></div>
                  <span className={`order-status-pill ${order.status}`}>{orderStatusLabel[order.status] ?? order.status}</span>
                </header>
                <p className="customer-order-pharmacy">{order.pharmacyName} · {new Date(order.createdAt).toLocaleString()}</p>
                {order.paymentMethod === 'UPI Payment' && order.paymentStatus === 'pending' && <p className="checkout-quote-prompt">UPI payment is pending; it is not considered paid until verified by a payment gateway.</p>}
                <div className="customer-order-items">
                  {order.items.map((item) => <div key={`${order.id}-${item.medicineId}`}><span>{item.name} × {formatOrderItemQuantity(item)}</span><strong>₹{item.lineTotal.toLocaleString('en-IN')}</strong></div>)}
                </div>
                {order.status === 'delivered' && (
                  <div className="customer-order-review-links">
                    {order.items.map((item) => (
                      <button
                        type="button"
                        key={`${order.id}-review-${item.orderItemId}`}
                        onClick={() => navigate(`/product/${item.medicineId}/reviews`)}
                      >
                        Review {item.name}
                      </button>
                    ))}
                  </div>
                )}
                <CustomerOrderActions
                  order={order}
                  token={session.token}
                  onUpdated={(updatedOrder) => setOrders((current) =>
                    current.map((entry) => entry.id === updatedOrder.id ? updatedOrder : entry),
                  )}
                />
                <div className="customer-order-total"><span>Total</span><strong>₹{order.total.toLocaleString('en-IN')}</strong></div>
                <OrderTimeline order={order} />
                <button type="button" className="track-order-button" onClick={() => navigate(`/orders/${order.id}`)}>View tracking <ArrowUpRight className="icon" /></button>
                {order.status === 'out_for_delivery' && code && (
                  <div className="delivery-otp-card"><span>Share this delivery code with your pharmacy</span><strong>{code}</strong><small>Only share when your order arrives.</small></div>
                )}
                <p className="customer-order-address"><MapPin className="icon" /> {order.fulfillmentMethod === 'pickup' ? 'Pharmacy pickup' : formatOrderLocation(order)}</p>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="empty-state-card orders-empty-state">
          <span className="empty-state-icon-wrap"><Package className="icon" /></span>
          <h2>{orders.length ? 'No matching orders' : 'No orders yet'}</h2>
          <p>{orders.length ? 'Try another order filter.' : 'Your orders will show here after you place one with a pharmacy.'}</p>
          {!orders.length && <NavLink to="/" className="accept-action">Browse medicines</NavLink>}
        </div>
      )}
      <CustomerBottomNav />
    </motion.main>
  )
}

function CustomerProductComparePage({
  products,
  session,
  onAddToCart,
}: {
  products: Product[]
  session: AccountSession
  onAddToCart: (product: Product, quantity: number) => boolean
}) {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const product = products.find((item) => item.id === Number(id))
  const [comparison, setComparison] = useState<ProductComparison | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [locationNotice, setLocationNotice] = useState('')
  const [quantity, setQuantity] = useState(() => {
    const state = location.state as { quantity?: unknown } | null
    return typeof state?.quantity === 'number' && Number.isSafeInteger(state.quantity) && state.quantity > 0
      ? state.quantity
      : 1
  })
  const [cartError, setCartError] = useState('')
  const [pharmacyDetailId, setPharmacyDetailId] = useState<number | null>(null)
  const [pharmacyDetails, setPharmacyDetails] = useState<Record<number, { phone: string | null; address: string | null; distanceKm: number | null }>>({})
  const [detailError, setDetailError] = useState('')
  const [origin, setOrigin] = useState<{ latitude: number; longitude: number } | null>(null)

  useEffect(() => {
    if (!product) return
    let cancelled = false
    const loadComparison = async () => {
      setLoading(true)
      setError('')
      setLocationNotice('')
      let coordinates: { latitude: number; longitude: number } | null = null
      try {
        const profileResponse = await authenticatedApiFetch('/api/customer/profile', session.token)
        const profile = await profileResponse.json() as CustomerProfile & { error?: string }
        if (!profileResponse.ok) throw new Error(profile.error || 'Could not load your saved location.')
        const savedLocation = profile.addresses.find((address) => address.latitude !== null && address.longitude !== null)
        if (savedLocation && Number.isFinite(savedLocation.latitude) && Number.isFinite(savedLocation.longitude)) {
          coordinates = { latitude: savedLocation.latitude!, longitude: savedLocation.longitude! }
        }
      } catch (requestError) {
        if (!cancelled) setLocationNotice(requestError instanceof Error ? requestError.message : 'Could not load your saved location.')
      }
      if (cancelled) return
      setOrigin(coordinates)
      try {
        const params = new URLSearchParams({ productKey: String(product.id) })
        if (coordinates) {
          params.set('latitude', String(coordinates.latitude))
          params.set('longitude', String(coordinates.longitude))
        }
        const response = await apiFetch(`/api/catalog/compare?${params.toString()}`)
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Could not compare pharmacy listings.')
        if (!cancelled) setComparison(result as ProductComparison)
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not compare pharmacy listings.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    // Load only exact-identity matches for the selected product listing.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadComparison()
    return () => { cancelled = true }
  }, [product, session.token])

  const loadPharmacyDetails = async (pharmacyId: number) => {
    if (pharmacyDetailId === pharmacyId) {
      setPharmacyDetailId(null)
      return
    }
    setDetailError('')
    try {
      const params = new URLSearchParams()
      if (origin) {
        params.set('latitude', String(origin.latitude))
        params.set('longitude', String(origin.longitude))
      }
      const query = params.size ? `?${params.toString()}` : ''
      const response = await apiFetch(`/api/pharmacies/${pharmacyId}${query}`)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load pharmacy details.')
      setPharmacyDetails((current) => ({ ...current, [pharmacyId]: result }))
      setPharmacyDetailId(pharmacyId)
    } catch (requestError) {
      setDetailError(requestError instanceof Error ? requestError.message : 'Could not load pharmacy details.')
    }
  }

  const choosePharmacy = (listing: ProductComparisonListing) => {
    setCartError('')
    const selectedProduct: Product = {
      id: listing.medicineId,
      pharmacyId: listing.pharmacyId,
      pharmacyName: listing.pharmacyName,
      name: listing.name,
      brandName: listing.brandName,
      genericName: listing.genericName,
      strength: listing.strength,
      dosageForm: listing.dosageForm,
      packQuantity: listing.packQuantity,
      packUnit: listing.packUnit,
      deliveryFee: listing.deliveryFee,
      pickupAvailable: listing.pickupAvailable,
      category: listing.category,
      pack: listing.pack,
      price: listing.price,
      stock: listing.availableStock,
      prescriptionRequired: listing.prescriptionRequired,
      image: listing.imageUrl || '/pharma-plus-icon.png',
      description: listing.description || '',
    }
    if (!onAddToCart(selectedProduct, quantity)) {
      setCartError('Could not add this item. Check that the cart contains one pharmacy and the selected quantity is still available.')
      return
    }
    navigate('/cart')
  }

  if (!product) {
    return (
      <main className="screen customer-page-screen">
        <div className="empty-state-card"><h2>Medicine not found</h2><p>This listing may no longer be available.</p><button type="button" className="accept-action" onClick={() => navigate('/')}>Back to medicines</button></div>
        <CustomerBottomNav />
      </main>
    )
  }

  return (
    <motion.main className="screen customer-page-screen compare-page-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="customer-page-header">
        <BackButton fallback={`/product/${product.id}`} />
        <p className="eyebrow">VERIFIED PHARMACY LISTINGS</p>
        <h1>Compare exact product</h1>
        <p>Choose one verified pharmacy before adding this medicine to your cart.</p>
      </header>
      <section className="compare-product-identity">
        <img src={product.image} alt="" />
        <div>
          <strong>{product.name}</strong>
          <span>{product.brandName || 'Brand not recorded'} · {product.genericName || 'Generic ingredient not recorded'}</span>
          <span>{product.strength || 'Strength not recorded'} · {product.dosageForm || 'Dosage form not recorded'}</span>
          <span>Pack: {product.packQuantity && product.packUnit ? `${product.packQuantity} ${product.packUnit}` : product.pack || 'Dimensions not recorded'}</span>
        </div>
      </section>
      {locationNotice && <p className="compare-location-notice" role="status">{locationNotice} Distance is not shown.</p>}
      {cartError && <p className="owner-form-error" role="alert">{cartError}</p>}
      {detailError && <p className="owner-form-error" role="alert">{detailError}</p>}
      {loading ? <div className="empty-state-card compact-empty">Finding verified pharmacy listings…</div> : null}
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {!loading && comparison && !comparison.product.identityComplete && (
        <section className="compare-safety-warning" role="alert">
          <strong>Exact product identity is incomplete</strong>
          <p>This listing is missing one or more of brand, generic ingredient, strength, dosage form, or pack dimensions. No cross-pharmacy match or substitution is shown. Ask a pharmacist to verify the product before purchasing.</p>
        </section>
      )}
      {!loading && comparison?.product.identityComplete && (
        <section className="compare-exact-criteria">
          <strong>Exact match only</strong>
          <span>Brand, generic ingredient, strength, dosage form, pack quantity, and unit must all match.</span>
        </section>
      )}
      {!loading && comparison?.product.identityComplete && comparison.listings.length === 0 && (
        <div className="empty-state-card compact-empty">No verified pharmacy currently lists this exact product identity.</div>
      )}
      {!loading && comparison?.listings.map((listing) => (
        <article className="compare-pharmacy-card" key={`${listing.pharmacyId}-${listing.medicineId}`}>
          <header><div><strong>{listing.pharmacyName}</strong><span>{[listing.city, listing.state].filter(Boolean).join(', ') || 'Verified pharmacy'}</span></div><span className={listing.available ? 'order-status-pill delivered' : 'order-status-pill pending'}>{listing.available ? `${listing.availableStock} available` : 'Out of stock'}</span></header>
          <div className="compare-price-grid">
            <div><small>Product price</small><strong>₹{listing.price.toLocaleString('en-IN')}</strong></div>
            <div><small>Delivery fee</small><strong>{listing.deliveryFee === null ? 'Not disclosed' : `₹${listing.deliveryFee.toLocaleString('en-IN')}`}</strong></div>
            <div><small>Pickup</small><strong>{listing.pickupAvailable ? 'Available' : 'Not available'}</strong></div>
            <div><small>Approx. distance</small><strong>{listing.distanceKm === null ? 'Not available' : `${listing.distanceKm} km`}</strong></div>
          </div>
          {listing.deliveryFee !== null && (
            <p className="compare-estimated-total">
              Estimated total for {quantity} (includes disclosed delivery and estimated tax): ₹{(
                listing.price * quantity + listing.deliveryFee + Math.round(listing.price * quantity * 0.05 * 100) / 100
              ).toLocaleString('en-IN')}
            </p>
          )}
          <button type="button" className="quiet-action" onClick={() => void loadPharmacyDetails(listing.pharmacyId)}>{pharmacyDetailId === listing.pharmacyId ? 'Hide pharmacy details' : 'View pharmacy details'}</button>
          {pharmacyDetailId === listing.pharmacyId && pharmacyDetails[listing.pharmacyId] && (
            <div className="compare-pharmacy-details">
              <span>{pharmacyDetails[listing.pharmacyId].address || 'Address not provided'}{listing.city ? `, ${listing.city}` : ''}</span>
              {pharmacyDetails[listing.pharmacyId].phone && <span>Phone: {pharmacyDetails[listing.pharmacyId].phone}</span>}
              <span>{pharmacyDetails[listing.pharmacyId].distanceKm === null ? 'Distance not available' : `Approx. straight-line distance: ${pharmacyDetails[listing.pharmacyId].distanceKm} km`}</span>
            </div>
          )}
          <div className="compare-quantity-control">
            <span>Quantity</span>
            <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((current) => Math.max(1, current - 1))}><Minus className="icon" /></button>
            <strong>{quantity}</strong>
            <button type="button" aria-label="Increase quantity" disabled={quantity >= listing.availableStock} onClick={() => setQuantity((current) => Math.min(listing.availableStock, current + 1))}><Plus className="icon" /></button>
          </div>
          {listing.deliveryFee === null && <p className="compare-location-notice">{listing.pickupAvailable ? 'Delivery is unavailable until a fee is disclosed; pickup may be selected at checkout.' : 'Neither delivery nor pickup is currently available.'}</p>}
          <button type="button" className="accept-action compare-select-button" disabled={!listing.available || quantity > listing.availableStock || (listing.deliveryFee === null && !listing.pickupAvailable)} onClick={() => choosePharmacy(listing)}>
            {listing.deliveryFee === null && !listing.pickupAvailable ? 'No fulfillment option available' : `Choose ${listing.pharmacyName} and continue to cart`} <ArrowUpRight className="icon" />
          </button>
        </article>
      ))}
      {!loading && comparison?.nonIdenticalListings.length ? (
        <section className="compare-nonidentical-section">
          <h2>Other listings — not exact matches</h2>
          <p>These are not equivalent products or recommendations. Brand, strength, dosage form, or pack may differ. Do not substitute; ask a pharmacist to assess any alternative.</p>
          {comparison.nonIdenticalListings.map((listing) => (
            <article className="compare-nonidentical-card" key={`${listing.pharmacyId}-${listing.medicineId}`}>
              <span className="nonidentical-badge">NOT AN EXACT MATCH</span>
              <strong>{listing.name}</strong>
              <span>{listing.brandName || 'Brand not recorded'} · {listing.genericName || 'Generic not recorded'} · {listing.strength || 'Strength not recorded'}</span>
              <span>{listing.dosageForm || 'Form not recorded'} · {listing.packQuantity && listing.packUnit ? `${listing.packQuantity} ${listing.packUnit}` : listing.pack}</span>
              <small>{listing.pharmacyName} · {listing.available ? 'Available' : 'Out of stock'} · ₹{listing.price.toLocaleString('en-IN')}</small>
              <strong className="pharmacist-required-label">Pharmacist involvement required before considering</strong>
            </article>
          ))}
        </section>
      ) : null}
      <CustomerBottomNav />
    </motion.main>
  )
}

function CustomerOrderTrackingPage({ session }: { session: AccountSession }) {
  const { orderId } = useParams()
  const [order, setOrder] = useState<CustomerOrder | null>(null)
  const [deliveryCode, setDeliveryCode] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadOrder = useCallback(async () => {
    try {
      const [response, eventsResponse] = await Promise.all([
        authenticatedApiFetch(`/api/orders/${orderId}`, session.token),
        authenticatedApiFetch(`/api/me/orders/${orderId}/events`, session.token),
      ])
      const [result, events] = await Promise.all([response.json(), eventsResponse.json()])
      if (!response.ok) throw new Error(result.error || 'Could not load this order.')
      if (!eventsResponse.ok) throw new Error(events.error || 'Could not load order updates.')
      const found = { ...result, events } as CustomerOrder
      setOrder(found)
      localStorage.removeItem(`pharma-plus-delivery-otp-${session.user.id}-${found.id}`)
      if (found.status === 'out_for_delivery') {
        const codeResponse = await authenticatedApiFetch(`/api/me/orders/${found.id}/delivery-code`, session.token)
        const codeResult = await codeResponse.json()
        if (codeResponse.status === 409) setDeliveryCode('')
        else if (!codeResponse.ok) throw new Error(codeResult.error || 'Could not load the delivery code.')
        else setDeliveryCode(codeResult.code as string)
      } else {
        setDeliveryCode('')
      }
      setError('')
      return true
    } catch {
      setError('Could not refresh this order. Showing the last known status; retrying automatically.')
      return false
    } finally {
      setLoading(false)
    }
  }, [orderId, session.token, session.user.id])

  useRetryingPolling(loadOrder)

  return (
    <motion.main className="screen customer-page-screen tracking-page-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="customer-page-header">
        <BackButton fallback="/orders" />
        <p className="eyebrow">PHARMA PLUS</p>
        <h1>Order Tracking</h1>
        <p>Live fulfillment updates from your pharmacy.</p>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {loading ? <div className="empty-state-card compact-empty">Loading your order…</div> : order ? (
        <>
          <section className="tracking-order-card">
            <div className="tracking-order-icon"><Truck className="icon" /></div>
            <div><small>ORDER {order.orderNumber}</small><strong>{order.pharmacyName}</strong></div>
            <span className={`order-status-pill ${order.status}`}>{orderStatusLabel[order.status] ?? order.status}</span>
          </section>
          <section className="tracking-progress-card">
            <h2>Delivery progress</h2>
            {order.paymentMethod === 'UPI Payment' && order.paymentStatus === 'pending' && <p className="checkout-quote-prompt">UPI payment is pending; it is not considered paid until verified by a payment gateway.</p>}
            <OrderTimeline order={order} />
          </section>
          {deliveryCode && order.status === 'out_for_delivery' && (
            <section className="delivery-code-card">
              <div><span className="delivery-code-icon"><PackageCheck className="icon" /></span><div><h2>Your delivery code</h2><p>Share this only when your order is handed to you.</p></div></div>
              <strong>{deliveryCode}</strong>
            </section>
          )}
          <section className="tracking-items-card">
            <h2>Items ({order.items.length})</h2>
            {order.items.map((item) => <div key={`${order.id}-${item.medicineId}`}><span>{item.name} × {formatOrderItemQuantity(item)}</span><strong>₹{item.lineTotal.toLocaleString('en-IN')}</strong></div>)}
            <div className="tracking-total"><span>Order total</span><strong>₹{order.total.toLocaleString('en-IN')}</strong></div>
          </section>
          <section className="tracking-address-card"><MapPin className="icon" /><div><strong>{order.fulfillmentMethod === 'pickup' ? 'Pickup' : 'Delivery location'}</strong><span>{formatOrderLocation(order)}</span></div></section>
        </>
      ) : null}
      <CustomerBottomNav />
    </motion.main>
  )
}

function CustomerProfilePage({
  session,
  settings,
  onSettingsChange,
  onSignOut,
}: {
  session: AccountSession
  settings: CustomerSettings
  onSettingsChange: (settings: CustomerSettings) => void
  onSignOut: () => void
}) {
  const navigate = useNavigate()
  const photoInput = useRef<HTMLInputElement>(null)
  const [profile, setProfile] = useState<CustomerProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [editingProfile, setEditingProfile] = useState(false)
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null)
  const [addressEditorOpen, setAddressEditorOpen] = useState(false)
  const [locating, setLocating] = useState(false)
  const [profileForm, setProfileForm] = useState<ProfileForm>(emptyProfileForm())
  const [addressForm, setAddressForm] = useState<AddressForm>(emptyAddressForm())
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [settingsFormDraft, setSettingsFormDraft] = useState<CustomerSettings | null>(null)
  const [profilePhoto, setProfilePhoto] = useState(() => localStorage.getItem(`pharma-plus-profile-photo-${session.user.id}`) || '')
  const [familyProfiles, setFamilyProfiles] = useState<FamilyProfile[]>([])
  const [familyLoading, setFamilyLoading] = useState(true)
  const [familyEditorOpen, setFamilyEditorOpen] = useState(false)
  const [editingFamilyProfileId, setEditingFamilyProfileId] = useState<number | null>(null)
  const [familyForm, setFamilyForm] = useState<FamilyProfileForm>({
    displayName: '',
    relationship: '',
    memberType: 'adult',
    authorizationConfirmed: false,
  })
  const [reminders, setReminders] = useState<Array<{ id: number; medicineId: number; medicineName: string; pharmacyName: string | null; optIn: boolean; nextReminderDate: string; intervalDays: number; cancelledAt: string | null }>>([])
  const [stockAlerts, setStockAlerts] = useState<Array<{ id: number; medicineId: number; medicineName: string; active: boolean }>>([])
  const [alertHistory, setAlertHistory] = useState<Array<{ id: number; medicineId: number; alertType: string; status: string; reason: string | null; createdAt: string }>>([])
  const [reminderLoading, setReminderLoading] = useState(false)
  const settingsForm = settingsFormDraft ?? settings

  const applyProfile = (nextProfile: CustomerProfile) => {
    setProfile(nextProfile)
    setProfileForm({
      fullName: nextProfile.user.fullName,
      phone: nextProfile.user.phone ?? '',
    })
  }

  useEffect(() => {
    let cancelled = false
    const loadProfile = async () => {
      try {
        const [profileResponse, addressesResponse, familyResponse] = await Promise.all([
          authenticatedApiFetch('/api/me/profile', session.token),
          authenticatedApiFetch('/api/me/addresses', session.token),
          authenticatedApiFetch('/api/me/family', session.token),
        ])
        const profileResult = await profileResponse.json()
        const addressesResult = await addressesResponse.json()
        const familyResult = await familyResponse.json() as { familyProfiles?: FamilyProfile[]; error?: string }
        if (!profileResponse.ok) throw new Error(profileResult.error || 'Could not load your profile.')
        if (!addressesResponse.ok) throw new Error(addressesResult.error || 'Could not load your saved addresses.')
        if (!familyResponse.ok) throw new Error(familyResult.error || 'Could not load your family profiles.')
        if (!cancelled) applyProfile({
          user: profileResult.user,
          addresses: addressesResult.addresses,
        } as CustomerProfile)
        if (!cancelled) setFamilyProfiles(familyResult.familyProfiles ?? [])
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load your profile.')
      } finally {
        if (!cancelled) setProfileLoading(false)
        if (!cancelled) setFamilyLoading(false)
      }
    }
    // oxlint-disable-next-line react/set-state-in-effect
    void loadProfile()
    return () => {
      cancelled = true
    }
  }, [session.token])

  const beginNewFamilyProfile = () => {
    setEditingFamilyProfileId(null)
    setFamilyForm({
      displayName: '',
      relationship: '',
      memberType: 'adult',
      authorizationConfirmed: false,
    })
    setFamilyEditorOpen(true)
    setError('')
    setMessage('')
  }

  const beginEditFamilyProfile = (familyProfile: FamilyProfile) => {
    setEditingFamilyProfileId(familyProfile.id)
    setFamilyForm({
      displayName: familyProfile.displayName,
      relationship: familyProfile.relationship,
      memberType: familyProfile.memberType,
      authorizationConfirmed: false,
    })
    setFamilyEditorOpen(true)
    setError('')
    setMessage('')
  }

  const saveFamilyProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    const editing = editingFamilyProfileId !== null
    try {
      const response = await authenticatedApiFetch(
        editing ? `/api/me/family/${editingFamilyProfileId}` : '/api/me/family',
        session.token,
        {
          method: editing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(editing
            ? { displayName: familyForm.displayName, relationship: familyForm.relationship }
            : familyForm),
        },
      )
      const result = await response.json() as FamilyProfile & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not save this family profile.')
      setFamilyProfiles((current) => editing
        ? current.map((item) => item.id === result.id ? result : item)
        : [...current, result])
      setFamilyEditorOpen(false)
      setEditingFamilyProfileId(null)
      setMessage(editing ? 'Family profile updated.' : 'Family profile saved with your authorization.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save this family profile.')
    } finally {
      setBusy(false)
    }
  }

  const revokeFamilyAuthorization = async (familyProfile: FamilyProfile) => {
    if (!window.confirm(`Revoke authorization for ${familyProfile.displayName}?`)) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await authenticatedApiFetch(`/api/me/family/${familyProfile.id}/revoke`, session.token, {
        method: 'POST',
      })
      const result = await response.json() as FamilyProfile & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not revoke family profile authorization.')
      setFamilyProfiles((current) => current.map((item) => item.id === result.id ? result : item))
      setMessage('Family profile authorization was revoked.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not revoke family profile authorization.')
    } finally {
      setBusy(false)
    }
  }

  const removeFamilyProfile = async (familyProfile: FamilyProfile) => {
    if (!window.confirm(`Remove ${familyProfile.displayName} from your family profiles? Personal details will be cleared.`)) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await authenticatedApiFetch(`/api/me/family/${familyProfile.id}`, session.token, {
        method: 'DELETE',
      })
      const result = await response.json() as FamilyProfile & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not remove this family profile.')
      setFamilyProfiles((current) => current.map((item) => item.id === result.id ? result : item))
      setMessage('Family profile removed. Personal details were cleared and the audit history was retained.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not remove this family profile.')
    } finally {
      setBusy(false)
    }
  }

  const saveCustomerSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await authenticatedApiFetch('/api/me/settings', session.token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsForm),
      })
      const result = await response.json() as { settings?: CustomerSettings; error?: string }
      if (!response.ok || !result.settings) throw new Error(result.error || 'Could not save your preferences.')
      onSettingsChange(result.settings)
      setSettingsFormDraft(result.settings)
      setMessage('Your preferences were saved.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save your preferences.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    const loadReminders = async () => {
      setReminderLoading(true)
      try {
        const response = await authenticatedApiFetch('/api/me/reminders', session.token)
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Could not load medicine alerts.')
        if (!cancelled) {
          setReminders(result.reminders ?? [])
          setStockAlerts(result.stockAlerts ?? [])
          setAlertHistory(result.history ?? [])
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load medicine alerts.')
      } finally {
        if (!cancelled) setReminderLoading(false)
      }
    }
    void loadReminders()
    return () => { cancelled = true }
  }, [session.token])

  const refreshAddresses = async () => {
    const response = await authenticatedApiFetch('/api/me/addresses', session.token)
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Could not refresh your saved addresses.')
    setProfile((current) => current ? { ...current, addresses: result.addresses } : current)
  }

  const captureCurrentLocation = () => {
    setError('')
    setMessage('')
    if (!navigator.geolocation) {
      setError('This device does not provide location access. Choose manual entry instead.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setAddressForm((current) => ({
          ...current,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }))
        setLocating(false)
        setMessage('GPS coordinates captured. No street lookup was performed.')
      },
      (locationError) => {
        const locationMessage = locationError.code === locationError.PERMISSION_DENIED
          ? 'Location permission was denied. Allow it in your device settings, try again, or enter an address manually.'
          : locationError.code === locationError.POSITION_UNAVAILABLE
            ? 'Your current location is unavailable. Try again or enter an address manually.'
            : 'Location took too long to respond. Try again or enter an address manually.'
        setError(locationMessage)
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  }

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await authenticatedApiFetch('/api/me/profile', session.token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profileForm),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save your profile.')
      setProfile((current) => current ? { ...current, user: result.user } : current)
      setProfileForm({ fullName: result.user.fullName, phone: result.user.phone ?? '' })
      setEditingProfile(false)
      setMessage('Your profile was saved.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save your profile.')
    } finally {
      setBusy(false)
    }
  }

  const beginNewAddress = () => {
    setEditingAddressId(null)
    setAddressForm({ ...emptyAddressForm(), isDefault: !profile?.addresses.length })
    setAddressEditorOpen(true)
    setError('')
    setMessage('')
  }

  const beginEditAddress = (address: CustomerAddress) => {
    setEditingAddressId(address.id)
    setAddressForm({
      label: address.label,
      contactPhone: address.contactPhone ?? '',
      address: address.address ?? '',
      city: address.city ?? '',
      state: address.state ?? '',
      postalCode: address.postalCode ?? '',
      latitude: address.latitude,
      longitude: address.longitude,
      isDefault: address.isDefault,
    })
    setAddressEditorOpen(true)
    setError('')
    setMessage('')
  }

  const saveAddress = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await authenticatedApiFetch(
        editingAddressId === null ? '/api/me/addresses' : `/api/me/addresses/${editingAddressId}`,
        session.token,
        {
          method: editingAddressId === null ? 'POST' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(addressForm),
        },
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save this address.')
      await refreshAddresses()
      setAddressEditorOpen(false)
      setEditingAddressId(null)
      setMessage('Saved address updated.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save this address.')
    } finally {
      setBusy(false)
    }
  }

  const makeDefault = async (address: CustomerAddress) => {
    setError('')
    setMessage('')
    try {
      const response = await authenticatedApiFetch(`/api/me/addresses/${address.id}`, session.token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDefault: true }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not set the default address.')
      await refreshAddresses()
      setMessage(`${address.label} is now your default address.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not set the default address.')
    }
  }

  const cancelReminder = async (id: number) => {
    setBusy(true)
    setError('')
    try {
      const response = await authenticatedApiFetch(`/api/me/reminders/${id}`, session.token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optIn: false }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not cancel the reminder.')
      setReminders((current) => current.map((item) =>
        item.id === id ? { ...item, optIn: false, cancelledAt: result.cancelledAt } : item,
      ))
      setMessage('Refill reminder cancelled.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not cancel the reminder.')
    } finally {
      setBusy(false)
    }
  }

  const cancelStockAlert = async (id: number) => {
    setBusy(true)
    setError('')
    try {
      const response = await authenticatedApiFetch(`/api/me/stock-alerts/${id}`, session.token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not cancel the stock alert.')
      setStockAlerts((current) => current.map((item) =>
        item.id === id ? { ...item, active: false } : item,
      ))
      setMessage('Stock alert cancelled.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not cancel the stock alert.')
    } finally {
      setBusy(false)
    }
  }

  const uploadProfilePhoto = (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file for your profile photo.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Choose an image smaller than 2 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setError('Could not read the selected profile image.')
        return
      }
      try {
        localStorage.setItem(`pharma-plus-profile-photo-${session.user.id}`, reader.result)
        setProfilePhoto(reader.result)
        setError('')
      } catch {
        setError('There is not enough device storage to save this image. Choose a smaller image.')
      }
    }
    reader.onerror = () => setError('Could not read the selected profile image.')
    reader.readAsDataURL(file)
  }

  return (
    <motion.main className="screen customer-page-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="customer-page-header">
        <BackButton fallback="/" />
        <p className="eyebrow">PHARMA PLUS</p>
        <h1>My Profile</h1>
        <p>Manage your account and delivery preferences.</p>
      </header>
      {profile ? (
        <>
          <section className="profile-summary-card">
            <button type="button" className="customer-profile-photo-button" onClick={() => photoInput.current?.click()} aria-label="Upload a profile photo">
              {profilePhoto ? <img src={profilePhoto} alt="Your profile" /> : <span>{profile.user.fullName.trim().charAt(0).toUpperCase() || 'U'}</span>}
              <span className="photo-upload-indicator"><Camera className="icon" /></span>
            </button>
            <input ref={photoInput} type="file" accept="image/*" className="visually-hidden" onChange={(event) => {
              uploadProfilePhoto(event.target.files?.[0])
              event.currentTarget.value = ''
            }} />
            <div>
              <h2>{profile.user.fullName}</h2>
              <p>Customer account · Profile photo stays on this device</p>
            </div>
            <button
              type="button"
              className="quiet-action"
              onClick={() => {
                if (editingProfile) setProfileForm({ fullName: profile.user.fullName, phone: profile.user.phone ?? '' })
                setEditingProfile((current) => !current)
                setError('')
                setMessage('')
              }}
            >
              {editingProfile ? 'Cancel' : 'Edit profile'}
            </button>
          </section>
          <div className="profile-shortcuts">
            <button type="button" onClick={() => navigate('/orders')}><ShoppingBag className="icon" /><span><strong>My orders</strong><small>Track deliveries and order again</small></span><ArrowUpRight className="icon" /></button>
            <button type="button" onClick={() => navigate('/favorites')}><Heart className="icon" /><span><strong>Saved medicines</strong><small>Your favorite pharmacy products</small></span><ArrowUpRight className="icon" /></button>
            <button type="button" onClick={() => navigate('/medicine-enquiries')}><MessageCircle className="icon" /><span><strong>{customerText(settings.language, 'enquiry.title')}</strong><small>{customerText(settings.language, 'enquiry.promptDescription')}</small></span><ArrowUpRight className="icon" /></button>
          </div>
          {editingProfile ? (
            <form className="profile-edit-card" onSubmit={saveProfile}>
              <div className="profile-edit-heading">
                <span className="profile-edit-icon"><User className="icon" /></span>
                <div><h2>Your details</h2><p>Update the name and phone number used for your account.</p></div>
              </div>
              <div className="profile-input-grid">
                <label>Full name<input required minLength={2} value={profileForm.fullName} onChange={(event) => setProfileForm({ ...profileForm, fullName: event.target.value })} /></label>
                <label>Phone number (10 digits)<input type="tel" inputMode="numeric" autoComplete="tel" maxLength={10} pattern="[6-9][0-9]{9}" placeholder="9876543210" value={profileForm.phone} onChange={(event) => setProfileForm({ ...profileForm, phone: normalizeMobileNumber(event.target.value) })} /></label>
              </div>
              <button type="submit" className="accept-action" disabled={busy || locating}>{busy ? 'Saving…' : 'Save profile'}</button>
            </form>
          ) : <div className="profile-contact-card">
            <div><User className="icon" /><span>{profile.user.fullName}</span></div>
            <div><Mail className="icon" /><span>{profile.user.email}</span></div>
            {profile.user.phone && <div><Phone className="icon" /><span>{profile.user.phone}</span></div>}
          </div>}
          <section className="profile-edit-card reminder-preferences-card">
            <div className="profile-edit-heading">
              <span className="location-editor-icon"><BellRing className="icon" /></span>
              <div><h2>Medicine reminders</h2><p>Opt-in reminders only. No automatic orders or medication advice.</p></div>
            </div>
            {reminderLoading ? <p className="profile-empty-location">Loading reminders…</p> : (
              <>
                {reminders.length ? (
                  <div className="profile-address-list">
                    {reminders.map((reminder) => (
                      <article className="profile-contact-card" key={reminder.id}>
                        <div><Pill className="icon" /><span><strong>{reminder.medicineName}</strong>{reminder.pharmacyName ? ` · ${reminder.pharmacyName}` : ''}</span></div>
                        <small>Next: {reminder.nextReminderDate} · Every {reminder.intervalDays} day(s) · {reminder.optIn ? 'Active' : 'Cancelled'}</small>
                        {reminder.optIn && <button type="button" className="text-action" disabled={busy} onClick={() => void cancelReminder(reminder.id)}>Cancel reminder</button>}
                      </article>
                    ))}
                  </div>
                ) : <p className="profile-empty-location">No refill reminders saved.</p>}
                {stockAlerts.length ? (
                  <div className="profile-address-list">
                    {stockAlerts.map((alert) => (
                      <article className="profile-contact-card" key={alert.id}>
                        <div><CircleCheck className="icon" /><span><strong>{alert.medicineName}</strong> availability alert</span></div>
                        <small>{alert.active ? 'Active — notify once stock is available' : 'Cancelled'}</small>
                        {alert.active && <button type="button" className="text-action" disabled={busy} onClick={() => void cancelStockAlert(alert.id)}>Cancel stock alert</button>}
                      </article>
                    ))}
                  </div>
                ) : <p className="profile-empty-location">No out-of-stock alerts saved.</p>}
                {alertHistory.length ? (
                  <div className="reminder-history-list">
                    <h3>Alert history</h3>
                    {alertHistory.slice(0, 20).map((event) => (
                      <p key={event.id}><strong>{event.alertType === 'refill_reminder' ? 'Refill reminder' : 'Stock available'}</strong> · {event.status} · {new Date(event.createdAt).toLocaleString()}</p>
                    ))}
                  </div>
                ) : <p className="profile-empty-location">No alerts sent yet.</p>}
              </>
            )}
          </section>
          <section className="profile-edit-card">
            <div className="profile-edit-heading">
              <span className="location-editor-icon"><MapPin className="icon" /></span>
              <div><h2>Saved addresses</h2><p>Manage delivery addresses or GPS coordinates. GPS is requested only when you choose Use GPS.</p></div>
              <button type="button" className="quiet-action" onClick={beginNewAddress}>Add address</button>
            </div>
            {profile.addresses.length ? (
              <div className="profile-address-list">
                {profile.addresses.map((address) => (
                  <article className="profile-contact-card" key={address.id}>
                    <div><MapPin className="icon" /><span><strong>{address.label}</strong>{address.isDefault && <small> · Default</small>}</span></div>
                    <div><span>{formatCustomerAddress(address) || 'No address details saved'}</span></div>
                    {address.contactPhone && <div><Phone className="icon" /><span>{address.contactPhone}</span></div>}
                    <div className="profile-address-actions">
                      {!address.isDefault && <button type="button" className="text-action" onClick={() => void makeDefault(address)}>Make default</button>}
                      <button type="button" className="text-action" onClick={() => beginEditAddress(address)}>Edit</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className="profile-empty-location">No saved addresses yet. Add a manual address or GPS coordinates.</p>}
            {addressEditorOpen && (
              <form className="location-editor" onSubmit={saveAddress}>
                <div className="location-editor-heading">
                  <span className="location-editor-icon"><Pencil className="icon" /></span>
                  <div><h3>{editingAddressId === null ? 'Add an address' : 'Edit address'}</h3><p>Enter a manual location, use GPS, or save both.</p></div>
                </div>
                <div className="profile-input-grid">
                  <label>Label<input required maxLength={60} placeholder="Home, work..." value={addressForm.label} onChange={(event) => setAddressForm({ ...addressForm, label: event.target.value })} /></label>
                  <label>Contact phone (10 digits)<input type="tel" inputMode="numeric" autoComplete="tel" maxLength={10} pattern="[6-9][0-9]{9}" placeholder="9876543210" value={addressForm.contactPhone} onChange={(event) => setAddressForm({ ...addressForm, contactPhone: normalizeMobileNumber(event.target.value) })} /></label>
                  <label className="profile-field-wide">Street address<input autoComplete="street-address" placeholder="House number and street (optional when using GPS)" value={addressForm.address} onChange={(event) => setAddressForm({ ...addressForm, address: event.target.value })} /></label>
                  <label>City<input autoComplete="address-level2" value={addressForm.city} onChange={(event) => setAddressForm({ ...addressForm, city: event.target.value })} /></label>
                  <label>State<input autoComplete="address-level1" value={addressForm.state} onChange={(event) => setAddressForm({ ...addressForm, state: event.target.value })} /></label>
                  <label>Postal code<input autoComplete="postal-code" value={addressForm.postalCode} onChange={(event) => setAddressForm({ ...addressForm, postalCode: event.target.value })} /></label>
                  <label>Latitude<input type="number" step="any" min="-90" max="90" value={addressForm.latitude ?? ''} onChange={(event) => setAddressForm({ ...addressForm, latitude: event.target.value === '' ? null : Number(event.target.value) })} /></label>
                  <label>Longitude<input type="number" step="any" min="-180" max="180" value={addressForm.longitude ?? ''} onChange={(event) => setAddressForm({ ...addressForm, longitude: event.target.value === '' ? null : Number(event.target.value) })} /></label>
                </div>
                <button type="button" className="location-choice" onClick={captureCurrentLocation} disabled={locating}>
                  <MapPin className="icon" /><span><strong>{locating ? 'Requesting location…' : 'Use GPS'}</strong><small>Only this button asks your device for location permission.</small></span>
                </button>
                {addressForm.latitude !== null && addressForm.longitude !== null && <p className="profile-empty-location">Coordinates: {addressForm.latitude.toFixed(5)}, {addressForm.longitude.toFixed(5)}. No reverse lookup is used.</p>}
                <label className="profile-default-address"><input type="checkbox" checked={addressForm.isDefault} onChange={(event) => setAddressForm({ ...addressForm, isDefault: event.target.checked })} /> Set as default delivery address</label>
                <div className="profile-address-actions">
                  <button type="submit" className="accept-action" disabled={busy || locating}>{busy ? 'Saving…' : 'Save address'}</button>
                  <button type="button" className="text-action" onClick={() => { setAddressEditorOpen(false); setError('') }}>Cancel</button>
                </div>
              </form>
            )}
          </section>
          <section className="profile-edit-card family-profiles-card">
            <div className="profile-edit-heading">
              <span className="location-editor-icon"><Users className="icon" /></span>
              <div>
                <h2>{customerText(settings.language, 'family.title')}</h2>
                <p>{customerText(settings.language, 'family.description')}</p>
              </div>
              <button type="button" className="quiet-action" disabled={busy} onClick={beginNewFamilyProfile}>
                {customerText(settings.language, 'family.add')}
              </button>
            </div>
            <p className="family-privacy-note">
              Names and relationships only. This authorization is your attestation; it is not independently verified.
              Family members do not receive access to this account or its prescriptions.
            </p>
            {familyLoading ? <p className="profile-empty-location">Loading family profiles…</p> : familyProfiles.length ? (
              <div className="profile-address-list">
                {familyProfiles.map((familyProfile) => (
                  <article className="profile-contact-card family-profile-card" key={familyProfile.id}>
                    <div className="family-profile-header">
                      <span>
                        <strong>{familyProfile.displayName}</strong>
                        <small>{familyProfile.relationship} · {familyProfile.memberType}</small>
                      </span>
                      <span className={`family-profile-status ${familyProfile.status}`}>{familyProfile.status}</span>
                    </div>
                    <small>
                      {familyProfile.authorizationType === 'adult_consent' ? 'Adult consent' : 'Guardian authorization'} confirmed{' '}
                      {new Date(familyProfile.authorizationConfirmedAt).toLocaleString()}
                    </small>
                    {familyProfile.authorizationRevokedAt && (
                      <small>Authorization revoked {new Date(familyProfile.authorizationRevokedAt).toLocaleString()}</small>
                    )}
                    <div className="profile-address-actions">
                      {familyProfile.status === 'active' && (
                        <>
                          <button type="button" className="text-action" disabled={busy} onClick={() => beginEditFamilyProfile(familyProfile)}>
                            {customerText(settings.language, 'family.edit')}
                          </button>
                          <button type="button" className="text-action danger-text-action" disabled={busy} onClick={() => void revokeFamilyAuthorization(familyProfile)}>
                            {customerText(settings.language, 'family.revoke')}
                          </button>
                        </>
                      )}
                      {familyProfile.status !== 'removed' && (
                        <button type="button" className="text-action danger-text-action" disabled={busy} onClick={() => void removeFamilyProfile(familyProfile)}>
                          {customerText(settings.language, 'family.remove')}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className="profile-empty-location">No family profiles have been added.</p>}
            {familyEditorOpen && (
              <form className="location-editor family-profile-form" onSubmit={saveFamilyProfile}>
                <div className="location-editor-heading">
                  <span className="location-editor-icon"><Users className="icon" /></span>
                  <div>
                    <h3>{editingFamilyProfileId === null ? 'Add a family member' : 'Edit family profile'}</h3>
                    <p>Do not add medical details, prescriptions, or records here.</p>
                  </div>
                </div>
                <div className="profile-input-grid">
                  <label>
                    Name
                    <input
                      required
                      minLength={2}
                      maxLength={120}
                      autoComplete="off"
                      value={familyForm.displayName}
                      onChange={(event) => setFamilyForm({ ...familyForm, displayName: event.target.value })}
                    />
                  </label>
                  <label>
                    Relationship
                    <input
                      required
                      maxLength={40}
                      placeholder="For example, parent or child"
                      value={familyForm.relationship}
                      onChange={(event) => setFamilyForm({ ...familyForm, relationship: event.target.value })}
                    />
                  </label>
                  <label>
                    Profile authorization
                    <select
                      value={familyForm.memberType}
                      disabled={editingFamilyProfileId !== null}
                      onChange={(event) => setFamilyForm({
                        ...familyForm,
                        memberType: event.target.value as FamilyProfileForm['memberType'],
                        authorizationConfirmed: false,
                      })}
                    >
                      <option value="adult">Adult — member consent</option>
                      <option value="minor">Minor — guardian authorization</option>
                    </select>
                  </label>
                </div>
                {editingFamilyProfileId === null && (
                  <label className="family-authorization-check">
                    <input
                      type="checkbox"
                      required
                      checked={familyForm.authorizationConfirmed}
                      onChange={(event) => setFamilyForm({ ...familyForm, authorizationConfirmed: event.target.checked })}
                    />
                    <span>
                      {familyForm.memberType === 'adult'
                        ? customerText(settings.language, 'family.adultConsent')
                        : customerText(settings.language, 'family.guardianAuthorization')}
                    </span>
                  </label>
                )}
                <div className="profile-address-actions">
                  <button type="submit" className="accept-action" disabled={busy}>
                    {busy ? 'Saving…' : editingFamilyProfileId === null ? 'Save authorized profile' : 'Save changes'}
                  </button>
                  <button type="button" className="text-action" onClick={() => setFamilyEditorOpen(false)}>Cancel</button>
                </div>
              </form>
            )}
          </section>
          <form className="profile-edit-card customer-settings-card" onSubmit={saveCustomerSettings}>
            <div className="profile-edit-heading">
              <span className="location-editor-icon"><User className="icon" /></span>
              <div>
                <h2>{customerText(settings.language, 'settings.title')}</h2>
                <p>{customerText(settings.language, 'settings.description')}</p>
              </div>
            </div>
            <div className="customer-settings-grid">
              <label>
                {customerText(settings.language, 'settings.language')}
                <select
                  value={settingsForm.language}
                  disabled={busy}
                  onChange={(event) => setSettingsFormDraft({ ...settingsForm, language: event.target.value as CustomerLocale })}
                >
                  {supportedCustomerLocales.map((locale) => <option key={locale.code} value={locale.code}>{locale.name}</option>)}
                </select>
                <small>{customerText(settings.language, 'settings.languageStatus')}</small>
              </label>
              <label>
                {customerText(settings.language, 'settings.theme')}
                <select
                  value={settingsForm.theme}
                  disabled={busy}
                  onChange={(event) => setSettingsFormDraft({ ...settingsForm, theme: event.target.value as CustomerSettings['theme'] })}
                >
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
              <label className="customer-text-scale-control">
                {customerText(settings.language, 'settings.textSize')}
                <input
                  type="range"
                  min="0.9"
                  max="1.2"
                  step="0.05"
                  value={settingsForm.textScale}
                  disabled={busy}
                  onChange={(event) => setSettingsFormDraft({ ...settingsForm, textScale: Number(event.target.value) })}
                />
                <output>{Math.round(settingsForm.textScale * 100)}%</output>
              </label>
            </div>
            <label className="customer-preference-toggle">
              <input
                type="checkbox"
                checked={settingsForm.orderNotificationsEnabled}
                disabled={busy}
                onChange={(event) => setSettingsFormDraft({ ...settingsForm, orderNotificationsEnabled: event.target.checked })}
              />
              <span>{customerText(settings.language, 'settings.orderNotifications')}</span>
            </label>
            <label className="customer-preference-toggle">
              <input
                type="checkbox"
                checked={settingsForm.medicineNotificationsEnabled}
                disabled={busy}
                onChange={(event) => setSettingsFormDraft({ ...settingsForm, medicineNotificationsEnabled: event.target.checked })}
              />
              <span>{customerText(settings.language, 'settings.medicineNotifications')}</span>
            </label>
            <button type="submit" className="accept-action" disabled={busy}>
              {busy ? 'Saving…' : 'Save preferences'}
            </button>
          </form>
          {message && <p className="success-message" role="status">{message}</p>}
          {error && <p className="owner-form-error" role="alert">{error}</p>}
          <button type="button" className="profile-sign-out-button" onClick={onSignOut}><LogOut className="icon" /> Sign out</button>
        </>
      ) : (
        <div className="empty-state-card compact-empty">
          <p>{profileLoading ? 'Loading your profile…' : 'Your profile could not be loaded.'}</p>
          {error && <p className="owner-form-error" role="alert">{error}</p>}
        </div>
      )}
      <CustomerBottomNav />
    </motion.main>
  )
}

function ProductDetailPage({
  products,
  session,
  onAddToCart,
  onToggleFavorite,
  favoriteIds,
  favoritesError,
  onReviewsChanged,
  reviewsOnly = false,
}: {
  products: Product[]
  session: AccountSession
  onAddToCart: (product: Product, quantity: number) => boolean
  onToggleFavorite: (productId: number) => Promise<boolean>
  favoriteIds: number[]
  favoritesError: string
  onReviewsChanged: () => void
  reviewsOnly?: boolean
}) {
  const navigate = useNavigate()
  const { id } = useParams()
  const productId = Number(id)
  const [product, setProduct] = useState<Product | null>(() => products.find((item) => item.id === productId) ?? null)
  const [recommendations, setRecommendations] = useState<Product[]>([])
  const [productLoading, setProductLoading] = useState(true)
  const [productError, setProductError] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [reviews, setReviews] = useState<ProductReview[]>([])
  const [averageRating, setAverageRating] = useState(0)
  const [reviewCount, setReviewCount] = useState(0)
  const [ratingDistribution, setRatingDistribution] = useState<Record<string, number>>({})
  const [canReview, setCanReview] = useState(false)
  const [ownReview, setOwnReview] = useState<{ orderId: number | null; rating: number; comment: string } | null>(null)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [reviewMessage, setReviewMessage] = useState('')
  const [reviewSaving, setReviewSaving] = useState(false)
  const [cartActionError, setCartActionError] = useState('')
  const [stockAlertSaving, setStockAlertSaving] = useState(false)
  const [stockAlertMessage, setStockAlertMessage] = useState('')
  const [refillReminderDate, setRefillReminderDate] = useState(() => {
    const date = new Date()
    date.setDate(date.getDate() + 30)
    return date.toISOString().slice(0, 10)
  })
  const [refillIntervalDays, setRefillIntervalDays] = useState(30)
  const [refillSaving, setRefillSaving] = useState(false)
  const [refillMessage, setRefillMessage] = useState('')
  const [today] = useState(() => new Date().toISOString().slice(0, 10))

  useEffect(() => {
    let cancelled = false
    const loadProduct = async () => {
      if (!Number.isSafeInteger(productId) || productId < 1) {
        setProduct(null)
        setProductLoading(false)
        return
      }
      setProductLoading(true)
      setProductError('')
      try {
        const response = await apiFetch(`/api/medicines/${productId}`)
        const result = await response.json() as {
          medicine?: Product & {
            availableStock: number
            availabilityReason: string | null
            warnings: string[]
            manufacturer: string | null
            batchNumber: string | null
            expiryDate: string | null
          }
          recommendations?: Product[]
          error?: string
        }
        if (!response.ok || !result.medicine) throw new Error(result.error || 'Could not load this medicine.')
        const medicine = result.medicine
        if (cancelled) return
        setProduct({ ...medicine, stock: medicine.availableStock, image: medicine.imageUrl || '/pharma-plus-icon.png' } as Product)
        setRecommendations(result.recommendations ?? [])
      } catch (requestError) {
        if (!cancelled) {
          setProductError(requestError instanceof Error ? requestError.message : 'Could not load this medicine.')
          setProduct(null)
        }
      } finally {
        if (!cancelled) setProductLoading(false)
      }
    }
    // Load the authoritative scoped medicine record, not only the browse-card summary.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadProduct()
    return () => { cancelled = true }
  }, [productId])

  useEffect(() => {
    let cancelled = false
    const loadReviews = async () => {
      if (!Number.isSafeInteger(productId) || productId < 1) return
      try {
        const [reviewsResponse, eligibilityResponse] = await Promise.all([
          apiFetch(`/api/catalog/medicines/${productId}/reviews`),
          authenticatedApiFetch(`/api/customer/medicines/${productId}/review-eligibility`, session.token),
        ])
        const [reviewResult, eligibilityResult] = await Promise.all([reviewsResponse.json(), eligibilityResponse.json()])
        if (!reviewsResponse.ok) throw new Error(reviewResult.error || 'Could not load product reviews.')
        if (!eligibilityResponse.ok) throw new Error(eligibilityResult.error || 'Could not check your delivered orders.')
        if (cancelled) return
        setReviews(reviewResult.reviews)
        setAverageRating(reviewResult.rating)
        setReviewCount(reviewResult.reviewCount)
        setRatingDistribution(reviewResult.ratingDistribution ?? {})
        setCanReview(eligibilityResult.eligible)
        setOwnReview(eligibilityResult.review)
        if (eligibilityResult.review) {
          setReviewRating(eligibilityResult.review.rating)
          setReviewComment(eligibilityResult.review.comment)
        }
        setReviewError('')
      } catch (requestError) {
        if (!cancelled) setReviewError(requestError instanceof Error ? requestError.message : 'Could not load product reviews.')
      }
    }
    // Load persisted customer reviews and verify eligibility from delivered orders.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadReviews()
    return () => { cancelled = true }
  }, [productId, session.token])

  const submitReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!product) return
    setReviewSaving(true)
    setReviewError('')
    setReviewMessage('')
    try {
      const response = await authenticatedApiFetch(`/api/customer/medicines/${product.id}/reviews`, session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save your review.')
      setOwnReview({ orderId: result.orderId, rating: result.rating, comment: result.comment })
      setReviewRating(result.rating)
      setReviewComment(result.comment)
      setReviewMessage(ownReview ? 'Your verified-purchase review was updated.' : 'Thanks — your verified-purchase review was saved.')
      onReviewsChanged()
      const reviewsResponse = await apiFetch(`/api/catalog/medicines/${product.id}/reviews`)
      const reviewsResult = await reviewsResponse.json()
      if (!reviewsResponse.ok) throw new Error(reviewsResult.error || 'Your review was saved, but the list could not be refreshed.')
      setReviews(reviewsResult.reviews)
      setAverageRating(reviewsResult.rating)
      setReviewCount(reviewsResult.reviewCount)
      setRatingDistribution(reviewsResult.ratingDistribution ?? {})
    } catch (requestError) {
      setReviewError(requestError instanceof Error ? requestError.message : 'Could not save your review.')
    } finally {
      setReviewSaving(false)
    }
  }

  const addProductToCart = (buyNow = false) => {
    if (!product) return
    setCartActionError('')
    if (!onAddToCart(product, quantity)) {
      setCartActionError('Could not add this item. Check available stock and make sure your cart is from the same pharmacy.')
      return
    }
    navigate(buyNow ? '/checkout' : '/cart')
  }

  const saveStockAlert = async () => {
    if (!product) return
    setStockAlertSaving(true)
    setStockAlertMessage('')
    setCartActionError('')
    try {
      const response = await authenticatedApiFetch('/api/me/stock-alerts', session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ medicineId: product.id }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save the stock alert.')
      setStockAlertMessage('Stock alert saved. We will notify you once this medicine is available. You can cancel it from your profile.')
    } catch (requestError) {
      setCartActionError(requestError instanceof Error ? requestError.message : 'Could not save the stock alert.')
    } finally {
      setStockAlertSaving(false)
    }
  }

  const saveRefillReminder = async () => {
    if (!product) return
    setRefillSaving(true)
    setRefillMessage('')
    setCartActionError('')
    try {
      const response = await authenticatedApiFetch('/api/me/reminders', session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          medicineId: product.id,
          pharmacyId: product.pharmacyId,
          nextReminderDate: refillReminderDate,
          intervalDays: refillIntervalDays,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save the refill reminder.')
      setRefillMessage('Refill reminder saved. It provides an opt-in reminder only and never places an order.')
    } catch (requestError) {
      setCartActionError(requestError instanceof Error ? requestError.message : 'Could not save the refill reminder.')
    } finally {
      setRefillSaving(false)
    }
  }

  if (productLoading) {
    return <main className="screen"><div className="empty-state-card compact-empty">Loading medicine details…</div></main>
  }
  if (!product) {
    return (
      <div className="empty-state-card">
        <h2>Medicine unavailable</h2>
        <p>{productError || 'This medicine may no longer be available.'}</p>
        <button className="accept-action" onClick={() => navigate('/')}>Back to medicines</button>
      </div>
    )
  }
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }} className={reviewsOnly ? 'screen details-screen reviews-only-screen' : 'screen details-screen'}>
      <header className="topbar detail-topbar">
        <BackButton fallback="/" />
        {reviewsOnly ? <h2>Medicine Reviews</h2> : null}
        <button type="button" className={favoriteIds.includes(product.id) ? 'icon-button light selected' : 'icon-button light'} aria-label={favoriteIds.includes(product.id) ? 'Remove from favorites' : 'Add to favorites'} onClick={() => void onToggleFavorite(product.id)}>
          <Heart className="icon" />
        </button>
      </header>

      <div className="image-stage">
        <img src={product.image} alt={product.name} />
      </div>

      <motion.div layout className="detail-sheet">
        <div className="detail-header-row">
          <div>
            <h2>{product.name}</h2>
            <small>{product.pack}</small>
            <p className="detail-pharmacy-name"><MapPin className="icon" /> {product.pharmacyName}</p>
            <p>{[product.brandName, product.genericName, product.strength, product.dosageForm].filter(Boolean).join(' · ') || 'Product identity details not recorded'}</p>
            {product.manufacturer && <p>Manufacturer: {product.manufacturer}</p>}
            {product.batchNumber && <p>Batch: {product.batchNumber}</p>}
            {product.expiryDate && <p>Expiry: {product.expiryDate.slice(0, 10)}</p>}
          </div>
          <div className="rating-badge">
            <Star className="star-icon" />
            {reviewCount ? averageRating.toFixed(1) : 'New'}{reviewCount > 0 && <small>{reviewCount}</small>}
          </div>
        </div>

        <div className="price-row">
          <strong>₹{product.price.toLocaleString('en-IN')}</strong>
          <div className="quantity-control">
            <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Decrease quantity" disabled={quantity <= 1 || !product.available}>
              <Minus className="icon" />
            </button>
            <span>{quantity}</span>
            <button type="button" onClick={() => setQuantity((value) => Math.min(product.stock, value + 1))} aria-label="Increase quantity" disabled={!product.available || quantity >= product.stock}>
              <Plus className="icon" />
            </button>
          </div>
        </div>

        <div className="tablet-strip-wrap">
          <div className="tablet-strip-header">
            <span>Quantity</span>
            <span>{quantity} pack(s)</span>
          </div>
          <p>{product.packQuantity && product.packUnit
            ? `${quantity * product.packQuantity} ${product.packUnit} total`
            : 'Pack-to-unit conversion is unavailable until pack dimensions are recorded.'}</p>
        </div>

        {!product.available && (
          <>
            <p className="owner-form-error" role="status">
              {product.availabilityReason === 'expired' || product.availabilityReason === 'expired_batches'
                ? 'Unavailable: expired medicine stock is excluded from sellable inventory.'
                : product.availabilityReason === 'inactive'
                  ? 'Unavailable: this pharmacy listing is inactive.'
                  : 'Currently out of stock.'}
            </p>
            <button type="button" className="primary-cta secondary-cta" disabled={stockAlertSaving} onClick={() => void saveStockAlert()}>
              {stockAlertSaving ? 'Saving stock alert…' : 'Notify me when back in stock'}
            </button>
            {stockAlertMessage && <p className="verification-success" role="status">{stockAlertMessage}</p>}
          </>
        )}
        {product.warnings?.map((warning) => <p className="compare-location-notice" key={warning} role="note">{warning}</p>)}
        <section className="profile-edit-card refill-reminder-card" aria-label="Refill reminder">
          <div className="profile-edit-heading">
            <span className="location-editor-icon"><BellRing className="icon" /></span>
            <div><h3>Refill reminder</h3><p>Set a personal reminder. This will not order medicine or provide dosing advice.</p></div>
          </div>
          <div className="profile-input-grid">
            <label>First reminder date<input type="date" value={refillReminderDate} min={today} onChange={(event) => setRefillReminderDate(event.target.value)} /></label>
            <label>Repeat every<select value={refillIntervalDays} onChange={(event) => setRefillIntervalDays(Number(event.target.value))}>
              {[7, 14, 30, 60, 90, 180, 365].map((days) => <option key={days} value={days}>{days} day(s)</option>)}
            </select></label>
          </div>
          <button type="button" className="primary-cta secondary-cta" disabled={refillSaving} onClick={() => void saveRefillReminder()}>
            {refillSaving ? 'Saving reminder…' : 'Save refill reminder'}
          </button>
          {refillMessage && <p className="verification-success" role="status">{refillMessage}</p>}
        </section>
        <div className="description-block">
          <div className="section-header compact">
            <h3>Description</h3>
          </div>
          <p>{product.description || 'Product information has not been added yet.'}</p>
        </div>
        {!reviewsOnly && (
          <>
            <div className="product-detail-actions">
              <button type="button" className="primary-cta secondary-cta" disabled={!product.available || product.stock < 1} onClick={() => addProductToCart()}>
                <ShoppingBag className="icon" /> Add to cart
              </button>
              <button type="button" className="primary-cta" disabled={!product.available || product.stock < 1} onClick={() => addProductToCart(true)}>
                Buy now <ArrowUpRight className="icon" />
              </button>
              <button type="button" className="primary-cta secondary-cta product-detail-compare" disabled={!product.available || product.stock < 1} onClick={() => navigate(`/compare/${product.id}`, { state: { quantity } })}>
                Compare prices & choose pharmacy
              </button>
            </div>
            {cartActionError && <p className="owner-form-error" role="alert">{cartActionError}</p>}
          </>
        )}
        {favoritesError && <p className="owner-form-error" role="alert">{favoritesError}</p>}
        <section className="product-review-section">
          <div className="product-review-product"><img src={product.image} alt="" /><div><strong>{product.name}</strong><span>{product.pharmacyName}</span></div><span className={canReview ? 'order-status-pill delivered' : 'order-status-pill pending'}>{canReview ? 'Delivered' : 'Not delivered'}</span></div>
          <header className="product-review-heading"><div><h3>Customer reviews</h3><p>{reviewCount ? `${averageRating.toFixed(1)} average · ${reviewCount} verified reviews` : 'Be the first to share a verified-purchase review.'}</p></div><button type="button" onClick={() => navigate(`/product/${product.id}/reviews`)}>See all</button></header>
          <div className="rating-distribution" aria-label="Public rating distribution">
            {[5, 4, 3, 2, 1].map((stars) => {
              const count = ratingDistribution[String(stars)] ?? 0
              const percentage = reviewCount ? (count / reviewCount) * 100 : 0
              return (
                <div key={stars} className="rating-distribution-row">
                  <span>{stars} <Star className="star-icon" /></span>
                  <div role="progressbar" aria-label={`${stars}-star reviews`} aria-valuenow={count} aria-valuemin={0} aria-valuemax={reviewCount}>
                    <i style={{ width: `${percentage}%` }} />
                  </div>
                  <small>{count}</small>
                </div>
              )
            })}
          </div>
          {reviewError && <p className="owner-form-error" role="alert">{reviewError}</p>}
          {reviewMessage && <p className="success-message" role="status">{reviewMessage}</p>}
          {canReview ? (
            <form className="product-review-form" onSubmit={submitReview}>
              <span>Rate your delivered medicine</span>
              <div className="review-star-picker">{[1, 2, 3, 4, 5].map((rating) => (
                <button type="button" key={rating} aria-label={`Rate ${rating} out of 5 stars`} aria-pressed={reviewRating === rating} data-filled={reviewRating >= rating} onClick={() => setReviewRating(rating)}><Star className="star-icon" /></button>
              ))}</div>
              <textarea rows={3} maxLength={500} placeholder="Share a helpful comment (optional)" value={reviewComment} onChange={(event) => setReviewComment(event.target.value)} />
              <button type="submit" className="accept-action" disabled={reviewSaving}>{reviewSaving ? 'Saving…' : ownReview ? 'Update review' : 'Post review'}</button>
            </form>
          ) : <p className="review-eligibility-note">Reviews are available after this medicine is delivered in one of your orders.</p>}
          <div className="product-review-list">{reviews.map((review) => (
            <article className="product-review-card" key={review.id}>
              <div><strong>{review.customerName}</strong><span>{new Date(review.createdAt).toLocaleDateString()}</span></div>
              {review.verifiedPurchase && <span className="verified-review-badge">Verified purchase</span>}
              <p>{Array.from({ length: review.rating }, () => '★').join('')}</p>
              {review.comment && <small>{review.comment}</small>}
            </article>
          ))}</div>
        </section>
        <section className="recommended-products">
          <h3>More in {product.category} at {product.pharmacyName}</h3>
          {recommendations.length ? (
            <div className="recommended-product-row">{recommendations.map((item) => (
              <button type="button" className="recommended-product-card" key={item.id} onClick={() => navigate(`/product/${item.id}`)}>
                <img src={item.imageUrl || '/pharma-plus-icon.png'} alt="" />
                <span><strong>{item.name}</strong><small>{item.pack} · ₹{item.price.toLocaleString('en-IN')}</small></span>
              </button>
            ))}</div>
          ) : <p>No other in-stock products in this category at this pharmacy.</p>}
        </section>
      </motion.div>
    </motion.div>
  )
}

function CheckoutPage({
  cart,
  cartError,
  session,
  paymentMethod,
  setPaymentMethod,
  onClearCart,
}: {
  cart: CartItem[]
  cartError: string
  session: AccountSession
  paymentMethod: string
  setPaymentMethod: (method: string) => void
  onClearCart: () => void
}) {
  const navigate = useNavigate()
  const [addresses, setAddresses] = useState<CustomerAddress[]>([])
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null)
  const [fulfillmentMethod, setFulfillmentMethod] = useState<'delivery' | 'pickup'>('delivery')
  const [discountCode, setDiscountCode] = useState('')
  const [quote, setQuote] = useState<CheckoutQuote | null>(null)
  const [quoteRequestKey, setQuoteRequestKey] = useState('')
  const [addressLoading, setAddressLoading] = useState(true)
  const [quoteLoading, setQuoteLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(cartError)
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([])
  const [selectedPrescriptionId, setSelectedPrescriptionId] = useState<number | null>(null)
  const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null)
  const [prescriptionError, setPrescriptionError] = useState('')
  const [prescriptionMessage, setPrescriptionMessage] = useState('')
  const [uploadingPrescription, setUploadingPrescription] = useState(false)
  const [upiQrImageUrl, setUpiQrImageUrl] = useState('')
  const [upiQrStatus, setUpiQrStatus] = useState<'idle' | 'loading' | 'ready' | 'missing' | 'error'>('idle')
  const [upiQrError, setUpiQrError] = useState('')
  const prescriptionFileInput = useRef<HTMLInputElement>(null)
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const upiQrPharmacyId = cart[0]?.pharmacy_id ?? null
  const selectedAddress = addresses.find((address) => address.id === selectedAddressId) ?? null
  const restrictedItems = cart.filter((item) => item.prescriptionRequired)
  const requiredMedicineIds = restrictedItems.map((item) => item.id)
  const eligiblePrescriptions = prescriptions.filter((prescription) =>
    prescription.status === 'approved' &&
    prescription.documentAvailable &&
    prescription.validUntil !== null &&
    prescription.validUntil >= today &&
    restrictedItems.every((item) => {
      const approval = prescription.items.find((entry) => entry.medicineId === item.id)
      return approval !== undefined && approval.remainingQuantity >= item.quantity
    }),
  )
  const selectedPrescription = eligiblePrescriptions.find((entry) => entry.id === selectedPrescriptionId) ?? null
  const checkoutPayload = () => ({
    items: cart.map((item) => ({
      medicineId: item.id,
      pharmacy_id: item.pharmacy_id,
      quantity: item.quantity,
      ...(item.prescriptionRequired && selectedPrescription ? { prescriptionId: selectedPrescription.id } : {}),
    })),
    paymentMethod,
    fulfillmentMethod,
    ...(fulfillmentMethod === 'delivery' ? { addressId: selectedAddressId } : {}),
    discountCode: discountCode.trim() || null,
  })
  const currentQuoteRequestKey = JSON.stringify(checkoutPayload())
  const activeQuote = quote && quoteRequestKey === currentQuoteRequestKey ? quote : null
  const loadPrescriptions = useCallback(async () => {
    const response = await authenticatedApiFetch('/api/me/prescriptions', session.token)
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Could not load your prescription status.')
    setPrescriptions(result as PrescriptionRecord[])
  }, [session.token])

  useEffect(() => {
    let cancelled = false
    const loadAddresses = async () => {
      try {
        const response = await authenticatedApiFetch('/api/me/addresses', session.token)
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Could not load your saved addresses.')
        const savedAddresses = result.addresses as CustomerAddress[]
        if (!cancelled) {
          setAddresses(savedAddresses)
          setSelectedAddressId((current) => current ?? savedAddresses.find((address) => address.isDefault)?.id ?? savedAddresses[0]?.id ?? null)
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load your saved addresses.')
      } finally {
        if (!cancelled) setAddressLoading(false)
      }
    }
    // oxlint-disable-next-line react/set-state-in-effect
    void loadAddresses()
    return () => { cancelled = true }
  }, [session.token])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        await loadPrescriptions()
      } catch (requestError) {
        if (!cancelled) setPrescriptionError(requestError instanceof Error ? requestError.message : 'Could not load your prescription status.')
      }
    }
    void load()
    return () => { cancelled = true }
  }, [loadPrescriptions])

  useEffect(() => {
    if (paymentMethod !== 'UPI Payment' || upiQrPharmacyId === null) return
    let cancelled = false
    let objectUrl: string | null = null
    const loadUpiQr = async () => {
      setUpiQrImageUrl('')
      setUpiQrError('')
      setUpiQrStatus('loading')
      try {
        const response = await apiFetch(`/api/pharmacies/${upiQrPharmacyId}/upi-qr`)
        if (response.status === 404) {
          if (!cancelled) {
            setUpiQrStatus('missing')
            setUpiQrError('This pharmacy has not added a UPI QR code. Choose Cash on Delivery or contact the pharmacy.')
          }
          return
        }
        if (!response.ok) throw new Error('Could not load this pharmacy’s UPI QR code.')
        const image = await response.blob()
        if (!image.type.startsWith('image/')) throw new Error('The saved UPI QR is not a valid image.')
        objectUrl = URL.createObjectURL(image)
        if (cancelled) {
          URL.revokeObjectURL(objectUrl)
          return
        }
        setUpiQrImageUrl(objectUrl)
        setUpiQrStatus('ready')
      } catch (requestError) {
        if (!cancelled) {
          setUpiQrStatus('error')
          setUpiQrError(requestError instanceof Error ? requestError.message : 'Could not load this pharmacy’s UPI QR code.')
        }
      }
    }
    // Load only the QR belonging to the pharmacy represented by this single-pharmacy cart.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadUpiQr()
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [paymentMethod, upiQrPharmacyId])

  const uploadPrescription = async () => {
    if (!prescriptionFile) {
      setPrescriptionError('Choose a PDF, JPEG, or PNG prescription first.')
      return
    }
    if (prescriptionFile.size > 5 * 1024 * 1024) {
      setPrescriptionError('Prescription files must be 5 MB or smaller.')
      return
    }
    setUploadingPrescription(true)
    setPrescriptionError('')
    setPrescriptionMessage('')
    try {
      const formData = new FormData()
      formData.append('file', prescriptionFile)
      formData.append('items', JSON.stringify(restrictedItems.map((item) => ({
        medicineId: item.id,
        quantity: item.quantity,
      }))))
      const response = await authenticatedApiFetch('/api/me/prescriptions', session.token, {
        method: 'POST',
        body: formData,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not upload your prescription.')
      setPrescriptionMessage(`Document uploaded for pharmacist review (reference #${result.id}). Restricted items stay blocked until approved.`)
      setPrescriptionFile(null)
      if (prescriptionFileInput.current) prescriptionFileInput.current.value = ''
      try {
        await loadPrescriptions()
      } catch (refreshError) {
        setPrescriptionError(refreshError instanceof Error ? `Upload succeeded, but status could not refresh: ${refreshError.message}` : 'Upload succeeded, but prescription status could not refresh.')
      }
    } catch (requestError) {
      setPrescriptionError(requestError instanceof Error ? requestError.message : 'Could not upload your prescription.')
    } finally {
      setUploadingPrescription(false)
    }
  }

  const requestQuote = async () => {
    setQuoteLoading(true)
    setError('')
    setQuote(null)
    setQuoteRequestKey('')
    const payload = checkoutPayload()
    const requestKey = JSON.stringify(payload)
    try {
      const response = await authenticatedApiFetch('/api/checkout/quote', session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) {
        const corrections = Array.isArray(result.corrections)
          ? result.corrections.map((item: { name?: string; requestedQuantity: number; availableQuantity: number }) =>
            `${item.name || 'Medicine'}: requested ${item.requestedQuantity}, available ${item.availableQuantity}`).join('; ')
          : ''
        throw new Error([result.error || 'Could not confirm current prices and stock.', corrections].filter(Boolean).join(' '))
      }
      setQuote(result as CheckoutQuote)
      setQuoteRequestKey(requestKey)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not confirm current prices and stock.')
    } finally {
      setQuoteLoading(false)
    }
  }

  const placeOrder = async () => {
    setSaving(true)
    setError('')
    try {
      if (!activeQuote) throw new Error('Request a confirmed quote before placing your order.')
      const idempotencyKey = getOrderIdempotencyKey(session.user.id, cart, paymentMethod)
      const requestBody = {
        ...checkoutPayload(),
        quoteId: activeQuote.quoteId,
      }
      const response = await authenticatedApiFetch('/api/orders', session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(requestBody),
      })
      const result = await response.json()
      if (!response.ok) {
        if (result.quote) {
          setQuote(result.quote as CheckoutQuote)
          setQuoteRequestKey(currentQuoteRequestKey)
        } else {
          setQuote(null)
          setQuoteRequestKey('')
        }
        throw new Error(result.error || 'Could not place your order.')
      }
      clearOrderIdempotencyKey(session.user.id, cart, paymentMethod, idempotencyKey)
      onClearCart()
      navigate(`/orders/${(result as CustomerOrder).id}`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not place your order.')
    } finally {
      setSaving(false)
    }
  }

  if (!cart.length) {
    return (
      <div className="empty-state-card checkout-empty">
        <BackButton fallback="/" />
        <ShoppingBag className="empty-state-icon" />
        <h2>Your cart is empty</h2>
        <p>Choose medicines from one pharmacy to continue.</p>
        <button type="button" className="accept-action" onClick={() => navigate('/')}>Browse medicines</button>
      </div>
    )
  }

  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }} className="screen checkout-screen">
      <header className="topbar checkout-topbar">
        <BackButton fallback="/" />
        <h2>Checkout</h2>
        <span className="checkout-step-label">SECURE CHECKOUT</span>
      </header>

      <div className="cart-summary-card">
        <div className="checkout-section-heading"><span className="checkout-section-icon"><User className="icon" /></span><div><h3>Delivery contact</h3><p>Confirm the details for this order.</p></div></div>
        <div className="checkout-contact-card">
          <div><span className="meta-label">Name</span><strong>{session.user.fullName}</strong></div>
          <div><span className="meta-label">Phone</span><strong>{(fulfillmentMethod === 'delivery' ? selectedAddress?.contactPhone : null) || session.user.phone || 'Add a phone number in your profile'}</strong></div>
        </div>
        <div className="checkout-section-heading"><span className="checkout-section-icon"><PackageCheck className="icon" /></span><div><h3>Fulfillment</h3><p>Choose delivery or collect your order from the pharmacy.</p></div></div>
        <div className="payment-stack" role="group" aria-label="Fulfillment method">
          <button type="button" className={fulfillmentMethod === 'delivery' ? 'payment-option selected' : 'payment-option'} onClick={() => { setQuote(null); setFulfillmentMethod('delivery') }} aria-pressed={fulfillmentMethod === 'delivery'}>
            <span>Delivery</span>{fulfillmentMethod === 'delivery' ? <Check className="icon" /> : <span className="dot" />}
          </button>
          <button type="button" className={fulfillmentMethod === 'pickup' ? 'payment-option selected' : 'payment-option'} onClick={() => { setQuote(null); setFulfillmentMethod('pickup') }} aria-pressed={fulfillmentMethod === 'pickup'}>
            <span>Pharmacy pickup</span>{fulfillmentMethod === 'pickup' ? <Check className="icon" /> : <span className="dot" />}
          </button>
        </div>
        {fulfillmentMethod === 'delivery' ? (
          <>
            <div className="checkout-section-heading"><span className="checkout-section-icon"><MapPin className="icon" /></span><div><h3>Delivery address</h3><p>Select one of your saved destinations.</p></div></div>
            {addressLoading ? <p className="profile-empty-location">Loading saved addresses…</p> : addresses.length ? (
              <div className="checkout-address-options">
                {addresses.map((address) => (
                  <label className={selectedAddressId === address.id ? 'checkout-address-option selected' : 'checkout-address-option'} key={address.id}>
                    <input type="radio" name="delivery-address" value={address.id} checked={selectedAddressId === address.id} onChange={() => { setQuote(null); setSelectedAddressId(address.id) }} />
                    <span><strong>{address.label}{address.isDefault ? ' · Default' : ''}</strong><small>{formatCustomerAddress(address)}</small>{address.contactPhone && <small>Contact: {address.contactPhone}</small>}</span>
                  </label>
                ))}
              </div>
            ) : <p className="profile-empty-location">No saved delivery address. Add one in your profile before ordering.</p>}
            <button type="button" className="text-action" onClick={() => navigate('/profile')}>Manage saved addresses</button>
          </>
        ) : <p className="profile-empty-location">No delivery address is needed for pickup. The quote will verify current pickup availability.</p>}
        <label className="checkout-discount-field">Discount code (optional)
          <input value={discountCode} maxLength={60} autoComplete="off" placeholder="Enter a promo code" onChange={(event) => { setQuote(null); setDiscountCode(event.target.value) }} />
        </label>
        {restrictedItems.length > 0 && (
          <section className="checkout-prescription-card" aria-label="Prescription approval">
            <div className="checkout-section-heading"><span className="checkout-section-icon"><ClipboardList className="icon" /></span><div><h3>Prescription approval required</h3><p>Restricted medicines cannot be quoted or ordered until an authorized pharmacist approves a valid prescription.</p></div></div>
            <div className="prescription-required-items">
              {restrictedItems.map((item) => <p key={item.id}><strong>{item.name}</strong> · {item.quantity} pack(s)</p>)}
            </div>
            {eligiblePrescriptions.length ? (
              <label className="checkout-discount-field">Approved prescription
                <select value={selectedPrescription?.id ?? ''} onChange={(event) => {
                  setQuote(null)
                  setSelectedPrescriptionId(event.target.value ? Number(event.target.value) : null)
                }}>
                  <option value="">Choose an approved document</option>
                  {eligiblePrescriptions.map((prescription) => (
                    <option key={prescription.id} value={prescription.id}>
                      Prescription #{prescription.id} · valid through {prescription.validUntil}
                    </option>
                  ))}
                </select>
              </label>
            ) : <p className="profile-empty-location">No current approved prescription covers every restricted item and requested quantity.</p>}
            <label className="prescription-file-field">Upload prescription (PDF, JPEG, or PNG · up to 5 MB)
              <input
                ref={prescriptionFileInput}
                type="file"
                accept="application/pdf,image/jpeg,image/png"
                onChange={(event) => {
                  setPrescriptionFile(event.target.files?.[0] ?? null)
                  setPrescriptionError('')
                  setPrescriptionMessage('')
                }}
              />
            </label>
            <p className="prescription-privacy-note">Documents are malware-scanned, encrypted, and stored outside public assets. They are never exposed through a public URL. Uploads fail closed if secure storage or malware screening is unavailable.</p>
            <button type="button" className="accept-action" disabled={!prescriptionFile || uploadingPrescription} onClick={() => void uploadPrescription()}>
              {uploadingPrescription ? 'Scanning and securely uploading…' : 'Upload for pharmacist review'}
            </button>
            {prescriptionMessage && <p className="verification-success" role="status">{prescriptionMessage}</p>}
            {prescriptionError && <p className="owner-form-error" role="alert">{prescriptionError}</p>}
            {prescriptions.filter((prescription) => prescription.items.some((item) => requiredMedicineIds.includes(item.medicineId))).map((prescription) => (
              <article className="prescription-history-card" key={prescription.id}>
                <strong>Prescription #{prescription.id} · {prescription.status.replace('_', ' ')}</strong>
                <span>Submitted {new Date(prescription.submittedAt).toLocaleDateString()}</span>
                {prescription.reviewReason && <small>Pharmacist note: {prescription.reviewReason}</small>}
                {!prescription.documentAvailable && <small>Document deleted under the retention policy.</small>}
              </article>
            ))}
          </section>
        )}
        <div className="checkout-section-heading"><span className="checkout-section-icon"><PackageCheck className="icon" /></span><div><h3>Order summary</h3><p>{cart.reduce((sum, item) => sum + item.quantity, 0)} pack(s)</p></div></div>
        {activeQuote ? (
          <section className="checkout-quote" aria-label="Confirmed price quote">
            <p className="checkout-quote-title">Current confirmed price · {activeQuote.pharmacyName}</p>
            {activeQuote.items.map((item) => (
              <div className="checkout-quote-line" key={item.medicineId}>
                <span>
                  <strong>{item.name} × {item.quantity} pack(s)</strong>
                  <small>₹{item.unitPrice.toLocaleString('en-IN')} per pack · {item.availableQuantity} pack(s) currently available</small>
                  {item.baseUnitQuantity !== null && <small>{item.baseUnitQuantity} {item.packUnit} total ({item.packQuantity} per pack)</small>}
                  {item.prescriptionRequired && <small>Approved prescription #{item.prescriptionId} · valid through {item.prescriptionValidUntil}</small>}
                  {item.discountAmount > 0 && <small>Discount −₹{item.discountAmount.toLocaleString('en-IN')} · tax {item.taxRate}%</small>}
                </span>
                <strong>₹{item.lineTotal.toLocaleString('en-IN')}</strong>
              </div>
            ))}
            <div className="summary-row"><span>Subtotal</span><strong>₹{activeQuote.subtotal.toLocaleString('en-IN')}</strong></div>
            {activeQuote.discountAmount > 0 && <div className="summary-row"><span>Discount{activeQuote.discountCode ? ` (${activeQuote.discountCode})` : ''}</span><strong>−₹{activeQuote.discountAmount.toLocaleString('en-IN')}</strong></div>}
            <div className="summary-row"><span>Tax (pharmacy GST)</span><strong>₹{activeQuote.taxAmount.toLocaleString('en-IN')}</strong></div>
            <div className="summary-row"><span>{activeQuote.fulfillmentMethod === 'pickup' ? 'Pickup fee' : 'Delivery fee'}</span><strong>₹{activeQuote.deliveryFee.toLocaleString('en-IN')}</strong></div>
            <div className="summary-row total"><span>Confirmed total</span><strong>₹{activeQuote.total.toLocaleString('en-IN')}</strong></div>
            <p className="checkout-quote-expiry">Quote expires {new Date(activeQuote.expiresAt).toLocaleTimeString()}.</p>
          </section>
        ) : (
          <p className="checkout-quote-prompt">Cart prices are estimates. Request a live quote to confirm current prices, batch-backed stock, tax, discounts, and fulfillment fees.</p>
        )}
        <div className="checkout-section-heading"><span className="checkout-section-icon"><ShoppingBag className="icon" /></span><div><h3>Payment method</h3><p>Choose how you would like to pay.</p></div></div>
        <div className="payment-stack">
          {['Cash on Delivery', 'UPI Payment'].map((option) => (
            <button
              type="button"
              key={option}
              className={paymentMethod === option ? 'payment-option selected' : 'payment-option'}
              onClick={() => { setQuote(null); setPaymentMethod(option) }}
              aria-pressed={paymentMethod === option}
            >
              <span>{option}</span>
              {paymentMethod === option ? <Check className="icon" /> : <span className="dot" />}
            </button>
          ))}
        </div>
        {paymentMethod === 'UPI Payment' && (
          <section className="upi-checkout-panel" aria-live="polite">
            <h4>Pay {cart[0]?.pharmacyName} with UPI</h4>
            {upiQrStatus === 'loading' && <p>Loading this pharmacy’s QR code…</p>}
            {upiQrStatus === 'ready' && (
              <>
                <img src={upiQrImageUrl} alt={`UPI payment QR for ${cart[0]?.pharmacyName}`} />
                <p>{activeQuote ? `Confirm ₹${activeQuote.total.toLocaleString('en-IN')} in your UPI app.` : 'Get a confirmed total before paying.'}</p>
              </>
            )}
            {(upiQrStatus === 'missing' || upiQrStatus === 'error') && <p className="owner-form-error" role="alert">{upiQrError}</p>}
            <p>Verify the pharmacy and amount in your UPI app. Payment remains pending until verified by a payment gateway.</p>
          </section>
        )}
        {error && <p className="owner-form-error" role="alert">{error}</p>}
        <button
          type="button"
          className="primary-cta dark"
          disabled={saving || quoteLoading || addressLoading ||
            (fulfillmentMethod === 'delivery' && !selectedAddress) ||
            (restrictedItems.length > 0 && !selectedPrescription) ||
            (paymentMethod === 'UPI Payment' && activeQuote !== null && upiQrStatus !== 'ready')}
          onClick={() => void (activeQuote ? placeOrder() : requestQuote())}
        >
          {quoteLoading ? 'Checking current prices and stock…' : saving ? 'Placing order…' : activeQuote ? 'Confirm quote and place order' : 'Get confirmed total'}
        </button>
      </div>
    </motion.div>
  )
}

function WelcomePage() {
  const navigate = useNavigate()

  return (
    <main className="welcome-page">
      <div className="welcome-brand">
        <div className="brand-mark">P+</div>
        <h1>Pharma <span>Plus</span></h1>
        <p>Your local pharmacy marketplace</p>
      </div>
      <div className="welcome-illustration" aria-hidden="true">
        <span className="welcome-leaf leaf-one" />
        <span className="welcome-leaf leaf-two" />
        <div className="welcome-bag"><Plus className="icon" /><small>PHARMACY</small></div>
        <span className="welcome-bottle"><Pill className="icon" /></span>
        <span className="welcome-tablet"><Pill className="icon" /></span>
      </div>
      <section className="welcome-copy">
        <h2>Medicines from<br />trusted local pharmacies</h2>
        <p>Find genuine medicines and care close to home.</p>
      </section>
      <div className="welcome-features">
        <div><Truck className="icon" /><span>Home<br />delivery</span></div>
        <div><PackageCheck className="icon" /><span>Trusted<br />pharmacies</span></div>
        <div><CircleCheck className="icon" /><span>Genuine<br />medicines</span></div>
        <div><Star className="icon" /><span>Ratings &<br />reviews</span></div>
      </div>
      <div className="welcome-actions">
        <button type="button" className="welcome-sign-in" onClick={() => navigate('/auth?mode=signin')}>
          <LogIn className="icon" /> Sign in <ArrowUpRight className="icon" />
        </button>
        <button type="button" className="welcome-sign-up" onClick={() => navigate('/account-type')}>
          <User className="icon" /> Create new account <ArrowUpRight className="icon" />
        </button>
      </div>
    </main>
  )
}

function AccountTypeSelectionPage() {
  const navigate = useNavigate()
  const [role, setRole] = useState<AccountRole>('customer')

  return (
    <main className="account-type-page">
      <header className="account-type-header">
        <BackButton fallback="/welcome" />
        <div className="brand-mark">P+</div>
        <strong>Pharma <span>Plus</span></strong>
      </header>
      <section className="account-type-copy">
        <h1>Create your account</h1>
        <p>Join Pharma Plus and get medicines delivered from trusted local pharmacies.</p>
      </section>
      <div className="account-type-options" role="group" aria-label="Choose account type">
        <button type="button" className={role === 'customer' ? 'account-type-card selected' : 'account-type-card'} aria-pressed={role === 'customer'} onClick={() => setRole('customer')}>
          <span className="account-type-icon"><User className="icon" /></span>
          <span><strong>Customer account</strong><small>Browse medicines, order from pharmacies, track delivery, and rate medicines.</small></span>
          <CircleCheck className="icon account-type-check" />
        </button>
        <button type="button" className={role === 'pharmacy_owner' ? 'account-type-card selected owner' : 'account-type-card owner'} aria-pressed={role === 'pharmacy_owner'} onClick={() => setRole('pharmacy_owner')}>
          <span className="account-type-icon"><PackageCheck className="icon" /></span>
          <span><strong>Pharmacy owner account</strong><small>Manage your pharmacy, products, inventory, orders, and deliveries.</small></span>
          <CircleCheck className="icon account-type-check" />
        </button>
      </div>
      <button type="button" className="account-type-continue" onClick={() => navigate(`/auth?mode=signup&role=${role}`)}>
        Continue <ArrowUpRight className="icon" />
      </button>
      <p className="account-type-sign-in">Already have an account? <button type="button" onClick={() => navigate(`/auth?mode=signin&role=${role}`)}>Sign in</button></p>
      <p className="account-type-sign-in">Pharmacy team member? <button type="button" onClick={() => navigate('/auth?mode=signin&role=pharmacy_staff')}>Staff sign in</button></p>
      <div className="account-type-decoration" aria-hidden="true"><Pill className="icon" /><span /></div>
    </main>
  )
}

function AuthenticationPage({
  onAuthenticated,
  connectionError,
}: {
  onAuthenticated: (session: AccountSession) => void
  connectionError: string
}) {
  const [searchParams] = useSearchParams()
  const requestedRole = searchParams.get('role')
  const [role, setRole] = useState<AccountRole>(
    requestedRole === 'admin' ? 'admin'
      : requestedRole === 'pharmacy_owner' ? 'pharmacy_owner'
        : requestedRole === 'pharmacy_staff' ? 'pharmacy_staff'
          : 'customer',
  )
  const [isSignUp, setIsSignUp] = useState(
    searchParams.get('mode') === 'signup' &&
    requestedRole !== 'admin' &&
    requestedRole !== 'pharmacy_staff',
  )
  const [form, setForm] = useState({
    fullName: '',
    pharmacyName: '',
    phone: '',
    pharmacyAddress: '',
    city: '',
    state: '',
    postalCode: '',
    drugLicenseNumber: '',
    email: '',
    password: '',
    confirmation: '',
  })
  const [requestError, setRequestError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSignUp && form.password.length < 12) {
      setRequestError('Choose a password with at least 12 characters.')
      return
    }
    if (isSignUp && form.password !== form.confirmation) {
      setRequestError('Those passwords do not match.')
      return
    }
    setBusy(true)
    setRequestError('')
    try {
      const signupBody = role === 'customer'
        ? {
          role,
          fullName: form.fullName,
          email: form.email,
          phone: form.phone,
          password: form.password,
        }
        : {
          role,
          fullName: form.fullName,
          pharmacyName: form.pharmacyName,
          email: form.email,
          phone: form.phone,
          pharmacyAddress: form.pharmacyAddress,
          city: form.city,
          state: form.state,
          postalCode: form.postalCode,
          drugLicenseNumber: form.drugLicenseNumber,
          password: form.password,
        }
      const response = await apiFetch(isSignUp ? '/api/auth/signup' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isSignUp
          ? signupBody
          : { email: form.email, password: form.password, role }),
      })
      const result = await response.json().catch(() => {
        throw new Error('The Pharma Plus API is unavailable. Restart the app with npm run dev and check the API terminal for startup errors.')
      })
      if (!response.ok) throw new Error(result.error || 'Could not sign in.')
      onAuthenticated(result as AccountSession)
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : 'Could not sign in.')
    } finally {
      setBusy(false)
    }
  }

  const setMode = (nextIsSignUp: boolean) => {
    setIsSignUp(nextIsSignUp)
    setRequestError('')
  }

  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="auth-story-brand">
          <div className="brand-mark">P+</div>
          <div><strong>Pharma Plus</strong><span>Care, closer to home</span></div>
        </div>
        <div className="auth-story-copy">
          <span className="auth-kicker"><span /> YOUR HEALTH, MADE SIMPLE</span>
          <h1>Better care starts with the right connection.</h1>
          <p>One secure account for your health essentials, or your pharmacy business.</p>
        </div>
        <div className="auth-story-card">
          <span className="auth-story-icon"><Pill className="icon" /></span>
          <div>
            <strong>Local pharmacies. Personal care.</strong>
            <p>Customers and pharmacy teams get their own space, built around what they need.</p>
          </div>
          <span className="auth-story-sparkle">✦</span>
        </div>
        <div className="auth-story-footer">Secure accounts · Pharmacy-specific inventory</div>
      </section>

      <section className="auth-panel">
        <header className="auth-panel-header">
          <BackButton fallback="/welcome" />
          <span className="auth-mobile-brand"><span className="brand-mark">P+</span> Pharma Plus</span>
          <span className="auth-step-label">{isSignUp ? 'CREATE YOUR ACCOUNT' : 'WELCOME BACK'}</span>
          <h2>{isSignUp ? 'Let’s get you started' : 'Sign in to continue'}</h2>
          <p>{isSignUp ? 'Choose how you’ll use Pharma Plus.' : 'Choose your account type to continue.'}</p>
        </header>

        <div className="auth-role-grid" aria-label="Account type">
          <button
            type="button"
            className={role === 'customer' ? 'auth-role-card selected' : 'auth-role-card'}
            aria-pressed={role === 'customer'}
            onClick={() => { setRole('customer'); setRequestError('') }}
          >
            <span className="auth-role-icon"><User className="icon" /></span>
            <span><strong>Customer</strong><small>Shop and manage your profile</small></span>
            <span className="auth-role-check">{role === 'customer' ? <Check className="icon" /> : null}</span>
          </button>
          <button
            type="button"
            className={role === 'pharmacy_owner' ? 'auth-role-card selected' : 'auth-role-card'}
            aria-pressed={role === 'pharmacy_owner'}
            onClick={() => { setRole('pharmacy_owner'); setRequestError('') }}
          >
            <span className="auth-role-icon"><PackageCheck className="icon" /></span>
            <span><strong>Pharmacy owner</strong><small>Manage your pharmacy</small></span>
            <span className="auth-role-check">{role === 'pharmacy_owner' ? <Check className="icon" /> : null}</span>
          </button>
          <button
            type="button"
            className={role === 'pharmacy_staff' ? 'auth-role-card selected' : 'auth-role-card'}
            aria-pressed={role === 'pharmacy_staff'}
            onClick={() => { setRole('pharmacy_staff'); setIsSignUp(false); setRequestError('') }}
          >
            <span className="auth-role-icon"><Users className="icon" /></span>
            <span><strong>Pharmacy staff</strong><small>Sign in with an account from your pharmacy owner</small></span>
            <span className="auth-role-check">{role === 'pharmacy_staff' ? <Check className="icon" /> : null}</span>
          </button>
          <button type="button" className={role === 'admin' ? 'auth-role-card selected' : 'auth-role-card'} aria-pressed={role === 'admin'} onClick={() => { setRole('admin'); setIsSignUp(false); setRequestError('') }}>
            <span className="auth-role-icon"><LayoutGrid className="icon" /></span>
            <span><strong>Administrator</strong><small>View platform operations</small></span>
            <span className="auth-role-check">{role === 'admin' ? <Check className="icon" /> : null}</span>
          </button>
        </div>

        <div className="auth-mode-switch" aria-label="Sign-in method">
          <button type="button" className={!isSignUp ? 'active' : ''} aria-pressed={!isSignUp} onClick={() => setMode(false)}>Sign in</button>
          {role !== 'admin' && role !== 'pharmacy_staff' && <button type="button" className={isSignUp ? 'active' : ''} aria-pressed={isSignUp} onClick={() => setMode(true)}>Create account</button>}
        </div>

        {connectionError && <p className="auth-error" role="alert">{connectionError}</p>}
        {requestError && <p className="auth-error" role="alert">{requestError}</p>}
        <form className="auth-form" onSubmit={submit}>
          {isSignUp && (
            <div className="auth-fields two-column">
              <label>
                {role === 'customer' ? 'Your name' : 'Owner name'}
                <input autoComplete="name" required minLength={2} placeholder="Full name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} />
              </label>
              {role === 'pharmacy_owner' && (
                <label>
                  Pharmacy name
                  <input required minLength={2} placeholder="Your pharmacy" value={form.pharmacyName} onChange={(event) => setForm({ ...form, pharmacyName: event.target.value })} />
                </label>
              )}
              <label>
                Phone number (10 digits){role === 'customer' ? ' (optional)' : ''}
                <input type="tel" inputMode="numeric" autoComplete="tel" maxLength={10} pattern="[6-9][0-9]{9}" required={role === 'pharmacy_owner'} placeholder="9876543210" value={form.phone} onChange={(event) => setForm({ ...form, phone: normalizeMobileNumber(event.target.value) })} />
                <small>Enter 10 digits without the +91 country code.</small>
              </label>
              {role === 'pharmacy_owner' && (
                <>
                  <label className="auth-field-wide">
                    Pharmacy address
                    <input autoComplete="street-address" placeholder="Street address" value={form.pharmacyAddress} onChange={(event) => setForm({ ...form, pharmacyAddress: event.target.value })} />
                  </label>
                  <label>
                    City
                    <input autoComplete="address-level2" placeholder="City" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
                  </label>
                  <label>
                    State
                    <input autoComplete="address-level1" placeholder="State" value={form.state} onChange={(event) => setForm({ ...form, state: event.target.value })} />
                  </label>
                  <label>
                    Postal code
                    <input autoComplete="postal-code" placeholder="Postal code" value={form.postalCode} onChange={(event) => setForm({ ...form, postalCode: event.target.value })} />
                  </label>
                  <label>
                    Drug license number
                    <input placeholder="Optional" value={form.drugLicenseNumber} onChange={(event) => setForm({ ...form, drugLicenseNumber: event.target.value })} />
                  </label>
                </>
              )}
            </div>
          )}
          <div className="auth-fields">
            <label>
              Email address
              <input type="email" autoComplete="username" required placeholder="you@example.com" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </label>
            <label>
              Password
              <input type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} minLength={isSignUp ? 12 : undefined} required placeholder={isSignUp ? 'At least 12 characters' : 'Enter your password'} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
            </label>
            {isSignUp && (
              <label>
                Confirm password
                <input type="password" autoComplete="new-password" minLength={12} required placeholder="Enter your password again" value={form.confirmation} onChange={(event) => setForm({ ...form, confirmation: event.target.value })} />
              </label>
            )}
          </div>
          <button type="submit" className="auth-submit" disabled={busy}>
            {busy ? 'Please wait…' : isSignUp ? role === 'customer' ? 'Create customer account' : 'Create pharmacy account' : 'Sign in securely'}
            {!busy && <ArrowUpRight className="icon" />}
          </button>
        </form>
        <p className="auth-privacy-note">Your account opens only the {role === 'customer' ? 'customer' : role === 'admin' ? 'administrator' : role === 'pharmacy_staff' ? 'pharmacy staff' : 'pharmacy owner'} workspace.</p>
      </section>
    </main>
  )
}

function StaffPasswordChangeGate({
  session,
  onUpdated,
  onSignOut,
}: {
  session: AccountSession
  onUpdated: (session: AccountSession) => void
  onSignOut: () => void
}) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (newPassword.length < 12 || newPassword !== confirmation) {
      setError('Use a new password of at least 12 characters and confirm it exactly.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const response = await authenticatedApiFetch('/api/auth/password', session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const result = await response.json() as SessionResponse
      if (!response.ok) throw new Error(result.error || 'Could not change your password.')
      onUpdated({ ...session, user: result.user })
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not change your password.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="staff-password-gate">
      <div className="brand-mark">P+</div>
      <p className="eyebrow">STAFF ACCOUNT SETUP</p>
      <h1>Choose your personal password</h1>
      <p>Your pharmacy owner created this account with a temporary password. Change it before opening the pharmacy workspace.</p>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      <form className="staff-password-form" onSubmit={(event) => void submit(event)}>
        <label>Temporary password<input type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
        <label>New password<input type="password" autoComplete="new-password" minLength={12} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></label>
        <label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
        <button type="submit" className="primary-cta dark" disabled={busy}>{busy ? 'Saving…' : 'Set my password'}</button>
      </form>
      <button type="button" className="quiet-action" onClick={onSignOut}>Sign out</button>
    </main>
  )
}

function StaffManagementScreen({ token }: { token: string }) {
  const [staff, setStaff] = useState<PharmacyStaffRecord[]>([])
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<StaffRole>('cashier')
  const [registration, setRegistration] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadStaff = useCallback(async () => {
    try {
      const response = await ownerApiFetch('/api/owner/staff', token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load pharmacy staff.')
      setStaff(result as PharmacyStaffRecord[])
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load pharmacy staff.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void loadStaff()
  }, [loadStaff])

  const createStaff = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await ownerApiFetch('/api/owner/staff', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          role,
          password,
          ...(role === 'pharmacist' ? { pharmacistRegistrationNumber: registration } : {}),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not create the staff account.')
      setFullName('')
      setEmail('')
      setPhone('')
      setRole('cashier')
      setRegistration('')
      setPassword('')
      setMessage('Staff account created. Share the temporary password securely; the staff member must replace it at first sign-in.')
      await loadStaff()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not create the staff account.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="staff-management-screen">
      <article className="staff-intro-card">
        <h3>Pharmacy team access</h3>
        <p>Each account is linked to this pharmacy. Cashiers can use POS, inventory staff can manage stock and purchasing, and pharmacist-only actions require an owner-recorded credential check.</p>
      </article>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      <form className="staff-create-form" onSubmit={(event) => void createStaff(event)}>
        <h3>Add staff account</h3>
        <div className="staff-form-grid">
          <label>Full name<input required minLength={2} maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
          <label>Email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Phone (optional)<input type="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label>Role<select value={role} onChange={(event) => setRole(event.target.value as StaffRole)}><option value="cashier">Cashier</option><option value="inventory">Inventory</option><option value="pharmacist">Pharmacist</option></select></label>
          {role === 'pharmacist' && <label>Pharmacist registration number<input required minLength={2} maxLength={120} value={registration} onChange={(event) => setRegistration(event.target.value)} /></label>}
          <label>Temporary password<input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        </div>
        {role === 'pharmacist' && <p className="staff-credential-warning">Pharmacist access stays pending until you verify the registration with the relevant professional register and record that decision.</p>}
        <button type="submit" className="primary-cta dark" disabled={saving}>{saving ? 'Creating…' : 'Create staff account'}</button>
      </form>
      <section className="staff-list-section">
        <h3>Staff accounts</h3>
        {loading ? <p>Loading staff…</p> : staff.length
          ? <div className="staff-list">{staff.map((member) => <StaffMemberCard key={member.id} staff={member} token={token} onUpdated={loadStaff} />)}</div>
          : <p className="compact-empty">No staff accounts have been added to this pharmacy.</p>}
      </section>
    </section>
  )
}

function StaffMemberCard({
  staff,
  token,
  onUpdated,
}: {
  staff: PharmacyStaffRecord
  token: string
  onUpdated: () => Promise<void>
}) {
  const [fullName, setFullName] = useState(staff.fullName)
  const [email, setEmail] = useState(staff.email)
  const [phone, setPhone] = useState(staff.phone ?? '')
  const [role, setRole] = useState<StaffRole>(staff.role)
  const [registration, setRegistration] = useState(staff.pharmacistRegistrationNumber ?? '')
  const [verificationNote, setVerificationNote] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  const updateStaff = async (updates: Record<string, unknown>, successMessage: string) => {
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await ownerApiFetch(`/api/owner/staff/${staff.id}`, token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not update this staff account.')
      setMessage(successMessage)
      await onUpdated()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update this staff account.')
    } finally {
      setSaving(false)
    }
  }

  const saveDetails = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void updateStaff({
      fullName,
      email,
      phone: phone || null,
      role,
      pharmacistRegistrationNumber: role === 'pharmacist' ? registration : null,
    }, 'Staff details saved. Access changes require signing in again.')
  }

  return (
    <article className="staff-card">
      <header className="staff-card-header">
        <div><h4>{staff.fullName}</h4><p>{staff.email}</p></div>
        <span className={staff.isActive ? 'staff-status active' : 'staff-status inactive'}>{staff.isActive ? 'Active' : 'Deactivated'}</span>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="success-message" role="status">{message}</p>}
      <form className="staff-form-grid" onSubmit={saveDetails}>
        <label>Full name<input required minLength={2} maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
        <label>Email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Phone<input type="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
        <label>Role<select value={role} onChange={(event) => setRole(event.target.value as StaffRole)}><option value="cashier">Cashier</option><option value="inventory">Inventory</option><option value="pharmacist">Pharmacist</option></select></label>
        {role === 'pharmacist' && <label>Registration number<input required minLength={2} maxLength={120} value={registration} onChange={(event) => setRegistration(event.target.value)} /></label>}
        <button type="submit" className="quiet-action" disabled={saving}>Save details</button>
      </form>
      {role === 'pharmacist' && (
        <div className="staff-credential-panel">
          <p>Credential status: <strong>{staff.credentialStatus.replace('_', ' ')}</strong>{staff.credentialVerifiedAt ? ` · checked ${new Date(staff.credentialVerifiedAt).toLocaleDateString()}` : ''}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            void updateStaff({
              credentialDecision: 'verified',
              credentialVerificationNote: verificationNote,
            }, 'Pharmacist credential marked verified. The staff member must sign in again.')
          }}>
            <label>Verification evidence note<input required minLength={5} maxLength={500} value={verificationNote} onChange={(event) => setVerificationNote(event.target.value)} placeholder="Where/how the professional registration was checked" /></label>
            <div className="staff-credential-actions">
              {staff.credentialStatus !== 'verified' && <button type="submit" className="primary-cta dark" disabled={saving}>Verify pharmacist credential</button>}
              <button type="button" className="quiet-action danger-action" disabled={saving} onClick={() => void updateStaff({
                credentialDecision: 'rejected',
                credentialVerificationNote: verificationNote,
              }, 'Pharmacist credential rejected. The staff member cannot perform pharmacist-only actions.')}>Reject credential</button>
            </div>
          </form>
          {staff.credentialVerificationNote && <small>Owner note: {staff.credentialVerificationNote}</small>}
        </div>
      )}
      <button
        type="button"
        className={staff.isActive ? 'quiet-action danger-action' : 'quiet-action'}
        disabled={saving}
        onClick={() => void updateStaff({ isActive: !staff.isActive }, staff.isActive ? 'Staff access revoked.' : 'Staff account reactivated.')}
      >
        {staff.isActive ? 'Deactivate and revoke sessions' : 'Reactivate account'}
      </button>
    </article>
  )
}

type AdminOverview = { accounts: Record<string, number>; pharmacies: number; deliveredOrders: number; revenue: number; lowStock: Array<{ id: number; name: string; stock: number; reorderLevel: number; pharmacyName: string }>; recentOrders: Array<{ id: number; orderNumber: string; status: string; total: number; pharmacyName: string; createdAt: string }> }
type PendingPharmacy = { id: number; name: string; email: string | null; phone: string | null; address: string | null; city: string | null; state: string | null; drugLicenseNumber: string | null; approvalStatus: string; rejectionReason: string | null; registrationNumber: string | null; licenseNumber: string | null; authorizedPharmacistName: string | null; authorizedPharmacistRegistration: string | null; evidenceUrl: string | null; submittedAt: string | null }

function AdminPage({ session, onSignOut }: { session: AccountSession; onSignOut: () => void }) {
  const [data, setData] = useState<AdminOverview | null>(null)
  const [pending, setPending] = useState<PendingPharmacy[]>([])
  const [error, setError] = useState('')
  useEffect(() => { void Promise.all([authenticatedApiFetch('/api/admin/overview', session.token), authenticatedApiFetch('/api/admin/pharmacies/pending', session.token)]).then(async ([overviewResponse, pendingResponse]) => { const result = await overviewResponse.json(); const applications = await pendingResponse.json(); if (!overviewResponse.ok) throw new Error(result.error); if (!pendingResponse.ok) throw new Error(applications.error); setData(result); setPending(applications) }).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load administration data.')) }, [session.token])
  const decide = async (id: number, decision: 'approved' | 'rejected' | 'revoked') => { const reason = decision === 'approved' ? '' : window.prompt(`Reason for ${decision}:`) || ''; if (decision !== 'approved' && !reason) return; const response = await authenticatedApiFetch(`/api/admin/pharmacies/${id}/decision`, session.token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, reason }) }); if (!response.ok) { const result = await response.json(); setError(result.error || 'Decision failed.'); return }; setPending((items) => items.filter((item) => item.id !== id)) }
  return <main className="admin-page"><header className="admin-header"><div><div className="brand-mark">P+</div><h1>Administration</h1><p>Platform-wide pharmacy operations</p></div><button className="quiet-action" onClick={onSignOut}><LogOut className="icon" /> Sign out</button></header>{error && <p className="auth-error">{error}</p>}{!data ? <p>Loading dashboard…</p> : <><section className="admin-stats"><article><span>Customers</span><strong>{data.accounts.customer || 0}</strong></article><article><span>Pharmacy owners</span><strong>{data.accounts.pharmacy_owner || 0}</strong></article><article><span>Pharmacies</span><strong>{data.pharmacies}</strong></article><article><span>Delivered revenue</span><strong>₹{data.revenue.toFixed(2)}</strong></article></section><section className="admin-review-panel"><h2>Pharmacy applications</h2>{pending.length ? pending.map((item) => <article className="admin-application" key={item.id}><div><h3>{item.name}</h3><p>{item.city || 'Location pending'} · status: <strong>{item.approvalStatus}</strong></p><p>Registration: {item.registrationNumber || '—'} · License: {item.licenseNumber || item.drugLicenseNumber || '—'}</p><p>Authorized pharmacist: {item.authorizedPharmacistName || '—'} ({item.authorizedPharmacistRegistration || '—'})</p>{item.evidenceUrl && <a href={item.evidenceUrl} target="_blank" rel="noreferrer">Open evidence link</a>}{item.rejectionReason && <p className="owner-form-error">Reason: {item.rejectionReason}</p>}</div><div className="admin-application-actions"><button className="primary-cta dark" onClick={() => void decide(item.id, 'approved')}>Approve</button><button className="quiet-action danger-action" onClick={() => void decide(item.id, 'rejected')}>Reject</button><button className="quiet-action" onClick={() => void decide(item.id, 'revoked')}>Revoke</button></div></article>) : <p>No pending pharmacy applications.</p>}</section><section className="admin-grid"><article><h2>Low-stock inventory</h2>{data.lowStock.length ? data.lowStock.map((item) => <p key={item.id}><strong>{item.name}</strong> — {item.stock}/{item.reorderLevel} · {item.pharmacyName}</p>) : <p>All active inventory is above its reorder level.</p>}</article><article><h2>Recent orders</h2>{data.recentOrders.map((order) => <p key={order.id}><strong>{order.orderNumber}</strong> — {order.status} · ₹{order.total.toFixed(2)}</p>)}</article></section></>}</main>
}

function DashboardPage({
  ownerSession,
  onCatalogChange,
  onSignOut,
}: {
  ownerSession: OwnerSession
  onCatalogChange: () => void
  onSignOut: () => void
}) {
  const { section, orderId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const shouldReduceMotion = useReducedMotion()
  const moreButtonRef = useRef<HTMLButtonElement>(null)
  const moreDialogRef = useRef<HTMLElement>(null)
  const isOwner = ownerSession.user.role === 'pharmacy_owner'
  const staffHomeSection = ownerSession.user.staffRole === 'inventory'
    ? 'medicines'
    : ownerSession.user.staffRole === 'pharmacist' ? 'prescriptions' : 'pos'
  const defaultSection = isOwner ? 'home' : staffHomeSection
  const activeSection = orderId ? 'orders' : section ?? defaultSection
  const visibleSidebarItems = isOwner
    ? sidebarItems
    : sidebarItems.filter(({ label }) => {
      if (ownerSession.user.staffRole === 'cashier') return label === 'POS'
      if (ownerSession.user.staffRole === 'inventory') return ['Inventory', 'Suppliers', 'Purchases'].includes(label)
      return ['POS', 'Prescriptions', 'Medicine enquiries'].includes(label)
    })
  const mobilePrimaryItems = visibleSidebarItems.filter(({ section: itemSection }) => mobilePrimarySections.has(itemSection))
  const moreItems = visibleSidebarItems.filter(({ group }) => group)
  const moreBusinessItems = moreItems.filter(({ group }) => group === 'business')
  const moreClinicalItems = moreItems.filter(({ group }) => group === 'clinical')
  const [openedMoreAt, setOpenedMoreAt] = useState<string | null>(null)
  const isMoreMenuOpen = openedMoreAt === location.pathname
  const moreSectionActive = moreItems.some(({ section: itemSection }) => itemSection === activeSection)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const { unreadCount: notificationCount, error: notificationError } = useUnreadNotificationCount(
    '/api/owner/notifications',
    ownerSession.token,
    ownerApiFetch,
    isOwner,
  )
  const [fontScale, setFontScale] = useState(() => {
    const saved = Number(localStorage.getItem(`pharma-plus-owner-font-${ownerSession.user.id}`))
    return Number.isFinite(saved) && saved >= 0.9 && saved <= 1.2 ? saved : 1
  })
  const sectionTitles: Record<string, string> = {
    home: `Welcome, ${ownerSession.user.fullName}`,
    orders: 'Orders',
    pos: 'Walk-in point of sale',
    finance: 'Sales, invoices & discounts',
    prescriptions: 'Prescription review',
    'medicine-enquiries': 'Medicine enquiries',
    notifications: 'Notifications',
    medicines: 'Medicines',
    suppliers: 'Suppliers',
    purchases: 'Purchase orders',
    delivery: 'Delivery',
    verification: 'Pharmacy verification',
    staff: 'Staff and permissions',
  }

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const updateKeyboardState = () => {
      setKeyboardOpen(window.innerHeight - viewport.height > 150 && viewport.scale <= 1.1)
    }
    updateKeyboardState()
    viewport.addEventListener('resize', updateKeyboardState)
    viewport.addEventListener('scroll', updateKeyboardState)
    return () => {
      viewport.removeEventListener('resize', updateKeyboardState)
      viewport.removeEventListener('scroll', updateKeyboardState)
    }
  }, [])

  useEffect(() => {
    if (!isMoreMenuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    moreDialogRef.current?.querySelector<HTMLButtonElement>('.owner-more-close')?.focus()

    const closeOnBack = () => setOpenedMoreAt(null)
    const handleKeyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpenedMoreAt(null)
        moreButtonRef.current?.focus()
        return
      }
      if (event.key !== 'Tab' || !moreDialogRef.current) return
      const focusable = moreDialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('popstate', closeOnBack)
    document.addEventListener('keydown', handleKeyboard)
    return () => {
      window.removeEventListener('popstate', closeOnBack)
      document.removeEventListener('keydown', handleKeyboard)
      document.body.style.overflow = previousOverflow
      if ((window.history.state as { ownerMoreMenu?: boolean } | null)?.ownerMoreMenu) {
        window.history.back()
      }
    }
  }, [isMoreMenuOpen, setOpenedMoreAt])

  useEffect(() => {
    if (!isOwner && !section) navigate(`/dashboard/${defaultSection}`, { replace: true })
  }, [defaultSection, isOwner, navigate, section])

  const openMoreMenu = () => {
    const state = window.history.state
    const currentState = state && typeof state === 'object' ? state as Record<string, unknown> : {}
    window.history.pushState({ ...currentState, ownerMoreMenu: true }, '')
    setOpenedMoreAt(location.pathname)
  }

  const dismissMoreMenu = () => {
    setOpenedMoreAt(null)
    moreButtonRef.current?.focus()
  }

  const mobileNavigation = (
    <nav
      className={`owner-mobile-nav${keyboardOpen ? ' keyboard-open' : ''}`}
      aria-label="Primary pharmacy navigation"
      style={{ fontSize: `${14 * fontScale}px` }}
    >
      {mobilePrimaryItems.map(({ label, section: itemSection, icon: Icon }) => {
        const isActive = activeSection === itemSection
        return (
          <NavLink
            key={itemSection}
            end={itemSection === 'home'}
            to={itemSection === 'home' ? '/dashboard' : `/dashboard/${itemSection}`}
            aria-current={isActive ? 'page' : undefined}
            className={isActive ? 'owner-mobile-nav-item active' : 'owner-mobile-nav-item'}
            onClick={() => setOpenedMoreAt(null)}
          >
            {({ isActive: routeIsActive }) => (
              <>
                {routeIsActive && <motion.span layoutId="owner-mobile-active" className="owner-mobile-active-indicator" transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 430, damping: 36 }} />}
                <motion.span className="owner-mobile-nav-icon" animate={{ scale: routeIsActive ? 1.05 : 1 }} whileTap={shouldReduceMotion ? undefined : { scale: 0.9 }} transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2 }}>
                  <Icon className="icon" aria-hidden="true" />
                </motion.span>
                <span className="nav-label">{label}</span>
              </>
            )}
          </NavLink>
        )
      })}
      {moreItems.length > 0 && (
        <motion.button
          ref={moreButtonRef}
          type="button"
          className={`owner-mobile-nav-item owner-mobile-more${moreSectionActive || isMoreMenuOpen ? ' active' : ''}`}
          aria-expanded={isMoreMenuOpen}
          aria-haspopup="dialog"
          aria-controls="owner-more-dialog"
          onClick={isMoreMenuOpen ? dismissMoreMenu : openMoreMenu}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.94 }}
        >
          {(moreSectionActive || isMoreMenuOpen) && <motion.span layoutId="owner-mobile-active" className="owner-mobile-active-indicator" transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 430, damping: 36 }} />}
          <motion.span className="owner-mobile-nav-icon" animate={{ scale: moreSectionActive || isMoreMenuOpen ? 1.05 : 1 }} transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2 }}>
            <MoreHorizontal className="icon" aria-hidden="true" />
          </motion.span>
          <span className="nav-label">More</span>
          {isOwner && notificationCount > 0 && <span className="owner-mobile-nav-count">{notificationCount > 9 ? '9+' : notificationCount}</span>}
        </motion.button>
      )}
    </nav>
  )

  return (
    <>
    <motion.div initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={shouldReduceMotion ? undefined : { opacity: 0, y: -12 }} transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: 'easeOut' }} className="screen dashboard-screen" style={{ zoom: fontScale }}>
      <div className="dashboard-shell">
        <aside className="sidebar">
          <div className="brand-block">
            <div className="brand-mark">P+</div>
            <div>
              <span className="brand-label">Pharma Plus</span>
              <strong>{ownerSession.user.pharmacyName}</strong>
            </div>
          </div>
          <nav className="sidebar-nav" aria-label="Pharmacy workspace">
            {visibleSidebarItems.map(({ label, section: itemSection, icon: Icon }) => (
              <NavLink
                key={label}
                end={itemSection === 'home'}
                to={itemSection === 'home' ? '/dashboard' : `/dashboard/${itemSection}`}
                className={({ isActive }) => (isActive ? 'sidebar-item active' : 'sidebar-item')}
              >
                {({ isActive }) => (
                  <>
                    <span className="owner-nav-icon-slot">
                      {isActive && <motion.span layoutId="owner-desktop-active" className="owner-nav-active-indicator" transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 440, damping: 36 }} />}
                      <motion.span className="owner-nav-icon" animate={{ scale: isActive ? 1.04 : 1 }} transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2 }}>
                        <Icon className="icon" aria-hidden="true" />
                      </motion.span>
                    </span>
                    <span className="nav-label">{label}</span>
                    {label === 'Notifications' && notificationCount > 0 && <span className="owner-nav-count">{notificationCount > 9 ? '9+' : notificationCount}</span>}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </aside>

        <motion.main layout className="dashboard-main" transition={shouldReduceMotion ? { duration: 0 } : { layout: { duration: 0.22, ease: 'easeOut' } }}>
          <header className="dashboard-header">
            <div>
              {activeSection !== 'home' && <BackButton fallback="/dashboard" />}
              <h2>{sectionTitles[activeSection] ?? 'Pharmacy'}</h2>
              <small>{activeSection === 'home' ? 'Your pharmacy workspace and live inventory overview.' : `Manage your pharmacy ${activeSection} at a glance.`}</small>
            </div>
            <div className="header-actions">
              <label className="owner-font-control"><span>Text size</span><input aria-label="Owner dashboard text size" type="range" min="0.9" max="1.2" step="0.05" value={fontScale} onChange={(event) => {
                const nextScale = Number(event.target.value)
                setFontScale(nextScale)
                localStorage.setItem(`pharma-plus-owner-font-${ownerSession.user.id}`, String(nextScale))
              }} /><strong>{Math.round(fontScale * 100)}%</strong></label>
              {isOwner && <button className="icon-button light notification-button" aria-label={`View notifications${notificationCount ? `, ${notificationCount} unread` : ''}`} onClick={() => navigate('/dashboard/notifications')}>
                <BellRing className="icon" />
                {notificationCount > 0 && <span className="notification-badge">{notificationCount > 9 ? '9+' : notificationCount}</span>}
              </button>}
              <span className="owner-email">{ownerSession.user.fullName} · {ownerSession.user.email}</span>
              <button className="quiet-action owner-logout" onClick={onSignOut}><LogOut className="icon" /> Sign out</button>
            </div>
          </header>
          {isOwner && notificationError && <p className="owner-form-error notification-poll-error" role="status">{notificationError}</p>}

          <motion.div
            key={activeSection}
            className="dashboard-route-content"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          >
          {isOwner && activeSection === 'home' && (
            <PharmacyOverviewScreen
              session={ownerSession}
              onOpenInventory={(filter) => navigate(`/dashboard/medicines${filter ? `?${filter}` : ''}`)}
              onOpenOrders={(filter) => navigate(`/dashboard/orders${filter ? `?${filter}` : ''}`)}
              onOpenOrder={(id) => navigate(`/dashboard/orders/${id}`)}
            />
          )}

          {isOwner && activeSection === 'orders' && <PharmacyOrdersScreen token={ownerSession.token} orderId={orderId} />}
          {activeSection === 'pos' && <PharmacyPosScreen token={ownerSession.token} />}
          {isOwner && activeSection === 'finance' && <PharmacyFinanceScreen token={ownerSession.token} />}
          {activeSection === 'prescriptions' && <PharmacyPrescriptionScreen token={ownerSession.token} />}
          {(isOwner || ownerSession.user.staffRole === 'pharmacist') && activeSection === 'medicine-enquiries' && <PharmacyMedicineEnquiriesScreen token={ownerSession.token} />}
          {isOwner && activeSection === 'delivery' && (
            <>
              <MarketplaceSettingsScreen token={ownerSession.token} />
              <PharmacyOrdersScreen token={ownerSession.token} orderId={orderId} />
            </>
          )}
          {isOwner && activeSection === 'notifications' && <OrderNotificationsPage session={ownerSession} isOwner />}
          {activeSection === 'medicines' && <PharmacyMedicinesScreen onCatalogChange={onCatalogChange} token={ownerSession.token} />}
          {(isOwner || ownerSession.user.staffRole === 'inventory') && activeSection === 'suppliers' && <PharmacySuppliersScreen token={ownerSession.token} />}
          {(isOwner || ownerSession.user.staffRole === 'inventory') && activeSection === 'purchases' && <PharmacyPurchaseOrdersScreen token={ownerSession.token} canApprove={isOwner} />}
          {isOwner && activeSection === 'verification' && <PharmacyVerificationScreen token={ownerSession.token} />}
          {isOwner && activeSection === 'staff' && <StaffManagementScreen token={ownerSession.token} />}
          </motion.div>
        </motion.main>
      </div>
    </motion.div>
    {typeof document !== 'undefined' && createPortal(mobileNavigation, document.body)}
    {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {isMoreMenuOpen && (
          <motion.div
            className="owner-more-backdrop"
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
            onClick={(event) => {
              if (event.target === event.currentTarget) dismissMoreMenu()
            }}
          >
            <motion.section
              ref={moreDialogRef}
              id="owner-more-dialog"
              className="owner-more-sheet"
              role="dialog"
              aria-modal="true"
              aria-labelledby="owner-more-title"
              initial={shouldReduceMotion ? false : { y: 32, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={shouldReduceMotion ? undefined : { y: 32, opacity: 0 }}
              transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 390, damping: 34, mass: 0.8 }}
              onMouseDown={(event) => event.stopPropagation()}
            >
              <div className="owner-more-drag-handle" aria-hidden="true"><span /></div>
              <header className="owner-more-header">
                <div><p className="owner-more-eyebrow">PHARMACY WORKSPACE</p><h2 id="owner-more-title">More tools</h2></div>
                <button type="button" className="owner-more-close" aria-label="Close more tools" onClick={dismissMoreMenu}><X className="icon" /></button>
              </header>
              {moreBusinessItems.length > 0 && (
                <section className="owner-more-group" aria-labelledby="owner-more-business">
                  <h3 id="owner-more-business">Business operations</h3>
                  <div className="owner-more-grid">
                    {moreBusinessItems.map(({ label, section: itemSection, icon: Icon }) => (
                      <NavLink key={itemSection} to={`/dashboard/${itemSection}`} className={activeSection === itemSection ? 'owner-more-item active' : 'owner-more-item'} onClick={dismissMoreMenu}>
                        <span className="owner-more-icon"><Icon className="icon" aria-hidden="true" /></span>
                        <span>{label}</span>
                      </NavLink>
                    ))}
                  </div>
                </section>
              )}
              {moreClinicalItems.length > 0 && (
                <section className="owner-more-group" aria-labelledby="owner-more-clinical">
                  <h3 id="owner-more-clinical">Clinical &amp; management</h3>
                  <div className="owner-more-grid">
                    {moreClinicalItems.map(({ label, section: itemSection, icon: Icon }) => (
                      <NavLink key={itemSection} to={`/dashboard/${itemSection}`} className={activeSection === itemSection ? 'owner-more-item active' : 'owner-more-item'} onClick={dismissMoreMenu}>
                        <span className="owner-more-icon"><Icon className="icon" aria-hidden="true" /></span>
                        <span>{label}</span>
                        {itemSection === 'notifications' && notificationCount > 0 && <span className="owner-more-count" aria-label={`${notificationCount} unread notifications`}>{notificationCount > 99 ? '99+' : notificationCount}</span>}
                      </NavLink>
                    ))}
                  </div>
                </section>
              )}
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    )}
    </>
  )
}

function PharmacyFinanceScreen({ token }: { token: string }) {
  const [initialDates] = useState(() => {
    const now = new Date()
    return {
      today: now.toISOString().slice(0, 10),
      monthAgo: new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    }
  })
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>('day')
  const [channel, setChannel] = useState<'all' | 'ONLINE' | 'POS'>('all')
  const [from, setFrom] = useState(initialDates.monthAgo)
  const [to, setTo] = useState(initialDates.today)
  const [report, setReport] = useState<{
    pharmacy: { id: number; name: string }
    financialDefinition: string
    totals: OwnerFinanceTotals
    series: OwnerFinanceRow[]
  } | null>(null)
  const [invoices, setInvoices] = useState<OwnerInvoice[]>([])
  const [discounts, setDiscounts] = useState<OwnerDiscount[]>([])
  const [selectedInvoice, setSelectedInvoice] = useState<OwnerInvoiceDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [discountForm, setDiscountForm] = useState({
    code: '', campaignName: '', description: '', discountType: 'percentage' as 'percentage' | 'fixed',
    discountValue: '', minimumOrder: '0', startsAt: '', expiresAt: '',
  })

  const loadFinance = useCallback(async () => {
    try {
      const query = new URLSearchParams({ period, channel, from, to })
      const [analyticsResponse, invoicesResponse, discountsResponse] = await Promise.all([
        ownerApiFetch(`/api/owner/analytics?${query}`, token),
        ownerApiFetch('/api/owner/invoices', token),
        ownerApiFetch('/api/owner/discounts', token),
      ])
      const [analyticsResult, invoiceResult, discountResult] = await Promise.all([
        analyticsResponse.json(), invoicesResponse.json(), discountsResponse.json(),
      ])
      if (!analyticsResponse.ok) throw new Error(analyticsResult.error || 'Could not load sales analytics.')
      if (!invoicesResponse.ok) throw new Error(invoiceResult.error || 'Could not load invoices.')
      if (!discountsResponse.ok) throw new Error(discountResult.error || 'Could not load discounts.')
      setReport(analyticsResult)
      setInvoices(invoiceResult)
      setDiscounts(discountResult)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load pharmacy finances.')
    } finally {
      setLoading(false)
    }
  }, [channel, from, period, to, token])

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(() => {
      if (!cancelled) void loadFinance()
    }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [loadFinance])

  const submitDiscount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await ownerApiFetch('/api/owner/discounts', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...discountForm,
          code: discountForm.code.trim().toUpperCase(),
          discountValue: Number(discountForm.discountValue),
          minimumOrder: Number(discountForm.minimumOrder),
          startsAt: discountForm.startsAt ? new Date(discountForm.startsAt).toISOString() : null,
          expiresAt: discountForm.expiresAt ? new Date(discountForm.expiresAt).toISOString() : null,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not create discount.')
      setDiscountForm({
        code: '', campaignName: '', description: '', discountType: 'percentage',
        discountValue: '', minimumOrder: '0', startsAt: '', expiresAt: '',
      })
      setMessage(`Discount ${result.code} created.`)
      await loadFinance()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not create discount.')
    } finally {
      setSaving(false)
    }
  }

  const toggleDiscount = async (discount: OwnerDiscount) => {
    setError('')
    setMessage('')
    try {
      const response = await ownerApiFetch(`/api/owner/discounts/${discount.id}`, token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !discount.isActive }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not update discount.')
      setMessage(`${discount.code} ${result.isActive ? 'activated' : 'deactivated'}.`)
      await loadFinance()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update discount.')
    }
  }

  const showInvoice = async (invoiceId: number) => {
    setError('')
    try {
      const response = await ownerApiFetch(`/api/owner/invoices/${invoiceId}`, token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not open invoice.')
      setSelectedInvoice(result)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not open invoice.')
    }
  }

  const currency = (amount: number | null) => amount === null
    ? 'Not available'
    : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount)
  const formatFinancePeriod = (value: string | null) => {
    if (!value) return 'Not available'
    const datePart = /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value
      : value.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? ''
    if (!datePart) return 'Not available'
    const date = new Date(`${datePart}T00:00:00`)
    if (Number.isNaN(date.getTime())) return 'Not available'
    return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  }

  return (
    <section className="finance-workspace">
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="owner-form-success" role="status">{message}</p>}

      <section className="finance-panel">
        <div className="purchase-form-title">
          <div><h3>Sales & gross margin</h3><p>Revenue includes paid merchandise only, net of discounts and excluding tax and delivery.</p></div>
          <button type="button" className="quiet-action" onClick={() => void loadFinance()} disabled={loading}>Refresh report</button>
        </div>
        <div className="finance-filters">
          <label>From<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label>
          <label>To<input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} /></label>
          <label>Group by<select value={period} onChange={(event) => setPeriod(event.target.value as typeof period)}>
            <option value="day">Day</option><option value="week">Week</option><option value="month">Month</option>
          </select></label>
          <label>Channel<select value={channel} onChange={(event) => setChannel(event.target.value as typeof channel)}>
            <option value="all">All sales</option><option value="ONLINE">Online</option><option value="POS">POS</option>
          </select></label>
        </div>
        {loading && !report ? <p>Loading financial report…</p> : report && (
          <>
            <p className="finance-definition">Pharmacy: <strong>{report.pharmacy.name}</strong></p>
            <p className="finance-definition">{report.financialDefinition}</p>
            <div className="finance-summary-grid">
              <article><span>Paid merchandise revenue</span><strong>{currency(report.totals.paidMerchandiseRevenue)}</strong></article>
              <article><span>Cost of goods sold</span><strong>{currency(report.totals.cogs)}</strong></article>
              <article><span>Gross profit</span><strong>{currency(report.totals.grossProfit)}</strong></article>
              <article><span>Gross margin</span><strong>{report.totals.grossMarginPercent === null ? 'Not available' : `${report.totals.grossMarginPercent.toFixed(2)}%`}</strong></article>
              <article><span>Pending payments</span><strong>{currency(report.totals.pendingAmount)}</strong></article>
              <article><span>Failed payments</span><strong>{currency(report.totals.failedAmount)}</strong></article>
              <article><span>Refunded payments</span><strong>{currency(report.totals.refundedAmount)}</strong></article>
            </div>
            <p className="finance-footnote">Gross profit is withheld if any paid sale lacks a known cost for its allocated batch. Estimates exclude operating costs and are not net profit.</p>
            <div className="finance-table-wrap">
              <table className="finance-table">
                <thead><tr><th>Period</th><th>Channel</th><th>Orders</th><th>Paid sales</th><th>Revenue</th><th>Discount</th><th>Tax</th><th>COGS</th><th>Gross profit</th><th>Margin</th><th>Pending</th><th>Failed</th><th>Refunded</th></tr></thead>
                <tbody>{report.series.map((row) => (
                  <tr key={`${row.periodStart}-${row.channel}`}>
                    <td>{formatFinancePeriod(row.periodStart)}</td>
                    <td>{row.channel}</td><td>{row.orderCount}</td><td>{row.paidOrderCount}</td>
                    <td>{currency(row.paidMerchandiseRevenue)}</td><td>{currency(row.paidDiscounts)}</td>
                    <td>{currency(row.paidTax)}</td><td>{currency(row.cogs)}</td>
                    <td>{currency(row.grossProfit)}</td>
                    <td>{row.grossMarginPercent === null ? '—' : `${row.grossMarginPercent.toFixed(2)}%`}</td>
                    <td>{currency(row.pendingAmount)}</td><td>{currency(row.failedAmount)}</td><td>{currency(row.refundedAmount)}</td>
                  </tr>
                ))}</tbody>
              </table>
              {!report.series.length && <p>No orders found for this date range.</p>}
            </div>
          </>
        )}
      </section>

      <section className="finance-panel">
        <div className="purchase-form-title"><div><h3>Pharmacy invoices</h3><p>Invoices snapshot customer, pharmacy, item, discount, tax and delivery details.</p></div></div>
        {invoices.length ? <div className="finance-invoice-list">{invoices.map((invoice) => (
          <article key={invoice.id}>
            <div><strong>{invoice.invoiceNumber}</strong><span>{invoice.orderNumber} · {invoice.channel} · {invoice.paymentStatus}</span>
              <small>{invoice.customerName || 'Walk-in customer'} · {new Date(invoice.issuedAt).toLocaleString()}</small></div>
            <strong>{currency(invoice.total)}</strong>
            <button type="button" className="quiet-action" onClick={() => void showInvoice(invoice.id)}>View / print</button>
          </article>
        ))}</div> : <p>{loading ? 'Loading invoices…' : 'No invoices have been issued.'}</p>}
      </section>

      <section className="finance-panel">
        <div className="purchase-form-title"><div><h3>Discount campaigns</h3><p>Codes created here apply only to this pharmacy. Existing platform campaigns remain global.</p></div></div>
        <form className="purchase-form finance-discount-form" onSubmit={(event) => void submitDiscount(event)}>
          <div className="purchase-form-grid">
            <label>Code<input required minLength={3} maxLength={32} pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,31}" value={discountForm.code} onChange={(event) => setDiscountForm({ ...discountForm, code: event.target.value.toUpperCase() })} /></label>
            <label>Campaign name<input maxLength={120} value={discountForm.campaignName} onChange={(event) => setDiscountForm({ ...discountForm, campaignName: event.target.value })} /></label>
            <label>Discount type<select value={discountForm.discountType} onChange={(event) => setDiscountForm({ ...discountForm, discountType: event.target.value as typeof discountForm.discountType })}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select></label>
            <label>Value{discountForm.discountType === 'percentage' ? ' (%)' : ' (₹)'}<input required type="number" min="0.01" max={discountForm.discountType === 'percentage' ? 100 : undefined} step="0.01" value={discountForm.discountValue} onChange={(event) => setDiscountForm({ ...discountForm, discountValue: event.target.value })} /></label>
            <label>Minimum cart (₹)<input type="number" min="0" step="0.01" value={discountForm.minimumOrder} onChange={(event) => setDiscountForm({ ...discountForm, minimumOrder: event.target.value })} /></label>
            <label>Starts<input type="datetime-local" value={discountForm.startsAt} onChange={(event) => setDiscountForm({ ...discountForm, startsAt: event.target.value })} /></label>
            <label>Expires<input type="datetime-local" value={discountForm.expiresAt} onChange={(event) => setDiscountForm({ ...discountForm, expiresAt: event.target.value })} /></label>
            <label className="purchase-form-wide">Description<textarea maxLength={500} value={discountForm.description} onChange={(event) => setDiscountForm({ ...discountForm, description: event.target.value })} /></label>
          </div>
          <button className="primary-cta dark" type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create discount'}</button>
        </form>
        <div className="finance-invoice-list">{discounts.map((discount) => (
          <article key={discount.id}>
            <div><strong>{discount.code} {!discount.isActive && <span className="purchase-muted-badge">Inactive</span>}</strong>
              <span>{discount.campaignName || 'Pharmacy campaign'} · {discount.discountType === 'percentage' ? `${discount.discountValue}%` : currency(discount.discountValue)} off</span>
              <small>Minimum cart {currency(discount.minimumOrder)}{discount.expiresAt ? ` · Expires ${new Date(discount.expiresAt).toLocaleString()}` : ''}</small></div>
            <button type="button" className="quiet-action" onClick={() => void toggleDiscount(discount)}>{discount.isActive ? 'Deactivate' : 'Activate'}</button>
          </article>
        ))}</div>
      </section>

      {selectedInvoice && (
        <section className="finance-panel finance-invoice-print">
          <div className="purchase-form-title no-print">
            <div><h3>Invoice {selectedInvoice.invoiceNumber}</h3><p>Order {selectedInvoice.orderNumber} · {selectedInvoice.paymentStatus}</p></div>
            <div><button type="button" className="primary-cta dark" onClick={() => window.print()}>Print / Save PDF</button>
              <button type="button" className="quiet-action" onClick={() => setSelectedInvoice(null)}>Close</button></div>
          </div>
          <div className="finance-invoice-heading">
            <div><h2>{selectedInvoice.pharmacy.legalName || selectedInvoice.pharmacy.name || 'Pharmacy'}</h2>
              <p>{[selectedInvoice.pharmacy.address, selectedInvoice.pharmacy.city, selectedInvoice.pharmacy.state, selectedInvoice.pharmacy.postalCode].filter(Boolean).join(', ')}</p>
              <p>{selectedInvoice.pharmacy.phone}{selectedInvoice.pharmacy.gstin ? ` · GSTIN ${selectedInvoice.pharmacy.gstin}` : ''}</p></div>
            <div><strong>{selectedInvoice.invoiceNumber}</strong><p>{new Date(selectedInvoice.issuedAt).toLocaleString()}</p></div>
          </div>
          <div className="finance-invoice-customer"><strong>Bill to</strong><p>{selectedInvoice.customer.name || selectedInvoice.customerName || 'Walk-in customer'}</p>
            <p>{selectedInvoice.customer.phone || ''} {selectedInvoice.customer.email || ''}</p><p>{selectedInvoice.customer.address || selectedInvoice.customer.fulfillmentMethod || ''}</p></div>
          <div className="finance-table-wrap"><table className="finance-table">
            <thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Discount</th><th>Taxable</th><th>GST</th><th>Tax</th><th>Total</th></tr></thead>
            <tbody>{selectedInvoice.items.map((item, index) => <tr key={`${item.medicineId}-${index}`}>
              <td>{item.name}{item.hsnCode ? <small>HSN {item.hsnCode}</small> : null}</td>
              <td>{item.quantity} {item.quantityUnit}</td><td>{currency(item.unitPrice)}</td>
              <td>{currency(item.discountAmount)}</td><td>{currency(item.taxableAmount)}</td>
              <td>{item.gstRate}%</td><td>{currency(item.taxAmount)}</td><td>{currency(item.lineTotal)}</td>
            </tr>)}</tbody>
          </table></div>
          <div className="finance-invoice-total">
            <span>Subtotal <strong>{currency(selectedInvoice.subtotal)}</strong></span>
            <span>Discount{selectedInvoice.discountCode ? ` (${selectedInvoice.discountCode})` : ''} <strong>−{currency(selectedInvoice.discountAmount)}</strong></span>
            <span>Tax <strong>{currency(selectedInvoice.taxAmount)}</strong></span>
            <span>Delivery <strong>{currency(selectedInvoice.deliveryFee)}</strong></span>
            <span className="invoice-grand-total">Total <strong>{currency(selectedInvoice.total)}</strong></span>
          </div>
        </section>
      )}
    </section>
  )
}

function PharmacySuppliersScreen({ token }: { token: string }) {
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState({
    name: '', contactName: '', phone: '', email: '', address: '', gstin: '', isActive: true,
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadSuppliers = useCallback(async () => {
    try {
      const response = await ownerApiFetch('/api/owner/suppliers', token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load suppliers.')
      setSuppliers(result)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load suppliers.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => { void loadSuppliers() }, [loadSuppliers])

  const reset = () => {
    setEditingId(null)
    setForm({ name: '', contactName: '', phone: '', email: '', address: '', gstin: '', isActive: true })
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await ownerApiFetch(
        editingId ? `/api/owner/suppliers/${editingId}` : '/api/owner/suppliers',
        token,
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        },
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save supplier.')
      reset()
      setMessage(editingId ? 'Supplier details updated.' : 'Supplier added to this pharmacy.')
      await loadSuppliers()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save supplier.')
    } finally {
      setSaving(false)
    }
  }

  const edit = (supplier: SupplierRecord) => {
    setEditingId(supplier.id)
    setForm({
      name: supplier.name,
      contactName: supplier.contactName || '',
      phone: supplier.phone || '',
      email: supplier.email || '',
      address: supplier.address || '',
      gstin: supplier.gstin || '',
      isActive: supplier.isActive,
    })
    setMessage('')
  }

  return (
    <section className="purchase-workspace">
      <div className="pharmacy-page-heading">
        <div><h3>Pharmacy suppliers</h3><p>Supplier records belong to this pharmacy and cannot be viewed by other owners.</p></div>
      </div>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="verification-success" role="status">{message}</p>}
      <form className="purchase-form" onSubmit={(event) => void submit(event)}>
        <h4>{editingId ? 'Edit supplier' : 'Add supplier'}</h4>
        <div className="purchase-form-grid">
          <label>Supplier name<input required maxLength={160} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label>Contact person<input maxLength={120} value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} /></label>
          <label>Phone<input type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label>
          <label>Email<input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
          <label>GSTIN<input maxLength={15} value={form.gstin} onChange={(event) => setForm({ ...form, gstin: event.target.value.toUpperCase() })} /></label>
          <label className="purchase-form-wide">Address<textarea maxLength={500} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} /></label>
          {editingId !== null && <label className="purchase-active-toggle"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} /> Active for new purchase orders</label>}
        </div>
        <div className="purchase-form-actions">
          {editingId !== null && <button className="quiet-action" type="button" onClick={reset}>Cancel edit</button>}
          <button className="primary-cta dark" type="submit" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save supplier' : 'Add supplier'}</button>
        </div>
        <small>Enter at least one contact method: phone or email.</small>
      </form>

      <section className="purchase-list-panel">
        <h4>Supplier directory <span>{suppliers.length}</span></h4>
        {loading ? <p>Loading suppliers…</p> : suppliers.length ? suppliers.map((supplier) => (
          <article className="supplier-row" key={supplier.id}>
            <div>
              <h5>{supplier.name} {!supplier.isActive && <span className="purchase-muted-badge">Inactive</span>}</h5>
              <p>{supplier.contactName || 'Contact'} · {supplier.phone || supplier.email || 'No contact'}{supplier.phone && supplier.email ? ` · ${supplier.email}` : ''}</p>
              {supplier.gstin && <small>GSTIN {supplier.gstin}</small>}
            </div>
            <button type="button" className="quiet-action" onClick={() => edit(supplier)}><Pencil className="icon" /> Edit</button>
          </article>
        )) : <p>No suppliers added yet.</p>}
      </section>
    </section>
  )
}

function PharmacyPurchaseOrdersScreen({ token, canApprove = true }: { token: string; canApprove?: boolean }) {
  type DraftLine = { medicineId: string; orderedQuantity: string; quotedUnitCost: string }
  type ReceiptDraftLine = { quantity: string; batchNumber: string; expiryDate: string; unitCost: string }
  const emptyDraftLine = (): DraftLine => ({ medicineId: '', orderedQuantity: '1', quotedUnitCost: '0' })
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([])
  const [medicines, setMedicines] = useState<InventoryRecord[]>([])
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>([])
  const [supplierId, setSupplierId] = useState('')
  const [draftLines, setDraftLines] = useState<DraftLine[]>([emptyDraftLine()])
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null)
  const [receiptOrderId, setReceiptOrderId] = useState<number | null>(null)
  const [receiptLines, setReceiptLines] = useState<Record<number, ReceiptDraftLine>>({})
  const [correctionReceipt, setCorrectionReceipt] = useState<{ orderId: number; receiptId: number } | null>(null)
  const [correctionLines, setCorrectionLines] = useState<Record<number, string>>({})
  const [correctionNote, setCorrectionNote] = useState('')
  const [receiptInvoice, setReceiptInvoice] = useState({
    supplierInvoiceNumber: '', supplierInvoiceDate: today, supplierInvoiceTotal: '',
    otherCharges: '0', reconciliationNote: '',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadData = useCallback(async () => {
    try {
      const [supplierResponse, medicineResponse, orderResponse] = await Promise.all([
        ownerApiFetch('/api/owner/suppliers', token),
        ownerApiFetch('/api/medicines', token),
        ownerApiFetch('/api/owner/purchase-orders', token),
      ])
      const [supplierResult, medicineResult, orderResult] = await Promise.all([
        supplierResponse.json(), medicineResponse.json(), orderResponse.json(),
      ])
      if (!supplierResponse.ok) throw new Error(supplierResult.error || 'Could not load suppliers.')
      if (!medicineResponse.ok) throw new Error(medicineResult.error || 'Could not load medicines.')
      if (!orderResponse.ok) throw new Error(orderResult.error || 'Could not load purchase orders.')
      setSuppliers(supplierResult)
      setMedicines(medicineResult)
      setOrders(orderResult)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load purchasing data.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => { void loadData() }, [loadData])

  const resetDraft = () => {
    setEditingOrderId(null)
    setSupplierId('')
    setDraftLines([emptyDraftLine()])
  }

  const saveDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await ownerApiFetch(
        editingOrderId ? `/api/owner/purchase-orders/${editingOrderId}` : '/api/owner/purchase-orders',
        token,
        {
          method: editingOrderId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            supplierId: Number(supplierId),
            lines: draftLines.map((line) => ({
              medicineId: Number(line.medicineId),
              orderedQuantity: Number(line.orderedQuantity),
              quotedUnitCost: Number(line.quotedUnitCost),
            })),
          }),
        },
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save purchase order.')
      resetDraft()
      setMessage(editingOrderId ? 'Draft purchase order updated.' : `Draft ${result.orderNumber} created.`)
      await loadData()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save purchase order.')
    } finally {
      setSaving(false)
    }
  }

  const editDraft = (order: PurchaseOrderRecord) => {
    setEditingOrderId(order.id)
    setSupplierId(String(order.supplierId))
    setDraftLines(order.lines.map((line) => ({
      medicineId: String(line.medicineId),
      orderedQuantity: String(line.orderedQuantity),
      quotedUnitCost: String(line.quotedUnitCost),
    })))
    setReceiptOrderId(null)
    setMessage('')
  }

  const runAction = async (order: PurchaseOrderRecord, action: 'submit' | 'approve' | 'reject' | 'cancel') => {
    const reason = action === 'reject'
      ? window.prompt('Reason for rejecting this purchase order:')?.trim() || ''
      : action === 'cancel'
        ? window.prompt('Optional cancellation reason:')?.trim() || ''
        : ''
    if (action === 'reject' && !reason) return
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await ownerApiFetch(`/api/owner/purchase-orders/${order.id}/${action}`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'reject' || (action === 'cancel' && reason) ? { reason } : {}),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || `Could not ${action} purchase order.`)
      const actionLabel = {
        submit: 'submitted for approval',
        approve: 'approved',
        reject: 'rejected',
        cancel: 'cancelled',
      }[action]
      setMessage(`${order.orderNumber} ${actionLabel}.`)
      await loadData()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : `Could not ${action} purchase order.`)
    } finally {
      setSaving(false)
    }
  }

  const startReceipt = (order: PurchaseOrderRecord) => {
    setReceiptOrderId(order.id)
    setEditingOrderId(null)
    setReceiptLines(Object.fromEntries(order.lines
      .filter((line) => line.remainingQuantity > 0)
      .map((line) => [line.id, {
        quantity: '0',
        batchNumber: '',
        expiryDate: '',
        unitCost: String(line.quotedUnitCost),
      }])))
    setReceiptInvoice({
      supplierInvoiceNumber: '',
      supplierInvoiceDate: today,
      supplierInvoiceTotal: '',
      otherCharges: '0',
      reconciliationNote: '',
    })
    setError('')
    setMessage('')
  }

  const receiptOrder = orders.find((order) => order.id === receiptOrderId)
  const lowStockMedicines = medicines.filter((medicine) => medicine.stock <= medicine.reorderLevel)
  const receiptSubtotal = receiptOrder?.lines.reduce((sum, line) => {
    const draft = receiptLines[line.id]
    return sum + (Number(draft?.quantity) || 0) * (Number(draft?.unitCost) || 0)
  }, 0) ?? 0

  const submitReceipt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!receiptOrder) return
    const lines = receiptOrder.lines
      .filter((line) => Number(receiptLines[line.id]?.quantity) > 0)
      .map((line) => ({
        purchaseOrderItemId: line.id,
        quantity: Number(receiptLines[line.id].quantity),
        batchNumber: receiptLines[line.id].batchNumber,
        expiryDate: receiptLines[line.id].expiryDate,
        unitCost: Number(receiptLines[line.id].unitCost),
      }))
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await ownerApiFetch(`/api/owner/purchase-orders/${receiptOrder.id}/receive`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...receiptInvoice,
          supplierInvoiceTotal: receiptInvoice.supplierInvoiceTotal === ''
            ? Number((receiptSubtotal + (Number(receiptInvoice.otherCharges) || 0)).toFixed(2))
            : Number(receiptInvoice.supplierInvoiceTotal),
          otherCharges: Number(receiptInvoice.otherCharges) || 0,
          lines,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not receive stock.')
      setReceiptOrderId(null)
      setMessage(`${result.receiptNumber} recorded. Invoice reconciliation: ${result.order.receipts[0]?.reconciliationStatus || 'saved'}.`)
      await loadData()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not receive stock.')
    } finally {
      setSaving(false)
    }
  }

  const startCorrection = (orderId: number, receipt: PurchaseOrderReceipt) => {
    setCorrectionReceipt({ orderId, receiptId: receipt.id })
    setCorrectionLines(Object.fromEntries(receipt.lines.map((line) => [line.id, String(line.quantity)])))
    setCorrectionNote('')
  }

  const addLowStockSuggestion = (medicine: InventoryRecord) => {
    const suggestedQuantity = Math.max(1, medicine.reorderLevel * 2 - medicine.stock)
    setDraftLines((items) => {
      const existing = items.findIndex((line) => Number(line.medicineId) === medicine.id)
      if (existing < 0) {
        return [...items, {
          medicineId: String(medicine.id),
          orderedQuantity: String(suggestedQuantity),
          quotedUnitCost: '0',
        }]
      }
      return items.map((line, index) => index === existing
        ? { ...line, orderedQuantity: String(suggestedQuantity) }
        : line)
    })
  }

  const submitCorrection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!correctionReceipt) return
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await ownerApiFetch(
        `/api/owner/purchase-orders/${correctionReceipt.orderId}/receipts/${correctionReceipt.receiptId}`,
        token,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reconciliationNote: correctionNote,
            lines: Object.entries(correctionLines).map(([receiptItemId, quantity]) => ({
              receiptItemId: Number(receiptItemId),
              quantity: Number(quantity),
            })),
          }),
        },
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not correct receipt.')
      setCorrectionReceipt(null)
      setMessage(`Receipt correction saved for ${result.orderNumber}.`)
      await loadData()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not correct receipt.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="purchase-workspace">
      <div className="pharmacy-page-heading">
        <div><h3>Purchase orders & stock receipt</h3><p>Create a low-stock purchase draft, approve it, then receive stock into traceable batches.</p></div>
      </div>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="verification-success" role="status">{message}</p>}
      <form className="purchase-form" onSubmit={(event) => void saveDraft(event)}>
        <h4>{editingOrderId ? `Edit draft ${orders.find((order) => order.id === editingOrderId)?.orderNumber || ''}` : 'Create purchase draft'}</h4>
        {lowStockMedicines.length > 0 && (
          <div className="purchase-low-stock">
            <strong>Low-stock suggestions</strong>
            <small>Suggested quantities are planning aids only. Confirm the order with your supplier.</small>
            {lowStockMedicines.map((medicine) => <div key={medicine.id}>
              <span>{medicine.name} · {medicine.stock}/{medicine.reorderLevel} in stock</span>
              <button type="button" className="quiet-action" onClick={() => addLowStockSuggestion(medicine)}>Add suggestion</button>
            </div>)}
          </div>
        )}
        <div className="purchase-form-grid">
          <label>Supplier
            <select required value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
              <option value="">Select a supplier</option>
              {suppliers.filter((supplier) => supplier.isActive).map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
            </select>
          </label>
        </div>
        <div className="purchase-draft-lines">
          {draftLines.map((line, index) => (
            <div className="purchase-draft-line" key={index}>
              <label>Medicine
                <select required value={line.medicineId} onChange={(event) => setDraftLines((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, medicineId: event.target.value } : item))}>
                  <option value="">Choose medicine</option>
                  {medicines.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.name} · stock {medicine.stock}</option>)}
                </select>
              </label>
              <label>Order quantity<input type="number" min="1" max="1000000" required value={line.orderedQuantity} onChange={(event) => setDraftLines((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, orderedQuantity: event.target.value } : item))} /></label>
              <label>Quoted unit cost (₹)<input type="number" min="0" step="0.01" required value={line.quotedUnitCost} onChange={(event) => setDraftLines((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, quotedUnitCost: event.target.value } : item))} /></label>
              {draftLines.length > 1 && <button type="button" className="quiet-action danger-action" aria-label="Remove purchase line" onClick={() => setDraftLines((items) => items.filter((_, itemIndex) => itemIndex !== index))}><X className="icon" /></button>}
            </div>
          ))}
        </div>
        <div className="purchase-form-actions">
          <button type="button" className="quiet-action" onClick={() => setDraftLines((items) => [...items, emptyDraftLine()])}><Plus className="icon" /> Add medicine</button>
          {editingOrderId !== null && <button type="button" className="quiet-action" onClick={resetDraft}>Cancel edit</button>}
          <button className="primary-cta dark" type="submit" disabled={saving || !suppliers.some((supplier) => supplier.isActive)}>{saving ? 'Saving…' : editingOrderId ? 'Save draft' : 'Create draft'}</button>
        </div>
      </form>

      {receiptOrder && (
        <form className="purchase-form receipt-form" onSubmit={(event) => void submitReceipt(event)}>
          <div className="purchase-form-title"><h4>Receive {receiptOrder.orderNumber}</h4><button type="button" className="quiet-action" onClick={() => setReceiptOrderId(null)}>Close</button></div>
          <div className="purchase-form-grid">
            <label>Supplier invoice number<input required maxLength={120} value={receiptInvoice.supplierInvoiceNumber} onChange={(event) => setReceiptInvoice({ ...receiptInvoice, supplierInvoiceNumber: event.target.value })} /></label>
            <label>Invoice date<input type="date" required max={today} value={receiptInvoice.supplierInvoiceDate} onChange={(event) => setReceiptInvoice({ ...receiptInvoice, supplierInvoiceDate: event.target.value })} /></label>
            <label>Invoice total (₹)<input type="number" min="0" step="0.01" value={receiptInvoice.supplierInvoiceTotal} placeholder={receiptSubtotal.toFixed(2)} onChange={(event) => setReceiptInvoice({ ...receiptInvoice, supplierInvoiceTotal: event.target.value })} /></label>
            <label>Other charges (₹)<input type="number" min="0" step="0.01" value={receiptInvoice.otherCharges} onChange={(event) => setReceiptInvoice({ ...receiptInvoice, otherCharges: event.target.value })} /></label>
            <label className="purchase-form-wide">Reconciliation note<textarea maxLength={500} value={receiptInvoice.reconciliationNote} onChange={(event) => setReceiptInvoice({ ...receiptInvoice, reconciliationNote: event.target.value })} placeholder="Optional tax, freight, or invoice variance note" /></label>
          </div>
          <div className="purchase-draft-lines">
            {receiptOrder.lines.filter((line) => line.remainingQuantity > 0).map((line) => {
              const draft = receiptLines[line.id]
              return <div className="purchase-receipt-line" key={line.id}>
                <strong>{line.medicineName}<small>{line.remainingQuantity} outstanding · quoted ₹{line.quotedUnitCost.toFixed(2)}</small></strong>
                <label>Receive qty<input type="number" min="0" max={line.remainingQuantity} value={draft?.quantity || '0'} onChange={(event) => setReceiptLines((items) => ({ ...items, [line.id]: { ...items[line.id], quantity: event.target.value } }))} /></label>
                <label>Batch no.<input maxLength={100} value={draft?.batchNumber || ''} onChange={(event) => setReceiptLines((items) => ({ ...items, [line.id]: { ...items[line.id], batchNumber: event.target.value } }))} /></label>
                <label>Expiry<input type="date" min={today} value={draft?.expiryDate || ''} onChange={(event) => setReceiptLines((items) => ({ ...items, [line.id]: { ...items[line.id], expiryDate: event.target.value } }))} /></label>
                <label>Actual unit cost (₹)<input type="number" min="0" step="0.01" value={draft?.unitCost || ''} onChange={(event) => setReceiptLines((items) => ({ ...items, [line.id]: { ...items[line.id], unitCost: event.target.value } }))} /></label>
              </div>
            })}
          </div>
          <div className="purchase-form-actions"><button type="button" className="quiet-action" onClick={() => setReceiptOrderId(null)}>Cancel</button><button type="submit" className="primary-cta dark" disabled={saving}>{saving ? 'Recording…' : 'Record receipt & update stock'}</button></div>
          <small>Each receipt creates a distinct dated batch and a purchase stock movement. Partial receipts keep the remaining PO quantity open.</small>
        </form>
      )}

      <section className="purchase-list-panel">
        <h4>Purchase orders <span>{orders.length}</span></h4>
        {loading ? <p>Loading purchase orders…</p> : orders.length ? orders.map((order) => (
          <article className="purchase-order-card" key={order.id}>
            <div className="purchase-order-heading">
              <div><h5>{order.orderNumber} <span className={`purchase-status ${order.status}`}>{order.status.replaceAll('_', ' ')}</span></h5><p>{order.supplierName} · approval {order.approvalStatus}</p></div>
              <div className="purchase-order-actions">
                {order.status === 'draft' && <><button type="button" className="quiet-action" onClick={() => editDraft(order)}><Pencil className="icon" /> Edit</button><button type="button" className="quiet-action" disabled={saving} onClick={() => void runAction(order, 'submit')}>Submit</button></>}
                {canApprove && order.status === 'submitted' && <><button type="button" className="primary-cta dark" disabled={saving} onClick={() => void runAction(order, 'approve')}>Approve</button><button type="button" className="quiet-action danger-action" disabled={saving} onClick={() => void runAction(order, 'reject')}>Reject</button></>}
                {['ordered', 'partially_received'].includes(order.status) && <button type="button" className="primary-cta dark" disabled={saving} onClick={() => startReceipt(order)}>Receive stock</button>}
                {canApprove && ['draft', 'submitted', 'ordered'].includes(order.status) && <button type="button" className="quiet-action danger-action" disabled={saving} onClick={() => void runAction(order, 'cancel')}>Cancel</button>}
              </div>
            </div>
            <div className="purchase-order-lines">
              {order.lines.map((line) => <p key={line.id}><strong>{line.medicineName}</strong> · {line.receivedQuantity}/{line.orderedQuantity} received · {line.remainingQuantity} remaining · quoted ₹{line.quotedUnitCost.toFixed(2)}</p>)}
            </div>
            {order.rejectionReason && <p className="purchase-rejection">Reason: {order.rejectionReason}</p>}
            {order.receipts.map((receipt) => <details className="purchase-receipt-summary" key={receipt.id}>
              <summary>{receipt.receiptNumber} · invoice {receipt.supplierInvoiceNumber} · {receipt.reconciliationStatus} · variance ₹{receipt.reconciliationVariance.toFixed(2)}</summary>
              <p>Invoice date {receipt.supplierInvoiceDate} · total ₹{receipt.supplierInvoiceTotal.toFixed(2)} · item subtotal ₹{receipt.itemSubtotal.toFixed(2)} · other charges ₹{receipt.otherCharges.toFixed(2)}</p>
              {receipt.reconciliationNote && <p>Note: {receipt.reconciliationNote}</p>}
              {receipt.lines.map((line) => <p key={line.id}>{line.medicineName} · batch {line.batchNumber} · {line.quantity} · expires {line.expiryDate || 'not recorded'} · ₹{line.unitCost.toFixed(2)}</p>)}
              <button type="button" className="quiet-action" onClick={() => startCorrection(order.id, receipt)}>Correct receipt</button>
              {correctionReceipt?.receiptId === receipt.id && correctionReceipt.orderId === order.id && (
                <form className="receipt-correction-form" onSubmit={(event) => void submitCorrection(event)}>
                  <strong>Correct received quantities</strong>
                  {receipt.lines.map((line) => <label key={line.id}>{line.medicineName} · {line.batchNumber}
                    <input type="number" min="0" max="1000000" required value={correctionLines[line.id] ?? '0'} onChange={(event) => setCorrectionLines((items) => ({ ...items, [line.id]: event.target.value }))} />
                  </label>)}
                  <label>Correction reason<textarea required maxLength={500} value={correctionNote} onChange={(event) => setCorrectionNote(event.target.value)} /></label>
                  <small>Stock already sold or consumed cannot be reversed. Every correction is written to the purchase audit history.</small>
                  <div className="purchase-form-actions">
                    <button type="button" className="quiet-action" onClick={() => setCorrectionReceipt(null)}>Cancel</button>
                    <button type="submit" className="primary-cta dark" disabled={saving}>{saving ? 'Saving…' : 'Save correction'}</button>
                  </div>
                </form>
              )}
            </details>)}
          </article>
        )) : <p>No purchase orders created yet.</p>}
      </section>
    </section>
  )
}

function MarketplaceSettingsScreen({ token }: { token: string }) {
  const [form, setForm] = useState({ latitude: '', longitude: '', deliveryFee: '', pickupAvailable: true })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [upiQrFile, setUpiQrFile] = useState<File | null>(null)
  const [upiQrAvailable, setUpiQrAvailable] = useState(false)
  const [upiQrSaving, setUpiQrSaving] = useState(false)
  const [upiQrError, setUpiQrError] = useState('')
  const [upiQrMessage, setUpiQrMessage] = useState('')
  const upiQrFileInput = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let cancelled = false
    const loadSettings = async () => {
      try {
        const response = await ownerApiFetch('/api/owner/marketplace-settings', token)
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Could not load marketplace settings.')
        if (!cancelled) setForm({
          latitude: result.latitude === null ? '' : String(result.latitude),
          longitude: result.longitude === null ? '' : String(result.longitude),
          deliveryFee: result.deliveryFee === '' ? '' : String(result.deliveryFee),
          pickupAvailable: result.pickupAvailable,
        })
        if (!cancelled) setUpiQrAvailable(result.upiQrAvailable === true)
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load marketplace settings.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadSettings()
    return () => { cancelled = true }
  }, [token])

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const response = await ownerApiFetch('/api/owner/marketplace-settings', token, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: form.latitude.trim() ? Number(form.latitude) : null,
          longitude: form.longitude.trim() ? Number(form.longitude) : null,
          deliveryFee: form.deliveryFee.trim() ? Number(form.deliveryFee) : null,
          pickupAvailable: form.pickupAvailable,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save marketplace settings.')
      setMessage('Marketplace information saved. Customers will see your pickup, fee, and approximate distance details.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save marketplace settings.')
    } finally {
      setSaving(false)
    }
  }

  const uploadUpiQr = async () => {
    if (!upiQrFile) {
      setUpiQrError('Choose a PNG, JPEG, or WebP QR image first.')
      return
    }
    setUpiQrSaving(true)
    setUpiQrError('')
    setUpiQrMessage('')
    try {
      const body = new FormData()
      body.append('file', upiQrFile)
      const response = await ownerApiFetch('/api/owner/marketplace-settings/upi-qr', token, {
        method: 'POST',
        body,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save your UPI QR image.')
      setUpiQrAvailable(true)
      setUpiQrFile(null)
      if (upiQrFileInput.current) upiQrFileInput.current.value = ''
      setUpiQrMessage('Your UPI QR is saved and will be shown to customers at checkout.')
    } catch (requestError) {
      setUpiQrError(requestError instanceof Error ? requestError.message : 'Could not save your UPI QR image.')
    } finally {
      setUpiQrSaving(false)
    }
  }

  const removeUpiQr = async () => {
    setUpiQrSaving(true)
    setUpiQrError('')
    setUpiQrMessage('')
    try {
      const response = await ownerApiFetch('/api/owner/marketplace-settings/upi-qr', token, { method: 'DELETE' })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Could not remove your UPI QR image.')
      }
      setUpiQrAvailable(false)
      setUpiQrFile(null)
      if (upiQrFileInput.current) upiQrFileInput.current.value = ''
      setUpiQrMessage('Your UPI QR has been removed.')
    } catch (requestError) {
      setUpiQrError(requestError instanceof Error ? requestError.message : 'Could not remove your UPI QR image.')
    } finally {
      setUpiQrSaving(false)
    }
  }

  return (
    <section className="marketplace-settings-panel">
      <div className="pharmacy-page-heading">
        <div><h3>Marketplace listing details</h3><p>Set disclosed delivery fees, pickup availability, and optional coordinates for approximate distance.</p></div>
      </div>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="verification-success" role="status">{message}</p>}
      {loading ? <p className="inventory-note">Loading marketplace settings…</p> : (
        <>
          <form className="marketplace-settings-form" onSubmit={(event) => void saveSettings(event)}>
            <label>Delivery fee (₹)
              <input type="number" min="0" max="100000" step="0.01" placeholder="Leave blank if not disclosed" value={form.deliveryFee} onChange={(event) => setForm((current) => ({ ...current, deliveryFee: event.target.value }))} />
            </label>
            <label className="marketplace-pickup-toggle">
              <input type="checkbox" checked={form.pickupAvailable} onChange={(event) => setForm((current) => ({ ...current, pickupAvailable: event.target.checked }))} />
              <span>Customers can pick up orders from this pharmacy</span>
            </label>
            <div className="marketplace-coordinate-note">Coordinates are used only for approximate straight-line distance; no reverse geocoding is performed.</div>
            <label>Latitude
              <input type="number" min="-90" max="90" step="any" placeholder="Optional" value={form.latitude} onChange={(event) => setForm((current) => ({ ...current, latitude: event.target.value }))} />
            </label>
            <label>Longitude
              <input type="number" min="-180" max="180" step="any" placeholder="Optional" value={form.longitude} onChange={(event) => setForm((current) => ({ ...current, longitude: event.target.value }))} />
            </label>
            <button type="submit" className="accept-action" disabled={saving}>{saving ? 'Saving…' : 'Save marketplace details'}</button>
          </form>
          <section className="marketplace-upi-settings">
            <div>
              <h4>UPI QR code</h4>
              <p>Customers can scan this code at checkout. UPI orders remain pending until a payment gateway confirms payment.</p>
            </div>
            <label>
              Upload QR image (PNG, JPEG, or WebP; max 1 MB)
              <input
                ref={upiQrFileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  if (file && !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
                    setUpiQrError('Choose a PNG, JPEG, or WebP QR image.')
                    setUpiQrFile(null)
                    event.currentTarget.value = ''
                    return
                  }
                  if (file && file.size > 1024 * 1024) {
                    setUpiQrError('UPI QR images must be 1 MB or smaller.')
                    setUpiQrFile(null)
                    event.currentTarget.value = ''
                    return
                  }
                  setUpiQrFile(file)
                  setUpiQrError('')
                  setUpiQrMessage('')
                }}
              />
            </label>
            <p className="marketplace-upi-status">{upiQrAvailable ? 'A UPI QR is saved for your pharmacy.' : 'No UPI QR has been added.'}{upiQrFile ? ` Selected: ${upiQrFile.name}` : ''}</p>
            {upiQrError && <p className="owner-form-error" role="alert">{upiQrError}</p>}
            {upiQrMessage && <p className="verification-success" role="status">{upiQrMessage}</p>}
            <div className="marketplace-upi-actions">
              <button type="button" className="accept-action" disabled={upiQrSaving || !upiQrFile} onClick={() => void uploadUpiQr()}>{upiQrSaving ? 'Saving…' : 'Save UPI QR'}</button>
              {upiQrAvailable && <button type="button" className="quiet-action" disabled={upiQrSaving} onClick={() => void removeUpiQr()}>Remove QR</button>}
            </div>
          </section>
        </>
      )}
    </section>
  )
}

function PharmacyVerificationScreen({ token }: { token: string }) {
  const [form, setForm] = useState({ registrationNumber: '', licenseNumber: '', authorizedPharmacistName: '', authorizedPharmacistRegistration: '', evidenceUrl: '' })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setMessage(''); setError('')
    try { const response = await ownerApiFetch('/api/owner/pharmacy/onboard', token, { method: 'POST', body: JSON.stringify(form) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setMessage(`Application submitted on ${new Date(result.submittedAt).toLocaleString()}. An administrator will review your evidence.`) } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not submit verification.') }
  }
  return <section className="verification-panel"><div className="pharmacy-page-heading"><div><h3>Submit pharmacy verification</h3><p>Provide registration and pharmacist evidence. Marketplace access stays disabled until approval. Prescription review is available only when this owner account name exactly matches the approved authorized pharmacist name.</p></div></div>{message && <p className="verification-success">{message}</p>}{error && <p className="owner-form-error">{error}</p>}<form className="verification-form" onSubmit={submit}>{[['registrationNumber','Pharmacy registration number'],['licenseNumber','Drug license number'],['authorizedPharmacistName','Authorized pharmacist name'],['authorizedPharmacistRegistration','Pharmacist registration number'],['evidenceUrl','Evidence link (secure document URL)']].map(([key,label]) => <label key={key}>{label}<input required value={form[key as keyof typeof form]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} placeholder={label} /></label>)}<button className="primary-cta dark" type="submit">Submit for admin review <ArrowUpRight className="icon" /></button></form></section>
}

type OwnerDashboardData = {
  kpis: {
    activeMedicines: number
    sellableUnits: number
    lowStock: number
    outOfStock: number
    pendingOrders: number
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
  sales: OwnerSalesPoint[]
  recentStockMovements: StockMovement[]
  recentOrderEvents: Array<{ id: number; orderId: number; orderNumber: string; status: string; actorName: string; createdAt: string; note: string | null }>
}

type OwnerDashboardAlerts = {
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
}

function PharmacyOverviewScreen({
  session,
  onOpenInventory,
  onOpenOrders,
  onOpenOrder,
}: {
  session: OwnerSession
  onOpenInventory: (filter?: string) => void
  onOpenOrders: (filter?: string) => void
  onOpenOrder: (id: number) => void
}) {
  const [range, setRange] = useState<'today' | 'week' | 'month'>('week')
  const [dashboard, setDashboard] = useState<OwnerDashboardData | null>(null)
  const [alerts, setAlerts] = useState<OwnerDashboardAlerts | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const loadDashboard = async () => {
      setLoading(true)
      setError('')
      try {
        const [dashboardResponse, alertsResponse] = await Promise.all([
          ownerApiFetch(`/api/owner/dashboard?range=${range}`, session.token),
          ownerApiFetch('/api/owner/alerts', session.token),
        ])
        const [dashboardResult, alertsResult] = await Promise.all([dashboardResponse.json(), alertsResponse.json()])
        if (!dashboardResponse.ok) throw new Error(dashboardResult.error || 'Could not load your dashboard.')
        if (!alertsResponse.ok) throw new Error(alertsResult.error || 'Could not load inventory alerts.')
        if (!cancelled) {
          setDashboard(dashboardResult as OwnerDashboardData)
          setAlerts(alertsResult as OwnerDashboardAlerts)
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not load your dashboard.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    // oxlint-disable-next-line react/set-state-in-effect
    void loadDashboard()
    return () => {
      cancelled = true
    }
  }, [session.token, range])

  const kpis = dashboard?.kpis
  const expiringWithin = (days: number) => alerts?.expiringBatches.filter((batch) =>
    batch.daysUntilExpiry >= 0 && batch.daysUntilExpiry <= days) ?? []
  const lowStock = alerts?.lowStock.slice(0, 4) ?? []
  const recentMovementSummaries = summarizeRecentStockMovements(dashboard?.recentStockMovements ?? [])
  const grossSalesTotal = dashboard?.sales.reduce((sum, point) => sum + point.grossSales, 0) ?? 0
  const collectedPaymentsTotal = dashboard?.sales.reduce((sum, point) => sum + point.collectedPayments, 0) ?? 0
  const address = [
    session.user.pharmacyAddress,
    session.user.pharmacyCity,
    session.user.pharmacyState,
    session.user.pharmacyPostalCode,
  ].filter(Boolean).join(', ')

  return (
    <section className="pharmacy-overview">
      <article className="pharmacy-welcome-card">
        <div>
          <span className="eyebrow">YOUR PHARMACY</span>
          <h3>{session.user.pharmacyName}</h3>
          <p>Welcome, {session.user.fullName}. This workspace and inventory belong to your pharmacy.</p>
          <button className="accept-action" onClick={() => onOpenInventory()}><Pill className="icon" /> Manage medicines</button>
        </div>
        <div className="pharmacy-welcome-mark"><span>P+</span></div>
      </article>

      <div className="pharmacy-owner-details">
        <div><span>Owner account</span><strong>{session.user.email}</strong></div>
        <div><span>Contact</span><strong>{session.user.pharmacyPhone || session.user.phone || 'Not added'}</strong></div>
        <div><span>Pharmacy address</span><strong>{address || 'Add an address to your pharmacy profile'}</strong></div>
      </div>

      <div className="inventory-overview-grid">
        <button type="button" className="inventory-overview-card" onClick={() => onOpenInventory()}>
          <span className="inventory-overview-icon"><Pill className="icon" /></span>
          <span>Active products</span>
          <strong>{loading ? '—' : kpis?.activeMedicines ?? 0}</strong>
        </button>
        <button type="button" className="inventory-overview-card" onClick={() => onOpenInventory('filter=low-stock')}>
          <span className="inventory-overview-icon warning"><BadgeAlert className="icon" /></span>
          <span>Low stock</span>
          <strong>{loading ? '—' : kpis?.lowStock ?? 0}</strong>
        </button>
        <button type="button" className="inventory-overview-card" onClick={() => onOpenInventory('filter=out-of-stock')}>
          <span className="inventory-overview-icon danger"><Package className="icon" /></span>
          <span>Out of stock</span>
          <strong>{loading ? '—' : kpis?.outOfStock ?? 0}</strong>
        </button>
        <button type="button" className="inventory-overview-card" onClick={() => onOpenInventory()}>
          <span className="inventory-overview-icon"><PackageCheck className="icon" /></span>
          <span>Sellable units</span>
          <strong>{loading ? '—' : (kpis?.sellableUnits ?? 0).toLocaleString('en-IN')}</strong>
        </button>
        <button type="button" className="inventory-overview-card" onClick={() => onOpenOrders('status=pending')}>
          <span className="inventory-overview-icon"><ShoppingBag className="icon" /></span>
          <span>Pending orders</span>
          <strong>{loading ? '—' : kpis?.pendingOrders ?? 0}</strong>
        </button>
        <button type="button" className="inventory-overview-card expiry-risk" onClick={() => onOpenInventory('filter=expiring&days=7')}>
          <span className="inventory-overview-icon warning"><CalendarDays className="icon" /></span>
          <span>Expiring batches · 7 days</span>
          <strong>{loading ? '—' : `${kpis?.batches7Days ?? 0} / ${kpis?.units7Days ?? 0} units`}</strong>
          <small>{loading ? '—' : `₹${(kpis?.purchaseCostAtRisk7Days ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })} purchase cost at risk`}</small>
        </button>
        <button type="button" className="inventory-overview-card expiry-risk" onClick={() => onOpenInventory('filter=expiring&days=30')}>
          <span className="inventory-overview-icon warning"><CalendarDays className="icon" /></span>
          <span>Expiring batches · 30 days</span>
          <strong>{loading ? '—' : `${kpis?.batches30Days ?? 0} / ${kpis?.units30Days ?? 0} units`}</strong>
          <small>{loading ? '—' : `₹${(kpis?.purchaseCostAtRisk30Days ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })} purchase cost at risk`}</small>
        </button>
        <button type="button" className="inventory-overview-card expiry-risk" onClick={() => onOpenInventory('filter=expiring&days=90')}>
          <span className="inventory-overview-icon warning"><CalendarDays className="icon" /></span>
          <span>Expiring batches · 90 days</span>
          <strong>{loading ? '—' : `${kpis?.batches90Days ?? 0} / ${kpis?.units90Days ?? 0} units`}</strong>
          <small>{loading ? '—' : `₹${(kpis?.purchaseCostAtRisk90Days ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })} purchase cost at risk`}</small>
        </button>
      </div>

      {error && <p className="owner-form-error" role="alert">{error}</p>}
      <section className="owner-sales-panel">
        <div className="sales-panel-header">
          <div><h3>Sales performance</h3><p>Gross order value excludes cancelled and declined orders. Collected totals include only payments marked paid.</p></div>
          <div className="sales-range-tabs" role="group" aria-label="Sales trend range">
            {(['today', 'week', 'month'] as const).map((value) => (
              <button type="button" key={value} className={range === value ? 'active' : ''} aria-pressed={range === value} onClick={() => setRange(value)}>
                {value === 'today' ? 'Today' : value === 'week' ? 'Week' : 'Month'}
              </button>
            ))}
          </div>
        </div>
        <div className="sales-trend-summary">
          <div className="sales-metric gross-metric"><span>Gross order value</span><strong>₹{grossSalesTotal.toLocaleString('en-IN')}</strong><small>Includes unpaid orders</small></div>
          <div className="sales-metric collected-metric"><span>Collected payments</span><strong>₹{collectedPaymentsTotal.toLocaleString('en-IN')}</strong><small>Confirmed as paid</small></div>
        </div>
        {loading ? <p className="inventory-note">Loading sales trends…</p> : (
          <div className="sales-trend-chart" role="img" aria-label={`${range} chart comparing gross order value and collected payments`}>
            <Suspense fallback={<p className="inventory-note">Loading chart…</p>}>
              <OwnerSalesChart data={dashboard?.sales ?? []} range={range} />
            </Suspense>
          </div>
        )}
        <div className="sales-trend-legend"><span><i className="gross-bar" /> Gross order value</span><span><i className="collected-bar" /> Collected payments</span></div>
        <p className="sales-payment-note">A UPI QR scan does not confirm payment; collections appear after a payment is recorded as paid.</p>
      </section>

      <div className="owner-tracking-grid">
      <section className="pharmacy-low-stock">
        <div className="pharmacy-page-heading">
          <div><h3>Inventory attention</h3><p>Sellable stock from batches and medicine reorder thresholds.</p></div>
          <button className="text-action" onClick={() => onOpenInventory('filter=low-stock')}>View low stock</button>
        </div>
        {loading ? <p className="inventory-note">Loading your inventory…</p> : lowStock.length ? (
          <div className="low-stock-list">
            {lowStock.map((item) => (
              <button type="button" className="low-stock-row" key={item.medicineId} onClick={() => onOpenInventory(item.sellableStock === 0 ? 'filter=out-of-stock' : 'filter=low-stock')}>
                <span className="low-stock-pip"><Pill className="icon" /></span>
                <div><strong>{item.name}</strong><small>Reorder alert at {item.reorderLevel}</small></div>
                <span className={item.sellableStock === 0 ? 'danger-tag' : 'warning-tag'}>
                  {item.sellableStock === 0 ? 'Out of stock' : `${item.sellableStock} left`}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="empty-state-card compact-empty">No low-stock medicines in your inventory.</div>
        )}
        <div className="expiry-attention">
          <h4>Expiring within 30 days</h4>
          {expiringWithin(30).length ? expiringWithin(30).slice(0, 5).map((batch) => (
            <button type="button" className="expiry-attention-row" key={`${batch.medicineId}-${batch.batchNumber}`} onClick={() => onOpenInventory('filter=expiring&days=30')}>
              <strong>{batch.medicineName} · {batch.batchNumber}</strong>
              <span>{batch.sellableQuantity} sellable · {new Date(`${batch.expiryDate.slice(0, 10)}T00:00:00`).toLocaleDateString()} · ₹{batch.purchaseCostAtRisk.toLocaleString('en-IN', { maximumFractionDigits: 2 })} at risk</span>
            </button>
          )) : <p>No batches expire in the next 30 days.</p>}
        </div>
      </section>
      <section className="stock-movement-panel">
        <div className="pharmacy-page-heading"><div><h3>Recent stock activity</h3><p>Stock is deducted when orders are placed; quick manual edits are grouped.</p></div></div>
        {loading ? <p className="inventory-note">Loading movement history…</p> : dashboard?.recentStockMovements.length ? (
          <div className="stock-movement-list">{recentMovementSummaries.slice(0, 6).map((movement) => (
            <article key={movement.id}>
              <span className={movement.quantityChange < 0 ? 'stock-movement-icon decrease' : 'stock-movement-icon'}>{movement.quantityChange < 0 ? <Minus className="icon" /> : <Plus className="icon" />}</span>
              <div>
                <strong>{movement.medicineName}</strong>
                <small>
                  {movement.type === 'adjustment' ? 'Manual stock adjustment' : movement.note || movement.type}
                  {' · '}{movement.actorName || movement.actorEmail || 'actor not recorded'}
                  {movement.changeCount > 1 ? ` · ${movement.changeCount} edits` : ''}
                  {' · '}{new Date(movement.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                </small>
              </div>
              <b className={movement.quantityChange < 0 ? 'decrease' : ''}>
                {movement.quantityChange > 0 ? '+' : ''}{movement.quantityChange}
                {movement.changeCount > 1 ? ' net' : ''}
              </b>
            </article>
          ))}</div>
        ) : <div className="empty-state-card compact-empty">Stock changes will be tracked here.</div>}
      </section>
      <section className="owner-recent-orders">
        <div className="pharmacy-page-heading"><div><h3>Recent order status changes</h3><p>Latest fulfillment events for your pharmacy’s orders.</p></div><button type="button" className="text-action" onClick={() => onOpenOrders()}>View orders</button></div>
        {loading ? <p className="inventory-note">Loading order activity…</p> : dashboard?.recentOrderEvents.length ? (
          <div className="owner-recent-order-list">{dashboard.recentOrderEvents.slice(0, 8).map((event) => (
            <button type="button" key={event.id} onClick={() => onOpenOrder(event.orderId)}>
              <span className="owner-recent-order-icon"><ShoppingBag className="icon" /></span>
              <span><strong>{event.orderNumber}</strong><small>{orderStatusLabel[event.status] ?? event.status} · {event.actorName} · {new Date(event.createdAt).toLocaleString('en-IN')}</small></span>
              <strong>Open</strong>
            </button>
          ))}</div>
        ) : <div className="empty-state-card compact-empty">Order status changes will appear here.</div>}
      </section>
      </div>
    </section>
  )
}

function OwnerReturnReviewCard({
  request,
  token,
  onUpdated,
}: {
  request: CustomerReturnRequest
  token: string
  onUpdated: (order: CustomerOrder) => void
}) {
  const [reason, setReason] = useState('')
  const [items, setItems] = useState(() => Object.fromEntries(request.items.map((item) => [item.id, {
    receivedQuantity: '0',
    disposition: 'quarantine',
    restockSellable: false,
    lawfulRestockConfirmed: false,
  }])))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const decide = async (decision: 'approved' | 'rejected') => {
    setSaving(true)
    setError('')
    try {
      const response = await ownerApiFetch(`/api/owner/returns/${request.id}/decision`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          reason: reason.trim(),
          ...(decision === 'approved' ? {
            items: request.items.map((item) => ({
              returnItemId: item.id,
              receivedQuantity: Number(items[item.id]?.receivedQuantity ?? 0),
              disposition: items[item.id]?.disposition ?? 'quarantine',
              restockSellable: items[item.id]?.restockSellable ?? false,
              lawfulRestockConfirmed: items[item.id]?.lawfulRestockConfirmed ?? false,
            })),
          } : {}),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save this return decision.')
      onUpdated(result as CustomerOrder)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save this return decision.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <article className="owner-return-review">
      <header><strong>Return request #{request.id}</strong><span>Requested {new Date(request.createdAt).toLocaleString('en-IN')}</span></header>
      <p>Customer reason: {request.reason}</p>
      {request.items.map((item) => {
        const values = items[item.id]
        const canInspectForRestock = values?.disposition === 'inspected' &&
          Number(values.receivedQuantity) > 0 &&
          !item.prescriptionRequired
        return (
          <div className="owner-return-item" key={item.id}>
            <strong>{item.name} · requested {item.requestedQuantity}</strong>
            <label>
              Received quantity
              <input
                type="number"
                min="0"
                max={item.requestedQuantity}
                step="1"
                value={values?.receivedQuantity ?? '0'}
                onChange={(event) => setItems((current) => ({
                  ...current,
                  [item.id]: { ...current[item.id], receivedQuantity: event.target.value },
                }))}
              />
            </label>
            <label>
              Disposition
              <select
                value={values?.disposition ?? 'quarantine'}
                onChange={(event) => setItems((current) => ({
                  ...current,
                  [item.id]: {
                    ...current[item.id],
                    disposition: event.target.value,
                    restockSellable: false,
                    lawfulRestockConfirmed: false,
                  },
                }))}
              >
                <option value="quarantine">Quarantine (non-sellable)</option>
                <option value="damaged">Damaged (non-sellable)</option>
                <option value="non_returnable">Non-returnable (non-sellable)</option>
                <option value="inspected">Inspected</option>
              </select>
            </label>
            {canInspectForRestock && (
              <div className="owner-return-attestation">
                <label>
                  <input
                    type="checkbox"
                    checked={values?.restockSellable ?? false}
                    onChange={(event) => setItems((current) => ({
                      ...current,
                      [item.id]: {
                        ...current[item.id],
                        restockSellable: event.target.checked,
                        lawfulRestockConfirmed: event.target.checked ? current[item.id]?.lawfulRestockConfirmed ?? false : false,
                      },
                    }))}
                  />
                  Add inspected units back to sellable stock
                </label>
                {values?.restockSellable && (
                  <label>
                    <input
                      type="checkbox"
                      checked={values.lawfulRestockConfirmed}
                      onChange={(event) => setItems((current) => ({
                        ...current,
                        [item.id]: { ...current[item.id], lawfulRestockConfirmed: event.target.checked },
                      }))}
                    />
                    I confirm this restock is permitted by applicable policy
                  </label>
                )}
              </div>
            )}
            {item.prescriptionRequired && <small>Prescription medicines cannot be restored to sellable stock.</small>}
          </div>
        )
      })}
      <p className="return-safety-note">Received goods stay non-sellable by default. Sellable restock is limited to inspected, non-prescription, unexpired original batches and requires an explicit policy attestation.</p>
      <label>
        Decision reason
        <textarea required minLength={3} maxLength={1000} rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      <div className="owner-order-actions">
        <button type="button" className="decline-action" disabled={saving || reason.trim().length < 3} onClick={() => void decide('rejected')}>Reject request</button>
        <button type="button" className="accept-action" disabled={saving || reason.trim().length < 3} onClick={() => void decide('approved')}>{saving ? 'Saving…' : 'Approve received items'}</button>
      </div>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
    </article>
  )
}

type PosInvoice = {
  invoiceNumber: string
  currency: string
  subtotal: number
  taxAmount: number
  total: number
  taxBreakdown: Array<{ rate: number; taxableAmount: number; taxAmount: number }>
  items: Array<{
    medicineId: number
    name: string
    sku: string | null
    hsnCode: string | null
    quantity: number
    quantityUnit: string
    packQuantity: number | null
    packUnit: string | null
    baseUnitQuantity: number | null
    unitPrice: number
    taxableAmount: number
    gstRate: number
    taxAmount: number
    lineTotal: number
  }>
  pharmacy: {
    name: string
    legalName: string | null
    phone: string | null
    address: string | null
    city: string | null
    state: string | null
    postalCode: string | null
    gstin: string | null
  }
  issuedAt: string
}

type PosSaleSummary = {
  id: number
  orderNumber: string
  total: number
  paymentMethod: string
  paymentStatus: string
  createdAt: string
  invoiceNumber: string | null
}

type PosPrescription = {
  id: number
  customerName: string
  validUntil: string
  items: Array<{ medicineId: number; medicineName: string; remainingQuantity: number }>
}

function PharmacyPosScreen({ token }: { token: string }) {
  const [inventory, setInventory] = useState<InventoryRecord[]>([])
  const [sales, setSales] = useState<PosSaleSummary[]>([])
  const [prescriptions, setPrescriptions] = useState<PosPrescription[]>([])
  const [prescriptionAccessDenied, setPrescriptionAccessDenied] = useState(false)
  const [cart, setCart] = useState<Array<{ medicine: InventoryRecord; quantity: number; prescriptionId: string }>>([])
  const [search, setSearch] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'other'>('cash')
  const [paymentReference, setPaymentReference] = useState('')
  const [invoice, setInvoice] = useState<PosInvoice | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const idempotencyKey = useRef<string | null>(null)

  const loadPosData = useCallback(async () => {
    try {
      const [inventoryResponse, salesResponse, prescriptionResponse] = await Promise.all([
        ownerApiFetch('/api/medicines', token),
        ownerApiFetch('/api/owner/pos/sales', token),
        ownerApiFetch('/api/owner/pos/prescriptions', token),
      ])
      const [inventoryResult, salesResult, prescriptionResult] = await Promise.all([
        inventoryResponse.json(),
        salesResponse.json(),
        prescriptionResponse.json(),
      ])
      if (!inventoryResponse.ok) throw new Error(inventoryResult.error || 'Could not load pharmacy inventory.')
      if (!salesResponse.ok) throw new Error(salesResult.error || 'Could not load recent POS sales.')
      if (!prescriptionResponse.ok && prescriptionResponse.status !== 403) {
        throw new Error(prescriptionResult.error || 'Could not load approved prescriptions.')
      }
      setInventory(inventoryResult as InventoryRecord[])
      setSales(salesResult as PosSaleSummary[])
      setPrescriptions(prescriptionResponse.ok ? prescriptionResult as PosPrescription[] : [])
      setPrescriptionAccessDenied(prescriptionResponse.status === 403)
      setError('')
      return true
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load point-of-sale data.')
      return false
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    // This effect synchronizes the POS screen with live server inventory and saved sales.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadPosData()
  }, [loadPosData])

  useEffect(() => {
    idempotencyKey.current = null
  }, [cart, paymentMethod, paymentReference])

  const matchingMedicines = inventory
    .filter((medicine) => {
      const term = search.trim().toLocaleLowerCase()
      return !term || [medicine.name, medicine.sku, medicine.genericName, medicine.brandName]
        .some((value) => value?.toLocaleLowerCase().includes(term))
    })
    .slice(0, 30)

  const addMedicine = (medicine: InventoryRecord) => {
    const available = medicine.availableQuantity ?? medicine.availableStock ?? medicine.stock
    if (!medicine.available || available < 1) {
      setError(`${medicine.name} has no sellable stock.`)
      return
    }
    setError('')
    const existing = cart.find((line) => line.medicine.id === medicine.id)
    if (existing) {
      if (existing.quantity >= available) {
        setError(`Only ${available} packs of ${medicine.name} are available.`)
        return
      }
      setCart(cart.map((line) => line.medicine.id === medicine.id
        ? { ...line, quantity: line.quantity + 1 }
        : line))
      return
    }
    setCart([...cart, { medicine, quantity: 1, prescriptionId: '' }])
  }

  const invoiceTotals = cart.reduce((totals, line) => {
    const subtotalCents = Math.round(line.medicine.price * 100) * line.quantity
    const taxCents = Math.round(subtotalCents * line.medicine.gstRate / 100)
    return {
      subtotalCents: totals.subtotalCents + subtotalCents,
      taxCents: totals.taxCents + taxCents,
    }
  }, { subtotalCents: 0, taxCents: 0 })

  const recordSale = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!cart.length) {
      setError('Scan or add at least one medicine before completing the sale.')
      return
    }
    if (cart.some((line) => line.medicine.prescriptionRequired && !/^[1-9]\d*$/.test(line.prescriptionId))) {
      setError('Enter the approved prescription ID for every prescription-only medicine.')
      return
    }
    if (paymentMethod === 'cash' && paymentReference.trim()) {
      setError('A payment reference can only be recorded for UPI or other non-cash payments.')
      return
    }
    setSaving(true)
    setError('')
    setMessage('')
    idempotencyKey.current ??= crypto.randomUUID()
    try {
      const response = await ownerApiFetch('/api/owner/pos/sales', token, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey.current,
        },
        body: JSON.stringify({
          items: cart.map((line) => ({
            medicineId: line.medicine.id,
            quantity: line.quantity,
            ...(line.prescriptionId ? { prescriptionId: Number(line.prescriptionId) } : {}),
          })),
          paymentMethod,
          ...(paymentReference.trim() ? { paymentReference: paymentReference.trim() } : {}),
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not complete POS sale.')
      setInvoice(result.invoice as PosInvoice)
      setMessage(`Sale ${result.orderNumber} completed. Invoice ${result.invoice.invoiceNumber} is ready.`)
      setCart([])
      setPaymentReference('')
      idempotencyKey.current = null
      await loadPosData()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not complete POS sale.')
    } finally {
      setSaving(false)
    }
  }

  const showSavedInvoice = async (sale: PosSaleSummary) => {
    setError('')
    try {
      const response = await ownerApiFetch(`/api/owner/pos/sales/${sale.id}/invoice`, token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load the saved invoice.')
      setInvoice(result as PosInvoice)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load the saved invoice.')
    }
  }

  return (
    <section className="pos-screen">
      <header className="pos-heading">
        <div>
          <p className="eyebrow">COUNTER CHECKOUT</p>
          <h3>Walk-in sale</h3>
          <p>POS and online orders deduct from the same batch inventory.</p>
        </div>
        <button type="button" className="quiet-action" onClick={() => void loadPosData()}>Refresh stock</button>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="verification-success" role="status">{message}</p>}

      <form className="pos-layout" onSubmit={(event) => void recordSale(event)}>
        <section className="pos-catalog">
          <label className="pos-search">
            <Search className="icon" />
            <input
              type="search"
              autoComplete="off"
              placeholder="Scan barcode or search medicine / SKU"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                const barcodeMatch = inventory.find((medicine) =>
                  medicine.sku?.toLocaleLowerCase() === search.trim().toLocaleLowerCase())
                if (barcodeMatch) {
                  addMedicine(barcodeMatch)
                  setSearch('')
                } else {
                  setError('No exact SKU or barcode match. Search and select a medicine.')
                }
              }}
            />
          </label>
          <div className="pos-product-list">
            {loading ? <p className="empty-state-card compact-empty">Loading sellable inventory…</p> :
              matchingMedicines.map((medicine) => {
                const available = medicine.availableQuantity ?? medicine.availableStock ?? medicine.stock
                return (
                  <button
                    type="button"
                    className="pos-product"
                    key={medicine.id}
                    disabled={!medicine.available || available < 1}
                    onClick={() => addMedicine(medicine)}
                  >
                    <span><strong>{medicine.name}</strong><small>{medicine.sku || 'No SKU'} · {available} available · {medicine.pack || 'per unit'}</small></span>
                    <strong>₹{medicine.price.toFixed(2)}</strong>
                  </button>
                )
              })}
            {!loading && matchingMedicines.length === 0 && <p className="empty-state-card compact-empty">No medicines match this search.</p>}
          </div>
        </section>

        <section className="pos-checkout">
          <h4>Bill items <span>{cart.length}</span></h4>
          {cart.length ? <div className="pos-cart-list">
            {cart.map((line) => {
              const available = line.medicine.availableQuantity ?? line.medicine.availableStock ?? line.medicine.stock
              const lineSubtotalCents = Math.round(line.medicine.price * 100) * line.quantity
              const lineTaxCents = Math.round(lineSubtotalCents * line.medicine.gstRate / 100)
              return (
                <article className="pos-cart-item" key={line.medicine.id}>
                  <div className="pos-cart-product">
                    <strong>{line.medicine.name}</strong>
                    <small>{line.medicine.pack || 'Per unit'} · ₹{line.medicine.price.toFixed(2)} each · GST {line.medicine.gstRate}%</small>
                  </div>
                  <label className="pos-quantity">
                    <span>Qty</span>
                    <input
                      type="number"
                      min="1"
                      max={available}
                      value={line.quantity}
                      onChange={(event) => {
                        const nextQuantity = Number(event.target.value)
                        if (!Number.isSafeInteger(nextQuantity) || nextQuantity < 1 || nextQuantity > available) return
                        setCart((current) => current.map((item) => item.medicine.id === line.medicine.id
                          ? { ...item, quantity: nextQuantity }
                          : item))
                      }}
                    />
                  </label>
                  <strong>₹{((lineSubtotalCents + lineTaxCents) / 100).toFixed(2)}</strong>
                  {line.medicine.prescriptionRequired && (
                    <label className="pos-prescription">
                      Approved prescription and patient
                      <select
                        required
                        value={line.prescriptionId}
                        onChange={(event) => setCart((current) => current.map((item) => item.medicine.id === line.medicine.id
                          ? { ...item, prescriptionId: event.target.value }
                          : item))}
                      >
                        <option value="">Select current prescription</option>
                        {prescriptions
                          .filter((prescription) => prescription.items.some((item) =>
                            item.medicineId === line.medicine.id && item.remainingQuantity >= line.quantity))
                          .map((prescription) => (
                            <option key={prescription.id} value={prescription.id}>
                              #{prescription.id} · {prescription.customerName} · valid to {prescription.validUntil}
                            </option>
                          ))}
                      </select>
                      {prescriptionAccessDenied && <small>Only the authorized pharmacist can view or dispense against prescriptions.</small>}
                    </label>
                  )}
                  <button type="button" className="pos-remove" onClick={() => setCart((current) => current.filter((item) => item.medicine.id !== line.medicine.id))}>Remove</button>
                </article>
              )
            })}
          </div> : <p className="pos-empty-cart">Scan a barcode or search to add products.</p>}

          <label className="pos-field">Payment method
            <select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as 'cash' | 'upi' | 'other')}>
              <option value="cash">Cash received (mark paid)</option>
              <option value="upi">UPI (pending confirmation)</option>
              <option value="other">Other (pending confirmation)</option>
            </select>
          </label>
          {paymentMethod !== 'cash' && <label className="pos-field">Payment reference (does not confirm payment)
            <input maxLength={120} value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} />
          </label>}
          <div className="pos-totals">
            <p><span>Subtotal</span><strong>₹{(invoiceTotals.subtotalCents / 100).toFixed(2)}</strong></p>
            <p><span>GST</span><strong>₹{(invoiceTotals.taxCents / 100).toFixed(2)}</strong></p>
            <p className="pos-grand-total"><span>Total</span><strong>₹{((invoiceTotals.subtotalCents + invoiceTotals.taxCents) / 100).toFixed(2)}</strong></p>
          </div>
          <button type="submit" className="primary-cta dark pos-submit" disabled={saving || loading || cart.length === 0}>
            {saving ? 'Saving sale…' : 'Complete sale & create invoice'}
          </button>
        </section>
      </form>

      <section className="pos-recent-sales">
        <h4>Recent counter sales</h4>
        {sales.length ? sales.slice(0, 8).map((sale) => (
          <button type="button" key={sale.id} onClick={() => void showSavedInvoice(sale)}>
            <span><strong>{sale.orderNumber}</strong><small>{new Date(sale.createdAt).toLocaleString()} · {sale.paymentMethod} · {sale.paymentStatus}</small></span>
            <span>₹{sale.total.toFixed(2)}<small>{sale.invoiceNumber || 'Invoice unavailable'}</small></span>
          </button>
        )) : <p className="pos-empty-cart">Completed POS sales will appear here.</p>}
      </section>

      {invoice && <section className="pos-invoice-print">
        <div className="pos-invoice-header">
          <div><h2>{invoice.pharmacy.legalName || invoice.pharmacy.name}</h2>{invoice.pharmacy.legalName && <p>Trading as {invoice.pharmacy.name}</p>}<p>{[invoice.pharmacy.address, invoice.pharmacy.city, invoice.pharmacy.state, invoice.pharmacy.postalCode].filter(Boolean).join(', ')}</p><p>{invoice.pharmacy.phone || ''} {invoice.pharmacy.gstin ? `· GSTIN ${invoice.pharmacy.gstin}` : ''}</p></div>
          <div><strong>INVOICE</strong><span>{invoice.invoiceNumber}</span><small>{new Date(invoice.issuedAt).toLocaleString()}</small></div>
        </div>
        <table>
          <thead><tr><th>Medicine</th><th>HSN</th><th>Qty</th><th>Rate</th><th>Taxable</th><th>GST</th><th>Total</th></tr></thead>
          <tbody>{invoice.items.map((item) => <tr key={item.medicineId}>
            <td>{item.name}</td><td>{item.hsnCode || '—'}</td>
            <td>{item.quantity} {item.quantityUnit}{item.baseUnitQuantity ? ` (${item.baseUnitQuantity} ${item.packUnit})` : ''}</td>
            <td>₹{item.unitPrice.toFixed(2)}</td><td>₹{item.taxableAmount.toFixed(2)}</td>
            <td>{item.gstRate}% · ₹{item.taxAmount.toFixed(2)}</td><td>₹{item.lineTotal.toFixed(2)}</td>
          </tr>)}</tbody>
        </table>
        <div className="pos-invoice-totals"><p>Subtotal <strong>₹{invoice.subtotal.toFixed(2)}</strong></p><p>GST <strong>₹{invoice.taxAmount.toFixed(2)}</strong></p><p>Total <strong>₹{invoice.total.toFixed(2)}</strong></p></div>
        <p className="pos-invoice-note">Walk-in sale · Payment status is recorded separately from this invoice.</p>
        <button type="button" className="quiet-action" onClick={() => window.print()}>Print invoice</button>
      </section>}
    </section>
  )
}
function PharmacyOrdersScreen({ token, orderId }: { token: string; orderId?: string }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const deliveryCodeInputs = useRef<Record<number, Array<HTMLInputElement | null>>>({})
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [otpInputs, setOtpInputs] = useState<Record<number, string>>({})
  const [transitionNotes, setTransitionNotes] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState(() => {
    const requestedStatus = searchParams.get('status')
    return requestedStatus && ['pending', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered'].includes(requestedStatus)
      ? requestedStatus
      : 'all'
  })

  const loadOrders = useCallback(async () => {
    try {
      const response = await ownerApiFetch('/api/owner/orders', token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load pharmacy orders.')
      setOrders(result as CustomerOrder[])
      setError('')
      return true
    } catch {
      setError('Could not refresh pharmacy orders. Showing the last known statuses; retrying automatically.')
      return false
    } finally {
      setLoading(false)
    }
  }, [token])

  useRetryingPolling(loadOrders)

  const updateStatus = async (order: CustomerOrder, status: string) => {
    setSavingId(order.id)
    setError('')
    try {
      const declining = status === 'declined'
      const verifyingDelivery = status === 'delivered'
      const response = await ownerApiFetch(
        `/api/owner/orders/${order.id}/${declining ? 'decline' : verifyingDelivery ? 'verify-delivery' : 'transition'}`,
        token,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(declining ? {
            reason: transitionNotes[order.id] ?? '',
          } : verifyingDelivery ? {
            code: (otpInputs[order.id] ?? '').replace(/\D/g, ''),
          } : {
            status,
            expectedStatus: order.status,
            note: transitionNotes[order.id] ?? '',
          }),
        },
      )
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not update order status.')
      setOrders((current) => current.map((entry) => entry.id === order.id ? result as CustomerOrder : entry))
      setOtpInputs((current) => ({ ...current, [order.id]: '' }))
      setTransitionNotes((current) => ({ ...current, [order.id]: '' }))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update order status.')
    } finally {
      setSavingId(null)
    }
  }

  const updateDeliveryCodeDigit = (orderIdValue: number, index: number, rawValue: string) => {
    const digits = rawValue.replace(/\D/g, '')
    setOtpInputs((current) => {
      const next = (current[orderIdValue] ?? '').padEnd(6, ' ').slice(0, 6).split('')
      if (digits.length > 1) {
        for (let offset = 0; offset < digits.length && index + offset < 6; offset += 1) {
          next[index + offset] = digits[offset]
        }
      } else {
        next[index] = digits || ' '
      }
      return { ...current, [orderIdValue]: next.join('') }
    })
    if (digits.length) deliveryCodeInputs.current[orderIdValue]?.[Math.min(index + digits.length, 5)]?.focus()
  }

  const visibleOrders = orderId
    ? orders.filter((order) => order.id === Number(orderId))
    : orders.filter((order) => {
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter
      const matchesSearch = !search.trim() || `${order.orderNumber} ${order.customerName ?? ''} ${order.customerPhone ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())
      return matchesStatus && matchesSearch
    })

  return (
    <section className="pharmacy-page-content">
      <div className="pharmacy-page-heading">
        <div>{orderId && <BackButton fallback="/dashboard/orders" />}<h3>{orderId ? 'Order fulfillment' : 'Orders'}</h3><p>{orderId ? 'Review this order, update its status, and verify delivery.' : 'Track each handoff from order placement through verified delivery.'}</p></div>
        <span className="count-badge">{orders.filter((order) => !['delivered', 'declined', 'cancelled'].includes(order.status)).length} active</span>
      </div>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {!orderId && (
        <div className="owner-order-controls">
          <label><Search className="icon" /><input type="search" placeholder="Search by order ID or customer…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <div className="order-filter-tabs" role="group" aria-label="Filter pharmacy orders">
            {['all', 'pending', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered'].map((status) => <button type="button" className={statusFilter === status ? 'active' : ''} key={status} onClick={() => setStatusFilter(status)}>{status === 'all' ? 'All' : orderStatusLabel[status] ?? status}</button>)}
          </div>
        </div>
      )}
      {loading ? <div className="empty-state-card compact-empty">Loading pharmacy orders…</div> : visibleOrders.length ? (
        <div className="owner-orders-list">{visibleOrders.map((order) => (
          <article className="owner-order-card" key={order.id}>
            <header><div><small>DELIVERY ID</small><strong>{order.orderNumber}</strong></div><span className={`order-status-pill ${order.status}`}>{orderStatusLabel[order.status] ?? order.status}</span></header>
            {!orderId && <button type="button" className="fulfillment-open-button" onClick={() => navigate(`/dashboard/orders/${order.id}`)}>Open fulfillment <ArrowUpRight className="icon" /></button>}
            <p className="owner-order-meta">Placed {new Date(order.createdAt).toLocaleString()} · ₹{order.total.toLocaleString('en-IN')}</p>
            <p className="owner-order-customer">{order.customerName || 'Customer'}{order.customerPhone ? ` · ${order.customerPhone}` : ''}</p>
            <div className="owner-order-items">{order.items.map((item) => <div key={`${order.id}-${item.medicineId}`}><span>{item.name} × {formatOrderItemQuantity(item)}{item.prescriptionRequired && <small> · Prescription #{item.prescriptionId} approved</small>}</span><strong>₹{item.lineTotal.toLocaleString('en-IN')}</strong></div>)}</div>
            <p className="customer-order-address"><MapPin className="icon" /> {order.fulfillmentMethod === 'pickup' ? 'Pharmacy pickup' : formatOrderLocation(order)}</p>
            <OrderTimeline order={order} />
            {(order.returnRequests ?? []).filter((request) => request.type === 'return').map((request) => (
              request.status === 'requested' ? (
                <OwnerReturnReviewCard
                  key={request.id}
                  request={request}
                  token={token}
                  onUpdated={(updatedOrder) => setOrders((current) =>
                    current.map((entry) => entry.id === updatedOrder.id ? updatedOrder : entry),
                  )}
                />
              ) : (
                <div className="order-return-status" key={request.id}>
                  <strong>Return #{request.id} · {request.status}</strong>
                  {request.decisionReason && <small>{request.decisionReason}</small>}
                  {request.refundStatus === 'pending_reconciliation' && <small>Refund ₹{request.refundAmount.toLocaleString('en-IN')} is awaiting provider reconciliation.</small>}
                </div>
              )
            ))}
            {['pending', 'accepted', 'preparing', 'ready', 'out_for_delivery'].includes(order.status) && (
              <label className="owner-transition-note">
                {order.status === 'pending' ? 'Decline reason (at least 3 characters)' : 'Optional update for the customer'}
                <textarea
                  maxLength={500}
                  rows={2}
                  value={transitionNotes[order.id] ?? ''}
                  onChange={(event) => setTransitionNotes((current) => ({ ...current, [order.id]: event.target.value }))}
                />
              </label>
            )}
            {order.status === 'pending' && <div className="owner-order-actions"><button type="button" className="decline-action" disabled={savingId === order.id || (transitionNotes[order.id] ?? '').trim().length < 3} onClick={() => void updateStatus(order, 'declined')}>Decline</button><button type="button" className="accept-action" disabled={savingId === order.id} onClick={() => void updateStatus(order, 'accepted')}>{savingId === order.id ? 'Saving…' : 'Accept order'}</button></div>}
            {order.status === 'accepted' && <button type="button" className="accept-action owner-order-primary" disabled={savingId === order.id} onClick={() => void updateStatus(order, 'preparing')}>{savingId === order.id ? 'Saving…' : 'Start preparation'}</button>}
            {order.status === 'preparing' && <button type="button" className="accept-action owner-order-primary" disabled={savingId === order.id} onClick={() => void updateStatus(order, 'ready')}>{savingId === order.id ? 'Saving…' : 'Mark ready for dispatch'}</button>}
            {order.status === 'ready' && <button type="button" className="accept-action owner-order-primary" disabled={savingId === order.id} onClick={() => void updateStatus(order, 'out_for_delivery')}>{savingId === order.id ? 'Saving…' : 'Start delivery'}</button>}
            {order.status === 'out_for_delivery' && <div className="owner-otp-entry">
              <fieldset className="delivery-code-input-group">
                <legend>Customer delivery code</legend>
                <div role="group" aria-label="Six-digit customer delivery code">
                  {Array.from({ length: 6 }, (_, index) => (
                    <input
                      key={index}
                      ref={(element) => {
                        deliveryCodeInputs.current[order.id] ??= []
                        deliveryCodeInputs.current[order.id][index] = element
                      }}
                      aria-label={`Delivery code digit ${index + 1}`}
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      maxLength={index === 0 ? 6 : 1}
                      value={(otpInputs[order.id] ?? '')[index]?.trim() ?? ''}
                      onChange={(event) => updateDeliveryCodeDigit(order.id, index, event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Backspace' && !(otpInputs[order.id] ?? '')[index]?.trim() && index > 0) {
                          deliveryCodeInputs.current[order.id]?.[index - 1]?.focus()
                        }
                      }}
                      onPaste={(event) => {
                        if (index === 0) {
                          event.preventDefault()
                          updateDeliveryCodeDigit(order.id, 0, event.clipboardData.getData('text').slice(0, 6))
                        }
                      }}
                    />
                  ))}
                </div>
              </fieldset>
              <button type="button" className="accept-action" disabled={savingId === order.id || (otpInputs[order.id] ?? '').replace(/\D/g, '').length !== 6} onClick={() => void updateStatus(order, 'delivered')}>{savingId === order.id ? 'Verifying…' : 'Verify & mark delivered'}</button>
            </div>}
          </article>
        ))}</div>
      ) : <div className="empty-state-card orders-empty-state"><span className="empty-state-icon-wrap"><ShoppingBag className="icon" /></span><h2>{orderId ? 'Order not found' : 'No orders yet'}</h2><p>{orderId ? 'This order is not part of your pharmacy account.' : 'New customer orders will appear here and update automatically.'}</p></div>}
    </section>
  )
}

function PharmacyPrescriptionScreen({ token }: { token: string }) {
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadPrescriptions = useCallback(async () => {
    try {
      const response = await ownerApiFetch('/api/owner/prescriptions', token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load prescription reviews.')
      setPrescriptions(result as PrescriptionRecord[])
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load prescription reviews.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    // Keep new prescription submissions visible without exposing public file links.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadPrescriptions()
    const timer = window.setInterval(() => void loadPrescriptions(), 15000)
    return () => window.clearInterval(timer)
  }, [loadPrescriptions])

  const review = async (id: number, decision: string, values: Record<string, unknown>) => {
    const response = await ownerApiFetch(`/api/owner/prescriptions/${id}/review`, token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...values, decision }),
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Could not save this prescription decision.')
    await loadPrescriptions()
  }

  return (
    <section className="pharmacy-page-content">
      <div className="pharmacy-page-heading">
        <div><h3>Prescription verification queue</h3><p>Confirm patient and prescriber identity, each requested medicine and quantity, document dates, and applicable legal requirements before approval.</p></div>
        <span className="count-badge">{prescriptions.filter((item) => item.status === 'pending' || item.status === 'correction_required').length} awaiting review</span>
      </div>
      <p className="prescription-privacy-note">Only the pharmacist named in this pharmacy’s approved verification can open documents or submit a decision. Files are downloaded through authenticated, no-cache endpoints.</p>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {loading ? <div className="empty-state-card compact-empty">Loading prescription reviews…</div> : prescriptions.length ? (
        <div className="prescription-review-list">
          {prescriptions.map((prescription) => (
            <PrescriptionReviewCard key={prescription.id} prescription={prescription} token={token} onReview={review} />
          ))}
        </div>
      ) : <div className="empty-state-card compact-empty">No prescriptions are waiting for your pharmacy.</div>}
    </section>
  )
}

function PrescriptionReviewCard({
  prescription,
  token,
  onReview,
}: {
  prescription: PrescriptionRecord
  token: string
  onReview: (id: number, decision: string, values: Record<string, unknown>) => Promise<void>
}) {
  const [prescriptionDate, setPrescriptionDate] = useState('')
  const [validUntil, setValidUntil] = useState('')
  const [reason, setReason] = useState('')
  const [patientMatches, setPatientMatches] = useState(false)
  const [prescriberValid, setPrescriberValid] = useState(false)
  const [legalRequirementsSatisfied, setLegalRequirementsSatisfied] = useState(false)
  const [medicineMatches, setMedicineMatches] = useState<Record<number, boolean>>({})
  const [approvedQuantities, setApprovedQuantities] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const approvalReady = prescription.documentAvailable &&
    reason.trim().length >= 3 &&
    prescriptionDate.length > 0 &&
    validUntil.length > 0 &&
    patientMatches &&
    prescriberValid &&
    legalRequirementsSatisfied &&
    prescription.items.every((item) =>
      medicineMatches[item.medicineId] === true &&
      Number.isSafeInteger(Number(approvedQuantities[item.medicineId] ?? item.requestedQuantity)) &&
      Number(approvedQuantities[item.medicineId] ?? item.requestedQuantity) >= item.requestedQuantity &&
      Number(approvedQuantities[item.medicineId] ?? item.requestedQuantity) <= 10000,
    )

  const downloadDocument = async () => {
    setDownloading(true)
    setError('')
    try {
      const response = await ownerApiFetch(`/api/owner/prescriptions/${prescription.id}/file`, token)
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Could not download the prescription document.')
      }
      const blobUrl = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = blobUrl
      link.download = `prescription-${prescription.id}`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not download the prescription document.')
    } finally {
      setDownloading(false)
    }
  }

  const submitReview = async (decision: 'approved' | 'rejected' | 'correction_requested') => {
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const items = prescription.items.map((item) => ({
        medicineId: item.medicineId,
        medicineMatches: medicineMatches[item.medicineId] === true,
        approvedQuantity: Number(approvedQuantities[item.medicineId] ?? item.requestedQuantity),
      }))
      await onReview(prescription.id, decision, {
        reason,
        prescriptionDate,
        validUntil,
        patientMatches,
        prescriberValid,
        legalRequirementsSatisfied,
        items,
      })
      setMessage(decision === 'approved' ? 'Prescription approved for the recorded quantities.' : `Prescription ${decision === 'rejected' ? 'rejected' : 'returned for correction'}.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save this prescription decision.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <article className="prescription-review-card">
      <header>
        <div><strong>Prescription #{prescription.id}</strong><span>Customer: {prescription.customerName || 'Customer'} · submitted {new Date(prescription.submittedAt).toLocaleString()}</span></div>
        <span className={`order-status-pill ${prescription.status}`}>{prescription.status.replace('_', ' ')}</span>
      </header>
      {prescription.validUntil && <p>Valid through {prescription.validUntil}</p>}
      {prescription.reviewReason && <p className="prescription-review-note">Previous decision: {prescription.reviewReason}</p>}
      {prescription.documentAvailable ? (
        <button type="button" className="quiet-action" disabled={downloading} onClick={() => void downloadDocument()}>
          {downloading ? 'Retrieving securely…' : 'Download document securely'}
        </button>
      ) : <p className="owner-form-error">The private document has been deleted under the retention policy.</p>}
      {prescription.status !== 'approved' && prescription.documentAvailable && (
        <>
          <div className="prescription-requested-items">
            {prescription.items.map((item) => (
              <div className="prescription-requested-item" key={item.medicineId}>
                <strong>{item.name} · requested {item.requestedQuantity} pack(s)</strong>
                <label className="prescription-review-check">
                  <input type="checkbox" checked={medicineMatches[item.medicineId] ?? false} onChange={(event) => setMedicineMatches((current) => ({ ...current, [item.medicineId]: event.target.checked }))} />
                  <span>Medicine matches the prescription</span>
                </label>
                <label>Approved quantity (packs)
                  <input type="number" min={item.requestedQuantity} max="10000" value={approvedQuantities[item.medicineId] ?? String(item.requestedQuantity)} onChange={(event) => setApprovedQuantities((current) => ({ ...current, [item.medicineId]: event.target.value }))} />
                </label>
              </div>
            ))}
          </div>
          <div className="prescription-review-checks">
            <label className="prescription-review-check"><input type="checkbox" checked={patientMatches} onChange={(event) => setPatientMatches(event.target.checked)} /><span>Patient identity matches the customer</span></label>
            <label className="prescription-review-check"><input type="checkbox" checked={prescriberValid} onChange={(event) => setPrescriberValid(event.target.checked)} /><span>Prescriber is valid</span></label>
            <label className="prescription-review-check"><input type="checkbox" checked={legalRequirementsSatisfied} onChange={(event) => setLegalRequirementsSatisfied(event.target.checked)} /><span>Applicable legal requirements are satisfied</span></label>
          </div>
          <div className="prescription-review-dates">
            <label>Prescription date<input type="date" value={prescriptionDate} onChange={(event) => setPrescriptionDate(event.target.value)} /></label>
            <label>Valid through<input type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} /></label>
          </div>
          <label className="prescription-review-reason">Decision reason / customer instructions
            <textarea rows={3} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
            <small>A concise reason is retained with the review. Avoid unrelated health details.</small>
          </label>
          <div className="prescription-review-actions">
            <button type="button" className="accept-action" disabled={saving || !approvalReady} onClick={() => void submitReview('approved')}>{saving ? 'Saving…' : 'Approve'}</button>
            <button type="button" className="quiet-action" disabled={saving || reason.trim().length < 3} onClick={() => void submitReview('correction_requested')}>Request correction</button>
            <button type="button" className="decline-action" disabled={saving || reason.trim().length < 3} onClick={() => void submitReview('rejected')}>Reject</button>
          </div>
        </>
      )}
      {prescription.status === 'approved' && (
        <>
          <label className="prescription-review-reason">Reason for revoking approval
            <textarea rows={2} maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <button type="button" className="decline-action" disabled={saving || reason.trim().length < 3} onClick={() => void submitReview('rejected')}>Revoke approval</button>
        </>
      )}
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {message && <p className="verification-success" role="status">{message}</p>}
      <small>Document retention ends {prescription.retentionUntil}; the file is automatically deleted after that date.</small>
    </article>
  )
}

function PharmacyMedicinesScreen({ onCatalogChange, token }: { onCatalogChange: () => void; token: string }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const inventoryFilter = searchParams.get('filter')
  const [inventory, setInventory] = useState<InventoryRecord[]>([])
  const [movements, setMovements] = useState<StockMovement[]>([])
  const [alertMedicineFilter, setAlertMedicineFilter] = useState<{ key: string; ids: number[] } | null>(null)
  const [form, setForm] = useState<MedicineForm | null>(null)
  const [selectedImage, setSelectedImage] = useState<{ file: File; previewUrl: string } | null>(null)
  const [receiptMedicine, setReceiptMedicine] = useState<InventoryRecord | null>(null)
  const [receiptForm, setReceiptForm] = useState<StockReceiptForm>({
    supplierName: '',
    batchNumber: '',
    quantityReceived: '',
    purchasePrice: '',
    expiryDate: '',
  })
  const [receiptError, setReceiptError] = useState('')
  const [receiptSaving, setReceiptSaving] = useState(false)
  const [batchRecords, setBatchRecords] = useState<Record<number, InventoryBatch[]>>({})
  const [expandedBatchMedicineId, setExpandedBatchMedicineId] = useState<number | null>(null)
  const [batchLoadingMedicineId, setBatchLoadingMedicineId] = useState<number | null>(null)
  const [batchLoadError, setBatchLoadError] = useState<{ medicineId: number; message: string } | null>(null)
  const [countMedicine, setCountMedicine] = useState<InventoryRecord | null>(null)
  const [countLines, setCountLines] = useState<InventoryCountLine[]>([])
  const [countReason, setCountReason] = useState('')
  const [countError, setCountError] = useState('')
  const [countSaving, setCountSaving] = useState(false)
  const [inventoryAuditNotice, setInventoryAuditNotice] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [stepError, setStepError] = useState('')
  const [inventorySearch, setInventorySearch] = useState('')
  const [inventoryCategory, setInventoryCategory] = useState('All categories')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const imagePreview = selectedImage?.previewUrl || (form?.imageUrl ? productImageSource(form.imageUrl) : '')

  useEffect(() => {
    return () => {
      if (selectedImage) URL.revokeObjectURL(selectedImage.previewUrl)
    }
  }, [selectedImage])

  const loadInventory = useCallback(async () => {
    try {
      const [response, movementsResponse] = await Promise.all([
        ownerApiFetch('/api/owner/medicines', token),
        ownerApiFetch('/api/owner/stock-movements', token),
      ])
      const [result, movementResult] = await Promise.all([response.json(), movementsResponse.json()])
      if (!response.ok) throw new Error(result.error || 'Could not load medicines.')
      if (!movementsResponse.ok) throw new Error(movementResult.error || 'Could not load stock movement history.')
      setInventory(result as InventoryRecord[])
      setMovements(movementResult)
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load medicines.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    // This effect synchronizes the screen with inventory stored by the API.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadInventory()
  }, [loadInventory])

  useEffect(() => {
    let cancelled = false
    const filter = inventoryFilter
    if (!['low-stock', 'out-of-stock', 'expiring'].includes(filter ?? '')) return
    const filterKey = `${filter}:${searchParams.get('days') ?? ''}`

    const loadAlertMedicineIds = async () => {
      try {
        const response = await ownerApiFetch('/api/owner/alerts', token)
        const result = await response.json() as OwnerDashboardAlerts & { error?: string }
        if (!response.ok) throw new Error(result.error || 'Could not load inventory alert filters.')
        const ids = filter === 'low-stock'
          ? result.lowStock.map((item) => item.medicineId)
          : filter === 'out-of-stock'
            ? result.outOfStock.map((item) => item.medicineId)
            : result.expiringBatches
              .filter((batch) => {
                const days = Number(searchParams.get('days'))
                const withinDays = [7, 30, 90].includes(days) ? days : 7
                return batch.daysUntilExpiry >= 0 && batch.daysUntilExpiry <= withinDays
              })
              .map((batch) => batch.medicineId)
        if (!cancelled) {
          setAlertMedicineFilter({ key: filterKey, ids: [...new Set(ids)] })
          setError('')
        }
      } catch (requestError) {
        if (!cancelled) {
          setAlertMedicineFilter({ key: filterKey, ids: [] })
          setError(requestError instanceof Error ? requestError.message : 'Could not load inventory alert filters.')
        }
      }
    }
    void loadAlertMedicineIds()
    return () => {
      cancelled = true
    }
  }, [inventoryFilter, searchParams, token])

  const startEdit = (item: InventoryRecord) => {
    setEditingId(item.id)
    setSelectedImage(null)
    setStepError('')
    setForm({
      name: item.name,
      brandName: item.brandName ?? '',
      category: item.category,
      pack: item.pack,
      strength: item.strength ?? '',
      dosageForm: item.dosageForm ?? '',
      packQuantity: item.packQuantity === null ? '' : String(item.packQuantity),
      packUnit: item.packUnit ?? '',
      price: String(item.price),
      stock: String(item.stock),
      reorderLevel: String(item.reorderLevel),
      expiry: item.expiry?.slice(0, 10) ?? '',
      sku: item.sku ?? '',
      genericName: item.genericName ?? '',
      manufacturer: item.manufacturer ?? '',
      batchNumber: item.batchNumber ?? '',
      gstRate: String(item.gstRate),
      hsnCode: item.hsnCode ?? '',
      prescriptionRequired: item.prescriptionRequired,
      description: item.description ?? '',
      imageUrl: item.imageUrl ?? '',
    })
  }

  const handleImageSelection = (file: File | undefined) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setStepError('Choose a JPEG, PNG, or WebP image.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setStepError('Choose an image that is 5 MB or smaller.')
      return
    }
    setSelectedImage({ file, previewUrl: URL.createObjectURL(file) })
    setStepError('')
  }

  const openStockReceipt = (item: InventoryRecord) => {
    setReceiptMedicine(item)
    setReceiptForm({
      supplierName: '',
      batchNumber: '',
      quantityReceived: '',
      purchasePrice: '',
      expiryDate: '',
    })
    setReceiptError('')
  }

  const toggleBatchHistory = async (item: InventoryRecord) => {
    if (expandedBatchMedicineId === item.id) {
      setExpandedBatchMedicineId(null)
      return
    }
    setExpandedBatchMedicineId(item.id)
    setBatchLoadError(null)
    if (batchRecords[item.id]) return

    setBatchLoadingMedicineId(item.id)
    try {
      const response = await ownerApiFetch(`/api/owner/medicines/${item.id}/batches`, token)
      const result = await response.json() as InventoryBatch[] | { error?: string }
      if (!response.ok || !Array.isArray(result)) {
        throw new Error('error' in result ? result.error || 'Could not load batch history.' : 'Could not load batch history.')
      }
      setBatchRecords((current) => ({ ...current, [item.id]: result }))
    } catch (requestError) {
      setBatchLoadError({
        medicineId: item.id,
        message: requestError instanceof Error ? requestError.message : 'Could not load batch history.',
      })
    } finally {
      setBatchLoadingMedicineId((current) => current === item.id ? null : current)
    }
  }

  const startInventoryCount = (item: InventoryRecord) => {
    const batches = batchRecords[item.id] ?? []
    if (!batches.length) {
      setBatchLoadError({ medicineId: item.id, message: 'Record a supplier receipt before starting a batch count.' })
      return
    }
    setCountMedicine(item)
    setCountLines(batches.map((batch) => ({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      isExpired: batch.isExpired,
      systemQuantity: batch.quantityRemaining,
      systemSellableQuantity: batch.sellableQuantity,
      countedQuantity: String(batch.quantityRemaining),
      countedSellableQuantity: String(batch.sellableQuantity),
    })))
    setCountReason('')
    setCountError('')
    setInventoryAuditNotice('')
  }

  const updateCountLine = (
    batchId: number,
    field: 'countedQuantity' | 'countedSellableQuantity',
    value: string,
  ) => {
    setCountLines((current) => current.map((line) => {
      if (line.batchId !== batchId) return line
      if (field === 'countedQuantity') {
        const counted = Number(value)
        const sellable = Math.min(Number(line.countedSellableQuantity), Number.isFinite(counted) ? counted : 0)
        return {
          ...line,
          countedQuantity: value,
          countedSellableQuantity: line.isExpired ? '0' : String(sellable),
        }
      }
      return { ...line, countedSellableQuantity: line.isExpired ? '0' : value }
    }))
  }

  const submitInventoryAudit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!countMedicine) return
    setCountSaving(true)
    setCountError('')
    try {
      const response = await ownerApiFetch('/api/owner/inventory-audits', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: countReason,
          items: countLines.map((line) => ({
            medicineId: countMedicine.id,
            batchId: line.batchId,
            countedQuantity: Number(line.countedQuantity),
            countedSellableQuantity: Number(line.countedSellableQuantity),
          })),
        }),
      })
      const result = await response.json() as { error?: string; sessionId?: string; authorizer?: string }
      if (!response.ok || !result.sessionId) throw new Error(result.error || 'Could not save this inventory count.')

      const countedMedicineId = countMedicine.id
      setCountMedicine(null)
      setCountLines([])
      setBatchRecords((current) => {
        const next = { ...current }
        delete next[countedMedicineId]
        return next
      })
      setExpandedBatchMedicineId(null)
      setInventoryAuditNotice(`Count session ${result.sessionId} recorded by ${result.authorizer || 'the signed-in owner'}.`)
      await loadInventory()
      onCatalogChange()
    } catch (requestError) {
      setCountError(requestError instanceof Error ? requestError.message : 'Could not save this inventory count.')
    } finally {
      setCountSaving(false)
    }
  }

  const submitStockReceipt = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!receiptMedicine) return
    setReceiptSaving(true)
    setReceiptError('')
    try {
      const response = await ownerApiFetch('/api/owner/stock/receipts', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          medicineId: receiptMedicine.id,
          supplierName: receiptForm.supplierName,
          batchNumber: receiptForm.batchNumber,
          quantityReceived: Number(receiptForm.quantityReceived),
          purchasePrice: Number(receiptForm.purchasePrice),
          expiryDate: receiptForm.expiryDate,
        }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not record this stock receipt.')

      const receivedMedicineId = receiptMedicine.id
      setReceiptMedicine(null)
      setReceiptForm({ supplierName: '', batchNumber: '', quantityReceived: '', purchasePrice: '', expiryDate: '' })
      setBatchRecords((current) => {
        const next = { ...current }
        delete next[receivedMedicineId]
        return next
      })
      setExpandedBatchMedicineId(null)
      await loadInventory()
      onCatalogChange()
    } catch (requestError) {
      setReceiptError(requestError instanceof Error ? requestError.message : 'Could not record this stock receipt.')
    } finally {
      setReceiptSaving(false)
    }
  }

  const saveMedicine = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form) return
    if (!form.name.trim() || !form.category.trim() || !form.pack.trim() || !form.brandName.trim()
      || !form.genericName.trim() || !form.strength.trim() || !form.dosageForm.trim()
      || !form.packQuantity.trim() || !form.packUnit.trim()) {
      setStepError('Complete the brand, generic ingredient, strength, dosage form, and pack dimensions to support safe exact-product matching.')
      return
    }
    if (!Number.isSafeInteger(Number(form.packQuantity)) || Number(form.packQuantity) < 1) {
      setStepError('Pack quantity must be a positive whole number.')
      return
    }
    const price = Number(form.price)
    const stock = Number(form.stock)
    const reorderLevel = Number(form.reorderLevel)
    const gstRate = Number(form.gstRate)
    if (!Number.isFinite(price) || price < 0 || price > 9999999999.99
      || Math.abs(price * 100 - Math.round(price * 100)) > 0.000001) {
      setStepError('Enter a non-negative sale price with no more than two decimal places.')
      return
    }
    if (!Number.isSafeInteger(stock) || stock < 0 || !Number.isSafeInteger(reorderLevel) || reorderLevel < 0) {
      setStepError('Stock and reorder level must be non-negative whole numbers.')
      return
    }
    if (!Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100
      || Math.abs(gstRate * 100 - Math.round(gstRate * 100)) > 0.000001) {
      setStepError('GST rate must be between 0 and 100 with no more than two decimal places.')
      return
    }
    if (form.sku.trim() && !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(form.sku.trim())) {
      setStepError('SKU must start with a letter or number and contain only letters, numbers, dots, underscores, slashes, or hyphens.')
      return
    }
    if (form.batchNumber.trim() && !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/.test(form.batchNumber.trim())) {
      setStepError('Batch number must start with a letter or number and contain only letters, numbers, dots, underscores, slashes, or hyphens.')
      return
    }
    if (form.hsnCode.trim() && !/^(?:\d{4}|\d{6}|\d{8})$/.test(form.hsnCode.trim())) {
      setStepError('HSN code must contain 4, 6, or 8 digits.')
      return
    }
    if (form.imageUrl.trim() && !isValidOwnerImageUrl(form.imageUrl.trim())) {
      setStepError('Enter a secure HTTPS image URL or a valid application image path.')
      return
    }
    setSaving(true)
    setError('')
    try {
      let imageUrl = form.imageUrl.trim() || null
      if (selectedImage) {
        const uploadResponse = await ownerApiFetch('/api/owner/product-images', token, {
          method: 'POST',
          headers: { 'Content-Type': selectedImage.file.type },
          body: selectedImage.file,
        })
        const uploadResult = await uploadResponse.json() as { imageUrl?: string; error?: string }
        if (!uploadResponse.ok || typeof uploadResult.imageUrl !== 'string') {
          throw new Error(uploadResult.error || 'Could not upload the product image.')
        }
        imageUrl = uploadResult.imageUrl
      }
      const response = await ownerApiFetch(editingId ? `/api/owner/medicines/${editingId}` : '/api/owner/medicines', token, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          packQuantity: Number(form.packQuantity),
          imageUrl,
          price,
          stock,
          reorderLevel,
          gstRate,
          expiry: form.expiry || null,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save medicine.')
      const saved = result as InventoryRecord
      setInventory((current) => editingId
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [...current, saved].sort((a, b) => a.name.localeCompare(b.name)))
      onCatalogChange()
      void loadInventory()
      setForm(null)
      setSelectedImage(null)
      setEditingId(null)
      setStepError('')
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'Could not save medicine.'
      setError(message)
      setStepError(message)
    } finally {
      setSaving(false)
    }
  }

  const changeStock = async (item: InventoryRecord, amount: number) => {
    const stock = Math.max(0, item.stock + amount)
    try {
      const response = await ownerApiFetch(`/api/owner/medicines/${item.id}`, token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...item, stock }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not update stock.')
      const updated = result as InventoryRecord
      setInventory((current) => current.map((entry) => entry.id === updated.id ? updated : entry))
      void loadInventory()
      onCatalogChange()
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update stock.')
    }
  }

  const removeMedicine = async (item: InventoryRecord) => {
    if (!window.confirm(`Archive ${item.name}? It will be removed from active inventory.`)) return
    try {
      const response = await ownerApiFetch(`/api/owner/medicines/${item.id}/deactivate`, token, { method: 'POST' })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Could not archive medicine.')
      }
      setInventory((current) => current.filter((entry) => entry.id !== item.id))
      onCatalogChange()
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not archive medicine.')
    }
  }

  const inventoryCategories = ['All categories', ...new Set(inventory.map((item) => item.category).sort())]
  const hasAlertFilter = ['low-stock', 'out-of-stock', 'expiring'].includes(inventoryFilter ?? '')
  const alertFilterKey = `${inventoryFilter}:${searchParams.get('days') ?? ''}`
  const alertFilterLoading = hasAlertFilter && alertMedicineFilter?.key !== alertFilterKey
  const inventoryFilterLabel = inventoryFilter === 'low-stock' ? 'Low-stock medicines'
    : inventoryFilter === 'out-of-stock' ? 'Out-of-stock medicines'
      : inventoryFilter === 'expiring' ? `Batches expiring within ${[7, 30, 90].includes(Number(searchParams.get('days'))) ? searchParams.get('days') : 7} days`
        : ''
  const visibleInventory = inventory.filter((item) => {
    const matchesCategory = inventoryCategory === 'All categories' || item.category === inventoryCategory
    const matchesSearch = !inventorySearch.trim() || `${item.name} ${item.brandName ?? ''} ${item.genericName ?? ''} ${item.strength ?? ''} ${item.dosageForm ?? ''} ${item.sku ?? ''} ${item.batchNumber ?? ''} ${item.manufacturer ?? ''}`.toLowerCase().includes(inventorySearch.trim().toLowerCase())
    const matchesAlert = !hasAlertFilter || (alertMedicineFilter?.key === alertFilterKey && alertMedicineFilter.ids.includes(item.id))
    return matchesCategory && matchesSearch && matchesAlert
  })

  return (
    <section className="pharmacy-page-content">
      <div className="pharmacy-page-heading">
        <div><h3>Inventory</h3><p>{inventoryFilterLabel || 'Keep product availability and stock up to date.'}</p></div>
        <div className="inventory-heading-actions">
          {inventoryFilterLabel && <button className="quiet-action" type="button" onClick={() => setSearchParams({})}>Clear filter</button>}
          <button
            className="accept-action"
            onClick={() => {
              setEditingId(null)
              setSelectedImage(null)
              setStepError('')
              setForm(emptyMedicineForm())
            }}
          >
            <Plus className="icon" /> Add medicine
          </button>
        </div>
      </div>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {inventoryAuditNotice && <p className="verification-success" role="status">{inventoryAuditNotice}</p>}
      {form && (
        <div className="medicine-editor-backdrop">
          <section className="medicine-editor" role="dialog" aria-modal="true" aria-labelledby="medicine-editor-title">
            <header className="medicine-editor-header">
              <div className="medicine-editor-brand"><span className="medicine-editor-brand-icon"><Pill className="icon" /></span><span>INVENTORY STUDIO</span></div>
              <button type="button" className="medicine-editor-close" aria-label="Close medicine editor" onClick={() => { setForm(null); setSelectedImage(null) }}><X className="icon" /></button>
            </header>
            <form className="medicine-editor-form" onSubmit={saveMedicine}>
              <div className="medicine-editor-step-heading"><span>PRODUCT CATALOG</span><h4>Medicine information</h4></div>
              {stepError && <p className="medicine-editor-error" role="alert">{stepError}</p>}
              <p className="inventory-note">Exact-match listings require the same brand, generic ingredient, strength, dosage form, and pack dimensions. Enter these from the product packaging.</p>
              <div className="medicine-editor-fields">
                <label className="medicine-field-wide">Medicine name<input autoFocus required placeholder="e.g. Paracetamol 500 mg" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
                <label>Brand<input required placeholder="Brand as printed on pack" value={form.brandName} onChange={(event) => setForm({ ...form, brandName: event.target.value })} /></label>
                <label>Generic ingredient<input required placeholder="Active ingredient(s)" value={form.genericName} onChange={(event) => setForm({ ...form, genericName: event.target.value })} /></label>
                <label>Strength<input required placeholder="e.g. 500 mg" value={form.strength} onChange={(event) => setForm({ ...form, strength: event.target.value })} /></label>
                <label>Dosage form<input required placeholder="e.g. tablet, capsule, syrup" value={form.dosageForm} onChange={(event) => setForm({ ...form, dosageForm: event.target.value })} /></label>
                <label>Pack quantity<input required type="number" min="1" step="1" placeholder="e.g. 10" value={form.packQuantity} onChange={(event) => setForm({ ...form, packQuantity: event.target.value })} /></label>
                <label>Pack unit<input required placeholder="e.g. tablets, capsules, mL" value={form.packUnit} onChange={(event) => setForm({ ...form, packUnit: event.target.value })} /></label>
                <label>Category<input required list="medicine-category-options" placeholder="Choose or type a category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /><datalist id="medicine-category-options">{categories.map((category) => <option key={category.name} value={category.name} />)}</datalist></label>
                <label>Pack size<input required placeholder="e.g. 10 tablets" value={form.pack} onChange={(event) => setForm({ ...form, pack: event.target.value })} /></label>
                <label>Sale price (₹)<input required type="number" min="0" max="9999999999.99" step="0.01" placeholder="0.00" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} /></label>
                <label>Stock quantity<input required type="number" min="0" max="2147483647" step="1" placeholder="0" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} /></label>
                <label>Low-stock alert<input required type="number" min="0" max="2147483647" step="1" placeholder="0" value={form.reorderLevel} onChange={(event) => setForm({ ...form, reorderLevel: event.target.value })} /></label>
                <label>Expiry date<input type="date" value={form.expiry} onChange={(event) => setForm({ ...form, expiry: event.target.value })} /></label>
                <label>SKU / barcode<input maxLength={100} pattern="[A-Za-z0-9][A-Za-z0-9._/-]*" title="Use letters, numbers, dots, underscores, slashes, or hyphens." placeholder="Optional" value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} /></label>
                <label>Manufacturer<input placeholder="Optional" value={form.manufacturer} onChange={(event) => setForm({ ...form, manufacturer: event.target.value })} /></label>
                <label>Batch number<input maxLength={100} pattern="[A-Za-z0-9][A-Za-z0-9._/-]*" title="Use letters, numbers, dots, underscores, slashes, or hyphens." placeholder="Optional" value={form.batchNumber} onChange={(event) => setForm({ ...form, batchNumber: event.target.value })} /></label>
                <label>GST rate (%)<input type="number" min="0" max="100" step="0.01" value={form.gstRate} onChange={(event) => setForm({ ...form, gstRate: event.target.value })} /></label>
                <label>HSN code<input maxLength={8} inputMode="numeric" pattern="(?:[0-9]{4}|[0-9]{6}|[0-9]{8})" title="Enter a 4, 6, or 8 digit HSN code." placeholder="Optional" value={form.hsnCode} onChange={(event) => setForm({ ...form, hsnCode: event.target.value })} /></label>
                <label className="medicine-field-wide">Product description<textarea rows={3} placeholder="Add helpful details about this product" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
                <div className="medicine-field-wide medicine-image-picker">
                  <div className="medicine-image-picker-heading">
                    <strong>Product photo</strong>
                    <small>Use a secure image URL or choose a JPEG, PNG, or WebP image up to 5 MB.</small>
                  </div>
                  <label>Image URL<input type="text" inputMode="url" maxLength={2048} placeholder="https://example.com/product-image.jpg" value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} /></label>
                  <div className="medicine-image-picker-row">
                    <div className="medicine-image-preview">
                      {imagePreview
                        ? <img src={imagePreview} alt={`Preview of ${form.name || 'medicine'}`} />
                        : <Pill className="icon" aria-hidden="true" />}
                    </div>
                    <div className="medicine-image-picker-actions">
                      <label className="medicine-image-select">
                        <Camera className="icon" aria-hidden="true" />
                        <span>{selectedImage ? 'Change photo' : form.imageUrl ? 'Replace photo' : 'Choose photo'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          aria-label="Choose a product photo from this device"
                          onChange={(event) => {
                            handleImageSelection(event.currentTarget.files?.[0])
                            event.currentTarget.value = ''
                          }}
                        />
                      </label>
                      {(selectedImage || form.imageUrl) && (
                        <button
                          type="button"
                          className="medicine-image-remove"
                          onClick={() => {
                            setSelectedImage(null)
                            setForm({ ...form, imageUrl: '' })
                            setStepError('')
                          }}
                        >
                          Remove photo
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <label className="medicine-prescription-toggle"><input type="checkbox" checked={form.prescriptionRequired} onChange={(event) => setForm({ ...form, prescriptionRequired: event.target.checked })} /><span><strong>Prescription required</strong><small>Mark this product as prescription-only.</small></span></label>
              </div>
              <footer className="medicine-editor-actions">
                <button type="button" className="quiet-action" onClick={() => { setForm(null); setSelectedImage(null) }}>Cancel</button>
                <button type="submit" className="accept-action" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Add to inventory'}</button>
              </footer>
            </form>
          </section>
        </div>
      )}
      {receiptMedicine && (
        <div className="medicine-editor-backdrop">
          <section className="medicine-editor" role="dialog" aria-modal="true" aria-labelledby="stock-receipt-title">
            <header className="medicine-editor-header">
              <div className="medicine-editor-brand"><span className="medicine-editor-brand-icon"><Package className="icon" /></span><span>STOCK RECEIPT</span></div>
              <button type="button" className="medicine-editor-close" aria-label="Close stock receipt" disabled={receiptSaving} onClick={() => setReceiptMedicine(null)}><X className="icon" /></button>
            </header>
            <form className="medicine-editor-form" onSubmit={submitStockReceipt}>
              <div className="medicine-editor-step-heading"><span>{receiptMedicine.name}</span><h4 id="stock-receipt-title">Record supplier receipt</h4></div>
              {receiptError && <p className="medicine-editor-error" role="alert">{receiptError}</p>}
              <p className="inventory-note">Each lot can be received once per medicine. Expired stock is recorded for traceability but is excluded from sales.</p>
              <div className="medicine-editor-fields">
                <label>Supplier name<input required maxLength={200} value={receiptForm.supplierName} onChange={(event) => setReceiptForm({ ...receiptForm, supplierName: event.target.value })} /></label>
                <label>Lot / batch number<input required maxLength={100} pattern="[A-Za-z0-9][A-Za-z0-9._/-]*" title="Use letters, numbers, dots, underscores, slashes, or hyphens." value={receiptForm.batchNumber} onChange={(event) => setReceiptForm({ ...receiptForm, batchNumber: event.target.value })} /></label>
                <label>Received quantity<input required type="number" min="1" max="2147483647" step="1" value={receiptForm.quantityReceived} onChange={(event) => setReceiptForm({ ...receiptForm, quantityReceived: event.target.value })} /></label>
                <label>Purchase cost per unit (₹)<input required type="number" min="0" max="9999999999.99" step="0.01" value={receiptForm.purchasePrice} onChange={(event) => setReceiptForm({ ...receiptForm, purchasePrice: event.target.value })} /></label>
                <label>Expiry date<input required type="date" value={receiptForm.expiryDate} onChange={(event) => setReceiptForm({ ...receiptForm, expiryDate: event.target.value })} /></label>
              </div>
              <footer className="medicine-editor-actions">
                <button type="button" className="quiet-action" disabled={receiptSaving} onClick={() => setReceiptMedicine(null)}>Cancel</button>
                <button type="submit" className="accept-action" disabled={receiptSaving}>{receiptSaving ? 'Recording…' : 'Record receipt'}</button>
              </footer>
            </form>
          </section>
        </div>
      )}
      {countMedicine && (
        <div className="medicine-editor-backdrop">
          <section className="medicine-editor" role="dialog" aria-modal="true" aria-labelledby="inventory-count-title">
            <header className="medicine-editor-header">
              <div className="medicine-editor-brand"><span className="medicine-editor-brand-icon"><ClipboardList className="icon" /></span><span>INVENTORY COUNT</span></div>
              <button type="button" className="medicine-editor-close" aria-label="Close inventory count" disabled={countSaving} onClick={() => setCountMedicine(null)}><X className="icon" /></button>
            </header>
            <form className="medicine-editor-form" onSubmit={submitInventoryAudit}>
              <div className="medicine-editor-step-heading"><span>{countMedicine.name}</span><h4 id="inventory-count-title">Count batch inventory</h4></div>
              {countError && <p className="medicine-editor-error" role="alert">{countError}</p>}
              <p className="inventory-note">Count physical units and the units verified as sellable. Newly counted units stay blocked unless explicitly verified; expired lots cannot be marked sellable. The signed-in owner is recorded as authorizer.</p>
              <div className="inventory-count-lines">
                {countLines.map((line) => (
                  <fieldset key={line.batchId} className="inventory-count-line">
                    <legend>{line.batchNumber}{line.isExpired ? ' · Expired' : ''}</legend>
                    <small>System: {line.systemQuantity} physical · {line.systemSellableQuantity} sellable</small>
                    <div className="medicine-editor-fields">
                      <label>Counted physical quantity
                        <input required type="number" min="0" max="2147483647" step="1" value={line.countedQuantity} onChange={(event) => updateCountLine(line.batchId, 'countedQuantity', event.target.value)} />
                      </label>
                      <label>Verified sellable quantity
                        <input required type="number" min="0" max={line.countedQuantity || '0'} step="1" disabled={line.isExpired} value={line.countedSellableQuantity} onChange={(event) => updateCountLine(line.batchId, 'countedSellableQuantity', event.target.value)} />
                      </label>
                    </div>
                  </fieldset>
                ))}
              </div>
              <label className="inventory-count-reason">Reason for count / discrepancy
                <textarea required minLength={3} maxLength={1000} rows={3} value={countReason} onChange={(event) => setCountReason(event.target.value)} />
              </label>
              <footer className="medicine-editor-actions">
                <button type="button" className="quiet-action" disabled={countSaving} onClick={() => setCountMedicine(null)}>Cancel</button>
                <button type="submit" className="accept-action" disabled={countSaving}>{countSaving ? 'Saving count…' : 'Save count session'}</button>
              </footer>
            </form>
          </section>
        </div>
      )}
      <div className="inventory-summary">
        <div><span>Products</span><strong>{inventory.length}</strong></div>
        <div><span>Low stock</span><strong>{inventory.filter((item) => item.availableQuantity > 0 && item.availableQuantity <= item.reorderLevel).length}</strong></div>
        <div><span>Out of stock</span><strong>{inventory.filter((item) => item.availableQuantity === 0).length}</strong></div>
        <div><span>Units on hand</span><strong>{inventory.reduce((sum, item) => sum + item.stock, 0).toLocaleString('en-IN')}</strong></div>
      </div>
      <div className="inventory-filter-bar">
        <label><Search className="icon" /><input type="search" placeholder="Search name, SKU, batch or maker" value={inventorySearch} onChange={(event) => setInventorySearch(event.target.value)} /></label>
        <select aria-label="Filter inventory category" value={inventoryCategory} onChange={(event) => setInventoryCategory(event.target.value)}>
          {inventoryCategories.map((category) => <option key={category}>{category}</option>)}
        </select>
      </div>
      <div className="pharmacy-card-list">
        {visibleInventory.map((item) => (
          <article className="pharmacy-data-card inventory-card" key={item.id}>
            <div className="inventory-product-icon">
              {item.imageUrl
                ? <img src={productImageSource(item.imageUrl)} alt="" />
                : <Pill className="icon" />}
            </div>
            <div className="inventory-main">
              <div className="data-card-heading">
                <div><h3>{item.name}</h3><p>{item.category} · {item.pack}{item.sku ? ` · ${item.sku}` : ''}</p></div>
                <span className={item.availableQuantity === 0 ? 'danger-tag' : item.availableQuantity <= item.reorderLevel ? 'warning-tag' : 'status-pill'}>
                  {item.availableQuantity === 0 ? (item.stock > 0 ? 'No sellable stock' : 'Out of stock') : item.availableQuantity <= item.reorderLevel ? 'Low stock' : 'In stock'}
                </span>
              </div>
              <div className="inventory-details">
                <span>₹{item.price.toLocaleString('en-IN')}</span>
                <span>{item.stock} units on hand · {item.availableQuantity} sellable · Alert at {item.reorderLevel}</span>
                <span>Exp. {item.expiry ? new Date(`${item.expiry.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : 'Not set'}</span>
              </div>
              <div className="inventory-metadata-grid">
                <span>Generic <strong>{item.genericName || '—'}</strong></span>
                <span>Manufacturer <strong>{item.manufacturer || '—'}</strong></span>
                <span>Batch <strong>{item.batchNumber || '—'}</strong></span>
                <span>SKU / barcode <strong>{item.sku || '—'}</strong></span>
                <span>Tax <strong>{item.gstRate}% · HSN {item.hsnCode || '—'}</strong></span>
                <span>Prescription <strong>{item.prescriptionRequired ? 'Required' : 'Not required'}</strong></span>
              </div>
              {item.description && <p className="inventory-description">{item.description}</p>}
              <div className="inventory-controls">
                <div className="mini-quantity">
                  <button aria-label={`Decrease ${item.name} stock`} disabled={item.stock === 0} onClick={() => void changeStock(item, -1)}><Minus className="icon" /></button>
                  <span>{item.stock}</span>
                  <button aria-label={`Increase ${item.name} stock`} onClick={() => void changeStock(item, 1)}><Plus className="icon" /></button>
                </div>
                <span className={`availability-label ${item.availableQuantity === 0 ? 'unavailable' : ''}`}>
                  <CircleCheck className="icon" /> {item.availableQuantity > 0 ? `${item.availableQuantity} sellable` : 'Unavailable for sale'}
                </span>
                <div className="owner-item-actions">
                  <button type="button" className="quiet-action" onClick={() => void toggleBatchHistory(item)} aria-expanded={expandedBatchMedicineId === item.id}>Batches</button>
                  <button type="button" className="quiet-action" onClick={() => openStockReceipt(item)}><Plus className="icon" /> Receive stock</button>
                  <button type="button" className="quiet-action" aria-label={`Edit ${item.name}`} onClick={() => startEdit(item)}><Pencil className="icon" /> Edit</button>
                  <button type="button" className="quiet-action danger-action" aria-label={`Archive ${item.name}`} onClick={() => void removeMedicine(item)}><Trash2 className="icon" /> Archive</button>
                </div>
              </div>
              {expandedBatchMedicineId === item.id && (
                <section className="inventory-batch-panel" aria-label={`${item.name} batch history`}>
                  <div className="inventory-batch-heading">
                    <h4>Batch history</h4>
                    <button type="button" className="quiet-action" disabled={!batchRecords[item.id]?.length || batchLoadingMedicineId === item.id} onClick={() => startInventoryCount(item)}>Start count session</button>
                  </div>
                  {batchLoadingMedicineId === item.id && <p className="inventory-note">Loading batches…</p>}
                  {batchLoadError?.medicineId === item.id && <p className="owner-form-error" role="alert">{batchLoadError.message}</p>}
                  {!batchLoadingMedicineId && batchLoadError?.medicineId !== item.id && batchRecords[item.id]?.length === 0 && (
                    <p className="inventory-note">No batches have been recorded for this medicine.</p>
                  )}
                  {batchRecords[item.id]?.length > 0 && (
                    <div className="stock-movement-list">
                      {batchRecords[item.id].map((batch) => (
                        <article key={batch.id}>
                          <span className={`stock-movement-icon ${batch.isSellable ? '' : 'decrease'}`}><Package className="icon" /></span>
                          <div>
                            <strong>{batch.batchNumber} · {batch.isExpired ? 'Expired — excluded from sales' : batch.isSellable ? (batch.quantityBlocked > 0 ? 'Partially blocked' : 'Sellable') : batch.quantityBlocked > 0 ? 'Blocked — non-sellable' : 'Depleted'}</strong>
                            <small>{batch.supplierName || 'Supplier not recorded'} · Cost/unit ₹{batch.purchasePrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })} · Expiry {batch.expiryDate ? new Date(`${batch.expiryDate}T00:00:00`).toLocaleDateString('en-IN') : 'Not recorded'}</small>
                          </div>
                          <b>{batch.sellableQuantity} sellable · {batch.quantityRemaining - batch.sellableQuantity} non-sellable</b>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </div>
          </article>
        ))}
        {loading && <div className="empty-state-card compact-empty">Loading inventory…</div>}
        {!loading && inventory.length === 0 && <div className="empty-state-card compact-empty">No active medicines yet. Add your first product to start managing stock.</div>}
        {!loading && alertFilterLoading && <div className="empty-state-card compact-empty">Loading filtered inventory…</div>}
        {!loading && !alertFilterLoading && inventory.length > 0 && visibleInventory.length === 0 && <div className="empty-state-card compact-empty">No inventory records match those filters.</div>}
      </div>
      <section className="stock-movement-panel inventory-movement-panel">
        <div className="pharmacy-page-heading"><div><h3>Recent stock movement</h3><p>Receipts, adjustments and order deductions for this pharmacy.</p></div></div>
        {movements.length ? <div className="stock-movement-list">{movements.slice(0, 8).map((movement) => (
          <article key={movement.id}>
            <span className={movement.quantityChange < 0 ? 'stock-movement-icon decrease' : 'stock-movement-icon'}>{movement.quantityChange < 0 ? <Minus className="icon" /> : <Plus className="icon" />}</span>
            <div><strong>{movement.medicineName}</strong><small>{movement.note || movement.type} · {movement.actorName || movement.actorEmail || 'actor not recorded'} · {new Date(movement.createdAt).toLocaleString()}</small></div>
            <b className={movement.quantityChange < 0 ? 'decrease' : ''}>{movement.quantityChange > 0 ? '+' : ''}{movement.quantityChange}</b>
          </article>
        ))}</div> : <p className="inventory-note">Stock adjustments and order activity will appear here.</p>}
      </section>
    </section>
  )
}


export default App
