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
import ChevronRight from 'lucide-react/icons/chevron-right'
import Clock3 from 'lucide-react/icons/clock-3'
import Heart from 'lucide-react/icons/heart'
import Home from 'lucide-react/icons/home'
import Globe from 'lucide-react/icons/globe'
import Minus from 'lucide-react/icons/minus'
import Pill from 'lucide-react/icons/pill'
import Plus from 'lucide-react/icons/plus'
import QrCode from 'lucide-react/icons/qr-code'
import RefreshCw from 'lucide-react/icons/refresh-cw'
import Search from 'lucide-react/icons/search'
import SlidersHorizontal from 'lucide-react/icons/sliders-horizontal'
import ShoppingBag from 'lucide-react/icons/shopping-bag'
import Star from 'lucide-react/icons/star'
import Sun from 'lucide-react/icons/sun'
import Truck from 'lucide-react/icons/truck'
import User from 'lucide-react/icons/user'
import X from 'lucide-react/icons/x'
import Users from 'lucide-react/icons/users'
import ClipboardList from 'lucide-react/icons/clipboard-list'
import LogOut from 'lucide-react/icons/log-out'
import LayoutGrid from 'lucide-react/icons/layout-grid'
import MoreHorizontal from 'lucide-react/icons/more-horizontal'
import PackageCheck from 'lucide-react/icons/package-check'
import MapPin from 'lucide-react/icons/map-pin'
import Phone from 'lucide-react/icons/phone'
import Mail from 'lucide-react/icons/mail'
import MessageCircle from 'lucide-react/icons/message-circle'
import ImagePlus from 'lucide-react/icons/image-plus'
import LockKeyhole from 'lucide-react/icons/lock-keyhole'
import Send from 'lucide-react/icons/send'
import CalendarDays from 'lucide-react/icons/calendar-days'
import Package from 'lucide-react/icons/package'
import CircleCheck from 'lucide-react/icons/circle-check'
import Pencil from 'lucide-react/icons/pencil'
import Trash2 from 'lucide-react/icons/trash-2'
import ShieldCheck from 'lucide-react/icons/shield-check'
import Store from 'lucide-react/icons/store'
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
  address?: string | null
  city: string | null
  state: string | null
  latitude?: number | null
  longitude?: number | null
  pickupAvailable?: boolean
  deliveryAvailable?: boolean
  deliveryFee?: number | null
}

type PublicPharmacyProfile = {
  id: number
  name: string
  phone: string | null
  address: string | null
  city: string | null
  state: string | null
  pickupAvailable: boolean
  deliveryFee: number | null
  upiQrAvailable: boolean
  distanceKm: number | null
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
  question: string | null
  lastMessage: string | null
  lastSenderRole: AccountRole | null
  messageCount: number
}

type MedicineEnquiry = Omit<MedicineEnquirySummary, 'question' | 'lastMessage' | 'lastSenderRole' | 'messageCount'> & {
  pharmacyApprovalStatus: string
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
  type: 'order_placed' | 'order_status' | 'refill_reminder' | 'stock_available' | 'enquiry_reply'
  title: string
  message: string
  referenceType: 'sales_order' | 'medicine' | 'medicine_enquiry'
  referenceId: number
  isRead: boolean
  createdAt: string
  eventStatus?: string
  eventTime?: string
  orderNumber?: string
  currentStatus?: string
  medicineName?: string
  medicinePharmacyId?: number
  pharmacyName?: string
}

function formatNotificationTime(value: string) {
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return 'Time unavailable'
  const seconds = Math.round((timestamp - Date.now()) / 1000)
  const absoluteSeconds = Math.abs(seconds)
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  if (absoluteSeconds < 60) return formatter.format(Math.round(seconds), 'second')
  if (absoluteSeconds < 60 * 60) return formatter.format(Math.round(seconds / 60), 'minute')
  if (absoluteSeconds < 24 * 60 * 60) return formatter.format(Math.round(seconds / (60 * 60)), 'hour')
  return formatter.format(Math.round(seconds / (24 * 60 * 60)), 'day')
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
    medicineId: number | null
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
    reviewEligible: boolean
    snapshot?: Record<string, unknown>
  }>
  events: OrderEvent[]
  returnRequests: CustomerReturnRequest[]
  idempotentReplay?: boolean
  returnEligible: boolean
}

type OrderConfirmationRecord = Pick<
  CustomerOrder,
  'id' | 'orderNumber' | 'status' | 'pharmacyName' | 'total' | 'paymentMethod'
>

function isOrderConfirmationRecord(value: unknown): value is OrderConfirmationRecord {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return Number.isSafeInteger(record.id) &&
    typeof record.orderNumber === 'string' && record.orderNumber.trim().length > 0 &&
    typeof record.status === 'string' && record.status.trim().length > 0 &&
    typeof record.pharmacyName === 'string' && record.pharmacyName.trim().length > 0 &&
    typeof record.total === 'number' && Number.isFinite(record.total) && record.total >= 0 &&
    typeof record.paymentMethod === 'string' && record.paymentMethod.trim().length > 0
}

function orderConfirmationFromState(state: unknown, orderId: number): OrderConfirmationRecord | null {
  if (typeof state !== 'object' || state === null) return null
  const record = state as Record<string, unknown>
  const order = record.order
  return isOrderConfirmationRecord(order) && order.id === orderId ? order : null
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

type CheckoutAddressContext = {
  selectedAddressId: number | null
  fulfillmentMethod: 'delivery' | 'pickup'
  discountCode: string
  selectedPrescriptionId: number | null
}

const checkoutAddressContextFromState = (state: unknown): CheckoutAddressContext | null => {
  if (typeof state !== 'object' || state === null) return null
  const checkout = (state as Record<string, unknown>).checkout
  if (typeof checkout !== 'object' || checkout === null) return null
  const record = checkout as Record<string, unknown>
  const selectedAddressId = record.selectedAddressId
  const selectedPrescriptionId = record.selectedPrescriptionId
  if (
    (selectedAddressId !== null && (!Number.isSafeInteger(selectedAddressId) || Number(selectedAddressId) < 1)) ||
    (selectedPrescriptionId !== null && (!Number.isSafeInteger(selectedPrescriptionId) || Number(selectedPrescriptionId) < 1)) ||
    (record.fulfillmentMethod !== 'delivery' && record.fulfillmentMethod !== 'pickup') ||
    typeof record.discountCode !== 'string'
  ) return null
  return {
    selectedAddressId: selectedAddressId as number | null,
    fulfillmentMethod: record.fulfillmentMethod,
    discountCode: record.discountCode,
    selectedPrescriptionId: selectedPrescriptionId as number | null,
  }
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
  refillRemindersEnabled: boolean
  stockAlertsEnabled: boolean
}

const defaultCustomerSettings: CustomerSettings = {
  language: 'en',
  theme: 'system',
  textScale: 1,
  orderNotificationsEnabled: true,
  refillRemindersEnabled: true,
  stockAlertsEnabled: true,
}

const customerTextScaleOptions = [
  { label: 'Default', value: 1 },
  { label: 'Large', value: 1.1 },
  { label: 'Extra large', value: 1.2 },
] as const

type CustomerMedicineReminder = {
  id: number
  medicineId: number
  medicineName: string
  pharmacyId: number | null
  pharmacyName: string | null
  optIn: boolean
  nextReminderDate: string
  intervalDays: number
  lastSentAt: string | null
  cancelledAt: string | null
}

type CustomerStockAlert = {
  id: number
  medicineId: number
  medicineName: string
  pharmacyId: number | null
  pharmacyName: string | null
  active: boolean
  lastSentAt: string | null
  cancelledAt: string | null
}

type CustomerMedicineAlertEvent = {
  id: number
  medicineId: number
  pharmacyId: number | null
  alertType: 'refill_reminder' | 'stock_available'
  status: string
  reason: string | null
  createdAt: string
}

type ReminderMedicineOption = Pick<Product, 'id' | 'name' | 'pharmacyId' | 'pharmacyName'>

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
  relationshipChoice: '' | 'spouse' | 'parent' | 'child' | 'sibling' | 'grandparent' | 'other'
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

function mapCatalogProduct(item: InventoryRecord): Product {
  return {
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
  }
}

type ProfileForm = {
  fullName: string
  phone: string
}

type AddressForm = {
  label: string
  contactPhone: string
  address: string
  locality: string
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
  locality: '',
  city: '',
  state: '',
  postalCode: '',
  latitude: null,
  longitude: null,
  isDefault: false,
})

const addressFormFromState = (state: unknown): AddressForm | null => {
  if (typeof state !== 'object' || state === null) return null
  const candidate = (state as Record<string, unknown>).initialAddress
  if (typeof candidate !== 'object' || candidate === null) return null
  const record = candidate as Record<string, unknown>
  const latitude = record.latitude
  const longitude = record.longitude
  if (
    typeof record.label !== 'string' ||
    typeof record.contactPhone !== 'string' ||
    typeof record.address !== 'string' ||
    (record.locality !== undefined && typeof record.locality !== 'string') ||
    typeof record.city !== 'string' ||
    typeof record.state !== 'string' ||
    typeof record.postalCode !== 'string' ||
    (latitude !== null && (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
    (longitude !== null && (typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180)) ||
    typeof record.isDefault !== 'boolean'
  ) return null
  return {
    label: record.label,
    contactPhone: record.contactPhone,
    address: record.address,
    locality: typeof record.locality === 'string' ? record.locality : '',
    city: record.city,
    state: record.state,
    postalCode: record.postalCode,
    latitude,
    longitude,
    isDefault: record.isDefault,
  }
}

const savedAddressIdFromState = (state: unknown): number | null => {
  if (typeof state !== 'object' || state === null) return null
  const savedAddressId = (state as Record<string, unknown>).savedAddressId
  return typeof savedAddressId === 'number' && Number.isSafeInteger(savedAddressId) && savedAddressId > 0
    ? savedAddressId
    : null
}

const formatCustomerAddress = (address?: CustomerAddress | null) => {
  if (!address) return ''
  const text = [address.address, address.city, address.state, address.postalCode].filter(Boolean).join(', ')
  const coordinates = address.latitude !== null && address.longitude !== null
    ? `GPS coordinates: ${address.latitude.toFixed(5)}, ${address.longitude.toFixed(5)}`
    : ''
  return [text, coordinates].filter(Boolean).join(' · ')
}

const geolocationErrorMessage = (locationError: GeolocationPositionError) => {
  if (locationError.code === locationError.PERMISSION_DENIED) {
    return 'Location permission was denied. Allow it in your device settings, try again, or enter an address manually.'
  }
  if (locationError.code === locationError.POSITION_UNAVAILABLE) {
    return 'Your current location is unavailable. Try again or enter an address manually.'
  }
  return 'Location took too long to respond. Try again or enter an address manually.'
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

const customerTabs = ['Home', 'Explore', 'Orders', 'Enquiries', 'Account']

function App() {
  const [cart, setCart] = useState<CartItem[]>([])
  const [cartError, setCartError] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [pharmacies, setPharmacies] = useState<PharmacyChoice[]>([])
  const [selectedPharmacyId, setSelectedPharmacyId] = useState('')
  const [storeCategories, setStoreCategories] = useState<Array<{ name: string; icon: string }>>([])
  const [catalogError, setCatalogError] = useState('')
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [selectedCategory, setSelectedCategory] = useState('All medicines')
  const [paymentMethod, setPaymentMethod] = useState('Cash on Delivery')

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true)
    setCatalogError('')
    try {
      const [medicinesResponse, categoriesResponse, pharmaciesResponse] = await Promise.all([
        apiFetch('/api/catalog/medicines?pageSize=60'),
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
      setProducts((medicinesResult as InventoryRecord[]).map(mapCatalogProduct))
      setStoreCategories((categoriesResult as Array<{ name: string }>).map(({ name }) => ({
        name,
        icon: categories.find((category) => category.name === name)?.icon ?? '💊',
      })))
      setPharmacies(pharmaciesResult as PharmacyChoice[])
      setCatalogError('')
    } catch (requestError) {
      setCatalogError(requestError instanceof Error ? requestError.message : 'Could not load the medicine catalog.')
    } finally {
      setCatalogLoading(false)
    }
  }, [])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void refreshCatalog()
  }, [refreshCatalog])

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

  return (
    <BrowserRouter>
      <ApplicationRoutes
        cart={cart}
        catalogError={catalogError}
        categories={storeCategories}
        onAddToCart={handleAddToCart}
        onClearCart={() => setCart([])}
        cartError={cartError}
        onCatalogChange={refreshCatalog}
        catalogLoading={catalogLoading}
        onSelectPharmacy={setSelectedPharmacyId}
        onSelectCategory={setSelectedCategory}
        onUpdateCartQuantity={updateCartQuantity}
        paymentMethod={paymentMethod}
        pharmacies={pharmacies}
        products={products}
        selectedCategory={selectedCategory}
        selectedPharmacyId={selectedPharmacyId}
        setPaymentMethod={setPaymentMethod}
        subtotal={subtotal}
      />
    </BrowserRouter>
  )
}

type ApplicationRoutesProps = {
  cart: CartItem[]
  cartError: string
  catalogError: string
  catalogLoading: boolean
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
}

function ApplicationRoutes({
  cart,
  cartError,
  catalogError,
  catalogLoading,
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
}: ApplicationRoutesProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const previousPathname = useRef(location.pathname)
  const [accountSession, setAccountSession] = useState<AccountSession | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState('')
  const [favoriteIds, setFavoriteIds] = useState<number[]>([])
  const [favoritesLoading, setFavoritesLoading] = useState(true)
  const [favoritesError, setFavoritesError] = useState('')
  const favoritesRequestId = useRef(0)
  const [customerSettings, setCustomerSettings] = useState<CustomerSettings>(defaultCustomerSettings)
  const [customerSettingsError, setCustomerSettingsError] = useState('')

  useEffect(() => {
    const enteredCustomerCatalog = previousPathname.current !== location.pathname &&
      (location.pathname === '/' || location.pathname === '/pharmacies' || location.pathname === '/catalog')
    previousPathname.current = location.pathname
    if (enteredCustomerCatalog && accountSession?.user.role === 'customer') void onCatalogChange()
  }, [accountSession?.user.role, location.pathname, onCatalogChange])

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

  const refreshFavorites = useCallback(async (): Promise<boolean> => {
    const requestId = ++favoritesRequestId.current
    setFavoritesLoading(true)
    setFavoritesError('')
    setFavoriteIds([])
    if (!accountSession || accountSession.user.role !== 'customer') {
      setFavoritesLoading(false)
      return false
    }
    try {
      const response = await authenticatedApiFetch('/api/me/favorites', accountSession.token)
      const result = await response.json() as { medicineIds?: unknown; error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not load your favorites.')
      if (!Array.isArray(result.medicineIds) || !result.medicineIds.every(
        (id: unknown): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0,
      )) {
        throw new Error('The saved-medicines response was invalid.')
      }
      if (requestId !== favoritesRequestId.current) return false
      setFavoriteIds(result.medicineIds)
      return true
    } catch (requestError) {
      if (requestId === favoritesRequestId.current) {
        setFavoritesError(requestError instanceof Error ? requestError.message : 'Could not load your favorites.')
      }
      return false
    } finally {
      if (requestId === favoritesRequestId.current) setFavoritesLoading(false)
    }
  }, [accountSession])

  useEffect(() => {
    // Load account-persisted favorites after restoring or changing the customer session.
    // oxlint-disable-next-line react/set-state-in-effect
    void refreshFavorites()
    return () => { favoritesRequestId.current += 1 }
  }, [refreshFavorites])

  const toggleFavorite = async (medicineId: number): Promise<boolean> => {
    if (!accountSession || accountSession.user.role !== 'customer') {
      setFavoritesError('Sign in with a customer account to save favorites.')
      return false
    }
    if (favoritesLoading) {
      setFavoritesError('Your saved listings are still loading. Try again shortly.')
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
                categories={storeCategories}
                products={products}
                pharmacies={pharmacies}
                catalogLoading={catalogLoading}
                onCatalogChange={onCatalogChange}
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
            path="/pharmacies"
            element={
              <CustomerPharmacyDirectoryPage
                pharmacies={pharmacies}
                catalogLoading={catalogLoading}
                catalogError={catalogError}
                onCatalogChange={onCatalogChange}
              />
            }
          />
          <Route
            path="/pharmacies/:id"
            element={
              <CustomerPharmacyProfilePage
                favoriteIds={favoriteIds}
                favoritesError={favoritesError}
                onToggleFavorite={onToggleFavorite}
                onSelectPharmacy={onSelectPharmacy}
              />
            }
          />
          <Route
            path="/catalog/filters"
            element={
              <CustomerCatalogFiltersPage
                categories={storeCategories}
                products={products}
                pharmacies={pharmacies}
                catalogLoading={catalogLoading}
                catalogError={catalogError}
                onCatalogChange={onCatalogChange}
                selectedPharmacyId={selectedPharmacyId}
                onSelectPharmacy={onSelectPharmacy}
                onSelectCategory={onSelectCategory}
              />
            }
          />
          <Route
            path="/catalog"
            element={
              <CustomerCatalogPage
                products={products}
                catalogLoading={catalogLoading}
                catalogError={catalogError}
                onCatalogChange={onCatalogChange}
                selectedPharmacyId={selectedPharmacyId}
                onSelectPharmacy={onSelectPharmacy}
                favoriteIds={favoriteIds}
                onToggleFavorite={onToggleFavorite}
                favoritesError={favoritesError}
                onSelectCategory={onSelectCategory}
              />
            }
          />
          <Route
            path="/favorites"
            element={
              <CustomerFavoritesPage
                favoriteIds={favoriteIds}
                favoritesLoading={favoritesLoading}
                favoritesError={favoritesError}
                onToggleFavorite={onToggleFavorite}
                onRetryFavorites={refreshFavorites}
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
                updateCartQuantity={onUpdateCartQuantity}
              />
            }
          />
          <Route
            path="/medicine-enquiries"
            element={<CustomerMedicineEnquiriesPage session={accountSession} locale={customerSettings.language} />}
          />
          <Route
            path="/medicine-enquiries/new"
            element={
              <CustomerMedicineEnquiryCreatePage
                session={accountSession}
                locale={customerSettings.language}
                pharmacies={pharmacies}
                selectedPharmacyId={selectedPharmacyId}
              />
            }
          />
          <Route
            path="/medicine-enquiries/:id"
            element={<CustomerMedicineEnquiryThreadPage session={accountSession} locale={customerSettings.language} />}
          />
          <Route
            path="/compare/:id"
            element={<CustomerProductComparePage />}
          />
          <Route path="/orders/:orderId/confirmation" element={<CustomerOrderConfirmationPage session={accountSession} />} />
          <Route path="/orders/:orderId/delivery-code" element={<CustomerDeliveryCodePage session={accountSession} />} />
          <Route path="/orders/:orderId/return" element={<CustomerReturnRequestPage session={accountSession} />} />
          <Route path="/orders/:orderId/progress" element={<CustomerOrderTrackingPage session={accountSession} />} />
          <Route path="/orders/history" element={<CustomerOrderHistoryPage session={accountSession} />} />
          <Route path="/orders/:orderId" element={<CustomerOrderTrackingPage session={accountSession} />} />
          <Route path="/notifications" element={<OrderNotificationsPage session={accountSession} isOwner={false} />} />
          <Route path="/orders" element={<CustomerOrdersPage session={accountSession} />} />
          <Route
            path="/profile"
            element={
              <CustomerAccountHubPage
                key={accountSession.user.id}
                session={accountSession}
                onSignOut={() => void signOut()}
              />
            }
          />
          <Route
            path="/profile/addresses/add"
            element={
              <CustomerProfilePage
                key={`${accountSession.user.id}-address-add`}
                session={accountSession}
                settings={customerSettings}
                onSettingsChange={(settings) => {
                  setCustomerSettings(settings)
                  setCustomerSettingsError('')
                }}
                sectionOverride="addresses"
                addressMode="add"
              />
            }
          />
          <Route
            path="/profile/:section"
            element={
              <CustomerProfilePage
                key={accountSession.user.id}
                session={accountSession}
                settings={customerSettings}
                onSettingsChange={(settings) => {
                  setCustomerSettings(settings)
                  setCustomerSettingsError('')
                }}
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
          <Route
            path="/prescription-required/:id"
            element={
              <PrescriptionRequiredPage
                cart={cart}
                session={accountSession}
                onAddToCart={onAddToCart}
                onSelectPharmacy={onSelectPharmacy}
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
  categories,
  products,
  pharmacies,
  catalogLoading,
  onCatalogChange,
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
  categories: Array<{ name: string; icon: string }>
  products: Product[]
  pharmacies: PharmacyChoice[]
  catalogLoading: boolean
  onCatalogChange: () => void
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
  const [searchParams] = useSearchParams()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState(() => searchParams.get('q') ?? '')
  const { unreadCount: notificationCount, error: notificationError } = useUnreadNotificationCount(
    '/api/me/notifications',
    session.token,
    authenticatedApiFetch,
  )
  const normalizedQuery = query.trim().toLowerCase()
  const filteredProducts = products.filter((product) => {
    const matchesPharmacy = !selectedPharmacyId || product.pharmacyId === Number(selectedPharmacyId)
    const matchesCategory = selectedCategory === 'All medicines' || product.category === selectedCategory
    const matchesQuery = !normalizedQuery || `${product.name} ${product.brandName ?? ''} ${product.genericName ?? ''} ${product.strength ?? ''} ${product.dosageForm ?? ''} ${product.category} ${product.pharmacyName}`.toLowerCase().includes(normalizedQuery)
    return matchesPharmacy && matchesCategory && matchesQuery
  })
  const pharmacyOptions = pharmacies.filter((pharmacy) =>
    `${pharmacy.name} ${pharmacy.city ?? ''} ${pharmacy.state ?? ''}`.toLowerCase().includes(normalizedQuery),
  )
  const visiblePharmacies = pharmacyOptions.slice(0, 2)

  useEffect(() => {
    if (searchParams.get('focus') === 'search') searchInputRef.current?.focus()
  }, [searchParams])

  const browsePharmacy = (pharmacyId: number) => {
    onSelectPharmacy(String(pharmacyId))
    onSelectCategory('All medicines')
    document.getElementById('c01-products')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }} className="screen customer-screen c01-home-screen">
      <header className="c01-home-header">
        <div className="c01-home-eyebrow">
          <small>PHARMA PLUS / CUSTOMER</small>
          <button type="button" className="c01-notifications" aria-label={`Notifications${notificationCount ? `, ${notificationCount} unread` : ''}`} onClick={() => navigate('/notifications')}>
            <Bell className="icon" />
            {notificationCount > 0 && <span className="notification-badge">{notificationCount > 9 ? '9+' : notificationCount}</span>}
          </button>
        </div>
        <h1>Care starts here.</h1>
        <p><MapPin className="icon" aria-hidden="true" /> Browse approved pharmacies and medicines</p>
        <label className="c01-search-field">
          <Search className="icon" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="search"
            placeholder="Search medicine or pharmacy"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search"><X className="icon" /></button>}
        </label>
      </header>

      {catalogError && (
        <div className="c01-catalog-error" role="alert">
          <p>{catalogError}</p>
          <button type="button" onClick={onCatalogChange} disabled={catalogLoading}>Retry</button>
        </div>
      )}
      {notificationError && <p className="owner-form-error" role="status">{notificationError}</p>}
      {favoritesError && <p className="owner-form-error" role="alert">{favoritesError}</p>}
      {catalogLoading && <p className="c01-loading-state" role="status">{products.length ? 'Updating pharmacies and medicines…' : 'Loading approved pharmacies and medicines…'}</p>}

      <section className="c01-promo-banner">
        <div>
          <small>YOUR LOCAL CARE</small>
          <h2>Health, closer to home.</h2>
          <p>Browse approved pharmacies and available medicines.</p>
        </div>
        <span aria-hidden="true"><Store className="icon" /></span>
      </section>

      <section className="section-block c01-section">
        <div className="section-header">
          <h3>Shop by category</h3>
          <button type="button" onClick={() => {
            onSelectCategory('All medicines')
            navigate('/catalog')
          }}>View all ›</button>
        </div>
        {categories.length > 0 ? (
          <div className="c01-category-row horizontal-scroll">
            {categories.map((category) => (
            <button
              key={category.name}
              className={selectedCategory === category.name ? 'c01-category-card active' : 'c01-category-card'}
              onClick={() => onSelectCategory(category.name)}
            >
              <span className="c01-category-icon">{category.icon}</span>
              <span>{category.name}</span>
            </button>
            ))}
          </div>
        ) : <p className="c01-empty-state">{catalogLoading ? 'Loading categories…' : 'No categories are available right now.'}</p>}
      </section>

      <section className="section-block c01-section" id="c01-pharmacies">
        <div className="section-header">
          <h3>Approved pharmacies</h3>
          {pharmacyOptions.length > 2 && (
            <button type="button" onClick={() => navigate('/pharmacies')}>See all ›</button>
          )}
        </div>
        {visiblePharmacies.length > 0 ? (
          <div className="c01-pharmacy-list">
            {visiblePharmacies.map((pharmacy) => (
              <button
                type="button"
                key={pharmacy.id}
                className={selectedPharmacyId === String(pharmacy.id) ? 'c01-pharmacy-card selected' : 'c01-pharmacy-card'}
                onClick={() => browsePharmacy(pharmacy.id)}
              >
                <span className="c01-pharmacy-icon"><Store className="icon" aria-hidden="true" /></span>
                <span className="c01-pharmacy-copy">
                  <strong>{pharmacy.name}</strong>
                  <small>{[pharmacy.city, pharmacy.state].filter(Boolean).join(', ') || 'Approved pharmacy'}</small>
                </span>
                <span className="c01-approved-badge">Approved</span>
              </button>
            ))}
          </div>
        ) : <p className="c01-empty-state">{catalogLoading ? 'Loading approved pharmacies…' : pharmacies.length ? 'No approved pharmacies match your search.' : 'No approved pharmacies are available yet.'}</p>}
        {selectedPharmacyId && (
          <button type="button" className="c01-clear-pharmacy" onClick={() => onSelectPharmacy('')}>Browse all pharmacies</button>
        )}
      </section>

      <section className="section-block c01-section" id="c01-products">
        <div className="section-header">
          <h3>Available medicines</h3>
          <button type="button" onClick={() => {
            onSelectCategory('All medicines')
            navigate('/catalog')
          }}>Browse ›</button>
        </div>
        {filteredProducts.length > 0 ? (
          <div className="c01-product-grid">
            {filteredProducts.slice(0, 4).map((product) => (
              <article key={product.id} className="c01-product-card">
                <div className="c01-product-image">
                  <img src={product.image} alt={product.name} loading="lazy" />
                  <button
                    type="button"
                    className={favoriteIds.includes(product.id) ? 'wish-button selected' : 'wish-button'}
                    aria-label={favoriteIds.includes(product.id) ? `Remove ${product.name} from favorites` : `Add ${product.name} to favorites`}
                    onClick={() => void onToggleFavorite(product.id)}
                  ><Heart className="icon" /></button>
                </div>
                <h4>{product.name}</h4>
                <small>{product.pack || product.category}</small>
                <div className="c01-product-price">
                  <strong>₹{product.price.toLocaleString('en-IN')}</strong>
                  <span>{product.stock > 0 ? 'In stock' : 'Unavailable'}</span>
                </div>
                <button type="button" className="c01-view-product" onClick={() => navigate(`/product/${product.id}`)}>View product</button>
              </article>
            ))}
          </div>
        ) : (
          <p className="c01-empty-state" role={catalogLoading ? 'status' : undefined}>
            {catalogLoading ? 'Loading available medicines…' : products.length ? 'No medicines match these filters.' : 'No eligible medicines are listed yet.'}
          </p>
        )}
      </section>

      <CustomerBottomNav />
    </motion.div>
  )
}

type PharmacyCoordinates = {
  latitude: number
  longitude: number
}

function pharmacyDistanceKm(origin: PharmacyCoordinates | null, pharmacy: PharmacyChoice) {
  const latitude = pharmacy.latitude
  const longitude = pharmacy.longitude
  if (
    !origin ||
    !Number.isFinite(origin.latitude) ||
    !Number.isFinite(origin.longitude) ||
    origin.latitude < -90 ||
    origin.latitude > 90 ||
    origin.longitude < -180 ||
    origin.longitude > 180 ||
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) return null

  const radians = (degrees: number) => degrees * Math.PI / 180
  const latitudeDelta = radians(latitude - origin.latitude)
  const longitudeDelta = radians(longitude - origin.longitude)
  const haversine = Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(origin.latitude)) * Math.cos(radians(latitude)) *
    Math.sin(longitudeDelta / 2) ** 2
  const a = Math.min(1, Math.max(0, haversine))
  const distance = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Number.isFinite(distance) ? Math.round(distance * 10) / 10 : null
}

function CustomerPharmacyDirectoryPage({
  pharmacies,
  catalogLoading,
  catalogError,
  onCatalogChange,
}: {
  pharmacies: PharmacyChoice[]
  catalogLoading: boolean
  catalogError: string
  onCatalogChange: () => void
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'delivery' | 'pickup'>('all')
  const [origin, setOrigin] = useState<PharmacyCoordinates | null>(null)
  const [locationError, setLocationError] = useState('')
  const [locationLoading, setLocationLoading] = useState(false)
  const normalizedQuery = query.trim().toLowerCase()
  const visiblePharmacies = pharmacies.filter((pharmacy) => {
    const matchesSearch = `${pharmacy.name} ${pharmacy.address ?? ''} ${pharmacy.city ?? ''} ${pharmacy.state ?? ''}`
      .toLowerCase()
      .includes(normalizedQuery)
    const matchesAvailability = availabilityFilter === 'all' ||
      (availabilityFilter === 'delivery' && pharmacy.deliveryAvailable === true) ||
      (availabilityFilter === 'pickup' && pharmacy.pickupAvailable === true)
    return matchesSearch && matchesAvailability
  })

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Location is not available in this browser. Distance is unavailable.')
      return
    }
    setLocationLoading(true)
    setLocationError('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coordinates = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }
        if (
          !Number.isFinite(coordinates.latitude) ||
          !Number.isFinite(coordinates.longitude) ||
          coordinates.latitude < -90 ||
          coordinates.latitude > 90 ||
          coordinates.longitude < -180 ||
          coordinates.longitude > 180
        ) {
          setOrigin(null)
          setLocationError('Current location could not be determined. Distance is unavailable.')
          setLocationLoading(false)
          return
        }
        setOrigin(coordinates)
        setLocationLoading(false)
      },
      (error) => {
        setOrigin(null)
        setLocationError(error.code === error.PERMISSION_DENIED
          ? 'Location permission was denied. Distance is unavailable.'
          : 'Current location could not be determined. Distance is unavailable.')
        setLocationLoading(false)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  }

  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="screen customer-screen c02-directory-screen">
      <header className="c02-directory-header">
        <small>CUSTOMER</small>
        <h1>Find a pharmacy</h1>
        <p>Browse approved businesses only</p>
        <label className="c02-search-field">
          <Search className="icon" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search pharmacy name"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </header>

      <div className="c02-availability-filters" role="group" aria-label="Filter by fulfillment availability">
        {([
          ['all', 'All pharmacies'],
          ['delivery', 'Delivery'],
          ['pickup', 'Pickup'],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={availabilityFilter === value ? 'active' : ''}
            aria-pressed={availabilityFilter === value}
            onClick={() => setAvailabilityFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {catalogError && (
        <div className="c02-error" role="alert">
          <p>{catalogError}</p>
          <button type="button" onClick={onCatalogChange} disabled={catalogLoading}>Retry</button>
        </div>
      )}
      {catalogLoading && <p className="c02-loading" role="status">Loading approved pharmacies…</p>}

      <div className="c02-pharmacy-list">
        {visiblePharmacies.map((pharmacy) => {
          const services = [
            ...(pharmacy.deliveryAvailable === true ? ['Delivery'] : []),
            ...(pharmacy.pickupAvailable === true ? ['Pickup'] : []),
          ]
          const address = [pharmacy.address, [pharmacy.city, pharmacy.state].filter(Boolean).join(', ')]
            .filter(Boolean)
            .join(' · ')
          const distance = pharmacyDistanceKm(origin, pharmacy)
          return (
            <article key={pharmacy.id} className="c02-pharmacy-card">
              <div className="c02-pharmacy-art" aria-hidden="true"><Store className="icon" /></div>
              <div className="c02-pharmacy-heading">
                <h2>{pharmacy.name}</h2>
                <span className="c02-approved-badge">Approved</span>
              </div>
              <p className="c02-pharmacy-details">
                {address || 'Business location not provided'}
                <span aria-hidden="true"> · </span>
                {services.length ? services.join(' & ') : 'Delivery and pickup unavailable'}
              </p>
              <div className="c02-pharmacy-actions">
                <p>{distance === null ? 'Distance unavailable' : `Approx. ${distance.toFixed(1)} km straight-line`}</p>
                <button
                  type="button"
                  onClick={() => navigate(`/pharmacies/${pharmacy.id}`, { state: origin ? { origin } : null })}
                >
                  View pharmacy
                </button>
              </div>
            </article>
          )
        })}
      </div>

      {!visiblePharmacies.length && (
        <p className="c02-empty-state" role={catalogLoading ? 'status' : undefined}>
          {catalogLoading
            ? 'Loading approved pharmacies…'
            : pharmacies.length
              ? 'No pharmacies match these search and availability filters.'
              : 'No approved pharmacies are available yet.'}
        </p>
      )}

      <aside className="c02-distance-note">
        <MapPin className="icon" aria-hidden="true" />
        <p>
          {locationError && `${locationError} `}
          Distance is approximate, not route distance or a delivery-radius filter.
        </p>
        {origin ? (
          <button type="button" onClick={() => { setOrigin(null); setLocationError('') }}>Clear location</button>
        ) : (
          <button type="button" onClick={requestLocation} disabled={locationLoading}>
            {locationLoading ? 'Checking…' : 'Use my location'}
          </button>
        )}
      </aside>

      <CustomerBottomNav />
    </motion.div>
  )
}

function CustomerPharmacyProfilePage({
  favoriteIds,
  favoritesError,
  onToggleFavorite,
  onSelectPharmacy,
}: {
  favoriteIds: number[]
  favoritesError: string
  onToggleFavorite: (productId: number) => Promise<boolean>
  onSelectPharmacy: (value: string) => void
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { id } = useParams()
  const pharmacyId = Number(id)
  const routeOrigin = (location.state as { origin?: PharmacyCoordinates } | null)?.origin
  const origin = routeOrigin &&
    Number.isFinite(routeOrigin.latitude) &&
    Number.isFinite(routeOrigin.longitude) &&
    routeOrigin.latitude >= -90 &&
    routeOrigin.latitude <= 90 &&
    routeOrigin.longitude >= -180 &&
    routeOrigin.longitude <= 180
    ? routeOrigin
    : null
  const originLatitude = origin?.latitude
  const originLongitude = origin?.longitude
  const [pharmacy, setPharmacy] = useState<PublicPharmacyProfile | null>(null)
  const [productResults, setProductResults] = useState<{ pharmacyId: number; products: Product[] } | null>(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [productsLoading, setProductsLoading] = useState(false)
  const [notFoundId, setNotFoundId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const currentPharmacy = pharmacy?.id === pharmacyId ? pharmacy : null
  const products = productResults?.pharmacyId === pharmacyId ? productResults.products : []

  useEffect(() => {
    let cancelled = false
    const loadProfileAndProducts = async () => {
      if (!Number.isSafeInteger(pharmacyId) || pharmacyId <= 0) {
        setError('This pharmacy link is invalid.')
        setProfileLoading(false)
        return
      }

      setError('')
      setProfileLoading(true)
      setProductsLoading(false)
      setNotFoundId(null)
      setPharmacy(null)
      setProductResults(null)
      try {
        const params = new URLSearchParams()
        if (originLatitude !== undefined && originLongitude !== undefined) {
          params.set('latitude', String(originLatitude))
          params.set('longitude', String(originLongitude))
        }
        const query = params.size ? `?${params.toString()}` : ''
        const profileResponse = await apiFetch(`/api/pharmacies/${pharmacyId}${query}`)
        const profileResult = await profileResponse.json() as PublicPharmacyProfile & { error?: string }
        if (profileResponse.status === 404) {
          if (!cancelled) setNotFoundId(pharmacyId)
          return
        }
        if (!profileResponse.ok) {
          throw new Error(profileResult.error || 'Could not load this pharmacy.')
        }
        if (profileResult.id !== pharmacyId) {
          throw new Error('The pharmacy response did not match the requested pharmacy.')
        }
        if (cancelled) return
        setPharmacy(profileResult)
        setProductsLoading(true)

        const medicinesResponse = await apiFetch(`/api/catalog/medicines?pharmacyId=${pharmacyId}&pageSize=60`)
        const medicinesResult = await medicinesResponse.json() as InventoryRecord[] & { error?: string }
        if (!medicinesResponse.ok) {
          throw new Error(medicinesResult.error || 'Could not load this pharmacy’s medicines.')
        }
        const scopedProducts = medicinesResult
          .filter((item) => item.pharmacyId === pharmacyId)
          .map(mapCatalogProduct)
        if (!cancelled) setProductResults({ pharmacyId, products: scopedProducts })
      } catch (requestError) {
        if (!cancelled) {
          setError(requestError instanceof Error ? requestError.message : 'Could not load this pharmacy.')
        }
      } finally {
        if (!cancelled) {
          setProfileLoading(false)
          setProductsLoading(false)
        }
      }
    }

    // oxlint-disable-next-line react/set-state-in-effect
    void loadProfileAndProducts()
    return () => { cancelled = true }
  }, [originLatitude, originLongitude, pharmacyId, retryCount])

  const retry = () => {
    setError('')
    setProfileLoading(true)
    setRetryCount((count) => count + 1)
  }

  if (!currentPharmacy) {
    return (
      <div className="screen customer-screen c04-pharmacy-profile">
        <button type="button" className="c04-back-button" onClick={() => navigate('/pharmacies')}>
          <ArrowLeft className="icon" /> Back to pharmacies
        </button>
        <h1>{profileLoading ? 'Loading pharmacy…' : 'Pharmacy unavailable'}</h1>
        {error && <p className="c03-error" role="alert">{error}</p>}
        {!profileLoading && !error && notFoundId === pharmacyId && (
          <p>This pharmacy is not available in the approved directory.</p>
        )}
        {error && <button type="button" className="c04-browse-button" onClick={retry}>Retry</button>}
        <CustomerBottomNav />
      </div>
    )
  }

  const address = [
    currentPharmacy.address,
    [currentPharmacy.city, currentPharmacy.state].filter(Boolean).join(', '),
  ].filter(Boolean).join(' · ')
  const productDescription = (product: Product) => [
    product.brandName || product.genericName || product.dosageForm,
    product.strength,
    product.pack,
  ].filter(Boolean).join(' · ')

  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="screen customer-screen c04-pharmacy-profile">
      <button type="button" className="c04-back-button" onClick={() => navigate('/pharmacies')}>
        <ArrowLeft className="icon" /> Back to pharmacies
      </button>
      <header className="c04-profile-header">
        <span>APPROVED PHARMACY</span>
        <h1>{currentPharmacy.name}</h1>
      </header>
      <section className="c04-pharmacy-summary" aria-label="Pharmacy details">
        <div className="c02-pharmacy-art c04-pharmacy-art" aria-hidden="true"><Store className="icon" /></div>
        <div className="c04-pharmacy-summary-copy">
          <div className="c02-pharmacy-heading">
            <h2>{currentPharmacy.name}</h2>
            <span className="c02-approved-badge">Approved</span>
          </div>
          <p className="c04-pharmacy-address">{address || 'Business location not provided'}</p>
          {currentPharmacy.phone && <a href={`tel:${currentPharmacy.phone}`}>{currentPharmacy.phone}</a>}
          <p className="c04-pharmacy-distance">
            <MapPin className="icon" aria-hidden="true" />
            {currentPharmacy.distanceKm === null
              ? 'Distance unavailable'
              : `Approx. ${currentPharmacy.distanceKm.toFixed(1)} km straight-line`}
          </p>
        </div>
      </section>
      <section className="c04-availability-card" aria-label="Fulfillment availability">
        <h2>Delivery and pickup</h2>
        <p>
          <Truck className="icon" />
          {currentPharmacy.deliveryFee === null
            ? 'Delivery unavailable'
            : `Delivery available · ₹${currentPharmacy.deliveryFee.toLocaleString('en-IN')} fee`}
        </p>
        <p>
          <Store className="icon" />
          Pickup {currentPharmacy.pickupAvailable ? 'available' : 'unavailable'}
        </p>
      </section>
      <div className="c04-primary-actions">
        <button
          type="button"
          className="c04-browse-button"
          onClick={() => {
            onSelectPharmacy(String(currentPharmacy.id))
            navigate(`/catalog?pharmacyId=${currentPharmacy.id}`)
          }}
        >
          Browse medicines
        </button>
        <button
          type="button"
          className="c04-question-button"
          onClick={() => {
            onSelectPharmacy(String(currentPharmacy.id))
            navigate(`/medicine-enquiries/new?pharmacyId=${currentPharmacy.id}`)
          }}
        >
          <MessageCircle className="icon" /> Ask a question
        </button>
      </div>
      {error && <p className="c03-error" role="alert">{error}<button type="button" onClick={retry}>Retry</button></p>}
      <section className="c04-products-section" aria-labelledby="c04-products-title">
        <div className="c04-products-heading">
          <div><span>AVAILABLE NOW</span><h2 id="c04-products-title">Medicines at this pharmacy</h2></div>
          <span>{products.length} items</span>
        </div>
        {productsLoading ? (
          <p className="c03-loading" role="status">Loading available medicines…</p>
        ) : products.length ? (
          <div className="c03-product-grid">
            {products.map((product) => (
              <article key={product.id} className="c03-product-card">
                <div className="c03-product-image">
                  <img src={product.image} alt="" loading="lazy" />
                  <button
                    type="button"
                    className={`wish-button ${favoriteIds.includes(product.id) ? 'active' : ''}`}
                    aria-label={favoriteIds.includes(product.id) ? `Remove ${product.name} from favorites` : `Add ${product.name} to favorites`}
                    onClick={() => void onToggleFavorite(product.id)}
                  >
                    <Heart className="icon" fill={favoriteIds.includes(product.id) ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <h3>{product.name}</h3>
                <p>{productDescription(product) || 'Medicine details available'}</p>
                {product.prescriptionRequired && <span className="c03-rx-label">Prescription required</span>}
                <div className="c03-product-price">
                  <strong>₹{product.price.toLocaleString('en-IN')}</strong>
                  <span>{product.stock > 0 ? 'In stock' : 'Unavailable'}</span>
                </div>
                <button
                  type="button"
                  className="c03-view-product"
                  onClick={() => navigate(`/product/${product.id}`)}
                >
                  View product
                </button>
              </article>
            ))}
          </div>
        ) : productsLoading ? null : error ? null : (
          <div className="c03-empty-state">
            <h2>No medicines available</h2>
            <p>This pharmacy has no currently sellable medicines.</p>
          </div>
        )}
      </section>
      {favoritesError && <p className="c03-error" role="alert">{favoritesError}</p>}
      {origin && <p className="c04-distance-note">Distance is approximate, straight-line only; it does not determine delivery eligibility.</p>}
      <CustomerBottomNav />
    </motion.div>
  )
}

function CustomerCatalogPage({
  products,
  catalogLoading,
  catalogError,
  onCatalogChange,
  selectedPharmacyId,
  onSelectPharmacy,
  favoriteIds,
  onToggleFavorite,
  favoritesError,
  onSelectCategory,
}: {
  products: Product[]
  catalogLoading: boolean
  catalogError: string
  onCatalogChange: () => void
  selectedPharmacyId: string
  onSelectPharmacy: (value: string) => void
  favoriteIds: number[]
  onToggleFavorite: (productId: number) => Promise<boolean>
  favoritesError: string
  onSelectCategory: (value: string) => void
}) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''
  const selectedCategory = searchParams.get('category') ?? ''
  const prescriptionFilter = searchParams.get('type') ?? 'all'
  const sortBy = searchParams.get('sort') ?? 'relevance'
  const pharmacyFilter = searchParams.get('pharmacyId') || selectedPharmacyId
  const normalizedQuery = query.trim().toLowerCase()
  const filteredProducts = products.filter((product) => {
    const searchText = [
      product.name,
      product.brandName,
      product.genericName,
      product.strength,
      product.dosageForm,
      product.pack,
      product.category,
      product.pharmacyName,
      product.manufacturer,
    ].filter(Boolean).join(' ').toLowerCase()
    const matchesText = !normalizedQuery || searchText.includes(normalizedQuery)
    const matchesCategory = !selectedCategory || product.category === selectedCategory
    const matchesPharmacy = !pharmacyFilter || product.pharmacyId === Number(pharmacyFilter)
    const matchesType = prescriptionFilter === 'all' ||
      (prescriptionFilter === 'rx' && product.prescriptionRequired === true) ||
      (prescriptionFilter === 'otc' && product.prescriptionRequired === false)
    return matchesText && matchesCategory && matchesPharmacy && matchesType
  }).sort((left, right) => {
    if (sortBy === 'price-low') return left.price - right.price || left.name.localeCompare(right.name)
    if (sortBy === 'price-high') return right.price - left.price || left.name.localeCompare(right.name)
    if (sortBy === 'name') return left.name.localeCompare(right.name)
    if (!normalizedQuery) return left.name.localeCompare(right.name)
    const score = (product: Product) => {
      const fields = [product.name, product.brandName, product.genericName, product.strength, product.dosageForm]
      return Math.min(...fields.map((field, index) => {
        const position = field?.toLowerCase().indexOf(normalizedQuery) ?? -1
        return position < 0 ? Number.POSITIVE_INFINITY : index * 100 + position
      }))
    }
    return score(left) - score(right) || left.name.localeCompare(right.name)
  })

  const updateSearchQuery = (value: string) => {
    const next = new URLSearchParams(searchParams.toString())
    if (value) next.set('q', value)
    else next.delete('q')
    setSearchParams(next, { replace: true })
  }
  const openFilters = () => {
    const suffix = searchParams.size ? `?${searchParams.toString()}` : ''
    navigate(`/catalog/filters${suffix}`)
  }

  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="screen customer-screen c03-catalog-screen">
      <header className="c03-catalog-header">
        <small>CUSTOMER</small>
        <h1>Explore medicines</h1>
        <p>Compare exact products and browse available stock</p>
        <div className="c03-search-field">
          <Search className="icon" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search by name, ingredient or strength"
            placeholder="Search by name, ingredient or strength"
            value={query}
            onChange={(event) => updateSearchQuery(event.target.value)}
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => updateSearchQuery('')}>
              <X className="icon" />
            </button>
          )}
          <button type="button" aria-label="Open medicine filters and sorting" onClick={openFilters}>
            <SlidersHorizontal className="icon" />
          </button>
        </div>
      </header>

      {catalogError && (
        <div className="c03-error" role="alert">
          <p>{catalogError}</p>
          <button type="button" onClick={onCatalogChange} disabled={catalogLoading}>Retry</button>
        </div>
      )}
      {favoritesError && <p className="owner-form-error" role="alert">{favoritesError}</p>}
      {catalogLoading && <p className="c03-loading" role="status">Refreshing available medicines…</p>}

      <div className="c03-results-bar">
        <p aria-live="polite">
          {filteredProducts.length} {filteredProducts.length === 1 ? 'listing' : 'listings'}
          {pharmacyFilter ? ' at this pharmacy' : ''}
        </p>
        {Boolean(selectedCategory || pharmacyFilter || sortBy !== 'relevance') && (
          <button type="button" className="c03-filter-summary" onClick={openFilters}>Filter &amp; sort</button>
        )}
      </div>

      {filteredProducts.length > 0 ? (
        <div className="c03-product-grid">
          {filteredProducts.map((product) => (
            <article key={product.id} className="c03-product-card">
              <div className="c03-product-image">
                <img src={product.image} alt={product.name} loading="lazy" />
                <button
                  type="button"
                  className={favoriteIds.includes(product.id) ? 'wish-button selected' : 'wish-button'}
                  aria-label={favoriteIds.includes(product.id) ? `Remove ${product.name} from favorites` : `Add ${product.name} to favorites`}
                  onClick={() => void onToggleFavorite(product.id)}
                >
                  <Heart className="icon" />
                </button>
              </div>
              <h2>{product.name}</h2>
              <p>{product.pack || product.category}</p>
              {product.prescriptionRequired && <span className="c03-rx-label">Prescription required</span>}
              <div className="c03-product-price">
                <strong>₹{product.price.toLocaleString('en-IN')}</strong>
                <span>In stock</span>
              </div>
              <button type="button" className="c03-view-product" onClick={() => navigate(`/product/${product.id}`)}>
                View product
              </button>
              <button type="button" className="c03-compare-product" onClick={() => navigate(`/compare/${product.id}`)}>
                Compare exact product
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="c03-empty-state" role={catalogLoading ? 'status' : undefined}>
          <h2>{catalogLoading ? 'Loading medicines…' : products.length ? 'No medicines match these filters' : 'No eligible medicines available'}</h2>
          <p>{catalogLoading
            ? 'The current public catalog is being refreshed.'
            : products.length
              ? 'No currently sellable listings match your search and selected filters. Adjust them or clear the filters to see more medicines.'
              : 'Available listings will appear here when approved pharmacies have sellable stock.'}</p>
          {Boolean(selectedCategory || pharmacyFilter || prescriptionFilter !== 'all' || sortBy !== 'relevance') && (
            <button
              type="button"
              onClick={() => {
                const next = new URLSearchParams()
                if (query) next.set('q', query)
                setSearchParams(next, { replace: true })
                onSelectPharmacy('')
                onSelectCategory('All medicines')
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      <CustomerBottomNav />
    </motion.div>
  )
}

function CustomerCatalogFiltersPage({
  categories,
  products,
  pharmacies,
  catalogLoading,
  catalogError,
  onCatalogChange,
  selectedPharmacyId,
  onSelectPharmacy,
  onSelectCategory,
}: {
  categories: Array<{ name: string; icon: string }>
  products: Product[]
  pharmacies: PharmacyChoice[]
  catalogLoading: boolean
  catalogError: string
  onCatalogChange: () => void
  selectedPharmacyId: string
  onSelectPharmacy: (value: string) => void
  onSelectCategory: (value: string) => void
}) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''
  const [category, setCategory] = useState(searchParams.get('category') ?? '')
  const [pharmacyId, setPharmacyId] = useState(searchParams.get('pharmacyId') || selectedPharmacyId)
  const medicineType = searchParams.get('type') ?? 'all'
  const initialSort = searchParams.get('sort')
  const [sortBy, setSortBy] = useState(
    initialSort === 'price-low' || initialSort === 'price-high' || initialSort === 'name'
      ? initialSort
      : 'relevance',
  )
  const categoryNames = Array.from(new Set([
    ...categories.map((item) => item.name),
    ...products.map((product) => product.category),
    category,
  ].filter(Boolean))).sort((left, right) => left.localeCompare(right))
  const sortOptions: Array<{ value: string; title: string; description: string; Icon: LucideIcon }> = [
    { value: 'relevance', title: 'Relevance', description: 'Best match for your text search', Icon: Search },
    { value: 'price-low', title: 'Price: low to high', description: 'Compare available listings', Icon: ShoppingBag },
    { value: 'price-high', title: 'Price: high to low', description: 'Highest price first', Icon: ShoppingBag },
    { value: 'name', title: 'Name: A to Z', description: 'Alphabetical order', Icon: Search },
  ]

  const applyFilters = () => {
    const next = new URLSearchParams()
    if (query) next.set('q', query)
    if (category) next.set('category', category)
    if (pharmacyId) next.set('pharmacyId', pharmacyId)
    if (medicineType === 'rx' || medicineType === 'otc') next.set('type', medicineType)
    if (sortBy !== 'relevance') next.set('sort', sortBy)
    onSelectPharmacy(pharmacyId)
    onSelectCategory(category || 'All medicines')
    navigate(`/catalog${next.size ? `?${next.toString()}` : ''}`)
  }

  const clearFilters = () => {
    onSelectPharmacy('')
    onSelectCategory('All medicines')
    navigate(`/catalog${query ? `?${new URLSearchParams({ q: query }).toString()}` : ''}`)
  }

  const backToCatalog = () => {
    navigate(`/catalog${searchParams.size ? `?${searchParams.toString()}` : ''}`)
  }

  const approvedPharmacies = [...pharmacies].sort((left, right) => left.name.localeCompare(right.name))

  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="screen customer-screen c05-filter-screen">
      <header className="c05-filter-title-row">
        <button type="button" className="c05-back-button" onClick={backToCatalog} aria-label="Back to medicines">
          <ArrowLeft className="icon" />
        </button>
        <div className="c05-filter-header">
          <small>CUSTOMER</small>
          <h1>Filter &amp; sort</h1>
          <p>Refine your catalog view</p>
        </div>
      </header>

      <section className="c05-filter-section" aria-labelledby="c05-categories-title">
        <h2 id="c05-categories-title">Categories</h2>
        <div className="c05-category-options" role="group" aria-label="Medicine category">
          <button type="button" className={!category ? 'active' : ''} aria-pressed={!category} onClick={() => setCategory('')}>
            All categories
          </button>
          {categoryNames.map((name) => (
            <button
              key={name}
              type="button"
              className={category === name ? 'active' : ''}
              aria-pressed={category === name}
              onClick={() => setCategory(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </section>

      <section className="c05-filter-section" aria-labelledby="c05-pharmacy-title">
        <h2 id="c05-pharmacy-title">Pharmacy</h2>
        <div className="c05-radio-options" role="radiogroup" aria-label="Approved pharmacy">
          <button
            type="button"
            role="radio"
            aria-checked={!pharmacyId}
            className={`c05-option-card ${!pharmacyId ? 'selected' : ''}`}
            onClick={() => setPharmacyId('')}
          >
            <span className="c05-option-icon"><Store className="icon" aria-hidden="true" /></span>
            <span className="c05-option-copy"><strong>All approved pharmacies</strong><small>Browse across the marketplace</small></span>
            <span className="c05-radio-indicator" aria-hidden="true" />
          </button>
          {approvedPharmacies.map((pharmacy) => (
            <button
              key={pharmacy.id}
              type="button"
              role="radio"
              aria-checked={pharmacyId === String(pharmacy.id)}
              className={`c05-option-card ${pharmacyId === String(pharmacy.id) ? 'selected' : ''}`}
              onClick={() => setPharmacyId(String(pharmacy.id))}
            >
              <span className="c05-option-icon"><Store className="icon" aria-hidden="true" /></span>
              <span className="c05-option-copy">
                <strong>{pharmacy.name}</strong>
                <small>{[pharmacy.city, pharmacy.state].filter(Boolean).join(', ') || 'Approved pharmacy'}</small>
              </span>
              <span className="c05-radio-indicator" aria-hidden="true" />
            </button>
          ))}
          {catalogError && (
            <div className="c05-pharmacy-error" role="alert">
              <span>{catalogError}</span>
              <button type="button" onClick={onCatalogChange} disabled={catalogLoading}>Retry</button>
            </div>
          )}
          {catalogLoading && !approvedPharmacies.length && (
            <p className="c05-empty-pharmacies" role="status">Loading approved pharmacies…</p>
          )}
          {!catalogLoading && !catalogError && !approvedPharmacies.length && (
            <p className="c05-empty-pharmacies">No approved pharmacies are available yet.</p>
          )}
        </div>
      </section>

      <section className="c05-filter-section" aria-labelledby="c05-sort-title">
        <h2 id="c05-sort-title">Sort by</h2>
        <div className="c05-radio-options" role="radiogroup" aria-label="Sort medicine listings">
          {sortOptions.map(({ value, title, description, Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={sortBy === value}
              className={`c05-option-card ${sortBy === value ? 'selected' : ''}`}
              onClick={() => setSortBy(value)}
            >
              <span className="c05-option-icon"><Icon className="icon" aria-hidden="true" /></span>
              <span className="c05-option-copy"><strong>{title}</strong><small>{description}</small></span>
              <span className="c05-radio-indicator" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      <footer className="c05-filter-actions">
        <button type="button" className="c05-clear-button" onClick={clearFilters}>Clear filters</button>
        <button type="button" className="c05-apply-button" onClick={applyFilters}>Apply filters</button>
      </footer>
    </motion.div>
  )
}

function CustomerBottomNav() {
  const navigate = useNavigate()
  const location = useLocation()
  const isAccountHub = location.pathname === '/profile'
  const navIcons = [Home, Search, ClipboardList, MessageCircle, User]
  const navPaths = ['/', '/catalog', '/orders', '/medicine-enquiries', '/profile']

  return createPortal(
    <nav className={isAccountHub ? 'bottom-nav c26-bottom-nav' : 'bottom-nav'} aria-label="Customer navigation">
      {customerTabs.map((tab, index) => {
        const Icon = navIcons[index]
        const active = tab === 'Home'
          ? location.pathname === '/' && location.search === ''
          : tab === 'Explore'
            ? location.pathname === '/pharmacies' || location.pathname.startsWith('/pharmacies/') ||
              location.pathname === '/catalog' || location.pathname === '/catalog/filters' ||
              (location.pathname === '/' && new URLSearchParams(location.search).get('focus') === 'search')
            : tab === 'Orders'
              ? location.pathname === '/orders' || location.pathname.startsWith('/orders/')
              : tab === 'Enquiries'
                ? location.pathname.startsWith('/medicine-enquiries')
                : tab === 'Account'
                  ? location.pathname === '/profile' || location.pathname.startsWith('/profile/') || location.pathname === '/favorites'
                  : false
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
}: {
  session: AccountSession
  locale: CustomerLocale
}) {
  const navigate = useNavigate()
  const [enquiries, setEnquiries] = useState<MedicineEnquirySummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'open' | 'answered'>('all')
  const text = (key: Parameters<typeof customerText>[1]) => customerText(locale, key)

  const loadEnquiries = useCallback(async () => {
    try {
      const response = await authenticatedApiFetch('/api/me/medicine-enquiries', session.token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load your medicine enquiries.')
      if (!Array.isArray(result)) throw new Error('The medicine enquiry list response was not valid.')
      setEnquiries(result as MedicineEnquirySummary[])
      setError('')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load your medicine enquiries.')
    } finally {
      setLoading(false)
    }
  }, [session.token])

  useEffect(() => {
    void loadEnquiries()
  }, [loadEnquiries])

  const filters = [
    { key: 'all', label: text('enquiry.filterAll'), count: enquiries.length },
    { key: 'open', label: text('enquiry.filterOpen'), count: enquiries.filter((item) => item.status === 'open').length },
    { key: 'answered', label: text('enquiry.filterAnswered'), count: enquiries.filter((item) => item.status === 'answered').length },
  ] as const
  const visibleEnquiries = filter === 'all'
    ? enquiries
    : enquiries.filter((item) => item.status === filter)

  const formatUpdatedDate = (value: string) => {
    const date = new Date(value)
    if (!Number.isFinite(date.getTime())) return 'Date unavailable'
    return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(date)
  }

  const refresh = () => {
    setLoading(true)
    void loadEnquiries()
  }

  return (
    <motion.main initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="screen customer-page-screen customer-enquiries-screen c21-enquiries-screen">
      <header className="c21-enquiries-header">
        <p className="eyebrow">CUSTOMER</p>
        <h1>{text('enquiry.title')}</h1>
        <p>{text('enquiry.privateDescription')}</p>
      </header>
      <button type="button" className="c21-new-enquiry-button" onClick={() => navigate('/medicine-enquiries/new')}>
        <Plus className="icon" aria-hidden="true" />
        {text('enquiry.new')}
      </button>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      <div className="c21-enquiry-filters" role="group" aria-label="Filter enquiries by reply state">
        {filters.map(({ key, label, count }) => (
          <button
            type="button"
            key={key}
            className={filter === key ? 'active' : ''}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}<span>{count}</span>
          </button>
        ))}
        <button type="button" className="c21-enquiry-refresh" onClick={refresh} disabled={loading} aria-label={text('enquiry.refresh')}>
          <RefreshCw className="icon" />
        </button>
      </div>
      {loading ? (
        <p className="medicine-enquiry-hint" role="status">Loading enquiries…</p>
      ) : error && !enquiries.length ? (
        <p className="medicine-enquiry-hint" role="status">Use refresh to try loading your enquiries again.</p>
      ) : visibleEnquiries.length ? (
        <div className="c21-enquiry-list">
          {visibleEnquiries.map((item) => (
            <article className="c21-enquiry-card" key={item.id}>
              <header>
                <div>
                  <h2>{item.question?.trim() || text('enquiry.title')}</h2>
                  <p>{item.pharmacyName} · {formatUpdatedDate(item.updatedAt)}</p>
                </div>
                <span className={`medicine-enquiry-status ${item.status}`}>
                  {text(item.status === 'answered' ? 'enquiry.answered' : 'enquiry.open')}
                </span>
              </header>
              <p className="c21-enquiry-preview">{item.lastMessage || item.question || ''}</p>
              <button
                type="button"
                className={item.status === 'answered' ? 'c21-open-conversation answered' : 'c21-open-conversation'}
                onClick={() => navigate(`/medicine-enquiries/${item.id}`)}
              >
                {text(item.status === 'answered' ? 'enquiry.openConversation' : 'enquiry.view')}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <section className="c21-enquiry-empty">
          <span className="medicine-enquiry-list-icon"><MessageCircle className="icon" aria-hidden="true" /></span>
          <h2>{enquiries.length ? text('enquiry.emptyFilter') : text('enquiry.noHistory')}</h2>
          {!enquiries.length && (
            <button type="button" className="c19-return-action" onClick={() => navigate('/medicine-enquiries/new')}>
              {text('enquiry.new')}
            </button>
          )}
        </section>
      )}
      <aside className="medicine-enquiry-disclaimer c21-enquiry-disclaimer">
        <ShieldCheck className="icon" aria-hidden="true" />
        <p>{text('enquiry.disclaimer')}</p>
      </aside>
      <CustomerBottomNav />
    </motion.main>
  )
}

function CustomerMedicineEnquiryCreatePage({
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
  const navigate = useNavigate()
  const cameraInput = useRef<HTMLInputElement>(null)
  const galleryInput = useRef<HTMLInputElement>(null)
  const [searchParams] = useSearchParams()
  const requestedPharmacyId = searchParams.get('pharmacyId') ?? ''
  const [fetchedPharmacies, setFetchedPharmacies] = useState<PharmacyChoice[] | null>(null)
  const pharmacies = fetchedPharmacies
    ? Array.from(new Map([...initialPharmacies, ...fetchedPharmacies].map((pharmacy) => [pharmacy.id, pharmacy])).values())
    : initialPharmacies
  const [pharmacyOverride, setPharmacyOverride] = useState('')
  const pharmacyId = pharmacyOverride || requestedPharmacyId || selectedPharmacyId
  const [subject, setSubject] = useState('')
  const [question, setQuestion] = useState('')
  const [selectedImage, setSelectedImage] = useState<{ file: File; preview: string } | null>(null)
  const [uploadCapability, setUploadCapability] = useState<{
    scannerEnabled: boolean
    encryptionConfigured: boolean
    medicineEnquiryImageUploadAvailable: boolean
  } | null>(null)
  const [capabilityError, setCapabilityError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const text = (key: Parameters<typeof customerText>[1]) => customerText(locale, key)

  const selectedImagePreview = selectedImage?.preview
  useEffect(() => () => {
    if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview)
  }, [selectedImagePreview])

  useEffect(() => {
    const hasRequestedPharmacy = initialPharmacies.some((pharmacy) => String(pharmacy.id) === requestedPharmacyId)
    if (!initialPharmacies.length || (requestedPharmacyId && !hasRequestedPharmacy)) {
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
  }, [initialPharmacies, requestedPharmacyId])

  useEffect(() => {
    let cancelled = false
    void authenticatedApiFetch('/api/me/prescriptions/capability', session.token)
      .then(async (response) => {
        const result = await response.json() as {
          scannerEnabled?: boolean
          encryptionConfigured?: boolean
          medicineEnquiryImageUploadAvailable?: boolean
          error?: string
        }
        if (!response.ok) throw new Error(result.error || 'Could not check secure image availability.')
        if (typeof result.medicineEnquiryImageUploadAvailable !== 'boolean') {
          throw new Error('Could not verify secure image availability.')
        }
        if (!cancelled) {
          setUploadCapability({
            scannerEnabled: result.scannerEnabled === true,
            encryptionConfigured: result.encryptionConfigured === true,
            medicineEnquiryImageUploadAvailable: result.medicineEnquiryImageUploadAvailable,
          })
          setCapabilityError('')
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setCapabilityError(requestError instanceof Error
            ? requestError.message
            : 'Could not check secure image availability.')
        }
      })
    return () => { cancelled = true }
  }, [session.token])

  const submitEnquiry = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedSubject = subject.trim()
    const trimmedQuestion = question.trim()
    const message = [
      trimmedSubject ? `Subject: ${trimmedSubject}` : '',
      trimmedQuestion,
    ].filter(Boolean).join('\n\n')
    if (!trimmedQuestion) {
      setError(text('enquiry.questionRequired'))
      return
    }
    if (message.length > 2000) {
      setError(text('enquiry.messageTooLong'))
      return
    }
    if (selectedImage && selectedImage.file.size > 5 * 1024 * 1024) {
      setError('Enquiry images must be 5 MB or smaller.')
      return
    }
    if (selectedImage && uploadCapability?.medicineEnquiryImageUploadAvailable !== true) {
      setError(text('enquiry.imageUnavailable'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const form = new FormData()
      form.set('pharmacyId', pharmacyId)
      form.set('message', message)
      if (selectedImage) form.set('file', selectedImage.file)
      const response = await authenticatedApiFetch('/api/me/medicine-enquiries', session.token, {
        method: 'POST',
        body: form,
      })
      const result = await response.json() as { id?: number; error?: string }
      if (!response.ok || !result.id) throw new Error(result.error || 'Could not send your enquiry.')
      setSubject('')
      setQuestion('')
      setSelectedImage(null)
      if (cameraInput.current) cameraInput.current.value = ''
      if (galleryInput.current) galleryInput.current.value = ''
      navigate(`/medicine-enquiries/${result.id}`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not send your enquiry.')
    } finally {
      setBusy(false)
    }
  }

  const attachmentUnavailableMessage = capabilityError
    ? `${text('enquiry.imageUnavailable')}: ${capabilityError}`
    : !uploadCapability
      ? text('enquiry.checkingImageAvailability')
      : !uploadCapability.scannerEnabled
        ? text('enquiry.imageUnavailableScanner')
        : !uploadCapability.encryptionConfigured
          ? text('enquiry.imageUnavailableEncryption')
          : text('enquiry.imageUnavailableStorage')
  const canAttachImage = uploadCapability?.medicineEnquiryImageUploadAvailable === true

  return (
    <motion.main initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="screen customer-screen c22-new-enquiry-screen">
      <header className="c22-new-enquiry-header">
        <BackButton fallback="/medicine-enquiries" />
        <div>
          <p className="eyebrow">CUSTOMER</p>
          <h1>{text('enquiry.start')}</h1>
        </div>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      <form className="c22-enquiry-form" onSubmit={submitEnquiry} aria-busy={busy}>
        <label className="c22-enquiry-field">
          {text('enquiry.selectApprovedPharmacy')}
          <select required value={pharmacyId} onChange={(event) => setPharmacyOverride(event.target.value)}>
            <option value="">{text('enquiry.selectPharmacy')}</option>
            {pharmacies.map((pharmacy) => (
              <option key={pharmacy.id} value={pharmacy.id}>
                {pharmacy.name}{pharmacy.city ? ` · ${pharmacy.city}` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="c22-enquiry-field">
          {text('enquiry.subject')}
          <input
            type="text"
            maxLength={120}
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder={text('enquiry.subjectPlaceholder')}
          />
        </label>
        <label className="c22-enquiry-field">
          {text('enquiry.question')}
          <textarea
            required
            minLength={1}
            maxLength={2000}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder={text('enquiry.questionPlaceholder')}
          />
        </label>
        {canAttachImage ? (
          <>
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
            <div className="c22-attachment-enabled">
              <ImagePlus className="icon" aria-hidden="true" />
              <strong>{text('enquiry.attachImage')}</strong>
              <small>{text('enquiry.imageGuidance')}</small>
              <div className="medicine-enquiry-image-actions">
                <button type="button" className="medicine-enquiry-secondary-button" onClick={() => cameraInput.current?.click()}><Camera className="icon" />{text('enquiry.camera')}</button>
                <button type="button" className="medicine-enquiry-secondary-button" onClick={() => galleryInput.current?.click()}><ImagePlus className="icon" />{text('enquiry.gallery')}</button>
              </div>
            </div>
            {selectedImage && (
              <div className="medicine-enquiry-local-preview">
                <img src={selectedImage.preview} alt={text('enquiry.imagePreview')} />
                <div><strong>{selectedImage.file.name}</strong><small>{(selectedImage.file.size / 1024).toFixed(0)} KB</small></div>
                <button type="button" aria-label="Remove selected image" onClick={() => setSelectedImage(null)}><X className="icon" /></button>
              </div>
            )}
          </>
        ) : (
          <div className="c22-attachment-disabled" aria-disabled="true">
            <ImagePlus className="icon" aria-hidden="true" />
            <strong>{text('enquiry.attachImage')}</strong>
            <small>{attachmentUnavailableMessage}</small>
          </div>
        )}
        {pharmacies.length === 0 && <p className="medicine-enquiry-hint">{text('enquiry.noPharmacies')}</p>}
        <aside className="c22-enquiry-warning">
          <BadgeAlert className="icon" aria-hidden="true" />
          <p>{text('enquiry.sensitiveDataWarning')}</p>
        </aside>
        <div className="c22-send-area">
          <button type="submit" className="accept-action c22-send-action" disabled={busy || pharmacies.length === 0}>
            <Send className="icon" />{busy ? text('enquiry.sending') : text('enquiry.sendText')}
          </button>
        </div>
      </form>
    </motion.main>
  )
}

function CustomerMedicineEnquiryThreadPage({
  session,
  locale,
}: {
  session: AccountSession
  locale: CustomerLocale
}) {
  const navigate = useNavigate()
  const { id } = useParams()
  const enquiryId = Number(id)
  const [enquiry, setEnquiry] = useState<MedicineEnquiry | null>(null)
  const [reply, setReply] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const text = (key: Parameters<typeof customerText>[1]) => customerText(locale, key)

  const loadThread = useCallback(async () => {
    if (!Number.isSafeInteger(enquiryId) || enquiryId < 1) {
      setEnquiry(null)
      setError('Invalid enquiry ID.')
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const response = await authenticatedApiFetch(`/api/me/medicine-enquiries/${enquiryId}`, session.token)
      const result = await response.json() as MedicineEnquiry & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not open this enquiry.')
      if (!Array.isArray(result.messages)) throw new Error('The enquiry thread response was not valid.')
      setEnquiry(result)
      setError('')
    } catch (requestError) {
      setEnquiry(null)
      setError(requestError instanceof Error ? requestError.message : 'Could not open this enquiry.')
    } finally {
      setLoading(false)
    }
  }, [enquiryId, session.token])

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void loadThread()
  }, [loadThread])

  const submitReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!enquiry || busy) return
    setBusy(true)
    setError('')
    try {
      const response = await authenticatedApiFetch(`/api/me/medicine-enquiries/${enquiry.id}/messages`, session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: reply.trim() }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not send your reply.')
      setReply('')
      await loadThread()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not send your reply.')
    } finally {
      setBusy(false)
    }
  }

  const firstCustomerMessage = enquiry?.messages.find((message) => message.senderRole === 'customer')
  const subjectMatch = firstCustomerMessage?.body.match(/^Subject: ([^\r\n]+)\r?\n\r?\n/)
  const conversationMessages = enquiry
    ? enquiry.messages.map((message) => message.id === firstCustomerMessage?.id && subjectMatch
      ? { ...message, body: message.body.slice(subjectMatch[0].length) }
      : message)
    : []

  return (
    <motion.main
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="screen customer-screen c23-enquiry-thread-screen"
      aria-busy={loading || busy}
    >
      <header className="c23-thread-header">
        <button type="button" className="page-back-button" onClick={() => navigate('/medicine-enquiries')} aria-label={text('enquiry.title')}>
          <ArrowLeft className="icon" aria-hidden="true" />
        </button>
        <div>
          <p className="eyebrow">CUSTOMER</p>
          <h1>{subjectMatch?.[1] || text('enquiry.conversation')}</h1>
        </div>
        <button
          type="button"
          className="c23-refresh-button"
          onClick={() => void loadThread()}
          disabled={loading}
          aria-label={text('enquiry.refresh')}
          title={text('enquiry.refresh')}
        >
          <RefreshCw className="icon" aria-hidden="true" />
        </button>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {loading ? (
        <p className="medicine-enquiry-hint" role="status">Loading conversation…</p>
      ) : enquiry ? (
        <>
          <section className="c23-pharmacy-card" aria-label="Assigned pharmacy">
            <span className="c23-pharmacy-icon"><Store className="icon" aria-hidden="true" /></span>
            <div>
              <strong>{enquiry.pharmacyName}</strong>
              <small>{text(enquiry.pharmacyApprovalStatus === 'approved' ? 'enquiry.approvedPharmacy' : 'enquiry.pharmacyApprovalChanged')}</small>
            </div>
            <span className={`c23-thread-status ${enquiry.status}`}>
              {text(enquiry.status === 'answered' ? 'enquiry.filterAnswered' : 'enquiry.filterOpen')}
            </span>
          </section>
          {conversationMessages.length ? (
            <MedicineEnquiryMessages
              messages={conversationMessages}
              token={session.token}
              endpoint="/api/me/medicine-enquiries/attachments"
              compact
              locale={locale}
            />
          ) : (
            <p className="c23-no-messages" role="status">{text('enquiry.noMessages')}</p>
          )}
          <aside className="c23-thread-notice">
            <ShieldCheck className="icon" aria-hidden="true" />
            <p>{text('enquiry.threadNotice')}</p>
          </aside>
          <form className="c23-message-composer" onSubmit={submitReply}>
            <textarea
              id="customer-enquiry-reply"
              required
              rows={1}
              maxLength={2000}
              value={reply}
              onChange={(event) => setReply(event.target.value)}
              placeholder={text('enquiry.threadReplyPlaceholder')}
              aria-label={text('enquiry.reply')}
            />
            <button type="submit" disabled={busy || !reply.trim()} aria-label={text('enquiry.sendMessage')}>
              <Send className="icon" aria-hidden="true" />
              <span>{busy ? text('enquiry.sending') : text('enquiry.sendMessage')}</span>
            </button>
          </form>
        </>
      ) : null}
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
  compact = false,
  locale = 'en',
}: {
  messages: MedicineEnquiryMessage[]
  token: string
  endpoint: string
  compact?: boolean
  locale?: CustomerLocale
}) {
  return (
    <div className={`medicine-enquiry-messages${compact ? ' compact' : ''}`} aria-live="polite" aria-label={customerText(locale, 'enquiry.conversation')}>
      {messages.map((message, index) => {
        const date = new Date(message.createdAt)
        const isValidDate = !Number.isNaN(date.getTime())
        const dateKey = isValidDate ? `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}` : ''
        const previousDate = index > 0 ? new Date(messages[index - 1].createdAt) : null
        const previousDateKey = previousDate && !Number.isNaN(previousDate.getTime())
          ? `${previousDate.getFullYear()}-${previousDate.getMonth()}-${previousDate.getDate()}`
          : ''
        const showDay = compact && isValidDate && (index === 0 || dateKey !== previousDateKey)
        const timestamp = isValidDate
          ? compact
            ? date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
            : date.toLocaleString(locale)
          : ''
        const dayLabel = showDay
          ? formatEnquiryDayLabel(date, locale)
          : ''

        return (
          <div className="c23-message-entry" key={message.id}>
            {dayLabel && <p className="c23-message-day">{dayLabel}</p>}
            <article className={`medicine-enquiry-message ${message.senderRole === 'customer' ? 'from-customer' : 'from-pharmacy'}`}>
              {!compact && <header><strong>{message.senderName}</strong><time>{timestamp}</time></header>}
              <p>{message.body}</p>
              {compact && timestamp && <time className="c23-message-time">{timestamp}</time>}
              {message.attachments.map((attachment) => (
                <MedicineEnquiryAttachmentImage key={attachment.id} attachment={attachment} token={token} endpoint={endpoint} />
              ))}
            </article>
          </div>
        )
      })}
    </div>
  )
}

function formatEnquiryDayLabel(date: Date, locale: CustomerLocale) {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  const formatDay = (value: Date) => `${value.getFullYear()}-${value.getMonth()}-${value.getDate()}`
  const label = formatDay(date) === formatDay(today)
    ? customerText(locale, 'enquiry.today')
    : formatDay(date) === formatDay(yesterday)
      ? customerText(locale, 'enquiry.yesterday')
      : date.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' })
  const time = date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
  return `${label} · ${time}`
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

function CustomerFavoritesPage({
  favoriteIds,
  favoritesLoading,
  favoritesError,
  onToggleFavorite,
  onRetryFavorites,
}: {
  favoriteIds: number[]
  favoritesLoading: boolean
  favoritesError: string
  onToggleFavorite: (productId: number) => Promise<boolean>
  onRetryFavorites: () => Promise<boolean>
}) {
  const navigate = useNavigate()
  const [listings, setListings] = useState<Array<{ medicineId: number; product: Product | null }>>([])
  const [listingsLoading, setListingsLoading] = useState(true)
  const [listingsError, setListingsError] = useState('')
  const [removingId, setRemovingId] = useState<number | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    const loadListings = async () => {
      if (favoritesLoading) {
        setListingsLoading(true)
        return
      }
      if (!favoriteIds.length) {
        setListings([])
        setListingsError('')
        setListingsLoading(false)
        return
      }
      setListingsLoading(true)
      setListingsError('')
      try {
        const currentListings = await Promise.all(favoriteIds.map(async (medicineId) => {
          const response = await apiFetch(`/api/medicines/${medicineId}`)
          const result = await response.json() as {
            medicine?: Omit<Product, 'image' | 'stock' | 'description'> & {
              availableStock: number
              imageUrl: string | null
              description: string | null
            }
            error?: string
          }
          if (response.status === 404) return { medicineId, product: null }
          if (!response.ok || !result.medicine) {
            throw new Error(result.error || `Could not recheck saved listing ${medicineId}.`)
          }
          const medicine = result.medicine
          return {
            medicineId,
            product: {
              ...medicine,
              stock: medicine.availableStock,
              image: productImageSource(medicine.imageUrl),
              description: medicine.description ?? '',
            },
          }
        }))
        if (!cancelled) setListings(currentListings)
      } catch (requestError) {
        if (!cancelled) {
          setListingsError(requestError instanceof Error ? requestError.message : 'Could not refresh your saved listings.')
        }
      } finally {
        if (!cancelled) setListingsLoading(false)
      }
    }
    // Recheck each saved ID against the current approved pharmacy listing.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadListings()
    return () => { cancelled = true }
  }, [favoriteIds, favoritesLoading, retryCount])

  const removeFavorite = async (medicineId: number) => {
    setRemovingId(medicineId)
    try {
      await onToggleFavorite(medicineId)
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <motion.main className="screen customer-page-screen c08-favorites-screen" aria-busy={favoritesLoading || listingsLoading} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="customer-page-header c08-favorites-header">
        <BackButton fallback="/" />
        <p className="eyebrow">CUSTOMER</p>
        <h1>Your favorites</h1>
        <p>Your saved listings</p>
      </header>
      <p className="c08-account-note">Saved medicines stay with your customer account.</p>

      {favoritesError && (
        <div className="c08-error-state" role="alert">
          <p>{favoritesError}</p>
          <button type="button" onClick={() => void onRetryFavorites()} disabled={favoritesLoading}>Retry</button>
        </div>
      )}
      {listingsError && (
        <div className="c08-error-state" role="alert">
          <p>{listingsError}</p>
          <button type="button" onClick={() => setRetryCount((count) => count + 1)} disabled={listingsLoading}>Retry</button>
        </div>
      )}
      {favoritesLoading || listingsLoading ? (
        <p className="c08-loading-state" role="status">Refreshing your saved listings…</p>
      ) : !favoritesError && !listingsError && listings.length ? (
        <div className="c08-favorite-list">
          {listings.map(({ medicineId, product }) => (
            <article className="c08-favorite-row" key={medicineId}>
              {product ? (
                <button type="button" className="c08-listing-open" onClick={() => navigate(`/product/${product.id}`)}>
                  <img src={product.image} alt="" />
                  <span className="c08-listing-copy">
                    <strong>{product.name}</strong>
                    <small>{product.pharmacyName} · {product.pack}</small>
                    {!product.available && (
                      <small className="c08-unavailable-note" role="status">
                        {product.availabilityReason === 'inactive' ? 'Listing inactive' : 'Currently unavailable'}
                      </small>
                    )}
                  </span>
                  <strong className="c08-listing-price">₹{product.price.toLocaleString('en-IN')}</strong>
                </button>
              ) : (
                <div className="c08-unavailable-listing" aria-disabled="true">
                  <span className="c08-unavailable-icon"><Pill className="icon" /></span>
                  <span className="c08-listing-copy">
                    <strong>Saved listing unavailable</strong>
                    <small>It is no longer listed by an approved pharmacy.</small>
                  </span>
                </div>
              )}
              <button
                type="button"
                className="c08-remove-favorite"
                aria-label={`Remove ${product?.name ?? 'unavailable saved listing'} from favorites`}
                disabled={removingId !== null}
                onClick={() => void removeFavorite(medicineId)}
              >
                <Heart className="icon" fill="currentColor" />
              </button>
            </article>
          ))}
        </div>
      ) : !favoritesError && !listingsError ? (
        <div className="c08-empty-state">
          <Heart className="empty-state-icon" />
          <h2>No saved listings yet</h2>
          <p>Save approved medicines and they’ll stay here with your customer account.</p>
        </div>
      ) : null}
      <button type="button" className="c08-explore-button" onClick={() => navigate('/catalog')}>Explore medicines</button>
    </motion.main>
  )
}

function CustomerCartPage({
  cart,
  cartError,
  subtotal,
  updateCartQuantity,
}: {
  cart: CartItem[]
  cartError: string
  subtotal: number
  updateCartQuantity: (id: number, adjustment: number) => void
}) {
  const navigate = useNavigate()
  const pharmacyIds = new Set(cart.map((item) => item.pharmacy_id))
  const mixedPharmacyCart = pharmacyIds.size > 1
  const pharmacyName = mixedPharmacyCart ? 'Multiple pharmacies' : cart[0]?.pharmacyName
  const itemCount = cart.reduce((count, item) => count + item.quantity, 0)

  return (
    <motion.main className="screen customer-page-screen cart-page-screen c10-cart-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="customer-page-header c10-cart-header">
        <div className="c10-cart-title-row">
          <BackButton fallback="/catalog" />
          <span>
            <p className="eyebrow">CUSTOMER</p>
            <h1>Your cart</h1>
            <small>{cart.length ? `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ${pharmacyIds.size} ${pharmacyIds.size === 1 ? 'pharmacy' : 'pharmacies'}` : 'No items yet'}</small>
          </span>
        </div>
      </header>
      {cartError && <p className="owner-form-error" role="alert">{cartError}</p>}
      {cart.length ? (
        <>
          <section className="c10-cart-card" aria-label="Cart items">
            {!mixedPharmacyCart ? (
              <div className="c10-pharmacy-heading">
                <span className="c10-pharmacy-icon"><Store className="icon" /></span>
                <span><strong>{pharmacyName}</strong><small>Items from one approved pharmacy</small></span>
                <span className="c10-approved-badge">Approved</span>
              </div>
            ) : (
              <p className="c10-mixed-cart-warning" role="alert">
                This cart contains more than one pharmacy. Remove items until only one pharmacy remains before checkout.
              </p>
            )}
            <div className="c10-cart-items">
              {cart.map((item) => (
                <article className="c10-cart-item" key={item.id}>
                  <button type="button" className="c10-item-details" onClick={() => navigate(`/product/${item.id}`)}>
                    <img src={item.image} alt="" />
                    <span className="c10-item-copy">
                      <strong>{item.name}</strong>
                      <small>{item.pack || 'Pack details not recorded'} · ₹{item.price.toLocaleString('en-IN')} each</small>
                      {mixedPharmacyCart && <small>{item.pharmacyName}</small>}
                    </span>
                    <strong className="c10-line-total">₹{(item.price * item.quantity).toLocaleString('en-IN')}</strong>
                  </button>
                  <div className="c10-item-actions" role="group" aria-label={`Quantity for ${item.name}`}>
                    <button
                      type="button"
                      className="c10-quantity-button"
                      onClick={() => updateCartQuantity(item.id, -1)}
                      aria-label={`Decrease ${item.name} quantity`}
                      disabled={item.quantity <= 1}
                    >−</button>
                    <span className="c10-quantity-value" aria-live="polite">{item.quantity}</span>
                    <button
                      type="button"
                      className="c10-quantity-button"
                      onClick={() => updateCartQuantity(item.id, 1)}
                      aria-label={`Increase ${item.name} quantity`}
                      disabled={item.quantity >= item.stock}
                    >+</button>
                  </div>
                  <button type="button" className="c10-remove-item" onClick={() => updateCartQuantity(item.id, -item.quantity)} aria-label={`Remove ${item.name} from cart`}>
                    <X className="icon" />
                  </button>
                </article>
              ))}
            </div>
          </section>
          <p className="c10-cart-notice">
            <PackageCheck className="icon" />
            <span>One pharmacy per cart. This cart stays in this browser session and resets on reload. Stock is not reserved; availability is checked again at checkout.</span>
          </p>
          <section className="c10-subtotal-card" aria-label="Cart subtotal">
            <span>Items subtotal</span><strong>₹{subtotal.toLocaleString('en-IN')}</strong>
            <span>Delivery</span><strong>Calculated at checkout</strong>
          </section>
          <button
            type="button"
            className="c10-continue-button"
            onClick={() => navigate('/checkout')}
            disabled={mixedPharmacyCart}
          >
            Continue to checkout
          </button>
        </>
      ) : (
        <div className="empty-state-card checkout-empty c10-empty-cart">
          <ShoppingBag className="empty-state-icon" />
          <h2>Your cart is empty</h2>
          <p>Add medicines from one approved pharmacy to continue.</p>
          <button type="button" className="c10-continue-button" onClick={() => navigate('/catalog')}>Explore medicines</button>
        </div>
      )}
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

function orderStatusLabelForOrder(order: CustomerOrder, status: string) {
  if (order.fulfillmentMethod === 'pickup') {
    if (status === 'preparing') return 'Preparing order'
    if (status === 'ready') return 'Ready for pickup'
    if (status === 'out_for_delivery') return 'Pickup handoff'
    if (status === 'delivered') return 'Collected'
  }
  return orderStatusLabel[status] ?? status
}

function OrderTimeline({ order, pendingPreview = false }: { order: CustomerOrder; pendingPreview?: boolean }) {
  const statuses = pendingPreview && order.fulfillmentMethod === 'pickup'
    ? orderSteps.filter((status) => status !== 'out_for_delivery')
    : orderSteps
  const futureStepLabels: Record<string, string> = order.fulfillmentMethod === 'pickup'
    ? {
      pending: 'Placement time unavailable',
      accepted: 'Awaiting decision',
      preparing: 'Not started',
      ready: 'Awaiting preparation',
      out_for_delivery: 'Awaiting pickup handoff',
      delivered: 'Not collected',
    }
    : {
      pending: 'Placement time unavailable',
      accepted: 'Awaiting decision',
      preparing: 'Not started',
      ready: 'Not dispatched',
      out_for_delivery: 'Awaiting dispatch',
      delivered: 'Not delivered',
    }

  return (
    <div className={`order-timeline${pendingPreview ? ' pending-preview' : ''}`} aria-label="Order status timeline">
      {statuses.map((status) => {
        const event = order.events.find((entry) => entry.status === status)
        const active = order.status === status
        const completed = Boolean(event) && (pendingPreview || !active || order.status === 'delivered')
        return (
          <div
            className={`order-timeline-step ${completed ? 'reached' : ''} ${active ? 'current' : ''}`}
            aria-current={active ? 'step' : undefined}
            key={status}
          >
            <span className="order-timeline-marker">
              {completed
                ? <Check className="icon" />
                : pendingPreview
                  ? <Clock3 className="icon" />
                : active && status === 'out_for_delivery'
                  ? <Truck className="icon" />
                  : active
                    ? <span className="order-timeline-current-dot" />
                    : null}
            </span>
            <div>
              <strong>{pendingPreview && status === 'accepted' ? 'Pharmacy acceptance' : orderStatusLabelForOrder(order, status)}</strong>
              {event && <small>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(event.createdAt))}</small>}
              {event && !pendingPreview && <small>Updated by {event.actorName}</small>}
              {event?.note && !pendingPreview && <small className="order-timeline-note">{event.note}</small>}
              {pendingPreview && !event && <small>{futureStepLabels[status]}</small>}
            </div>
          </div>
        )
      })}
      {['declined', 'cancelled'].includes(order.status) && (
        <div className={`order-timeline-step reached current ${order.status}`} aria-current="step">
          <span className="order-timeline-marker"><X className="icon" /></span>
          <div><strong>{orderStatusLabelForOrder(order, order.status)}</strong>{order.events.at(-1) && <small>{new Date(order.events.at(-1)!.createdAt).toLocaleString('en-IN')}</small>}</div>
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
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const endpoint = isOwner ? '/api/owner/notifications' : '/api/me/notifications'
  const fetcher = isOwner ? ownerApiFetch : authenticatedApiFetch
  const loadNotifications = useCallback(async () => {
    try {
      const response = await fetcher(endpoint, session.token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load notifications.')
      if (!Array.isArray(result.notifications)) throw new Error('The notification response was not valid.')
      setNotifications(result.notifications as OrderNotification[])
      setUnreadCount(Number(result.unreadCount) || 0)
      setError('')
      return true
    } catch (requestError) {
      setError(requestError instanceof Error
        ? `${requestError.message} Showing the last known updates; retrying automatically.`
        : 'Could not refresh notifications. Showing the last known updates; retrying automatically.')
      return false
    } finally {
      setLoading(false)
    }
  }, [endpoint, fetcher, session.token])

  useRetryingPolling(loadNotifications)

  const visibleNotifications = filter === 'unread'
    ? notifications.filter((notification) => !notification.isRead)
    : notifications

  const getNotificationTarget = (notification: OrderNotification) => {
    if (!Number.isSafeInteger(notification.referenceId) || notification.referenceId < 1) return null
    if (notification.referenceType === 'sales_order') {
      return isOwner
        ? `/dashboard/orders/${notification.referenceId}`
        : `/orders/${notification.referenceId}/progress`
    }
    if (isOwner) return null
    if (notification.referenceType === 'medicine_enquiry') return `/medicine-enquiries/${notification.referenceId}`
    if (notification.referenceType === 'medicine') return `/product/${notification.referenceId}`
    return null
  }

  const openNotification = async (notification: OrderNotification) => {
    const target = getNotificationTarget(notification)
    if (!target) {
      setError('This notification does not have a valid destination.')
      return
    }
    setError('')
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
      } catch (requestError) {
        setError(requestError instanceof Error
          ? requestError.message
          : 'Could not update this notification. Check your connection and try again.')
        return
      }
    }
    navigate(target)
  }

  return (
    <main className={`screen customer-page-screen notifications-screen ${isOwner ? 'owner-notifications-screen' : 'c25-notifications-screen'}`}>
      {isOwner ? (
        <header className="customer-page-header">
          <BackButton fallback="/dashboard" />
          <p className="eyebrow">PHARMACY WORKSPACE</p>
          <h1>Notifications</h1>
          <p>{unreadCount ? `${unreadCount} unread order update${unreadCount === 1 ? '' : 's'}.` : 'Order updates appear here after they are committed.'}</p>
        </header>
      ) : (
        <header className="c25-notifications-header">
          <BackButton fallback="/" />
          <div>
            <p className="eyebrow">CUSTOMER</p>
            <h1>Notifications</h1>
          </div>
        </header>
      )}
      {error && <p className="owner-form-error" role="status">{error}</p>}
      {!isOwner && (
        <div className="c25-notification-filters" role="group" aria-label="Notification filter">
          <button
            type="button"
            aria-pressed={filter === 'all'}
            className={filter === 'all' ? 'active' : ''}
            onClick={() => setFilter('all')}
          >
            All
          </button>
          <button
            type="button"
            aria-pressed={filter === 'unread'}
            className={filter === 'unread' ? 'active' : ''}
            onClick={() => setFilter('unread')}
          >
            Unread{unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
        </div>
      )}
      {isOwner ? (
        loading && !notifications.length ? (
          <p className="inventory-note" role="status">Loading notifications…</p>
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
        )
      ) : (
        <>
          <p className="c25-notification-summary">
            {unreadCount
              ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}`
              : 'Order, enquiry and stock updates'}
          </p>
          {loading && !notifications.length ? (
            <p className="inventory-note" role="status">Loading notifications…</p>
          ) : visibleNotifications.length ? (
            <div className="notification-inbox-list c25-notification-inbox-list">
              {visibleNotifications.map((notification) => {
                const NotificationIcon = notification.referenceType === 'sales_order'
                  ? notification.eventStatus === 'out_for_delivery' ? Truck : PackageCheck
                  : notification.referenceType === 'medicine_enquiry'
                    ? MessageCircle
                    : BellRing
                const context = notification.referenceType === 'sales_order'
                  ? `Order${notification.orderNumber ? ` #${notification.orderNumber}` : ' reference unavailable'}${notification.currentStatus
                    ? ` · Current: ${orderStatusLabel[notification.currentStatus] ?? notification.currentStatus.replaceAll('_', ' ')}`
                    : ''}`
                  : notification.referenceType === 'medicine_enquiry'
                    ? `${notification.pharmacyName ?? 'Pharmacy name unavailable'} · Medicine enquiry`
                    : `${notification.medicineName ?? 'Medicine name unavailable'} · ${notification.type === 'stock_available' ? 'Stock available' : 'Refill reminder'}`
                return (
                  <button
                    type="button"
                    className={`notification-card c25-notification-card ${notification.isRead ? 'read' : 'unread'}`}
                    data-event-type={notification.type}
                    data-event-status={notification.eventStatus}
                    key={notification.id}
                    onClick={() => void openNotification(notification)}
                  >
                    <span className="notification-card-icon"><NotificationIcon className="icon" aria-hidden="true" /></span>
                    <span className="notification-card-content">
                      <strong>{notification.title}</strong>
                      <span>{notification.message}</span>
                      <small>{context}</small>
                      <small>{formatNotificationTime(notification.eventTime ?? notification.createdAt)}</small>
                    </span>
                    {notification.isRead
                      ? <ChevronRight className="c25-notification-chevron icon" aria-hidden="true" />
                      : <span className="c25-notification-new">New</span>}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="empty-state-card compact-empty">
              <Bell className="empty-state-icon" />
              <h2>{filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}</h2>
              <p>{filter === 'unread'
                ? 'You are all caught up.'
                : 'Order, enquiry and stock updates will appear here when recorded.'}</p>
            </div>
          )}
          <aside className="c25-push-notice">
            <BellRing className="icon" aria-hidden="true" />
            <p>In-app notifications only. Native push is not configured.</p>
          </aside>
          <CustomerBottomNav />
        </>
      )}
    </main>
  )
}

function CustomerOrderActions({
  order,
  token,
  onUpdated,
  startReturnForm = false,
}: {
  order: CustomerOrder
  token: string
  onUpdated: (order: CustomerOrder) => void
  startReturnForm?: boolean
}) {
  const [cancelReason, setCancelReason] = useState('')
  const [returnReason, setReturnReason] = useState('')
  const [returnQuantities, setReturnQuantities] = useState<Record<number, string>>({})
  const [showCancelForm, setShowCancelForm] = useState(false)
  const [showReturnForm, setShowReturnForm] = useState(startReturnForm)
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
      if (!response.ok) {
        if (
          kind === 'cancel' &&
          response.status === 409 &&
          result.code === 'ORDER_NOT_CANCELLABLE' &&
          typeof result.currentStatus === 'string'
        ) {
          onUpdated({ ...order, status: result.currentStatus })
        }
        throw new Error(result.error || 'Could not save your request.')
      }
      onUpdated(result as CustomerOrder)
      setMessage(kind === 'cancel' ? 'Your order was cancelled.' : 'Your return request was sent to the pharmacy.')
      setCancelReason('')
      setShowCancelForm(false)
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
        <div className="order-request-form">
          {!showCancelForm ? (
            <button type="button" className="c16-cancel-action" onClick={() => setShowCancelForm(true)}>
              Cancel pending order
            </button>
          ) : (
            <form onSubmit={(event) => { event.preventDefault(); void submit('cancel') }}>
              <label>
                Reason for cancellation
                <textarea required minLength={3} maxLength={1000} rows={2} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} />
              </label>
              <div className="order-request-actions">
                <button type="button" className="order-secondary-action" onClick={() => setShowCancelForm(false)}>
                  Keep order
                </button>
                <button type="submit" className="decline-action" disabled={saving || cancelReason.trim().length < 3}>
                  {saving ? 'Cancelling…' : 'Confirm cancellation'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
      {order.status === 'delivered' && order.returnEligible && !activeReturn && (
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
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const loadOrders = useCallback(async () => {
    try {
      const response = await authenticatedApiFetch('/api/customer/orders', session.token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load your orders.')
      if (!Array.isArray(result)) throw new Error('The orders response was not valid.')
      const nextOrders = result as CustomerOrder[]
      setOrders(nextOrders)
      for (const order of nextOrders) {
        localStorage.removeItem(`pharma-plus-delivery-otp-${session.user.id}-${order.id}`)
      }
      setError('')
      return true
    } catch (requestError) {
      setError(requestError instanceof Error
        ? `${requestError.message} Showing the last loaded orders and retrying automatically.`
        : 'Could not refresh orders. Showing the last loaded orders and retrying automatically.')
      return false
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [session.token, session.user.id])

  useRetryingPolling(loadOrders)

  const activeOrders = orders.filter((order) => !['delivered', 'declined', 'cancelled'].includes(order.status))

  const refreshOrders = () => {
    setError('')
    setRefreshing(true)
    void loadOrders()
  }

  const renderOrderCard = (order: CustomerOrder) => {
    const isActive = !['delivered', 'declined', 'cancelled'].includes(order.status)
    const itemCount = order.items.length
    const createdAt = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(order.createdAt))

    return (
      <article className="c15-order-card" key={order.id}>
        <header className="c15-order-header">
          <div>
            <small>ORDER {order.orderNumber}</small>
            <strong>{order.pharmacyName}</strong>
          </div>
          <span className={`order-status-pill ${order.status}`}>
            {order.status === 'pending' ? 'Pending' : orderStatusLabel[order.status] ?? order.status}
          </span>
        </header>
        <p className="c15-order-date">{createdAt}</p>
        {order.status === 'out_for_delivery' && (
          <div className="c15-delivery-update">
            <Truck className="icon" />
            <span>
              <strong>Your order is on the way</strong>
              <small>Delivery code available at handoff</small>
            </span>
          </div>
        )}
        {order.paymentMethod === 'UPI Payment' && order.paymentStatus === 'pending' && (
          <p className="checkout-quote-prompt">
            UPI payment is pending. A QR scan or payment reference is not proof of payment; no payment is marked verified without gateway confirmation.
          </p>
        )}
        <div className="c15-order-summary">
          <span>{itemCount} {itemCount === 1 ? 'item' : 'items'} · {order.paymentMethod}</span>
          <strong>₹{order.total.toLocaleString('en-IN')}</strong>
        </div>
        <button
          type="button"
          className="c15-order-action"
          onClick={() => navigate(`/orders/${order.id}`)}
        >
          {isActive && order.status !== 'pending' ? 'View active order' : 'View details'}
          <ArrowUpRight className="icon" />
        </button>
      </article>
    )
  }

  return (
    <motion.main className="screen customer-page-screen c15-orders-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="c15-orders-header">
        <div>
          <p className="eyebrow">CUSTOMER</p>
          <h1>My orders</h1>
          <p>Keep track of every pharmacy order in one place.</p>
        </div>
        <div className="c15-orders-header-actions">
          <button type="button" className="c15-history-button" onClick={() => navigate('/orders/history')}>
            Order history <ArrowUpRight className="icon" />
          </button>
          <button
            type="button"
            className="c15-refresh-button"
            onClick={refreshOrders}
            disabled={loading || refreshing}
            aria-label="Refresh orders"
            aria-busy={refreshing}
          >
            <RefreshCw className={`icon${refreshing ? ' c15-refreshing' : ''}`} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {loading ? <div className="empty-state-card compact-empty">Loading your active orders…</div> : activeOrders.length ? (
        <div className="customer-orders-list c15-orders-list">
          <h2 className="c15-list-heading">Active orders</h2>
          {activeOrders.map(renderOrderCard)}
        </div>
      ) : error && orders.length === 0 ? (
        <div className="empty-state-card orders-empty-state">
          <span className="empty-state-icon-wrap"><Package className="icon" /></span>
          <h2>Orders temporarily unavailable</h2>
          <p>We could not load your orders. Use Refresh to try again.</p>
        </div>
      ) : (
        <div className="empty-state-card orders-empty-state">
          <span className="empty-state-icon-wrap"><Package className="icon" /></span>
          <h2>{orders.length ? 'No active orders' : 'No orders yet'}</h2>
          <p>{orders.length
            ? 'Previous purchases are available in Order history.'
            : 'Your orders will show here after you place one with a pharmacy.'}</p>
          {!orders.length && <NavLink to="/" className="accept-action">Browse medicines</NavLink>}
        </div>
      )}
      <CustomerBottomNav />
    </motion.main>
  )
}

function CustomerOrderHistoryPage({ session }: { session: AccountSession }) {
  const navigate = useNavigate()
  const [orders, setOrders] = useState<CustomerOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'delivered' | 'cancelled' | 'returned'>('delivered')

  const loadOrders = useCallback(async () => {
    try {
      const response = await authenticatedApiFetch('/api/customer/orders', session.token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load your order history.')
      if (!Array.isArray(result)) throw new Error('The order history response was not valid.')
      setOrders(result as CustomerOrder[])
      setError('')
      return true
    } catch (requestError) {
      setError(requestError instanceof Error
        ? `${requestError.message} Showing the last loaded history; retrying automatically.`
        : 'Could not refresh order history. Showing the last loaded history; retrying automatically.')
      return false
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [session.token])

  useRetryingPolling(loadOrders)

  const hasCompletedReturn = (order: CustomerOrder) => order.returnRequests.some((request) =>
    request.type === 'return' &&
    request.status === 'approved' &&
    request.items.some((item) => item.receivedQuantity > 0),
  )
  const returnedOrders = orders.filter((order) => order.status === 'delivered' && hasCompletedReturn(order))
  const deliveredOrders = orders.filter((order) => order.status === 'delivered' && !hasCompletedReturn(order))
  const cancelledOrders = orders.filter((order) => ['cancelled', 'declined'].includes(order.status))
  const visibleOrders = filter === 'delivered'
    ? deliveredOrders
    : filter === 'cancelled'
      ? cancelledOrders
      : returnedOrders
  const filters = [
    { key: 'delivered', label: 'Delivered', count: deliveredOrders.length },
    { key: 'cancelled', label: 'Cancelled', count: cancelledOrders.length },
    { key: 'returned', label: 'Returned', count: returnedOrders.length },
  ] as const

  const refreshOrders = () => {
    setError('')
    setRefreshing(true)
    void loadOrders()
  }

  const renderHistoryCard = (order: CustomerOrder) => {
    const lastEvent = order.events.at(-1)
    const orderDate = new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
    }).format(new Date(lastEvent?.createdAt ?? order.createdAt))
    const latestReturn = [...order.returnRequests]
      .filter((request) => request.type === 'return')
      .at(-1)
    const latestReturnQuantity = latestReturn?.items.reduce(
      (total, item) => total + item.receivedQuantity,
      0,
    ) ?? 0
    const refundRequest = [...order.returnRequests]
      .filter((request) => ['pending_reconciliation', 'reconciled'].includes(request.refundStatus))
      .at(-1)
    const paymentStatus = order.paymentStatus[0].toUpperCase() + order.paymentStatus.slice(1)

    return (
      <article className="c19-history-card" key={order.id}>
        <header className="c19-history-card-header">
          <div>
            <strong>#{order.orderNumber}</strong>
            <small>{order.pharmacyName} · {orderDate}</small>
          </div>
          <span className={`order-status-pill ${order.status}`}>
            {orderStatusLabel[order.status] ?? order.status}
          </span>
        </header>
        <div className="c19-history-items">
          {order.items.map((item) => (
            <div className="c19-history-item" key={`${order.id}-${item.orderItemId}`}>
              <span>
                <strong>{item.name}</strong>
                <small>{item.quantity} × ₹{item.unitPrice.toLocaleString('en-IN')}</small>
              </span>
              <strong>₹{item.lineTotal.toLocaleString('en-IN')}</strong>
              {order.status === 'delivered' && item.reviewEligible && item.medicineId !== null && (
                <button
                  type="button"
                  className="c19-review-action"
                  onClick={() => navigate(`/product/${item.medicineId}/reviews`)}
                >
                  Write review
                </button>
              )}
            </div>
          ))}
        </div>
        {latestReturn && (
          <p className="c19-return-record">
            Return {latestReturn.status.replace('_', ' ')}
            {latestReturnQuantity > 0 ? ` · ${latestReturnQuantity} item${latestReturnQuantity === 1 ? '' : 's'} received` : ''}
          </p>
        )}
        <div className="c19-history-payment">
          <span>{order.paymentMethod} · Payment {paymentStatus}</span>
          <strong>₹{order.total.toLocaleString('en-IN')}</strong>
        </div>
        {refundRequest && (
          <p className="c19-refund-record">
            Refund ₹{refundRequest.refundAmount.toLocaleString('en-IN')} · {refundRequest.refundStatus.replace('_', ' ')}
          </p>
        )}
        <div className="c19-history-actions">
          <button type="button" className="c19-detail-action" onClick={() => navigate(`/orders/${order.id}`)}>
            Receipt &amp; details
          </button>
          {order.returnEligible && (
            <button type="button" className="c19-return-action" onClick={() => navigate(`/orders/${order.id}/return`)}>
              Request return
            </button>
          )}
        </div>
      </article>
    )
  }

  return (
    <motion.main className="screen customer-page-screen c19-history-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="c19-history-header">
        <BackButton fallback="/orders" />
        <div>
          <p className="eyebrow">CUSTOMER</p>
          <h1>Order history</h1>
          <p>Previous purchases and eligible actions</p>
        </div>
        <button
          type="button"
          className="c15-refresh-button"
          onClick={refreshOrders}
          disabled={loading || refreshing}
          aria-label="Refresh order history"
          aria-busy={refreshing}
        >
          <RefreshCw className={`icon${refreshing ? ' c15-refreshing' : ''}`} />
        </button>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      <div className="order-filter-tabs c15-order-filter-tabs c19-history-filters" role="group" aria-label="Filter order history">
        {filters.map(({ key, label, count }) => (
          <button
            type="button"
            key={key}
            className={filter === key ? 'active' : ''}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            <span>{label}</span>
            <small>{count}</small>
          </button>
        ))}
      </div>
      {loading ? (
        <div className="empty-state-card compact-empty" role="status">Loading your order history…</div>
      ) : visibleOrders.length ? (
        <div className="c19-history-list">
          {visibleOrders.map(renderHistoryCard)}
        </div>
      ) : (
        <div className="empty-state-card orders-empty-state">
          <span className="empty-state-icon-wrap"><Package className="icon" /></span>
          <h2>{orders.length ? `No ${filter} orders` : 'No previous orders'}</h2>
          <p>{orders.length
            ? filter === 'delivered'
              ? 'Delivered orders will appear here after fulfillment.'
              : filter === 'cancelled'
                ? 'Cancelled and pharmacy-declined orders will appear here.'
                : 'Orders with completed return records will appear here.'
            : 'Completed and cancelled purchases will appear here.'}</p>
        </div>
      )}
      <aside className="c19-return-window-note">
        <CalendarDays className="icon" aria-hidden="true" />
        <p>Return eligibility follows the documented 24-hour window after delivery.</p>
      </aside>
    </motion.main>
  )
}

function CustomerReturnRequestPage({ session }: { session: AccountSession }) {
  const navigate = useNavigate()
  const { orderId } = useParams()
  const [order, setOrder] = useState<CustomerOrder | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  const loadOrder = useCallback(async () => {
    try {
      const response = await authenticatedApiFetch(`/api/customer/orders/${orderId}`, session.token)
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not load this order.')
      setOrder(result as CustomerOrder)
      setError('')
      return true
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'Could not load this order.')
      return false
    } finally {
      setLoading(false)
    }
  }, [orderId, session.token])

  useRetryingPolling(loadOrder)
  const activeReturn = order?.returnRequests.some((request) =>
    request.type === 'return' && ['requested', 'approved'].includes(request.status),
  ) ?? false
  const eligibleForReturn = Boolean(order && order.status === 'delivered' && order.returnEligible && !activeReturn)
  const latestReturn = order?.returnRequests.filter((request) => request.type === 'return').at(-1)
  const deliveredEvent = order?.events.filter((event) => event.status === 'delivered').at(-1)
  const deliveryTime = deliveredEvent ? new Date(deliveredEvent.createdAt) : null
  const deliveredDate = deliveryTime && Number.isFinite(deliveryTime.getTime())
    ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(deliveryTime)
    : null

  const submitReturn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!order || order.status !== 'delivered' || !order.returnEligible || activeReturn || saving || !reason) return

    setSaving(true)
    setError('')
    setMessage('')
    const requestReason = details.trim()
      ? `${reason}: ${details.trim()}`
      : reason

    try {
      const response = await authenticatedApiFetch('/api/me/returns', session.token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          reason: requestReason,
          items: order.items.map((item) => ({
            orderItemId: item.orderItemId,
            quantity: item.quantity,
          })),
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        const requestError = result.error || 'Could not submit your return request.'
        if (response.status === 409) await loadOrder()
        setError(requestError)
        return
      }

      setOrder(result as CustomerOrder)
      setMessage('Your return request was sent to the pharmacy for review. This does not confirm a refund.')
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'Could not submit your return request.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <motion.main className="screen customer-page-screen c20-return-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="c19-history-header">
        <BackButton fallback="/orders/history" />
        <div>
          <p className="eyebrow">CUSTOMER</p>
          <h1>Request a return</h1>
          <p>{order ? `Order #${order.orderNumber}` : 'Eligibility is checked against your order'}</p>
        </div>
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {loading ? (
        <div className="empty-state-card compact-empty" role="status">Checking return eligibility…</div>
      ) : order ? (
        <>
          <section className="c20-return-summary" aria-label="Order eligibility">
            <span className="c20-return-summary-icon"><ShoppingBag className="icon" aria-hidden="true" /></span>
            <div>
              <strong>Order #{order.orderNumber}</strong>
              <small>
                {deliveredDate ? `Delivered ${deliveredDate}` : orderStatusLabel[order.status] ?? order.status}
                {' · '}₹{order.total.toLocaleString('en-IN')}
              </small>
            </div>
            <span className={`c20-return-eligibility${eligibleForReturn ? ' eligible' : ''}`}>
              {eligibleForReturn ? 'Eligible' : activeReturn ? 'Requested' : order.status === 'delivered' ? 'Expired' : 'Unavailable'}
            </span>
          </section>
          {eligibleForReturn ? (
            <form className="c20-return-form" onSubmit={(event) => { void submitReturn(event) }}>
              <label className="c20-return-field">
                <span>Reason</span>
                <select required value={reason} onChange={(event) => setReason(event.target.value)}>
                  <option value="">Select a reason</option>
                  <option value="Damaged or defective">Damaged or defective</option>
                  <option value="Incorrect item received">Incorrect item received</option>
                  <option value="Item missing from order">Item missing from order</option>
                  <option value="Expired product">Expired product</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <label className="c20-return-field">
                <span>Additional details</span>
                <textarea
                  maxLength={900}
                  rows={4}
                  placeholder="Describe the issue"
                  value={details}
                  onChange={(event) => setDetails(event.target.value)}
                />
              </label>
              <aside className="c20-return-warning">
                <BadgeAlert className="icon" aria-hidden="true" />
                <p>Returns are subject to eligibility and pharmacy review. Refunds are not automatically reconciled.</p>
              </aside>
              {error && <p className="owner-form-error" role="alert">{error}</p>}
              {message && <p className="c20-return-result" role="status">{message}</p>}
              <div className="c20-return-submit">
                <button type="submit" className="accept-action" disabled={saving || !reason}>
                  {saving ? 'Submitting…' : 'Submit return request'}
                </button>
              </div>
            </form>
          ) : (
            <>
              {activeReturn && latestReturn && (
                <p className="c20-return-result" role="status">
                  Return request {latestReturn.status.replace('_', ' ')}. The pharmacy will review it; no refund is confirmed.
                </p>
              )}
              {order.status === 'delivered' && !activeReturn && (
                <p className="c20-return-unavailable" role="status">
                  Return requests must be submitted within 24 hours after delivery.
                </p>
              )}
              {order.status !== 'delivered' && (
                <p className="c20-return-unavailable" role="status">
                  Return requests are available only for delivered orders.
                </p>
              )}
              {error && <p className="owner-form-error" role="alert">{error}</p>}
              {message && <p className="c20-return-result" role="status">{message}</p>}
              <button
                type="button"
                className="accept-action c20-return-history-action"
                onClick={() => navigate('/orders/history')}
              >
                Back to order history
              </button>
            </>
          )}
        </>
      ) : null}
    </motion.main>
  )
}

function getIdentityDifferences(
  product: ProductComparison['product'],
  listing: NonIdenticalListing,
) {
  const normalize = (value: string | null) => value?.trim().toLocaleLowerCase() ?? ''
  const differences: string[] = []
  const addDifference = (label: string, original: string | null, other: string | null) => {
    if (normalize(original) !== normalize(other)) {
      differences.push(`${label}: ${original || 'Not recorded'} → ${other || 'Not recorded'}`)
    }
  }

  addDifference('Brand', product.brandName, listing.brandName)
  addDifference('Ingredient', product.genericName, listing.genericName)
  addDifference('Strength', product.strength, listing.strength)
  addDifference('Form', product.dosageForm, listing.dosageForm)

  const productPack = product.packQuantity === null || !product.packUnit
    ? product.pack || 'Not recorded'
    : `${product.packQuantity} ${product.packUnit}`
  const listingPack = listing.packQuantity === null || !listing.packUnit
    ? listing.pack || 'Not recorded'
    : `${listing.packQuantity} ${listing.packUnit}`
  if (
    product.packQuantity !== listing.packQuantity ||
    normalize(product.packUnit) !== normalize(listing.packUnit)
  ) {
    differences.push(`Pack: ${productPack} → ${listingPack}`)
  }

  return differences
}

function CustomerProductComparePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const productId = Number(id)
  const [comparison, setComparison] = useState<ProductComparison | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const loadComparison = async () => {
      setLoading(true)
      setError('')
      setComparison(null)
      if (!Number.isSafeInteger(productId) || productId < 1) {
        setError('Choose a valid product to compare.')
        setLoading(false)
        return
      }
      try {
        const response = await apiFetch(`/api/catalog/compare?productKey=${productId}`)
        const result = await response.json() as ProductComparison & { error?: string }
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
  }, [productId])

  const product = comparison?.product

  return (
    <motion.main className="screen customer-page-screen compare-page-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="customer-page-header">
        <BackButton fallback="/catalog" />
        <p className="eyebrow">CUSTOMER</p>
        <h1>Compare exact products</h1>
      </header>
      {loading && <div className="empty-state-card compact-empty" role="status">Finding current pharmacy listings…</div>}
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {product && comparison && (
        <>
          <section className="compare-product-identity" aria-label="Selected product identity">
            <img src={product.imageUrl || '/pharma-plus-icon.png'} alt="" />
            <div>
              <strong>{product.name}</strong>
              <span>Brand: {product.brandName || 'Not recorded'}</span>
              <span>Ingredient: {product.genericName || 'Not recorded'} · Strength: {product.strength || 'Not recorded'}</span>
              <span>Form: {product.dosageForm || 'Not recorded'} · Pack: {product.packQuantity && product.packUnit ? `${product.packQuantity} ${product.packUnit}` : product.pack || 'Not recorded'}</span>
              {product.identityComplete && <span className="compare-identity-badge">Exact identity match</span>}
            </div>
          </section>
          {!product.identityComplete ? (
            <section className="compare-safety-warning" role="status">
              <strong>Exact identity cannot be confirmed</strong>
              <p>Brand, ingredient, strength, form, and pack details must be complete before listings can be matched.</p>
            </section>
          ) : (
            <>
              <section className="compare-listings-group" aria-labelledby="compare-matched-heading">
                <h2 id="compare-matched-heading">Matched listings</h2>
                {comparison.listings.length === 0 ? (
                  <div className="empty-state-card compact-empty">No approved pharmacy currently lists this exact product.</div>
                ) : comparison.listings.map((listing) => (
                  <article className="compare-pharmacy-card" key={`${listing.pharmacyId}-${listing.medicineId}`}>
                    <header>
                      <div>
                        <strong>{listing.pharmacyName}</strong>
                        <span>{listing.packQuantity} {listing.packUnit} · {listing.available ? `${listing.availableStock} in stock` : 'Out of stock'}</span>
                      </div>
                      <strong className="compare-listing-price">₹{listing.price.toLocaleString('en-IN')}</strong>
                    </header>
                    <button type="button" className="compare-open-product" onClick={() => navigate(`/product/${listing.medicineId}`)}>
                      Open product
                    </button>
                  </article>
                ))}
              </section>
              {comparison.nonIdenticalListings.length > 0 && (
                <section className="compare-nonidentical-section" aria-labelledby="compare-similar-heading">
                  <h2 id="compare-similar-heading">Similar, not exact</h2>
                  {comparison.nonIdenticalListings.map((listing) => (
                    <article className="compare-nonidentical-card" key={`${listing.pharmacyId}-${listing.medicineId}`}>
                      <div className="nonidentical-badge">Non-exact</div>
                      <strong>{listing.name}</strong>
                      <span>{getIdentityDifferences(product, listing).join(' · ') || 'Product identity differs'}</span>
                      <small>{listing.pharmacyName} · {listing.available ? `${listing.availableStock} in stock` : 'Out of stock'} · ₹{listing.price.toLocaleString('en-IN')}</small>
                      <span className="compare-not-substitute">Not a substitution recommendation</span>
                    </article>
                  ))}
                  <aside className="compare-safety-warning">
                    <strong>Compare product identity carefully</strong>
                    <p>Similar products are not recommended substitutes. Check ingredient, strength, form, and pack size.</p>
                  </aside>
                </section>
              )}
            </>
          )}
        </>
      )}
      <CustomerBottomNav />
    </motion.main>
  )
}

function CustomerOrderConfirmationPage({ session }: { session: AccountSession }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { orderId } = useParams()
  const numericOrderId = Number(orderId)
  const orderFromCreation = orderConfirmationFromState(location.state, numericOrderId)
  const [order, setOrder] = useState<OrderConfirmationRecord | null>(orderFromCreation)
  const [loading, setLoading] = useState(orderFromCreation === null)
  const [error, setError] = useState('')
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    const refreshOrder = async () => {
      if (!Number.isSafeInteger(numericOrderId) || numericOrderId < 1) {
        setError('This order reference is invalid.')
        setLoading(false)
        return
      }
      try {
        const response = await authenticatedApiFetch(`/api/orders/${numericOrderId}`, session.token)
        const result: unknown = await response.json()
        const responseRecord = typeof result === 'object' && result !== null
          ? result as Record<string, unknown>
          : {}
        if (!response.ok) {
          throw new Error(typeof responseRecord.error === 'string' ? responseRecord.error : 'Could not verify this order.')
        }
        if (!isOrderConfirmationRecord(result) || result.id !== numericOrderId) {
          throw new Error('The server returned an invalid order confirmation.')
        }
        if (!cancelled) {
          setOrder(result)
          setError('')
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(requestError instanceof Error ? requestError.message : 'Could not verify this order.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void refreshOrder()
    return () => { cancelled = true }
  }, [numericOrderId, retryCount, session.token])

  const statusLabel = order
    ? order.status === 'pending'
      ? 'Pending'
      : orderStatusLabel[order.status] ?? order.status.replaceAll('_', ' ')
    : ''

  return (
    <motion.main className="screen c14-confirmation-screen" aria-labelledby="c14-confirmation-title" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      {loading && !order && <p className="c14-confirmation-loading" role="status">Verifying your order…</p>}
      {error && !order && (
        <div className="c14-confirmation-error" role="alert">
          <strong>Order confirmation unavailable</strong>
          <p>{error}</p>
          <button type="button" className="text-action" onClick={() => {
            setError('')
            setLoading(true)
            setRetryCount((count) => count + 1)
          }}>Retry verification</button>
        </div>
      )}
      {error && order && (
        <p className="c14-confirmation-refresh-note" role="status">
          Could not refresh the latest status. Showing the server-confirmed order response.
        </p>
      )}
      {order && (
        <>
          <header className="c14-success-heading">
            <span className="c14-success-mark"><CircleCheck className="icon" aria-hidden="true" /></span>
            <h1 id="c14-confirmation-title">Order placed!</h1>
            <p>Your request has been sent to <strong>{order.pharmacyName}</strong>.</p>
          </header>
          <section className="c14-order-details" aria-label="Order confirmation details">
            <div className="c14-detail-row">
              <span>Order reference</span>
              <strong>#{order.orderNumber}</strong>
            </div>
            <div className="c14-detail-row">
              <span>Status</span>
              <span className={`order-status-pill ${order.status}`}>{statusLabel}</span>
            </div>
            <div className="c14-detail-row">
              <span>Payment</span>
              <strong>{order.paymentMethod}</strong>
            </div>
            <div className="c14-detail-row total">
              <span>Total</span>
              <strong>₹{order.total.toLocaleString('en-IN')}</strong>
            </div>
          </section>
          <p className="c14-review-note" role="note">
            <PackageCheck className="icon" aria-hidden="true" />
            <span>{order.status === 'pending'
              ? 'The pharmacy will review your order before fulfillment.'
              : 'View your orders for the latest fulfillment updates.'}</span>
          </p>
        </>
      )}
      <div className="c14-confirmation-actions">
        <button type="button" className="c14-view-orders" onClick={() => navigate('/orders')}>View my orders</button>
        <button type="button" className="c14-back-home" onClick={() => navigate('/')}>Back to home</button>
      </div>
    </motion.main>
  )
}

function CustomerOrderTrackingPage({ session }: { session: AccountSession }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { orderId } = useParams()
  const [order, setOrder] = useState<CustomerOrder | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const isProgressView = location.pathname.endsWith('/progress')

  const loadOrder = useCallback(async () => {
    try {
      const [response, eventsResponse] = await Promise.all([
        authenticatedApiFetch(`/api/customer/orders/${orderId}`, session.token),
        authenticatedApiFetch(`/api/me/orders/${orderId}/events`, session.token),
      ])
      const [result, events] = await Promise.all([response.json(), eventsResponse.json()])
      if (!response.ok) throw new Error(result.error || 'Could not load this order.')
      if (!eventsResponse.ok) throw new Error(events.error || 'Could not load order updates.')
      const found = { ...result, events } as CustomerOrder
      setOrder(found)
      localStorage.removeItem(`pharma-plus-delivery-otp-${session.user.id}-${found.id}`)
      setError('')
      return true
    } catch (requestError) {
      setError(requestError instanceof Error
        ? `${requestError.message} Showing the last known status; retrying automatically.`
        : 'Could not refresh this order. Showing the last known status; retrying automatically.')
      return false
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [orderId, session.token, session.user.id])

  useRetryingPolling(loadOrder)

  const refreshOrder = () => {
    setError('')
    setRefreshing(true)
    void loadOrder()
  }

  const isPendingProgressView = Boolean(isProgressView && order?.status === 'pending')
  const isC32Detail = Boolean(order && ['accepted', 'preparing', 'ready', 'out_for_delivery'].includes(order.status) && !isProgressView)
  const isC16Detail = Boolean(order && ['pending', 'cancelled'].includes(order.status) && !isProgressView)
  const orderDateLabel = order
    ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(order.createdAt))
    : ''

  return (
    <motion.main className={`screen customer-page-screen tracking-page-screen${isC16Detail ? ' c16-order-detail-screen' : ''}${isC32Detail ? ' c32-active-order-screen' : ''}${isProgressView ? ' c33-order-progress-screen' : ''}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className={isProgressView ? 'c17-page-header' : isC16Detail || isC32Detail ? 'c16-page-header' : 'customer-page-header'}>
        <BackButton fallback={isProgressView && order ? `/orders/${order.id}` : '/orders'} />
        <div>
          <p className="eyebrow">{isC16Detail || isC32Detail || isProgressView ? 'CUSTOMER' : 'PHARMA PLUS'}</p>
          <h1>{(isC16Detail || isC32Detail) && order
            ? `Order #${order.orderNumber}`
            : isProgressView
              ? 'Order progress'
              : 'Order Tracking'}</h1>
          <p>{isC32Detail
            ? 'Active order details'
            : isC16Detail && order
            ? `Order details · ${order.status} state`
            : isProgressView
              ? isPendingProgressView
                ? 'Waiting for pharmacy acceptance'
                : 'Status history · separate from order listing'
              : 'Live fulfillment updates from your pharmacy.'}</p>
        </div>
        {isProgressView && (
          <button
            type="button"
            className="c17-refresh-button"
            onClick={refreshOrder}
            disabled={loading || refreshing}
            aria-label="Refresh order progress"
            aria-busy={refreshing}
          >
            <RefreshCw className={`icon${refreshing ? ' c15-refreshing' : ''}`} />
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        )}
      </header>
      {error && <p className="owner-form-error" role="alert">{error}</p>}
      {loading ? <div className="empty-state-card compact-empty">Loading your order…</div> : order ? (
        isC32Detail ? (
          <>
            <section className="c32-active-status-card" aria-label="Current active order status">
              <div>
                <span className={`order-status-pill ${order.status}`}>
                  {orderStatusLabel[order.status] ?? order.status.replaceAll('_', ' ')}
                </span>
                <time dateTime={order.updatedAt}>
                  {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(order.updatedAt))}
                </time>
              </div>
              <strong>{order.pharmacyName}</strong>
              <p>{order.fulfillmentMethod === 'pickup' ? 'Pickup' : 'Delivery'} · {order.paymentMethod}</p>
            </section>
            <section className="c32-active-items-card" aria-label="Order items">
              {order.items.map((item) => (
                <div key={`${order.id}-${item.orderItemId}`}>
                  <span>
                    <strong>{item.name}</strong>
                    <small>{formatOrderItemQuantity(item)} · ₹{item.unitPrice.toLocaleString('en-IN')} each</small>
                  </span>
                  <strong>₹{item.lineTotal.toLocaleString('en-IN')}</strong>
                </div>
              ))}
            </section>
            <section className="c32-active-totals-card" aria-label="Order total and payment status">
              <div><span>Subtotal</span><strong>₹{order.subtotal.toLocaleString('en-IN')}</strong></div>
              {order.discountAmount > 0 && (
                <div><span>Discount</span><strong>−₹{order.discountAmount.toLocaleString('en-IN')}</strong></div>
              )}
              {order.taxAmount > 0 && (
                <div><span>Tax</span><strong>₹{order.taxAmount.toLocaleString('en-IN')}</strong></div>
              )}
              <div><span>Delivery fee</span><strong>₹{order.deliveryFee.toLocaleString('en-IN')}</strong></div>
              <div><span>Payment status</span><strong>{order.paymentStatus[0].toUpperCase() + order.paymentStatus.slice(1)} / {order.paymentMethod}</strong></div>
              <div className="c32-active-order-total"><span>Total</span><strong>₹{order.total.toLocaleString('en-IN')}</strong></div>
            </section>
            <button
              type="button"
              className="c32-track-button"
              onClick={() => navigate(`/orders/${order.id}/progress`)}
            >
              {order.fulfillmentMethod === 'pickup' ? 'Track order' : 'Track delivery'}
            </button>
            {order.status === 'out_for_delivery' && (
              <button
                type="button"
                className="c32-code-button"
                onClick={() => navigate(`/orders/${order.id}/delivery-code`)}
              >
                View handoff code
              </button>
            )}
          </>
        ) : isC16Detail ? (
          <>
            <section className="c16-order-status-card" aria-label="Current order status">
              <div>
                <span className={`order-status-pill ${order.status}`}>
                  {order.status === 'pending' ? 'Pending' : orderStatusLabel[order.status] ?? order.status}
                </span>
                <time dateTime={order.createdAt}>{orderDateLabel}</time>
              </div>
              <strong>{order.status === 'pending'
                ? 'Waiting for pharmacy acceptance'
                : order.status === 'accepted'
                  ? 'Order accepted by the pharmacy'
                  : 'This order was cancelled'}</strong>
              <p>{order.status === 'pending'
                ? 'You can cancel while the order is pending.'
                : order.status === 'accepted'
                  ? 'The pharmacy has accepted this order. Cancellation is no longer available.'
                  : 'The order status is cancelled. Payment status is shown separately below.'}</p>
            </section>
            <section className="c16-order-pharmacy-card" aria-label="Pharmacy and order items">
              <div className="c16-pharmacy-row">
                <span className="c16-pharmacy-icon"><Store className="icon" /></span>
                <div>
                  <strong>{order.pharmacyName}</strong>
                  <small>{order.fulfillmentMethod === 'pickup' ? 'Pickup order' : 'Delivery order'}</small>
                </div>
              </div>
              {order.fulfillmentMethod === 'delivery' && (
                <p className="c16-order-location"><MapPin className="icon" />{formatOrderLocation(order)}</p>
              )}
              <div className="c16-order-items">
                {order.items.map((item) => (
                  <div key={`${order.id}-${item.orderItemId}`}>
                    <span>
                      <strong>{item.name}</strong>
                      <small>{formatOrderItemQuantity(item)} · ₹{item.unitPrice.toLocaleString('en-IN')} each</small>
                    </span>
                    <strong>₹{item.lineTotal.toLocaleString('en-IN')}</strong>
                  </div>
                ))}
              </div>
            </section>
            <section className="c16-order-totals" aria-label="Fulfillment and payment summary">
              <div><span>Subtotal</span><strong>₹{order.subtotal.toLocaleString('en-IN')}</strong></div>
              {order.discountAmount > 0 && (
                <div><span>Discount</span><strong>−₹{order.discountAmount.toLocaleString('en-IN')}</strong></div>
              )}
              {order.taxAmount > 0 && (
                <div><span>Tax</span><strong>₹{order.taxAmount.toLocaleString('en-IN')}</strong></div>
              )}
              <div><span>Delivery fee</span><strong>₹{order.deliveryFee.toLocaleString('en-IN')}</strong></div>
              <div><span>Fulfillment</span><strong>{order.fulfillmentMethod === 'pickup' ? 'Pickup' : 'Delivery'}</strong></div>
              <div><span>Payment method</span><strong>{order.paymentMethod}</strong></div>
              <div><span>Payment status</span><strong>{order.paymentStatus[0].toUpperCase() + order.paymentStatus.slice(1)}</strong></div>
              <div className="c16-order-total"><span>Total</span><strong>₹{order.total.toLocaleString('en-IN')}</strong></div>
            </section>
            <button
              type="button"
              className="c16-timeline-button"
              onClick={() => navigate(`/orders/${order.id}/progress`)}
            >
              View order timeline
            </button>
            <CustomerOrderActions
              order={order}
              token={session.token}
              onUpdated={(updatedOrder) => {
                setOrder((current) => current
                  ? { ...current, ...updatedOrder, events: current.events }
                  : updatedOrder)
                if (updatedOrder.status !== order.status) void loadOrder()
              }}
            />
          </>
        ) : isProgressView ? isPendingProgressView ? (
          <>
            <section className="c33-pending-hero" aria-label="Pending order status">
              <div>
                <small>ORDER #{order.orderNumber}</small>
                <strong>Awaiting acceptance</strong>
                <p>{order.pharmacyName} · {order.fulfillmentMethod === 'pickup' ? 'Pickup order' : 'Delivery order'}</p>
              </div>
              <Clock3 className="c33-pending-hero-icon" aria-hidden="true" />
            </section>
            <section className="tracking-progress-card c17-timeline-card c33-pending-timeline" aria-label="Pending order milestones">
              <h2>{order.fulfillmentMethod === 'pickup' ? 'Pickup progress' : 'Delivery progress'}</h2>
              <div className="c17-timeline-scroll">
                <OrderTimeline order={order} pendingPreview />
              </div>
            </section>
            <button
              type="button"
              className="c33-order-details-card"
              onClick={() => navigate(`/orders/${order.id}`)}
            >
              <span className="c33-order-details-icon"><ShoppingBag className="icon" aria-hidden="true" /></span>
              <span>
                <strong>Order details</strong>
                <small>{order.items.length} {order.items.length === 1 ? 'item' : 'items'} · ₹{order.total.toLocaleString('en-IN')}</small>
              </span>
              <ChevronRight className="icon" aria-hidden="true" />
            </button>
            <aside className="c33-pending-cancel-note">
              <Clock3 className="icon" aria-hidden="true" />
              <p>Pending orders may be cancelled before the pharmacy accepts.</p>
            </aside>
            <button
              type="button"
              className="c17-order-details-button c33-back-to-details"
              onClick={() => navigate(`/orders/${order.id}`)}
            >
              Back to order details
            </button>
          </>
        ) : (
          <>
            <section className="c17-progress-hero" aria-label="Current order progress">
              <div>
                <small>ORDER #{order.orderNumber}</small>
                <strong>{orderStatusLabelForOrder(order, order.status)}</strong>
                <p>{order.pharmacyName} · {order.fulfillmentMethod === 'pickup' ? 'Pickup order' : order.paymentMethod}</p>
              </div>
              {order.fulfillmentMethod === 'pickup'
                ? <ShoppingBag className="c17-hero-truck" aria-hidden="true" />
                : <Truck className="c17-hero-truck" aria-hidden="true" />}
            </section>
            <section className="tracking-progress-card c17-timeline-card">
              <h2>{order.fulfillmentMethod === 'pickup' ? 'Pickup timeline' : 'Delivery timeline'}</h2>
              <div className="c17-timeline-scroll">
                <OrderTimeline order={order} />
              </div>
            </section>
            {order.paymentMethod === 'UPI Payment' && order.paymentStatus === 'pending' && (
              <p className="checkout-quote-prompt">
                UPI payment is pending. A QR scan or payment reference is not proof of payment; no payment is marked verified without gateway confirmation.
              </p>
            )}
            <section className="c17-order-summary" aria-label="Order summary">
              <div className="c17-summary-total">
                <span>{order.items.length} {order.items.length === 1 ? 'item' : 'items'} · Total</span>
                <strong>₹{order.total.toLocaleString('en-IN')}</strong>
              </div>
              {order.status === 'out_for_delivery' && (
                <button
                  type="button"
                  className="c17-code-link"
                  onClick={() => navigate(`/orders/${order.id}/delivery-code`)}
                >
                  <span className="c17-code-icon"><PackageCheck className="icon" /></span>
                  <span>
                    <strong>{order.fulfillmentMethod === 'pickup' ? 'Pickup handoff code' : 'Delivery code'}</strong>
                    <small>{order.fulfillmentMethod === 'pickup' ? 'Show only at pharmacy collection' : 'Show only to the pharmacy at handoff'}</small>
                  </span>
                  <ChevronRight className="icon" />
                </button>
              )}
            </section>
            <button type="button" className="c17-order-details-button" onClick={() => navigate(`/orders/${order.id}`)}>
              {order.status === 'pending' ? 'Back to order details' : 'Order details'}
            </button>
          </>
        ) : (
          <>
          <section className="tracking-order-card">
            <div className="tracking-order-icon"><Truck className="icon" /></div>
            <div><small>ORDER {order.orderNumber}</small><strong>{order.pharmacyName}</strong></div>
            <span className={`order-status-pill ${order.status}`}>{orderStatusLabel[order.status] ?? order.status}</span>
          </section>
          <section className="tracking-progress-card">
            <h2>Delivery progress</h2>
            {order.paymentMethod === 'UPI Payment' && order.paymentStatus === 'pending' && <p className="checkout-quote-prompt">UPI payment is pending. A QR scan or payment reference is not proof of payment; no payment is marked verified without gateway confirmation.</p>}
            <OrderTimeline order={order} />
          </section>
          {order.status === 'out_for_delivery' && (
            <button
              type="button"
              className="track-order-button"
              onClick={() => navigate(`/orders/${order.id}/delivery-code`)}
            >
              Open delivery code <ArrowUpRight className="icon" />
            </button>
          )}
          <section className="tracking-items-card">
            <h2>Items ({order.items.length})</h2>
            {order.items.map((item) => <div key={`${order.id}-${item.orderItemId}`}><span>{item.name} × {formatOrderItemQuantity(item)}</span><strong>₹{item.lineTotal.toLocaleString('en-IN')}</strong></div>)}
            <div className="tracking-total"><span>Order total</span><strong>₹{order.total.toLocaleString('en-IN')}</strong></div>
            {order.status === 'delivered' && (
              <div className="customer-order-review-links">
                {order.items.filter((item) => item.reviewEligible && item.medicineId !== null).map((item) => (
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
          </section>
          <section className="tracking-address-card"><MapPin className="icon" /><div><strong>{order.fulfillmentMethod === 'pickup' ? 'Pickup' : 'Delivery location'}</strong><span>{formatOrderLocation(order)}</span></div></section>
          <CustomerOrderActions
            order={order}
            token={session.token}
            onUpdated={(updatedOrder) => {
              setOrder((current) => current
                ? { ...current, ...updatedOrder, events: current.events }
                : updatedOrder)
              if (updatedOrder.status !== order.status) void loadOrder()
            }}
          />
        </>
        )
      ) : null}
      <CustomerBottomNav />
    </motion.main>
  )
}

function CustomerDeliveryCodePage({ session }: { session: AccountSession }) {
  const navigate = useNavigate()
  const { orderId } = useParams()
  const [order, setOrder] = useState<CustomerOrder | null>(null)
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const loadCode = useCallback(async () => {
    try {
      const orderResponse = await authenticatedApiFetch(`/api/customer/orders/${orderId}`, session.token)
      const orderResult = await orderResponse.json()
      if (!orderResponse.ok) throw new Error(orderResult.error || 'Could not load this order.')
      const currentOrder = orderResult as CustomerOrder
      setOrder(currentOrder)
      if (currentOrder.status !== 'out_for_delivery') {
        setCode('')
        setError('')
        return true
      }

      const codeResponse = await authenticatedApiFetch(
        `/api/me/orders/${currentOrder.id}/delivery-code`,
        session.token,
        { cache: 'no-store' },
      )
      const codeResult = await codeResponse.json()
      if (codeResponse.status === 409) {
        setCode('')
        setError(codeResult.error || 'The delivery code is no longer available for this order.')
        return true
      }
      if (!codeResponse.ok) throw new Error(codeResult.error || 'Could not load the delivery code.')
      if (typeof codeResult.code !== 'string' || !/^\d+$/.test(codeResult.code)) {
        throw new Error('The delivery code response was invalid.')
      }
      setCode(codeResult.code)
      setError('')
      return true
    } catch (requestError) {
      setCode('')
      setError(requestError instanceof Error
        ? requestError.message
        : 'Could not load the delivery code.')
      return false
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [orderId, session.token])

  useRetryingPolling(loadCode)

  const refreshCode = () => {
    setError('')
    setRefreshing(true)
    void loadCode()
  }

  const codeEligible = order?.status === 'out_for_delivery'

  return (
    <motion.main className="screen customer-page-screen c18-delivery-code-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="c18-page-header">
        <BackButton fallback={order ? `/orders/${order.id}/progress` : '/orders'} />
        <div>
          <p className="eyebrow">CUSTOMER</p>
          <h1>Delivery verification</h1>
        </div>
      </header>
      {loading ? (
        <div className="empty-state-card compact-empty">Checking delivery-code availability…</div>
      ) : order ? (
        <>
          <section className="c18-code-intro" aria-label="Handoff code status">
            <span className="c18-lock-icon"><LockKeyhole className="icon" aria-hidden="true" /></span>
            <h2>{codeEligible ? 'Your handoff code' : 'Handoff code unavailable'}</h2>
            <p>Order #{order.orderNumber} · {orderStatusLabel[order.status] ?? order.status}</p>
          </section>
          {codeEligible && code && (
            <section className="c18-code-card" aria-label="Delivery handoff code">
              <div
                className="c18-code-digits"
                role="group"
                aria-label="Actual handoff code"
                style={{ gridTemplateColumns: `repeat(${code.length}, minmax(0, 1fr))` }}
              >
                {Array.from(code, (digit, index) => <span key={`${index}-${digit}`}>{digit}</span>)}
              </div>
              <small>Actual code · private until handoff</small>
              <p>Show this code to the pharmacy at physical handoff. Keep it private until your order arrives.</p>
            </section>
          )}
          {codeEligible && error && (
            <section className="c18-code-error" role="alert">
              <p>{error}</p>
              <button type="button" onClick={refreshCode} disabled={refreshing}>
                {refreshing ? 'Checking…' : 'Try again'}
              </button>
            </section>
          )}
          {codeEligible && !code && !error && (
            <div className="empty-state-card compact-empty">The delivery code is not available right now.</div>
          )}
          {!codeEligible && !error && (
            <section className="c18-code-unavailable" role="status">
              <p>The handoff code is available only while the order is out for delivery.</p>
            </section>
          )}
          {codeEligible && code && (
            <section className="c18-code-warning" role="note">
              <BadgeAlert className="icon" aria-hidden="true" />
              <p>Never share the code before you receive the order. Verification attempts are limited.</p>
            </section>
          )}
        </>
      ) : error ? (
        <section className="c18-code-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={refreshCode} disabled={refreshing}>
            {refreshing ? 'Checking…' : 'Try again'}
          </button>
        </section>
      ) : null}
      <button
        type="button"
        className="c18-back-to-progress"
        onClick={() => navigate(order ? `/orders/${order.id}/progress` : '/orders')}
      >
        Back to order progress
      </button>
    </motion.main>
  )
}

function CustomerAccountHubPage({
  session,
  onSignOut,
}: {
  session: AccountSession
  onSignOut: () => void
}) {
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState(session.user.fullName)
  const [profilePhoto] = useState(() => localStorage.getItem(`pharma-plus-profile-photo-${session.user.id}`) || '')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    const loadCurrentProfile = async () => {
      try {
        const response = await authenticatedApiFetch('/api/me/profile', session.token)
        const result = await response.json() as { user?: { fullName?: string }; error?: string }
        if (!response.ok || !result.user || typeof result.user.fullName !== 'string') {
          throw new Error(result.error || 'Could not refresh your account profile.')
        }
        if (!cancelled) setDisplayName(result.user.fullName)
      } catch (requestError) {
        if (!cancelled) setError(requestError instanceof Error ? requestError.message : 'Could not refresh your account profile.')
      }
    }
    void loadCurrentProfile()
    return () => { cancelled = true }
  }, [session.token])

  const accountLinks: Array<{ title: string; description: string; path: string; icon: LucideIcon }> = [
    { title: 'Edit profile', description: 'Name and phone', path: '/profile/edit', icon: User },
    { title: 'Saved addresses', description: 'Home, work and GPS', path: '/profile/addresses', icon: MapPin },
    { title: 'Family profiles', description: 'Manage linked personal profiles', path: '/profile/family', icon: Users },
    { title: 'Favorites', description: 'Saved medicine listings', path: '/favorites', icon: Heart },
    { title: 'Reminders & stock alerts', description: 'Manage your opt-ins', path: '/profile/reminders', icon: BellRing },
    { title: 'Preferences', description: 'Language, theme, text size', path: '/profile/preferences', icon: SlidersHorizontal },
  ]
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase() || 'U'

  return (
    <motion.main className="screen customer-page-screen c26-account-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="c26-account-header">
        <p className="eyebrow">CUSTOMER</p>
        <h1>My account</h1>
        <p>Your personal workspace</p>
      </header>
      <button type="button" className="c26-identity-card" onClick={() => navigate('/profile/edit')}>
        <span className="c26-avatar">
          {profilePhoto ? <img src={profilePhoto} alt="" /> : initials}
        </span>
        <span className="c26-identity-copy"><strong>{displayName}</strong><small>Customer account</small></span>
        <ChevronRight className="icon" aria-hidden="true" />
      </button>
      {error && <p className="owner-form-error c26-account-error" role="alert">{error}</p>}
      <nav className="c26-account-links" aria-label="Account settings">
        {accountLinks.map(({ title, description, path, icon: Icon }) => (
          <button type="button" key={path} className="c26-account-link" onClick={() => navigate(path)}>
            <span className="c26-account-link-icon"><Icon className="icon" aria-hidden="true" /></span>
            <span className="c26-account-link-copy"><strong>{title}</strong><small>{description}</small></span>
            <ChevronRight className="icon c26-account-chevron" aria-hidden="true" />
          </button>
        ))}
      </nav>
      <button type="button" className="profile-sign-out-button c26-sign-out" onClick={onSignOut}>
        <LogOut className="icon" /> Sign out
      </button>
      <CustomerBottomNav />
    </motion.main>
  )
}

function CustomerProfilePage({
  session,
  settings,
  onSettingsChange,
  sectionOverride,
  addressMode,
}: {
  session: AccountSession
  settings: CustomerSettings
  onSettingsChange: (settings: CustomerSettings) => void
  sectionOverride?: string
  addressMode?: 'add'
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const { section: routeSection } = useParams()
  const section = sectionOverride ?? routeSection
  const checkoutContext = checkoutAddressContextFromState(location.state)
  const savedAddressId = savedAddressIdFromState(location.state)
  const sectionTitles: Record<string, string> = {
    edit: 'Edit profile',
    addresses: 'Saved addresses',
    family: 'Family profiles',
    reminders: 'Reminders and stock alerts',
    preferences: 'Profile & preferences',
  }
  const photoInput = useRef<HTMLInputElement>(null)
  const [profile, setProfile] = useState<CustomerProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(true)
  const [editingProfile, setEditingProfile] = useState(true)
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null)
  const [addressEditorOpen, setAddressEditorOpen] = useState(false)
  const [locating, setLocating] = useState(false)
  const [profileForm, setProfileForm] = useState<ProfileForm>(emptyProfileForm())
  const [addressForm, setAddressForm] = useState<AddressForm>(() =>
    addressMode === 'add' ? addressFormFromState(location.state) ?? emptyAddressForm() : emptyAddressForm(),
  )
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
    relationshipChoice: '',
    memberType: 'adult',
    authorizationConfirmed: false,
  })
  const [reminders, setReminders] = useState<CustomerMedicineReminder[]>([])
  const [stockAlerts, setStockAlerts] = useState<CustomerStockAlert[]>([])
  const [alertHistory, setAlertHistory] = useState<CustomerMedicineAlertEvent[]>([])
  const [reminderMedicines, setReminderMedicines] = useState<ReminderMedicineOption[]>([])
  const [reminderLoading, setReminderLoading] = useState(false)
  const [reminderCatalogLoading, setReminderCatalogLoading] = useState(false)
  const [reminderEditorOpen, setReminderEditorOpen] = useState(false)
  const [editingReminderId, setEditingReminderId] = useState<number | null>(null)
  const [todayDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [reminderForm, setReminderForm] = useState({
    medicineId: '',
    nextReminderDate: todayDate,
    intervalDays: 30,
  })
  const settingsForm = settingsFormDraft ?? settings
  const currentLanguageName = supportedCustomerLocales.find((locale) => locale.code === settingsForm.language)?.name
    ?? supportedCustomerLocales[0].name
  const hasPresetTextScale = customerTextScaleOptions.some((option) => option.value === settingsForm.textScale)
  const profileSections = ['edit', 'addresses', 'family', 'reminders', 'preferences']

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
        const [profileResponse, addressesResponse] = await Promise.all([
          authenticatedApiFetch('/api/me/profile', session.token),
          authenticatedApiFetch('/api/me/addresses', session.token),
        ])
        const profileResult = await profileResponse.json()
        const addressesResult = await addressesResponse.json()
        if (!profileResponse.ok) throw new Error(profileResult.error || 'Could not load your profile.')
        if (!addressesResponse.ok) throw new Error(addressesResult.error || 'Could not load your saved addresses.')
        const addresses = addressesResult.addresses as CustomerAddress[]
        if (!cancelled) applyProfile({
          user: profileResult.user,
          addresses,
        } as CustomerProfile)
        const savedAddress = savedAddressId === null
          ? null
          : addresses.find((address) => address.id === savedAddressId) ?? null
        if (!cancelled && savedAddress) setMessage(`${savedAddress.label} was saved.`)
        if (section === 'family') {
          const familyResponse = await authenticatedApiFetch('/api/me/family', session.token)
          const familyResult = await familyResponse.json() as { familyProfiles?: FamilyProfile[]; error?: string }
          if (!familyResponse.ok) throw new Error(familyResult.error || 'Could not load your family profiles.')
          if (!cancelled) setFamilyProfiles(familyResult.familyProfiles ?? [])
        }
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
  }, [savedAddressId, section, session.token])

  const beginNewFamilyProfile = () => {
    setEditingFamilyProfileId(null)
    setFamilyForm({
      displayName: '',
      relationship: '',
      relationshipChoice: '',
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
      relationshipChoice: ['spouse', 'parent', 'child', 'sibling', 'grandparent'].includes(familyProfile.relationship.toLowerCase())
        ? familyProfile.relationship.toLowerCase() as FamilyProfileForm['relationshipChoice']
        : 'other',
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
            : {
                displayName: familyForm.displayName,
                relationship: familyForm.relationship,
                memberType: familyForm.memberType,
                authorizationConfirmed: familyForm.authorizationConfirmed,
              }),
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

  const refreshMedicineAlerts = useCallback(async () => {
    setReminderLoading(true)
    setReminderCatalogLoading(true)
    setError('')
    try {
      const response = await authenticatedApiFetch('/api/me/reminders', session.token)
      const result = await response.json() as {
        reminders?: CustomerMedicineReminder[]
        stockAlerts?: CustomerStockAlert[]
        history?: CustomerMedicineAlertEvent[]
        error?: string
      }
      if (!response.ok) throw new Error(result.error || 'Could not load medicine alerts.')
      if (!Array.isArray(result.reminders) || !Array.isArray(result.stockAlerts) || !Array.isArray(result.history)) {
        throw new Error('The saved medicine alerts response was not valid.')
      }
      setReminders(result.reminders)
      setStockAlerts(result.stockAlerts)
      setAlertHistory(result.history)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load medicine alerts.')
    } finally {
      setReminderLoading(false)
    }

    try {
      const response = await authenticatedApiFetch('/api/catalog/medicines?pageSize=60', session.token)
      const result: unknown = await response.json()
      if (!response.ok) {
        const apiResult = result as { error?: string }
        throw new Error(apiResult.error || 'Could not load medicines for a reminder.')
      }
      if (!Array.isArray(result)) throw new Error('The medicine catalog response was not valid.')
      const options = result.filter((listing): listing is ReminderMedicineOption =>
        typeof listing === 'object' &&
        listing !== null &&
        'id' in listing && typeof listing.id === 'number' && Number.isSafeInteger(listing.id) &&
        'name' in listing && typeof listing.name === 'string' &&
        'pharmacyId' in listing && typeof listing.pharmacyId === 'number' &&
        'pharmacyName' in listing && typeof listing.pharmacyName === 'string',
      )
      setReminderMedicines(options)
    } catch (requestError) {
      setError((current) => [
        current,
        requestError instanceof Error ? requestError.message : 'Could not load medicines for a reminder.',
      ].filter(Boolean).join(' '))
    } finally {
      setReminderCatalogLoading(false)
    }
  }, [session.token])

  useEffect(() => {
    if (section !== 'reminders') return
    // oxlint-disable-next-line react/set-state-in-effect
    void refreshMedicineAlerts()
  }, [refreshMedicineAlerts, section])

  const refreshAddresses = async () => {
    const response = await authenticatedApiFetch('/api/me/addresses', session.token)
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Could not refresh your saved addresses.')
    const addresses = result.addresses as CustomerAddress[]
    setProfile((current) => current ? { ...current, addresses } : current)
    return addresses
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
        setMessage('GPS coordinates captured. Confirm your address; no street lookup was performed.')
      },
      (locationError) => {
        setError(geolocationErrorMessage(locationError))
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  }

  const startAddressAtCurrentLocation = () => {
    setError('')
    setMessage('')
    if (!navigator.geolocation) {
      setError('This device does not provide location access. Choose manual entry instead.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const initialAddress = {
          ...emptyAddressForm(),
          isDefault: !profile?.addresses.length,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }
        setLocating(false)
        navigate('/profile/addresses/add', {
          state: {
            ...(checkoutContext ? { checkout: checkoutContext } : {}),
            initialAddress,
          },
        })
      },
      (locationError) => {
        setError(geolocationErrorMessage(locationError))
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
    setError('')
    setMessage('')
    navigate('/profile/addresses/add', {
      state: {
        ...(checkoutContext ? { checkout: checkoutContext } : {}),
        initialAddress: { ...emptyAddressForm(), isDefault: !profile?.addresses.length },
      },
    })
  }

  const beginEditAddress = (address: CustomerAddress) => {
    setEditingAddressId(address.id)
    setAddressForm({
      label: address.label,
      contactPhone: address.contactPhone ?? '',
      address: address.address ?? '',
      locality: '',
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
    if (addressMode === 'add') {
      if (!addressForm.label.trim() || !addressForm.address.trim() ||
          !addressForm.locality.trim() || !addressForm.city.trim() ||
          !/^[1-9]\d{5}$/.test(addressForm.postalCode.trim())) {
        setError('Enter an address label, street, locality, city, and a valid 6-digit PIN code.')
        return
      }
    }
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
          body: JSON.stringify(addressMode === 'add'
            ? { ...addressForm, address: addressForm.address.trim(), locality: addressForm.locality.trim() }
            : addressForm),
        },
      )
      const result = await response.json() as { id?: number; error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not save this address.')
      if (addressMode === 'add') {
        if (!Number.isSafeInteger(result.id) || !result.id) {
          await refreshAddresses()
          throw new Error('The address was saved, but its reference could not be confirmed. Refresh your saved addresses before continuing.')
        }
        if (checkoutContext) {
          navigate('/checkout', {
            state: {
              checkout: {
                ...checkoutContext,
                selectedAddressId: result.id,
              },
            },
            replace: true,
          })
        } else {
          navigate('/profile/addresses', { state: { savedAddressId: result.id }, replace: true })
        }
        return
      }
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

  const saveAlertPreference = async (
    field: 'refillRemindersEnabled' | 'stockAlertsEnabled',
    enabled: boolean,
  ) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await authenticatedApiFetch('/api/me/settings', session.token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: enabled }),
      })
      const result = await response.json() as { settings?: CustomerSettings; error?: string }
      if (!response.ok || !result.settings) throw new Error(result.error || 'Could not update this alert preference.')
      setSettingsFormDraft(result.settings)
      onSettingsChange(result.settings)
      const preferenceName = field === 'refillRemindersEnabled' ? 'Medicine reminder' : 'Stock alert'
      setMessage(enabled
        ? `${preferenceName} preference enabled.`
        : `${preferenceName} preference disabled. Future in-app alerts of this type are paused.`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update this alert preference.')
    } finally {
      setBusy(false)
    }
  }

  const beginNewReminder = () => {
    setEditingReminderId(null)
    setReminderForm({
      medicineId: String(reminderMedicines[0]?.id ?? ''),
      nextReminderDate: new Date().toISOString().slice(0, 10),
      intervalDays: 30,
    })
    setReminderEditorOpen(true)
    setError('')
    setMessage('')
  }

  const beginEditReminder = (reminder: CustomerMedicineReminder) => {
    const today = new Date().toISOString().slice(0, 10)
    setEditingReminderId(reminder.id)
    setReminderForm({
      medicineId: String(reminder.medicineId),
      nextReminderDate: reminder.nextReminderDate < today ? today : reminder.nextReminderDate,
      intervalDays: reminder.intervalDays,
    })
    setReminderEditorOpen(true)
    setError('')
    setMessage('')
  }

  const saveReminderSchedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const today = new Date().toISOString().slice(0, 10)
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(reminderForm.nextReminderDate) ||
      reminderForm.nextReminderDate < today ||
      !Number.isSafeInteger(reminderForm.intervalDays) ||
      reminderForm.intervalDays < 1 ||
      reminderForm.intervalDays > 365 ||
      (editingReminderId === null &&
        (!Number.isSafeInteger(Number(reminderForm.medicineId)) || Number(reminderForm.medicineId) < 1))
    ) {
      setError('Choose an available medicine, a date today or later, and a repeat interval from 1 to 365 days.')
      return
    }

    setBusy(true)
    setError('')
    setMessage('')
    try {
      const editing = editingReminderId !== null
      const response = await authenticatedApiFetch(
        editing ? `/api/me/reminders/${editingReminderId}` : '/api/me/reminders',
        session.token,
        {
          method: editing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(editing
            ? {
                nextReminderDate: reminderForm.nextReminderDate,
                intervalDays: reminderForm.intervalDays,
              }
            : {
                medicineId: Number(reminderForm.medicineId),
                nextReminderDate: reminderForm.nextReminderDate,
                intervalDays: reminderForm.intervalDays,
              }),
        },
      )
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not save this reminder schedule.')
      setReminderEditorOpen(false)
      setEditingReminderId(null)
      await refreshMedicineAlerts()
      setMessage(editing ? 'Reminder schedule updated.' : 'Reminder saved to your in-app alerts.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save this reminder schedule.')
    } finally {
      setBusy(false)
    }
  }

  const toggleReminder = async (reminder: CustomerMedicineReminder, optIn: boolean) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await authenticatedApiFetch(`/api/me/reminders/${reminder.id}`, session.token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optIn }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not update this reminder.')
      setReminders((current) => current.map((item) =>
        item.id === reminder.id
          ? { ...item, optIn: result.optIn, cancelledAt: result.cancelledAt }
          : item,
      ))
      setMessage(optIn
        ? settingsForm.refillRemindersEnabled
          ? 'Reminder enabled.'
          : 'Reminder enabled, but the account reminder opt-in is off; in-app alerts remain paused.'
        : 'Reminder paused.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update this reminder.')
    } finally {
      setBusy(false)
    }
  }

  const toggleStockAlert = async (alert: CustomerStockAlert, active: boolean) => {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await authenticatedApiFetch(
        active ? '/api/me/stock-alerts' : `/api/me/stock-alerts/${alert.id}`,
        session.token,
        {
          method: active ? 'POST' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(active ? { medicineId: alert.medicineId } : {}),
        },
      )
      const result = await response.json() as { active?: boolean; error?: string }
      if (!response.ok) throw new Error(result.error || 'Could not update this stock alert.')
      setStockAlerts((current) => current.map((item) =>
        item.id === alert.id ? { ...item, active: result.active === true } : item,
      ))
      setMessage(active
        ? settingsForm.stockAlertsEnabled
          ? 'Stock alert enabled.'
          : 'Stock alert enabled, but the account stock-alert opt-in is off; in-app alerts remain paused.'
        : 'Stock alert paused.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update this stock alert.')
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

  if (!section || !profileSections.includes(section)) return <Navigate to="/profile" replace />

  return (
    <motion.main className={`screen customer-page-screen c26-account-section-screen${section === 'preferences' ? ' c30-preferences-screen' : ''}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="c26-section-header">
        {checkoutContext && section === 'addresses' && addressMode !== 'add' ? (
          <button type="button" className="page-back-button" onClick={() => navigate('/checkout', { state: { checkout: checkoutContext }, replace: true })}>
            <ArrowLeft className="icon" /> <span>Back</span>
          </button>
        ) : addressMode === 'add' && checkoutContext ? (
          <button type="button" className="page-back-button" onClick={() => navigate('/profile/addresses', { state: { checkout: checkoutContext }, replace: true })}>
            <ArrowLeft className="icon" /> <span>Back</span>
          </button>
        ) : (
          <BackButton fallback={addressMode === 'add' ? '/profile/addresses' : '/profile'} />
        )}
        <div>
          <p className="eyebrow">CUSTOMER ACCOUNT</p>
          <h1>{addressMode === 'add' ? 'Add delivery address' : sectionTitles[section ?? ''] ?? 'Account'}</h1>
        </div>
      </header>
      {profile ? (
        <>
          {section === 'edit' && <>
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
          </>}
          {section === 'reminders' && <section className="c29-reminders-screen">
            <section className="c29-group" aria-labelledby="c29-opt-ins-heading">
              <h2 id="c29-opt-ins-heading">Your opt-ins</h2>
              <div className="c29-card c29-opt-ins-card">
                <label className="c29-opt-in-row">
                  <span className="c29-icon-box"><BellRing className="icon" /></span>
                  <span className="c29-row-copy">
                    <strong>Medicine reminders</strong>
                    <small>In-app reminder preferences</small>
                  </span>
                  <input
                    className="c29-switch"
                    type="checkbox"
                    checked={settingsForm.refillRemindersEnabled}
                    disabled={busy}
                    onChange={(event) => void saveAlertPreference('refillRemindersEnabled', event.target.checked)}
                    aria-label="Enable in-app medicine reminders"
                  />
                </label>
                <label className="c29-opt-in-row">
                  <span className="c29-icon-box"><Bell className="icon" /></span>
                  <span className="c29-row-copy">
                    <strong>Stock availability alerts</strong>
                    <small>Notify when a saved listing returns</small>
                  </span>
                  <input
                    className="c29-switch"
                    type="checkbox"
                    checked={settingsForm.stockAlertsEnabled}
                    disabled={busy}
                    onChange={(event) => void saveAlertPreference('stockAlertsEnabled', event.target.checked)}
                    aria-label="Enable in-app stock availability alerts"
                  />
                </label>
              </div>
              <p className="c29-opt-in-note">Account-level opt-outs pause future in-app alerts without deleting saved schedules or subscriptions.</p>
            </section>

            <section className="c29-group" aria-labelledby="c29-reminders-heading">
              <h2 id="c29-reminders-heading">Medicine reminders</h2>
              <div className="c29-card c29-list-card">
                {reminderLoading ? <p className="c29-empty-state">Loading your reminders…</p> : reminders.length ? (
                  <div className="c29-alert-list">
                    {reminders.map((reminder) => (
                      <article className="c29-alert-item" key={reminder.id}>
                        <span className="c29-icon-box"><CalendarDays className="icon" /></span>
                        <span className="c29-row-copy">
                          <strong>{reminder.medicineName}</strong>
                          <small>
                            {reminder.nextReminderDate} · Every {reminder.intervalDays} day(s)
                            {reminder.pharmacyName ? ` · ${reminder.pharmacyName}` : ''}
                          </small>
                        </span>
                        <span className={`c29-status-pill ${reminder.optIn && settingsForm.refillRemindersEnabled ? 'enabled' : ''}`}>
                          {reminder.optIn && settingsForm.refillRemindersEnabled ? 'Enabled' : 'Paused'}
                        </span>
                        <button
                          type="button"
                          className="c29-edit-button"
                          disabled={busy}
                          onClick={() => beginEditReminder(reminder)}
                        >
                          Edit
                        </button>
                        <input
                          className="c29-switch"
                          type="checkbox"
                          checked={reminder.optIn}
                          disabled={busy}
                          onChange={(event) => void toggleReminder(reminder, event.target.checked)}
                          aria-label={`${reminder.optIn ? 'Pause' : 'Enable'} reminder for ${reminder.medicineName}`}
                        />
                      </article>
                    ))}
                  </div>
                ) : !reminderLoading && <p className="c29-empty-state">No medicine reminders saved yet.</p>}
                <button
                  type="button"
                  className="c29-add-button"
                  disabled={busy || reminderCatalogLoading}
                  onClick={beginNewReminder}
                >
                  <Plus className="icon" /> Add reminder
                </button>
              </div>
              {reminderEditorOpen && (
                <form className="c29-card c29-reminder-form" onSubmit={saveReminderSchedule}>
                  {editingReminderId === null ? (
                    <label>
                      Medicine
                      <select
                        required
                        value={reminderForm.medicineId}
                        disabled={reminderCatalogLoading || busy}
                        onChange={(event) => setReminderForm({ ...reminderForm, medicineId: event.target.value })}
                      >
                        <option value="">Select an available medicine</option>
                        {reminderMedicines.map((medicine) => (
                          <option key={medicine.id} value={medicine.id}>
                            {medicine.name} · {medicine.pharmacyName}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <p className="c29-selected-medicine">
                      {reminders.find((item) => item.id === editingReminderId)?.medicineName ?? 'Saved medicine'}
                    </p>
                  )}
                  <label>
                    First reminder date
                    <input
                      type="date"
                      required
                      min={todayDate}
                      value={reminderForm.nextReminderDate}
                      disabled={busy}
                      onChange={(event) => setReminderForm({ ...reminderForm, nextReminderDate: event.target.value })}
                    />
                  </label>
                  <label>
                    Repeat every
                    <input
                      type="number"
                      required
                      min="1"
                      max="365"
                      step="1"
                      value={reminderForm.intervalDays}
                      disabled={busy}
                      onChange={(event) => setReminderForm({ ...reminderForm, intervalDays: Number(event.target.value) })}
                    />
                    <small>Choose a personal schedule. This is not medical or dosing advice.</small>
                  </label>
                  {editingReminderId === null && !reminderCatalogLoading && !reminderMedicines.length && (
                    <p className="c29-empty-state">
                      No available listings were returned. Browse medicines to check current availability.
                      <button type="button" className="c29-inline-link" onClick={() => navigate('/catalog')}>Browse medicines</button>
                    </p>
                  )}
                  <div className="c29-form-actions">
                    <button
                      type="submit"
                      className="c29-save-button"
                      disabled={busy || reminderCatalogLoading || (editingReminderId === null && !reminderMedicines.length)}
                    >
                      {busy ? 'Saving…' : 'Save reminder'}
                    </button>
                    <button type="button" className="c29-cancel-button" onClick={() => setReminderEditorOpen(false)}>Cancel</button>
                  </div>
                </form>
              )}
            </section>

            <section className="c29-group" aria-labelledby="c29-stock-alerts-heading">
              <h2 id="c29-stock-alerts-heading">Stock availability alerts</h2>
              <div className="c29-card c29-list-card">
                {reminderLoading ? <p className="c29-empty-state">Loading your stock alerts…</p> : stockAlerts.length ? (
                  <div className="c29-alert-list">
                    {stockAlerts.map((alert) => (
                      <article className="c29-alert-item" key={alert.id}>
                        <span className="c29-icon-box"><Bell className="icon" /></span>
                        <span className="c29-row-copy">
                          <strong>{alert.medicineName}</strong>
                          <small>
                            {alert.pharmacyName ?? 'Approved pharmacy listing'}
                            {alert.lastSentAt ? ` · Last alert ${new Date(alert.lastSentAt).toLocaleDateString()}` : ''}
                          </small>
                        </span>
                        <span className={`c29-status-pill ${alert.active && settingsForm.stockAlertsEnabled ? 'enabled' : ''}`}>
                          {alert.active && settingsForm.stockAlertsEnabled ? 'Enabled' : 'Paused'}
                        </span>
                        <input
                          className="c29-switch"
                          type="checkbox"
                          checked={alert.active}
                          disabled={busy}
                          onChange={(event) => void toggleStockAlert(alert, event.target.checked)}
                          aria-label={`${alert.active ? 'Pause' : 'Enable'} stock alert for ${alert.medicineName}`}
                        />
                      </article>
                    ))}
                  </div>
                ) : !reminderLoading && <p className="c29-empty-state">No saved stock alerts yet. Add one from an unavailable medicine’s details.</p>}
              </div>
            </section>

            {alertHistory.length > 0 && (
              <section className="c29-group" aria-labelledby="c29-history-heading">
                <h2 id="c29-history-heading">Alert history</h2>
                <div className="c29-card c29-alert-history">
                  {alertHistory.slice(0, 20).map((event) => (
                    <p key={event.id}>
                      <strong>{event.alertType === 'refill_reminder' ? 'Medicine reminder' : 'Stock available'}</strong>
                      <span>{event.status} · {new Date(event.createdAt).toLocaleString()}</span>
                    </p>
                  ))}
                </div>
              </section>
            )}

            <p className="c29-delivery-note">
              <BadgeAlert className="icon" />
              <span>Reminders do not replace medical advice. Alerts appear in the in-app inbox; native push delivery is not configured.</span>
            </p>
          </section>}
          {section === 'addresses' && <section className={`profile-edit-card c27-addresses-card${addressMode === 'add' ? ' c31-address-form-card' : ''}`}>
            {addressMode !== 'add' && (
              <>
                {profile.addresses.length ? (
                  <div className="c27-address-list">
                    {profile.addresses.map((address) => {
                      const selected = checkoutContext
                        ? checkoutContext.selectedAddressId === address.id
                        : address.isDefault
                      const AddressIcon = address.label.trim().toLowerCase() === 'home' ? Home : MapPin
                      return (
                        <article className="c27-address-item" key={address.id}>
                          <button
                            type="button"
                            className="c27-address-choice"
                            aria-pressed={selected}
                            onClick={() => {
                              if (checkoutContext) {
                                navigate('/checkout', {
                                  state: {
                                    checkout: {
                                      ...checkoutContext,
                                      selectedAddressId: address.id,
                                    },
                                  },
                                  replace: true,
                                })
                              } else if (!address.isDefault) {
                                void makeDefault(address)
                              }
                            }}
                          >
                            <span className="c27-address-icon"><AddressIcon className="icon" /></span>
                            <span className="c27-address-copy">
                              <strong>{address.label}</strong>
                              <small>{formatCustomerAddress(address) || 'No address details saved'}</small>
                            </span>
                            {selected
                              ? <span className="c27-selected-badge">{checkoutContext ? 'Selected' : 'Default'}</span>
                              : <ChevronRight className="icon c27-address-chevron" />}
                          </button>
                          <div className="c27-address-actions">
                            {!address.isDefault && <button type="button" className="text-action" onClick={() => void makeDefault(address)}>Make default</button>}
                            <button type="button" className="text-action" onClick={() => beginEditAddress(address)}>Edit</button>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                ) : (
                  <div className="empty-state-card compact-empty">
                    <p>No saved addresses yet. Add one manually or use your current location.</p>
                  </div>
                )}
                <button type="button" className="c27-add-address-button" onClick={beginNewAddress}>
                  <Plus className="icon" /> Add address
                </button>
                <button type="button" className="c27-current-location-button" onClick={startAddressAtCurrentLocation} disabled={locating}>
                  <MapPin className="icon" /> {locating ? 'Requesting location…' : 'Use current location'}
                </button>
                <div className="c27-location-note">
                  <MapPin className="icon" />
                  <p>GPS requires permission. Confirm your address before checkout.</p>
                </div>
              </>
            )}
            {(addressMode === 'add' || addressEditorOpen) && (
              <form className={`location-editor${addressMode === 'add' ? ' c31-address-form' : ''}`} onSubmit={saveAddress}>
                {addressMode === 'add' ? (
                  <>
                    <label>
                      Address label
                      <input
                        required
                        maxLength={60}
                        autoComplete="off"
                        placeholder="Home or work"
                        value={addressForm.label}
                        onChange={(event) => setAddressForm({ ...addressForm, label: event.target.value })}
                      />
                    </label>
                    <label>
                      Street and house number
                      <input
                        required
                        maxLength={350}
                        autoComplete="address-line1"
                        placeholder="Street address"
                        value={addressForm.address}
                        onChange={(event) => setAddressForm({ ...addressForm, address: event.target.value })}
                      />
                    </label>
                    <label>
                      Locality
                      <input
                        required
                        maxLength={120}
                        autoComplete="address-line2"
                        placeholder="Area"
                        value={addressForm.locality}
                        onChange={(event) => setAddressForm({ ...addressForm, locality: event.target.value })}
                      />
                    </label>
                    <div className="c31-city-pin-row">
                      <label>
                        City
                        <input
                          required
                          maxLength={120}
                          autoComplete="address-level2"
                          placeholder="City"
                          value={addressForm.city}
                          onChange={(event) => setAddressForm({ ...addressForm, city: event.target.value })}
                        />
                      </label>
                      <label>
                        PIN code
                        <input
                          required
                          type="text"
                          inputMode="numeric"
                          autoComplete="postal-code"
                          maxLength={6}
                          pattern="[1-9][0-9]{5}"
                          placeholder="6-digit PIN"
                          value={addressForm.postalCode}
                          onChange={(event) => setAddressForm({
                            ...addressForm,
                            postalCode: event.target.value.replace(/\D/g, '').slice(0, 6),
                          })}
                        />
                      </label>
                    </div>
                    <div className="c31-location-preview" aria-hidden="true">
                      <span className="c31-map-grid" />
                      <span className="c31-map-pin"><MapPin className="icon" /></span>
                    </div>
                    <button type="button" className="c31-gps-button" onClick={captureCurrentLocation} disabled={locating}>
                      <MapPin className="icon" />
                      {locating ? 'Requesting location…' : 'Use GPS location'}
                    </button>
                    {addressForm.latitude !== null && addressForm.longitude !== null && (
                      <p className="c31-gps-confirmation" role="status">
                        Location captured ({addressForm.latitude.toFixed(5)}, {addressForm.longitude.toFixed(5)}). Confirm your address; no street lookup is used.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="location-editor-heading">
                      <span className="location-editor-icon"><Pencil className="icon" /></span>
                      <div><h3>Edit address</h3><p>Update your saved delivery location.</p></div>
                    </div>
                    <div className="profile-input-grid">
                      <label>Label<input required maxLength={60} placeholder="Home, work..." value={addressForm.label} onChange={(event) => setAddressForm({ ...addressForm, label: event.target.value })} /></label>
                      <label>Contact phone (10 digits)<input type="tel" inputMode="numeric" autoComplete="tel" maxLength={10} pattern="[6-9][0-9]{9}" placeholder="9876543210" value={addressForm.contactPhone} onChange={(event) => setAddressForm({ ...addressForm, contactPhone: normalizeMobileNumber(event.target.value) })} /></label>
                      <label className="profile-field-wide">Street address<input autoComplete="street-address" placeholder="House number and street" value={addressForm.address} onChange={(event) => setAddressForm({ ...addressForm, address: event.target.value })} /></label>
                      <label>City<input autoComplete="address-level2" value={addressForm.city} onChange={(event) => setAddressForm({ ...addressForm, city: event.target.value })} /></label>
                      <label>State<input autoComplete="address-level1" value={addressForm.state} onChange={(event) => setAddressForm({ ...addressForm, state: event.target.value })} /></label>
                      <label>Postal code<input autoComplete="postal-code" value={addressForm.postalCode} onChange={(event) => setAddressForm({ ...addressForm, postalCode: event.target.value })} /></label>
                      <label>Latitude<input type="number" step="any" min="-90" max="90" value={addressForm.latitude ?? ''} onChange={(event) => setAddressForm({ ...addressForm, latitude: event.target.value === '' ? null : Number(event.target.value) })} /></label>
                      <label>Longitude<input type="number" step="any" min="-180" max="180" value={addressForm.longitude ?? ''} onChange={(event) => setAddressForm({ ...addressForm, longitude: event.target.value === '' ? null : Number(event.target.value) })} /></label>
                    </div>
                    <button type="button" className="location-choice" onClick={captureCurrentLocation} disabled={locating}>
                      <MapPin className="icon" /><span><strong>{locating ? 'Requesting location…' : 'Use current location'}</strong><small>Only this button asks your device for location permission.</small></span>
                    </button>
                    {addressForm.latitude !== null && addressForm.longitude !== null && <p className="profile-empty-location">GPS coordinates: {addressForm.latitude.toFixed(5)}, {addressForm.longitude.toFixed(5)}. Confirm your address; no street lookup is used.</p>}
                    <label className="profile-default-address"><input type="checkbox" checked={addressForm.isDefault} onChange={(event) => setAddressForm({ ...addressForm, isDefault: event.target.checked })} /> Set as default delivery address</label>
                  </>
                )}
                <div className="profile-address-actions">
                  <button type="submit" className={addressMode === 'add' ? 'c31-save-address-button' : 'accept-action'} disabled={busy || locating}>
                    {busy ? 'Saving…' : 'Save address'}
                  </button>
                  {addressMode !== 'add' && (
                    <button type="button" className="text-action" onClick={() => setAddressEditorOpen(false)}>
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            )}
          </section>
          }
          {section === 'family' && <section className="family-profiles-card">
            <div className="family-profile-list">
              <article className="family-profile-primary">
                <span className="family-profile-avatar" aria-hidden="true">
                  {profile.user.fullName.trim().charAt(0).toUpperCase() || 'U'}
                </span>
                <span className="family-profile-copy">
                  <strong>{profile.user.fullName}</strong>
                  <small>Account holder</small>
                </span>
                <span className="family-profile-status active">Primary</span>
              </article>
              {familyLoading ? <p className="profile-empty-location">Loading family profiles…</p> : familyProfiles.map((familyProfile) => (
                <article className="family-profile-entry" key={familyProfile.id}>
                  {familyProfile.status === 'active' ? (
                    <button
                      type="button"
                      className="family-profile-choice"
                      disabled={busy}
                      onClick={() => beginEditFamilyProfile(familyProfile)}
                    >
                      <span className="family-profile-avatar" aria-hidden="true">
                        {familyProfile.displayName.trim().charAt(0).toUpperCase() || 'F'}
                      </span>
                      <span className="family-profile-copy">
                        <strong>{familyProfile.displayName}</strong>
                        <small>{familyProfile.relationship} · Family profile</small>
                      </span>
                      <ChevronRight className="icon family-profile-chevron" />
                    </button>
                  ) : (
                    <div className="family-profile-choice family-profile-inactive">
                      <span className="family-profile-avatar" aria-hidden="true">
                        {familyProfile.displayName.trim().charAt(0).toUpperCase() || 'F'}
                      </span>
                      <span className="family-profile-copy">
                        <strong>{familyProfile.displayName}</strong>
                        <small>{familyProfile.relationship} · Family profile</small>
                      </span>
                      <span className={`family-profile-status ${familyProfile.status}`}>{familyProfile.status}</span>
                    </div>
                  )}
                  {familyProfile.status !== 'removed' && (
                    <div className="family-profile-actions">
                      {familyProfile.status === 'active' && (
                        <>
                          <small>
                            {familyProfile.authorizationType === 'adult_consent' ? 'Adult consent' : 'Guardian authorization'} confirmed{' '}
                            {new Date(familyProfile.authorizationConfirmedAt).toLocaleString()}
                          </small>
                          <button type="button" className="text-action danger-text-action" disabled={busy} onClick={() => void revokeFamilyAuthorization(familyProfile)}>
                            {customerText(settings.language, 'family.revoke')}
                          </button>
                        </>
                      )}
                      {familyProfile.authorizationRevokedAt && (
                        <small>Authorization revoked {new Date(familyProfile.authorizationRevokedAt).toLocaleString()}</small>
                      )}
                      <button type="button" className="text-action danger-text-action" disabled={busy} onClick={() => void removeFamilyProfile(familyProfile)}>
                        {customerText(settings.language, 'family.remove')}
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
            <button type="button" className="family-profile-add-button" disabled={busy} onClick={beginNewFamilyProfile}>
              <Plus className="icon" /> {customerText(settings.language, 'family.add')}
            </button>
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
                      placeholder="Name"
                      value={familyForm.displayName}
                      onChange={(event) => setFamilyForm({ ...familyForm, displayName: event.target.value })}
                    />
                  </label>
                  <label>
                    Relationship
                    <select
                      required
                      value={familyForm.relationshipChoice}
                      onChange={(event) => setFamilyForm({
                        ...familyForm,
                        relationshipChoice: event.target.value as FamilyProfileForm['relationshipChoice'],
                        relationship: event.target.value && event.target.value !== 'other'
                          ? event.target.value
                          : event.target.value === 'other' && familyForm.relationshipChoice !== 'other'
                            ? ''
                            : familyForm.relationship,
                      })}
                    >
                      <option value="">Select relationship</option>
                      <option value="spouse">Spouse</option>
                      <option value="parent">Parent</option>
                      <option value="child">Child</option>
                      <option value="sibling">Sibling</option>
                      <option value="grandparent">Grandparent</option>
                      <option value="other">Other</option>
                    </select>
                    {familyForm.relationshipChoice === 'other' && (
                      <input
                        required
                        maxLength={40}
                        placeholder="Enter relationship"
                        aria-label="Other relationship"
                        value={familyForm.relationship}
                        onChange={(event) => setFamilyForm({ ...familyForm, relationship: event.target.value })}
                      />
                    )}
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
                    {busy ? 'Saving…' : editingFamilyProfileId === null ? 'Save profile' : 'Save changes'}
                  </button>
                  <button type="button" className="text-action" onClick={() => setFamilyEditorOpen(false)}>Cancel</button>
                </div>
              </form>
            )}
            <p className="family-privacy-note">
              <ShieldCheck className="icon" />
              <span>A family profile does not grant access to another person’s independent account. Family profiles contain names and relationships only.</span>
            </p>
          </section>
          }
          {section === 'preferences' && <>
            <form className="c30-profile-form" onSubmit={saveProfile}>
              <label>
                Full name
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  autoComplete="name"
                  value={profileForm.fullName}
                  disabled={busy}
                  onChange={(event) => setProfileForm({ ...profileForm, fullName: event.target.value })}
                />
              </label>
              <label>
                Phone number
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={10}
                  pattern="[6-9][0-9]{9}"
                  placeholder="9876543210"
                  value={profileForm.phone}
                  disabled={busy}
                  onChange={(event) => setProfileForm({ ...profileForm, phone: normalizeMobileNumber(event.target.value) })}
                />
              </label>
              <button type="submit" className="c30-save-profile-button" disabled={busy}>
                {busy ? 'Saving…' : 'Save profile'}
              </button>
            </form>

            <form className="c30-preferences-form" onSubmit={saveCustomerSettings}>
              <div className="c30-preference-card">
                <div className="c30-preference-row">
                  <span className="c30-preference-icon"><Globe className="icon" /></span>
                  <span className="c30-preference-copy">
                    <strong>Language</strong>
                    <small>{currentLanguageName} · other languages not ready</small>
                  </span>
                  <ChevronRight className="icon c30-language-chevron" aria-hidden="true" />
                </div>
                <label className="c30-preference-row">
                  <span className="c30-preference-icon"><Sun className="icon" /></span>
                  <span className="c30-preference-copy">
                    <strong>Dark theme</strong>
                    <small>{settingsForm.theme === 'system' ? 'Using system appearance' : 'Appearance'}</small>
                  </span>
                  <input
                    className="c30-switch"
                    type="checkbox"
                    checked={settingsForm.theme === 'dark'}
                    disabled={busy}
                    onChange={(event) => setSettingsFormDraft({
                      ...settingsForm,
                      theme: event.target.checked ? 'dark' : 'light',
                    })}
                    aria-label="Enable dark theme"
                  />
                </label>
                <label className="c30-preference-row">
                  <span className="c30-preference-icon"><Bell className="icon" /></span>
                  <span className="c30-preference-copy">
                    <strong>In-app notifications</strong>
                    <small>Account preferences</small>
                  </span>
                  <input
                    className="c30-switch"
                    type="checkbox"
                    checked={settingsForm.orderNotificationsEnabled}
                    disabled={busy}
                    onChange={(event) => setSettingsFormDraft({
                      ...settingsForm,
                      orderNotificationsEnabled: event.target.checked,
                    })}
                    aria-label="Enable in-app order notifications"
                  />
                </label>
              </div>

              <section className="c30-text-size" aria-labelledby="c30-text-size-heading">
                <h2 id="c30-text-size-heading">{customerText(settings.language, 'settings.textSize')}</h2>
                <div className="c30-text-scale-options">
                  {customerTextScaleOptions.map((option) => (
                    <button
                      type="button"
                      key={option.value}
                      className={settingsForm.textScale === option.value ? 'selected' : ''}
                      aria-pressed={settingsForm.textScale === option.value}
                      disabled={busy}
                      onClick={() => setSettingsFormDraft({ ...settingsForm, textScale: option.value })}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                {!hasPresetTextScale && (
                  <p className="c30-custom-scale">Current text size: {Math.round(settingsForm.textScale * 100)}%. Choose a preset to change it.</p>
                )}
              </section>

              <button type="submit" className="c30-save-preferences-button" disabled={busy}>
                {busy ? 'Saving…' : 'Save preferences'}
              </button>
            </form>
          </>}
          {message && <p className="success-message" role="status">{message}</p>}
          {error && <p className="owner-form-error" role="alert">{error}</p>}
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
  const [productLoading, setProductLoading] = useState(true)
  const [productError, setProductError] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [reviews, setReviews] = useState<ProductReview[]>([])
  const [averageRating, setAverageRating] = useState(0)
  const [reviewCount, setReviewCount] = useState(0)
  const [ratingDistribution, setRatingDistribution] = useState<Record<string, number>>({})
  const [canReview, setCanReview] = useState(false)
  const [ownReview, setOwnReview] = useState<{ orderId: number | null; rating: number; comment: string } | null>(null)
  const [reviewRating, setReviewRating] = useState(reviewsOnly ? 0 : 5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [reviewMessage, setReviewMessage] = useState('')
  const [reviewSaving, setReviewSaving] = useState(false)
  const [reviewLoading, setReviewLoading] = useState(true)
  const [reviewRefresh, setReviewRefresh] = useState(0)
  const [reviewAggregateUpdated, setReviewAggregateUpdated] = useState(false)
  const [cartActionError, setCartActionError] = useState('')
  const [favoriteSaving, setFavoriteSaving] = useState(false)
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
          error?: string
        }
        if (!response.ok || !result.medicine) throw new Error(result.error || 'Could not load this medicine.')
        const medicine = result.medicine
        if (cancelled) return
        setProduct({ ...medicine, stock: medicine.availableStock, image: medicine.imageUrl || '/pharma-plus-icon.png' } as Product)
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
          reviewsOnly ? Promise.resolve(null) : apiFetch(`/api/catalog/medicines/${productId}/reviews`),
          authenticatedApiFetch(`/api/customer/medicines/${productId}/review-eligibility`, session.token),
        ])
        const [reviewResult, eligibilityResult] = await Promise.all([
          reviewsResponse?.json() ?? Promise.resolve(null),
          eligibilityResponse.json(),
        ])
        if (!eligibilityResponse.ok) throw new Error(eligibilityResult.error || 'Could not check your delivered orders.')
        if (reviewsResponse && !reviewsResponse.ok) throw new Error(reviewResult.error || 'Could not load product reviews.')
        if (cancelled) return
        setCanReview(eligibilityResult.eligible)
        setOwnReview(eligibilityResult.review)
        if (eligibilityResult.review) {
          setReviewRating(eligibilityResult.review.rating)
          setReviewComment(eligibilityResult.review.comment)
        }
        if (reviewResult) {
          setReviews(reviewResult.reviews)
          setAverageRating(reviewResult.rating)
          setReviewCount(reviewResult.reviewCount)
          setRatingDistribution(reviewResult.ratingDistribution ?? {})
        }
        setReviewError('')
      } catch (requestError) {
        if (!cancelled) setReviewError(requestError instanceof Error ? requestError.message : 'Could not load product reviews.')
      } finally {
        if (!cancelled) setReviewLoading(false)
      }
    }
    // Load persisted customer reviews and verify eligibility from delivered orders.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadReviews()
    return () => { cancelled = true }
  }, [productId, reviewRefresh, reviewsOnly, session.token])

  const submitReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!product || !canReview || reviewRating < 1 || reviewRating > 5 || reviewSaving) return
    const updatingExistingReview = Boolean(ownReview)
    setReviewSaving(true)
    setReviewError('')
    setReviewMessage('')
    setReviewAggregateUpdated(false)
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
      setReviewMessage(updatingExistingReview ? 'Your verified-purchase review was updated.' : 'Thanks — your verified-purchase review was saved.')
      onReviewsChanged()
      const reviewsResponse = await apiFetch(`/api/catalog/medicines/${product.id}/reviews`)
      const reviewsResult = await reviewsResponse.json()
      if (!reviewsResponse.ok) throw new Error(reviewsResult.error || 'Your review was saved, but the list could not be refreshed.')
      setReviews(reviewsResult.reviews)
      setAverageRating(reviewsResult.rating)
      setReviewCount(reviewsResult.reviewCount)
      setRatingDistribution(reviewsResult.ratingDistribution ?? {})
      setReviewAggregateUpdated(true)
    } catch (requestError) {
      setReviewError(requestError instanceof Error ? requestError.message : 'Could not save your review.')
    } finally {
      setReviewSaving(false)
    }
  }

  const addProductToCart = (buyNow = false) => {
    if (!product) return
    setCartActionError('')
    if (!product.available || product.stock < 1 || quantity > product.stock) {
      setCartActionError('This listing no longer has enough sellable stock. Refresh the product details and try again.')
      return
    }
    if (!onAddToCart(product, quantity)) {
      setCartActionError('Could not add this item. Check available stock and make sure your cart is from the same pharmacy.')
      return
    }
    navigate(product.prescriptionRequired ? `/prescription-required/${product.id}` : buyNow ? '/checkout' : '/cart')
  }

  const toggleProductFavorite = async () => {
    if (!product) return
    setFavoriteSaving(true)
    try {
      await onToggleFavorite(product.id)
    } finally {
      setFavoriteSaving(false)
    }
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
    if (reviewsOnly) {
      return (
        <main className="screen customer-page-screen c24-review-screen">
          <header className="c24-review-header">
            <BackButton fallback="/orders/history" />
            <div><p className="eyebrow">CUSTOMER</p><h1>Write a review</h1></div>
          </header>
          <div className="empty-state-card compact-empty" role="status">Loading medicine and checking purchase eligibility…</div>
        </main>
      )
    }
    return <main className="screen"><div className="empty-state-card compact-empty">Loading medicine details…</div></main>
  }
  if (!product) {
    if (reviewsOnly) {
      return (
        <main className="screen customer-page-screen c24-review-screen">
          <header className="c24-review-header">
            <BackButton fallback="/orders/history" />
            <div><p className="eyebrow">CUSTOMER</p><h1>Write a review</h1></div>
          </header>
          <div className="empty-state-card compact-empty">
            <h2>Medicine unavailable</h2>
            <p>{productError || 'This medicine may no longer be available.'}</p>
            <button type="button" className="accept-action" onClick={() => navigate('/orders/history')}>Back to order history</button>
          </div>
        </main>
      )
    }
    return (
      <div className="empty-state-card">
        <h2>Medicine unavailable</h2>
        <p>{productError || 'This medicine may no longer be available.'}</p>
        <button className="accept-action" onClick={() => navigate('/')}>Back to medicines</button>
      </div>
    )
  }
  if (reviewsOnly) {
    return (
      <motion.main className="screen customer-page-screen c24-review-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <header className="c24-review-header">
          <BackButton fallback="/orders/history" />
          <div>
            <p className="eyebrow">CUSTOMER</p>
            <h1>Write a review</h1>
          </div>
        </header>

        <section className="c24-review-product-card" aria-label="Medicine being reviewed">
          <div className="c24-review-product-image"><img src={product.image} alt="" /></div>
          <div>
            <strong>{product.name}</strong>
            <span>
              {reviewLoading
                ? 'Checking delivered purchase…'
                : canReview
                  ? 'Verified delivered purchase'
                  : reviewError
                    ? 'Purchase eligibility could not be checked'
                    : 'A delivered purchase is required'}
            </span>
          </div>
          {!reviewLoading && canReview && <span className="c24-review-verified-icon" aria-label="Verified purchase"><Check className="icon" aria-hidden="true" /></span>}
        </section>

        {reviewError && <p className="owner-form-error" role="alert">{reviewError}</p>}

        {reviewLoading ? (
          <div className="empty-state-card compact-empty" role="status">Checking your delivered orders…</div>
        ) : canReview ? (
          <form className="c24-review-form" onSubmit={(event) => { void submitReview(event) }}>
            <section className="c24-review-rating-card" aria-labelledby="c24-rating-title">
              <h2 id="c24-rating-title">Your rating</h2>
              <div className="review-star-picker c24-review-star-picker" role="group" aria-label="Choose a rating from 1 to 5 stars">
                {[1, 2, 3, 4, 5].map((rating) => (
                  <button
                    type="button"
                    key={rating}
                    aria-label={`${rating} out of 5 stars`}
                    aria-pressed={reviewRating === rating}
                    data-filled={reviewRating >= rating}
                    onClick={() => setReviewRating(rating)}
                  >
                    <Star className="star-icon" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <p>{reviewRating ? `${reviewRating} out of 5 stars selected` : 'Tap a star to rate your purchase'}</p>
            </section>

            <label className="c24-review-comment">
              <span>Your review</span>
              <textarea
                rows={5}
                maxLength={500}
                placeholder="Share your experience with this purchase"
                value={reviewComment}
                onChange={(event) => setReviewComment(event.target.value)}
              />
              <small>{reviewComment.length}/500 characters</small>
            </label>

            <aside className="c24-review-eligibility-note">
              <Check className="icon" aria-hidden="true" />
              <p>Your review is linked to a delivered purchase. Reviews do not replace medical advice.</p>
            </aside>

            {reviewMessage && (
              <p className="c24-review-success" role="status">
                <Check className="icon" aria-hidden="true" />
                {reviewMessage}
              </p>
            )}
            {reviewMessage && reviewAggregateUpdated && (
              <section className="c24-review-aggregate" aria-label="Updated product rating">
                <strong>Current product rating</strong>
                <span>{averageRating.toFixed(1)} out of 5 · {reviewCount} verified reviews</span>
              </section>
            )}
            {reviewMessage && reviewAggregateUpdated && (
              <button type="button" className="c24-view-product-link" onClick={() => navigate(`/product/${product.id}`)}>
                View product
              </button>
            )}

            <div className="c24-review-submit-bar">
              <button type="submit" className="c24-review-submit-button" disabled={reviewSaving || reviewRating < 1}>
                {reviewSaving ? 'Submitting…' : ownReview ? 'Update review' : 'Submit review'}
              </button>
            </div>
          </form>
        ) : reviewError ? (
          <section className="c24-review-unavailable">
            <button
              type="button"
              className="accept-action"
              onClick={() => {
                setReviewError('')
                setReviewLoading(true)
                setReviewRefresh((value) => value + 1)
              }}
            >
              Try again
            </button>
          </section>
        ) : (
          <section className="c24-review-unavailable">
            <p>Reviews are available after this medicine is delivered in one of your orders.</p>
            <div>
              <button type="button" className="c19-detail-action" onClick={() => navigate('/orders/history')}>Order history</button>
              <button type="button" className="c19-detail-action" onClick={() => navigate(`/product/${product.id}`)}>View product</button>
            </div>
          </section>
        )}
      </motion.main>
    )
  }
  return (
    <>
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }} className={reviewsOnly ? 'screen details-screen reviews-only-screen' : 'screen details-screen'}>
      <header className="topbar detail-topbar">
        <BackButton fallback="/catalog" />
        <h2>{reviewsOnly ? 'Medicine Reviews' : 'Product details'}</h2>
      </header>

      {!reviewsOnly && (
        <section className="c07-product-card" aria-label="Product summary">
          <div className="image-stage">
            <img src={product.image} alt={product.name} />
          </div>
          <div className="c07-product-overview">
            <div className="c07-status-favorite-row">
              <span className={product.available ? 'c07-availability-pill available' : 'c07-availability-pill unavailable'}>
                {product.available ? 'In stock' : 'Unavailable'}
              </span>
              <div className="c07-favorite-actions">
                <button
                  type="button"
                  className={favoriteIds.includes(product.id) ? 'c07-favorite-button selected' : 'c07-favorite-button'}
                  aria-label={favoriteIds.includes(product.id) ? 'Remove from favorites' : 'Save favorite'}
                  aria-pressed={favoriteIds.includes(product.id)}
                  disabled={favoriteSaving}
                  onClick={() => void toggleProductFavorite()}
                >
                  <Heart className="icon" fill={favoriteIds.includes(product.id) ? 'currentColor' : 'none'} />
                  {favoriteSaving ? 'Saving…' : favoriteIds.includes(product.id) ? 'Saved' : 'Save'}
                </button>
                {favoriteIds.includes(product.id) && (
                  <button type="button" className="c07-view-favorites" onClick={() => navigate('/favorites')}>View favorites</button>
                )}
              </div>
            </div>
            <h1>{product.name}</h1>
            <p className="c07-product-subtitle">
              {product.dosageForm || 'Form not recorded'} · {product.pack || 'Pack details not recorded'}
            </p>
            {product.prescriptionRequired && <span className="c07-prescription-pill">Prescription required</span>}
            <div className="c07-price-rating">
              <strong>₹{product.price.toLocaleString('en-IN')}</strong>
              {reviewCount > 0 && (
                <span className="rating-badge" aria-label={`${averageRating.toFixed(1)} stars from ${reviewCount} verified reviews`}>
                  <Star className="star-icon" />
                  {averageRating.toFixed(1)}
                  <small>{reviewCount}</small>
                </span>
              )}
            </div>
          </div>
          <button type="button" className="c07-pharmacy-row" onClick={() => navigate(`/pharmacies/${product.pharmacyId}`)}>
            <span className="c07-pharmacy-icon"><Store className="icon" /></span>
            <span><strong>{product.pharmacyName}</strong><small>Approved pharmacy</small></span>
            <ArrowUpRight className="icon" aria-hidden="true" />
          </button>
        </section>
      )}

      <motion.div layout className="detail-sheet c07-detail-sheet">
        {!reviewsOnly && (
          <>
            <section className="c07-product-information" aria-labelledby="c07-product-info-title">
              <h2 id="c07-product-info-title">Product information</h2>
              <div className="c07-information-card">
                <div><span>Brand</span><strong>{product.brandName || 'Not recorded'}</strong></div>
                <div><span>Ingredient</span><strong>{product.genericName || 'Not recorded'}</strong></div>
                <div><span>Strength</span><strong>{product.strength || 'Not recorded'}</strong></div>
                <div><span>Form</span><strong>{product.dosageForm || 'Not recorded'}</strong></div>
                <div><span>Pack size</span><strong>{product.packQuantity && product.packUnit ? `${product.packQuantity} ${product.packUnit}` : product.pack || 'Not recorded'}</strong></div>
                <div><span>Availability</span><strong className={product.available ? 'c07-info-available' : 'c07-info-unavailable'}>{product.available ? `${product.stock} in stock` : 'Unavailable'}</strong></div>
                {product.prescriptionRequired && <div><span>Prescription</span><strong>Required</strong></div>}
                <div className="c07-quantity-row">
                  <span>Quantity</span>
                  <div className="quantity-control">
                    <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Decrease quantity" disabled={quantity <= 1 || !product.available}>
                      <Minus className="icon" />
                    </button>
                    <strong>{quantity}</strong>
                    <button type="button" onClick={() => setQuantity((value) => Math.min(product.stock, value + 1))} aria-label="Increase quantity" disabled={!product.available || quantity >= product.stock}>
                      <Plus className="icon" />
                    </button>
                  </div>
                </div>
              </div>
            </section>
            <button type="button" className="c07-compare-button" onClick={() => navigate(`/compare/${product.id}`)}>
              Compare exact listings
            </button>
            <button type="button" className="c07-buy-now-button" disabled={!product.available || product.stock < 1} onClick={() => addProductToCart(true)}>
              Buy now
            </button>
            {!product.available && (
              <>
                <p className="c07-unavailable-message" role="status">
                  {product.availabilityReason === 'expired' || product.availabilityReason === 'expired_batches'
                    ? 'Expired medicine stock is excluded from sellable inventory.'
                    : product.availabilityReason === 'inactive'
                      ? 'This pharmacy listing is inactive.'
                      : 'This medicine is currently out of stock.'}
                </p>
                <button type="button" className="primary-cta secondary-cta" disabled={stockAlertSaving} onClick={() => void saveStockAlert()}>
                  {stockAlertSaving ? 'Saving stock alert…' : 'Notify me when back in stock'}
                </button>
                {stockAlertMessage && <p className="verification-success" role="status">{stockAlertMessage}</p>}
              </>
            )}
            {product.warnings?.map((warning) => <p className="compare-location-notice" key={warning} role="note">{warning}</p>)}
            {cartActionError && <p className="owner-form-error" role="alert">{cartActionError}</p>}
            {favoritesError && <p className="owner-form-error" role="alert">{favoritesError}</p>}
            <div className="description-block">
              <div className="section-header compact"><h3>Description</h3></div>
              <p>{product.description || 'Product information has not been added yet.'}</p>
            </div>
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
          </>
        )}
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
      </motion.div>
    </motion.div>
    {!reviewsOnly && typeof document !== 'undefined' && createPortal(
      <div className="c07-action-bar" role="group" aria-label="Product actions">
        <button
          type="button"
          className="c07-add-cart-button"
          disabled={!product.available || product.stock < 1}
          onClick={() => addProductToCart()}
        >
          <ShoppingBag className="icon" />
          {!product.available ? 'Out of stock' : product.prescriptionRequired ? 'Continue with prescription' : 'Add to cart'}
        </button>
        <button
          type="button"
          className="c07-ask-pharmacy-button"
          onClick={() => navigate(`/medicine-enquiries/new?pharmacyId=${product.pharmacyId}`)}
        >
          Ask pharmacy
        </button>
      </div>,
      document.body,
    )}
    </>
  )
}

function PrescriptionRequiredPage({
  cart,
  session,
  onAddToCart,
  onSelectPharmacy,
}: {
  cart: CartItem[]
  session: AccountSession
  onAddToCart: (product: Product, quantity: number) => boolean
  onSelectPharmacy: (value: string) => void
}) {
  const navigate = useNavigate()
  const { id } = useParams()
  const medicineId = Number(id)
  const [product, setProduct] = useState<Product | null>(null)
  const [loading, setLoading] = useState(true)
  const [productError, setProductError] = useState('')
  const [capabilityError, setCapabilityError] = useState('')
  const [uploadCapability, setUploadCapability] = useState<{
    scannerEnabled: boolean
    encryptionConfigured: boolean
    uploadAvailable: boolean
  } | null>(null)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let cancelled = false
    const loadScreen = async () => {
      if (!Number.isSafeInteger(medicineId) || medicineId < 1) {
        setProductError('This medicine listing is invalid.')
        setLoading(false)
        return
      }
      setLoading(true)
      setProductError('')
      setCapabilityError('')
      setUploadCapability(null)
      try {
        const [medicineResponse, capabilityResponse] = await Promise.all([
          apiFetch(`/api/medicines/${medicineId}`),
          authenticatedApiFetch('/api/me/prescriptions/capability', session.token),
        ])
        const [medicineResult, capabilityResult] = await Promise.all([
          medicineResponse.json() as Promise<{
            medicine?: Product & {
              availableStock: number
              available: boolean
              availabilityReason: string | null
              imageUrl: string | null
            }
            error?: string
          }>,
          capabilityResponse.json() as Promise<{
            scannerEnabled?: boolean
            encryptionConfigured?: boolean
            uploadAvailable?: boolean
            error?: string
          }>,
        ])
        if (cancelled) return
        if (medicineResponse.ok && medicineResult.medicine) {
          const medicine = medicineResult.medicine
          setProduct({
            ...medicine,
            stock: medicine.availableStock,
            image: productImageSource(medicine.imageUrl),
            description: medicine.description || '',
          })
        } else {
          setProductError(medicineResult.error || 'This medicine listing is unavailable.')
        }
        if (capabilityResponse.ok && typeof capabilityResult.uploadAvailable === 'boolean') {
          setUploadCapability({
            scannerEnabled: capabilityResult.scannerEnabled === true,
            encryptionConfigured: capabilityResult.encryptionConfigured === true,
            uploadAvailable: capabilityResult.uploadAvailable,
          })
        } else {
          setCapabilityError(capabilityResult.error || 'Could not check secure prescription upload availability.')
        }
      } catch (requestError) {
        if (!cancelled) setProductError(requestError instanceof Error ? requestError.message : 'Could not load prescription requirements.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    // Load the medicine and server-reported secure-upload capability before offering an action.
    // oxlint-disable-next-line react/set-state-in-effect
    void loadScreen()
    return () => { cancelled = true }
  }, [medicineId, session.token])

  const continueToSecureUpload = () => {
    if (!product || !uploadCapability?.uploadAvailable) return
    if (!product.available || product.stock < 1) {
      setActionError('This restricted listing has no current sellable stock. Ask the pharmacy or return to its details.')
      return
    }
    const alreadyInCart = cart.some((item) => item.id === product.id)
    if (!alreadyInCart && !onAddToCart(product, 1)) {
      setActionError('Could not add this item. Your cart may contain items from another pharmacy.')
      return
    }
    navigate('/checkout')
  }

  const askPharmacy = () => {
    if (!product) return
    onSelectPharmacy(String(product.pharmacyId))
    navigate(`/medicine-enquiries/new?pharmacyId=${product.pharmacyId}`)
  }

  const unavailableReason = !uploadCapability
    ? capabilityError || 'Checking secure prescription upload availability…'
    : !uploadCapability.scannerEnabled
      ? 'Secure document uploads are unavailable in this environment because malware scanning is disabled.'
      : !uploadCapability.encryptionConfigured
        ? 'Secure document uploads are unavailable because encrypted prescription storage is not configured.'
        : ''

  if (loading) {
    return <main className="screen"><div className="empty-state-card compact-empty" role="status">Checking prescription requirements…</div></main>
  }

  return (
    <motion.main className="screen c09-prescription-screen" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <header className="topbar c09-topbar">
        <BackButton fallback={product ? `/product/${product.id}` : '/catalog'} />
        <div><p className="eyebrow">CUSTOMER</p><h1>Prescription required</h1></div>
      </header>

      {productError ? (
        <div className="c09-error" role="alert">
          <p>{productError}</p>
          <button type="button" onClick={() => navigate('/catalog')}>Explore medicines</button>
        </div>
      ) : product ? (
        <>
          {!product.prescriptionRequired ? (
            <section className="c09-unavailable-state">
              <h2>This medicine does not require a prescription.</h2>
              <button type="button" className="c09-secondary-action" onClick={() => navigate(`/product/${product.id}`)}>Return to product details</button>
            </section>
          ) : (
            <>
              <section className="c09-hero">
                <span className="c09-hero-kicker">PRESCRIPTION ONLY</span>
                <h2>Verification comes first.</h2>
                <p>A valid, approved prescription is required before dispensing.</p>
                <ShieldCheck className="c09-hero-icon" aria-hidden="true" />
              </section>

              <button type="button" className="c09-product-card" onClick={() => navigate(`/product/${product.id}`)}>
                <span className="c09-product-icon"><Pill className="icon" /></span>
                <span className="c09-product-copy"><strong>{product.name}</strong><small>Restricted listing · {product.pack || 'Pack not recorded'}</small></span>
                <span className="c09-product-price">₹{product.price.toLocaleString('en-IN')}</span>
                <span className="c09-rx-badge">Rx required</span>
              </button>

              <section className="c09-submission" aria-labelledby="c09-submission-heading">
                <h2 id="c09-submission-heading">Prescription submission</h2>
                {uploadCapability?.uploadAvailable ? (
                  <>
                    <div className="c09-upload-available" role="status">
                      <ClipboardList className="icon" />
                      <strong>Secure upload is available</strong>
                      <span>A pharmacist must review and approve the document before dispensing.</span>
                    </div>
                    <button type="button" className="c09-primary-action" disabled={!product.available} onClick={continueToSecureUpload}>
                      {product.available ? 'Continue to secure upload' : 'No sellable stock available'}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="c09-upload-disabled" aria-disabled="true">
                      <ClipboardList className="icon" />
                      <strong>Upload prescription</strong>
                      <span>{unavailableReason}</span>
                    </div>
                    <p className="c09-warning" role="note">
                      <BadgeAlert className="icon" />
                      <span>Text enquiries never authorize restricted dispensing. Do not send prescription documents in an enquiry.</span>
                    </p>
                    <button type="button" className="c09-disabled-action" disabled>Upload prescription</button>
                  </>
                )}
                {actionError && <p className="owner-form-error" role="alert">{actionError}</p>}
                {capabilityError && uploadCapability?.uploadAvailable && <p className="owner-form-error" role="alert">{capabilityError}</p>}
              </section>

              <button type="button" className="c09-secondary-action" onClick={askPharmacy}>Ask a pharmacy</button>
              <button type="button" className="c09-details-link" onClick={() => navigate(`/product/${product.id}`)}>Return to medicine details</button>
            </>
          )}
        </>
      ) : null}
    </motion.main>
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
  const location = useLocation()
  const addressContext = checkoutAddressContextFromState(location.state)
  const [checkoutStep, setCheckoutStep] = useState<'fulfillment' | 'payment' | 'upi' | 'review'>('fulfillment')
  const [addresses, setAddresses] = useState<CustomerAddress[]>([])
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(() => addressContext?.selectedAddressId ?? null)
  const [fulfillmentMethod, setFulfillmentMethod] = useState<'delivery' | 'pickup'>(() => addressContext?.fulfillmentMethod ?? 'delivery')
  const [marketplace, setMarketplace] = useState<Pick<PublicPharmacyProfile, 'pickupAvailable' | 'deliveryFee' | 'upiQrAvailable'> | null>(null)
  const [marketplaceLoading, setMarketplaceLoading] = useState(true)
  const [marketplaceError, setMarketplaceError] = useState('')
  const [marketplaceRetry, setMarketplaceRetry] = useState(0)
  const [addressPickerOpen, setAddressPickerOpen] = useState(false)
  const [discountCode, setDiscountCode] = useState(() => addressContext?.discountCode ?? '')
  const [quote, setQuote] = useState<CheckoutQuote | null>(null)
  const [quoteRequestKey, setQuoteRequestKey] = useState('')
  const [addressLoading, setAddressLoading] = useState(true)
  const [quoteLoading, setQuoteLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(cartError)
  const [orderResolutionUncertain, setOrderResolutionUncertain] = useState(false)
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([])
  const [selectedPrescriptionId, setSelectedPrescriptionId] = useState<number | null>(() => addressContext?.selectedPrescriptionId ?? null)
  const [prescriptionFile, setPrescriptionFile] = useState<File | null>(null)
  const [prescriptionError, setPrescriptionError] = useState('')
  const [prescriptionMessage, setPrescriptionMessage] = useState('')
  const [uploadingPrescription, setUploadingPrescription] = useState(false)
  const [upiQrImageUrl, setUpiQrImageUrl] = useState('')
  const [upiQrStatus, setUpiQrStatus] = useState<'idle' | 'loading' | 'ready' | 'missing' | 'error'>('idle')
  const [upiQrError, setUpiQrError] = useState('')
  const [upiQrRetry, setUpiQrRetry] = useState(0)
  const prescriptionFileInput = useRef<HTMLInputElement>(null)
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const upiQrPharmacyId = cart[0]?.pharmacy_id ?? null
  const deliveryAvailable = marketplace !== null && marketplace.deliveryFee !== null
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
  const checkoutPayload = (selectedPaymentMethod = paymentMethod) => ({
    items: cart.map((item) => ({
      medicineId: item.id,
      pharmacy_id: item.pharmacy_id,
      quantity: item.quantity,
      ...(item.prescriptionRequired && selectedPrescription ? { prescriptionId: selectedPrescription.id } : {}),
    })),
    paymentMethod: selectedPaymentMethod,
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
    const loadMarketplace = async () => {
      if (upiQrPharmacyId === null) {
        setMarketplaceLoading(false)
        return
      }
      setMarketplaceLoading(true)
      setMarketplaceError('')
      try {
        const response = await apiFetch(`/api/pharmacies/${upiQrPharmacyId}`)
        const result = await response.json() as PublicPharmacyProfile & { error?: string }
        if (!response.ok) throw new Error(result.error || 'Could not load this pharmacy’s fulfillment settings.')
        if (!cancelled) {
          setMarketplace({
            pickupAvailable: result.pickupAvailable,
            deliveryFee: result.deliveryFee,
            upiQrAvailable: result.upiQrAvailable,
          })
          if (!result.upiQrAvailable) setPaymentMethod('Cash on Delivery')
          setFulfillmentMethod((current) => {
            if (current === 'pickup' && result.pickupAvailable) return 'pickup'
            if (current === 'delivery' && result.deliveryFee !== null) return 'delivery'
            return result.deliveryFee !== null ? 'delivery' : result.pickupAvailable ? 'pickup' : 'delivery'
          })
        }
      } catch (requestError) {
        if (!cancelled) {
          setMarketplace(null)
          setMarketplaceError(requestError instanceof Error ? requestError.message : 'Could not load this pharmacy’s fulfillment settings.')
        }
      } finally {
        if (!cancelled) setMarketplaceLoading(false)
      }
    }
    void loadMarketplace()
    return () => { cancelled = true }
  }, [marketplaceRetry, setPaymentMethod, upiQrPharmacyId])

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
          setSelectedAddressId((current) => savedAddresses.some((address) => address.id === current)
            ? current
            : savedAddresses.find((address) => address.isDefault)?.id ?? savedAddresses[0]?.id ?? null)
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
    if (checkoutStep !== 'upi' || paymentMethod !== 'UPI Payment' || upiQrPharmacyId === null) return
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
  }, [checkoutStep, paymentMethod, upiQrPharmacyId, upiQrRetry])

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

  const requestQuote = async (selectedPaymentMethod = paymentMethod) => {
    setQuoteLoading(true)
    setError('')
    setQuote(null)
    setQuoteRequestKey('')
    const payload = checkoutPayload(selectedPaymentMethod)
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

  const openAddressManager = () => navigate('/profile/addresses', {
    state: {
      checkout: {
        selectedAddressId,
        fulfillmentMethod,
        discountCode,
        selectedPrescriptionId,
      },
    },
  })

  const placeOrder = async () => {
    setSaving(true)
    setError('')
    setOrderResolutionUncertain(false)
    try {
      if (!activeQuote) throw new Error('Request a confirmed quote before placing your order.')
      const idempotencyKey = getOrderIdempotencyKey(session.user.id, cart, paymentMethod)
      const requestBody = {
        ...checkoutPayload(),
        quoteId: activeQuote.quoteId,
      }
      const submitOrderRequest = async () => {
        const response = await authenticatedApiFetch('/api/orders', session.token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
          body: JSON.stringify(requestBody),
        })
        const result: unknown = await response.json()
        if (response.ok && !isOrderConfirmationRecord(result)) {
          throw new Error('The server response did not contain a valid order reference.')
        }
        return { response, result }
      }
      let submission: Awaited<ReturnType<typeof submitOrderRequest>>
      try {
        submission = await submitOrderRequest()
      } catch {
        try {
          submission = await submitOrderRequest()
        } catch {
          setOrderResolutionUncertain(true)
          throw new Error('We could not confirm whether your order was created. Check My orders before trying again; retries will reuse the same request key.')
        }
      }
      const { response, result } = submission
      if (!response.ok) {
        const responseRecord = typeof result === 'object' && result !== null
          ? result as Record<string, unknown>
          : {}
        if (responseRecord.code === 'ORDER_REQUEST_PENDING') {
          setOrderResolutionUncertain(true)
          throw new Error('Your previous order request is still being finalized. Check My orders before trying again; retries will reuse the same request key.')
        }
        if (responseRecord.quote) {
          setQuote(responseRecord.quote as CheckoutQuote)
          setQuoteRequestKey(currentQuoteRequestKey)
        } else {
          setQuote(null)
          setQuoteRequestKey('')
          setCheckoutStep('fulfillment')
        }
        throw new Error(typeof responseRecord.error === 'string' ? responseRecord.error : 'Could not place your order.')
      }
      if (!isOrderConfirmationRecord(result)) {
        throw new Error('The server response did not contain a valid order reference.')
      }
      clearOrderIdempotencyKey(session.user.id, cart, paymentMethod, idempotencyKey)
      onClearCart()
      navigate(`/orders/${result.id}/confirmation`, { state: { order: result } })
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
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }} className={`screen checkout-screen${checkoutStep === 'upi' ? ' c34-upi-payment-screen' : ''}`}>
      <header className="topbar checkout-topbar">
        <button
          type="button"
          className="text-action"
          onClick={() => {
            if (checkoutStep === 'review') setCheckoutStep('payment')
            else if (checkoutStep === 'upi') setCheckoutStep('payment')
            else if (checkoutStep === 'payment') setCheckoutStep('fulfillment')
            else navigate('/cart')
          }}
        >
          <ArrowLeft className="icon" /> {checkoutStep === 'fulfillment' ? 'Cart' : checkoutStep === 'upi' ? 'Payment method' : 'Back'}
        </button>
        <h2>{checkoutStep === 'fulfillment' ? 'Checkout' : checkoutStep === 'payment' ? 'Payment method' : checkoutStep === 'upi' ? 'UPI payment' : 'Review your order'}</h2>
        <span className="checkout-step-label">SECURE CHECKOUT · {checkoutStep === 'fulfillment' ? '1' : checkoutStep === 'review' ? '3' : '2'}/3</span>
      </header>

      <div className="cart-summary-card">
        {checkoutStep === 'fulfillment' ? (
          <>
        <div className="checkout-section-heading"><span className="checkout-section-icon"><User className="icon" /></span><div><h3>Delivery contact</h3><p>Confirm the details for this order.</p></div></div>
        <div className="checkout-contact-card">
          <div><span className="meta-label">Name</span><strong>{session.user.fullName}</strong></div>
          <div><span className="meta-label">Phone</span><strong>{(fulfillmentMethod === 'delivery' ? selectedAddress?.contactPhone : null) || session.user.phone || 'Add a phone number in your profile'}</strong></div>
        </div>
        <div className="checkout-section-heading"><span className="checkout-section-icon"><PackageCheck className="icon" /></span><div><h3>Fulfillment</h3><p>Choose delivery or collect your order from the pharmacy.</p></div></div>
        <div className="payment-stack" role="group" aria-label="Fulfillment method">
          {deliveryAvailable && (
            <button type="button" className={fulfillmentMethod === 'delivery' ? 'payment-option selected' : 'payment-option'} onClick={() => { setQuote(null); setFulfillmentMethod('delivery') }} aria-pressed={fulfillmentMethod === 'delivery'}>
              <span>Delivery</span>{fulfillmentMethod === 'delivery' ? <Check className="icon" /> : <span className="dot" />}
            </button>
          )}
          {marketplace?.pickupAvailable && (
            <button type="button" className={fulfillmentMethod === 'pickup' ? 'payment-option selected' : 'payment-option'} onClick={() => { setQuote(null); setFulfillmentMethod('pickup') }} aria-pressed={fulfillmentMethod === 'pickup'}>
              <span>Pharmacy pickup</span>{fulfillmentMethod === 'pickup' ? <Check className="icon" /> : <span className="dot" />}
            </button>
          )}
        </div>
        {marketplaceLoading && <p className="profile-empty-location">Checking current delivery and pickup options…</p>}
        {marketplaceError && <p className="owner-form-error" role="alert">{marketplaceError} <button type="button" className="text-action" onClick={() => setMarketplaceRetry((value) => value + 1)}>Retry</button></p>}
        {!marketplaceLoading && !marketplaceError && marketplace && !marketplace.pickupAvailable && !deliveryAvailable && (
          <p className="owner-form-error" role="alert">This pharmacy has not enabled pickup or disclosed a delivery fee. Choose another pharmacy.</p>
        )}
        {fulfillmentMethod === 'delivery' ? (
          <>
            <div className="checkout-section-heading"><span className="checkout-section-icon"><MapPin className="icon" /></span><div><h3>Delivery address</h3><p>Select one of your saved destinations.</p></div></div>
            {addressLoading ? <p className="profile-empty-location">Loading saved addresses…</p> : addresses.length ? (
              <div className="checkout-address-options">
                {addresses.filter((address) => addressPickerOpen || address.id === selectedAddressId).map((address) => (
                  <label className={selectedAddressId === address.id ? 'checkout-address-option selected' : 'checkout-address-option'} key={address.id}>
                    <input type="radio" name="delivery-address" value={address.id} checked={selectedAddressId === address.id} onChange={() => { setQuote(null); setSelectedAddressId(address.id) }} />
                    <span><strong>{address.label}{address.isDefault ? ' · Default' : ''}</strong><small>{formatCustomerAddress(address)}</small>{address.contactPhone && <small>Contact: {address.contactPhone}</small>}</span>
                  </label>
                ))}
              </div>
            ) : <p className="profile-empty-location">No saved delivery address. Add one in your profile before ordering.</p>}
            <button type="button" className="text-action" onClick={() => addresses.length ? setAddressPickerOpen((open) => !open) : openAddressManager()}>
              {addresses.length ? (addressPickerOpen ? 'Hide saved addresses' : 'Change address') : 'Add a saved address'}
            </button>
            {addresses.length > 0 && (
              <button type="button" className="text-action checkout-manage-addresses" onClick={openAddressManager}>
                Manage saved addresses
              </button>
            )}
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
          </>
        ) : checkoutStep === 'payment' ? (
          <>
            <section className="c12-amount-card" aria-label="Amount payable">
              <span>AMOUNT PAYABLE</span>
              <strong>{activeQuote ? `₹${activeQuote.total.toFixed(2)}` : quoteLoading ? 'Refreshing quote…' : 'Quote required'}</strong>
              <p>Order quote · {fulfillmentMethod === 'pickup' ? 'Pickup' : 'Delivery'} included</p>
            </section>
            <div className="checkout-section-heading"><span className="checkout-section-icon"><ShoppingBag className="icon" /></span><div><h3>Payment method</h3><p>Choose how you would like to pay.</p></div></div>
            <div className="payment-stack c12-payment-methods" role="group" aria-label="Payment method">
              {['Cash on Delivery', ...(marketplace?.upiQrAvailable ? ['UPI Payment'] : [])].map((option) => (
                <button
                  type="button"
                  key={option}
                  className={paymentMethod === option ? 'payment-option c12-payment-option selected' : 'payment-option c12-payment-option'}
                  disabled={quoteLoading}
                  onClick={() => {
                    if (option === 'UPI Payment') {
                      if (paymentMethod !== option) {
                        setPaymentMethod(option)
                        void requestQuote(option)
                      }
                      setCheckoutStep('upi')
                    } else if (paymentMethod !== option) {
                      setPaymentMethod(option)
                      void requestQuote(option)
                    }
                  }}
                  aria-pressed={paymentMethod === option}
                >
                  <span className="c12-payment-copy">
                    <strong>{option === 'Cash on Delivery' ? 'Cash on delivery' : 'UPI QR'}</strong>
                    <small>{option === 'Cash on Delivery' ? 'Pay the pharmacy at handoff' : 'Payment remains pending until verified'}</small>
                  </span>
                  {paymentMethod === option ? <Check className="icon" /> : <span className="dot" />}
                </button>
              ))}
            </div>
            <div className="c12-payment-warning" role="note">
              <BadgeAlert className="icon" />
              <span>
                {marketplace?.upiQrAvailable
                  ? 'No payment gateway is configured. A UPI reference or QR scan is not proof of payment.'
                  : 'This pharmacy has no UPI QR configured. Cash on delivery is available.'}
              </span>
            </div>
          </>
        ) : checkoutStep === 'upi' ? (
          <div className="c34-upi-content" aria-label="UPI payment details">
            <section className="c34-payment-hero" aria-label="Payment amount and status">
              <span>PAYMENT / PENDING</span>
              <strong>{activeQuote ? `₹${activeQuote.total.toFixed(2)}` : quoteLoading ? 'Refreshing quote…' : 'Quote required'}</strong>
              <p>Payment status remains pending until verified.</p>
              <ShoppingBag className="c34-payment-hero-icon" aria-hidden="true" />
            </section>
            <section className="c34-pharmacy-qr-card" aria-label={`UPI QR for ${activeQuote?.pharmacyName ?? cart[0]?.pharmacyName ?? 'pharmacy'}`}>
              <header>
                <strong>{activeQuote?.pharmacyName ?? cart[0]?.pharmacyName}</strong>
                <span>Pending</span>
              </header>
              {upiQrStatus === 'loading' || upiQrStatus === 'idle' ? (
                <div className="c34-qr-placeholder" role="status">
                  <QrCode className="icon" aria-hidden="true" />
                  <strong>Loading pharmacy QR</strong>
                  <small>Only this pharmacy’s saved QR can be displayed.</small>
                </div>
              ) : upiQrStatus === 'ready' ? (
                <div className="c34-pharmacy-qr">
                  <img
                    src={upiQrImageUrl}
                    alt={`UPI payment QR provided by ${activeQuote?.pharmacyName ?? cart[0]?.pharmacyName}`}
                    onError={() => {
                      setUpiQrStatus('error')
                      setUpiQrError('The pharmacy QR image could not be displayed. Choose another payment method.')
                    }}
                  />
                  <small>Pharmacy-provided UPI QR · confirm the pharmacy and amount in your UPI app.</small>
                </div>
              ) : (
                <div className="c34-qr-placeholder unavailable" role="status">
                  <QrCode className="icon" aria-hidden="true" />
                  <strong>Pharmacy QR unavailable</strong>
                  <small>{upiQrError || 'No current QR image is available for this pharmacy.'}</small>
                  {upiQrStatus === 'error' && (
                    <button type="button" className="text-action" onClick={() => setUpiQrRetry((count) => count + 1)}>
                      Try loading QR again
                    </button>
                  )}
                </div>
              )}
            </section>
            <label className="c34-reference-field">
              UPI reference (not collected)
              <input disabled placeholder="Reference entry is unavailable" />
              <small>Online checkout does not accept or store reference numbers.</small>
            </label>
            <aside className="c34-payment-warning" role="note">
              <BadgeAlert className="icon" aria-hidden="true" />
              <p>A UPI reference or QR scan is not payment confirmation. No gateway reconciliation is configured; payment remains pending until independently verified. Do not use an example QR to send money.</p>
            </aside>
            <button
              type="button"
              className="c34-alternate-payment"
              onClick={() => {
                if (paymentMethod !== 'Cash on Delivery') {
                  setPaymentMethod('Cash on Delivery')
                  void requestQuote('Cash on Delivery')
                }
                setCheckoutStep('payment')
              }}
            >
              Choose another payment method
            </button>
          </div>
        ) : (
          <div className="c13-review-stack" aria-label="Review order">
            <section className="c13-review-listing-card">
              <div className="c13-review-pharmacy">
                <span className="c13-pharmacy-icon"><Store className="icon" /></span>
                <div><strong>{activeQuote?.pharmacyName}</strong><small>{fulfillmentMethod === 'pickup' ? 'Pharmacy pickup' : `Delivery to ${selectedAddress?.label ?? 'saved address'}`}</small></div>
                <span className="c13-approved-badge">Approved</span>
              </div>
              {fulfillmentMethod === 'delivery' && (
                <div className="c13-review-address">
                  <MapPin className="icon" />
                  <span><strong>Delivery address</strong><small>{activeQuote?.deliveryAddress || (selectedAddress ? formatCustomerAddress(selectedAddress) : '')}</small></span>
                </div>
              )}
              {activeQuote && (
                <div className="c13-review-items">
                  {activeQuote.items.map((item) => {
                    const cartItem = cart.find((entry) => entry.id === item.medicineId)
                    return (
                      <article className="c13-review-item" key={item.medicineId}>
                        {cartItem && <img src={cartItem.imageUrl || cartItem.image} alt="" />}
                        <span><strong>{item.name}</strong><small>{item.quantity} × ₹{item.unitPrice.toLocaleString('en-IN')}</small></span>
                        <strong>₹{item.lineTotal.toLocaleString('en-IN')}</strong>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
            {activeQuote && (
              <section className="c13-review-payment" aria-label="Quote and payment summary">
                  <div className="summary-row"><span>Subtotal</span><strong>₹{activeQuote.subtotal.toLocaleString('en-IN')}</strong></div>
                  {activeQuote.discountAmount > 0 && <div className="summary-row"><span>Discount{activeQuote.discountCode ? ` (${activeQuote.discountCode})` : ''}</span><strong>−₹{activeQuote.discountAmount.toLocaleString('en-IN')}</strong></div>}
                  {activeQuote.taxAmount > 0 && <div className="summary-row"><span>Tax</span><strong>₹{activeQuote.taxAmount.toLocaleString('en-IN')}</strong></div>}
                  <div className="summary-row"><span>{fulfillmentMethod === 'pickup' ? 'Pickup' : 'Delivery'}</span><strong>₹{activeQuote.deliveryFee.toLocaleString('en-IN')}</strong></div>
                  <div className="c13-payment-detail"><span>Payment</span><strong>{paymentMethod === 'UPI Payment' ? 'UPI QR · pending verification' : 'Cash on delivery'}</strong></div>
                  <div className="summary-row total"><span>Total payable</span><strong>₹{activeQuote.total.toLocaleString('en-IN')}</strong></div>
                <p className="checkout-quote-expiry">Confirmed quote expires {new Date(activeQuote.expiresAt).toLocaleTimeString()}.</p>
              </section>
            )}
            <div className="c13-confirmation-note" role="note">
              <ShieldCheck className="icon" />
              <span>
                {paymentMethod === 'UPI Payment'
                  ? 'UPI payment will remain pending after placement. A QR scan or reference does not confirm payment.'
                  : 'Your order will be confirmed by the pharmacy. No payment has been collected.'}
              </span>
            </div>
          </div>
        )}
        {checkoutStep === 'fulfillment' && (
          <>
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
          </>
        )}
        {error && (
          <div className="checkout-submit-error">
            <p className="owner-form-error" role="alert">{error}</p>
            {orderResolutionUncertain && (
              <button type="button" className="text-action" onClick={() => navigate('/orders')}>Check my orders</button>
            )}
          </div>
        )}
        <button
          type="button"
          className="primary-cta dark"
          disabled={saving || quoteLoading || addressLoading || marketplaceLoading || Boolean(marketplaceError) ||
            !marketplace || (!deliveryAvailable && !marketplace.pickupAvailable) ||
            (fulfillmentMethod === 'delivery' && (!deliveryAvailable || !selectedAddress)) ||
            (fulfillmentMethod === 'pickup' && !marketplace.pickupAvailable) ||
            (restrictedItems.length > 0 && !selectedPrescription) ||
            (checkoutStep !== 'fulfillment' && !activeQuote) ||
            (checkoutStep === 'upi' && paymentMethod === 'UPI Payment' && upiQrStatus !== 'ready')}
          onClick={() => {
            if (checkoutStep === 'fulfillment') {
              if (activeQuote) setCheckoutStep('payment')
              else void requestQuote()
            } else if (checkoutStep === 'payment') {
              setCheckoutStep(paymentMethod === 'UPI Payment' ? 'upi' : 'review')
            } else if (checkoutStep === 'upi') {
              setCheckoutStep('review')
            } else {
              void placeOrder()
            }
          }}
        >
          {quoteLoading ? 'Checking current prices and stock…' : saving ? 'Placing order…' : checkoutStep === 'payment' ? paymentMethod === 'UPI Payment' ? 'Continue to UPI payment' : 'Review order' : checkoutStep === 'upi' ? 'Continue to review' : checkoutStep === 'review' ? 'Place order' : activeQuote ? 'Continue to payment' : 'Get confirmed quote'}
        </button>
      </div>
    </motion.div>
  )
}

function PharmaPlusWordmark() {
  return (
    <span className="pharma-plus-wordmark">
      <span className="pharma-plus-wordmark-pharma">Pharma</span>{' '}
      <span className="pharma-plus-wordmark-plus">Plus</span>
    </span>
  )
}

function WelcomePage() {
  const navigate = useNavigate()

  return (
    <main className="s01-welcome-page" aria-labelledby="s01-welcome-title">
      <header className="s01-welcome-brand" aria-label="Pharma Plus">
        <span className="s01-welcome-mark"><Plus className="icon" /></span>
        <PharmaPlusWordmark />
      </header>
      <section className="s01-welcome-hero" aria-label="Care, connected">
        <span className="s01-welcome-kicker">CARE, CONNECTED</span>
        <h1>Your health.<br />Your pharmacy.</h1>
        <span className="s01-welcome-orbit" aria-hidden="true" />
        <span className="s01-welcome-capsule" aria-hidden="true"><Pill className="icon" /></span>
        <Plus className="s01-welcome-hero-plus" aria-hidden="true" />
      </section>
      <section className="s01-welcome-copy">
        <h2 id="s01-welcome-title">Healthcare, made simpler.</h2>
        <p>Find local approved pharmacies, manage orders and stay connected.</p>
      </section>
      <div className="welcome-actions">
        <button type="button" className="welcome-sign-in" onClick={() => navigate('/auth?mode=signin')}>
          Sign in
        </button>
        <button type="button" className="welcome-sign-up" onClick={() => navigate('/account-type')}>
          Create an account
        </button>
      </div>
      <p className="s01-welcome-footer">Secure access <span aria-hidden="true">•</span> Pharma Plus</p>
    </main>
  )
}

function AccountTypeSelectionPage() {
  const navigate = useNavigate()

  return (
    <main className="s03-role-page" aria-labelledby="s03-role-title">
      <header className="s03-role-brand" aria-label="Pharma Plus">
        <span className="s03-role-mark"><Plus className="icon" /><span aria-hidden="true" /></span>
        <PharmaPlusWordmark />
      </header>
      <section className="s03-role-intro">
        <h1 id="s03-role-title">Join Pharma Plus</h1>
        <p>Choose how you want to use Pharma Plus.</p>
      </section>
      <div className="s03-role-options" aria-label="Registration options">
        <button type="button" className="s03-role-card" onClick={() => navigate('/auth?mode=signup&role=customer')}>
          <span className="s03-role-icon customer"><User className="icon" /></span>
          <span className="s03-role-card-copy">
            <strong>Customer</strong>
            <small>Find medicines, place orders and connect with pharmacies.</small>
          </span>
          <ChevronRight className="icon s03-role-chevron" aria-hidden="true" />
        </button>
        <button type="button" className="s03-role-card" onClick={() => navigate('/auth?mode=signup&role=pharmacy_owner')}>
          <span className="s03-role-icon owner"><Store className="icon" /></span>
          <span className="s03-role-card-copy">
            <strong>Pharmacy owner</strong>
            <small>Manage your store, catalog, orders and inventory.</small>
          </span>
          <ChevronRight className="icon s03-role-chevron" aria-hidden="true" />
        </button>
      </div>
      <div className="s03-role-approval">
        <ShieldCheck className="icon" aria-hidden="true" />
        <p>Pharmacy accounts require verification before becoming publicly visible.</p>
      </div>
      <div className="s03-role-footer">
        <button type="button" onClick={() => navigate('/auth?mode=signin')}>Already registered? Sign in</button>
      </div>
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
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const requestedRole = searchParams.get('role')
  const role: 'customer' | 'pharmacy_owner' = requestedRole === 'pharmacy_owner' ? 'pharmacy_owner' : 'customer'
  const [isSignUp, setIsSignUp] = useState(
    searchParams.get('mode') === 'signup' &&
    (requestedRole === 'customer' || requestedRole === 'pharmacy_owner'),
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
    if (isSignUp && role === 'customer' && form.password !== form.confirmation) {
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
          password: form.password,
        }
      const response = await apiFetch(isSignUp ? '/api/auth/signup' : '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isSignUp
          ? signupBody
          : { email: form.email, password: form.password }),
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

  if (isSignUp && role === 'customer') {
    return (
      <main className="s04-customer-page" aria-labelledby="s04-customer-title">
        <header className="s04-customer-header">
          <button type="button" className="s04-customer-back" aria-label="Back to welcome" onClick={() => navigate('/welcome')}>
            <ArrowLeft className="icon" />
          </button>
          <div>
            <span>ACCESS</span>
            <strong>Customer sign up</strong>
          </div>
        </header>
        <section className="s04-customer-intro">
          <h1 id="s04-customer-title">Create your account</h1>
          <p>A few details to get started.</p>
        </section>
        {connectionError && <p className="s04-customer-error" role="alert">{connectionError}</p>}
        {requestError && <p className="s04-customer-error" role="alert">{requestError}</p>}
        <form className="s04-customer-form" onSubmit={submit}>
          <label>
            Full name
            <input
              autoComplete="name"
              required
              minLength={2}
              maxLength={120}
              placeholder="Your name"
              value={form.fullName}
              onChange={(event) => setForm({ ...form, fullName: event.target.value })}
            />
          </label>
          <label>
            Email address
            <input
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </label>
          <label>
            Phone number
            <span className="s04-customer-phone">
              <span aria-hidden="true">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                required
                maxLength={10}
                pattern="[6-9][0-9]{9}"
                title="Enter a 10-digit Indian mobile number."
                placeholder="9876543210"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: normalizeMobileNumber(event.target.value) })}
              />
            </span>
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              placeholder="Create a secure password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
          </label>
          <label>
            Confirm password
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              placeholder="Repeat password"
              value={form.confirmation}
              onChange={(event) => setForm({ ...form, confirmation: event.target.value })}
            />
          </label>
          <button type="submit" className="s04-customer-submit" disabled={busy}>
            {busy ? 'Creating account…' : 'Create customer account'}
          </button>
        </form>
        <p className="s04-customer-signin">
          Already have an account?{' '}
          <button type="button" onClick={() => navigate('/auth?mode=signin')}>Sign in</button>
        </p>
      </main>
    )
  }

  if (isSignUp && role === 'pharmacy_owner') {
    return (
      <main className="s05-owner-page" aria-labelledby="s05-owner-title">
        <header className="s05-owner-header">
          <button type="button" className="s04-customer-back" aria-label="Back to welcome" onClick={() => navigate('/welcome')}>
            <ArrowLeft className="icon" />
          </button>
          <div>
            <span>ACCESS</span>
            <strong>Pharmacy owner sign up</strong>
          </div>
        </header>
        <section className="s05-owner-intro">
          <h1 id="s05-owner-title">Create your workspace</h1>
          <p>Register your business to begin verification.</p>
        </section>
        {connectionError && <p className="s04-customer-error" role="alert">{connectionError}</p>}
        {requestError && <p className="s04-customer-error" role="alert">{requestError}</p>}
        <form className="s05-owner-form" onSubmit={submit}>
          <label>
            Owner name
            <input
              autoComplete="name"
              required
              minLength={2}
              maxLength={120}
              placeholder="Full name"
              value={form.fullName}
              onChange={(event) => setForm({ ...form, fullName: event.target.value })}
            />
          </label>
          <label>
            Pharmacy name
            <input
              required
              minLength={2}
              maxLength={120}
              placeholder="Registered business name"
              value={form.pharmacyName}
              onChange={(event) => setForm({ ...form, pharmacyName: event.target.value })}
            />
          </label>
          <label>
            Work email
            <input
              type="email"
              autoComplete="email"
              required
              placeholder="owner@example.com"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </label>
          <label>
            Phone number
            <span className="s04-customer-phone">
              <span aria-hidden="true">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                required
                maxLength={10}
                pattern="[6-9][0-9]{9}"
                title="Enter a 10-digit Indian mobile number."
                placeholder="9876543210"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: normalizeMobileNumber(event.target.value) })}
              />
            </span>
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              placeholder="Create a secure password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
          </label>
          <p className="s05-owner-pending" role="status">
            <BadgeAlert className="icon" aria-hidden="true" />
            Your pharmacy stays private until approved.
          </p>
          <button type="submit" className="s04-customer-submit" disabled={busy}>
            {busy ? 'Creating account…' : 'Create owner account'}
          </button>
        </form>
        <p className="s04-customer-signin">
          Already registered?{' '}
          <button type="button" onClick={() => navigate('/auth?mode=signin')}>Sign in</button>
        </p>
      </main>
    )
  }

  if (!isSignUp) {
    return (
      <main className="s02-signin-page" aria-labelledby="s02-signin-title">
        <header className="s02-signin-brand" aria-label="Pharma Plus">
          <button type="button" className="page-back-button s02-signin-back" onClick={() => navigate('/welcome')}>
            <ArrowLeft className="icon" /> <span>Back</span>
          </button>
          <span className="s02-signin-mark"><Plus className="icon" /></span>
          <PharmaPlusWordmark />
        </header>
        <section className="s01-welcome-hero s02-signin-hero" aria-label="Welcome back">
          <span className="s01-welcome-kicker">WELCOME BACK</span>
          <h1>Good to see<br />you again.</h1>
          <span className="s01-welcome-orbit" aria-hidden="true" />
          <span className="s01-welcome-capsule" aria-hidden="true"><Pill className="icon" /></span>
          <Plus className="s01-welcome-hero-plus" aria-hidden="true" />
        </section>
        <section className="s02-signin-copy">
          <h2 id="s02-signin-title">Sign in</h2>
          <p>One login for all registered accounts.</p>
        </section>
        {connectionError && <p className="s02-signin-error" role="alert">{connectionError}</p>}
        {requestError && <p className="s02-signin-error" role="alert">{requestError}</p>}
        <form className="s02-signin-form" onSubmit={submit}>
          <label>
            Email address
            <input
              type="email"
              autoComplete="username"
              required
              placeholder="you@example.com"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              placeholder="Enter password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
          </label>
          <button type="submit" className="s02-signin-submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <div className="s02-signin-permissions">
          <PackageCheck className="icon" aria-hidden="true" />
          <p>Your account permissions determine the workspace you open.</p>
        </div>
        <div className="s02-signin-register">
          <p>New to Pharma Plus?</p>
          <button type="button" className="s02-signin-register-button" onClick={() => navigate('/account-type')}>
            Create an account
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="auth-story-brand">
          <div className="brand-mark">P+</div>
          <div><strong><PharmaPlusWordmark /></strong><span>Care, closer to home</span></div>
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
          <button type="button" className="page-back-button" onClick={() => navigate('/welcome')}>
            <ArrowLeft className="icon" /> <span>Back</span>
          </button>
          <span className="auth-mobile-brand"><span className="brand-mark">P+</span> <PharmaPlusWordmark /></span>
          <span className="auth-step-label">{isSignUp ? 'CREATE YOUR ACCOUNT' : 'WELCOME BACK'}</span>
          <h2>{isSignUp ? 'Let’s get you started' : 'Sign in to continue'}</h2>
          <p>{isSignUp ? `Create your ${role === 'customer' ? 'customer' : 'pharmacy owner'} account.` : 'Sign in to continue to your workspace.'}</p>
        </header>

        <div className="auth-mode-switch" aria-label="Sign-in method">
          <button type="button" className={!isSignUp ? 'active' : ''} aria-pressed={!isSignUp} onClick={() => setMode(false)}>Sign in</button>
          <button type="button" className={isSignUp ? 'active' : ''} aria-pressed={isSignUp} onClick={() => setMode(true)}>Create account</button>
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
                Phone number (10 digits)
                <input type="tel" inputMode="numeric" autoComplete="tel" maxLength={10} pattern="[6-9][0-9]{9}" required placeholder="9876543210" value={form.phone} onChange={(event) => setForm({ ...form, phone: normalizeMobileNumber(event.target.value) })} />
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
        <p className="auth-privacy-note">Your account opens only the {role === 'customer' ? 'customer' : 'pharmacy owner'} workspace.</p>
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
